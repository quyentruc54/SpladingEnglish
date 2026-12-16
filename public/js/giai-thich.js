// Giải thích bằng tiếng Việt vì sao một từ được phân âm (chia âm tiết, nhấn, đánh số âm) như phần đánh dấu Spalding.
// Dùng cho tab Tra từ: cả từ có trong bài (đánh dấu tay) lẫn từ phân âm tự động (phan-am.js).
import { D, parseMarking, esc, SILENT } from './data.js';
import { normIpa } from './phan-am.js';

const V_IPA = /[aeiouæɑɒʌɔəɜɪʊ]/;
const BLEND = /^(b|c|d|f|g|k|p|t|ph|th|sh|ch|wr)$/;
const md = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>');
const q = s => `<b>${esc(s)}</b>`;

// Token có đọc thành nguyên âm không (hạt nhân âm tiết)
function isVowelTok(t) {
  if (t.silent) return false;
  const p = D.pgMap.get(t.pg);
  if (!p) return /^[aeiouy]+$/.test(t.pg);
  const list = t.sound === 0 ? p.sounds : [p.sounds[t.sound - 1]].filter(Boolean);
  if (t.pg === 'y' && t.sound === 1) return false;
  return list.some(s => V_IPA.test(normIpa(s.uk)));
}
// Hạt nhân của một âm tiết: nguyên âm đầu tiên; "phụ âm + le" cuối từ thì l là hạt nhân
function nucleus(syl, isLast) {
  const i = syl.findIndex(isVowelTok);
  if (i >= 0) return i;
  if (isLast) { const l = syl.findIndex((t, k) => t.pg === 'l' && syl[k + 1]?.silent === 4); if (l >= 0) return l; }
  return -1;
}
const ipaOf = (t, accent) => { const s = D.pgMap.get(t.pg)?.sounds[t.sound - 1]; return s ? s[accent] || s.uk : ''; };
const sylText = syl => syl.map(t => t.letters).join('');
const letters = toks => toks.map(t => t.letters).join('');

// Vì sao chia âm tiết ở ranh giới giữa L và R
function whySplit(L, R, isLastR) {
  const a = nucleus(L, false), b = nucleus(R, isLastR);
  const coda = L.slice(a + 1).filter(t => !t.silent), onset = R.slice(0, Math.max(b, 0)).filter(t => !t.silent);
  const head = `${q(sylText(L))} · ${q(sylText(R))}: `;
  if (R[b]?.pg === 'ed') return head + `đuôi ${q('-ed')} đứng sau ${q('t')}/${q('d')} đọc /ɪd/ nên thành một âm tiết riêng (như want·ed).`;
  if (R[b]?.pg === 'l' && isLastR) return head + `phụ âm + ${q('le')} ở cuối từ tự tạo thành một âm tiết (chữ e câm loại 4), như ta·ble, lit·tle.`;
  if (!coda.length && !onset.length) return head + 'hai nguyên âm đứng liền nhau nhưng đọc tách thành hai âm nên chia ở giữa (như ra·di·o).';
  if (!coda.length && onset.length === 1)
    return head + `chỉ có một phụ âm ${q(letters(onset))} nằm giữa hai nguyên âm → phụ âm đi với âm tiết sau, âm tiết trước để mở (kiểu V·CV, như na·vy, ci·ty). Spalding chia âm tiết theo chữ viết, không theo cách đọc.`;
  if (!coda.length && onset.length >= 2 && (onset[onset.length - 1].pg === 'r' || onset[onset.length - 1].pg === 'l') && BLEND.test(onset[onset.length - 2].pg))
    return head + `cụm ${q(letters(onset.slice(-2)))} (phụ âm + r/l) đọc liền nhau nên giữ nguyên ở đầu âm tiết sau (như A·pril).`;
  if (!coda.length) return head + `nhóm phụ âm ${q(letters(onset))} đi cùng âm tiết sau.`;
  if (!onset.length) {
    if (/^(x|ck)$/.test(coda[coda.length - 1].pg)) return head + `${q(letters(coda))} luôn ở cuối âm tiết trước, không mở đầu âm tiết mới (như box·es, pock·et).`;
    return head + `phụ âm ${q(letters(coda))} ở lại âm tiết trước.`;
  }
  const c = coda.length + onset.length;
  if (coda.length === 1 && onset.length === 1 && coda[0].pg === onset[0].pg)
    return head + `hai phụ âm giống nhau ${q(coda[0].letters + onset[0].letters)} → chia đôi ở giữa (như lit·tle, les·son); chỉ đọc một âm.`;
  if (onset.length >= 2 && BLEND.test(onset[onset.length - 2].pg) && /^[rl]$/.test(onset[onset.length - 1].pg))
    return head + `${q(letters(coda))} ở lại âm tiết trước, cụm ${q(letters(onset.slice(-2)))} giữ nguyên ở đầu âm tiết sau (như chil·dren).`;
  if (c === 2) return head + `hai phụ âm khác nhau ${q(letters(coda))} và ${q(letters(onset))} nằm giữa hai nguyên âm → chia ở giữa (kiểu VC·CV, như doc·tor).`;
  return head + `${c} phụ âm liền nhau → ${q(letters(coda))} ở lại âm tiết trước, ${q(letters(onset))} sang âm tiết sau (như help·ful).`;
}

