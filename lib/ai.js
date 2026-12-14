// OpenAI integration. Runs in the user's browser: the API key is the user's own, saved only in
// this browser's localStorage (AI Settings), and sent only to the configured OpenAI endpoint.
// All calls use strict JSON-schema structured outputs.
import { getSetting } from './db.js';

export const DEFAULT_MODEL = 'gpt-4.1';
export const DEFAULT_BASE_URL = 'https://api.openai.com/v1';

export function aiConfig() {
  const apiKey = getSetting('apiKey', '');
  return {
    configured: !!apiKey,
    apiKey,
    model: getSetting('model', DEFAULT_MODEL),
    temperature: getSetting('temperature', 0.1),
    baseUrl: String(getSetting('baseUrl', DEFAULT_BASE_URL)).replace(/\/$/, ''),
  };
}

export class AIError extends Error {
  constructor(message, code, status) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

const supportsTemperature = (model) => !/^(o\d|gpt-5)/i.test(model);

export async function callAI({ system, user, schema, schemaName, timeoutMs = 180000 }) {
  const cfg = aiConfig();
  if (!cfg.configured) throw new AIError('No OpenAI API key. Add one in AI Settings.', 'NO_KEY', 503);
  const body = {
    model: cfg.model,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    response_format: { type: 'json_schema', json_schema: { name: schemaName, strict: true, schema } },
  };
  if (supportsTemperature(cfg.model)) body.temperature = Number(cfg.temperature) || 0;

  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
        method: 'POST',
        signal: ctrl.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify(body),
      });
      clearTimeout(t);
      const text = await res.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
      if (!res.ok) {
        const msg = data?.error?.message || text.slice(0, 200);
        if (res.status === 401)
          throw new AIError(
            'The OpenAI API key was rejected (401). Check the key in AI Settings.',
            'INVALID_KEY',
            401,
          );
        if (res.status === 404)
          throw new AIError(
            `Model "${cfg.model}" was not found or is not available to this key.`,
            'MODEL',
            400,
          );
        if (res.status === 429) {
          lastErr = new AIError(
            'OpenAI rate limit or quota reached (429). Try again shortly.',
            'RATE_LIMIT',
            429,
          );
          await new Promise((r) => setTimeout(r, 2500));
          continue;
        }
        if (res.status >= 500) {
          lastErr = new AIError(`OpenAI server error (${res.status}).`, 'UPSTREAM', 502);
          continue;
        }
        throw new AIError(`OpenAI request failed (${res.status}): ${sanitizeMsg(msg)}`, 'REQUEST', 400);
      }
      const choice = data?.choices?.[0];
      if (choice?.message?.refusal)
        throw new AIError(`The model refused: ${choice.message.refusal}`, 'REFUSAL', 422);
      const content = choice?.message?.content;
      if (!content) throw new AIError('Empty response from the model.', 'EMPTY', 502);
      try {
        return { data: JSON.parse(content), model: cfg.model, usage: data.usage || null };
      } catch {
        throw new AIError('The model response was not valid JSON for the expected schema.', 'SCHEMA', 502);
      }
    } catch (e) {
      clearTimeout(t);
      if (e instanceof AIError) {
        if (['RATE_LIMIT', 'UPSTREAM'].includes(e.code)) {
          lastErr = e;
          continue;
        }
        throw e;
      }
      if (e.name === 'AbortError') throw new AIError('The AI request timed out.', 'TIMEOUT', 504);
      throw new AIError(`Could not reach the AI service: ${sanitizeMsg(e.message)}`, 'NETWORK', 502);
    }
  }
  throw lastErr || new AIError('AI request failed.', 'UNKNOWN', 502);
}

function sanitizeMsg(m) {
  return String(m || '').replace(/sk-[A-Za-z0-9_-]{8,}/g, 'sk-***');
}

