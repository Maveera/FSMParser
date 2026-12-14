# Universal FortiSIEM AI Parser Studio

A web app that turns raw log samples from **any** source into a draft FortiSIEM custom parser (XML). Each draft comes with attribute mappings, automatic validation, an optional AI review (OpenAI) and FortiSIEM setup steps.

> Any log in → AI analysis → field mapping → FortiSIEM parser XML out.

**Live app:** https://maveera.github.io/FSMParser/

It runs entirely in your browser as a static site on GitHub Pages. There is no server and no shared database. It does **not** call the FortiSIEM REST API and does not deploy anything: you download the XML and configure it in FortiSIEM yourself.

## Using the hosted app

1. Open https://maveera.github.io/FSMParser/.
2. Optional: to use the AI engine, open **AI Settings** and paste your own OpenAI API key. Without a key, the built-in local engine is used and no data leaves your browser.
3. Go to **Universal Parser Generator**, paste or upload log samples, review the sanitized preview, check the attribute mappings, and generate.
4. Download the XML and follow the setup steps shown with it to add the parser in FortiSIEM (Validate, Test, Save, Enable, Apply).

Where your data is kept:

- History, settings, reference parsers, imported attributes and the API key are saved in **this browser's localStorage**. They are not shared between browsers or devices. Clearing site data deletes them.
- With the AI engine, sanitized log samples and the draft XML are sent from your browser to the API endpoint in AI Settings (OpenAI by default).
- Use an API key with a spending limit, and don't save it on shared computers. Anyone with access to your browser profile can read it.

## Deploying to GitHub Pages

The workflow in `.github/workflows/deploy.yml` lints, builds and deploys the site on every push to `main`.

One-time setup: in the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**. After that, every push to `main` updates the live app. You can follow each run in the **Actions** tab.

If you fork or rename the repository, nothing needs changing: the workflow reads the Pages sub-path (for example `/FSMParser`) and passes it to the build as `NEXT_PUBLIC_BASE_PATH`.

## Running locally

```bash
# Node.js 20+ (22 LTS recommended)
npm install
npm run dev          # http://localhost:3000
```

`npm run build` writes the static site to `out/`. To preview it, serve that folder with any static file server.

| Command                | What it does                                  |
| ---------------------- | --------------------------------------------- |
| `npm run dev`          | Start the dev server on http://localhost:3000 |
| `npm run build`        | Build the static site into `out/`             |
| `npm run lint`         | ESLint (Next.js rules)                        |
| `npm run format`       | Format all files with Prettier                |
| `npm run format:check` | Check formatting without changing files       |

Run `npm run lint` and `npm run format:check` before committing. The deploy workflow runs both and fails if either does.

## Workflow

1. **Select a FortiSIEM version** and the engine: AI, or local only.
2. **Paste or upload logs.** Add several samples from the same source, including different event types if you have them.
3. **Review the sanitized preview.** Passwords, tokens, cookies, session IDs, JWTs and emails are masked in your browser. The masks keep the same shape as the originals, so the regexes still work. You can also mask internal IPs, hostnames and usernames.
4. **Analysis.** Detects the vendor/product, log format (Syslog, CEF, LEEF, JSON, XML, key-value, CSV, free text), syslog header, timestamp, layouts, fields and parsing hazards (embedded commas, escaped quotes, nested JSON, optional fields and more).
5. **Attribute mapping.** Each field is labelled _Verified standard_, _Requires manual verification_, _Custom attribute_ or _Unmapped_. The AI can only choose attributes from the catalog. The JSON schema enforces this and the app checks it again.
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

- Everything runs in the browser. The API key is the user's own, kept in localStorage and sent only to the configured endpoint (https only). Error messages are scrubbed of key fragments.
- Logs are sanitized in the browser before analysis **and** before storage. History keeps sanitized samples only, and you can delete one draft or all of them.
- Input size limits and file-type checks on uploads.
- Pages use a `no-referrer` policy. GitHub Pages cannot send custom security headers, so `X-Frame-Options` and similar headers are not set.
- The Monaco editor is bundled with the site (copied from `monaco-editor` into `public/monaco`), so the editor does not depend on a CDN.

## Project layout

```
app/                    Next.js pages (Dashboard, Generator, History, Attribute Mapping, Docs, Settings)
lib/engine/             sanitize, analyze, mapping, generate, validate (+ simulation), FortiSIEM regex helpers
lib/knowledge/pack.js   Reference Knowledge Pack (per version)
lib/ai.js               OpenAI calls, JSON schemas and prompts (analysis, generation, review)
lib/pipeline.js         Orchestration: local engine + AI + validation
lib/api.js              In-browser API used by the pages (same routes the server used to have)
lib/db.js               Browser storage (localStorage)
.github/workflows/      GitHub Pages build and deploy
```

The app ships with no sample logs and no stored data. History starts empty in each browser.

## Limits to keep in mind

- The local simulation uses JavaScript regex. FortiSIEM compiles parsers to C++, so its regex behaviour may differ, especially for lookaheads.
- `toDateTime()` argument order, `collectAndSetAttrByJSON` path syntax and positional indexing are flagged for verification. Confirm them on the Built-in Functions pages for your version.
- Always run **Validate** and **Test** in FortiSIEM, and check parser order before enabling.
