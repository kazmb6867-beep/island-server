const http = require('http'), fs = require('fs'), path = require('path'), { WebSocketServer } = require('ws');
const PORT = process.env.PORT || 3000, MAX = +process.env.MAX_PLAYERS || 50;
const DB = path.join(process.env.DATA_DIR || __dirname, 'world.json');
const blank = () => ({ b: {}, p: {}, cut: {}, gone: [] });
let W = { 1: blank(), 2: blank(), 3: blank() };
if (fs.existsSync(DB)) W = JSON.parse(fs.readFileSync(DB, 'utf8'));
let dirty = false;
const save = () => { if (!dirty) return; fs.writeFileSync(DB + '.tmp', JSON.stringify(W)); fs.renameSync(DB + '.tmp', DB); dirty = false; };
setInterval(save, 5000);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { save(); process.exit(); });
const rooms = { 1: [], 2: [], 3: [] };
const server = http.createServer((q, r) => {
  if (q.url === '/counts') {
    r.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return r.end(JSON.stringify(Object.fromEntries([1, 2, 3].map(i => [i, { n: rooms[i].length, max: MAX }]))));
  }
  r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  fs.createReadStream(path.join(__dirname, 'index.html')).pipe(r);
});
function record(w, m) {
  const gone = u => { delete w.b[u]; delete w.p[u]; w.gone.push(String(u)); if (w.gone.length > 20000) w.gone.shift(); };
  const has = u => w.gone.includes(String(u));
  if (m.del) gone(m.del);
  if (m.pd) gone(m.pd);
  if (m.b && m.b.u && !has(m.b.u) && !(w.b[m.b.u] && (w.b[m.b.u].v || 0) > (m.b.v || 0))) w.b[m.b.u] = m.b;
  if (Array.isArray(m.p) && !has(m.p[0])) { const [u, x, z, l, left] = m.p; w.p[u] = { x, z, l, exp: left ? Date.now() + left : 0 }; }
  if (typeof m.cut === 'string') w.cut[m.cut] = Date.now() + 300000;
  if (m.sync) for (const [k, left] of m.cut || []) w.cut[k] = Date.now() + left;
  if (m.del || m.pd || m.b || m.p || m.cut) dirty = true;
}
const send = (c, m) => c.readyState === 1 && c.send(JSON.stringify(m));
new WebSocketServer({ server, maxPayload: 256 * 1024 }).on('connection', (c, q) => {
  const id = +new URL(q.url, 'http://x').searchParams.get('room');
  const room = rooms[id], w = W[id];
  if (!room) return c.close();
  if (room.length >= MAX) return c.close(4000, 'full');
  room.push(c);
  const now = Date.now();
  for (const [k, e] of Object.entries(w.cut)) if (e < now) delete w.cut[k];
  for (const [u, p] of Object.entries(w.p)) if (p.exp && p.exp < now) delete w.p[u];
  send(c, { init: {
    host: room[0] === c, gone: w.gone, b: Object.values(w.b),
    cut: Object.entries(w.cut).map(([k, e]) => [k, e - now]),
    p: Object.entries(w.p).map(([u, p]) => [u, p.x, p.z, p.l, p.exp ? p.exp - now : 0]) } });
  c.on('message', d => {
    let m; try { m = JSON.parse(d); record(w, m); } catch { return; }
    for (const o of room) if (o !== c) send(o, m);
  });
  c.on('close', () => {
    const wasHost = room[0] === c;
    room.splice(room.indexOf(c), 1);
    if (wasHost && room[0]) send(room[0], { promote: 1 });
  });
});
server.listen(PORT, () => console.log('http://localhost:' + PORT));
