const http = require('http'), fs = require('fs'), path = require('path'), { WebSocketServer } = require('ws');
const PORT = process.env.PORT || 3000, MAX = +process.env.MAX_PLAYERS || 50;
const DIR = process.env.DATA_DIR || __dirname, STATE = path.join(DIR, 'wipes.json');
// مدة الوايب بالأيام لكل من X1 و X2 و X3
const DAYS = (process.env.WIPE_DAYS || '14,7,4').split(',').map(Number), DAY = 86400000;
let ST = {};
if (fs.existsSync(STATE)) ST = JSON.parse(fs.readFileSync(STATE, 'utf8'));
const keep = () => fs.writeFileSync(STATE, JSON.stringify(ST));
for (const i of [1, 2, 3]) ST[i] = ST[i] || { n: 0, at: Date.now() };
keep();
const BASE = (process.env.WORLD || 'world').replace(/[^\w-]/g, '') || 'world';
const DB = path.join(DIR, BASE + '.json');
const wid = i => ST[i].n ? BASE + '-w' + ST[i].n : BASE;
const wids = () => JSON.stringify([1, 2, 3].map(wid));
const blank = () => ({ b: {}, p: {}, cut: {}, gone: [], f: {} });
let W = { 1: blank(), 2: blank(), 3: blank() };
if (fs.existsSync(DB)) W = JSON.parse(fs.readFileSync(DB, 'utf8'));
let dirty = false;
const save = () => { if (!dirty) return; fs.writeFileSync(DB + '.tmp', JSON.stringify(W)); fs.renameSync(DB + '.tmp', DB); dirty = false; };
setInterval(save, 5000);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { save(); process.exit(); });
const rooms = { 1: [], 2: [], 3: [] };
const ICONS = { '/icon-192.png': Buffer.from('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', 'base64'), '/icon-512.png': Buffer.from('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', 'base64') };
const MANIFEST = JSON.stringify({ id: '/', name: 'جزيرة الصمود', short_name: 'الجزيرة', description: 'لعبة بقاء جماعية على جزيرة', lang: 'ar', dir: 'rtl', start_url: '/', scope: '/', display: 'fullscreen', orientation: 'landscape', background_color: '#101a45', theme_color: '#101a45',
  icons: [192, 512].map(n => ({ src: '/icon-' + n + '.png', sizes: n + 'x' + n, type: 'image/png', purpose: 'any' })) });
