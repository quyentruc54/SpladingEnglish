// Nạp nội dung (noidung/*.json), dựng lộ trình bài học, đánh dấu Spalding
export const D = {
  pg: [], rules: [], words: {}, khiNao: { pg: {}, chung: [], muc: {} }, docNoi: { phan: [] }, ghiChu: { chuDe: [] }, loTrinh: null, ruleAfter: new Map(), lessons: [], ipaFiles: {}, loe: null,
  lessonIdx: new Map(), wordMap: new Map(), pgMap: new Map(),
};

export async function loadData() {
  // Đường dẫn tương đối: chạy được cả qua server.js (http://localhost:3070/) lẫn GitHub Pages (…/public/)
  const get = n => fetch(`../noidung/${n}.json`, { cache: 'no-cache' }).then(r => {
    if (!r.ok) throw new Error(`Không đọc được noidung/${n}.json`);
    return r.json();
  });
  const [pg, rules, words, ipaFiles, khiNao, docNoi, loTrinh, ghiChu, loe] = await Promise.all([get('phonograms'), get('rules'), get('words'),
    fetch('ipa/files.json').then(r => r.ok ? r.json() : {}).catch(() => ({})),
    get('khi-nao').catch(() => null), get('doc-noi').catch(() => null), get('lo-trinh').catch(() => null), get('ghi-chu').catch(() => null),
    // Âm giọng Mỹ Logic of English: chỉ có trên máy cá nhân (tạo bằng python tools/am-loe.py, không đưa lên git)
    fetch('ipa/loe/files.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null)]);
  if (ghiChu?.chuDe) D.ghiChu = ghiChu;  // ghi chú theo chủ điểm
  if (docNoi) D.docNoi = docNoi;  // đọc đuôi -s/-es, -ed, nối âm
  if (khiNao) D.khiNao = khiNao;  // khi nào đọc âm nào (phonogram nhiều âm)
  D.ipaFiles = ipaFiles;  // bản ghi nguyên âm IPA (Wikimedia) có trên máy
  if (loe?.ipa) D.loe = loe;  // { ipa: { IPA: { file, pg, sp } }, pg: { phonogram: 'goc/…mp3' } }
  D.pg = pg; D.rules = rules; D.words = {};
  pg.forEach(p => D.pgMap.set(p.pg, p));
  for (const [k, list] of Object.entries(words)) {
    if (k.startsWith('_')) continue;
    D.words[k] = list.map(w => ({ ...w, us: w.us || w.uk, lesson: k }));
    D.words[k].forEach(w => D.wordMap.set(w.w.toLowerCase(), w));
  }
  // Lộ trình: thứ tự trong noidung/lo-trinh.json (nhóm âm); thiếu/sai thì dùng thứ tự Spalding gốc.
  // Mỗi quy tắc đặt ngay sau phonogram liên quan cuối cùng theo thứ tự đó.
  let order = pg.map(p => ({ p, g: null }));
  if (loTrinh?.nhom) {
    const list = loTrinh.nhom.flatMap(g => g.pg.map(k => ({ p: D.pgMap.get(k), g })));
    const ok = list.every(x => x.p) && new Set(list.map(x => x.p.n)).size === pg.length && list.length === pg.length;
    if (ok) { order = list; D.loTrinh = loTrinh; }
    else console.warn(`noidung/lo-trinh.json không đủ ${pg.length} phonogram, mỗi cái một lần — dùng thứ tự gốc.`);
  }
  const pos = new Map(order.map((x, i) => [x.p.pg, i]));
  const afterIdx = r => {
    const idx = r.pg.map(k => pos.get(k)).filter(i => i != null);
    return idx.length ? Math.max(...idx) : pos.get(pg[r.after - 1].pg);
  };
  rules.forEach(r => D.ruleAfter.set(r.n, order[afterIdx(r)].p));
  order.forEach((x, i) => {
    D.lessons.push({ id: 'P' + x.p.n, kind: 'P', n: x.p.n, pg: x.p, group: x.g });
    rules.filter(r => afterIdx(r) === i).sort((a, b) => a.n - b.n)
      .forEach(r => D.lessons.push({ id: 'R' + r.n, kind: 'R', n: r.n, rule: r, group: x.g }));
  });
  D.lessons.forEach((l, i) => { l.idx = i; D.lessonIdx.set(l.id, i); });
}

export const lessonById = id => D.lessons[D.lessonIdx.get(id)];
export const wordsOf = id => D.words[id] || [];

export function parseMarking(m) {
  return m.split(' ').map(syl => syl.split('.').map(tok => {
    // a2 = âm 2; a0 = chưa xác định âm; e#4 = e câm loại 4; b# = chữ câm khác (9)
    const mm = /^([A-Za-z]+?)(\d)?(?:#(\d?))?$/.exec(tok) || [, tok];
    return { letters: mm[1], pg: mm[1].toLowerCase(), sound: mm[2] ? +mm[2] : 1, silent: mm[3] == null ? 0 : mm[3] === '' ? 9 : +mm[3] };
  }));
}

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const SILENT = ['', 'làm nguyên âm trước đọc âm dài', 'không để từ kết thúc bằng v/u', 'làm c đọc /s/, g đọc /j/', 'mỗi âm tiết phải có nguyên âm', 'e không có nhiệm vụ rõ (loại 5)'];
SILENT[9] = 'chữ câm (không đọc)';

// Đánh dấu Spalding: gạch chân phonogram nhiều chữ cái, số âm phía trên, số e câm phía dưới
// stress = số thứ tự âm tiết nhấn chính (tính từ 0) → có dấu ˈ phía trước
export function renderMarking(m, { highlight, hlSound = 0, accent = 'us', stress = -1 } = {}) {
  return '<span class="mk">' + parseMarking(m).map((syl, k) => `<span class="syl${k === stress ? ' stress" title="Âm tiết được nhấn' : ''}">` + syl.map(t => {
    const p = D.pgMap.get(t.pg);
    const cls = ['pg'];
    if (t.letters.length > 1) cls.push('multi');
    if (t.silent) cls.push('silent');
    if (highlight && t.pg === highlight && (!hlSound || t.sound === hlSound)) cls.push('hl');
    let title = '';
    if (t.silent === 9) title = `${t.letters}: ${SILENT[9]}`;
    else if (t.silent) title = `e câm loại ${t.silent}: ${SILENT[t.silent]}`;
    else if (p && t.sound === 0) title = `${t.pg} — phonogram ${p.n} (chưa xác định âm thứ mấy)`;
    else if (p) { const s = p.sounds[t.sound - 1]; if (s) title = `${t.pg} — âm ${t.sound}: /${s.sp}/ · IPA /${s[accent]}/ · phonogram ${p.n}`; }
    const sup = !t.silent && t.sound > 1 ? `<sup>${t.sound}</sup>` : '';
    const sub = t.silent && t.silent < 9 ? `<sub>${t.silent}</sub>` : '';
    return `<span class="${cls.join(' ')}" data-pg="${esc(t.pg)}" title="${esc(title)}">${sup}${esc(t.letters)}${sub}</span>`;
  }).join('') + '</span>').join('') + '</span>';
}

// Markdown tối giản cho phần quy tắc: đoạn văn, gạch đầu dòng, **đậm**, *nghiêng*
export function miniMd(text) {
  const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>');
  let html = '', list = false;
  for (const ln of text.split('\n')) {
    if (ln.startsWith('- ')) { if (!list) { html += '<ul>'; list = true; } html += `<li>${inline(ln.slice(2))}</li>`; }
    else { if (list) { html += '</ul>'; list = false; } if (ln.trim()) html += `<p>${inline(ln)}</p>`; }
  }
  return html + (list ? '</ul>' : '');
}
