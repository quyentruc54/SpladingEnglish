// Phân âm tự động cho một từ bất kỳ (tab Tra từ), theo đúng kiểu đánh dấu của Lộ trình (noidung/words.json):
// phonogram trong âm tiết cách nhau bằng ".", âm tiết cách nhau bằng " ", số sau phonogram = âm thứ mấy, e#1..5 = e câm,
// chữ# = chữ câm khác (b trong lamb).
//
// Cách làm:
// 1. Căn chữ viết với IPA của từ điển (quy hoạch động): mỗi bước lấy một phonogram (ưu tiên phonogram nhiều chữ cái)
//    và một đoạn IPA khớp với một trong các âm của nó (IPA UK/US trong noidung/phonograms.json).
//    Nguyên âm không nhấn đọc lướt thành /ə/, /ɪ/, /i/ vẫn được chấp nhận; ở âm tiết mở, e/o/u đánh âm 2 (quy tắc 4: re·port).
//    Chữ không khớp quy luật (từ bất quy tắc như one, said) vẫn được đánh dấu nhưng bật cờ "cần kiểm".
// 2. Chia âm tiết theo chữ viết như Lộ trình: V·CV (na·vy), VC·CV (doc·tor), giữ cụm phụ âm + r/l (A·pril),
//    3 phụ âm thì chia trước phụ âm cuối hoặc trước cụm (help·ful, chil·dren), x đi với âm tiết trước (box·es),
//    phụ âm + le đi cùng âm tiết cuối (lit·tle), -ed đọc /ɪd/ thành âm tiết riêng (want·ed, ad·mit·ted).
// 3. Âm tiết nhấn chính lấy theo dấu ˈ trong IPA.
// Kiểm độ khớp với từ đã đánh dấu tay: node tools/kiem-phan-am.mjs
import { D } from './data.js';

const V_IPA = new Set([...'aeiouæɑɒʌɔəɜɪʊː']);  // ː đi liền nguyên âm
const isV = c => V_IPA.has(c);
const BLEND = /^(b|c|d|f|g|k|p|t|ph|th|sh|ch|wr)$/;  // phụ âm đứng trước r/l thành cụm đầu âm tiết (pr, bl, thr…)
const REDUCED = new Set(['ə', 'ɪ', 'i', 'ʊ', 'u', 'ər', 'ɪr', 'əː']);

// Chuẩn hoá IPA để so khớp: bỏ dấu phụ; gộp các cách ghi khác nhau giữa các từ điển.
// keepStress: trả về { s, stress } với stress = các vị trí dấu nhấn chính (ˈ) trong s.
export function normIpa(raw, keepStress = false) {
  const s = String(raw || '').normalize('NFD')
    .replace(/([lmnr])̩/g, 'ə$1')          // phụ âm làm âm tiết (n̩, l̩) = ə + phụ âm
    .replace(/[̀-ͯ]/g, '')             // t̬, ̃ …
    .replace(/[\/\[\]().‿\s\-ˑ]/g, '').replace(/:/g, 'ː')
    .replace(/ɝː?/g, 'ɜːr').replace(/ɚ/g, 'ər').replace(/ɹ/g, 'r').replace(/[ɾʔ]/g, 't').replace(/ɫ/g, 'l')
    .replace(/g/g, 'ɡ').replace(/ʧ/g, 'tʃ').replace(/ʤ/g, 'dʒ').replace(/ɛ/g, 'e').replace(/ᵻ/g, 'ɪ').replace(/ᵊ/g, 'ə')
    .replace(/ɐ/g, 'ʌ').replace(/əʊ/g, 'oʊ').replace(/eə/g, 'er').replace(/ɪə/g, 'ɪr').replace(/ʊə/g, 'ʊr').replace(/ʍ/g, 'w');
  if (!keepStress) return s.replace(/[ˈˌ]/g, '');
  const stress = []; let out = '';
  for (const c of s) { if (c === 'ˈ') stress.push(out.length); else if (c !== 'ˌ') out += c; }
  return { s: out, stress };
}