const SW = "self.addEventListener('fetch', () => {});";
const WIPE = () => `<script>try { const ids = ${wids()}; ids.forEach((id, x) => { const i = x + 1, old = localStorage.getItem('wid' + i) || localStorage.getItem('wid'); if (id !== 'world' && old !== id) Object.keys(localStorage).forEach(k => (k === 'surv5-srv' + i || k === 'surv-bought-' + i || k.startsWith('surv-heli-' + i + '-') || (k.startsWith('jzsb-') && k.endsWith('-' + i))) && localStorage.removeItem(k)); localStorage.setItem('wid' + i, id); }); setInterval(() => fetch('/wid').then(r => r.text()).then(t => t !== JSON.stringify(ids) && location.reload()).catch(() => {}), 30000); } catch (e) {}</script>`;
const TIMER = `<script>(() => { let end = {}; const poll = () => fetch('/counts').then(r => r.json()).then(d => { for (const i in d) end[i] = d[i].left < 0 ? 0 : Date.now() + d[i].left; }).catch(() => {}); poll(); setInterval(poll, 30000);
setInterval(() => document.querySelectorAll('#mbtn button[onclick^="join("]').forEach(b => { const e = end[b.getAttribute('onclick').match(/\\d/)[0]]; if (!e) return; let t = b.querySelector('.wl'); if (!t) { t = document.createElement('span'); t.className = 'wl'; t.style.cssText = 'display:block;margin-top:4px;font-size:11px;line-height:14px;font-weight:bold;direction:rtl;white-space:nowrap;overflow:hidden;pointer-events:none'; b.append(t); } const m = Math.max(0, Math.floor((e - Date.now()) / 60000)), d = Math.floor(m / 1440), h = Math.floor(m / 60) % 24; const v = '⏳ ' + (d ? d + 'ي ' + h + 'س' : h + 'س ' + m % 60 + 'د'); if (t.textContent !== v) t.textContent = v; }), 500); })();</script>`;
const HEAD = '<link rel="manifest" href="/manifest.json"><meta name="theme-color" content="#101a45">';
const HTML = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const at = [/<head(\s[^>]*)?>/i, /<meta[^>]*>/i, /<!doctype[^>]*>/i].find(r => r.test(HTML));
const PAGE = (at ? HTML.replace(at, m => m + HEAD + '<!--WIPE-->') : HEAD + '<!--WIPE-->' + HTML) + `
<script>
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');
</script>`;
const server = http.createServer((q, r) => {
  const u = q.url.split('?')[0];
  const send_file = (type, body) => { r.writeHead(200, { 'Content-Type': type }); r.end(body); };
  if (u === '/manifest.json') return send_file('application/manifest+json; charset=utf-8', MANIFEST);
  if (u === '/apk') return send_file('text/html; charset=utf-8', '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' + HEAD + '<title>جزيرة الصمود</title></head><body><a href="/">افتح اللعبة</a><script>if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");</script></body></html>');
  if (u === '/.well-known/assetlinks.json') return send_file('application/json', '[{"relation":["delegate_permission/common.handle_all_urls"],"target":{"namespace":"android_app","package_name":"app.railway.up.island_server_production_6c424ea6.twa","sha256_cert_fingerprints":["6B:A5:04:89:1F:EF:C5:8E:FC:9A:8A:80:39:11:A8:D1:1D:2A:40:D8:7B:5E:CE:C8:49:49:15:10:30:B0:13:4E"]}}]');
  if (u === '/wid') return send_file('text/plain', wids());
  if (u === '/sw.js') return send_file('text/javascript', SW);
  if (ICONS[u]) return send_file('image/png', ICONS[u]);
  if (q.url === '/counts') {
    r.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return r.end(JSON.stringify(Object.fromEntries([1, 2, 3].map(i => [i, { n: rooms[i].length, max: MAX, left: DAYS[i - 1] > 0 ? Math.max(0, ST[i].at + DAYS[i - 1] * DAY - Date.now()) : -1 }]))));
  }
  r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  r.end(PAGE.replace('<!--WIPE-->', () => WIPE() + TIMER));
});
function record(w, m) {
  const gone = u => { delete w.b[u]; delete w.p[u]; w.gone.push(String(u)); if (w.gone.length > 20000) w.gone.shift(); };
  const has = u => w.gone.includes(String(u));
  if (m.vc && typeof m.vc.drop === 'string') { w.drop = m.vc.drop; dirty = true; }
  if (m.del) gone(m.del);
  if (m.pd) gone(m.pd);
  if (m.b && m.b.u && !has(m.b.u) && !(w.b[m.b.u] && (w.b[m.b.u].v || 0) > (m.b.v || 0))) w.b[m.b.u] = m.b;
  if (Array.isArray(m.p) && !has(m.p[0])) { const [u, x, z, l, left] = m.p; w.p[u] = { x, z, l, exp: left ? Date.now() + left : 0 }; }
  if (typeof m.cut === 'string') w.cut[m.cut] = Date.now() + 300000;
  if (m.sync) for (const [k, left] of m.cut || []) w.cut[k] = Date.now() + left;
  // أحواض الزراعة
  const f = m.farm;
  if (f && typeof f.id === 'string') {
    w.f = w.f || {};
    if (f.del) { delete w.f[f.id]; dirty = true; }
    else if (!w.f[f.id] || (+f.n || 0) >= (+w.f[f.id].n || 0)) { w.f[f.id] = { ...f, at: Date.now() }; dirty = true; }
  }
  if (m.del || m.pd || m.b || m.p || m.cut) dirty = true;
}
const send = (c, m) => c.readyState === 1 && c.send(JSON.stringify(m));
new WebSocketServer({ server, maxPayload: 256 * 1024 }).on('connection', (c, q) => {
  const id = +new URL(q.url, 'http://x').searchParams.get('room');
  const room = rooms[id];
  let w = W[id];
  if (!room) return c.close();
  if (room.length >= MAX) return c.close(4000, 'full');
  room.push(c);
  const now = Date.now();
  for (const [k, e] of Object.entries(w.cut)) if (e < now) delete w.cut[k];
  for (const [u, p] of Object.entries(w.p)) if (p.exp && p.exp < now) delete w.p[u];
  send(c, { init: {
    wid: wid(id),
    host: room[0] === c, gone: w.gone, b: Object.values(w.b),
    f: Object.values(w.f || {}).map(({ at, ...f }) => ({ ...f, age: (Date.now() - at) / 1000 })),
    cut: Object.entries(w.cut).map(([k, e]) => [k, e - now]),
    p: Object.entries(w.p).map(([u, p]) => [u, p.x, p.z, p.l, p.exp ? p.exp - now : 0]) } });
  if (w.drop) send(c, { vc: { drop: w.drop } });
  c.on('message', d => {
    let m; try { if (!room.includes(c)) return; m = JSON.parse(d); record(w, m); } catch { return; }
    for (const o of room) if (o !== c) send(o, m);
  });
  c.on('close', () => {
    if (!room.includes(c)) return;
    const wasHost = room[0] === c;
    room.splice(room.indexOf(c), 1);
    if (wasHost && room[0]) send(room[0], { promote: 1 });
  });
});
const checkWipes = () => {
  for (const i of [1, 2, 3]) {
    const len = DAYS[i - 1] * DAY;
    if (!(len > 0) || Date.now() < ST[i].at + len) continue;
    ST[i] = { n: ST[i].n + 1, at: ST[i].at + Math.floor((Date.now() - ST[i].at) / len) * len };
    keep();
    W[i] = blank();
    dirty = true;
    save();
    for (const c of rooms[i].splice(0)) c.terminate();
  }
};
checkWipes();
setInterval(checkWipes, 60000);
server.listen(PORT, () => console.log('http://localhost:' + PORT));
