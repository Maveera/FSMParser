// Tab switching
function switchTab(id) {
  document.querySelectorAll('.lab-tab').forEach((t,i) => {
    const ids = ['xml','regex','formats','kv','json'];
    t.classList.toggle('active', ids[i] === id);
  });
  document.querySelectorAll('.lab-pane').forEach(p => p.classList.remove('active'));
  document.getElementById('tab-' + id).classList.add('active');
}

// Copy code
function copyCode(id) {
  const el = document.getElementById(id);
  const text = el.innerText;
  navigator.clipboard.writeText(text).then(() => {
    const btn = el.closest('.code-editor').querySelector('.code-copy');
    btn.textContent = 'Copied!';
    setTimeout(() => btn.textContent = 'Copy', 1500);
  });
}

// Mobile nav toggle
const navToggle = document.getElementById('navToggle');
const navLinks = document.getElementById('navLinks');
if (navToggle && navLinks) {
  navToggle.addEventListener('click', () => {
    const open = navLinks.classList.toggle('open');
    navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  navLinks.querySelectorAll('a').forEach(a => {
    a.addEventListener('click', () => {
      navLinks.classList.remove('open');
      navToggle.setAttribute('aria-expanded', 'false');
    });
  });
}

// Regex tester
function testRegex() {
  const patStr = document.getElementById('rx-pattern').value.trim();
  const log = document.getElementById('rx-log').value;
  const res = document.getElementById('rx-result');
  if (!patStr) { res.innerHTML = '<span class="match-none">Enter a pattern.</span>'; return; }
  try {
    // Convert named group (?P<name>...) to JS (?<name>...)
    const jsPattern = patStr.replace(/\(\?P</g, '(?<');

    // Support /pattern/flags format; fallback to raw pattern with multiline mode
    let source = jsPattern;
    let flags = 'm';
    const literal = jsPattern.match(/^\/([\s\S]+)\/([gimsuy]*)$/);
    if (literal) {
      source = literal[1];
      flags = literal[2] || 'm';
      if (!flags.includes('m')) flags += 'm';
    }

    const baseRx = new RegExp(source, flags);
    const globalFlags = flags.includes('g') ? flags : flags + 'g';
    const globalRx = new RegExp(source, globalFlags);
    const matches = Array.from(log.matchAll(globalRx));

    if (matches.length) {
      const first = matches[0];
      let html = `<span class="match-found">✓ MATCH FOUND — ${matches.length} match(es)</span>\n`;
      if (first.groups && Object.keys(first.groups).length) {
        html += '\nNamed groups (first match):\n';
        for (const [k,v] of Object.entries(first.groups)) {
          html += `  ${k} = <span class="match-group">${v}</span>\n`;
        }
      }
      html += `\nFirst full match: <span class="match-group">${first[0]}</span>`;
      res.innerHTML = html;
    } else {
      // Keep a direct test for clarity in edge cases
      const m = log.match(baseRx);
      if (m) {
        res.innerHTML = `<span class="match-found">✓ MATCH FOUND</span>\n\nFirst full match: <span class="match-group">${m[0]}</span>`;
      } else {
        res.innerHTML = '<span class="match-none">✗ NO MATCH — check pattern or log text</span>';
      }
    }
  } catch(e) {
    res.innerHTML = `<span class="match-none">✗ REGEX ERROR: ${e.message}</span>`;
  }
}

// Snippet loader
const snippets = {
  ip:  { p: '(?P<srcIpAddr>\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}\\.\\d{1,3})', l: 'src=192.168.10.5 dst=8.8.8.8' },
  mac: { p: '(?P<srcMacAddr>[0-9A-Fa-f]{2}(?::[0-9A-Fa-f]{2}){5})', l: 'mac=aa:bb:cc:dd:ee:ff interface=eth0' },
  ts:  { p: '(?P<eventTime>\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2})', l: '2024-03-15T14:22:07 user=admin action=login' },
  kv:  { p: '(?P<key>\\w+)=(?P<val>[^\\s]+)', l: 'action=allow protocol=TCP srcport=52341' },
  sev: { p: '<(?P<priority>\\d{1,3})>', l: '<134>Mar 15 14:22:07 fw01 kernel: firewall ACCEPT' }
};
function loadSnippet(k) {
  document.getElementById('rx-pattern').value = snippets[k].p;
  document.getElementById('rx-log').value = snippets[k].l;
  testRegex();
}

// Progress bar
window.addEventListener('scroll', () => {
  const h = document.documentElement;
  const pct = (h.scrollTop / (h.scrollHeight - h.clientHeight)) * 100;
  document.getElementById('prog').style.width = pct + '%';
});

// Scroll reveal
if ('IntersectionObserver' in window) {
  const obs = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('visible'); });
  }, { threshold: 0.1 });
  document.querySelectorAll('.reveal').forEach(el => obs.observe(el));
} else {
  // Fallback for environments where observer support is limited
  document.querySelectorAll('.reveal').forEach(el => el.classList.add('visible'));
}

// Auto-test on Enter
document.getElementById('rx-pattern')?.addEventListener('keydown', e => { if(e.key==='Enter') testRegex(); });
document.getElementById('rx-log')?.addEventListener('keydown', e => {
  // Allow newline in textarea; Ctrl/Cmd+Enter triggers test
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) testRegex();
});

