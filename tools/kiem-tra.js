// Kiểm tra dữ liệu nội dung và xuất tài liệu để duyệt.
// Chạy: node tools/kiem-tra.js        (chỉ kiểm tra)
//       node tools/kiem-tra.js --xuat (kiểm tra + ghi lại các file .md trong Tailieu/)
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = f => JSON.parse(fs.readFileSync(path.join(ROOT, 'noidung', f), 'utf8'));

const PG = read('phonograms.json');
const RULES = read('rules.json');
const WORDS = read('words.json');
const errors = [], warns = [];
const pgMap = new Map(PG.map(p => [p.pg, p]));

function parseMarking(m) {
  return m.split(' ').map(syl => syl.split('.').map(tok => {
    // giống public/js/data.js: e#4 = e câm loại 4; l# = chữ câm khác (9), ví dụ could = c.ou5.l#.d
    const mm = /^([A-Za-z]+?)(\d)?(?:#(\d?))?$/.exec(tok);
    if (!mm) return { bad: tok };
    return { letters: mm[1], pg: mm[1].toLowerCase(), sound: mm[2] ? +mm[2] : 1, silent: mm[3] == null ? 0 : mm[3] === '' ? 9 : +mm[3] };
  }));
}

// 1. Phonogram table
// 70 phonogram Spalding, sau đó là phonogram bổ sung (bs) từ Logic of English
const NSP = PG.filter(p => !p.bs).length;
if (NSP !== 70) errors.push(`Có ${NSP} phonogram Spalding, cần 70`);
PG.forEach((p, i) => { if (p.bs && i < 70) errors.push(`Phonogram bổ sung «${p.pg}» phải đứng sau 70 phonogram Spalding`); });
PG.forEach((p, i) => { if (p.n !== i + 1) errors.push(`Phonogram thứ ${i + 1} có n=${p.n}`); });

// 1b. Khi nào đọc âm nào (noidung/khi-nao.json)
const KN = read('khi-nao.json');
for (const [k, v] of Object.entries(KN.pg)) {
  const p = pgMap.get(k);
  if (!p) { errors.push(`khi-nao.json: không có phonogram «${k}»`); continue; }
  if (v.am.length !== p.sounds.length) errors.push(`khi-nao.json «${k}»: ${v.am.length} dòng, phonogram có ${p.sounds.length} âm`);
  if (!KN.muc[v.muc]) errors.push(`khi-nao.json «${k}»: mức «${v.muc}» không hợp lệ`);
  (v.qt || []).forEach(n => { if (!RULES.some(r => r.n === n)) errors.push(`khi-nao.json «${k}»: không có quy tắc ${n}`); });
}
PG.filter(p => p.sounds.length > 1 && !KN.pg[p.pg]).forEach(p => warns.push(`khi-nao.json: chưa có phần cho «${p.pg}»`));

// 1c. Đuôi -s/-es, -ed, nối âm (noidung/doc-noi.json)
const DN = read('doc-noi.json');
for (const s of DN.phan) {
  (s.pg || []).forEach(g => { if (!pgMap.has(g)) errors.push(`doc-noi.json «${s.id}»: không có phonogram «${g}»`); });
  (s.qt || []).forEach(n => { if (!RULES.some(r => r.n === n)) errors.push(`doc-noi.json «${s.id}»: không có quy tắc ${n}`); });
  s.nhom.forEach(g => { if (!g.viDu?.length) warns.push(`doc-noi.json «${s.id}» / ${g.nhan}: chưa có ví dụ`); });
}

// 1d. Thứ tự lộ trình (noidung/lo-trinh.json): đủ mọi phonogram, mỗi cái một lần
const LT = read('lo-trinh.json');
const ltList = LT.nhom.flatMap(g => g.pg);
ltList.forEach(k => { if (!pgMap.has(k)) errors.push(`lo-trinh.json: không có phonogram «${k}»`); });
const ltDup = ltList.filter((k, i) => ltList.indexOf(k) !== i);
if (ltDup.length) errors.push(`lo-trinh.json: lặp ${[...new Set(ltDup)].join(', ')}`);
PG.filter(p => !ltList.includes(p.pg)).forEach(p => errors.push(`lo-trinh.json: thiếu «${p.pg}»`));

// 2. Words
const allWords = new Map();
for (const [lesson, list] of Object.entries(WORDS)) {
  if (lesson.startsWith('_')) continue;
  const lm = /^([PR])(\d+)$/.exec(lesson);
  if (!lm) { errors.push(`Khóa bài lạ: ${lesson}`); continue; }
  for (const w of list) {
    const tag = `${lesson}/${w.w}`;
    for (const k of ['w', 'm', 'uk', 'vi', 'ex', 'exv']) if (!w[k]) errors.push(`${tag}: thiếu ${k}`);
    if (allWords.has(w.w.toLowerCase())) errors.push(`${tag}: trùng với ${allWords.get(w.w.toLowerCase()).lesson}`);
    allWords.set(w.w.toLowerCase(), { ...w, lesson });
    const syls = parseMarking(w.m);
    const toks = syls.flat();
    const joined = toks.map(t => t.letters || '?').join('');
    if (joined.toLowerCase() !== w.w.toLowerCase()) errors.push(`${tag}: đánh dấu "${w.m}" ghép thành "${joined}"`);
    for (const t of toks) {
      if (t.bad) { errors.push(`${tag}: token lỗi "${t.bad}"`); continue; }
      const p = pgMap.get(t.pg);
      if (!p) { errors.push(`${tag}: "${t.pg}" không phải phonogram`); continue; }
      if (t.sound > p.sounds.length) errors.push(`${tag}: ${t.pg} chỉ có ${p.sounds.length} âm, đánh số ${t.sound}`);
      if (t.silent && t.silent < 9 && t.pg !== 'e') errors.push(`${tag}: chỉ e mới có loại e câm (#1–#5); chữ câm khác viết # không số`);
    }
    if (lm[1] === 'P') {
      const p = PG[+lm[2] - 1];
      if (!toks.some(t => t.pg === p.pg)) errors.push(`${tag}: bài phonogram "${p.pg}" nhưng từ không chứa phonogram này`);
    }
    if (!/[.?!]$/.test(w.ex)) warns.push(`${tag}: câu ví dụ thiếu dấu câu cuối`);
  }
}
for (let n = 1; n <= PG.length; n++) if (!WORDS['P' + n]) errors.push(`Thiếu từ vựng cho P${n}`);
for (const r of RULES) if (!WORDS['R' + r.n]) warns.push(`Quy tắc ${r.n} chưa có từ vựng riêng`);

// 3. Key words match sound number
for (const p of PG) p.sounds.forEach((s, i) => {
  const w = allWords.get(s.kw.toLowerCase());
  if (!w) { errors.push(`P${p.n} "${p.pg}" âm ${i + 1}: từ khóa "${s.kw}" chưa có trong words.json`); return; }
  const ok = parseMarking(w.m).flat().some(t => t.pg === p.pg && t.sound === i + 1);
  if (!ok) errors.push(`P${p.n} "${p.pg}" âm ${i + 1}: từ khóa "${s.kw}" (${w.m}) không có ${p.pg}${i + 1 > 1 ? i + 1 : ''}`);
});

// 4. Rules
if (RULES.length !== 29) errors.push(`Có ${RULES.length} quy tắc, cần 29`);
for (const r of RULES) {
  if (!(r.after >= 1 && r.after <= 70)) errors.push(`Quy tắc ${r.n}: after=${r.after}`);
  for (const g of r.pg) if (!pgMap.has(g)) errors.push(`Quy tắc ${r.n}: phonogram "${g}" không tồn tại`);
}

console.log(`Phonogram: ${PG.length} · Quy tắc: ${RULES.length} · Từ vựng: ${allWords.size}`);
warns.forEach(w => console.log('  ! ' + w));
errors.forEach(e => console.log('  ✗ ' + e));
console.log(errors.length ? `${errors.length} lỗi.` : 'Không có lỗi.');

// 5. Export review documents
if (process.argv.includes('--xuat')) {
  const ipa = (s, k) => '/' + s[k] + '/';
  let md = `# 70 Phonogram của Spalding Method\n\n` +
    `> File này được tạo tự động từ \`noidung/phonograms.json\` bằng \`node tools/kiem-tra.js --xuat\`. Muốn sửa, hãy sửa file JSON rồi chạy lại lệnh. Bản cũ: \`70-phonograms-spalding.ban-cu.md\`.\n\n` +
    `| # | Phonogram | Phiên âm Spalding | IPA Anh-Anh (UK) | IPA Anh-Mỹ (US) ⚠ | Từ khóa |\n|---|---|---|---|---|---|\n`;
  for (const p of PG) {
    md += `| ${p.n} | **${p.pg}** | ${p.sounds.map(s => '/' + s.sp + '/' + (s.nt ? ` (${s.nt})` : '')).join(', ')} | ${p.sounds.map(s => ipa(s, 'uk')).join(', ')} | ${p.sounds.map(s => ipa(s, 'us')).join(', ')} | ${p.sounds.map(s => s.kw).join(', ')} |\n`;
  }
  md += `\n⚠ Cột IPA Anh-Mỹ do Claude soạn theo cách ghi của Cambridge Dictionary — cần kiểm.\n\n## Thay đổi so với bảng cũ (sửa theo Writing Road to Reading)\n\n`;
  for (const p of PG) if (p.doi) md += `- **${p.n}. ${p.pg}** — ${p.doi}\n`;
  md += `\n## Cần đối chiếu với ấn bản sách bạn dùng\n\n`;
  for (const p of PG) if (p.kiem) md += `- **${p.n}. ${p.pg}** — ${p.kiem}\n`;
  md += `\n## Ký hiệu Spalding\n\n- ă, ĕ, ĭ, ŏ, ŭ = âm ngắn; ā, ē, ī, ō, ū = âm dài (đọc đúng tên chữ).\n- /oo/ như trong food; /o͝o/ như trong good; /ah/ như trong father.\n- Trong phần đánh dấu từ: số nhỏ phía trên phonogram = âm thứ mấy (không ghi = âm 1); phonogram nhiều chữ cái được gạch chân; số dưới chữ e = loại e câm.\n`;
  fs.writeFileSync(path.join(ROOT, 'Tailieu', '70-phonograms-spalding.md'), md);

  let tv = `# Từ vựng — bản để kiểm tra\n\n> Tạo tự động từ \`noidung/words.json\`. Toàn bộ từ vựng, IPA, nghĩa và câu ví dụ do Claude soạn — cần kiểm.\n> Đánh dấu: âm tiết cách nhau bằng dấu cách, phonogram cách nhau bằng dấu chấm, số = âm thứ mấy, e#n = e câm loại n.\n\n`;
  const lessonName = k => k[0] === 'P' ? `Phonogram ${k.slice(1)} — ${PG[+k.slice(1) - 1].pg}` : `Quy tắc ${k.slice(1)} — ${RULES[+k.slice(1) - 1].title}`;
  const order = [];
  for (let n = 1; n <= PG.length; n++) { order.push('P' + n); RULES.filter(r => r.after === n).forEach(r => order.push('R' + r.n)); }
  for (const k of order) {
    if (!WORDS[k]) continue;
    tv += `## ${lessonName(k)}\n\n| Từ | Đánh dấu | IPA UK | IPA US | Nghĩa | Câu ví dụ |\n|---|---|---|---|---|---|\n`;
    for (const w of WORDS[k]) tv += `| ${w.w} | \`${w.m}\` | /${w.uk}/ | /${w.us || w.uk}/ | ${w.vi} | ${w.ex} — *${w.exv}* |\n`;
    tv += '\n';
  }
  fs.writeFileSync(path.join(ROOT, 'Tailieu', 'tu-vung-can-kiem.md'), tv);
  console.log('Đã ghi Tailieu/70-phonograms-spalding.md và Tailieu/tu-vung-can-kiem.md');
}
process.exitCode = errors.length ? 1 : 0;
