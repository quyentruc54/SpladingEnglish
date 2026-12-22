// Bài tập kiểm tra các phonogram (70 Spalding + bổ sung) — 5 dạng, có theo dõi phonogram yếu (hộp Leitner 0–5, lưu trong progress.bt)
import { D, parseMarking, renderMarking, esc } from './data.js';
import { settings, progress, save } from './store.js';
import * as A from './audio.js';

// Hàm dùng chung lấy từ app.js (tránh import vòng): app, $, bi, shuffle, playSound, sayAll, stop
let X;
export function initBaiTap(ctx) { X = ctx; }

const ROUND = 10;      // số câu mỗi lượt
const BOARD = 8;       // số cặp mỗi ván ghép cặp

export const DANG = [
  { id: 'nghe', ten: 'Nghe âm → chọn phonogram', en: 'Hear it, pick it',
    mo: 'Nghe một âm, chọn tất cả phonogram có thể đọc âm đó (có thể nhiều hơn một: /er/ → er, ir, ur, ear).' },
  { id: 'doc', ten: 'Nhìn phonogram → xếp các âm', en: 'All sounds, in order',
    mo: 'Như ôn thẻ Spalding: nhìn phonogram, bấm đủ các âm của nó theo đúng thứ tự trên thẻ.' },
  { id: 'viet', ten: 'Chính tả phonogram', en: 'Phonogram dictation',
    mo: 'Nghe các âm của một phonogram rồi gõ lại phonogram đó. Âm trùng nhau (ay/ai…) sẽ có từ khóa gợi ý.' },
  { id: 'tu', ten: 'Phonogram trong từ', en: 'Phonograms in words',
    mo: 'Điền phonogram còn thiếu vào từ, hoặc cho biết phonogram trong từ đọc âm thứ mấy.' },
  { id: 'ghep', ten: 'Ghép cặp tốc độ', en: 'Speed match',
    mo: `Ghép ${BOARD} phonogram với các âm (hoặc từ khóa) của nó, càng nhanh càng tốt. Lưu thời gian tốt nhất.` },
];

// ---------- Theo dõi độ thuộc ----------
const st = () => (progress.bt ||= { pg: {}, best: {} });
function mark(pg, good) {
  const s = st().pg[pg] ||= { ok: 0, bad: 0, box: 0 };
  if (good) { s.ok++; s.box = Math.min(5, s.box + 1); } else { s.bad++; s.box = 0; }
  s.t = Date.now();
}
const boxOf = pg => st().pg[pg]?.box ?? -1;          // -1 = chưa làm
const isWeak = pg => { const s = st().pg[pg]; return !!s && s.bad > 0 && s.box < 3; };
const lvl = pg => { const b = boxOf(pg); return b < 0 ? 'chua' : b <= 1 ? 'yeu' : b <= 3 ? 'vua' : 'thuoc'; };

// ---------- Âm ----------
const ipaOf = s => { const v = s[settings.accent]; return v === 'i' ? 'iː' : v; };
const keyOf = s => s.sp + '|' + ipaOf(s);      // "cùng một âm" = cùng ký hiệu Spalding và cùng IPA giọng đang chọn
const seqOf = p => p.sounds.map(keyOf).join(' ');
const items = pgs => pgs.flatMap(p => p.sounds.map((s, i) => ({ p, i, s, key: keyOf(s) })));
const soundHtml = s => `<b class="bt-sp">/${esc(s.sp)}/</b>${s.nt ? `<small> ${esc(s.nt)}</small>` : ''}<small class="bt-ipa">/${esc(s[settings.accent])}/</small>`;
const soundsText = p => p.sounds.map(s => `/${s.sp}/${s.nt ? ' ' + s.nt : ''}`).join(' ');
const lessonLink = p => `<a class="chip" href="#/bai/P${p.n}">${esc(p.pg)}</a>`;

// Từ khóa với phonogram bị che: pl▢▢
function maskKw(p, kw) {
  const i = kw.toLowerCase().indexOf(p.pg);
  if (i < 0) return null;
  return `${esc(kw.slice(0, i))}${'<span class="bt-box"></span>'.repeat(p.pg.length)}${esc(kw.slice(i + p.pg.length))}`;
}