// 
// PRACTICE SESSION — Question Bank
// 
const qBank = [
  // MODULE 2 — Regex
  { mod: 2, modLabel: 'Regex', type: 'mcq',
    text: 'Which named capture group pattern correctly extracts an IPv4 address for FortiSIEM?',
    options: [
      '(?P<srcIpAddr>\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}\\.\\d{1,3})',
      '(?<srcIpAddr>\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}\\.\\d{1,3})',
      '(srcIpAddr:\\d+\\.\\d+\\.\\d+\\.\\d+)',
      '[srcIpAddr=\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}]'
    ],
    answer: 0,
    explain: 'FortiSIEM uses Python-style named groups: (?P<name>pattern). JS-style (?<name>) is not supported in FortiSIEM XML parsers.'
  },
  { mod: 2, modLabel: 'Regex', type: 'mcq',
    text: 'Given log: <134>Apr 10 14:22:07 fw01 — what does the number 134 represent?',
    log: '<134>Apr 10 14:22:07 fw01 kernel: DENY src=10.0.0.1',
    options: [
      'A syslog PRI value encoding facility (16) and severity (6)',
      'The TCP source port of the sending device',
      'A FortiSIEM event ID',
      'The process ID of the logging daemon'
    ],
    answer: 0,
    explain: 'Syslog PRI = (facility × 8) + severity. 134 = (16 × 8) + 6 → facility 16 (local0), severity 6 (informational). Module 10 covers using this to calculate eventSeverity.'
  },
  { mod: 2, modLabel: 'Regex', type: 'mcq',
    text: 'Which regex correctly matches a MAC address like aa:bb:cc:dd:ee:ff?',
    options: [
      '[0-9A-Fa-f]{2}(:[0-9A-Fa-f]{2}){5}',
      '([0-9a-f]{6}:){2}[0-9a-f]{6}',
      '[0-9A-F]{12}',
      '\\d{2}:\\d{2}:\\d{2}:\\d{2}:\\d{2}:\\d{2}'
    ],
    answer: 0,
    explain: 'A MAC address is 6 groups of 2 hex chars (0-9, A-F, a-f) separated by colons. [0-9A-Fa-f]{2}(:[0-9A-Fa-f]{2}){5} is the correct pattern.'
  },
  { mod: 2, modLabel: 'Regex', type: 'fill',
    text: 'Complete the regex named group to capture a destination port number into the FortiSIEM attribute destIpPort:',
    log: 'DENY src=10.0.0.1 dport=443 proto=TCP',
    prefix: '(?P<', suffix: '>\\d{1,5})',
    answer: 'destIpPort',
    explain: 'FortiSIEM attribute for destination port is destIpPort. The full pattern: (?P<destIpPort>\\d{1,5})'
  },

  // MODULE 3 — Event Format Recognizers
  { mod: 3, modLabel: 'EFR', type: 'mcq',
    text: 'An Event Format Recognizer (EFR) in FortiSIEM is used to:',
    options: [
      'Identify which parser to apply by matching patterns in the incoming log header',
      'Extract field values from log messages using regex',
      'Define CMDB device categories for discovered assets',
      'Map raw log severity to FortiSIEM event severity levels'
    ],
    answer: 0,
    explain: 'The EFR runs first — it matches the log source (vendor/model) so FortiSIEM knows which parser to apply. Field extraction happens in the parsingInstructions block.'
  },
  { mod: 3, modLabel: 'EFR', type: 'mcq',
    text: 'Which log line would a CEF Event Format Recognizer match?',
    options: [
      'CEF:0|Vendor|Product|1.0|100|Deny|7|src=10.0.0.1',
      '<134>Apr 10 14:22:07 fw01 DENY src=10.0.0.1',
      'LEEF:2.0|Vendor|Product|1.0|Deny|src=10.0.0.1',
      '{"event":"deny","src":"10.0.0.1"}'
    ],
    answer: 0,
    explain: 'CEF logs begin with "CEF:" followed by version and pipe-delimited header fields. The EFR matches on this prefix string.'
  },

  // MODULE 4 — Parsing Instructions
  { mod: 4, modLabel: 'Parsing', type: 'mcq',
    text: 'In a FortiSIEM parser, which function extracts multiple fields from a log line using a regex pattern?',
    options: [
      'collectFieldsByRegex()',
      'parseFields()',
      'extractAttributes()',
      'regexMatch()'
    ],
    answer: 0,
    explain: 'collectFieldsByRegex() is the primary field extraction function. It takes src (usually $_rawmsg) and a format string containing named group patterns.'
  },
  { mod: 4, modLabel: 'Parsing', type: 'mcq',
    text: 'What does setEventAttribute() do in a FortiSIEM parser?',
    log: 'setEventAttribute(attr="eventSeverity", value="5")',
    options: [
      'Assigns a value to a normalized FortiSIEM event attribute',
      'Extracts a field from the raw log using regex',
      'Creates a new CMDB device entry',
      'Defines a global pattern for reuse across parsers'
    ],
    answer: 0,
    explain: 'setEventAttribute() writes a value to a FortiSIEM normalized event field. This is how extracted log data gets mapped to event attributes like srcIpAddr, eventSeverity, eventType etc.'
  },
  { mod: 4, modLabel: 'Parsing', type: 'fill',
    text: 'Fill in the variable that refers to the complete incoming raw log message in FortiSIEM parsers:',
    prefix: 'collectFieldsByRegex(src="', suffix: '", format="...")',
    answer: '$_rawmsg',
    explain: '$_rawmsg is the built-in FortiSIEM variable that contains the full raw log string received by the collector.'
  },

  // MODULE 5 — Switch-Case
  { mod: 5, modLabel: 'Switch-Case', type: 'mcq',
    text: 'In a FortiSIEM parser, a switch-case construct is used when:',
    options: [
      'The same device sends logs with variable structure requiring different parsing paths',
      'A log contains JSON that needs to be parsed with advanced functions',
      'You need to extract key=value pairs automatically',
      'The log format is a simple fixed-width value list'
    ],
    answer: 0,
    explain: 'Switch-case lets you branch on a field value (like subtype or action) to apply different event type mappings or extraction rules for logs from the same device.'
  },
  { mod: 5, modLabel: 'Switch-Case', type: 'mcq',
    text: 'Given: action=BLOCK in a parsed log. Which switch-case branch executes?',
    log: 'switch($action) {\n  case "ALLOW": setEventAttribute(attr="eventType",value="FW-Allow")\n  case "BLOCK": setEventAttribute(attr="eventType",value="FW-Block")\n  default: setEventAttribute(attr="eventType",value="FW-Unknown")\n}',
    options: [
      'case "BLOCK" → eventType = FW-Block',
      'case "ALLOW" → eventType = FW-Allow',
      'default → eventType = FW-Unknown',
      'Both ALLOW and BLOCK branches execute'
    ],
    answer: 0,
    explain: 'The switch evaluates $action. Since action=BLOCK, only the case "BLOCK" branch executes, setting eventType to FW-Block.'
  },

  // MODULE 6 — CMDB
  { mod: 6, modLabel: 'CMDB', type: 'mcq',
    text: 'When creating a new custom event type in FortiSIEM CMDB, which is the correct sequence?',
    options: [
      'Add device type → Define event category → Create event type → Map in parser',
      'Create parser first → CMDB auto-discovers event type',
      'Define event type → Add device type → Map in parser → Add event category',
      'Map in parser → Trigger discovery → CMDB populates automatically'
    ],
    answer: 0,
    explain: 'You must define the device type and event category in CMDB before the parser can reference them. The parser then maps log data to the pre-created event type.'
  },

  // MODULE 7 — Choose-When
  { mod: 7, modLabel: 'Choose-When', type: 'mcq',
    text: 'What is the key difference between switch-case and choose-when in FortiSIEM parsers?',
    options: [
      'Choose-when evaluates boolean expressions per branch; switch-case matches a single variable value',
      'Switch-case supports regex matching; choose-when only supports string equality',
      'Choose-when is only for JSON logs; switch-case is for KV logs',
      'There is no functional difference — they are interchangeable'
    ],
    answer: 0,
    explain: 'Choose-when allows each "when" branch to have its own independent boolean condition, while switch-case compares a single variable against fixed string values.'
  },

  // MODULE 8 — KV Logs
  { mod: 8, modLabel: 'KV Logs', type: 'mcq',
    text: 'Which function is best suited for parsing a FortiGate traffic log like: type=traffic subtype=forward srcip=10.0.0.1?',
    log: 'type=traffic subtype=forward srcip=10.0.0.1 dstip=8.8.8.8 proto=TCP dstport=443 action=accept',
    options: [
      'collectFieldsByKeyValuePairs()',
      'collectFieldsByRegex() with a large pattern',
      'parseJson()',
      'splitFields() with delimiter "|"'
    ],
    answer: 0,
    explain: 'collectFieldsByKeyValuePairs() automatically splits key=value pairs, eliminating the need for complex regex. It is the recommended approach for FortiGate and similar KV-format logs (Module 8).'
  },
  { mod: 8, modLabel: 'KV Logs', type: 'fill',
    text: 'For a log with space-separated key=value pairs, what kvDelimiter and pairDelimiter should you use?',
    log: 'action=allow srcip=10.0.0.5 dstip=8.8.8.8',
    prefix: 'collectFieldsByKeyValuePairs(src="$_rawmsg", kvDelimiter="', suffix: '", pairDelimiter=" ")',
    answer: '=',
    explain: 'kvDelimiter is the separator between key and value (=). pairDelimiter is what separates each pair (space in this case).'
  },

  // MODULE 9 — Value List
  { mod: 9, modLabel: 'Value List', type: 'mcq',
    text: 'A CSV log line arrives: 2024-04-10,BLOCK,10.0.0.1,8.8.8.8,443. Which approach is correct?',
    log: '2024-04-10,BLOCK,10.0.0.1,8.8.8.8,443',
    options: [
      'Use collectFieldsByRegex() with a pattern that captures positional groups: (?P<eventTime>[^,]+),(?P<action>[^,]+),(?P<srcIp>[^,]+)...',
      'Use collectFieldsByKeyValuePairs() with kvDelimiter=","',
      'Use parseJson() since commas indicate array format',
      'Manually call setEventAttribute() for each fixed position'
    ],
    answer: 0,
    explain: 'CSV/value list logs have no keys — only positional values. Use collectFieldsByRegex() with ordered named capture groups matching each position. Module 9 covers this pattern in detail.'
  },

  // MODULE 10 — Advanced
  { mod: 10, modLabel: 'Advanced', type: 'mcq',
    text: 'How do you extract the value of src from this JSON log in a FortiSIEM parser?',
    log: '{"event":{"timestamp":"2024-04-10T14:22:07Z","src":"10.1.1.5","action":"BLOCK"}}',
    options: [
      '$parsed = parseJson($_rawmsg) → setEventAttribute(attr="srcIpAddr", value="$parsed.event.src")',
      'collectFieldsByRegex(src=$_rawmsg, format="{\\"src\\":\\"(?P<srcIpAddr>[^\\"]+)\\"}")',
      'collectFieldsByKeyValuePairs() with kvDelimiter=":"',
      'jsonExtract(path="event/src") assigns automatically to srcIpAddr'
    ],
    answer: 0,
    explain: 'parseJson() loads the entire JSON structure, then dot-notation ($parsed.event.src) navigates nested fields. This is the FortiSIEM standard approach for JSON logs (Module 10).'
  },
  { mod: 10, modLabel: 'Advanced', type: 'mcq',
    text: 'Syslog PRI value is 165. What is the calculated eventSeverity (0–10 scale used in FortiSIEM)?',
    log: '<165>Apr 10 14:22:07 host app: login failed user=admin',
    options: [
      'Severity = PRI mod 8 = 5 → maps to FortiSIEM severity 5',
      'Severity = PRI / 8 = 20 → maps to FortiSIEM severity 10',
      'Severity = 165 directly',
      'Severity = 8 - (PRI mod 8) = 3'
    ],
    answer: 0,
    explain: 'Syslog severity = PRI mod 8. 165 mod 8 = 5 (notice). FortiSIEM maps 0=Emergency→10, 5=Notice→5, 7=Debug→1. Module 10 covers the severity calculation function.'
  }
];