// ---- Quy luật trọng âm (xu hướng, có ngoại lệ) ----
// Đuôi kéo trọng âm về âm tiết ngay trước nó (dài trước ngắn sau để -ical thắng -ic)
const PRE = [['ity', 'a·BIL·i·ty, ac·TIV·i·ty, u·ni·VER·si·ty'], ['ical', 'po·LIT·i·cal, MU·si·cal'], ['tion', 'in·for·MA·tion, ed·u·CA·tion'],
  ['sion', 'de·CI·sion, tel·e·VI·sion'], ['cian', 'mu·SI·cian, e·lec·TRI·cian'], ['ious', 'de·LI·cious, am·BI·tious'], ['eous', 'cou·RA·geous'],
  ['ience', 'ex·PE·ri·ence'], ['ient', 'ef·FI·cient'], ['ial', 'SPE·cial, of·FI·cial'], ['ian', 'li·BRAR·i·an'], ['ic', 'e·co·NOM·ic, sci·en·TIF·ic']]
  .map(([s, ex]) => ({ s, ex }));
// Đuôi tự mang trọng âm (-eer trước -ee)
const SELF = [['eer', 'en·gi·NEER, vol·un·TEER'], ['ese', 'Vi·et·nam·ESE, Chi·NESE'], ['ique', 'u·NIQUE, tech·NIQUE'], ['ette', 'cig·a·RETTE'], ['ee', 'em·ploy·EE, ref·er·EE'], ['oo', 'bam·BOO, kan·ga·ROO']]
  .map(([s, ex]) => ({ s, ex }));
// Đuôi không làm đổi trọng âm của từ gốc
const NEUTRAL = [['ness', 'HAP·py → HAP·pi·ness'], ['ment', 'em·PLOY → em·PLOY·ment'], ['ful', 'BEAU·ty → BEAU·ti·ful'], ['less', 'CARE → CARE·less'],
  ['able', 'COM·fort → COM·fort·a·ble'], ['ing', 'be·GIN → be·GIN·ning'], ['ly', 'CARE·ful → CARE·ful·ly'], ['er', 'TEACH → TEACH·er']].map(([s, ex]) => ({ s, ex }));
const PREFIX = ['dis', 'mis', 'pre', 'un', 're', 'be'];