// Chọn n mục, ưu tiên phonogram yếu / chưa làm (hộp thấp), có yếu tố ngẫu nhiên
function rank(list, pgOf) {
  const w = x => { const b = boxOf(pgOf(x)); return (b < 0 ? 1 : b) + Math.random() * 2.5; };
  return list.map(x => [w(x), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
}
const pick = (list, n, pgOf) => X.shuffle(rank(list, pgOf).slice(0, n));
const sample = (list, n) => X.shuffle([...list]).slice(0, n);

// ---------- Phạm vi ----------
function scopes() {
  const out = [];
  const learned = D.pg.filter(p => progress.done['P' + p.n]);
  if (learned.length) out.push({ id: 'hoc', ten: 'Phonogram đã học', pg: learned });
  if (D.loTrinh?.nhom) D.loTrinh.nhom.forEach(g => out.push({ id: g.id, ten: g.ten, pg: g.pg.map(k => D.pgMap.get(k)) }));
  else [[1, 26], [27, 54], [55, D.pg.length]].forEach(([a, b]) => out.push({ id: `${a}-${b}`, ten: `Phonogram ${a}–${b}`, pg: D.pg.slice(a - 1, b) }));
  out.push({ id: 'all', ten: `Cả ${D.pg.length} phonogram`, pg: D.pg });
  const weak = D.pg.filter(p => isWeak(p.pg));
  if (weak.length) out.push({ id: 'yeu', ten: 'Phonogram yếu', pg: weak });
  return out;
}

// ================= Trang chính =================
export function viewBaiTap(dang, scopeId) {
  if (!dang) return menu();
  const d = DANG.find(x => x.id === dang);
  const sc = scopes().find(s => s.id === scopeId);
  if (!d || !sc) { X.app.innerHTML = '<div class="panel">Không có bài tập này (có thể chưa có phonogram yếu). <a href="#/bai-tap">Về Bài tập</a></div>'; return; }
  if (dang === 'ghep') return ghep(d, sc);
  run(d, sc);
}

function menu() {
  const list = scopes();
  const saved = localStorage.getItem('spd.btScope');
  const cur = list.find(s => s.id === saved) ? saved : list[0].id;
  const s = st();
  const count = k => D.pg.filter(p => lvl(p.pg) === k).length;
  X.app.innerHTML = `
  <h1>${X.bi('Bài tập phonogram', 'Phonogram practice')}</h1>
  <div class="panel">
    <h2>${X.bi('Phạm vi', 'Scope')}</h2>
    <div class="bt-scopes">${list.map(x => `<label class="bt-scope ${x.id === 'yeu' ? 'weak' : ''}"><input type="radio" name="bts" value="${x.id}" ${x.id === cur ? 'checked' : ''}> ${esc(x.ten)} <span class="muted">(${x.pg.length})</span></label>`).join('')}</div>
    <p class="muted small">Mỗi lượt ${ROUND} câu. Phonogram làm sai sẽ được hỏi lại nhiều hơn cho đến khi trả lời đúng liên tiếp.</p>
  </div>
  <div class="bt-dangs">${DANG.map((d, k) => `
    <div class="panel bt-dang">
      <div class="bt-num">${k + 1}</div>
      <h2>${X.bi(d.ten, d.en)}</h2>
      <p class="muted">${esc(d.mo)}</p>
      ${d.id === 'ghep' ? `<p class="small muted">Tốt nhất: ${['am', 'tu'].map(m => `${m === 'am' ? 'âm' : 'từ khóa'} ${s.best['ghep-' + m] ? s.best['ghep-' + m] + ' giây' : '—'}`).join(' · ')}</p>` : ''}
      <button class="btn primary" data-go="${d.id}">Bắt đầu</button>
    </div>`).join('')}</div>
  <div class="panel">
    <h2>${X.bi(`Mức độ thuộc ${D.pg.length} phonogram`, 'Mastery')}</h2>
    <div class="bt-legend small"><span class="lv thuoc">Đã thuộc ${count('thuoc')}</span><span class="lv vua">Đang nhớ ${count('vua')}</span><span class="lv yeu">Yếu ${count('yeu')}</span><span class="lv chua">Chưa làm ${count('chua')}</span></div>
    <div class="bt-mastery">${D.pg.map(p => {
      const r = s.pg[p.pg];
      return `<a class="lv ${lvl(p.pg)}" href="#/bai/P${p.n}" title="${esc(p.pg)} — ${r ? `đúng ${r.ok}, sai ${r.bad}, hộp ${r.box}/5` : 'chưa làm'}">${esc(p.pg)}</a>`;
    }).join('')}</div>
    <p class="muted small">Mỗi lần đúng, phonogram lên một hộp (tối đa 5); sai thì về hộp 0. Hộp 4–5 = đã thuộc.</p>
  </div>`;
  X.app.onclick = e => {
    const b = e.target.closest('[data-go]'); if (!b) return;
    const sc = X.app.querySelector('input[name=bts]:checked').value;
    localStorage.setItem('spd.btScope', sc);
    location.hash = `#/bai-tap/${b.dataset.go}/${sc}`;
  };
}

// ================= Khung chạy một lượt (dạng 1–4) =================
function run(d, sc) {
  const deck = DECK[d.id](sc.pg);
  const head = `<nav class="crumbs"><a href="#/bai-tap">← Bài tập</a> · ${esc(d.ten)} · ${esc(sc.ten)}</nav>`;
  if (!deck.length) { X.app.innerHTML = `${head}<div class="panel">Phạm vi này chưa có câu hỏi cho dạng bài này. Hãy chọn phạm vi khác.</div>`; return; }
  let i = 0, right = 0;
  const wrong = new Map();
  function show() {
    X.stop();
    X.app.onkeydown = null;
    if (i >= deck.length) return result();
    X.app.innerHTML = `${head}
    <div class="panel bt-q">
      <div class="count">Câu ${i + 1}/${deck.length} · đúng ${right}</div>
      <div id="btQ"></div>
      <div id="btFb"></div>
    </div>`;
    let answered = false;
    Q[d.id](deck[i], X.$('#btQ'), (good, marks, fb = '') => {
      if (answered) return; answered = true;
      marks.forEach(([pg, ok]) => { mark(pg, ok); if (!ok) wrong.set(pg, D.pgMap.get(pg)); });
      save();
      if (good) right++;
      X.$('#btFb').innerHTML = `<div class="d-res ${good ? 'good' : 'bad'}">${good ? '✓ Đúng' : '✗ Chưa đúng'}</div>${fb}
        <div class="row center"><button class="btn primary" id="btNext">${i + 1 < deck.length ? X.bi('Câu tiếp', 'Next') + ' →' : X.bi('Xem kết quả', 'Results')}</button></div>`;
      X.$('#btNext').focus();
      X.$('#btNext').onclick = () => { i++; show(); };
    });
  }
  function result() {
    const pct = Math.round(right / deck.length * 100);
    X.app.innerHTML = `${head}
    <div class="panel center">
      <h2>Kết quả: ${right}/${deck.length} <span class="bt-pct ${pct >= 85 ? 'good' : pct >= 60 ? 'mid' : 'bad'}">${pct}%</span></h2>
      ${wrong.size ? `<p>Phonogram cần ôn lại (bấm để mở bài học):</p><p>${[...wrong.values()].map(lessonLink).join('')}</p>` : '<p>Đúng hết! 🎉</p>'}
      <div class="row center">
        <button class="btn primary" id="btAgain">${X.bi('Lượt mới', 'Again')}</button>
        ${wrong.size ? `<a class="btn" href="#/bai-tap/${d.id}/yeu">${X.bi('Luyện phonogram yếu', 'Weak ones')}</a>` : ''}
        <a class="btn" href="#/bai-tap">${X.bi('Dạng khác', 'Other')}</a>
      </div>
    </div>`;
    X.$('#btAgain').onclick = () => viewBaiTap(d.id, sc.id);
  }
  show();
}

// ================= Chọn câu hỏi cho từng dạng =================
const DECK = {
  // Mỗi câu là một âm (khóa) có trong phạm vi
  nghe(pgs) {
    const byKey = new Map();
    X.shuffle(items(pgs)).forEach(it => { if (!byKey.has(it.key)) byKey.set(it.key, it); });
    return pick([...byKey.values()], ROUND, it => it.p.pg);
  },
  doc: pgs => pick(pgs, ROUND, p => p.pg),
  viet: pgs => pick(pgs, ROUND, p => p.pg),
  // Mỗi câu là một phonogram nằm trong một từ đã đánh dấu Spalding (noidung/words.json)
  tu(pgs) {
    const inScope = new Set(pgs.map(p => p.pg));
    const byPg = new Map();
    for (const list of Object.values(D.words)) for (const w of list) {
      const toks = parseMarking(w.m).flat();
      toks.forEach((t, idx) => {
        if (t.silent || !t.sound || !inScope.has(t.pg)) return;
        const p = D.pgMap.get(t.pg);
        if (!p?.sounds[t.sound - 1]) return;
        if (!byPg.has(t.pg)) byPg.set(t.pg, []);
        byPg.get(t.pg).push({ w, toks, idx, p, si: t.sound - 1 });
      });
    }
    const groups = [...byPg.values()];
    const chosen = pick(groups, ROUND, g => g[0].p.pg).map(g => g[Math.floor(Math.random() * g.length)]);
    // Phạm vi ít phonogram: bổ sung thêm từ khác cho đủ lượt
    const rest = X.shuffle(groups.flat().filter(x => !chosen.includes(x)));
    while (chosen.length < ROUND && rest.length) chosen.push(rest.pop());
    return X.shuffle(chosen).map(x => ({ ...x, kind: x.p.sounds.length > 1 && Math.random() < 0.5 ? 'am' : 'dien' }));
  },
};

// ================= Câu hỏi từng dạng =================
const Q = {
  // ---- Dạng 1: nghe âm → chọn (các) phonogram ----
  nghe(it, el, done) {
    const allWith = D.pg.filter(p => p.sounds.some(s => keyOf(s) === it.key));
    const allSet = new Set(allWith.map(p => p.pg));
    const correct = [it.p, ...sample(allWith.filter(p => p !== it.p), 2)];
    const others = D.pg.filter(p => !allSet.has(p.pg));
    // Phương án nhiễu: ưu tiên phonogram có chung chữ cái với đáp án (dễ nhầm hơn)
    const letters = new Set(correct.flatMap(p => [...p.pg]));
    const near = X.shuffle(others.filter(p => [...p.pg].some(c => letters.has(c))));
    const far = X.shuffle(others.filter(p => !near.includes(p)));
    const opts = X.shuffle([...correct, ...[...near, ...far].slice(0, 6 - correct.length)]);
    el.innerHTML = `
      <p class="bt-ask">Chọn <b>tất cả</b> phonogram có thể đọc âm này:</p>
      <div class="row center">
        <button class="btn primary big" id="btPlay">▶ ${X.bi('Nghe âm', 'Play')}</button>
        <button class="btn" id="btShow">${X.bi('Hiện ký hiệu', 'Show symbol')}</button>
      </div>
      <div class="bt-sym" id="btSym" hidden>${soundHtml(it.s)}</div>
      <div class="bt-grid">${opts.map(p => `<button class="bt-card" data-pg="${esc(p.pg)}">${esc(p.pg)}</button>`).join('')}</div>
      <div class="row center"><button class="btn primary" id="btCheck" disabled>${X.bi('Kiểm tra', 'Check')}</button></div>`;
    const play = () => X.playSound(it.p, it.i);
    X.$('#btPlay', el).onclick = play;
    X.$('#btShow', el).onclick = () => { X.$('#btSym', el).hidden = false; };
    const sel = new Set();
    el.onclick = e => {
      const c = e.target.closest('.bt-card'); if (!c || c.disabled) return;
      sel.has(c.dataset.pg) ? sel.delete(c.dataset.pg) : sel.add(c.dataset.pg);
      c.classList.toggle('sel');
      X.$('#btCheck', el).disabled = !sel.size;
    };
    X.$('#btCheck', el).onclick = () => {
      el.onclick = null;
      const marks = [];
      el.querySelectorAll('.bt-card').forEach(c => {
        const pg = c.dataset.pg, ok = allSet.has(pg), chosen = sel.has(pg);
        c.disabled = true;
        c.classList.add(ok && chosen ? 'ok' : ok ? 'miss' : chosen ? 'wrong' : 'off');
        if (ok || chosen) marks.push([pg, ok === chosen]);
      });
      X.$('#btCheck', el).hidden = true;
      X.$('#btSym', el).hidden = false;
      const good = marks.every(m => m[1]);
      done(good, marks, `
        <p class="center">Âm ${soundHtml(it.s)} được viết bằng: ${allWith.map(p => {
          const s = p.sounds.find(s => keyOf(s) === it.key);
          return `<a class="chip" href="#/bai/P${p.n}">${esc(p.pg)} · ${esc(s.kw)}</a>`;
        }).join('')}</p>
        ${good ? '' : '<p class="center muted small">Viền xanh đậm = đúng; viền cam = đúng nhưng bạn bỏ sót; đỏ = chọn sai.</p>'}`);
    };
    play();
  },

  // ---- Dạng 2: nhìn phonogram → bấm các âm theo thứ tự ----
  doc(p, el, done) {
    const own = p.sounds.map((s, i) => ({ p, i, s, key: keyOf(s) }));
    const ownKeys = new Set(own.map(x => x.key));
    const pool = new Map();
    // Âm nhiễu: ưu tiên âm của phonogram có chung chữ cái (ou → âm của o, u…)
    const near = D.pg.filter(q => q !== p && [...q.pg].some(c => p.pg.includes(c)));
    for (const it of [...X.shuffle(items(near)), ...X.shuffle(items(D.pg))])
      if (!ownKeys.has(it.key) && !pool.has(it.key)) pool.set(it.key, it);
    const nDis = p.sounds.length <= 2 ? 3 : 2;
    const chips = X.shuffle([...own, ...[...pool.values()].slice(0, nDis)]);
    el.innerHTML = `
      <p class="bt-ask">Bấm <b>tất cả</b> các âm của phonogram này theo <b>đúng thứ tự</b> trên thẻ. Mẹo: đọc to trước rồi mới bấm.</p>
      <div class="fc-letters">${esc(p.pg)}</div>
      <div class="bt-seq" id="btSeq"><span class="muted small">Các âm bạn chọn sẽ hiện ở đây</span></div>
      <div class="bt-chips">${chips.map((c, k) => `<button class="bt-chip" data-k="${k}">${soundHtml(c.s)}</button>`).join('')}</div>
      <div class="row center">
        <button class="btn" id="btUndo">⌫ ${X.bi('Xoá', 'Undo')}</button>
        <button class="btn primary" id="btCheck" disabled>${X.bi('Kiểm tra', 'Check')}</button>
      </div>`;
    const seq = [];
    const render = () => {
      X.$('#btSeq', el).innerHTML = seq.length ? seq.map((k, n) => `<span class="bt-slot">${n + 1}. ${soundHtml(chips[k].s)}</span>`).join('') : '<span class="muted small">Các âm bạn chọn sẽ hiện ở đây</span>';
      el.querySelectorAll('.bt-chip').forEach(b => { b.disabled = seq.includes(+b.dataset.k); });
      X.$('#btCheck', el).disabled = !seq.length;
    };
    el.onclick = e => {
      const b = e.target.closest('.bt-chip'); if (!b || b.disabled) return;
      const c = chips[+b.dataset.k];
      seq.push(+b.dataset.k); render();
      X.playSound(c.p, c.i);
    };
    X.$('#btUndo', el).onclick = () => { seq.pop(); render(); };
    X.$('#btCheck', el).onclick = () => {
      el.onclick = null;
      el.querySelectorAll('button').forEach(b => { b.disabled = true; });
      const good = seq.map(k => chips[k].key).join(' ') === seqOf(p);
      done(good, [[p.pg, good]], `
        <div class="bt-ans">${p.sounds.map((s, k) => `<div>${k + 1}. ${soundHtml(s)} — ${esc(s.kw)}</div>`).join('')}</div>
        <div class="row center"><button class="btn" id="btAll">▶ ${X.bi('Nghe cả thẻ', 'Play card')}</button> ${lessonLink(p)}</div>`);
      X.$('#btAll').onclick = () => X.sayAll(p);
    };
  },

  // ---- Dạng 3: nghe các âm → gõ phonogram ----
  viet(p, el, done) {
    const same = D.pg.filter(q => q !== p && seqOf(q) === seqOf(p));
    const hint = maskKw(p, p.sounds[0].kw);
    el.innerHTML = `
      <p class="bt-ask">Nghe các âm rồi gõ <b>phonogram</b> có đúng các âm đó (theo thứ tự).</p>
      <div class="row center">
        <button class="btn primary big" id="btPlay">▶ ${X.bi('Nghe các âm', 'Play sounds')}</button>
        <button class="btn" id="btShow">${X.bi('Hiện ký hiệu', 'Show symbols')}</button>
        ${same.length ? '' : `<button class="btn" id="btHint">💡 ${X.bi('Gợi ý', 'Hint')}</button>`}
      </div>
      <div class="bt-sym" id="btSym" hidden>${p.sounds.map(soundHtml).join(' ')}</div>
      <p class="center bt-hint" id="btHintT" ${same.length ? '' : 'hidden'}>
        ${same.length ? `Có ${same.length + 1} phonogram cùng âm này — viết phonogram trong từ khóa: ` : `${p.pg.length} chữ cái · từ khóa: `}<span class="bt-kw">${hint || esc(p.pg.length + ' chữ cái')}</span></p>
      <form id="btForm" class="row center">
        <input id="btIn" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Gõ phonogram…" maxlength="6">
        <button class="btn primary">${X.bi('Kiểm tra', 'Check')}</button>
      </form>`;
    X.$('#btPlay', el).onclick = () => X.sayAll(p);
    X.$('#btShow', el).onclick = () => { X.$('#btSym', el).hidden = false; };
    if (X.$('#btHint', el)) X.$('#btHint', el).onclick = () => { X.$('#btHintT', el).hidden = false; };
    X.$('#btIn', el).focus();
    X.$('#btForm', el).onsubmit = e => {
      e.preventDefault();
      const inp = X.$('#btIn', el), ans = inp.value.trim().toLowerCase();
      if (!ans || inp.disabled) return;
      inp.disabled = true;
      const good = ans === p.pg;
      const twin = same.find(q => q.pg === ans);
      const kws = [...new Set(p.sounds.map(s => s.kw))].join(', ');
      done(good, [[p.pg, good]], `
        ${good ? '' : `<p class="center">Bạn viết: <s>${esc(ans)}</s>${twin ? ` — đúng âm, nhưng từ khóa ở đây là <b>${esc(p.sounds[0].kw)}</b> nên viết <b>${esc(p.pg)}</b> (${esc(twin.pg)} là phonogram của <i>${esc(twin.sounds[0].kw)}</i>).` : ''}</p>`}
        <div class="fc-letters small-fc">${esc(p.pg)}</div>
        <p class="center">${p.sounds.map(soundHtml).join(' ')} · ${esc(kws)}</p>
        <p class="center">${lessonLink(p)}</p>`);
      X.$('#btSym', el).hidden = false;
    };
    X.sayAll(p);
  },

  // ---- Dạng 4: phonogram trong từ ----
  tu(it, el, done) {
    const { w, toks, idx, p, si } = it;
    const s = p.sounds[si];
    const ans = `<div class="target">${renderMarking(w.m, { highlight: p.pg, hlSound: si + 1, accent: settings.accent })}</div>
      <p class="center muted">/${esc(w[settings.accent] || w.uk)}/ · ${esc(w.vi)} · ${lessonLink(p)}</p>`;
    const playW = () => A.playWord(w.w);
    if (it.kind === 'am') {
      // Phonogram trong từ này đọc âm thứ mấy?
      const word = toks.map((t, k) => k === idx ? `<span class="bt-hl">${esc(t.letters)}</span>` : esc(t.letters)).join('');
      el.innerHTML = `
        <p class="bt-ask">Phonogram <b>${esc(p.pg)}</b> trong từ này đọc âm nào?</p>
        <div class="bt-word">${word}</div>
        <p class="center muted">${esc(w.vi)}</p>
        <div class="row center"><button class="btn" id="btPlay">▶ ${X.bi('Nghe từ', 'Play word')}</button></div>
        <div class="bt-chips">${p.sounds.map((x, k) => `<button class="bt-chip" data-k="${k}"><span class="bt-n">${k + 1}</span> ${soundHtml(x)}</button>`).join('')}</div>`;
      X.$('#btPlay', el).onclick = playW;
      el.onclick = e => {
        const b = e.target.closest('.bt-chip'); if (!b) return;
        el.onclick = null;
        const k = +b.dataset.k, good = k === si;
        el.querySelectorAll('.bt-chip').forEach(c => { c.disabled = true; if (+c.dataset.k === si) c.classList.add('ok'); else if (c === b) c.classList.add('wrong'); });
        done(good, [[p.pg, good]], `<p class="center">«${esc(p.pg)}» trong <b>${esc(w.w)}</b> đọc âm ${si + 1}: ${soundHtml(s)}</p>${ans}`);
        playW();
      };
      return;
    }
    // Điền phonogram còn thiếu: phương án = các phonogram cùng âm (dễ nhầm nhất) + phonogram khác
    const k0 = keyOf(s);
    const twins = X.shuffle(D.pg.filter(q => q !== p && q.sounds.some(x => keyOf(x) === k0))).slice(0, 3);
    const fill = X.shuffle(D.pg.filter(q => q !== p && !twins.includes(q) && q.pg.length === p.pg.length));
    const opts = X.shuffle([p, ...twins, ...fill.slice(0, 4 - 1 - twins.length)]);
    const word = toks.map((t, k) => k === idx ? '<span class="bt-box"></span>'.repeat(t.letters.length) : esc(t.letters)).join('');
    el.innerHTML = `
      <p class="bt-ask">Điền phonogram còn thiếu — âm còn thiếu là ${soundHtml(s)}</p>
      <div class="bt-word">${word}</div>
      <p class="center muted">${esc(w.vi)}</p>
      <div class="row center"><button class="btn" id="btPlay">▶ ${X.bi('Nghe từ', 'Play word')}</button></div>
      <div class="bt-grid">${opts.map(q => `<button class="bt-card" data-pg="${esc(q.pg)}">${esc(q.pg)}</button>`).join('')}</div>`;
    X.$('#btPlay', el).onclick = playW;
    el.onclick = e => {
      const b = e.target.closest('.bt-card'); if (!b) return;
      el.onclick = null;
      const good = b.dataset.pg === p.pg;
      el.querySelectorAll('.bt-card').forEach(c => { c.disabled = true; c.classList.add(c.dataset.pg === p.pg ? 'ok' : c === b ? 'wrong' : 'off'); });
      done(good, good ? [[p.pg, true]] : [[p.pg, false]], ans);
    };
    playW();
  },
};

// ================= Dạng 5: ghép cặp tốc độ =================
function ghep(d, sc) {
  const mode = localStorage.getItem('spd.btGhep') === 'tu' ? 'tu' : 'am';
  const head = `<nav class="crumbs"><a href="#/bai-tap">← Bài tập</a> · ${esc(d.ten)} · ${esc(sc.ten)}</nav>`;
  const label = p => mode === 'am' ? p.sounds.map(soundHtml).join(' ') : `<span class="bt-kw">${maskKw(p, p.sounds[0].kw) || esc(p.sounds[0].kw)}</span>`;
  const plain = p => mode === 'am' ? seqOf(p) : p.sounds[0].kw;
  // Chọn phonogram, bỏ những cái có nhãn trùng (ay/ai cùng /ā/…)
  const seen = new Set(), board = [];
  for (const p of rank(sc.pg, q => q.pg)) {
    if (board.length >= BOARD) break;
    if (seen.has(plain(p))) continue;
    seen.add(plain(p)); board.push(p);
  }
  if (board.length < 2) { X.app.innerHTML = `${head}<div class="panel">Phạm vi này quá ít phonogram để ghép cặp. Hãy chọn phạm vi khác.</div>`; return; }
  X.shuffle(board);
  const right = X.shuffle([...board]);
  X.app.innerHTML = `${head}
  <div class="panel bt-q">
    <div class="row center bt-mode">
      <span class="muted">Ghép phonogram với:</span>
      <button class="btn sm ${mode === 'am' ? 'primary' : ''}" data-mode="am">các âm</button>
      <button class="btn sm ${mode === 'tu' ? 'primary' : ''}" data-mode="tu">từ khóa</button>
      <span class="bt-timer" id="btTime">0 giây</span> <span class="muted" id="btErr"></span>
    </div>
    <div class="bt-match">
      <div class="bt-col">${board.map(p => `<button class="bt-tile l" data-pg="${esc(p.pg)}">${esc(p.pg)}</button>`).join('')}</div>
      <div class="bt-col">${right.map(p => `<button class="bt-tile r" data-pg="${esc(p.pg)}">${label(p)}</button>`).join('')}</div>
    </div>
    <div id="btFb"></div>
  </div>`;
  const t0 = Date.now();
  const tick = setInterval(() => {
    const el = X.$('#btTime');
    if (!el) return clearInterval(tick);
    el.textContent = Math.floor((Date.now() - t0) / 1000) + ' giây';
  }, 250);
  let selL = null, selR = null, matched = 0, errors = 0;
  const missed = new Set();
  X.app.onclick = e => {
    const m = e.target.closest('[data-mode]');
    if (m) { clearInterval(tick); localStorage.setItem('spd.btGhep', m.dataset.mode); return ghep(d, sc); }
    const t = e.target.closest('.bt-tile'); if (!t || t.disabled) return;
    const side = t.classList.contains('l') ? 'l' : 'r';
    X.app.querySelectorAll(`.bt-tile.${side}.sel`).forEach(x => x.classList.remove('sel'));
    t.classList.add('sel');
    if (side === 'l') selL = t; else selR = t;
    if (!selL || !selR) return;
    const a = selL, b = selR; selL = selR = null;
    if (a.dataset.pg === b.dataset.pg) {
      [a, b].forEach(x => { x.classList.remove('sel'); x.classList.add('ok'); x.disabled = true; });
      if (!missed.has(a.dataset.pg)) mark(a.dataset.pg, true);
      if (++matched === board.length) finish();
    } else {
      errors++; X.$('#btErr').textContent = `· ${errors} lần sai`;
      if (!missed.has(a.dataset.pg)) { missed.add(a.dataset.pg); mark(a.dataset.pg, false); }
      [a, b].forEach(x => { x.classList.remove('sel'); x.classList.add('wrong'); setTimeout(() => x.classList.remove('wrong'), 600); });
    }
  };
  function finish() {
    clearInterval(tick);
    const sec = Math.round((Date.now() - t0) / 1000);
    const s = st(), k = 'ghep-' + mode;
    const full = board.length === BOARD;
    const record = full && !errors && !(s.best[k] <= sec);
    if (record) s.best[k] = sec;
    save();
    X.$('#btFb').innerHTML = `
      <div class="d-res ${errors ? 'bad' : 'good'} center">Xong trong ${sec} giây · ${errors ? errors + ' lần sai' : 'không sai lần nào'}${record ? ' · 🏆 kỷ lục mới!' : ''}</div>
      ${full ? `<p class="center muted small">Tốt nhất (${mode === 'am' ? 'các âm' : 'từ khóa'}, không sai): ${s.best[k] ? s.best[k] + ' giây' : '—'}</p>` : ''}
      ${missed.size ? `<p class="center">Ghép nhầm: ${[...missed].map(pg => lessonLink(D.pgMap.get(pg))).join('')}</p>` : ''}
      <div class="row center"><button class="btn primary" id="btAgain">${X.bi('Ván mới', 'New board')}</button> <a class="btn" href="#/bai-tap">${X.bi('Dạng khác', 'Other')}</a></div>`;
    X.$('#btAgain').onclick = () => ghep(d, sc);
  }
}