let currentModule = 'all';
let questionStates = {}; // qIndex → {answered, correct}
let score = { correct: 0, total: 0 };

function getModules() {
  const mods = [...new Set(qBank.map(q => q.mod))];
  return mods.sort((a,b) => a-b);
}

function getFilteredQ() {
  if (currentModule === 'all') return qBank.map((q,i) => ({...q, idx: i}));
  return qBank.map((q,i) => ({...q, idx: i})).filter(q => q.mod === currentModule);
}

function buildModTabs() {
  const tabs = document.getElementById('modTabs');
  if (!tabs) return;
  const mods = getModules();
  tabs.innerHTML = `<div class="mod-tab ${currentModule==='all'?'active':''}" onclick="filterMod('all')">All Modules</div>`;
  mods.forEach(m => {
    const q = qBank.find(q => q.mod === m);
    tabs.innerHTML += `<div class="mod-tab ${currentModule===m?'active':''}" onclick="filterMod(${m})">M${m}: ${q.modLabel}</div>`;
  });
}

function filterMod(mod) {
  currentModule = mod;
  buildModTabs();
  renderQuestions();
}

function renderQuestions() {
  const area = document.getElementById('questionArea');
  const qs = getFilteredQ();
  updateScoreDisplay(qs);
  if (!qs.length) { area.innerHTML = '<p style="color:var(--text-muted);font-size:13px">No questions for this filter.</p>'; return; }

  area.innerHTML = qs.map((q, i) => {
    const state = questionStates[q.idx];
    if (q.type === 'mcq') {
      const isAnswered = !!state?.answered;
      return `<div class="question-card" id="qcard-${q.idx}">
        <div class="q-number">Q${i+1} · Module ${q.mod} — ${q.modLabel}</div>
        <div class="q-text">${q.text}</div>
        ${q.log ? `<div class="q-log">${escHtml(q.log)}</div>` : ''}
        <div class="q-options">
          ${q.options.map((opt, oi) => {
            let cls = 'q-option';
            if (isAnswered) {
              cls += ' disabled';
              if (oi === q.answer) cls += ' correct';
              else if (state.chosen === oi && state.chosen !== q.answer) cls += ' wrong';
            }
            return `<div class="${cls}" onclick="selectOption(${q.idx}, ${oi})" data-oi="${oi}">
              <span class="opt-key">${String.fromCharCode(65+oi)}</span>${opt}
            </div>`;
          }).join('')}
        </div>
        ${isAnswered ? `<div class="q-explain show ${state.correct?'':'wrong-exp'}">
          ${state.correct ? '✓ Correct! ' : `✗ Incorrect. Correct answer: <strong>${String.fromCharCode(65+q.answer)}</strong>. `}${q.explain}
        </div>` : '<div class="q-explain" id="exp-'+q.idx+'"></div>'}
      </div>`;
    } else { // fill
      const fillState = questionStates[q.idx];
      const fillVal = fillState?.value || '';
      const isCorrect = !!fillState?.correct;
      const hasAttempt = !!fillState?.attempted;
      return `<div class="question-card" id="qcard-${q.idx}">
        <div class="q-number">Q${i+1} · Module ${q.mod} — ${q.modLabel} — Fill in the Blank</div>
        <div class="q-text">${q.text}</div>
        ${q.log ? `<div class="q-log">${escHtml(q.log)}</div>` : ''}
        <div class="fill-question">
          <code style="font-family:var(--mono);font-size:12px;color:var(--text-muted)">${escHtml(q.prefix)}</code>
          <input type="text" class="fill-input${hasAttempt ? (isCorrect?' correct':' wrong') : ''}"
            id="fill-${q.idx}" placeholder="type your answer" value="${escHtml(fillVal)}"
            ${isCorrect?'readonly':''} onkeydown="if(event.key==='Enter')checkAnswer()">
          <code style="font-family:var(--mono);font-size:12px;color:var(--text-muted)">${escHtml(q.suffix)}</code>
        </div>
        ${hasAttempt ? `<div class="q-explain show ${isCorrect?'':'wrong-exp'}">
          ${isCorrect ? '✓ Correct! ' : `✗ Incorrect. Try again. Correct answer: <strong>${escHtml(q.answer)}</strong>. `}${q.explain}
        </div>` : ''}
      </div>`;
    }
  }).join('');
  updateProgress(qs);
}

