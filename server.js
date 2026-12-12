// Server cục bộ cho ứng dụng học phát âm Spalding — không cần cài thêm thư viện.
// Chạy: node server.js   rồi mở http://localhost:3070
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = +process.env.PORT || 3070;
const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const NOIDUNG = path.join(ROOT, 'noidung');
const CACHE = path.join(ROOT, 'data', 'cache');
const SAMPLES = path.join(ROOT, 'data', 'samples');
fs.mkdirSync(CACHE, { recursive: true });
fs.mkdirSync(SAMPLES, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.webm': 'audio/webm', '.ogg': 'audio/ogg', '.mp4': 'audio/mp4', '.mp3': 'audio/mpeg', '.wav': 'audio/wav',
};
const AUDIO_EXT = { 'audio/webm': '.webm', 'audio/ogg': '.ogg', 'audio/mp4': '.mp4', 'audio/mpeg': '.mp3', 'audio/wav': '.wav' };

function send(res, code, body, type = 'application/json; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function serveFile(res, file) {
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, { error: 'not found' });
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}

function safeJoin(base, rel) {
  const p = path.normalize(path.join(base, rel));
  return p.startsWith(base + path.sep) || p === base ? p : null;
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > limit) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

// ---- Từ điển: Free Dictionary API (dữ liệu Wiktionary), có lưu cache ----
async function lookup(word) {
  const key = word.toLowerCase();
  const file = path.join(CACHE, encodeURIComponent(key) + '.json');
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  const r = await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(key), {
    headers: { 'User-Agent': 'SpaldingPhonicsLocal/1.0' }, signal: AbortSignal.timeout(10000),
  });
  let out;
  if (r.status === 404) out = { word: key, notFound: true };
  else if (!r.ok) throw new Error('Dictionary HTTP ' + r.status);
  else {
    const data = await r.json();
    const phon = [], meanings = [];
    for (const e of data) {
      for (const p of e.phonetics || []) {
        const accent = /-uk\.mp3$/.test(p.audio || '') ? 'uk' : /-us\.mp3$/.test(p.audio || '') ? 'us' : /-au\.mp3$/.test(p.audio || '') ? 'au' : '';
        if (p.text || p.audio) phon.push({ text: p.text || '', audio: p.audio || '', accent });
      }
      for (const m of e.meanings || []) meanings.push({ pos: m.partOfSpeech, defs: (m.definitions || []).slice(0, 4).map(d => ({ d: d.definition, ex: d.example || '' })) });
    }
    out = { word: key, phonetics: phon, meanings, source: (data[0] && data[0].sourceUrls) || [] };
  }
  fs.writeFileSync(file, JSON.stringify(out));
  return out;
}

// ---- Trang Tra từ: ba nguồn mở, mỗi nguồn một thư mục cache ----
// Cambridge chặn truy cập tự động (Cloudflare) và không cho nhúng iframe → chỉ mở bằng liên kết.
const UA = { 'User-Agent': 'SpaldingPhonicsLocal/1.0' };
async function cached(dir, word, fetcher) {
  const d = path.join(CACHE, dir);
  fs.mkdirSync(d, { recursive: true });
  const file = path.join(d, encodeURIComponent(word) + '.json');
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  const out = await fetcher();
  fs.writeFileSync(file, JSON.stringify(out));
  return out;
}

// Anh–Anh: Free Dictionary API, đầy đủ nghĩa + đồng nghĩa/trái nghĩa
function lookupEn(word) {
  return cached('en', word, async () => {
    const r = await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(word), { headers: UA, signal: AbortSignal.timeout(10000) });
    if (r.status === 404) return { word, notFound: true };
    if (!r.ok) throw new Error('Free Dictionary HTTP ' + r.status);
    const data = await r.json();
    const phon = [], meanings = [];
    for (const e of data) {
      for (const p of e.phonetics || []) {
        const accent = /-uk\.mp3$/.test(p.audio || '') ? 'uk' : /-us\.mp3$/.test(p.audio || '') ? 'us' : /-au\.mp3$/.test(p.audio || '') ? 'au' : '';
        if (p.text || p.audio) phon.push({ text: p.text || '', audio: p.audio || '', accent });
      }
      for (const m of e.meanings || []) {
        const defs = (m.definitions || []).slice(0, 10).map(d => ({ d: d.definition, ex: d.example || '', syn: d.synonyms || [], ant: d.antonyms || [] }));
        meanings.push({ pos: m.partOfSpeech, defs, syn: m.synonyms || [], ant: m.antonyms || [] });
      }
    }
    return { word, phonetics: phon, meanings, source: (data[0] && data[0].sourceUrls) || [] };
  });
}