// ---------------- shared knowledge-pack text ----------------
export function packPrompt(pack, catalog) {
  const fn = pack.functions
    .map((f) => `- ${f.name}${f.verified ? '' : ' [UNVERIFIED]'}: ${f.syntax}`)
    .join('\n');
  const vf = pack.valueFunctions
    .map((f) => `- ${f.name}${f.verified ? '' : ' [UNVERIFIED]'}: ${f.syntax}`)
    .join('\n');
  const pats = pack.patterns.map((p) => `${p.name}${p.verified ? '' : '*'}`).join(', ');
  const attrs = catalog
    .map((a) => `${a.name}:${a.type}${a.automatic ? ':AUTO' : ''}${a.verified ? '' : ':UNVERIFIED'}`)
    .join(', ');
  return `FORTISIEM REFERENCE KNOWLEDGE PACK (${pack.label}). This is your ONLY technical source.
Structure: <eventParser name="..."><deviceType><Vendor/><Model/><Version>ANY</Version></deviceType><patternDefinitions/><eventFormatRecognizer><![CDATA[regex]]></eventFormatRecognizer><testEvents><testEvent><![CDATA[sample]]></testEvent></testEvents><parsingInstructions>...</parsingInstructions></eventParser>
Rules:
${pack.structure.notes.map((n) => '- ' + n).join('\n')}
- Regex capture syntax: <attributeOrLocalVar:patternName>; <:patternName> for non-capturing use of a pattern. Local variables start with "_". The raw log is $_rawmsg.
- Local patterns: <pattern name="patX"><![CDATA[regex]]></pattern> inside <patternDefinitions>.
- Conditions: <when test="exist _x">, <when test="$_x = 'value'">, <choose><when/>...<otherwise/></choose>.
Parsing functions/elements:
${fn}
Value functions (inside setEventAttribute):
${vf}
Built-in global patterns (* = not yet confirmed): ${pats}
Event attribute catalog (name:type[:AUTO = set automatically, do not override][:UNVERIFIED]):
${attrs}
Never invent attribute names, functions, patterns or XML elements that are not listed. If you need something not listed, say so in warnings and mark it for manual verification.`;
}

// ---------------- stage 1: analysis + mapping ----------------
export function analysisSchema(catalogNames) {
  const attrEnum = [...catalogNames, 'CUSTOM', 'UNMAPPED'];
  return {
    type: 'object',
    additionalProperties: false,
    required: [
      'vendor',
      'product',
      'deviceCategory',
      'vendorConfidence',
      'vendorBasis',
      'logFormat',
      'headerDescription',
      'timestampFormat',
      'layouts',
      'fields',
      'missingOrAmbiguous',
      'parsingHazards',
      'separateParserAdvice',
    ],
    properties: {
      vendor: { type: 'string' },
      product: { type: 'string' },
      deviceCategory: { type: 'string' },
      vendorConfidence: { type: 'string', enum: ['high', 'medium', 'low'] },
      vendorBasis: { type: 'string' },
      logFormat: { type: 'string' },
      headerDescription: { type: 'string' },
      timestampFormat: { type: 'string' },
      layouts: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['id', 'description', 'eventTypeField'],
          properties: {
            id: { type: 'string' },
            description: { type: 'string' },
            eventTypeField: { type: 'string' },
          },
        },
      },
      fields: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: [
            'fieldId',
            'meaning',
            'role',
            'attribute',
            'customAttributeName',
            'customAttributeType',
            'confidence',
            'securityRelevant',
            'socUseful',
            'note',
          ],
          properties: {
            fieldId: { type: 'string' },
            meaning: { type: 'string' },
            role: { type: 'string', enum: ['field', 'timestamp', 'severity', 'classifier', 'action'] },
            attribute: { type: 'string', enum: attrEnum },
            customAttributeName: { type: 'string' },
            customAttributeType: {
              type: 'string',
              enum: ['string', 'IP', 'uint16', 'uint32', 'uint64', 'DATE'],
            },
            confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
            securityRelevant: { type: 'boolean' },
            socUseful: { type: 'boolean' },
            note: { type: 'string' },
          },
        },
      },
      missingOrAmbiguous: { type: 'array', items: { type: 'string' } },
      parsingHazards: { type: 'array', items: { type: 'string' } },
      separateParserAdvice: { type: 'string' },
    },
  };
}