function escHtml(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function selectOption(qIdx, oi) {
  if (questionStates[qIdx]) return;
  // Clear previous selection in this card
  const card = document.getElementById('qcard-' + qIdx);
  card.querySelectorAll('.q-option').forEach(el => el.classList.remove('selected'));
  card.querySelectorAll('.q-option')[oi].classList.add('selected');
  card.dataset.chosen = oi;
}

function checkAnswer() {
  const qs = getFilteredQ();
  let anyChecked = false;
  qs.forEach(q => {
    if (questionStates[q.idx]?.answered) return; // already answered correctly/finalized
    if (q.type === 'mcq') {
      const card = document.getElementById('qcard-' + q.idx);
      if (!card || card.dataset.chosen === undefined || card.dataset.chosen === '') return;
      const chosen = parseInt(card.dataset.chosen);
      const correct = chosen === q.answer;
      questionStates[q.idx] = { answered: true, correct, chosen };
      if (correct) score.correct++;
      score.total++;
      anyChecked = true;
    } else {
      const inp = document.getElementById('fill-' + q.idx);
      if (!inp || !inp.value.trim()) return;
      const typed = inp.value.trim();
      const correct = typed.toLowerCase() === q.answer.toLowerCase();
      questionStates[q.idx] = { answered: correct, attempted: true, correct, value: typed };
      if (correct) {
        score.correct++;
        score.total++;
      }
      anyChecked = true;
    }
  });
  if (anyChecked) renderQuestions();
}

function resetQuiz() {
  questionStates = {};
  score = { correct: 0, total: 0 };
  renderQuestions();
}

function updateScoreDisplay(qs) {
  const answered = qs.filter(q => questionStates[q.idx]?.answered).length;
  const correct = qs.filter(q => questionStates[q.idx]?.correct).length;
  document.getElementById('scoreVal').textContent = answered ? `${correct} / ${answered}` : '0 / 0';
  const mod = currentModule === 'all' ? 'All Modules' : `Module ${currentModule}`;
  document.getElementById('qmeta').textContent = `${mod} — ${qs.length} Questions`;
}

function updateProgress(qs) {
  const answered = qs.filter(q => questionStates[q.idx]?.answered).length;
  const pct = qs.length ? (answered / qs.length * 100) : 0;
  document.getElementById('qProgress').style.width = pct + '%';
}

// Init quiz
buildModTabs();
renderQuestions();


// 
// PARSER GENERATOR — Provider Management
// 
let activeProvider = 'claude';
const PROVIDERS = ['claude','openai','gemini'];
const LS_PREFIX = `fortisiem_parser_key_${location.pathname}_`;
const providerMeta = {
  claude:  { label: 'Claude',  dot: '#c0392b' },
  openai:  { label: 'ChatGPT', dot: '#10a37f' },
  gemini:  { label: 'Gemini',  dot: '#4285f4' }
};

function providerStorageKey(p) {
  return LS_PREFIX + p;
}

function getProviderKey(p) {
  const inp = document.getElementById('key-' + p);
  const typed = inp?.value?.trim() || '';
  if (typed) return typed;
  try { return localStorage.getItem(providerStorageKey(p)) || ''; } catch(e) { return ''; }
}

function switchProvider(p) {
  activeProvider = p;
  document.querySelectorAll('.apikey-tab').forEach(t => t.classList.toggle('active', t.dataset.provider === p));
  document.querySelectorAll('.apikey-row').forEach(r => r.style.display = 'none');
  document.getElementById('key-row-' + p).style.display = 'flex';
  const meta = providerMeta[p];
  document.getElementById('activeBadge').querySelector('.provider-dot').style.background = meta.dot;
  document.getElementById('activeBadgeText').textContent = meta.label;
}

function toggleKey(p) {
  const inp = document.getElementById('key-' + p);
  inp.type = inp.type === 'password' ? 'text' : 'password';
}

function setKeyStatus(p, type, msg) {
  const el = document.getElementById('keystatus-' + p);
  if (el) { el.className = 'apikey-status ' + type; el.textContent = msg; }
}

PROVIDERS.forEach(p => {
  document.getElementById('key-' + p)?.addEventListener('keydown', e => { if (e.key === 'Enter') saveKey(p); });
});

// 
// PARSER GENERATOR — Sample logs
// 
const sampleLogs = {
  syslog: `<134>Apr 10 14:22:07 fw01 kernel: DENY src=192.168.1.5 dst=8.8.8.8 dport=443 proto=TCP uid=0 subj=system_u:system_r:kernel_t:s0
<134>Apr 10 14:22:09 fw01 kernel: ACCEPT src=10.0.0.15 dst=1.1.1.1 dport=53 proto=UDP`,

  fortigate: `date=2024-04-10 time=14:22:07 devname=FGT60F devid=FG60FTK1234567 logid=0001000014 type=traffic subtype=forward level=notice vd=root srcip=10.0.0.5 srcport=52341 srcintf="port1" dstip=8.8.8.8 dstport=443 dstintf="wan1" proto=6 action=accept policyid=1 policyname=Allow_Web bytes=2450 sentbyte=1200 rcvdbyte=1250 duration=10 user="" group="" utmaction=allow`,

  cef: `CEF:0|Fortinet|FortiGate|6.4|traffic:forward|Traffic Forward|3|src=10.0.0.5 spt=52341 dst=8.8.8.8 dpt=443 proto=TCP act=accept deviceExternalId=FG60FTK1234567 cs1=Allow_Web cs1Label=PolicyName cn1=2450 cn1Label=Bytes`,

  json: `{"timestamp":"2024-04-10T14:22:07Z","device":"CloudFW-01","event":{"type":"traffic","action":"BLOCK","src":{"ip":"192.168.1.100","port":54321},"dst":{"ip":"185.220.101.5","port":443},"proto":"TCP","bytes":1024,"severity":8,"user":"jdoe"}}`,

  leef: `LEEF:2.0|Fortinet|FortiSIEM|7.0|ThreatDetected|cat=Threat\tsrc=192.168.1.50\tdst=185.220.101.5\tsrcPort=49152\tdstPort=443\tproto=TCP\tusrName=jdoe\tseverity=9\turl=https://malicious.example.com`,

  palo: `Apr 10 14:22:07 pa-fw01 1,2024/04/10 14:22:07,007200001122,THREAT,vulnerability,2561,2024/04/10 14:22:07,10.0.0.5,8.8.8.8,0.0.0.0,0.0.0.0,Outbound,,,ssl,vsys1,trust,untrust,ethernet1/1,ethernet1/2,Log-to-SIEM,2024/04/10 14:22:07,12345,1,52341,443,0,0,0x0,tcp,deny,0,0,CVE-2024-1234,high,client-to-server`,

  cisco: `Apr 10 2024 14:22:07: %ASA-4-106023: Deny tcp src inside:192.168.1.5/52341 dst outside:185.220.101.5/443 by access-group "INSIDE_OUT" [0x0, 0x0]`,

  winev: `<Event xmlns="http://schemas.microsoft.com/win/2004/08/events/event"><System><EventID>4625</EventID><TimeCreated SystemTime="2024-04-10T14:22:07Z"/><Computer>WIN-DC01.corp.local</Computer></System><EventData><Data Name="TargetUserName">jdoe</Data><Data Name="IpAddress">192.168.1.100</Data><Data Name="FailureReason">%%2313</Data><Data Name="LogonType">3</Data></EventData></Event>`
};

function loadSample(key) {
  document.getElementById('rawLogInput').value = sampleLogs[key] || '';
  const hints = { syslog:'syslog', fortigate:'kv', cef:'cef', json:'json', leef:'leef', palo:'custom', cisco:'syslog', winev:'custom' };
  document.getElementById('fmtHint').value = hints[key] || 'auto';
  const vendors = { syslog:'Generic Linux', fortigate:'Fortinet / FortiGate', cef:'Fortinet / FortiGate', json:'Cloud Firewall', leef:'Fortinet / FortiSIEM', palo:'Palo Alto Networks', cisco:'Cisco / ASA', winev:'Microsoft / Windows' };
  document.getElementById('vendorInput').value = vendors[key] || '';
}

// 
// PARSER GENERATOR — AI Generation (Multi-Provider)
// 
function setGenStatus(state, text) {
  const dot = document.getElementById('statusDot');
  dot.className = 'gen-status-dot' + (state ? ' ' + state : '');
  document.getElementById('statusText').textContent = text;
}

const SYSTEM_PROMPT = `You are a FortiSIEM 1.0 parser engineer. Generate EXACT FortiSIEM XML parsers that match the real FortiSIEM parser schema.

STRICT OUTPUT — ONLY valid JSON, no markdown, no preamble:
{"detectedFormat":"syslog|kv|cef|leef|json|csv|custom","vendorGuess":"string","modelGuess":"string","eventTypeBase":"string","fields":[{"raw":"field","fortisiem":"attr","type":"IP|Port|Integer|String|Timestamp|MAC|URL","sample":"val"}],"parserXml":"COMPLETE XML as single escaped string with \\n for newlines and \\" for quotes"}

 REAL FORTISIEM XML SCHEMA — FOLLOW EXACTLY 

GLOBAL PATTERNS BLOCK (before eventFormatRecognizer):
<patternDefinitions>
  <pattern name="patYear"><![CDATA[\\d{4}]]></pattern>
  <pattern name="patHostName"><![CDATA[[A-Za-z](?:[0-9A-Za-z.-]*[0-9A-Za-z])?]]></pattern>
</patternDefinitions>

GLOBAL PATTERN REFERENCES use <:gPatName> syntax (NOT regex named groups):
  <:gPatSyslogPRI>   — syslog PRI field e.g. <134>
  <:gPatMon>         — month abbreviation e.g. Apr
  <:gPatDay>         — day e.g. 10
  <:gPatTime>        — time HH:MM:SS
  <:gPatWeekday>     — day of week
  <:gPatIpAddr>      — IP address pattern
  <:gPatMACAddr>     — MAC address
  <:gPatInt>         — integer
  <:gPatStr>         — non-space string

CAPTURE FIELDS in regex use <fieldName:patternRef> syntax:
  <reptDevName:patHostName>   — captures into reptDevName using patHostName pattern
  <_reptIp:gPatIpAddr>        — captures into _reptIp using gPatIpAddr pattern
  <srcIpAddr:gPatIpAddr>      — captures into srcIpAddr
  <destIpAddr:gPatIpAddr>     — captures into destIpAddr
  <srcIpPort:gPatInt>         — captures into srcIpPort
  <destIpPort:gPatInt>        — captures into destIpPort
  <user:gPatStr>              — captures into user
  <proto:gPatStr>             — captures into proto
  <eventName:gPatStr>         — captures into eventName

eventFormatRecognizer uses CDATA with <:pattern> references:
<eventFormatRecognizer><![CDATA[pattern with <:gPatXxx> references]]></eventFormatRecognizer>

PARSING INSTRUCTIONS use XML elements (NOT function calls):
<parsingInstructions>
  <switch>
    <case>
      <collectFieldsByRegex src="$_rawmsg">
        <regex><![CDATA[regex with <fieldName:patRef> capture syntax]]></regex>
      </collectFieldsByRegex>
      <setEventAttribute attr="attributeName">value or $variable</setEventAttribute>
    </case>
    <default/>
  </switch>
  <when test="exist fieldName">
    <when test="$fieldName != '127.0.0.1'">
      <setEventAttribute attr="reptDevIpAddr">$fieldName</setEventAttribute>
    </when>
  </when>
</parsingInstructions>

FULL PARSER STRUCTURE:
<?xml version="1.0" encoding="UTF-8"?>
<deviceEventMap>
  <patternDefinitions>
    <!-- local patterns here -->
  </patternDefinitions>
  <eventFormatRecognizer><![CDATA[...match pattern...]]></eventFormatRecognizer>
  <deviceType vendor="VendorName" model="ModelName" version="ANY"/>
  <parserList>
    <parser>
      <evtType>EventTypeName</evtType>
      <patternDefinitions>
        <!-- parser-local patterns -->
      </patternDefinitions>
      <parsingInstructions>
        <collectFieldsByRegex src="$_rawmsg">
          <regex><![CDATA[...]]></regex>
        </collectFieldsByRegex>
        <switch>
          <case>...</case>
          <default/>
        </switch>
        <when test="exist srcIpAddr">
          <setEventAttribute attr="eventSeverity">5</setEventAttribute>
        </when>
        <setEventAttribute attr="eventType">VendorName-ModelName-EventType</setEventAttribute>
        <setEventAttribute attr="reptDevIpAddr">$reptDevIpAddr</setEventAttribute>
      </parsingInstructions>
    </parser>
  </parserList>
</deviceEventMap>

FORTISIEM STANDARD EVENT ATTRIBUTES (use these exact names):
  reptDevIpAddr, reptDevName, srcIpAddr, destIpAddr, srcIpPort, destIpPort
  srcMacAddr, destMacAddr, user, hostName, proto, action
  eventSeverity (integer 0-10), eventType (string), eventName
  bytesSent, bytesRecv, duration, url, domain, fileName
  rawMessage, msg

LOG FORMAT SPECIFIC RULES:
- SYSLOG: EFR matches <:gPatSyslogPRI>? then date/time/host. Extract reptDevName and _reptIp in switch case. Use nested <when> to filter 127.0.0.1, 0.0.0.0, 255.255.255.255 before setting reptDevIpAddr.
- KV: collectFieldsByRegex with key=value capture groups for each field
- CEF: EFR matches ^CEF:\\d+\\|. Extract pipe fields positionally then extension KV pairs.
- JSON: Use collectFieldsByRegex to extract top-level JSON values with regex capture groups.
- LEEF: EFR matches ^LEEF:\\d+\\.\\d+\\|. Tab-separated extension fields.

Generate COMPLETE, IMPORTABLE XML. Never truncate. Use CDATA for all regex content.`;

async function callClaude(rawLog, vendor, fmt) {
  const key = getProviderKey('claude');
  const model = document.getElementById('model-claude').value;
  if (!key) throw new Error('No Claude API key — enter and click Save above');
  const resp = await fetch('https://api.anthropic.com/v1/messages', {
    method:'POST',
    headers:{'Content-Type':'application/json','anthropic-dangerous-direct-browser-access':'true'},
    body:JSON.stringify({model,max_tokens:4096,system:SYSTEM_PROMPT,
      messages:[{role:'user',content:buildUserPrompt(rawLog,vendor,fmt)}]})
  });
  if (!resp.ok){const e=await resp.text();throw new Error(`Claude API ${resp.status}: ${e.slice(0,200)}`);}
  const d=await resp.json();
  return d.content.filter(b=>b.type==='text').map(b=>b.text).join('');
}

async function callOpenAI(rawLog, vendor, fmt) {
  const key = getProviderKey('openai');
  const model = document.getElementById('model-openai').value;
  if (!key) throw new Error('No OpenAI API key — enter and click Save above');
  const resp = await fetch('https://api.openai.com/v1/chat/completions', {
    method:'POST',
    headers:{'Content-Type':'application/json','Authorization':`Bearer ${key}`},
    body:JSON.stringify({model,max_tokens:4096,
      messages:[{role:'system',content:SYSTEM_PROMPT},{role:'user',content:buildUserPrompt(rawLog,vendor,fmt)}]})
  });
  if (!resp.ok){const e=await resp.text();throw new Error(`OpenAI API ${resp.status}: ${e.slice(0,200)}`);}
  const d=await resp.json();
  return d.choices?.[0]?.message?.content||'';
}

async function callGemini(rawLog, vendor, fmt) {
  const key = getProviderKey('gemini');
  const model = document.getElementById('model-gemini').value;
  if (!key) throw new Error('No Gemini API key — enter and click Save above');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;

  // ── STEP 1: Get field analysis as JSON ──
  const step1Body = {
    contents:[{parts:[{text: SYSTEM_PROMPT + '\n\n' + buildUserPrompt(rawLog, vendor, fmt)}]}],
    generationConfig:{maxOutputTokens:4096, temperature:0.1,
      responseMimeType:'application/json'}   // Force JSON mode for Gemini
  };
  const r1 = await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(step1Body)});
  if (!r1.ok){const e=await r1.text();throw new Error(`Gemini API ${r1.status}: ${e.slice(0,300)}`);}
  const d1 = await r1.json();
  const text1 = d1.candidates?.[0]?.content?.parts?.[0]?.text||'';

  // Check if parserXml is non-empty in first response
  let parsed = tryParseResponse(text1, vendor, fmt);
  if (parsed && parsed.parserXml && parsed.parserXml.trim().length > 100) {
    return text1; // Good response, use it
  }

  // ── STEP 2: Dedicated XML-only call if parserXml missing/empty ──
  setGenStatus('active', 'Gemini: requesting XML in dedicated pass…');
  const step2Prompt = `You are a FortiSIEM 1.0 parser engineer.
Generate ONLY the raw XML parser for this log — no JSON wrapper, no explanation, no markdown fences.
Start directly with <?xml version="1.0" encoding="UTF-8"?> and end with </deviceEventMap>.

Raw Log:
${rawLog}
Vendor: ${vendor||'auto-detect'}
Format: ${fmt==='auto'?'auto-detect':fmt}

Use this EXACT FortiSIEM schema:
- <patternDefinitions> with <pattern name="..."><![CDATA[...]]></pattern>
- <eventFormatRecognizer><![CDATA[...]]></eventFormatRecognizer>
- <deviceType vendor="..." model="..." version="ANY"/>
- <parserList><parser><evtType>...</evtType><parsingInstructions>
- <collectFieldsByRegex src="$_rawmsg"><regex><![CDATA[...with <field:patRef> syntax...]]></regex></collectFieldsByRegex>
- <setEventAttribute attr="name">value</setEventAttribute>
- <when test="exist field"> / <when test="$field != 'val'">
- <switch><case>...</case><default/></switch>

Output raw XML ONLY. No markdown. No JSON.`;

  const r2 = await fetch(url,{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({
      contents:[{parts:[{text:step2Prompt}]}],
      generationConfig:{maxOutputTokens:4096, temperature:0.05}
    })
  });
  if (!r2.ok){const e=await r2.text();throw new Error(`Gemini XML pass ${r2.status}: ${e.slice(0,300)}`);}
  const d2 = await r2.json();
  const xmlText = d2.candidates?.[0]?.content?.parts?.[0]?.text||'';

  // Merge: use metadata from step1 JSON + XML from step2
  const meta1 = parsed || {};
  const cleanXml = xmlText.replace(/^```xml\s*/i,'').replace(/^```\s*/,'').replace(/\s*```$/,'').trim();
  return JSON.stringify({
    detectedFormat: meta1.detectedFormat || (fmt==='auto'?'custom':fmt),
    vendorGuess: meta1.vendorGuess || vendor || 'Custom',
    modelGuess: meta1.modelGuess || 'Device',
    eventTypeBase: meta1.eventTypeBase || 'Custom-Event',
    fields: meta1.fields || [],
    parserXml: cleanXml
  });
}

// Helper: try to parse AI response into our structure
function tryParseResponse(text, vendor, fmt) {
  if (!text) return null;
  let clean = text.replace(/^```json\s*/i,'').replace(/^```\s*/,'').replace(/\s*```$/,'').trim();
  const jS = clean.indexOf('{'), jE = clean.lastIndexOf('}');
  if (jS !== -1 && jE > jS) {
    try { return JSON.parse(clean.slice(jS, jE+1)); } catch(e) {}
  }
  return null;
}

