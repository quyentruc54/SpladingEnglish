import fs from 'fs';
// Kiểm phân âm tự động (public/js/phan-am.js) với các từ đã đánh dấu tay trong noidung/words.json.
// Chạy: node tools/kiem-phan-am.mjs
import path from 'path'; import { fileURLToPath } from 'url';
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..').replace(/\\/g, '/');
const { D } = await import('file:///' + R + '/public/js/data.js');
const { autoMark } = await import('file:///' + R + '/public/js/phan-am.js');
D.pg = JSON.parse(fs.readFileSync(R + '/noidung/phonograms.json')); D.pg.forEach(p => D.pgMap.set(p.pg, p));
const W = JSON.parse(fs.readFileSync(R + '/noidung/words.json'));
let ok = 0, tot = 0, okSeg = 0; const bad = [];
const strip = m => m.replace(/\d|#\d?/g, '');
for (const [k, l] of Object.entries(W)) { if (k[0] === '_') continue;
  for (const w of l) { if (!/^[a-z]+$/i.test(w.w)) continue;
    if (w.m.split(/[ .]/).some(t => D.pgMap.get(t.replace(/\d|#\d?/g, '').toLowerCase())?.bs)) continue;  // từ dùng phonogram bổ sung: máy không phân theo phonogram này
    tot++;
    const r = autoMark(w.w, [w.uk, w.us || w.uk]);
    const a = r.m.toLowerCase(), b = w.m.toLowerCase();
    if (a === b) ok++; else bad.push(`${w.w.padEnd(12)} tay: ${w.m.padEnd(22)} máy: ${r.m.padEnd(22)}${r.unsure ? ' ⚠' : ''}`);
    if (strip(a) === strip(b)) okSeg++;
  } }
console.log(`khớp hoàn toàn ${ok}/${tot}; khớp chia phonogram+âm tiết ${okSeg}/${tot}`);
console.log(bad.join('\n'));
