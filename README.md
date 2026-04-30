# FortiSIEM Parser Portal 1.0

A single-page training and utility portal for learning and testing FortiSIEM parser workflows.

## Project Structure

- `fortisiem_parser_site_6.html` - Main page markup
- `styles.css` - Styling (desktop + mobile responsive)
- `script.js` - Interactions (tabs, regex tester, quiz, parser generator, mobile nav)

## Features

- Interactive **Parser Lab** with:
  - XML parser examples
  - Regex tester
  - Log format reference
  - KV parser sample
  - JSON parser sample
- **Practice Session** question bank with scoring
- **Parser Generator** UI with provider-specific key management
- Responsive header with mobile hamburger menu
- Fixed footer with custom branding/link layout

## Run Locally

No build step is required.

1. Open `fortisiem_parser_site_6.html` in any modern browser.
2. Ensure `styles.css` and `script.js` are in the same folder.

## Notes

- API keys are stored locally per provider and page context in browser storage.
- For best results after UI/CSS updates, do a hard refresh (`Ctrl + F5`).

## Customization

- Update content in `fortisiem_parser_site_6.html`
- Update theme/layout in `styles.css`
- Update logic and behavior in `script.js`