// Âm tiết chứa chữ cái thứ pos (tính từ 0)
const sylAt = (syls, pos) => { let c = 0; for (let k = 0; k < syls.length; k++) { c += sylText(syls[k]).length; if (pos < c) return k; } return syls.length - 1; };
// Ví dụ cùng kiểu, bỏ chính từ đang tra
const others = (ex, w) => ex.split(', ').filter(x => x.replace(/·/g, '').toLowerCase() !== w).join(', ');
const cap = (syls, k) => syls.map((s, i) => i === k ? sylText(s).toUpperCase() : sylText(s)).join('·');

function stressRule(syls, stress, pos) {
  const n = syls.length, w = syls.map(sylText).join('').toLowerCase();
  const shown = `<b>${esc(cap(syls, stress))}</b>`;
  // 1. Đuôi kéo trọng âm về trước nó
  const pre = PRE.find(x => w.endsWith(x.s) && w.length > x.s.length + 1);
  if (pre) {
    const want = sylAt(syls, w.length - pre.s.length) - 1;
    if (want >= 0 && want === stress)
      return `Quy luật: từ có đuôi <b>-${pre.s}</b> thường nhấn vào <b>âm tiết ngay trước đuôi</b> → ${shown}. ${others(pre.ex, w) ? `Cùng kiểu: ${esc(others(pre.ex, w))}.` : ''} Đuôi này còn làm trọng âm của từ gốc dịch về sát nó.`;
    if (want >= 0) return `Từ có đuôi <b>-${pre.s}</b> thường nhấn âm tiết ngay trước đuôi, nhưng từ này nhấn ${shown} — <span class="warn">ngoại lệ</span> (hoặc -${esc(pre.s)} ở đây không phải đuôi thêm vào), cần học thuộc.`;
  }
  // 2. Đuôi tự mang trọng âm
  const self = SELF.find(x => w.endsWith(x.s) && w.length > x.s.length + 1);
  if (self) {
    if (stress === n - 1) return `Quy luật: đuôi <b>-${self.s}</b> tự mang trọng âm → nhấn chính đuôi: ${shown}. ${others(self.ex, w) ? `Cùng kiểu: ${esc(others(self.ex, w))}.` : ''}`;
    return `Đuôi <b>-${self.s}</b> thường tự mang trọng âm, nhưng từ này nhấn ${shown} — <span class="warn">ngoại lệ</span> (như COF·fee, com·MIT·tee), cần học thuộc.`;
  }
  // 3. Đuôi không đổi trọng âm
  const neu = NEUTRAL.find(x => w.endsWith(x.s) && w.length > x.s.length + 2);
  const neuTxt = neu && sylAt(syls, w.length - neu.s.length) > stress
    ? `Đuôi <b>-${neu.s}</b> (nếu là đuôi thêm vào từ gốc) không làm đổi trọng âm: từ mới nhấn đúng chỗ của từ gốc (${esc(neu.ex)}).` : '';
  // 4. Tiền tố không nhận nhấn chính
  const pf = PREFIX.find(p => w.startsWith(p) && w.length > p.length + 2 && sylText(syls[0]).toLowerCase() === p);
  const pfTxt = pf && stress > 0 ? `Tiền tố <b>${pf}-</b> thường không nhận nhấn chính (re·PORT, un·HAP·py, dis·LIKE) nên nhấn rơi sau nó.` : '';
  // 5. Từ 2 âm tiết: danh/tính từ nhấn đầu, động từ nhấn sau
  let two = '';
  if (n === 2) {
    const isN = pos.some(p => /noun|adjective/.test(p)), isV = pos.includes('verb');
    if (stress === 0) two = `Từ 2 âm tiết: <b>danh từ, tính từ</b> thường nhấn âm tiết 1 (TA·ble, HAP·py)${isN ? '' : isV ? ' — từ này là động từ nhưng vẫn nhấn đầu, cần học thuộc' : ''}.`;
    else two = `Từ 2 âm tiết: <b>động từ</b> thường nhấn âm tiết 2 (be·GIN, re·PORT)${isV ? '' : isN ? ' — từ này là danh/tính từ nhưng vẫn nhấn sau, cần học thuộc' : ''}.`;
    if (isN && isV) two += ' Một số từ vừa là danh từ vừa là động từ thì đổi trọng âm theo nghĩa: RE·cord (bản ghi) / re·CORD (ghi lại), PRE·sent / pre·SENT.';
  }
  const parts = [neuTxt, pfTxt, two].filter(Boolean);
  return parts.length ? 'Quy luật: ' + parts.join(' ') : 'Từ này không thuộc quy luật đuôi/tiền tố nào hay gặp — trọng âm cần học thuộc theo từ điển.';
}

