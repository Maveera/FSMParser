// Serves Monaco from /public so the editor works without internet access (air-gapped SOCs).
const fs = require('fs');
const path = require('path');
const src = path.join(__dirname, '..', 'node_modules', 'monaco-editor', 'min', 'vs');
const dst = path.join(__dirname, '..', 'public', 'monaco', 'vs');
if (!fs.existsSync(src)) {
  console.log('monaco-editor not installed; editor will fall back to CDN');
  process.exit(0);
}
if (fs.existsSync(path.join(dst, 'loader.js'))) process.exit(0);
fs.cpSync(src, dst, { recursive: true });
console.log('Monaco copied to public/monaco/vs');
