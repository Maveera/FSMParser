import { analyzeLocal } from './engine/analyze.js';
import { suggestMappings, camelCustomName } from './engine/mapping.js';
import { generateLocal } from './engine/generate.js';
import { validateParser, summarizeIssues } from './engine/validate.js';
import { getPack } from './knowledge/pack.js';
import { getCatalog } from './catalog.js';
import { getReferenceParsersFull } from './db.js';
import {
  aiConfig,
  callAI,
  analysisSchema,
  analysisPrompt,
  generationSchema,
  generationPrompt,
  reviewSchema,
  reviewPrompt,
} from './ai.js';

const shouldUseAI = (engine) => engine !== 'local' && aiConfig().configured;

export async function runAnalysis({ text, version, device, engine }) {
  const { pack, exact } = getPack(version);
  const catalog = getCatalog(version);
  const local = analyzeLocal(text);
  let mappings = suggestMappings(local, catalog, device);
  const ai = { used: false, error: null, model: null };
  let aiAnalysis = null;

  if (shouldUseAI(engine)) {
    try {
      const names = catalog.filter((a) => !a.automatic).map((a) => a.name);
      const p = analysisPrompt({ pack, catalog, local, device, logs: local.events });
      const r = await callAI({ ...p, schema: analysisSchema(names), schemaName: 'log_analysis' });
      aiAnalysis = r.data;
      ai.used = true;
      ai.model = r.model;
      mappings = mergeAiMappings(mappings, aiAnalysis, catalog, device, local);
      if (aiAnalysis.vendor && aiAnalysis.vendorConfidence !== 'low')
        local.vendor = {
          vendor: aiAnalysis.vendor,
          model: aiAnalysis.product,
          category: aiAnalysis.deviceCategory,
          confidence: aiAnalysis.vendorConfidence,
          basis: aiAnalysis.vendorBasis,
          source: 'ai',
        };
      // AI may pick a better classifier per layout
      for (const l of aiAnalysis.layouts || []) {
        const layout = local.layouts.find((x) => x.id === l.id);
        const f = layout && local.fields.find((x) => x.layout === layout.id && x.key === l.eventTypeField);
        if (layout && f && f.key !== layout.classifierField) {
          layout.classifierField = f.key;
          layout.classifierValues = [
            ...new Set(layout.eventIdx.map((i) => local.perEvent[i]?.values?.[f.key]).filter(Boolean)),
          ].slice(0, 25);
          mappings.forEach((m) => {
            if (m.layout === layout.id) {
              if (m.key === f.key) {
                m.role = 'classifier';
              } else if (m.role === 'classifier') m.role = 'field';
            }
          });
        }
      }
    } catch (e) {
      ai.error = { code: e.code || 'ERROR', message: e.message };
    }
  }

  return {
    analysis: local,
    aiAnalysis,
    mappings,
    ai,
    pack: { id: pack.id, label: pack.label, exact },
    engine: ai.used ? 'ai' : 'local',
  };
}

function mergeAiMappings(mappings, ai, catalog, device, local) {
  const byId = new Map((ai.fields || []).map((f) => [f.fieldId, f]));
  const cat = new Map(catalog.map((a) => [a.name, a]));
  const used = new Set();
  return mappings.map((m) => {
    const a = byId.get(m.fieldId);
    if (!a) return m;
    const out = {
      ...m,
      meaning: a.meaning || m.meaning,
      role: a.role,
      securityRelevant: a.securityRelevant,
      socUseful: a.socUseful,
      confidence: a.confidence,
      aiNote: a.note,
    };
    if (a.role === 'timestamp') {
      out.attr = 'deviceTime';
      out.status = 'standard';
      out.include = true;
      return out;
    }
    if (a.attribute === 'UNMAPPED') {
      out.status = 'unmapped';
      out.attr = null;
      out.include = false;
      out.note = a.note || '';
      return out;
    }
    if (
      a.attribute === 'CUSTOM' ||
      a.role === 'action' ||
      (a.role === 'classifier' && !cat.has(a.attribute))
    ) {
      out.status = 'custom';
      out.include = true;
      out.attr = /^[A-Za-z][A-Za-z0-9]*$/.test(a.customAttributeName)
        ? a.customAttributeName
        : camelCustomName(device?.vendor || local.vendor.vendor, m.key);
      out.customType = a.customAttributeType || 'string';
      out.note = a.note || '';
      return out;
    }
    const c = cat.get(a.attribute);
    if (!c || c.automatic) {
      out.status = 'manual';
      out.attr = a.attribute;
      out.note = 'AI suggestion needs manual verification.';
      return out;
    }
    const k = `${m.layout}:${a.attribute}`;
    if (used.has(k) && a.attribute !== 'eventSeverity') {
      out.status = 'custom';
      out.attr = camelCustomName(device?.vendor || local.vendor.vendor, m.key);
      out.customType = a.customAttributeType || 'string';
      out.note = `${a.attribute} already used in this layout`;
      return out;
    }
    used.add(k);
    out.attr = a.attribute;
    out.include = true;
    out.status = c.verified && a.confidence !== 'low' ? 'standard' : 'manual';
    out.note = a.note || (c.verified ? '' : 'Attribute not confirmed against your FortiSIEM export.');
    if (a.role === 'severity') out.role = 'severity';
    return out;
  });
}