export function analysisPrompt({ pack, catalog, local, device, logs }) {
  const fieldList = local.fields.map((f) => ({
    fieldId: f.id,
    key: f.label ? `${f.key} (label: ${f.label})` : f.key,
    samples: f.samples.slice(0, 3).map((s) => String(s).slice(0, 120)),
    type: f.type,
    optional: f.optional,
  }));
  return {
    system: `You are a senior SIEM engineer who writes FortiSIEM custom parsers. You analyze raw logs from ANY device, OS, cloud or application. Be precise, conservative, and never invent FortiSIEM attribute names.\n\n${packPrompt(pack, catalog)}`,
    user: `Analyze these sanitized log samples.
User device hint: ${device?.vendor ? `${device.vendor} / ${device.model || ''}` : 'Unknown / auto-detect'}
Local engine pre-analysis (trust its structure, correct its semantics):
- Detected header: ${local.header.type}; body formats: ${local.formats.join(', ')}; layouts: ${local.layouts.map((l) => `${l.id}=${l.format}${l.tag ? '/' + l.tag : ''}(${l.eventIdx.length} events, classifier=${l.classifierField || 'none'})`).join('; ')}
- Hazards: ${local.hazards.join(', ') || 'none'}
- Local vendor guess: ${local.vendor.vendor} / ${local.vendor.model} (${local.vendor.confidence})

For EVERY field below return one entry with the same fieldId. Choose "attribute" ONLY from the enum; use CUSTOM for useful fields with no standard attribute (give a camelCase customAttributeName with a short vendor prefix), UNMAPPED for noise. Use role "timestamp" for time fields (they go to deviceTime), "severity" for severity, "classifier" for the field that best identifies the event type (at most one per layout), "action" for allow/deny/block outcomes. Do not map to AUTO attributes. Do not discard security-relevant fields — make them CUSTOM.

Fields:
${JSON.stringify(fieldList)}

Log samples:
${logs
  .slice(0, 15)
  .map((l, i) => `[${i + 1}] ${l.slice(0, 1500)}`)
  .join('\n')}`,
  };
}

// ---------------- stage 2: generation ----------------
export const generationSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['xml', 'customAttributes', 'eventTypes', 'explanation', 'warnings'],
  properties: {
    xml: { type: 'string' },
    customAttributes: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'displayName', 'type'],
        properties: {
          name: { type: 'string' },
          displayName: { type: 'string' },
          type: { type: 'string', enum: ['string', 'IP', 'uint16', 'uint32', 'uint64', 'DATE'] },
        },
      },
    },
    eventTypes: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'description'],
        properties: { name: { type: 'string' }, description: { type: 'string' } },
      },
    },
    explanation: {
      type: 'object',
      additionalProperties: false,
      required: ['sections', 'recognizer', 'header', 'timestamp', 'fieldMapping', 'eventType', 'testing'],
      properties: {
        sections: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['section', 'purpose'],
            properties: { section: { type: 'string' }, purpose: { type: 'string' } },
          },
        },
        recognizer: { type: 'string' },
        header: { type: 'string' },
        timestamp: { type: 'string' },
        fieldMapping: { type: 'string' },
        eventType: { type: 'string' },
        testing: { type: 'string' },
      },
    },
    warnings: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['level', 'message'],
        properties: {
          level: { type: 'string', enum: ['error', 'warning', 'info'] },
          message: { type: 'string' },
        },
      },
    },
  },
};

