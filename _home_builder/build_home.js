#!/usr/bin/env node
/*
 * TTDC chatbot load tests - results home page builder
 * ----------------------------------------------------
 * Builds <results>/index.html: one page that lists every run folder, with links
 * to each run's own overview / full report, and adds a "<- All test runs" bar to
 * the top of each run's report pages so you can come back.
 *
 *   node build_home.js            build once
 *   node build_home.js --watch    build, then rebuild whenever a run folder is added or changes
 *   node build_home.js --open     also open the home page in your browser
 *
 * The results folder is the parent of this script's folder, or pass it as the
 * first argument:  node build_home.js "D:\path\to\results" --watch
 * Plain Node.js, no packages to install.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const args = process.argv.slice(2);
const WATCH = args.includes('--watch');
const OPEN = args.includes('--open');
const RESULTS = path.resolve(args.find(a => !a.startsWith('--')) || path.join(__dirname, '..'));
const HOME = path.join(RESULTS, 'index.html');
const SETTLE_MS = 3000;       // a folder must keep the same file count and size this long (else it is still being copied)
const POLL_MS = 10000;        // how often --watch looks for changes
const BAR_START = '<!--results-home-bar-->', BAR_END = '<!--/results-home-bar-->';

const log = (...m) => console.log(new Date().toLocaleTimeString(), ...m);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function parseCSV(text) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  const [head, ...body] = rows.filter(r => r.some(v => v !== ''));
  return (body || []).map(r => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}

const num = v => (v === '' || v == null || isNaN(+v)) ? null : Math.round(+v * 100) / 100;
const first = (r, ...ks) => { for (const k of ks) if (r[k] !== undefined && r[k] !== '') return r[k]; return null; };
const prettyName = id => {
  const label = id.includes('_') ? id.slice(id.indexOf('_') + 1) : '';
  const cap = label ? label.charAt(0).toUpperCase() + label.slice(1) : label;
  return cap ? cap.replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/([0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ') : id;
};
const isLocustReport = f => /^[A-Za-z]+_\d+\.html$/.test(f);   // Locust's own React page: leave untouched

function folderShape(dir) {
  let n = 0, size = 0;
  for (const f of fs.readdirSync(dir)) { try { const s = fs.statSync(path.join(dir, f)); n++; size += s.size; } catch { } }
  return n + '/' + size;
}

function listRunDirs() {
  return fs.readdirSync(RESULTS, { withFileTypes: true })
    .filter(d => d.isDirectory() && !/^[_.]/.test(d.name) && fs.existsSync(path.join(RESULTS, d.name, 'summary.csv')))
    .map(d => d.name);
}

function addBar(dir, id, label, hasFull) {
  const bar = `${BAR_START}<div style="background:#111827;color:#fff;font:14px/1.4 Segoe UI,Arial,sans-serif;padding:10px 20px;display:flex;flex-wrap:wrap;gap:6px 18px;align-items:center">`
    + `<a href="../index.html" style="color:#fff;font-weight:600;text-decoration:none">&larr; All test runs</a>`
    + `<span style="color:#9ca3af">${esc(label)}</span>`
    + `<a href="index.html" style="color:#93c5fd">Run overview</a>`
    + (hasFull ? `<a href="full_report.html" style="color:#93c5fd">Full report</a>` : '') + `</div>${BAR_END}`;
  let changed = 0;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.html') || isLocustReport(f)) continue;
    const p = path.join(dir, f);
    const before = fs.readFileSync(p, 'utf8');
    let t = before.replace(new RegExp(BAR_START + '[\\s\\S]*?' + BAR_END), '');
    if (!/<body[^>]*>/i.test(t)) continue;
    t = t.replace(/<body[^>]*>/i, m => m + bar);
    if (t !== before) { const st = fs.statSync(p); fs.writeFileSync(p, t, 'utf8'); fs.utimesSync(p, st.atime, st.mtime); changed++; }
  }
  return changed;
}

function readRun(id) {
  const dir = path.join(RESULTS, id);
  const rows = parseCSV(fs.readFileSync(path.join(dir, 'summary.csv'), 'utf8'));
  if (!rows.length) return null;
  let cfg = {};
  try { cfg = JSON.parse(fs.readFileSync(path.join(dir, 'run_config.json'), 'utf8')); } catch { }
  const verdicts = {};
  try {
    const idx = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    for (const m of idx.matchAll(/<h2>([A-Za-z]+)<\/h2>[\s\S]*?<span class='pill (\w+)'>([^<]+)<\/span>/g)) verdicts[m[1]] = [m[2], m[3]];
  } catch { }
  const hasIndex = fs.existsSync(path.join(dir, 'index.html'));
  const hasFull = fs.existsSync(path.join(dir, 'full_report.html'));
  // folder named like 20261202-115304_Smoke1User -> "Smoke 1 User"; plain server name 20261202-115304 -> from the run's own settings
  const users = [...new Set(rows.map(r => +r.users || 0))].sort((x, y) => x - y);
  const phase = String(rows[0].phase || cfg.phase || 'Test').replace(/([a-z])([A-Z])/g, '$1 $2');
  const label = id.includes('_') ? prettyName(id) : `${phase} ${users.join("/")} User${users.length === 1 && users[0] === 1 ? '' : 's'}`;
  const files = fs.readdirSync(dir).filter(f => fs.statSync(path.join(dir, f)).isFile()).sort()
    .map(f => [f, fs.statSync(path.join(dir, f)).size]);
  const bars = addBar(dir, id, label, hasFull);
  return {
    id, label, phase: rows[0].phase || cfg.phase || '', start: rows[0].start || '', duration: cfg.duration || null,
    hasIndex, hasFull, barsAdded: bars,
    scenarios: rows.map(r => ({
      name: r.scenario, users: +r.users || 0, messages: +r.messages || 0,
      msg_s: num(first(r, 'full_ok_msg_s', 'ok_msg_s')), p50: num(first(r, 'full_p50', 'p50_ms')),
      p95: num(first(r, 'full_p95', 'p95_ms')), fail: num(first(r, 'full_fail_pct', 'failure_pct')), p99: num(r.p99_ms),
      verdict: verdicts[r.scenario] || ['info', '-'],
    })),
    files,
  };
}

function page(runs) {
  // optional hand-written findings section, kept in _home_builder/findings.html
  const FINDP = path.join(__dirname, 'findings.html');
  const FIND = fs.existsSync(FINDP) ? fs.readFileSync(FINDP, 'utf8') : '';
  const data = JSON.stringify(runs.map(({ barsAdded, ...r }) => r)).replace(/</g, '\\u003c');
  const built = new Date().toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>TTDC Chatbot Load Tests</title>
<style>
body{font-family:Segoe UI,Arial,sans-serif;margin:0;background:#f3f4f6;color:#111827}
*{box-sizing:border-box;min-width:0}
.top{background:#111827;color:#fff;padding:10px 20px;font-size:14px}
.wrap{max-width:980px;margin:0 auto;padding:20px}
h1{font-size:24px;margin:4px 0}h2{font-size:18px;margin:28px 0 8px;border-bottom:1px solid #d1d5db;padding-bottom:4px}.card h2{margin-top:0}
.muted{color:#6b7280;font-size:13px}.card{background:#fff;border-radius:8px;padding:14px 16px;margin:10px 0;box-shadow:0 1px 2px #0001}
table{border-collapse:collapse;width:100%;background:#fff}th,td{padding:7px 8px;border-bottom:1px solid #e5e7eb;text-align:left;font-size:14px;vertical-align:top}
th{background:#f9fafb}td.r,th.r{text-align:right;white-space:nowrap}tr.first td{border-top:2px solid #d1d5db}tr.day td{background:#eef2ff;color:#1e3a8a;font-weight:600;font-size:14px;border-top:2px solid #c7d2fe;padding:8px}
.pill{display:inline-block;padding:2px 8px;border-radius:10px;color:#fff;font-size:12px;font-weight:600}
.good{background:#15803d}.slow{background:#b45309}.bad{background:#b91c1c}.info{background:#1d4ed8}
a{color:#1d4ed8}.run a.name{font-weight:600;font-size:15px}.links a{margin-right:10px;white-space:nowrap}
details.files summary{cursor:pointer;color:#6b7280;font-size:13px;margin-top:4px}
details.files ul{margin:6px 0 0;padding-left:18px;font-size:13px}details.files li span{color:#6b7280}
.bars{width:100%}.bars td{border:none;padding:4px 6px;font-size:13px}.bl{width:38%}.bw{width:48%}.bv{width:14%;text-align:right;font-weight:600;white-space:nowrap}
.bar{height:12px;background:#2563eb;border-radius:3px;min-width:2px}.bar.t{background:#059669}
.grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.nav{display:flex;flex-wrap:wrap;gap:6px 16px;margin:6px 0 2px;font-size:14px}.st{display:inline-block;padding:2px 8px;border-radius:10px;font-size:12px;font-weight:600}.st.done{background:#dcfce7;color:#166534}.st.todo{background:#f3f4f6;color:#6b7280}.ok{color:#15803d;font-weight:600}.no{color:#b91c1c;font-weight:600}.na{color:#6b7280}td small{color:#6b7280}.note{font-size:13px;color:#6b7280;margin:8px 0 0}dl.gl dt{font-weight:600;margin-top:8px}dl.gl dd{margin:2px 0 0 0;color:#374151}.scroll{overflow-x:auto}
@media(max-width:700px){.grid2{grid-template-columns:minmax(0,1fr)}.hide-s{display:none}th,td{font-size:13px;padding:6px 5px}}
</style></head><body>
<div class="top"><b>TTDC Chatbot</b> &middot; Performance testing</div>
<div class="wrap">
<h1>Load test runs</h1>
<div class="muted">${runs.length} run${runs.length === 1 ? '' : 's'} &middot; newest first &middot; page rebuilt ${esc(built)}</div>
<div class="nav"><a href="#runs">All runs</a>${FIND ? '<a href="#findings">Findings</a>' : ''}<a href="#types">Test types</a><a href="#plan">Test plan &amp; progress</a><a href="#metrics">Metrics &amp; targets</a><a href="#scenarios">Test scenarios</a><a href="#compare">Compare runs</a><a href="#read">How to read</a></div>
<div class="card" id="runs"><h2>All runs by date</h2><div class="scroll"><table>
<thead><tr><th>Run</th><th>Scenario</th><th class="r">Users</th><th class="r">Msg/s</th><th class="r hide-s">p50</th><th class="r">p95</th><th class="r">Failed</th><th>Verdict</th></tr></thead>
<tbody id="rows"></tbody></table></div>
<p class="muted">Click a run's name to open its overview. Every report page has an <b>&larr; All test runs</b> bar at the top to come back here.</p></div>
${FIND}
<h2 id="types">Test types explained</h2>
<div class="card"><p class="muted" style="margin-top:0">What each type of test is for, and how it was run in this project. Every simulated user clicks through the same button journey (greet → language → explore → beaches → main menu → hills &amp; waterfalls → packages → main menu) with a 2–5 s pause between messages.</p>
<div class="scroll"><table><thead><tr><th>Test type</th><th>What it is</th><th>What it tells you</th><th>How it was run here</th></tr></thead><tbody>
<tr><td><b>Smoke</b></td><td>A tiny test with 1–5 users for about 2 minutes.</td><td>Everything is connected and replying correctly (load generator, Rasa, action server, database) before any heavy test.</td><td>1 and 5 users, 2 minutes each.</td></tr>
<tr><td><b>Baseline</b></td><td>A light, steady load (10 users, 5 minutes).</td><td>Normal reply times and resource use, so heavier tests have something to compare against.</td><td>10 users, 5 minutes.</td></tr>
<tr><td><b>Load</b></td><td>The number of users the bot should handle on a normal busy day, held for 10–15 minutes.</td><td>Whether reply times and throughput stay acceptable as users increase (50 → 100 → 200).</td><td>50, 100 and 200 users. Each user stays in <b>one session for the whole test</b>, repeating the journey (~200+ messages).</td></tr>
<tr><td><b>Concurrent (conversation flow)</b></td><td>Many users each have one short, realistic visit (8 messages, ~20 s) and then leave.</td><td>How the bot copes with lots of fresh conversations starting at once.</td><td>250 and 500 virtual users. All traffic came in the first 1–2 minutes (peak ~220 / ~420 conversations at once), so these were <b>short bursts</b>, not sustained load.</td></tr>
<tr><td><b>Peak</b></td><td>The <b>highest traffic the bot is expected to see</b> (the target: 300 users at the same time), held for a longer period. A pure spike test adds those users within seconds.</td><td>Whether the bot stays usable at its busiest moment (e.g. festival season or a campaign launch), and whether it slows down as the peak continues.</td><td><b>300 users</b>, ramped up over 60 s (5 users/s) and held for <b>20 minutes</b>, one session per user. Result: 0 errors, ~72 msg/s, p95 ~1.6–1.8 s, replies slowing during the run, MongoDB CPU ~608–718% (verdict SLOW).</td></tr>
<tr><td><b>Stress</b></td><td>Going <b>beyond</b> the expected peak (400–500 users) until the system reaches its limit.</td><td>Where the breaking point is, what fails first (Rasa, action server, MongoDB, network) and whether the bot recovers afterwards.</td><td>Not run yet.</td></tr>
<tr><td><b>Endurance (soak)</b></td><td>A normal load (100 users) kept running for a long time (1–3 hours).</td><td>Problems that only appear over time: memory leaks, growing database or conversation history, slow drift in reply times.</td><td>Not run yet.</td></tr>
</tbody></table></div>
<p class="note">A full spike test (0 → 300 users in a few seconds) has not been run yet; the Peak run used a 60-second ramp.</p></div>

<h2 id="plan">Test plan &amp; progress</h2>
<div class="card"><p class="muted" style="margin-top:0">Example plan for a chatbot expected to support <b>300 concurrent users</b>. Status is filled in automatically from the runs above.</p>
<div class="scroll"><table><thead><tr><th>Test type</th><th class="r">Virtual users</th><th class="r">Duration</th><th>Status</th></tr></thead><tbody id="plan-rows"></tbody></table></div>
<p class="note">These are proposed test loads, not guaranteed system capacities. Increase them progressively and coordinate with the LLM provider to avoid rate-limit issues.</p></div>

<h2 id="metrics">Key performance metrics &amp; targets</h2>
<div class="card"><p class="muted" style="margin-top:0">These metrics are especially important for an AI chatbot. "Result so far" is worked out from all runs on this page.</p>
<div class="scroll"><table><thead><tr><th>Metric</th><th>What it measures</th><th>Suggested target</th><th>Result so far</th></tr></thead><tbody id="metric-rows"></tbody></table></div>
<p class="note">* Suggested targets; agree the final numbers with the TTDC team. "Not measured yet" means the current load test does not capture this metric.</p></div>

<h2 id="scenarios">Important chatbot performance test scenarios</h2>
<div class="card"><div class="scroll"><table><thead><tr><th>Scenario</th><th>Description</th></tr></thead><tbody>
<tr><td><b>Single user</b></td><td>One user sends multiple messages</td></tr>
<tr><td><b>Concurrent users</b></td><td>50–500 users chat simultaneously</td></tr>
<tr><td><b>Conversation continuity</b></td><td>Multiple messages in the same session</td></tr>
<tr><td><b>New sessions</b></td><td>Multiple users create separate conversations</td></tr>
<tr><td><b>Long conversations</b></td><td>20–50 messages per session</td></tr>
<tr><td><b>Complex prompts</b></td><td>Long questions requiring more AI processing</td></tr>
<tr><td><b>Streaming response</b></td><td>Measure time to first token and completion</td></tr>
<tr><td><b>Peak load</b></td><td>Sudden increase in concurrent users (see <a href="#types">Test types explained</a>)</td></tr>
<tr><td><b>Stress testing</b></td><td>Increase load until the system reaches its limit</td></tr>
<tr><td><b>Endurance testing</b></td><td>Maintain load for 1–3 hours</td></tr>
</tbody></table></div></div>

<h2 id="compare">Compare runs</h2>
<div class="grid2">
<div class="card"><b>p95 reply time at full load</b><div class="muted">lower is better</div><table class="bars" id="p95"></table></div>
<div class="card"><b>Successful messages per second</b><div class="muted">higher is better</div><table class="bars" id="tput"></table></div>
</div>
<h2 id="read">How to read this page</h2>
<div class="card"><dl class="gl">
<dt>Verdict</dt><dd>Taken from each run's own overview page. Green = fast and reliable, amber = slow for some users, red = overloaded.</dd>
<dt>Msg/s</dt><dd>Messages the bot completed per second once all users were running.</dd>
<dt>p50 / p95</dt><dd>Half of the replies were faster than p50; 95 of every 100 were faster than p95. p95 is the main number to watch.</dd>
<dt>Failed</dt><dd>Messages with an error, an empty reply, or no reply within 60 seconds.</dd>
</dl></div>
</div>
<script>
{
const RUNS=${data};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const url=(id,f)=>encodeURIComponent(id)+'/'+encodeURIComponent(f);
const ms=v=>v==null?'-':v>=1000?(v/1000).toFixed(2)+' s':Math.round(v)+' ms';
const kb=b=>b>=1e6?(b/1e6).toFixed(1)+' MB':b>=1e3?Math.round(b/1e3)+' KB':b+' B';
const when=s=>{const d=new Date(String(s).replace(' ','T'));return isNaN(d)?esc(s):d.toLocaleString('en-IN',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})};
const tm=s=>{const d=new Date(String(s).replace(' ','T'));return isNaN(d)?esc(s):'Started '+d.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})};
const pill=v=>{const c=['good','slow','bad','info'].includes(v&&v[0])?v[0]:'info';return '<span class="pill '+c+'">'+esc(v&&v[1]||'-')+'</span>'};
const fx=(v,d)=>v==null?'-':Number(v).toFixed(d);
const day=s=>{const d=new Date(String(s).replace(' ','T'));return isNaN(d)?'Unknown date':d.toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'})};
let lastDay='';
document.getElementById('rows').innerHTML=RUNS.map(r=>{const d=day(r.start);const head=d!==lastDay?'<tr class="day"><td colspan="8">'+esc(d)+'</td></tr>':'';lastDay=d;return head+r.scenarios.map((s,i)=>'<tr class="'+(i?'':'first')+'">'+(i?'':
  '<td class="run" rowspan="'+r.scenarios.length+'">'+(r.hasIndex?'<a class="name" href="'+url(r.id,'index.html')+'">'+esc(r.label)+'</a>':'<b>'+esc(r.label)+'</b>')
  +'<div class="muted">'+esc(r.id)+'</div><div class="muted">'+tm(r.start)+(r.phase?' &middot; '+esc(r.phase):'')+(r.duration?' &middot; '+esc(r.duration/60)+' min each':'')+'</div>'
  +'<div class="links muted">'+(r.hasIndex?'<a href="'+url(r.id,'index.html')+'">Overview</a>':'')+(r.hasFull?'<a href="'+url(r.id,'full_report.html')+'">Full report</a>':'')+'</div>'
  +'<details class="files"><summary>All files ('+r.files.length+')</summary><ul>'+r.files.map(([f,b])=>'<li><a href="'+url(r.id,f)+'">'+esc(f)+'</a> <span>'+kb(b)+'</span></li>').join('')+'</ul></details></td>')
  +'<td>'+esc(s.name)+'</td><td class="r">'+s.users+'</td><td class="r"><b>'+fx(s.msg_s,1)+'</b></td><td class="r hide-s">'+ms(s.p50)+'</td><td class="r">'+ms(s.p95)+'</td><td class="r">'+fx(s.fail,1)+'%</td><td>'+pill(s.verdict)+'</td></tr>').join('')}).join('')
  || '<tr><td colspan="8" class="muted">No run folders yet. Paste a results folder next to this page.</td></tr>';
const bars=(key,fmt,cls)=>{const it=[...RUNS].reverse().flatMap(r=>r.scenarios.map(s=>({l:r.label+' · '+s.name.replace('Buttons',''),v:s[key]||0})));
  const mx=Math.max(1,...it.map(x=>x.v));
  return it.map(x=>'<tr><td class="bl">'+esc(x.l)+'</td><td class="bw"><div class="bar '+cls+'" style="width:'+(x.v/mx*100).toFixed(1)+'%"></div></td><td class="bv">'+fmt(x.v)+'</td></tr>').join('')};
document.getElementById('p95').innerHTML=bars('p95',ms,'');
document.getElementById('tput').innerHTML=bars('msg_s',v=>v.toFixed(1),'t');
const PLAN=[['Smoke','smoke',1,5,'2 minutes'],['Baseline','baseline',10,10,'5 minutes'],['Load','load',50,50,'10 minutes'],['Load','load',100,100,'15 minutes'],['Load','load',200,200,'15 minutes'],['Concurrent','*',250,250,'-'],['Concurrent','*',500,500,'-'],['Peak','peak',300,300,'20 minutes'],['Stress','stress',400,500,'15 minutes'],['Endurance','endurance',100,100,'2 hours']];
const shortDay=s=>{const d=new Date(String(s).replace(' ','T'));return isNaN(d)?esc(s):d.toLocaleDateString('en-IN',{day:'numeric',month:'short'})};
document.getElementById('plan-rows').innerHTML=PLAN.map(([name,ph,lo,hi,dur])=>{
  const hits=RUNS.filter(r=>(ph==='*'||String(r.phase).toLowerCase()===ph)&&r.scenarios.some(s=>s.users>=lo&&s.users<=hi));
  const st=hits.length?'<span class="st done">Done</span> '+hits.map(r=>'<a href="'+url(r.id,'index.html')+'">'+esc(r.label)+'</a> <small>'+shortDay(r.start)+'</small> '+pill(r.scenarios[0].verdict)).join(' · '):'<span class="st todo">Not run yet</span>';
  return '<tr><td><b>'+name+'</b></td><td class="r">'+(lo===hi?lo:lo+'–'+hi)+'</td><td class="r">'+dur+'</td><td>'+st+'</td></tr>'}).join('');
const all=RUNS.flatMap(r=>r.scenarios.map(s=>Object.assign({},s,{run:r})));
const worst=k=>all.filter(s=>s[k]!=null).sort((a,b)=>b[k]-a[k])[0];
const where=s=>' <small>('+esc(s.run.label)+', '+esc(s.name.replace('Buttons',''))+')</small>';
const judge=(v,lim)=>v<=lim?'<span class="ok">Within target</span>':'<span class="no">Above target</span>';
const p95=worst('p95'),p99=worst('p99'),fl=worst('fail'),tp=all.filter(s=>s.msg_s!=null).sort((a,b)=>b.msg_s-a.msg_s)[0];
const burst=s=>/conversation ?flow/i.test(String(s.run.phase));
const maxU=Math.max(0,...all.filter(s=>!burst(s)).map(s=>s.users));
const maxB=Math.max(0,...all.filter(burst).map(s=>s.users));
const anyFail=all.some(s=>(s.fail||0)>0);
const NM='<span class="na">Not measured yet</span>';
const M=[
 ['Response time (P95)','95% of requests complete within','Under 5 sec*',p95?'Highest '+ms(p95.p95)+where(p95)+' – '+judge(p95.p95,5000):NM],
 ['Response time (P99)','99% of requests complete within','Under 10 sec*',p99?'Highest '+ms(p99.p99)+where(p99)+' – '+judge(p99.p99,10000):NM],
 ['Time to First Token (TTFT)','Time until AI starts responding','Under 2 sec*',NM],
 ['Error rate','Failed chatbot requests','Below 1%',fl?'Highest '+fx(fl.fail,1)+'%'+where(fl)+' – '+judge(fl.fail,1):NM],
 ['Throughput','Requests processed per second','Based on capacity',tp?'Best '+fx(tp.msg_s,1)+' msg/s'+where(tp):NM],
 ['Concurrent users','Simultaneous active users','300',(maxU?'Sustained load tested up to '+maxU+' users – '+(maxU>=300?'<span class="ok">Target reached</span>':'<span class="na">'+(300-maxU)+' more to reach target</span>'):NM)+(maxB?'<br><small>Conversation-flow runs up to '+maxB+' virtual users were short bursts, not sustained load (see Findings)</small>':'')],
 ['Token generation time','AI response generation speed','Track separately',NM],
 ['Session failures','Conversation/session errors','0% target',all.length?(anyFail?'<span class="no">Some failed messages – see run reports</span>':'<span class="ok">0 failed messages in all runs</span>'):NM],
 ['HTTP 429','LLM/API rate-limit responses','0% target',all.length?(anyFail?'Check failures in run reports':'<span class="ok">None recorded</span> <small>(no failed requests)</small>'):NM],
 ['HTTP 5xx','Backend/server errors','Below 1%',all.length?(anyFail?'Check failures in run reports':'<span class="ok">None recorded</span> <small>(no failed requests)</small>'):NM],
 ['Token consumption','Input/output tokens per conversation','Track usage',NM]];
document.getElementById('metric-rows').innerHTML=M.map(m=>'<tr><td><b>'+m[0]+'</b></td><td>'+m[1]+'</td><td>'+m[2]+'</td><td>'+m[3]+'</td></tr>').join('');

}
</script></body></html>
`;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
let lastSig = '', building = false;

async function build(force) {
  if (building) return; building = true;
  try {
    const ids = listRunDirs();
    const shapes = ids.map(id => folderShape(path.join(RESULTS, id))).join('|');
    if (!force && ids.join('|') + '#' + shapes === lastSig) return;
    await sleep(SETTLE_MS);
    const again = listRunDirs();
    const unsettled = again.filter(id => !ids.includes(id) || folderShape(path.join(RESULTS, id)) !== shapes.split('|')[ids.indexOf(id)]);
    if (unsettled.length) { log('Waiting for folder to finish copying:', unsettled.join(', ')); return; }
    const runs = [];
    for (const id of ids) {
      try { const r = readRun(id); if (r) runs.push(r); }
      catch (e) { log('Skipped', id, '-', e.message); }
    }
    runs.sort((a, b) => String(b.start).localeCompare(String(a.start)));
    fs.writeFileSync(HOME, page(runs), 'utf8');
    lastSig = listRunDirs().join('|') + '#' + listRunDirs().map(id => folderShape(path.join(RESULTS, id))).join('|');
    log(`Home page updated: ${runs.length} run(s) -> ${HOME}`);
    runs.filter(r => r.barsAdded).forEach(r => log(`  added the "All test runs" bar to ${r.barsAdded} page(s) in ${r.id}`));
  } finally { building = false; }
}

(async () => {
  if (!fs.existsSync(RESULTS)) { console.error('Results folder not found: ' + RESULTS); process.exit(1); }
  log('Results folder:', RESULTS);
  await build(true);
  if (OPEN && fs.existsSync(HOME)) exec((process.platform === 'win32' ? 'start "" ' : process.platform === 'darwin' ? 'open ' : 'xdg-open ') + JSON.stringify(HOME));
  if (WATCH) {
    log('Watching for new or changed run folders. Leave this window open; press Ctrl+C to stop.');
    setInterval(() => build(false).catch(e => log('Error:', e.message)), POLL_MS);
  }
})();