// Bảng ứng viên: phonogram → [[số âm, IPA chuẩn hoá, chi phí]]
let CAND = null;
function candidates() {
  if (CAND) return CAND;
  CAND = new Map();
  // cách đọc hay gặp mà bảng phonogram không ghi (số âm phải là âm có thật của phonogram đó)
  const extra = { x: [[1, 'ɡz'], [1, 'kʃ']], a: [[3, 'ɔː'], [3, 'ɔ'], [1, 'e']],
    o: [[1, 'ɔː'], [1, 'ɔ'], [1, 'ʌ'], [3, 'ʊ']], ow: [[2, 'o']], oa: [[1, 'o']], ou: [[2, 'ɔ']], ch: [[3, 'ʃ']] };
  // Phonogram bổ sung (bs, từ Logic of English) không dùng khi tự phân âm: từ vẫn đánh dấu theo 70 phonogram Spalding
  for (const p of D.pg.filter(p => !p.bs)) {
    const list = [];
    const add = (n, v, c) => { list.push([n, v, c]); if (v.includes('ː')) list.push([n, v.replace(/ː/g, ''), c + 0.1]); };
    p.sounds.forEach((s, i) => {
      for (const v of new Set([normIpa(s.uk), normIpa(s.us)])) {
        add(i + 1, v, 1);
        if (/r$/.test(v) && /r/.test(p.pg)) add(i + 1, v.slice(0, -1), 1);       // UK không đọc r
        else if (/[ɑɔɜ]ː?$/.test(v) && /r/.test(p.pg)) add(i + 1, v + 'r', 1); // US đọc r
      }
    });
    for (const [n, v] of extra[p.pg] || []) add(n, v, 1.05);
    if (p.pg === 'l') add(1, 'əl', 1.1);  // ta·ble /ˈteɪbəl/
    const seen = new Set();
    CAND.set(p.pg, list.filter(([n, v]) => v && !seen.has(n + v) && seen.add(n + v)));
  }
  return CAND;
}
// Phonogram nguyên âm = có ít nhất một âm là nguyên âm (dge, ti, qu… là phụ âm)
const vowelPg = new Map();
const isVowelPg = pg => {
  if (!vowelPg.has(pg)) { const p = D.pgMap.get(pg) || D.pg.find(x => x.pg === pg); vowelPg.set(pg, !!p && p.sounds.some(s => [...normIpa(s.uk)].some(c => isV(c) && c !== 'ː'))); }
  return vowelPg.get(pg);
};
// Token có đọc thành nguyên âm không (y âm 1 /j/, w… là phụ âm)
const isNucleus = t => !t.silentE && !t.silentX && !t.dbl && (t.pg === 'y' ? t.sound !== 1 : t.pg === 'ed' ? t.sound === 1 : isVowelPg(t.pg));

// Căn chữ viết ↔ IPA. Trả về { toks, cost, unsure } hoặc null
function align(word, ipa) {
  const C = candidates(), lw = word.toLowerCase(), n = lw.length, m = ipa.length;
  const maxLen = Math.max(...D.pg.map(p => p.pg.length));
  const INF = 1e9, cost = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(INF));
  const back = Array.from({ length: n + 1 }, () => new Array(m + 1));
  cost[0][0] = 0;
  const relax = (i, j, i2, j2, c, info) => {
    if (j2 < m && ipa[j2] === 'ː' && j2 > j) { j2++; c += 0.1; }  // từ điển ghi dài, ứng viên không
    if (cost[i][j] + c < cost[i2][j2]) { cost[i2][j2] = cost[i][j] + c; back[i2][j2] = { i, j, ...info }; }
  };
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    if (cost[i][j] >= INF) continue;
    if (j < m) relax(i, j, i, j + 1, 4, { skipIpa: true });  // âm không có chữ ghi (bất quy tắc)
    if (i === n) continue;
    const prev = back[i][j];
    for (let L = Math.min(maxLen, n - i); L >= 1; L--) {
      const g = lw.slice(i, i + L);
      if (!C.has(g)) continue;
      if (g === 'ed' && i + L !== n) continue;  // -ed chỉ là phonogram ở cuối từ
      const list = C.get(g);
      for (const [snd, v, c] of list) if (ipa.startsWith(v, j)) relax(i, j, i + L, j + v.length, c, { g, snd });
      // Nguyên âm đọc lướt (không nhấn): /ə/ /ɪ/ /i/ /ʊ/; hoặc khác hẳn quy luật (cần kiểm)
      if (isVowelPg(g) && g !== 'ed' && j < m && isV(ipa[j]) && ipa[j] !== 'ː') {
        for (let k = 1; k <= 3 && j + k <= m && isV(ipa[j + k - 1]); k++) {
          const seg = ipa.slice(j, j + k);
          if (list.some(([, v]) => v === seg)) continue;
          const red = REDUCED.has(seg) && ipa[j + k] !== 'ː';  // /iː/ là âm dài, không phải đọc lướt
          const near = list.find(([, v]) => seg[0] === 'ə' ? v === 'ʌ' : v[0] === seg[0]);
          relax(i, j, i + L, j + k, red ? 1.6 : 3, { g, snd: near ? near[0] : 1, unsure: !red, reduced: red });
        }
      }
    }
    const ch = lw[i];
    // Phụ âm đôi (rabbit, ball, session): một chữ không thêm âm, vẫn đánh dấu như thường
    if (!/[aeiouy]/.test(ch) && C.has(ch) && (prev?.g?.endsWith(ch) || lw[i + 1] === ch)) relax(i, j, i + 1, j, 0.3, { g: ch, snd: 1, dbl: true });
    // e câm: rẻ ở cuối từ (hoặc trước s/d cuối), đắt hơn ở giữa
    if (ch === 'e') relax(i, j, i + 1, j, i === n - 1 || (i === n - 2 && /[sd]/.test(lw[n - 1])) ? 0.3 : 1.2,
      i === n - 1 || (i === n - 2 && /[sd]/.test(lw[n - 1])) ? { g: 'e', silentE: true } : { g: 'e', silentX: true, quiet: true });
    // r không đọc (giọng UK sau nguyên âm) hoặc đọc thành ə
    if (ch === 'r') { relax(i, j, i + 1, j, 1.2, { g: 'r', snd: 1 }); if (ipa[j] === 'ə') relax(i, j, i + 1, j + 1, 1.2, { g: 'r', snd: 1 }); }
    // Chữ câm khác (b trong lamb, h trong hour…)
    relax(i, j, i + 1, j, 2.5, { g: ch, silentX: true });
    // Phụ âm đọc khác quy luật
    if (j < m && !isV(ipa[j]) && C.has(ch)) relax(i, j, i + 1, j + 1, 4, { g: ch, snd: 1, unsure: true });
  }
  if (cost[n][m] >= INF) return null;
  const toks = []; let i = n, j = m, skipped = false;
  while (i > 0 || j > 0) {
    const b = back[i][j];
    if (b.skipIpa) skipped = true;
    else toks.unshift({ letters: word.slice(b.i, i), pg: b.g, sound: b.snd || 1, silentE: !!b.silentE, silentX: !!b.silentX,
      dbl: !!b.dbl, reduced: !!b.reduced, quiet: !!b.quiet, j0: b.j, unsure: !!b.unsure });
    i = b.i; j = b.j;
  }
  return { toks, cost: cost[n][m], unsure: skipped || toks.some(t => t.unsure || (t.silentX && !t.quiet)) };
}