// Anh–Việt + cụm từ/thành ngữ: phần tiếng Anh ({{-eng-}}) của vi.wiktionary.org
const VI_POS = {
  noun: 'Danh từ', verb: 'Động từ', 'intr-verb': 'Nội động từ', 'tr-verb': 'Ngoại động từ', adj: 'Tính từ', adv: 'Phó từ',
  prep: 'Giới từ', conj: 'Liên từ', pronoun: 'Đại từ', intj: 'Thán từ', art: 'Mạo từ', article: 'Mạo từ', num: 'Số từ',
  abbr: 'Viết tắt', prefix: 'Tiền tố', suffix: 'Hậu tố', phrase: 'Cụm từ', 'aux-verb': 'Trợ động từ', 'modal-verb': 'Động từ khuyết thiếu',
};
const VI_SKIP = new Set(['pron', 'ref', 'etym', 'paro', 'trans', 'syn', 'ant', 'rel', 'drv', 'see', 'der', 'hyph', 'homo', 'info', 'usage', 'note', 'also', 'nôm']);
function cleanWiki(s) {
  for (let i = 0; i < 5 && /\{\{[^{}]*\}\}/.test(s); i++) {
    s = s.replace(/\{\{([^{}]*)\}\}/g, (_, t) => {
      const parts = t.split('|'), name = parts[0].trim().toLowerCase();
      if (['context', 'label', 'lb', 'qualifier', 'i', 'sense', 'term'].includes(name)) {
        const v = parts.slice(1).filter(x => !x.includes('=') && x.trim() !== 'en').join(', ');
        return v ? `(${v})` : '';
      }
      return '';
    });
  }
  return s.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/'{2,}/g, '').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}
function splitEx(line) {
  const t = cleanWiki(line);
  const m = /^(.*?)\s+[—–]\s+(.*)$/.exec(t);
  return m ? { en: m[1].trim(), vi: m[2].trim() } : { en: t, vi: '' };
}
function parseViWikt(wt) {
  const i = wt.indexOf('{{-eng-}}');
  if (i < 0) return { pos: [], expr: [] };
  const lines = wt.slice(i + 9).split('\n');
  const pos = [], expr = [];
  let sec = null, kind = 'skip', sense = null, ph = null;
  for (const ln of lines) {
    const h = /^\s*\{\{-([a-zôơư-]+)-\}\}\s*$/.exec(ln);
    if (h) {
      const k = h[1];
      if (VI_POS[k]) { sec = { pos: VI_POS[k], senses: [] }; pos.push(sec); kind = 'pos'; }
      else if (k === 'expr' || k === 'idiom' || k === 'phrasal-verb') kind = 'expr';
      else if (VI_SKIP.has(k)) kind = 'skip';
      else if (k.length === 3) break;          // sang ngôn ngữ khác
      else kind = 'skip';
      sense = null; ph = null;
      continue;
    }
    if (/^==/.test(ln)) break;
    if (kind === 'pos') {
      if (/^#+[:*]/.test(ln)) { if (sense) sense.ex.push(splitEx(ln.replace(/^#+[:*]+\s*/, ''))); }
      else if (/^#+\s*/.test(ln)) { const d = cleanWiki(ln.replace(/^#+\s*/, '')); if (d) { sense = { d, ex: [] }; sec.senses.push(sense); } }
    } else if (kind === 'expr') {
      const top = /^\*\s*'''(.+?)'''\s*:?\s*(.*)$/.exec(ln);
      if (top) {
        ph = { phrase: cleanWiki(top[1]), senses: [] }; expr.push(ph);
        const d = cleanWiki(top[2]); sense = null;
        if (d) { sense = { d, ex: [] }; ph.senses.push(sense); }
      } else if (ph && /^\*#+[:*]/.test(ln)) { if (sense) sense.ex.push(splitEx(ln.replace(/^\*#+[:*]+\s*/, ''))); }
      else if (ph && /^\*#+/.test(ln)) { const d = cleanWiki(ln.replace(/^\*#+\s*/, '')); if (d) { sense = { d, ex: [] }; ph.senses.push(sense); } }
      else if (ph && /^\*?:/.test(ln)) { if (sense) sense.ex.push(splitEx(ln.replace(/^\*?:+\s*/, ''))); }
    }
  }
  return { pos: pos.filter(s => s.senses.length), expr };
}
function lookupVi(word) {
  return cached('vi', word, async () => {
    const u = 'https://vi.wiktionary.org/w/api.php?action=parse&prop=wikitext&format=json&formatversion=2&redirects=1&page=' + encodeURIComponent(word);
    const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error('Wiktionary HTTP ' + r.status);
    const j = await r.json();
    if (!j.parse) return { word, notFound: true };
    const out = parseViWikt(j.parse.wikitext);
    return { word, ...out, notFound: !out.pos.length && !out.expr.length, url: 'https://vi.wiktionary.org/wiki/' + encodeURIComponent(j.parse.title) };
  });
}

// Câu ví dụ Anh–Việt: Tatoeba (CC BY 2.0 FR)
function lookupEx(word) {
  return cached('vidu', word, async () => {
    const q = word.includes(' ') ? `"${word}"` : '=' + word;
    const u = 'https://api.tatoeba.org/unstable/sentences?lang=eng&trans:lang=vie&showtrans=matching&sort=relevance&limit=40&q=' + encodeURIComponent(q);
    const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw new Error('Tatoeba HTTP ' + r.status);
    const j = await r.json();
    const list = (j.data || []).map(s => {
      const tr = (s.translations || []).filter(t => t.lang === 'vie').sort((a, b) => b.is_direct - a.is_direct);
      return tr.length ? { en: s.text, vi: tr[0].text, id: s.id } : null;
    }).filter(Boolean);
    const words = s => s.en.split(/\s+/).length;
    const good = list.filter(s => words(s) >= 4 && words(s) <= 16);
    return { word, total: j.paging?.total || list.length, list: (good.length >= 4 ? good : list).slice(0, 12) };
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = decodeURIComponent(url.pathname);
  try {
    if (p === '/api/dict') {
      const w = (url.searchParams.get('w') || '').trim();
      if (!/^[A-Za-z][A-Za-z' -]{0,39}$/.test(w)) return send(res, 400, { error: 'bad word' });
      return send(res, 200, await lookup(w));
    }
    const tm = /^\/api\/tra\/(en|vi|vidu)$/.exec(p);
    if (tm) {
      const w = (url.searchParams.get('w') || '').trim().toLowerCase().replace(/\s+/g, ' ');
      if (!/^[a-z][a-z' -]{0,39}$/.test(w)) return send(res, 400, { error: 'Từ không hợp lệ (chỉ chữ cái tiếng Anh, dấu cách, - và \')' });
      try { return send(res, 200, await ({ en: lookupEn, vi: lookupVi, vidu: lookupEx })[tm[1]](w)); }
      catch (e) { return send(res, 502, { error: String(e.message || e) }); }
    }
    if (p === '/api/samples' && req.method === 'GET') {
      const ids = fs.readdirSync(SAMPLES).filter(f => MIME[path.extname(f)]).map(f => path.basename(f, path.extname(f)));
      return send(res, 200, ids);
    }
    const sm = /^\/api\/samples\/([A-Za-z0-9_-]{1,40})$/.exec(p);
    if (sm) {
      const id = sm[1];
      const existing = fs.readdirSync(SAMPLES).filter(f => path.basename(f, path.extname(f)) === id);
      if (req.method === 'GET') return existing.length ? serveFile(res, path.join(SAMPLES, existing[0])) : send(res, 404, { error: 'none' });
      if (req.method === 'DELETE') { existing.forEach(f => fs.unlinkSync(path.join(SAMPLES, f))); return send(res, 200, { ok: true }); }
      if (req.method === 'PUT') {
        const type = (req.headers['content-type'] || '').split(';')[0].trim();
        const ext = AUDIO_EXT[type];
        if (!ext) return send(res, 415, { error: 'unsupported type ' + type });
        const body = await readBody(req, 8 * 1024 * 1024);
        existing.forEach(f => fs.unlinkSync(path.join(SAMPLES, f)));
        fs.writeFileSync(path.join(SAMPLES, id + ext), body);
        return send(res, 200, { ok: true });
      }
      return send(res, 405, { error: 'method' });
    }
    if (p.startsWith('/api/')) return send(res, 404, { error: 'unknown api' });
    if (p.startsWith('/noidung/')) {
      const f = safeJoin(NOIDUNG, p.slice('/noidung/'.length));
      return f ? serveFile(res, f) : send(res, 403, { error: 'forbidden' });
    }
    const f = safeJoin(PUBLIC, p === '/' ? 'index.html' : p.slice(1));
    return f ? serveFile(res, f) : send(res, 403, { error: 'forbidden' });
  } catch (e) {
    console.error(e);
    send(res, 502, { error: String(e.message || e) });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Spalding Phonics đang chạy: http://localhost:${PORT}`);
  console.log('Đóng cửa sổ này (hoặc Ctrl+C) để tắt.');
});