function buildUserPrompt(rawLog, vendor, fmt) {
  return `Generate a complete, importable FortiSIEM 1.0 XML parser for this raw log.

RAW LOG:
${rawLog}

Vendor hint: ${vendor||'auto-detect from log'}
Format hint: ${fmt==='auto'?'auto-detect':fmt}

REFERENCE EXAMPLE — real FortiSIEM SyslogNG parser structure:
<patternDefinitions>
  <pattern name="patYear"><![CDATA[\\d{4}]]></pattern>
  <pattern name="patHostName"><![CDATA[[A-Za-z](?:[0-9A-Za-z.-]*[0-9A-Za-z])?]]></pattern>
  <pattern name="patWord"><![CDATA[\\S+]]></pattern>
  <pattern name="patInt"><![CDATA[\\d+]]></pattern>
  <pattern name="patIp"><![CDATA[\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}]]></pattern>
  <pattern name="patMac"><![CDATA[[0-9A-Fa-f]{2}(?::[0-9A-Fa-f]{2}){5}]]></pattern>
</patternDefinitions>
<eventFormatRecognizer><![CDATA[^\\s*<:gPatSyslogPRI>?(?:<:gPatWeekday>\\s+)?<:gPatMon>\\s+<:gPatDay>\\s+<:gPatTime>]]></eventFormatRecognizer>
<deviceType vendor="Vendor" model="Model" version="ANY"/>
<parserList>
  <parser>
    <evtType>Vendor-Model-EventType</evtType>
    <parsingInstructions>
      <collectFieldsByRegex src="$_rawmsg">
        <regex><![CDATA[<:gPatMon>\\s+<:gPatDay>\\s+<:gPatTime>\\s+<reptDevName:patHostName>\\s+<srcIpAddr:gPatIpAddr>\\s+<destIpAddr:gPatIpAddr>\\s+src_port=<srcIpPort:gPatInt>\\s+dst_port=<destIpPort:gPatInt>\\s+user=<user:patWord>\\s+proto=<proto:patWord>\\s+action=<action:patWord>\\s+bytes=<bytesSent:gPatInt>]]></regex>
      </collectFieldsByRegex>
      <setEventAttribute attr="reptDevIpAddr">$_reptIp</setEventAttribute>
      <setEventAttribute attr="reptDevName">$reptDevName</setEventAttribute>
      <setEventAttribute attr="srcIpAddr">$srcIpAddr</setEventAttribute>
      <setEventAttribute attr="destIpAddr">$destIpAddr</setEventAttribute>
      <setEventAttribute attr="srcIpPort">$srcIpPort</setEventAttribute>
      <setEventAttribute attr="destIpPort">$destIpPort</setEventAttribute>
      <setEventAttribute attr="user">$user</setEventAttribute>
      <setEventAttribute attr="proto">$proto</setEventAttribute>
      <setEventAttribute attr="action">$action</setEventAttribute>
      <setEventAttribute attr="bytesSent">$bytesSent</setEventAttribute>
      <setEventAttribute attr="eventType">Vendor-Model-EventType</setEventAttribute>
      <setEventAttribute attr="eventSeverity">5</setEventAttribute>
    </parsingInstructions>
  </parser>
</parserList>

 MANDATORY RULES — FOLLOW ALL 

1. collectFieldsByRegex MUST capture EVERY field present in the raw log using <fieldName:patRef> syntax inside CDATA.
   - For EACH field in the log (srcip, dstip, srcport, dstport, proto, action, user, bytes, duration, policyname, logid, devname, etc.) add a capture group.
   - Use <fieldName:gPatIpAddr> for IPs, <fieldName:gPatInt> for numbers, <fieldName:patWord> for strings.

2. setEventAttribute MUST be added for EVERY captured field AND all applicable FortiSIEM standard attributes:
   - ALWAYS include ALL of these that apply to the log:
     reptDevIpAddr, reptDevName, srcIpAddr, destIpAddr, srcIpPort, destIpPort,
     srcMacAddr, destMacAddr, user, hostName, proto, action, eventType, eventSeverity,
     bytesSent, bytesRecv, duration, policyName, url, domain, fileName, filePath,
     rawMessage, msg, eventName, sessionId, processName, processId
   - Map raw field names to FortiSIEM attributes: srcip→srcIpAddr, dstip→destIpAddr, srcport→srcIpPort, dstport→destIpPort, sentbyte→bytesSent, rcvdbyte→bytesRecv, policyname→policyName, devname→reptDevName, hostname→hostName

3. For SYSLOG: extract syslog header in <switch><case> first, then extract message body fields.
4. For KV logs: use one collectFieldsByRegex with key=value pairs OR multiple targeted regex passes.
5. For CEF: parse pipe-separated header fields then extension key=value pairs.
6. Use <when test="exist fieldName"> / <when test="$field != 'value'"> for conditional logic.
7. Use <switch><case>...</case><default/></switch> for multi-branch logic.
8. eventSeverity MUST be integer 1–10. Calculate from syslog PRI if present: severity = PRI mod 8, then map (0→10, 1→9, 2→8, 3→7, 4→6, 5→5, 6→4, 7→1).
9. Include patternDefinitions with all patterns used.
10. Output MUST be COMPLETE XML — never truncated, never "..." placeholders.

Return ONLY this JSON (no markdown, no explanation):
{"detectedFormat":"...","vendorGuess":"...","modelGuess":"...","eventTypeBase":"...","fields":[{"raw":"...","fortisiem":"...","type":"...","sample":"..."}],"parserXml":"FULL COMPLETE XML"}`;
}