function sliceSection(xml, tag) {
  const a = xml.indexOf(`<${tag}`);
  const b = xml.indexOf(`</${tag}>`);
  if (a < 0) return '';
  if (b < 0) {
    const e = xml.indexOf('>', a);
    return xml.slice(a, e + 1);
  }
  return xml.slice(a, b + tag.length + 3);
}

export async function runGeneration({ analysis, mappings, device, version, engine, refine }) {
  const { pack, exact } = getPack(version);
  const catalog = getCatalog(version);
  const dev = {
    vendor: device?.vendor || analysis.vendor?.vendor || 'Unknown',
    model: device?.model || analysis.vendor?.model || 'Custom',
  };
  const draft = generateLocal({ analysis, mappings, device: dev });
  const ai = { used: false, error: null, model: null, repaired: false, review: null };
  let result = { ...draft, explanation: localExplanation(draft, analysis) };
  let validation = validateParser(draft.xml, { pack, catalog, customAttributes: draft.customAttributes });

  if (shouldUseAI(engine)) {
    try {
      const references = getReferenceParsersFull();
      let p = generationPrompt({ pack, catalog, analysis, mappings, device: dev, draft, references, refine });
      let r = await callAI({ ...p, schema: generationSchema, schemaName: 'fortisiem_parser' });
      let g = r.data;
      ai.used = true;
      ai.model = r.model;
      const customsFor = (gg) => mergeByName(gg.customAttributes || [], draft.customAttributes);
      let v = validateParser(g.xml, { pack, catalog, customAttributes: customsFor(g) });
      const errorCount = (issues) => issues.filter((i) => i.level === 'error').length;
      const blocking = v.issues.filter((i) => i.level === 'error');
      if (blocking.length) {
        p = generationPrompt({
          pack,
          catalog,
          analysis,
          mappings,
          device: dev,
          draft,
          references,
          refine,
          previousErrors: blocking,
        });
        r = await callAI({ ...p, schema: generationSchema, schemaName: 'fortisiem_parser' });
        const g2 = r.data;
        const v2 = validateParser(g2.xml, { pack, catalog, customAttributes: customsFor(g2) });
        ai.repaired = true;
        if (errorCount(v2.issues) <= blocking.length) {
          g = g2;
          v = v2;
        }
      }
      const aiErrors = errorCount(v.issues);
      const draftErrors = errorCount(validation.issues);
      if (aiErrors > draftErrors) {
        ai.error = {
          code: 'AI_WORSE',
          message: `AI output had ${aiErrors} blocking error(s); the local engine draft (${draftErrors}) is shown instead. You can regenerate or refine.`,
        };
        result.aiCandidateXml = g.xml;
      } else {
        result = {
          ...draft,
          engine: 'ai',
          xml: g.xml,
          sections: {
            patternDefinitions: sliceSection(g.xml, 'patternDefinitions'),
            eventFormatRecognizer: sliceSection(g.xml, 'eventFormatRecognizer'),
            parsingInstructions: sliceSection(g.xml, 'parsingInstructions'),
          },
          customAttributes: customsFor(g).filter((c) => g.xml.includes(c.name)),
          eventTypes: g.eventTypes.length ? g.eventTypes : draft.eventTypes,
          warnings: [
            ...g.warnings.map((w) => ({ ...w, code: 'AI' })),
            ...draft.warnings.filter((w) => ['TODATETIME', 'JSON_PATH', 'POS_INDEX'].includes(w.code)),
          ],
          explanation: { ...g.explanation, strategy: draft.strategy },
          localDraftXml: draft.xml,
        };
        validation = v;
      }
      // review stage
      try {
        const rp = reviewPrompt({
          pack,
          catalog,
          xml: result.xml,
          issues: validation.issues,
          events: analysis.events,
        });
        const rr = await callAI({ ...rp, schema: reviewSchema, schemaName: 'parser_review' });
        ai.review = rr.data;
      } catch (e) {
        ai.review = { summary: `AI review unavailable: ${e.message}`, findings: [] };
      }
    } catch (e) {
      ai.error = { code: e.code || 'ERROR', message: e.message };
    }
  }

  return {
    ...result,
    deviceType: { ...dev, version: 'ANY' },
    validation: {
      issues: validation.issues,
      simulation: validation.simulation,
      summary: summarizeIssues(validation.issues),
    },
    ai,
    pack: { id: pack.id, label: pack.label, exact },
    engine: result.engine || 'local',
    configSteps: configSteps(dev, result),
  };
}