// Không có IPA: đoán âm tiết nhấn theo đuôi từ
function guessStress(syls) {
  const n = syls.length, w = syls.map(sylText).join('').toLowerCase();
  const self = SELF.find(x => w.endsWith(x.s) && w.length > x.s.length + 1);
  if (self) return `đuôi <b>-${self.s}</b> tự mang trọng âm → có thể nhấn <b>${esc(cap(syls, n - 1))}</b>.`;
  const pre = PRE.find(x => w.endsWith(x.s) && w.length > x.s.length + 1);
  if (pre) { const k = sylAt(syls, w.length - pre.s.length) - 1; if (k >= 0) return `đuôi <b>-${pre.s}</b> kéo trọng âm về âm tiết ngay trước nó → có thể nhấn <b>${esc(cap(syls, k))}</b>.`; }
  const pf = PREFIX.find(p => sylText(syls[0]).toLowerCase() === p && w.length > p.length + 2);
  if (pf && n >= 2) return `tiền tố <b>${pf}-</b> thường không nhận nhấn → có thể nhấn <b>${esc(cap(syls, 1))}</b>.`;
  return '';
}

// m: chuỗi đánh dấu; stress: âm tiết nhấn (-1 = không rõ); ipa: IPA đã dùng (nếu có); pos: loại từ (noun, verb…)
export function explainMark(m, { stress = -1, ipa = '', accent = 'us', source = '', pos = [] } = {}) {
  const syls = parseMarking(m), n = syls.length;
  const items = [];

  // 1. Số âm tiết và chỗ chia
  const nucs = syls.map((s, k) => { const i = nucleus(s, k === n - 1); return i >= 0 ? s[i] : null; });
  const nucDesc = nucs.map(t => t?.pg === 'l' && !isVowelTok(t) ? `${q('le')} (phụ âm + le)` : t ? `${q(t.letters)}${t.sound > 0 && ipaOf(t, accent) ? ` /${esc(ipaOf(t, accent))}/` : ''}` : '?');
  const hasSilentE = syls.flat().some(t => t.silent && t.silent < 9);
  if (n === 1) {
    items.push(`<b>Âm tiết:</b> chỉ có một nguyên âm được đọc (${nucDesc[0]}) nên từ có <b>1 âm tiết</b>${hasSilentE ? '; chữ e câm không đọc nên không tính' : ''}.`);
  } else {
    const splits = [];
    for (let k = 0; k < n - 1; k++) splits.push(`<li>${whySplit(syls[k], syls[k + 1], k + 1 === n - 1)}</li>`);
    items.push(`<b>Âm tiết:</b> mỗi âm tiết có đúng một nguyên âm được đọc (${nucDesc.join(', ')}) → <b>${n} âm tiết</b>${hasSilentE ? ' (e câm không tính)' : ''}. Chỗ chia:<ul>${splits.join('')}</ul>`);
  }

  // 2. Trọng âm
  if (n > 1 && stress >= 0)
    items.push(`<b>Trọng âm:</b> trong IPA${ipa ? ` ${esc(ipa)}` : ''}, dấu ˈ đứng trước âm tiết thứ ${stress + 1} → ${q(sylText(syls[stress]))} đọc nhấn (to, rõ, dài hơn); ${n === 2 ? 'âm tiết còn lại' : 'các âm tiết còn lại'} đọc nhẹ, nguyên âm dễ bị đọc lướt.`
      + (/ˌ/.test(ipa) ? ' Dấu ˌ trong IPA là <b>nhấn phụ</b> (nhẹ hơn nhấn chính) — tiếng Anh tránh hai âm tiết không nhấn liền nhau ở đầu từ dài.' : '')
      + `<div class="tt-rule">${stressRule(syls, stress, pos)}</div>`);
  else if (n > 1) {
    const g = guessStress(syls);
    items.push('<b>Trọng âm:</b> IPA không cho biết rõ âm tiết nhấn nên chưa đánh dấu ˈ.'
      + (g ? `<div class="tt-rule">Đoán theo quy luật (chưa chắc chắn, nên kiểm lại với Cambridge): ${g}</div>` : ''));
  }
  else items.push('<b>Trọng âm:</b> từ một âm tiết nên không cần đánh dấu ˈ.');

  // 3. Từng phonogram
  const lines = [], simple = [], seen = new Set();
  syls.forEach((syl, k) => syl.forEach((t, i) => {
    const key = t.pg + t.sound + t.silent; if (seen.has(key)) return; seen.add(key);
    const p = D.pgMap.get(t.pg);
    if (t.silent === 9) { lines.push(`${q(t.letters)}: chữ câm — viết nhưng không đọc.`); return; }
    if (t.silent) { lines.push(`${q(t.letters)} cuối (số ${t.silent} phía dưới): e câm loại ${t.silent} — ${esc(SILENT[t.silent])}.`); return; }
    if (!p) return;
    if (t.sound === 0) { lines.push(`${q(t.letters)}: chưa xác định đọc âm thứ mấy (không có IPA).`); return; }
    const s = p.sounds[t.sound - 1]; if (!s) return;
    const multi = t.letters.length > 1 ? ` — gạch chân vì ${t.letters.length} chữ cùng ghi một âm` : '';
    if (p.sounds.length === 1) { simple.push(`${q(t.letters)} /${esc(s[accent] || s.uk)}/${multi ? ' (gạch chân)' : ''}`); return; }
    const when = D.khiNao?.pg?.[t.pg]?.am?.[t.sound - 1];
    let ln = `${q(t.letters)} → âm ${t.sound}/${p.sounds.length} /${esc(s.sp)}/ (IPA /${esc(s[accent] || s.uk)}/, như ${esc(s.kw)})`
      + (t.sound > 1 ? `, nên ghi số ${t.sound} phía trên` : ', là âm đầu tiên nên không ghi số') + multi + '.';
    if (when) ln += ` Khi nào đọc âm này: ${md(when)}`;
    // Nguyên âm đơn cuối âm tiết mở mà đọc âm ngắn (âm 1): ngoại lệ hay gặp (ci·ty, bo·dy)
    if (/^[aeiou]$/.test(t.pg) && t.sound === 1 && i === syl.length - 1 && k < n - 1)
      ln += ` <span class="warn">Lưu ý: ở cuối âm tiết mở, nguyên âm thường đọc âm dài (quy tắc 4), nhưng từ này đọc âm ngắn — Spalding vẫn chia theo chữ viết (như ci·ty).</span>`;
    lines.push(ln);
  }));
  if (simple.length) lines.push(`${simple.join(', ')}: chỉ có một cách đọc nên không cần ghi số.`);
  if (lines.length) items.push(`<b>Từng phonogram:</b><ul>${lines.map(l => `<li>${l}</li>`).join('')}</ul>`);

  return `<details class="tt-why" open><summary>Vì sao phân âm như vậy?</summary><ol>${items.map(x => `<li>${x}</li>`).join('')}</ol>${source ? `<div class="muted small">${source}</div>` : ''}</details>`;
}