async function generateParser() {
  const rawLog = document.getElementById('rawLogInput').value.trim();
  if (!rawLog) { setGenStatus('err','Paste a raw log first'); return; }
  const key = getProviderKey(activeProvider);
  if (!key) {
    setGenStatus('err',`No ${providerMeta[activeProvider].label} API key — enter and Save above`);
    document.getElementById('key-'+activeProvider).focus();
    return;
  }
  const vendor = document.getElementById('vendorInput').value.trim();
  const fmt = document.getElementById('fmtHint').value;
  const meta = providerMeta[activeProvider];

  document.getElementById('genBtn').disabled = true;
  document.getElementById('genBtnText').textContent = `Generating via ${meta.label}…`;
  document.getElementById('genSpinner').style.display = 'block';
  document.getElementById('genOutput').classList.remove('show');
  document.getElementById('genPlaceholder').style.display = 'none';
  document.getElementById('copyGenBtn').style.display = 'none';
  document.getElementById('rawDebugPanel').style.display = 'none';
  setGenStatus('active', `Calling ${meta.label} API — analyzing log and building parser…`);

  try {
    let rawText = '';
    if (activeProvider === 'claude') rawText = await callClaude(rawLog, vendor, fmt);
    if (activeProvider === 'openai') rawText = await callOpenAI(rawLog, vendor, fmt);
    if (activeProvider === 'gemini') rawText = await callGemini(rawLog, vendor, fmt);

    // Show raw debug
    document.getElementById('rawDebugContent').textContent = rawText.slice(0, 2000) + (rawText.length > 2000 ? '\n… (truncated)' : '');

    // ── Multi-stage robust parsing ──
    let parsed = null;

    // Stage 1: Try direct JSON parse with fence stripping
    let clean = rawText.replace(/^```json\s*/i,'').replace(/^```xml\s*/i,'').replace(/^```\s*/,'').replace(/\s*```$/,'').trim();
    parsed = tryParseResponse(clean, vendor, fmt);

    // Stage 2: Try extracting parserXml value manually from JSON string
    if (!parsed || !parsed.parserXml || parsed.parserXml.trim().length < 50) {
      const xmlMatch = rawText.match(/"parserXml"\s*:\s*"((?:[^"\\]|\\.)*)"/s);
      if (xmlMatch) {
        const xmlVal = xmlMatch[1]
          .replace(/\\n/g,'\n').replace(/\\t/g,'\t')
          .replace(/\\"/g,'"').replace(/\\\\/g,'\\');
        if (!parsed) parsed = { detectedFormat: fmt==='auto'?'custom':fmt, vendorGuess: vendor||'Custom', modelGuess:'Device', fields:[] };
        parsed.parserXml = xmlVal;
      }
    }

    // Stage 3: Response is raw XML
    if (!parsed || !parsed.parserXml || parsed.parserXml.trim().length < 50) {
      const t = clean.trim();
      if (t.startsWith('<?xml') || t.startsWith('<deviceEventMap') || t.startsWith('<patternDef') || t.startsWith('<eventFormat') || t.startsWith('<parserList')) {
        parsed = { detectedFormat: fmt==='auto'?'custom':fmt, vendorGuess: vendor||'Custom', modelGuess:'Device', fields:[], parserXml: t };
      }
    }

    // Stage 4: Use entire response as XML last resort
    if (!parsed || !parsed.parserXml || parsed.parserXml.trim().length < 50) {
      if (clean.length > 100) {
        parsed = { detectedFormat:'custom', vendorGuess: vendor||'Custom', modelGuess:'Device', fields:[], parserXml: clean };
      } else {
        document.getElementById('rawDebugPanel').style.display = 'block';
        throw new Error(`AI returned no parseable XML (${clean.length} chars). See raw response below ↓`);
      }
    }

    // Validate
    if (!parsed.parserXml || parsed.parserXml.trim().length < 50) {
      document.getElementById('rawDebugPanel').style.display = 'block';
      throw new Error('Parser XML is empty after all extraction attempts. See raw response below ↓');
    }

    renderGenOutput(parsed, meta.label);
    setGenStatus('done', `Parser generated via ${meta.label} — ${(parsed.detectedFormat||'').toUpperCase()} · ${parsed.fields?.length||0} fields`);

  } catch(err) {
    const msg = err.message || 'Unknown error';
    setGenStatus('err', msg.slice(0,180));
    document.getElementById('genPlaceholder').style.display = 'block';
    document.getElementById('rawDebugPanel').style.display = 'block';
    document.getElementById('genPlaceholder').innerHTML = `
      <div style="font-size:1.5rem;margin-bottom:.75rem">⚠</div>
      <div style="font-family:var(--mono);font-size:12px;color:var(--red);margin-bottom:.75rem;word-break:break-all;line-height:1.8">${escHtml(msg)}</div>
      <div style="font-family:var(--mono);font-size:11px;color:var(--text-muted);line-height:2">
        • Check API key is saved &amp; correct<br>
        • For Gemini: model auto-retries with XML-only pass<br>
        • Try Claude or OpenAI for most reliable output
      </div>`;
  } finally {
    document.getElementById('genBtn').disabled = false;
    document.getElementById('genBtnText').textContent = '⚡ Generate FortiSIEM Parser';
    document.getElementById('genSpinner').style.display = 'none';
  }
}

