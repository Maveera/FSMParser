# Universal FortiSIEM AI Parser Studio

A web app that turns raw log samples from **any** source into a draft FortiSIEM custom parser (XML), using the OpenAI API through a secure backend. Each draft comes with attribute mappings, automatic validation, an AI review and FortiSIEM setup steps.

> Any log in → AI analysis → field mapping → FortiSIEM parser XML out.

It does **not** call the FortiSIEM REST API and does not deploy anything. You download the XML and configure it in FortiSIEM yourself.

## Quick start

```bash
# Node.js 20+ (22 LTS recommended)
npm install
cp .env.example .env.local      # then put your key in OPENAI_API_KEY
npm run build && npm start      # http://localhost:3000
# or for development: npm run dev
```

Without `OPENAI_API_KEY` the app still works. It uses the built-in local engine, and nothing leaves the server.

| Variable          | Purpose                                                                           |
| ----------------- | --------------------------------------------------------------------------------- |
| `OPENAI_API_KEY`  | Server-side only. Never sent to the browser.                                      |
| `OPENAI_MODEL`    | Default model (changeable in **AI Settings**). Must support structured outputs.   |
| `OPENAI_BASE_URL` | Optional OpenAI-compatible endpoint.                                              |
| `DATABASE_PATH`   | SQLite file (default `./data/parser-studio.db`).                                  |
| `ADMIN_TOKEN`     | Optional. If set, changing settings or the attribute catalog requires this token. |

## Development

| Command                       | What it does                                  |
| ----------------------------- | --------------------------------------------- |
| `npm run dev`                 | Start the dev server on http://localhost:3000 |
| `npm run build` / `npm start` | Production build and server                   |
| `npm run lint`                | ESLint (Next.js rules)                        |
| `npm run format`              | Format all files with Prettier                |
| `npm run format:check`        | Check formatting without changing files       |

Run `npm run lint` and `npm run format:check` before committing.

## Workflow

1. **Select a FortiSIEM version** and the engine: AI, or local only.
2. **Paste or upload logs.** Add several samples from the same source, including different event types if you have them.
3. **Review the sanitized preview.** Passwords, tokens, cookies, session IDs, JWTs and emails are masked on the server. The masks keep the same shape as the originals, so the regexes still work. You can also mask internal IPs, hostnames and usernames.
4. **Analysis.** Detects the vendor/product, log format (Syslog, CEF, LEEF, JSON, XML, key-value, CSV, free text), syslog header, timestamp, layouts, fields and parsing hazards (embedded commas, escaped quotes, nested JSON, optional fields and more).
5. **Attribute mapping.** Each field is labelled _Verified standard_, _Requires manual verification_, _Custom attribute_ or _Unmapped_. The AI can only choose attributes from the catalog. The JSON schema enforces this and the server checks it again.
6. **Generate.** The local engine builds a draft that fits the log format. The AI improves it within the knowledge pack. If the AI version fails the automatic checks, it gets one repair attempt. If it is still worse than the local draft, the local draft is used.
7. **Validation**, in three separate parts:
   - **Automatic checks** (no AI): XML syntax, required sections, allowed functions, catalog attributes, pattern references, regex compile, duplicates, eventType present, and whether the recognizer matches every test event.
   - **Local simulation**: runs the parser approximately on each test event and shows the attributes it sets.
   - **AI review**: findings with suggestions.
   - None of these count as FortiSIEM validation. Only FortiSIEM's **Validate** and **Test** buttons do.
8. **Output.** Full XML (editable, with re-check), the three GUI sections, required custom attributes (CSV), event types, device type, explanation, test payload and the setup steps. You can download the XML, refine and regenerate, or reopen the draft later from **Parser History**.

## Parsing strategies (chosen from the real log structure)

| Log structure                               | Extraction                                                                            |
| ------------------------------------------- | ------------------------------------------------------------------------------------- |
| Syslog RFC 3164 / 5424 / ISO header         | Header regex → `_mon/_day/_time/_reptHost`, body → `_body`                            |
| Simple `key=value`                          | `collectAndSetAttrByKeyValuePair`                                                     |
| `key="value"` with separators inside quotes | One `collectFieldsByRegex` per field (quote-aware pattern, escaped `""` supported)    |
| CEF / LEEF                                  | Header regex + extension key-value pairs; values with spaces by regex                 |
| JSON (nested)                               | `collectAndSetAttrByJSON` with key paths (flagged for verification)                   |
| CSV / delimited                             | `collectAndSetAttrByPos` or `…PosWithQuotes` when quoted values contain the separator |
| XML                                         | One regex per element / attribute                                                     |
| Free text                                   | Regex anchored on the fixed word in front of each value                               |
| Several layouts in one input                | Layout detection + `<when>` branch per layout                                         |
| Event ID field present                      | `<choose>/<when>` → one eventType per value, plus a Generic fallback                  |

## Knowledge pack and official documentation

`lib/knowledge/pack.js` holds the parser structure, functions, built-in patterns and the attribute catalog for FortiSIEM 7.4.x. Each entry is flagged `verified: true` only when it was confirmed on an official docs.fortinet.com page listed in the pack. Everything else is flagged for manual verification in the UI and in validation results.

To make the catalog authoritative for **your** system, export **Admin > Device Support > Event Attributes** and import it on the **Attribute Mapping** page. Imported attributes count as verified.

**Reference parsers** (AI Settings): add two or more of your own working parsers. The AI uses them as style references only.

## Security

- The API key is read only by server code (`lib/ai.js`). It never appears in responses, and error messages are scrubbed.
- Logs are sanitized on the server before analysis **and** before storage. History keeps sanitized samples only, and you can delete one draft or all of them.
- Request size limits, per-IP rate limiting on AI routes, and file-type checks on uploads.
- Security headers: `X-Frame-Options`, `nosniff`, `no-referrer`.
- The Monaco editor is served locally from `/public/monaco`, so it works offline or air-gapped.

## Project layout

```
app/                    Next.js pages (Dashboard, Generator, History, Attribute Mapping, Docs, Settings) + API routes
lib/engine/             sanitize, analyze, mapping, generate, validate (+ simulation), FortiSIEM regex helpers
lib/knowledge/pack.js   Reference Knowledge Pack (per version)
lib/ai.js               OpenAI calls, JSON schemas and prompts (analysis, generation, review)
lib/pipeline.js         Orchestration: local engine + AI + validation
lib/db.js               SQLite (better-sqlite3)
```

The app ships with no sample logs and no stored data. History starts empty; the database is created on first run.

## Limits to keep in mind

- The local simulation uses JavaScript regex. FortiSIEM compiles parsers to C++, so its regex behaviour may differ, especially for lookaheads.
- `toDateTime()` argument order, `collectAndSetAttrByJSON` path syntax and positional indexing are flagged for verification. Confirm them on the Built-in Functions pages for your version.
- Always run **Validate** and **Test** in FortiSIEM, and check parser order before enabling.