// Không có IPA: chỉ gạch phonogram (ưu tiên nhiều chữ cái), không đánh số âm
function alignLetters(word) {
  const lw = word.toLowerCase(), C = candidates(), toks = [];
  const maxLen = Math.max(...D.pg.map(p => p.pg.length));
  for (let i = 0; i < lw.length;) {
    let L = Math.min(maxLen, lw.length - i);
    const ok = g => C.has(g) && !(g === 'ed' && i + L !== lw.length) && !(/^[tsc]i$/.test(g) && !/[aeiou]/.test(lw[i + L] || ''));
    while (L > 1 && !ok(lw.slice(i, i + L))) L--;
    toks.push({ letters: word.slice(i, i + L), pg: lw.slice(i, i + L), sound: 0 });
    i += L;
  }
  const last = toks[toks.length - 1];  // e cuối sau phụ âm, từ còn nguyên âm khác → e câm
  if (last.pg === 'e' && toks.length > 2 && !isVowelPg(toks[toks.length - 2].pg) && toks.slice(0, -2).some(t => isVowelPg(t.pg))) last.silentE = true;
  return toks;
}

const LONG = { a: [2], e: [2], i: [2], o: [2], u: [2, 3], y: [3] };  // âm "dài" của nguyên âm đơn
// Loại e câm (Spalding): 1 nguyên âm trước đọc dài · 2 không để từ kết thúc bằng v/u · 3 c→/s/, g→/j/ · 4 mỗi âm tiết phải có nguyên âm · 5 còn lại
function silentType(toks, k) {
  const prev = toks.slice(0, k).filter(t => !t.silentX);
  const p1 = prev[prev.length - 1], p2 = prev[prev.length - 2];
  if (p1?.pg === 'l' && p2 && !isNucleus(p2) && k === toks.length - 1) return 4;
  const vi = prev.map(isNucleus).lastIndexOf(true);
  if (vi >= 0 && prev.length - 1 - vi === 1 && (prev[vi].sound === 0 ? /^[aeiou]$/.test(prev[vi].pg) : LONG[prev[vi].pg]?.includes(prev[vi].sound) && !prev[vi].reduced)) return 1;
  if (p1 && (p1.pg === 'v' || p1.pg === 'u')) return 2;
  if (p1 && ((p1.pg === 'c' || p1.pg === 'g') && (p1.sound === 2 || p1.sound === 0))) return 3;
  return 5;
}