function renderGenOutput(data, providerLabel) {
  // ── Field pills ──
  document.getElementById('detectedFields').innerHTML =
    (data.fields||[]).map(f=>`<span class="field-pill">${escHtml(f.fortisiem||f.raw||'')}</span>`).join('');

  // ── Field mapping table ──
  document.getElementById('fieldTableBody').innerHTML =
    (data.fields||[]).map(f=>`<tr>
      <td>${escHtml(f.raw||'')}</td>
      <td>${escHtml(f.fortisiem||'')}</td>
      <td>${escHtml(f.type||'')}</td>
    </tr>`).join('');

  // ── XML label ──
  document.getElementById('xmlLangLabel').textContent =
    `XML — ${data.vendorGuess||'Custom'} / ${data.modelGuess||'Device'} · via ${providerLabel}`;

  // ── Raw XML: store and display ──
  const rawXml = (data.parserXml || '').trim();

  // Store clean raw for copy
  document.getElementById('xmlOutput').dataset.raw = rawXml;

  // Line count badge
  const lines = rawXml ? rawXml.split('\n').length : 0;
  const lc = document.getElementById('xmlLineCount');
  if (lc) lc.textContent = lines ? `${lines} lines` : '';

  // Apply syntax highlighting
  const pre = document.getElementById('xmlOutputPre');
  const highlighted = syntaxHighlightXml(rawXml);
  pre.innerHTML = highlighted;
  if (!pre.textContent.trim()) pre.textContent = rawXml; // fallback

  // Show both copy buttons
  const topBtn = document.getElementById('copyGenBtn');
  const inlineBtn = document.getElementById('copyXmlBtn');
  if (topBtn) { topBtn.style.display = 'inline-flex'; topBtn.textContent = 'Copy XML'; }
  if (inlineBtn) { inlineBtn.textContent = 'Copy XML'; }

  document.getElementById('genOutput').classList.add('show');
  document.getElementById('genPlaceholder').style.display = 'none';
}

