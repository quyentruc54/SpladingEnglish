// Lớp lấy dữ liệu, chạy được cả hai kiểu:
//  - "server": mở qua node server.js (máy tính) → dùng /api/... như cũ, cache và âm mẫu lưu trong thư mục data/.
//  - "web":    mở dạng trang tĩnh (GitHub Pages, app web server trên máy tính bảng) → trình duyệt gọi thẳng
//              Free Dictionary / vi.wiktionary / Tatoeba (đều cho phép CORS), cache và âm mẫu lưu trong IndexedDB.
// Phần phân tích dữ liệu từ điển dưới đây chép từ server.js; sửa bên nào thì sửa cả bên kia.

let modeP = null;
export function mode() {
  if (!modeP) modeP = fetch('api/samples', { cache: 'no-store' })
    .then(async r => (r.ok && Array.isArray(await r.json())) ? 'server' : 'web')
    .catch(() => 'web');
  return modeP;
}

// ---------- IndexedDB ----------
let dbP = null;
function db() {
  if (!dbP) dbP = new Promise((resolve, reject) => {
    const req = indexedDB.open('spalding', 1);
    req.onupgradeneeded = () => { req.result.createObjectStore('cache'); req.result.createObjectStore('samples'); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbP;
}
async function idb(store, method, ...args) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(store, method === 'get' || method === 'getAllKeys' ? 'readonly' : 'readwrite');
    const r = tx.objectStore(store)[method](...args);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

// Cache: IndexedDB → bản cache có sẵn trong data/cache của repo → gọi nguồn trên mạng
async function cached(dir, word, fetcher) {
  const key = (dir ? dir + '/' : '') + word;
  try { const v = await idb('cache', 'get', key); if (v) return v; } catch { }
  let out = null;
  try {
    const r = await fetch(`../data/cache/${dir ? dir + '/' : ''}${encodeURIComponent(encodeURIComponent(word))}.json`);
    if (r.ok) out = await r.json();
  } catch { }
  if (!out) out = await fetcher();
  try { await idb('cache', 'put', out, key); } catch { }
  return out;
}

const timeout = ms => (AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined);

function parseFreeDict(word, data, full) {
  const phon = [], meanings = [];
  for (const e of data) {
    for (const p of e.phonetics || []) {
      const accent = /-uk\.mp3$/.test(p.audio || '') ? 'uk' : /-us\.mp3$/.test(p.audio || '') ? 'us' : /-au\.mp3$/.test(p.audio || '') ? 'au' : '';
      if (p.text || p.audio) phon.push({ text: p.text || '', audio: p.audio || '', accent });
    }
    for (const m of e.meanings || []) {
      if (full) {
        const defs = (m.definitions || []).slice(0, 10).map(d => ({ d: d.definition, ex: d.example || '', syn: d.synonyms || [], ant: d.antonyms || [] }));
        meanings.push({ pos: m.partOfSpeech, defs, syn: m.synonyms || [], ant: m.antonyms || [] });
      } else {
        meanings.push({ pos: m.partOfSpeech, defs: (m.definitions || []).slice(0, 4).map(d => ({ d: d.definition, ex: d.example || '' })) });
      }
    }
  }
  return { word, phonetics: phon, meanings, source: (data[0] && data[0].sourceUrls) || [] };
}
async function freeDict(word, full) {
  const r = await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(word), { signal: timeout(10000) });
  if (r.status === 404) return { word, notFound: true };
  if (!r.ok) throw new Error('Free Dictionary HTTP ' + r.status);
  return parseFreeDict(word, await r.json(), full);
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
async function viWikt(word) {
  const u = 'https://vi.wiktionary.org/w/api.php?action=parse&prop=wikitext&format=json&formatversion=2&redirects=1&origin=*&page=' + encodeURIComponent(word);
  const r = await fetch(u, { signal: timeout(10000) });
  if (!r.ok) throw new Error('Wiktionary HTTP ' + r.status);
  const j = await r.json();
  if (!j.parse) return { word, notFound: true };
  const out = parseViWikt(j.parse.wikitext);
  return { word, ...out, notFound: !out.pos.length && !out.expr.length, url: 'https://vi.wiktionary.org/wiki/' + encodeURIComponent(j.parse.title) };
}

// Câu ví dụ Anh–Việt: Tatoeba (CC BY 2.0 FR)
async function tatoeba(word) {
  const q = word.includes(' ') ? `"${word}"` : '=' + word;
  const u = 'https://api.tatoeba.org/unstable/sentences?lang=eng&trans:lang=vie&showtrans=matching&sort=relevance&limit=40&q=' + encodeURIComponent(q);
  const r = await fetch(u, { signal: timeout(12000) });
  if (!r.ok) throw new Error('Tatoeba HTTP ' + r.status);
  const j = await r.json();
  const list = (j.data || []).map(s => {
    const tr = (s.translations || []).filter(t => t.lang === 'vie').sort((a, b) => b.is_direct - a.is_direct);
    return tr.length ? { en: s.text, vi: tr[0].text, id: s.id } : null;
  }).filter(Boolean);
  const words = s => s.en.split(/\s+/).length;
  const good = list.filter(s => words(s) >= 4 && words(s) <= 16);
  return { word, total: j.paging?.total || list.length, list: (good.length >= 4 ? good : list).slice(0, 12) };
}

// ---------- Hàm dùng trong app ----------
// Âm/IPA của một từ (cho nút nghe từ). Trả về object; lỗi thì { word, error: true }.
export async function dict(word) {
  const k = word.toLowerCase();
  try {
    if (await mode() === 'server') {
      const r = await fetch('api/dict?w=' + encodeURIComponent(k));
      return r.ok ? r.json() : { word: k, error: true };
    }
    if (!/^[a-z][a-z' -]{0,39}$/.test(k)) return { word: k, error: true };
    return await cached('', k, () => freeDict(k, false));
  } catch { return { word: k, error: true }; }
}

// Trang Tra từ: kind = en | vi | vidu. Lỗi thì ném Error có thông báo.
export async function tra(kind, w) {
  if (await mode() === 'server') {
    const r = await fetch(`api/tra/${kind}?w=${encodeURIComponent(w)}`);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status);
    return j;
  }
  if (!/^[a-z][a-z' -]{0,39}$/.test(w)) throw new Error('Từ không hợp lệ (chỉ chữ cái tiếng Anh, dấu cách, - và \')');
  const fn = { en: () => freeDict(w, true), vi: () => viWikt(w), vidu: () => tatoeba(w) }[kind];
  if (!fn) throw new Error('unknown');
  return cached(kind, w, fn);
}

// ---------- Âm mẫu giáo viên ----------
const sampleBlobUrls = new Map();   // chế độ web: id → object URL
export async function listSamples() {
  if (await mode() === 'server') return (await fetch('api/samples')).json();
  const ids = await idb('samples', 'getAllKeys');
  for (const id of ids) if (!sampleBlobUrls.has(id)) sampleBlobUrls.set(id, URL.createObjectURL(await idb('samples', 'get', id)));
  return ids;
}
export function sampleUrl(id) {
  return sampleBlobUrls.get(id) || `api/samples/${id}?t=${Date.now()}`;
}
export async function saveSample(id, blob) {
  if (await mode() === 'server') {
    const type = (blob.type || 'audio/webm').split(';')[0];
    const r = await fetch('api/samples/' + id, { method: 'PUT', headers: { 'Content-Type': type }, body: blob });
    if (!r.ok) throw new Error('Lưu âm mẫu thất bại: ' + (await r.text()));
    return;
  }
  await idb('samples', 'put', blob, id);
  if (sampleBlobUrls.has(id)) URL.revokeObjectURL(sampleBlobUrls.get(id));
  sampleBlobUrls.set(id, URL.createObjectURL(blob));
}
export async function deleteSample(id) {
  if (await mode() === 'server') { await fetch('api/samples/' + id, { method: 'DELETE' }); return; }
  await idb('samples', 'delete', id);
  if (sampleBlobUrls.has(id)) { URL.revokeObjectURL(sampleBlobUrls.get(id)); sampleBlobUrls.delete(id); }
}