function mergeByName(a, b) {
  const m = new Map();
  [...b, ...a].forEach((x) => m.set(x.name, x));
  return [...m.values()];
}

function localExplanation(draft, analysis) {
  return {
    sections: [
      {
        section: 'deviceType',
        purpose: `Tells FortiSIEM this parser belongs to ${draft.deviceType.vendor} ${draft.deviceType.model}. Matching events create or update a CMDB device of this type.`,
      },
      {
        section: 'patternDefinitions',
        purpose:
          'Local regex building blocks used by the recognizer and parsing instructions (for example quoted values).',
      },
      {
        section: 'eventFormatRecognizer',
        purpose:
          'A regex FortiSIEM runs on every incoming log. Parsers are tried top to bottom; the first one whose recognizer matches parses the log.',
      },
      {
        section: 'testEvents',
        purpose: 'Sanitized samples used by the FortiSIEM Test button and by the parser-order check.',
      },
      {
        section: 'parsingInstructions',
        purpose:
          'Steps that split the header, extract fields, convert the timestamp and set event attributes and eventType.',
      },
    ],
    recognizer: `The recognizer looks for text that only this source produces: ${draft.sections.eventFormatRecognizer.replace(/<\/?eventFormatRecognizer>|<!\[CDATA\[|\]\]>/g, '')}. Make sure no parser above it in the list also matches these logs.`,
    header:
      analysis.header.type === 'none'
        ? 'No syslog header was found, so the raw message is parsed directly.'
        : `The ${analysis.header.type} syslog header is matched first; the month, day and time go into local variables and the rest of the line goes into _body.`,
    timestamp:
      'deviceTime is built with toDateTime() from the timestamp fields. Check the argument order for your FortiSIEM version.',
    fieldMapping: draft.strategy.join(' '),
    eventType:
      draft.eventTypes.length > 1
        ? `eventType is chosen with <choose>/<when> on the event ID field, with a Generic fallback for values not seen in the samples.`
        : 'A single eventType is assigned because no event ID field was found.',
    testing:
      'In FortiSIEM: Admin > Device Support > Parsers > New, paste the sections, click Validate, then Test. All test events must pass with this parser as the used parser before you Save, Enable and Apply.',
    strategy: draft.strategy,
  };
}

function configSteps(dev, result) {
  const steps = [];
  steps.push(
    `Check Admin > Device Support > Devices/Apps for ${dev.vendor} ${dev.model}. If it does not exist, click New and create it (Vendor "${dev.vendor}", Model "${dev.model}").`,
  );
  if (result.customAttributes?.length)
    steps.push(
      `Create ${result.customAttributes.length} custom event attribute(s) in Admin > Device Support > Event Attributes (listed in "Required custom attributes").`,
    );
  if (result.eventTypes?.length)
    steps.push(
      `Create the ${result.eventTypes.length} event type(s) in Resources > Event Types (or Admin > Device Support > Event Types, depending on version) with the right category and severity.`,
    );
  steps.push(
    'Go to Admin > Device Support > Parsers, select an existing parser and click New. The new parser is added right after the selected one and starts disabled.',
  );
  steps.push(
    'Enter the parser name, choose the Device Type, and paste Pattern Definitions, Event Format Recognizer and Parsing Instructions (or the full XML where your version allows it).',
  );
  steps.push('Click Validate and fix any errors.');
  steps.push(
    'Click Test. Each test event must show Passed, with this parser as both Expected and Used parser.',
  );
  steps.push('Click < Back, then Save.');
  steps.push('Click Enable, then Apply to push the parser to all nodes.');
  steps.push(
    'Check parser order: parsers are matched top to bottom and the first match wins. A parser cannot be enabled if its test events are caught by a parser above it. Logs that match no parser get Unknown_Event_Type.',
  );
  return steps;
}