// Chia âm tiết theo chữ viết. Hạt nhân = phonogram đọc thành nguyên âm; "phụ âm + le" cuối từ coi l là hạt nhân.
function syllabify(toks) {
  const n = toks.length;
  const nuc = toks.map((t, i) => {
    if (t.silentE || t.silentX) return false;
    if (t.pg === 'l' && i === n - 2 && toks[n - 1].silent === 4) return true;
    if (t.sound === 0) {  // không có IPA: đoán theo chữ
      if (t.pg === 'y') return i > 0;
      if (t.pg === 'ed') return /[td]$/.test(toks[i - 1]?.pg || '');
      return isVowelPg(t.pg);
    }
    return isNucleus(t);
  });
  const idx = nuc.map((v, i) => v ? i : -1).filter(i => i >= 0);
  if (idx.length <= 1) return [toks];
  const cut = [];  // vị trí bắt đầu âm tiết mới
  for (let q = 1; q < idx.length; q++) {
    const a = idx[q - 1], b = idx[q], cons = [];
    for (let i = a + 1; i < b; i++) cons.push(i);
    const C = cons.map(i => toks[i]), k = C.length;
    if (toks[b].pg === 'ed') {  // want·ed; ad·mit·ted (phụ âm đôi thì chia giữa)
      cut.push(k >= 2 && C[k - 1].pg === C[k - 2].pg ? cons[k - 1] : b); continue;
    }
    if (!k) { cut.push(b); continue; }                                   // ra·di·o
    if (k === 1) { cut.push(/^(x|ck)$/.test(C[0].pg) ? b : cons[0]); continue; }  // na·vy; box·es
    const blend = (C[k - 1].pg === 'r' || C[k - 1].pg === 'l') && BLEND.test(C[k - 2].pg) && toks[b].pg !== 'l';
    if (blend) cut.push(cons[k - 2]);              // A·pril, chil·dren, coun·try
    else if (k === 2) cut.push(cons[1]);           // doc·tor, lit·tle, les·son
    else cut.push(cons[k - 1]);                    // help·ful, thank·ful
  }
  const out = []; let s = 0;
  for (const c of cut) { out.push(toks.slice(s, c)); s = c; }
  out.push(toks.slice(s));
  return out.filter(x => x.length);
}

// Quy tắc 4 (âm tiết mở đọc âm dài): e/o/u đọc lướt ở cuối âm tiết mở → đánh âm 2 (re·port, po·ten·tial)
function openSyllableLong(syls) {
  syls.forEach((sy, k) => {
    if (k === syls.length - 1) return;
    const last = sy[sy.length - 1];
    if (last.reduced && /^[eou]$/.test(last.pg)) last.sound = 2;
  });
  // hậu tố -ful: u đánh âm 4 /ʊ/ (help·ful)
  const L = syls[syls.length - 1];
  if (syls.length > 1 && L.map(t => t.pg).join('') === 'ful') L[1].sound = 4;
}

const tokStr = t => t.silentE ? t.letters + '#' + t.silent : t.silentX ? t.letters + '#' : t.letters + (t.sound === 0 ? '0' : t.sound > 1 ? t.sound : '');

// ipaList: các cách ghi IPA (ưu tiên giọng đang chọn trước). Trả về { m, stress, unsure, ipa, auto } — stress = số thứ tự âm tiết nhấn (-1 nếu không rõ)
export function autoMark(word, ipaList = []) {
  if (!/^[a-z]+$/i.test(word)) return null;
  let best = null;
  ipaList.forEach((raw, order) => {
    if (!raw || /^\W*-|-\W*$/.test(raw)) return;  // bỏ IPA ghi một phần như "/-n̩/", "/(ˌ)ɪm-/"
    const { s, stress } = normIpa(raw, true);
    if (!s) return;
    const r = align(word, s);
    if (r && (!best || r.cost + order * 0.01 < best.cost)) best = { ...r, cost: r.cost + order * 0.01, stress, raw };
  });
  const toks = best ? best.toks : alignLetters(word);
  toks.forEach((t, k) => { if (t.silentE) t.silent = silentType(toks, k); });
  const syls = syllabify(toks);
  if (best) openSyllableLong(syls);
  let stress = -1;
  if (best && syls.length > 1 && best.stress.length) {
    const at = best.stress[0];
    stress = syls.findIndex(sy => sy.some(t => t.j0 >= at && (isNucleus(t) || t.pg === 'l')));
  }
  return { m: syls.map(sy => sy.map(tokStr).join('.')).join(' '), stress, unsure: best ? best.unsure : true, ipa: best?.raw || '', auto: !!best };
}