function syntaxHighlightXml(xml) {
  if (!xml) return '';
  // Escape HTML entities FIRST — critical step so browser doesn't eat XML tags
  let s = xml
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  // Now apply colour spans (all using escaped chars)
  s = s
    // CDATA sections — highlight green
    .replace(/(&lt;!\[CDATA\[)([\s\S]*?)(\]\]&gt;)/g,
      '<span style="color:#5c6370">&lt;![CDATA[</span><span style="color:#98c379">$2</span><span style="color:#5c6370">]]&gt;</span>')
    // XML comments
    .replace(/(&lt;!--[\s\S]*?--&gt;)/g,
      '<span style="color:#5c6370;font-style:italic">$1</span>')
    // Closing tags  </tagName>
    .replace(/(&lt;\/)([\w:]+)(&gt;)/g,
      '<span style="color:#e06c75">$1$2$3</span>')
    // Opening/self-closing tags with attributes  <tagName  or  <tagName/>
    .replace(/(&lt;)([\w:]+)/g,
      '<span style="color:#e06c75">$1$2</span>')
    // Attribute names  name=
    .replace(/\s([\w:-]+)=(&quot;)/g,
      ' <span style="color:#d19a66">$1=</span><span style="color:#98c379">$2</span>')
    // Attribute closing quote
    .replace(/(&quot;)(\s|\/&gt;|&gt;)/g,
      '<span style="color:#98c379">$1</span>$2')
    // Closing angle bracket
    .replace(/(\/&gt;|&gt;)/g,
      '<span style="color:#e06c75">$1</span>')
    // FortiSIEM <field:pat> capture refs inside CDATA (already shown green, highlight pattern name)
    .replace(/(&lt;)([\w_]+)(:)([\w]+)(&gt;)/g,
      '<span style="color:#e06c75">$1</span><span style="color:#c678dd">$2</span><span style="color:#7a7d8e">$3</span><span style="color:#61afef">$4</span><span style="color:#e06c75">$5</span>')
    // $variables
    .replace(/(\$[\w_]+)/g,
      '<span style="color:#d19a66">$1</span>');

  return s;
}

function copyGen() {
  const raw = document.getElementById('xmlOutput').dataset.raw ||
               document.getElementById('xmlOutputPre').textContent;
  if (!raw.trim()) { alert('No XML to copy — generate a parser first'); return; }
  navigator.clipboard.writeText(raw).then(() => {
    ['copyGenBtn','copyXmlBtn'].forEach(id => {
      const b = document.getElementById(id);
      if (b) { b.textContent = '✓ Copied!'; setTimeout(()=>b.textContent='Copy XML',1800); }
    });
  }).catch(() => {
    const pre = document.getElementById('xmlOutputPre');
    const range = document.createRange();
    range.selectNodeContents(pre);
    window.getSelection().removeAllRanges();
    window.getSelection().addRange(range);
  });
}

// 
// API KEY PERSISTENCE — localStorage with clear option
// 
function saveKey(p) {
  const inp = document.getElementById('key-'+p);
  const val = inp.value.trim();
  if (!val) { setKeyStatus(p,'err','Empty key'); return; }
  // Persist to localStorage
  try { localStorage.setItem(providerStorageKey(p), val); } catch(e) {}
  const btn = inp.closest('.apikey-input-wrap').querySelector('.apikey-save');
  btn.textContent='✓ Saved'; btn.classList.add('saved-ok');
  inp.classList.add('saved');
  setKeyStatus(p,'ok','✓ Saved & stored');
  setTimeout(()=>{ btn.textContent='Save'; btn.classList.remove('saved-ok'); }, 2000);
  updateClearBtn(p);
}

function clearKey(p) {
  try { localStorage.removeItem(providerStorageKey(p)); } catch(e) {}
  const inp = document.getElementById('key-'+p);
  inp.value = '';
  inp.classList.remove('saved');
  setKeyStatus(p,'','');
  updateClearBtn(p);
}

function updateClearBtn(p) {
  const btn = document.getElementById('clear-btn-'+p);
  if (btn) btn.style.display = getProviderKey(p) ? 'inline-flex' : 'none';
}

function loadSavedKeys() {
  PROVIDERS.forEach(p => {
    try {
      const saved = localStorage.getItem(providerStorageKey(p));
      if (saved) {
        const inp = document.getElementById('key-'+p);
        if (inp) { inp.value = saved; inp.classList.add('saved'); }
        setKeyStatus(p,'ok','✓ Key loaded from storage');
        updateClearBtn(p);
      } else {
        updateClearBtn(p);
      }
    } catch(e) {}
  });
}

// Load saved keys on startup
loadSavedKeys();