export function generationPrompt({
  pack,
  catalog,
  analysis,
  mappings,
  device,
  draft,
  references,
  refine,
  previousErrors,
}) {
  const approved = mappings
    .filter((m) => m.include)
    .map((m) => ({
      layout: m.layout,
      key: m.key,
      sampleValue: String(m.sample).slice(0, 100),
      valueType: m.type,
      quoted: !!m.quoted,
      hasSpaces: !!m.hasSpaces,
      position: m.pos || null,
      role: m.role,
      target: m.attr,
      status: m.status,
    }));
  const refText = references.length
    ? `\nThe user's own working parsers (style reference only — they do not override the knowledge pack):\n${references
        .slice(0, 3)
        .map((r) => `--- ${r.name} ---\n${r.xml.slice(0, 6000)}`)
        .join('\n')}`
    : '';
  return {
    system: `You generate FortiSIEM custom parser XML. Output must follow the knowledge pack exactly. Choose a parsing strategy that fits the real log format: key-value functions for simple key=value logs, per-field regex for quoted values that contain the separator, positional functions for delimited logs (WithQuotes when quoted values contain the separator), JSON function for JSON, anchored regexes for free text. Handle optional fields so a missing field does not break parsing. Every event must get an eventType. Put deviceTime conversion in. Put all regexes in CDATA. Include <testEvents> with the samples. Add short XML comments. Never claim the parser is validated in FortiSIEM.\n\n${packPrompt(pack, catalog)}${refText}`,
    user: `Device type: Vendor="${device.vendor}" Model="${device.model}"
Analysis: header=${analysis.header.type}, formats=${analysis.formats.join(', ')}, hazards=${analysis.hazards.join(', ') || 'none'}
Layouts: ${analysis.layouts.map((l) => `${l.id}: ${l.format}${l.tag ? ' tag=' + l.tag : ''}, events=${l.eventIdx.length}, classifier=${l.classifierField || 'none'}, values=${(l.classifierValues || []).slice(0, 15).join('|')}`).join('\n')}
User-approved mappings (target = attribute name, or local variable role: timestamp→deviceTime conversion, severity→eventSeverity, classifier→eventType selection):
${JSON.stringify(approved)}

A deterministic draft from the local engine is below. Improve it where it is wrong or weak (recognizer specificity, extraction strategy, timestamp, event types) but keep everything inside the knowledge pack:
${draft.xml}
${refine ? `\nUSER REFINEMENT REQUEST: ${refine}` : ''}${previousErrors?.length ? `\nYour previous XML failed these automatic checks — fix them:\n${previousErrors.map((e) => '- ' + e.message).join('\n')}` : ''}

Sample events:
${analysis.events
  .slice(0, 10)
  .map((e, i) => `[${i + 1}] ${e.slice(0, 1500)}`)
  .join('\n')}`,
  };
}

// ---------------- stage 3: review ----------------
export const reviewSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['summary', 'findings'],
  properties: {
    summary: { type: 'string' },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['severity', 'area', 'message', 'suggestion'],
        properties: {
          severity: { type: 'string', enum: ['error', 'warning', 'info'] },
          area: {
            type: 'string',
            enum: [
              'xml',
              'recognizer',
              'patterns',
              'extraction',
              'mapping',
              'timestamp',
              'eventType',
              'optionalFields',
              'duplicates',
              'functions',
              'customAttributes',
              'other',
            ],
          },
          message: { type: 'string' },
          suggestion: { type: 'string' },
        },
      },
    },
  },
};

export function reviewPrompt({ pack, catalog, xml, issues, events }) {
  return {
    system: `You review FortiSIEM parser XML for errors before a SIEM engineer tests it. Be specific and practical. You cannot run FortiSIEM; never say the parser passed FortiSIEM validation.\n\n${packPrompt(pack, catalog)}`,
    user: `Review this parser against the samples. Check: XML structure, recognizer accuracy and specificity (parser order: first match wins), pattern definitions, regex correctness, field extraction, attribute mappings and types, timestamp conversion, event type assignment, optional/missing fields, duplicate mappings, unsupported functions, custom attributes that must be created.
Automatic checks already found:
${issues.map((i) => `- [${i.level}] ${i.message}`).join('\n') || '- none'}

XML:
${xml}

Samples:
${events
  .slice(0, 8)
  .map((e, i) => `[${i + 1}] ${e.slice(0, 1200)}`)
  .join('\n')}`,
  };
}
