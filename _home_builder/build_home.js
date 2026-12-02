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
  return label ? label.replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/([0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ') : id;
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
  const phase = rows[0].phase || cfg.phase || 'Test';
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
      p95: num(first(r, 'full_p95', 'p95_ms')), fail: num(first(r, 'full_fail_pct', 'failure_pct')),
      verdict: verdicts[r.scenario] || ['info', '-'],
    })),
    files,
  };
}

function page(runs) {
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
dl.gl dt{font-weight:600;margin-top:8px}dl.gl dd{margin:2px 0 0 0;color:#374151}.scroll{overflow-x:auto}
@media(max-width:700px){.grid2{grid-template-columns:minmax(0,1fr)}.hide-s{display:none}th,td{font-size:13px;padding:6px 5px}}
</style></head><body>
<div class="top"><b>TTDC Chatbot</b> &middot; Performance testing</div>
<div class="wrap">
<h1>Load test runs</h1>
<div class="muted">${runs.length} run${runs.length === 1 ? '' : 's'} &middot; newest first &middot; page rebuilt ${esc(built)}</div>
<div class="card"><h2>All runs by date</h2><div class="scroll"><table>
<thead><tr><th>Run</th><th>Scenario</th><th class="r">Users</th><th class="r">Msg/s</th><th class="r hide-s">p50</th><th class="r">p95</th><th class="r">Failed</th><th>Verdict</th></tr></thead>
<tbody id="rows"></tbody></table></div>
<p class="muted">Click a run's name to open its overview. Every report page has an <b>&larr; All test runs</b> bar at the top to come back here.</p></div>
<h2>Compare runs</h2>
<div class="grid2">
<div class="card"><b>p95 reply time at full load</b><div class="muted">lower is better</div><table class="bars" id="p95"></table></div>
<div class="card"><b>Successful messages per second</b><div class="muted">higher is better</div><table class="bars" id="tput"></table></div>
</div>
<h2>How to read this page</h2>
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
