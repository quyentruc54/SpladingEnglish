// Ứng dụng chính: điều hướng và các màn hình
import { D, loadData, lessonById, wordsOf, renderMarking, parseMarking, miniMd, esc } from './data.js';
import { settings, progress, save, setBest, resetProgress } from './store.js';
import * as A from './audio.js';
import * as API from './api.js';
import { autoMark } from './phan-am.js';
import { explainMark } from './giai-thich.js';
import { initBaiTap, viewBaiTap } from './bai-tap.js';

const $ = (s, el = document) => el.querySelector(s);
document.documentElement.style.fontSize = (settings.fontScale || 112.5) + '%';  // cỡ chữ chọn trong Cài đặt
const app = $('#app');
const dlg = $('#practice');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const bi = (vi, en) => `${vi}<span class="en">${en}</span>`;
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const cls = s => s == null ? '' : s >= 85 ? 'good' : s >= 60 ? 'mid' : 'bad';
const lessonLabel = l => l.kind === 'P' ? `Phonogram «${esc(l.pg.pg)}»` : `Quy tắc ${l.n}`;

// Nhãn nguồn âm cho nút phát từ: giọng người (bản ghi Wiktionary qua Free Dictionary) hay giọng máy (trình duyệt)
const SRCL = {
  human: '<span class="srcl human" title="Bản ghi giọng người thật — Wiktionary, qua Free Dictionary API">người thật</span>',
  tts: '<span class="srcl tts" title="Giọng máy của trình duyệt (Edge/Chrome)">giọng máy</span>',
};
function labelSources(root) {
  root.querySelectorAll('[data-srcw]:not([data-srcl])').forEach(async b => {
    b.dataset.srcl = '…';
    const w = b.dataset.srcw, acc = b.dataset.srca || settings.accent;
    const human = !/\s/.test(w.trim()) && await A.hasDictAudio(w, acc).catch(() => false);
    b.dataset.srcl = human ? 'human' : 'tts';
    b.insertAdjacentHTML('beforeend', human ? SRCL.human : SRCL.tts);
  });
}

let playToken = 0;  // huỷ chuỗi phát âm đang chạy khi chuyển trang

// ================= Điều hướng =================
const routes = [
  [/^$/, viewHome],
  [/^bai\/([PR]\d+)$/, viewLesson],
  [/^bang$/, viewTable],
  [/^quy-tac$/, viewRules],
  [/^khi-nao$/, viewKhiNao],
  [/^tra-am(?:\/(.+))?$/, viewTraAm],
  [/^tra-tu(?:\/(.*))?$/, viewTraTu],
  [/^doc-noi(?:\/([\w-]+))?$/, viewDocNoi],
  [/^ghi-chu(?:\/([\w-]+))?$/, viewGhiChu],
  [/^on-tap$/, viewReview],
  [/^bai-tap(?:\/(\w+)\/([\w-]+))?$/, viewBaiTap],
  [/^chinh-ta\/([A-Za-z0-9]+)$/, viewDictation],
  [/^cai-dat$/, viewSettings],
];

function route() {
  A.stopAll(); playToken++;
  app.onclick = null; app.onkeydown = null;
  if (dlg.open) dlg.close();
  const h = location.hash.replace(/^#\/?/, '');
  for (const [re, fn] of routes) {
    const m = re.exec(h);
    if (m) {
      fn(...m.slice(1));
      const sec = /^(bai\/|chinh-ta\/)/.test(h) ? '' : h.split('/')[0];
      document.querySelectorAll('.nav a:not(.nav-sub a)').forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#/' + sec));
      document.querySelectorAll('.nav-sub a').forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#/' + h));
      window.scrollTo(0, 0);
      return;
    }
  }
  app.innerHTML = '<div class="panel">Không tìm thấy trang. <a href="#/">Về lộ trình</a></div>';
}

function renderAccent() {
  document.querySelectorAll('#acc button').forEach(b => b.classList.toggle('on', b.dataset.a === settings.accent));
}

// ================= Lộ trình =================
function viewHome() {
  const total = D.lessons.length;
  const done = D.lessons.filter(l => progress.done[l.id]).length;
  const next = D.lessons.find(l => !progress.done[l.id]) || D.lessons[0];
  app.innerHTML = `
  <section class="hero">
    <div>
      <h1>${bi('Lộ trình Spalding', 'Spalding roadmap')}</h1>
      <p class="muted">70 phonogram Spalding xếp theo nhóm: nguyên âm đơn, phụ âm đơn, nguyên âm ghép, phụ âm ghép — âm gần giống nhau đứng cạnh nhau. 29 quy tắc chính tả xen giữa, mỗi quy tắc ngay sau phonogram liên quan cuối cùng.${D.pg.length > 70 ? ` Cuối lộ trình: ${D.pg.length - 70} phonogram bổ sung từ bảng Logic of English.` : ''}</p>
    </div>
    <div class="progress-box">
      <div class="big">${done}<small>/${total} bài</small></div>
      <div class="bar"><span style="width:${(done / total * 100).toFixed(1)}%"></span></div>
      <a class="btn primary" href="#/bai/${next.id}">${done ? 'Tiếp tục' : 'Bắt đầu'}: ${lessonLabel(next)}</a>
    </div>
  </section>
  <div class="legend">${(D.loTrinh?.nhom || []).map(g => `<span class="tile-dot g-${g.mau}"></span> ${esc(g.ten)}`).join('')}
    <span class="tile-dot r"></span> Quy tắc <span class="tile-dot done"></span> Đã hoàn thành</div>
  ${roadmapSections()}`;
}

// Chia lộ trình thành từng nhóm âm (theo noidung/lo-trinh.json)
function roadmapSections() {
  if (!D.loTrinh) return `<div class="tiles">${D.lessons.map(tile).join('')}</div>`;
  const secs = [];
  for (const l of D.lessons) {
    if (!secs.length || secs.at(-1).g !== l.group) secs.push({ g: l.group, items: [] });
    secs.at(-1).items.push(l);
  }
  return secs.map(s => {
    const nP = s.items.filter(l => l.kind === 'P').length, nR = s.items.length - nP;
    const done = s.items.filter(l => progress.done[l.id]).length;
    return `<section class="rm-sec g-${s.g.mau}">
      <div class="rm-head"><h2>${esc(s.g.ten)}<span class="en">${esc(s.g.en)}</span></h2>
        <span class="rm-meta">${nP} phonogram${nR ? ` · ${nR} quy tắc` : ''} · ${done}/${s.items.length} xong</span>
        ${s.g.moTa ? `<span class="rm-desc">${esc(s.g.moTa)}</span>` : ''}</div>
      <div class="tiles">${s.items.map(tile).join('')}</div>
    </section>`;
  }).join('');
}

function tile(l) {
  const d = progress.done[l.id] ? ' done' : '';
  const cur = progress.last === l.id ? ' current' : '';
  if (l.kind === 'P') return `<a class="tile p${l.group ? ' g-' + l.group.mau : ''}${d}${cur}" href="#/bai/${l.id}" title="Bài ${l.idx + 1}: phonogram «${esc(l.pg.pg)}» (số ${l.n} theo Spalding)"><span class="no">${l.idx + 1}</span><span class="pgbig">${esc(l.pg.pg)}</span><span class="cap snds">${l.pg.sounds.map(s => esc(s.sp)).join(' · ')}</span></a>`;
  return `<a class="tile r${d}${cur}" href="#/bai/${l.id}" title="Bài ${l.idx + 1}: quy tắc ${l.n}"><span class="no">${l.idx + 1}</span><span class="rn">QT ${l.n}</span><span class="cap">${esc(l.rule.title)}</span></a>`;
}

// ================= Bài học =================
function viewLesson(id) {
  const l = lessonById(id);
  if (!l) { app.innerHTML = '<div class="panel">Không có bài này.</div>'; return; }
  progress.last = id; save();
  const prev = D.lessons[l.idx - 1], next = D.lessons[l.idx + 1];
  const words = wordsOf(id);
  app.innerHTML = `
  <nav class="crumbs"><a href="#/">Lộ trình</a> › Bài ${l.idx + 1}/${D.lessons.length} · ${lessonLabel(l)}</nav>
  ${l.kind === 'P' ? phonogramSection(l) : ruleSection(l)}
  <section>
    <div class="sec-head"><h2>${bi('Từ vựng', 'Vocabulary')}</h2>
      ${words.length ? `<a class="btn" href="#/chinh-ta/${id}">✎ ${bi('Chính tả bài này', 'Dictation')}</a>` : ''}</div>
    <div class="words">${words.map(w => wordCard(w, l.kind === 'P' ? l.pg.pg : null)).join('') || '<p class="muted">Chưa có từ vựng.</p>'}</div>
    <p class="note ghichu">Cách đọc phần đánh dấu: số nhỏ phía trên = âm thứ mấy của phonogram (không ghi = âm 1) · gạch chân = phonogram nhiều chữ cái · số dưới chữ e = loại e câm. Rê chuột lên chữ để xem âm; bấm vào chữ để mở bài phonogram đó.<br>Từ vựng, IPA và nghĩa do Claude soạn — chờ giáo viên kiểm tra.</p>
  </section>
  <footer class="lesson-foot">
    ${prev ? `<a class="btn" href="#/bai/${prev.id}">← ${lessonLabel(prev)}</a>` : '<span></span>'}
    <button class="btn ${progress.done[id] ? 'ok' : 'primary'}" id="doneBtn">${progress.done[id] ? '✓ Đã hoàn thành' : 'Đánh dấu hoàn thành'}</button>
    ${next ? `<a class="btn" href="#/bai/${next.id}">${lessonLabel(next)} →</a>` : '<span></span>'}
  </footer>`;
  $('#doneBtn').onclick = () => {
    if (progress.done[id]) delete progress.done[id];
    else progress.done[id] = new Date().toISOString().slice(0, 10);
    save();
    if (progress.done[id] && next) location.hash = '#/bai/' + next.id; else viewLesson(id);
  };
  if (l.kind === 'P') bindPhonogram(l);
  else $('#readRule').onclick = () => A.speak(l.rule.en.replace(/\*+/g, '').replace(/\n- /g, '. '));
}

// ---------- Phonogram ----------
function phonogramSection(l) {
  const p = l.pg;
  const related = D.rules.filter(r => r.pg.includes(p.pg));
  return `
  <section class="pg-hero">
    <div class="pg-card"><div class="pg-letters">${esc(p.pg)}</div><div class="pg-num">${l.group ? esc(l.group.ten) : p.n + ' / ' + D.pg.length}</div></div>
    <div class="pg-info">
      <div class="sec-head">
        <h1>${bi(`Phonogram «${esc(p.pg)}»`, `${p.sounds.length} sound${p.sounds.length > 1 ? 's' : ''}`)}</h1>
        <button class="btn primary" id="sayAll">▶ ${bi('Đọc các âm theo thứ tự', 'Say the sounds')}</button>
        ${loePg(p) ? `<button class="btn" id="sayLoe" title="Bản ghi nguyên phonogram «${esc(p.pg)}» của Logic of English (giọng Mỹ, chỉ dùng học cá nhân). Thứ tự âm có thể khác Spalding.">▶ ${bi('Nghe cả phonogram (US)', 'Whole phonogram')}</button>` : ''}
      </div>
      <table class="sounds">
        <thead><tr><th>#</th><th>Spalding</th><th>IPA UK</th><th>IPA US</th><th>${bi('Từ khóa', 'Key word')}</th><th></th></tr></thead>
        <tbody>${p.sounds.map((s, i) => soundRow(p, s, i)).join('')}</tbody>
      </table>
      ${khiNaoBlock(p)}
      ${p.doi || p.kiem || p.loe ? `<div class="notes ghichu">${p.doi ? `<p><b>Đã sửa theo WRTR:</b> ${esc(p.doi)}</p>` : ''}${p.loe ? `<p><b>Khác Spalding:</b> ${esc(p.loe)}</p>` : ''}${p.kiem ? `<p class="warn"><b>⚠ Cần kiểm:</b> ${esc(p.kiem)}</p>` : ''}</div>` : ''}
      ${docNoiLinks(s => s.pg.includes(p.pg))}
      ${related.length ? `<div class="related"><b>${bi('Quy tắc liên quan', 'Related rules')}:</b> ${related.map(r => `<a class="chip" href="#/bai/R${r.n}">QT ${r.n} · ${esc(r.title)}</a>`).join('')}</div>` : ''}
    </div>
  </section>`;
}

// Nguồn âm riêng lẻ của một âm: giáo viên thu > Logic of English (giọng Mỹ, nếu máy có) > Wikimedia (nguyên âm đọc riêng / phụ âm tách riêng khỏi "Ca · aCa")
// > ghép từ bản ghi giọng người (cụm âm kw, ks, juː… — tools/ghep-am.py) > giọng máy (nguyên âm đôi…) > không có
const SRC = {
  gv: 'Âm mẫu giáo viên thu',
  loe: 'Giọng người Mỹ — Logic of English (chỉ dùng học cá nhân)',
  wiki: 'Bản ghi IPA giọng người (Wikimedia)',
  wikir: 'Phụ âm tách riêng từ bản ghi IPA giọng người (Wikimedia)',
  wikik: 'Bản ghi IPA giọng người (Wikimedia) — phụ âm đọc kèm nguyên âm a',
  ghep: 'Ghép từ các bản ghi giọng người (Wikimedia)',
  tts: 'Giọng máy của trình duyệt — Wikimedia không có bản ghi riêng cho âm này',
};
// Âm không có bản ghi và không ghép được tự nhiên (nguyên âm đôi, âm có r kiểu Mỹ): giọng máy đọc một chữ có đúng âm đó
const TTS_AM = { 'eɪ': 'A', 'aɪ': 'eye', 'aʊ': 'ow', 'əʊ': 'oh', 'oʊ': 'oh', 'ɔɪ': 'oy', 'ɔːr': 'or', 'ɑːr': 'are', 'ɝː': 'err', 'wɝː': 'were' };
const ipaOf = s => { const v = s[settings.accent]; return v === 'i' ? 'iː' : v; };
// public/ipa/files.json: nguyên âm = "tên file"; phụ âm = { file: "rieng/…", goc } (đã tách riêng) hoặc { file, kem: true } (chưa tách)
const ipaEntry = s => { const e = D.ipaFiles[ipaOf(s)]; return !e ? null : typeof e === 'string' ? { file: e } : e; };
// Giọng Mỹ: ưu tiên âm Logic of English nếu máy có (public/ipa/loe/, không có trên bản web)
const loeEntry = s => settings.accent === 'us' ? D.loe?.ipa[ipaOf(s)] || null : null;
const loePg = p => settings.accent === 'us' ? D.loe?.pg?.[p.pg] || null : null;
function soundSource(p, i) {
  if (A.hasSample(`P${p.n}-${i + 1}`)) return 'gv';
  if (loeEntry(p.sounds[i])) return 'loe';
  const e = ipaEntry(p.sounds[i]);
  if (e) return e.kem ? 'wikik' : e.goc ? 'wikir' : e.ghep ? 'ghep' : 'wiki';
  if (TTS_AM[ipaOf(p.sounds[i])]) return 'tts';
  return null;
}
async function playIsolated(p, i) {
  const src = soundSource(p, i);
  if (src === 'gv') return A.playUrl(A.sampleUrl(`P${p.n}-${i + 1}`));
  if (src === 'loe') return A.playUrl('ipa/loe/' + loeEntry(p.sounds[i]).file);
  if (src?.startsWith('wiki') || src === 'ghep') return A.playUrl('ipa/' + ipaEntry(p.sounds[i]).file);
  if (src === 'tts') return A.speak(TTS_AM[ipaOf(p.sounds[i])], settings.accent, Math.min(settings.rate || 1, 0.8));
  throw new Error('Chưa có âm riêng cho âm này.');
}

function soundRow(p, s, i) {
  const id = `P${p.n}-${i + 1}`;
  const kw = D.wordMap.get(s.kw.toLowerCase());
  const has = A.hasSample(id);
  const src = soundSource(p, i);
  return `<tr data-i="${i}">
    <td class="num">${i + 1}</td>
    <td class="sp">/${esc(s.sp)}/${s.nt ? ` <small class="muted">${esc(s.nt)}</small>` : ''}</td>
    <td class="ipa ${settings.accent === 'uk' ? 'on' : ''}">/${esc(s.uk)}/</td>
    <td class="ipa ${settings.accent === 'us' ? 'on' : ''}">/${esc(s.us)}/</td>
    <td class="kw">${kw ? renderMarking(kw.m, { highlight: p.pg, accent: settings.accent }) : esc(s.kw)}</td>
    <td class="acts">
      ${src
        ? src === 'wikik'
          ? `<button class="ic src-wiki" data-act="sound" title="Nghe âm /${esc(s.sp)}/ — ${SRC.wikik}${ipaEntry(s).mau ? ': ' + esc(ipaEntry(s).mau) : ''}">▶ Âm <span class="srcl kem">kèm a</span></button>`
          : src === 'ghep'
            ? `<button class="ic src-wiki" data-act="sound" title="Nghe âm /${esc(s.sp)}/ — ${SRC.ghep}: ${ipaEntry(s).ghep.map(x => '/' + esc(x) + '/').join(' + ')}">▶ Âm <span class="srcl kem">ghép</span></button>`
          : src === 'tts'
            ? `<button class="ic" data-act="sound" title="Nghe âm /${esc(s.sp)}/ — ${SRC.tts} (đọc “${esc(TTS_AM[ipaOf(s)])}”). Giáo viên có thể thu âm mẫu để thay.">▶ Âm ${SRCL.tts}</button>`
          : src === 'loe'
            ? `<button class="ic src-loe" data-act="sound" title="Nghe riêng âm /${esc(s.sp)}/ — ${SRC.loe}: lấy từ phonogram «${esc(loeEntry(s).pg)}» /${esc(loeEntry(s).sp)}/">▶ Âm <span class="srcl loe">US</span></button>`
          : `<button class="ic src-${src === 'wikir' ? 'wiki' : src}" data-act="sound" title="Nghe riêng âm /${esc(s.sp)}/ — ${SRC[src]}">▶ Âm</button>`
        : `<button class="ic src-none" data-act="nosrc" title="Chưa có âm riêng — bật chế độ giáo viên để thu âm mẫu; trong lúc chờ, bấm ▶ Từ">▶ Âm</button>`}
      <button class="ic" data-act="kw" data-srcw="${esc(s.kw)}" data-srca="${settings.accent}" title="Nghe từ khóa “${esc(s.kw)}”">▶ Từ</button>
      <button class="ic" data-act="practice" title="Luyện đọc từ khóa">🎙</button>
      ${settings.teacher ? `<button class="ic rec" data-act="rec" title="Thu âm mẫu cho âm này">● Thu</button>${has ? `<button class="ic" data-act="del" title="Xoá âm mẫu">✕</button>` : ''}` : ''}
    </td></tr>`;
}

// Đọc một âm: ưu tiên âm riêng lẻ, nếu không có (hoặc lỗi) thì phát từ khóa
async function playSound(p, i) {
  if (soundSource(p, i)) { try { await playIsolated(p, i); return; } catch (e) { console.warn(e); } }
  await A.playWord(p.sounds[i].kw);
}

async function sayAll(p, onEach) {
  const token = ++playToken;
  for (let i = 0; i < p.sounds.length; i++) {
    if (token !== playToken) return;
    onEach?.(i);
    await playSound(p, i);
    await sleep(350);
  }
  if (token === playToken) onEach?.(-1);
}

function bindPhonogram(l) {
  const p = l.pg;
  const rows = () => app.querySelectorAll('.sounds tbody tr');
  const mark = i => rows().forEach((r, k) => r.classList.toggle('playing', k === i));
  $('#sayAll').onclick = () => sayAll(p, mark);
  if ($('#sayLoe')) $('#sayLoe').onclick = () => { playToken++; A.stopAll(); A.playUrl('ipa/loe/' + loePg(p)).catch(e => alert('Không phát được: ' + e.message)); };
  let recorder = null;
  $('.sounds').onclick = async e => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const i = +b.closest('tr').dataset.i, s = p.sounds[i], id = `P${p.n}-${i + 1}`;
    const kw = D.wordMap.get(s.kw.toLowerCase());
    switch (b.dataset.act) {
      case 'sound':
        playToken++; mark(i);
        try { await playIsolated(p, i); } catch (err) { alert(err.message); }
        mark(-1); break;
      case 'nosrc': alert(`Âm /${s.sp}/ (IPA /${ipaOf(s)}/) chưa có bản ghi riêng.\n\nBật chế độ giáo viên (Cài đặt) để thu âm mẫu cho âm này.\n\nTrong lúc chờ, bấm "▶ Từ" để nghe âm trong từ khóa “${s.kw}”.`); break;
      case 'kw': A.playWord(s.kw); break;
      case 'practice': openPractice({ text: s.kw, ipa: kw ? kw[settings.accent] : '', mark: kw?.m, key: 'w:' + s.kw, ref: () => A.playWord(s.kw) }); break;
      case 'del': if (confirm('Xoá âm mẫu này?')) { await A.deleteSample(id); viewLesson(l.id); } break;
      case 'rec':
        if (recorder) {
          const blob = await recorder.stop(); recorder = null;
          try { await A.saveSample(id, blob); viewLesson(l.id); } catch (err) { alert(err.message); }
        } else {
          try { A.stopAll(); recorder = await A.startRecording(); b.classList.add('live'); b.textContent = '■ Dừng'; }
          catch (err) { alert(err.message); }
        }
        break;
    }
  };
}

// ---------- Quy tắc ----------
function ruleSection(l) {
  const r = l.rule, after = D.ruleAfter.get(r.n);
  return `
  <section class="rule">
    <div class="sec-head"><h1>${bi(`Quy tắc ${r.n}: ${esc(r.title)}`, esc(r.titleEn))}</h1>
      <button class="btn" id="readRule">▶ ${bi('Nghe quy tắc', 'Read aloud (EN)')}</button></div>
    <div class="rule-cols">
      <div class="rule-text"><h3>English</h3>${miniMd(r.en)}</div>
      <div class="rule-text vi"><h3>Tiếng Việt</h3>${miniMd(r.vi)}</div>
    </div>
    <p class="muted">Xếp sau phonogram «${esc(after.pg)}».
      ${docNoiLinks(s => s.qt.includes(r.n))}
      ${r.pg.length ? 'Phonogram liên quan: ' + r.pg.map(g => { const p = D.pgMap.get(g); return `<a class="chip" href="#/bai/P${p.n}">${esc(g)}</a>`; }).join(' ') : ''}</p>
  </section>`;
}

// ---------- Thẻ từ vựng ----------
function wordCard(w, hl) {
  const wb = progress.best['w:' + w.w], sb = progress.best['s:' + w.w];
  const exHtml = esc(w.ex).replace(new RegExp(`\\b(${escRe(esc(w.w))})\\b`, 'i'), '<b>$1</b>');
  const lw = encodeURIComponent(w.w.toLowerCase());
  return `<article class="word" data-w="${esc(w.w)}">
    <div class="w-top"><div class="w-mark">${renderMarking(w.m, { highlight: hl, accent: settings.accent })}</div>
      ${wb != null ? `<span class="badge ${cls(wb)}" title="Điểm cao nhất">${wb}</span>` : ''}</div>
    <div class="w-ipa">
      <button class="ipa-btn ${settings.accent === 'uk' ? 'on' : ''}" data-act="say-uk" data-srcw="${esc(w.w)}" data-srca="uk" title="Nghe giọng Anh–Anh">UK /${esc(w.uk)}/ 🔊</button>
      <button class="ipa-btn ${settings.accent === 'us' ? 'on' : ''}" data-act="say-us" data-srcw="${esc(w.w)}" data-srca="us" title="Nghe giọng Anh–Mỹ">US /${esc(w.us)}/ 🔊</button>
    </div>
    <div class="w-vi">${esc(w.vi)}</div>
    <div class="w-ex"><p>${exHtml}</p><p class="exv">${esc(w.exv)}</p></div>
    <div class="w-acts">
      <button class="btn sm primary" data-act="practice-word">🎙 ${bi('Luyện từ', 'Word')}</button>
      <button class="btn sm" data-act="say-ex">▶ ${bi('Nghe câu', 'Sentence')}${SRCL.tts}</button>
      <button class="btn sm" data-act="practice-ex">🎙 ${bi('Luyện câu', 'Sentence')}${sb != null ? ` <span class="badge ${cls(sb)}">${sb}</span>` : ''}</button>
    </div>
    <div class="w-links">
      <button class="link" data-act="define">Định nghĩa (EN) ▾</button>
      <a href="#/tra-tu/${lw}">Tra từ đầy đủ →</a>
      <a target="_blank" rel="noopener" href="https://dictionary.cambridge.org/dictionary/english/${lw}">Cambridge ↗</a>
      <a target="_blank" rel="noopener" href="https://dictionary.cambridge.org/dictionary/english-vietnamese/${lw}">Cambridge Anh–Việt ↗</a>
    </div>
    <div class="w-def" hidden></div>
  </article>`;
}

// Một trình xử lý cho mọi thẻ từ trên trang
document.addEventListener('click', async e => {
  const b = e.target.closest('.word [data-act]');
  if (b) {
    const card = b.closest('.word');
    const w = D.wordMap.get(card.dataset.w.toLowerCase());
    if (!w) return;
    switch (b.dataset.act) {
      case 'say-uk': A.playWord(w.w, 'uk'); break;
      case 'say-us': A.playWord(w.w, 'us'); break;
      case 'say-ex': A.speak(w.ex); break;
      case 'practice-word': openPractice({ text: w.w, ipa: w[settings.accent], mark: w.m, key: 'w:' + w.w, ref: () => A.playWord(w.w) }); break;
      case 'practice-ex': openPractice({ text: w.ex, key: 's:' + w.w, ref: () => A.speak(w.ex) }); break;
      case 'define': toggleDefinition(card, w); break;
    }
    return;
  }
  // Bấm vào một phonogram trong phần đánh dấu → mở bài phonogram
  const pgEl = e.target.closest('.mk .pg');
  if (pgEl && !e.target.closest('dialog') && !e.target.closest('button')) {
    const p = D.pgMap.get(pgEl.dataset.pg);
    if (p && location.hash !== '#/bai/P' + p.n) location.hash = '#/bai/P' + p.n;
  }
});

async function toggleDefinition(card, w) {
  const box = $('.w-def', card);
  if (!box.hidden) { box.hidden = true; return; }
  box.hidden = false;
  box.innerHTML = '<span class="muted">Đang tra từ điển…</span>';
  const d = await A.dict(w.w);
  if (d.error) { box.innerHTML = '<span class="err">Không kết nối được từ điển (cần Internet).</span>'; return; }
  if (d.notFound) { box.innerHTML = '<span class="muted">Free Dictionary không có từ này — xem Cambridge.</span>'; return; }
  const ipas = [...new Set((d.phonetics || []).map(p => ipaShow(p.text)).filter(Boolean))];
  box.innerHTML = `
    ${ipas.length ? `<div class="muted small">IPA theo từ điển: ${ipas.map(esc).join(' · ')}</div>` : ''}
    ${d.meanings.slice(0, 3).map(m => `<div class="def"><i>${esc(m.pos)}</i><ol>${m.defs.slice(0, 3).map(x => `<li>${esc(x.d)}${x.ex ? `<div class="muted">“${esc(x.ex)}”</div>` : ''}</li>`).join('')}</ol></div>`).join('')}
    <div class="muted small">Nguồn: Free Dictionary API / Wiktionary (CC BY-SA)</div>`;
}

// ================= Luyện phát âm (hộp thoại) =================
function openPractice({ text, ipa, mark, key, ref }) {
  dlg.innerHTML = `
  <form method="dialog" class="dlg">
    <header><h3>${bi('Luyện phát âm', 'Pronunciation practice')} · ${settings.accent.toUpperCase()}</h3><button class="x" value="close" title="Đóng">✕</button></header>
    <div class="target">${mark ? renderMarking(mark, { accent: settings.accent }) : `<span class="sent">${esc(text)}</span>`}</div>
    ${ipa ? `<div class="t-ipa">/${esc(ipa)}/</div>` : ''}
    <div class="row center">
      <button type="button" class="btn" id="pRef">▶ ${bi('Nghe mẫu', 'Listen')}</button>
      <button type="button" class="btn primary big" id="pRec">🎙 ${bi('Bấm rồi nói', 'Tap & speak')}</button>
    </div>
    <div id="pStatus" class="status muted"></div>
    <div id="pResult"></div>
  </form>`;
  dlg.showModal();
  dlg.addEventListener('close', () => A.stopAll(), { once: true });
  $('#pRef', dlg).onclick = () => ref();
  $('#pRec', dlg).onclick = async () => {
    const btn = $('#pRec', dlg), st = $('#pStatus', dlg);
    A.stopAll();
    btn.disabled = true; btn.classList.add('live'); btn.innerHTML = '● Đang nghe…';
    st.textContent = 'Hãy nói ngay bây giờ…';
    try {
      const r = await A.practice(text);
      setBest(key, r.score);
      st.textContent = '';
      showResult(r);
    } catch (e) {
      st.innerHTML = `<span class="err">${esc(e.message)}</span>`;
    } finally {
      btn.disabled = false; btn.classList.remove('live'); btn.innerHTML = '🎙 ' + bi('Thử lại', 'Try again');
    }
  };
  function showResult(r) {
    const c = cls(r.score);
    const verdict = r.score >= 85 ? 'Rất tốt! · Excellent' : r.score >= 60 ? 'Khá — nghe lại mẫu rồi thử lần nữa · Good' : 'Chưa đúng — nghe mẫu, chú ý các âm được đánh dấu · Keep practising';
    let html = `<div class="result"><div class="score ${c}">${r.score}</div><div class="r-body">
      <div><b>${verdict}</b></div>
      ${r.heard ? `<div class="muted">Máy nghe được: “${esc(r.heard)}”</div>` : `<div class="muted">${esc(r.note || '')}</div>`}
    </div></div>`;
    if (r.words?.length > 1)
      html += `<div class="wordline">${r.words.map(w => `<span class="${w.ok ? 'good' : 'bad'}" title="${w.score != null ? Math.round(w.score) : ''}${w.err && w.err !== 'None' ? ' · ' + w.err : ''}">${esc(w.w)}</span>`).join(' ')}</div>`;
    if (r.alts?.length > 1) html += `<details class="muted small"><summary>Các khả năng máy nghe được</summary>${r.alts.map(esc).join(' · ')}</details>`;
    html += `<div class="row center"><button type="button" class="btn" id="pMine">▶ ${bi('Giọng của bạn', 'Your voice')}</button><button type="button" class="btn" id="pRef2">▶ ${bi('Mẫu', 'Model')}</button></div>`;
    $('#pResult', dlg).innerHTML = html;
    $('#pMine', dlg).onclick = () => A.playUrl(r.audioUrl);
    $('#pRef2', dlg).onclick = () => ref();
  }
}

// ================= Bảng phonogram (70 Spalding + bổ sung) =================
function viewTable() {
  app.innerHTML = `
  <div class="sec-head"><h1>${bi(`Bảng ${D.pg.length} phonogram`, `${D.pg.length} phonograms`)}</h1>
    <label class="toggle"><input type="checkbox" id="hideS"> ${bi('Ẩn âm để tự kiểm tra', 'Hide sounds')}</label></div>
  <div class="pg-grid" id="grid">${D.pg.map(p => `
    <div class="pgc ${progress.done['P' + p.n] ? 'done' : ''}" data-n="${p.n}" tabindex="0">
      <a class="n" href="#/bai/P${p.n}">${p.n}</a>
      <div class="l">${esc(p.pg)}</div>
      <div class="s">${p.sounds.map(s => '/' + esc(s.sp) + '/').join(' ')}</div>
      <div class="s ipa">${p.sounds.map(s => '/' + esc(s[settings.accent]) + '/').join(' ')}</div>
    </div>`).join('')}</div>`;
  $('#hideS').onchange = e => $('#grid').classList.toggle('hide', e.target.checked);
  const play = async c => {
    const p = D.pg[c.dataset.n - 1];
    app.querySelectorAll('.pgc.playing').forEach(x => x.classList.remove('playing'));
    c.classList.add('playing', 'reveal');
    await sayAll(p);
    c.classList.remove('playing');
  };
  $('#grid').onclick = e => { if (e.target.closest('a')) return; const c = e.target.closest('.pgc'); if (c) play(c); };
  $('#grid').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { const c = e.target.closest('.pgc'); if (c) { e.preventDefault(); play(c); } } };
}

// ================= Khi nào đọc âm nào =================
const mdInline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>');
const qtLinks = qt => (qt || []).map(n => `<a class="chip" href="#/bai/R${n}">QT ${n}</a>`).join('');

function khiNaoBlock(p) {
  const k = D.khiNao.pg[p.pg];
  if (!k) return '';
  const m = D.khiNao.muc[k.muc] || {};
  return `
  <div class="khinao">
    <div class="khinao-head"><b>${bi('Khi nào đọc âm nào?', 'Which sound when?')}</b>
      <span class="muc muc-${k.muc}">${esc(m.ten || k.muc)}</span>${qtLinks(k.qt)}</div>
    <table><tbody>${p.sounds.map((s, i) => `
      <tr><td class="snd">${i + 1}. /${esc(s.sp)}/ <span class="ipa">/${esc(s[settings.accent])}/</span></td><td>${mdInline(k.am[i] || '')}</td></tr>`).join('')}
    </tbody></table>
    ${k.ghiChu ? `<p class="small">${mdInline(k.ghiChu)}</p>` : ''}
    <p class="muted small"><a href="#/khi-nao">Xem bảng tổng hợp mọi phonogram nhiều âm →</a></p>
  </div>`;
}

function viewKhiNao() {
  const K = D.khiNao;
  const list = D.pg.filter(p => K.pg[p.pg]);
  app.innerHTML = `
  <h1>${bi('Khi nào đọc âm nào?', 'Which sound when?')}</h1>
  <h2>${bi('Nguyên tắc chung cho nguyên âm', 'General vowel principles')}</h2>
  <div class="khinao-chung">${K.chung.map(c => `
    <div class="kc"><b>${esc(c.tieuDe)}</b><span class="en">${esc(c.en)}</span>
      <p>${mdInline(c.noiDung)}</p>${c.viDu ? `<p class="vd">${mdInline(c.viDu)}</p>` : ''}${c.qt ? `<div>${qtLinks(c.qt)}</div>` : ''}</div>`).join('')}</div>
  ${Object.entries(K.muc).map(([key, m]) => {
    const rows = list.filter(p => K.pg[p.pg].muc === key);
    if (!rows.length) return '';
    return `
    <h2><span class="muc muc-${key}">${esc(m.ten)}</span><span class="en">${esc(m.en)}</span></h2>
    <p class="muted small">${esc(m.moTa)}</p>
    <table class="khinao-all"><tbody>${rows.map(p => {
      const k = K.pg[p.pg];
      return p.sounds.map((s, i) => `
      <tr class="${i ? '' : 'first'}">
        ${i ? '' : `<th rowspan="${p.sounds.length}"><a href="#/bai/P${p.n}">${esc(p.pg)}</a><div class="muted small">P${p.n}</div>${qtLinks(k.qt)}</th>`}
        <td class="snd">/${esc(s.sp)}/ <span class="ipa">/${esc(s[settings.accent])}/</span></td>
        <td>${mdInline(k.am[i] || '')}${i === p.sounds.length - 1 && k.ghiChu ? `<div class="small muted">${mdInline(k.ghiChu)}</div>` : ''}</td>
      </tr>`).join('');
    }).join('')}</tbody></table>`;
  }).join('')}
  <p class="note ghichu">Nội dung do Claude soạn theo kiến thức phonics phổ biến, chưa đối chiếu với WRTR — chờ giáo viên kiểm tra. Sửa trong <code>noidung/khi-nao.json</code>.</p>`;
}

// ================= Tra âm: âm → các cách viết (đảo ngược bảng phonogram) =================
// Tự tính từ noidung/phonograms.json + words.json, theo giọng đang chọn (UK/US)
const CUM_AM = new Set(['kw', 'ks', 'ɪd', 'ɡw', 'ʌf', 'ɒf', 'ɑːf', 'juː', 'wɜː', 'wɝː', 'æf', 'siː', 'ɪz']);
const NHOM_AM = [
  { id: 'nguyen-am', ten: 'Nguyên âm', en: 'Vowels' },
  { id: 'phu-am', ten: 'Phụ âm', en: 'Consonants' },
  { id: 'cum', ten: 'Cụm âm', en: 'Sound clusters' },
];
const nhomAm = ipa => CUM_AM.has(ipa) ? 'cum' : /^[æɑɒeɪiəʊuʌɔɜɝaoɚ]/.test(ipa) ? 'nguyen-am' : 'phu-am';

function buildTraAm() {
  const acc = settings.accent;
  // Từ dùng phonogram pg với âm thứ i: "pg|i" → [từ]
  const use = new Map();
  for (const list of Object.values(D.words)) for (const w of list)
    for (const syl of parseMarking(w.m)) for (const t of syl) {
      if (t.silent || !t.sound) continue;
      const k = t.pg + '|' + t.sound;
      if (!use.has(k)) use.set(k, []);
      if (!use.get(k).includes(w)) use.get(k).push(w);
    }
  const map = new Map();
  D.pg.forEach(p => p.sounds.forEach((s, i) => {
    const ipa = s[acc];
    if (!map.has(ipa)) map.set(ipa, { ipa, nhom: nhomAm(ipa), cach: [] });
    map.get(ipa).cach.push({ p, i, s, words: use.get(p.pg + '|' + (i + 1)) || [] });
  }));
  const all = [...map.values()];
  all.forEach(a => a.cach.sort((x, y) => y.words.length - x.words.length));
  return all.sort((a, b) => b.cach.length - a.cach.length || a.ipa.localeCompare(b.ipa));
}

const amHref = ipa => '#/tra-am/' + encodeURIComponent(ipa);
const amWords = a => [...new Set(a.cach.flatMap(c => c.words))];
async function playAm(c) { playToken++; A.stopAll(); try { await playSound(c.p, c.i); } catch (err) { console.warn(err); } }

function viewTraAm(key) {
  if (key != null) return viewTraAmChiTiet(decodeURIComponent(key));
  const all = buildTraAm();
  const acc = settings.accent;
  const nWords = new Set(all.flatMap(amWords)).size;
  const row = (a, k) => {
    const ws = amWords(a);
    return `
    <tr class="ta-row" data-k="${k}" data-q="${esc([a.ipa, ...a.cach.flatMap(c => [c.p.pg, c.s.sp, c.s.kw])].join(' ').toLowerCase())}" tabindex="0" title="Xem chi tiết âm /${esc(a.ipa)}/">
      <td><button class="ta-ipa sm" data-act="am" data-k="${k}" title="Nghe âm /${esc(a.ipa)}/">/${esc(a.ipa)}/ <span class="ta-play">▶</span></button></td>
      <td class="ta-sp">${[...new Set(a.cach.map(c => '/' + c.s.sp + '/'))].map(esc).join(' ')}</td>
      <td class="ta-pgs">${a.cach.map(c => `<span class="ta-pg${c.words.length ? '' : ' none'}" title="«${esc(c.p.pg)}» âm ${c.i + 1} · ${c.words.length} từ · từ khóa ${esc(c.s.kw)}">${esc(c.p.pg)}</span>`).join('')}</td>
      <td class="num">${a.cach.length}</td>
      <td class="num">${ws.length}</td>
      <td class="ta-vd">${a.cach.map(c => esc(c.s.kw)).slice(0, 4).join(', ')}</td>
      <td class="ta-go">›</td>
    </tr>`;
  };
  app.innerHTML = `
  <div class="sec-head"><h1>${bi('Tra âm', 'Sound → spellings')}</h1>
    <input type="search" id="taQ" class="ta-q" placeholder="Lọc: /eɪ/, ough, ay, steak…" autocomplete="off"></div>
  <p class="muted">Đảo ngược bảng ${D.pg.length} phonogram: mỗi âm (IPA ${acc === 'uk' ? 'Anh–Anh' : 'Anh–Mỹ'}) được viết bằng những phonogram nào.
    ${D.pg.length} phonogram cho <b>${all.length} âm</b>; ${nWords} từ trong bài học. Bấm vào một dòng để xem chi tiết. Đổi giọng US/UK ở thanh bên để xem cách gộp theo giọng kia.</p>
  ${NHOM_AM.map(g => {
    const list = all.map((a, k) => [a, k]).filter(([a]) => a.nhom === g.id);
    return `<div class="ta-group">
      <h2>${bi(`${g.ten} (${list.length})`, g.en)}</h2>
      <div class="ta-scroll"><table class="ta-sum">
        <thead><tr><th>Âm</th><th>Spalding</th><th>Cách viết <span class="muted small">(nhiều từ → ít từ)</span></th><th class="num">Số cách</th><th class="num">Số từ</th><th>Từ khóa</th><th></th></tr></thead>
        <tbody>${list.map(([a, k]) => row(a, k)).join('')}</tbody>
      </table></div></div>`;
  }).join('')}
  <p class="muted small" id="taNone" hidden>Không có âm nào khớp.</p>`;

  $('#taQ').oninput = e => {
    const q = e.target.value.trim().toLowerCase().replace(/^\/|\/$/g, '');
    app.querySelectorAll('.ta-row').forEach(r => r.hidden = !!q && !r.dataset.q.split(' ').some(x => x.includes(q)));
    app.querySelectorAll('.ta-group').forEach(g => g.hidden = !g.querySelector('.ta-row:not([hidden])'));
    $('#taNone').hidden = !!app.querySelector('.ta-row:not([hidden])');
  };
  const open = r => { location.hash = amHref(all[r.dataset.k].ipa); };
  app.onclick = e => {
    const b = e.target.closest('button[data-act="am"]');
    if (b) { e.stopPropagation(); playAm(all[b.dataset.k].cach[0]); return; }
    const r = e.target.closest('.ta-row'); if (r) open(r);
  };
  app.onkeydown = e => { const r = e.target.closest?.('.ta-row'); if (r && e.key === 'Enter') open(r); };
}

function viewTraAmChiTiet(ipa) {
  const all = buildTraAm();
  const acc = settings.accent, other = acc === 'uk' ? 'us' : 'uk';
  let k = all.findIndex(a => a.ipa === ipa);
  if (k < 0) {  // vừa đổi giọng: tìm âm tương ứng ở giọng kia
    const s = D.pg.flatMap(p => p.sounds).find(s => s[other] === ipa);
    if (s) { k = all.findIndex(a => a.ipa === s[acc]); if (k >= 0) history.replaceState(null, '', amHref(all[k].ipa)); }
  }
  if (k < 0) { app.innerHTML = `<div class="panel">Không có âm /${esc(ipa)}/. <a href="#/tra-am">Về bảng tra âm</a></div>`; return; }
  const a = all[k], prev = all[k - 1], next = all[k + 1];
  const g = NHOM_AM.find(g => g.id === a.nhom);
  const ws = amWords(a);
  const maxW = Math.max(1, ...a.cach.map(c => c.words.length));
  // Các âm khác mà cùng phonogram đó còn đọc
  const khac = c => c.p.sounds.map((s, i) => ({ s, i })).filter(x => x.i !== c.i && x.s[acc] !== a.ipa);
  const otherIpa = [...new Set(a.cach.map(c => c.s[other]))].filter(x => x !== a.ipa);
  app.innerHTML = `
  <nav class="crumbs"><a href="#/tra-am">Tra âm</a> › ${esc(g.ten)} › /${esc(a.ipa)}/</nav>
  <section class="ta-hero">
    <button class="ta-ipa big" data-act="am" title="Nghe âm /${esc(a.ipa)}/">/${esc(a.ipa)}/ <span class="ta-play">▶</span></button>
    <div>
      <div class="ta-stats"><b>${a.cach.length}</b> cách viết · <b>${ws.length}</b> từ trong bài học · ${esc(g.ten)}</div>
      <div class="muted">Ký hiệu Spalding: ${[...new Set(a.cach.map(c => '/' + c.s.sp + '/'))].map(esc).join(' ')}
        · Giọng ${other === 'uk' ? 'Anh–Anh' : 'Anh–Mỹ'}: ${(otherIpa.length ? otherIpa : [a.ipa]).map(x => `<a href="#/tra-am/${encodeURIComponent(x)}" data-other="1">/${esc(x)}/</a>`).join(' ')}</div>
      <div class="ta-bars">${a.cach.map(c => `
        <div class="ta-bar"><span class="ta-bar-l">${esc(c.p.pg)}</span><span class="ta-bar-t"><span style="width:${(c.words.length / maxW * 100).toFixed(0)}%"></span></span><span class="ta-bar-n">${c.words.length}</span></div>`).join('')}
      </div>
    </div>
  </section>

  <h2>${bi('Các cách viết', 'Spellings')}</h2>
  <table class="ta-tab ta-card-tab"><tbody>${a.cach.map((c, j) => `
    <tr>
      <th><a href="#/bai/P${c.p.n}" title="Bài phonogram «${esc(c.p.pg)}» — số ${c.p.n} theo Spalding">${esc(c.p.pg)}</a>
        <div class="muted small">âm ${c.i + 1} · P${c.p.n}</div></th>
      <td class="ta-kw"><button class="ic" data-act="pgam" data-j="${j}" title="Nghe âm ${c.i + 1} của «${esc(c.p.pg)}»">▶ Âm</button>
        <button class="ic" data-w="${esc(c.s.kw)}" title="Nghe từ khóa">▶ ${esc(c.s.kw)}</button>
        ${khac(c).length ? `<div class="small muted ta-khac">«${esc(c.p.pg)}» còn đọc: ${khac(c).map(x => `<a class="chip" href="${amHref(x.s[acc])}">/${esc(x.s[acc])}/</a>`).join('')}</div>` : ''}</td>
      <td class="ta-words">${c.words.length ? c.words.map(w => `<button class="ta-w" data-w="${esc(w.w)}" title="Nghe “${esc(w.w)}” · /${esc(w[acc])}/ · ${esc(w.vi || '')}">${renderMarking(w.m, { highlight: c.p.pg, hlSound: c.i + 1, accent: acc })}</button>`).join('')
        : '<span class="muted small">Chưa có từ nào trong bài học dùng cách viết này.</span>'}</td>
    </tr>`).join('')}
  </tbody></table>
  ${D.khiNao.pg && a.cach.some(c => D.khiNao.pg[c.p.pg]) ? `<p class="muted small">Muốn biết khi nào một phonogram đọc âm nào: <a href="#/khi-nao">Đọc âm nào? →</a></p>` : ''}
  <div class="gc-pn">
    ${prev ? `<a class="btn" href="${amHref(prev.ipa)}">‹ /${esc(prev.ipa)}/</a>` : '<span></span>'}
    <a class="btn" href="#/tra-am">Bảng tóm tắt</a>
    ${next ? `<a class="btn" href="${amHref(next.ipa)}">/${esc(next.ipa)}/ ›</a>` : '<span></span>'}
  </div>`;

  app.onclick = e => {
    const o = e.target.closest('[data-other]');
    if (o) { e.preventDefault(); settings.accent = other; save(); renderAccent(); location.hash = o.getAttribute('href'); route(); return; }
    const w = e.target.closest('[data-w]');
    if (w) { A.stopAll(); A.playWord(w.dataset.w); return; }
    const b = e.target.closest('button[data-act]'); if (!b) return;
    playAm(a.cach[b.dataset.act === 'pgam' ? +b.dataset.j : 0]);
  };
}

// ================= Đuôi -s/-es, -ed và nối âm =================
function docNoiLinks(pred) {
  const list = D.docNoi.phan.filter(pred);
  return list.length ? `<div class="related"><b>${bi('Cách đọc', 'Pronunciation')}:</b> ${list.map(s => `<a class="chip dn" href="#/doc-noi/${s.id}">${esc(s.tieuDe)} →</a>`).join('')}</div>` : '';
}

function viewDocNoi(id) {
  const P = D.docNoi.phan;
  const ex = v => `<button class="dn-ex" data-t="${esc(v.t)}" data-srcw="${esc(v.t)}" data-srca="${settings.accent}" title="Bấm để nghe">${esc(v.t)}${v.d ? `<span class="d">${esc(v.d)}</span>` : ''}</button>`;
  app.innerHTML = `
  <h1>${bi('Đuôi -s/-es, -ed và nối âm', 'Endings & linking')}</h1>
  <nav class="dn-toc">${P.map(s => `<a class="chip dn" href="#/doc-noi/${s.id}">${esc(s.tieuDe)}</a>`).join('')}</nav>
  ${P.map(s => `
  <section class="dn" id="${s.id}">
    <h2>${bi(esc(s.tieuDe), esc(s.en))}</h2>
    <div class="dn-intro">${mdInline(s.gioiThieu)}
      ${s.pg.map(g => { const p = D.pgMap.get(g); return p ? `<a class="chip" href="#/bai/P${p.n}">Phonogram «${esc(g)}»</a>` : ''; }).join('')}${qtLinks(s.qt)}</div>
    <div class="dn-groups">${s.nhom.map(g => `
      <div class="dn-g">
        <div class="dn-nhan">${esc(g.nhan)}${g.en ? `<span class="en">${esc(g.en)}</span>` : ''}</div>
        <p>${mdInline(g.khiNao)}</p>
        <div class="dn-exs">${g.viDu.map(ex).join('')}</div>
      </div>`).join('')}</div>
    ${s.luuY?.length ? `<ul class="dn-luuy">${s.luuY.map(t => `<li>${mdInline(t)}</li>`).join('')}</ul>` : ''}
  </section>`).join('')}
  <p class="note ghichu">Nội dung do Claude soạn theo kiến thức phát âm phổ biến — chờ giáo viên kiểm tra. Sửa trong <code>noidung/doc-noi.json</code>.</p>`;
  app.onclick = e => {
    const b = e.target.closest('.dn-ex');
    if (!b || !app.contains(b)) return;
    const t = b.dataset.t;
    app.querySelectorAll('.dn-ex.on').forEach(x => x.classList.remove('on'));
    b.classList.add('on');
    (/\s/.test(t) ? A.speak(t) : A.playWord(t)).finally?.(() => b.classList.remove('on'));
  };
  if (id) setTimeout(() => document.getElementById(id)?.scrollIntoView(), 0);
}

// ================= Ghi chú theo chủ điểm =================
// Nội dung: noidung/ghi-chu.json — mỗi chủ điểm có noiDung là mảng dòng (cú pháp ghi trong _ghiChu của file).
function noteInline(s) {
  return esc(s).replace(/\[\[([^\]|]+?)(?:\|([^\]]+?))?\]\]/g, (_, t, d) =>
    `<button class="dn-ex gc-ex" data-t="${t}" title="Bấm để nghe">${t}${d ? `<span class="d">${d}</span>` : ''}</button>`)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>');
}
function noteMd(lines) {
  let html = '', i = 0;
  // tách ô theo '|', bỏ qua '|' nằm trong [[từ|chú thích]]
  const cells = ln => ln.trim().replace(/^\||\|$/g, '').split(/\|(?![^[]*\]\])/).map(c => c.trim());
  while (i < lines.length) {
    const ln = lines[i];
    if (ln.startsWith('|')) {
      const rows = [];
      while (i < lines.length && lines[i].startsWith('|')) { if (!/^\|[\s:|-]+\|?$/.test(lines[i].trim())) rows.push(cells(lines[i])); i++; }
      const [head, ...body] = rows;
      html += `<div class="gc-tw"><table class="gc-t"><thead><tr>${head.map(c => `<th>${noteInline(c)}</th>`).join('')}</tr></thead>
        <tbody>${body.map(r => `<tr>${r.map(c => `<td>${noteInline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      continue;
    }
    const list = (re, tag) => {
      let out = `<${tag}>`;
      while (i < lines.length && re.test(lines[i])) { out += `<li>${noteInline(lines[i].replace(re, ''))}</li>`; i++; }
      return out + `</${tag}>`;
    };
    if (/^- /.test(ln)) { html += list(/^- /, 'ul'); continue; }
    if (/^\d+\. /.test(ln)) { html += list(/^\d+\. /, 'ol'); continue; }
    if (ln.startsWith('### ')) html += `<h4>${noteInline(ln.slice(4))}</h4>`;
    else if (ln.startsWith('## ')) html += `<h3>${noteInline(ln.slice(3))}</h3>`;
    else if (ln.startsWith('> ')) html += `<div class="gc-tip">${noteInline(ln.slice(2))}</div>`;
    else if (ln.trim()) html += `<p>${noteInline(ln)}</p>`;
    i++;
  }
  return html;
}

// Chủ điểm ghi chú hiện dưới mục "Ghi chú" ở thanh menu bên trái
function renderNavNotes() {
  const box = document.getElementById('navNotes');
  if (box) box.innerHTML = D.ghiChu.chuDe.map(c => `<a href="#/ghi-chu/${esc(c.id)}" title="${esc(c.tieuDe)}">${esc(c.tieuDe)}</a>`).join('');
}

// Mỗi chủ điểm một trang riêng: #/ghi-chu = danh sách; #/ghi-chu/<id> = một chủ điểm
const gcMeta = c => (c.the?.length || c.ngay) ? `<div class="gc-meta">${(c.the || []).map(t => `<span class="chip">${esc(t)}</span>`).join('')}${c.ngay ? `<span class="muted small">${esc(c.ngay.split('-').reverse().join('/'))}</span>` : ''}</div>` : '';
function viewGhiChu(id) {
  const C = D.ghiChu.chuDe, i = C.findIndex(c => c.id === id), c = C[i];
  if (!c) {
    app.innerHTML = `
    <h1>${bi('Ghi chú', 'Notes')}</h1>
    ${C.length ? `<div class="gc-list">${C.map((c, k) => `<a class="gc-card" href="#/ghi-chu/${esc(c.id)}">
      <span class="gc-no">${k + 1}</span>
      <span class="gc-t">${esc(c.tieuDe)}${c.en ? `<span class="en">${esc(c.en)}</span>` : ''}</span>
      ${gcMeta(c)}</a>`).join('')}</div>` : '<p class="muted">Chưa có chủ điểm nào.</p>'}`;
    return;
  }
  const prev = C[i - 1], next = C[i + 1];
  app.innerHTML = `
  <nav class="dn-toc"><a class="chip dn" href="#/ghi-chu">← Tất cả ghi chú</a>${C.map(x => `<a class="chip dn${x.id === c.id ? ' on' : ''}" href="#/ghi-chu/${esc(x.id)}">${esc(x.tieuDe)}</a>`).join('')}</nav>
  <section class="dn gc" id="${esc(c.id)}">
    <h1>${bi(esc(c.tieuDe), esc(c.en || ''))}</h1>
    ${gcMeta(c)}
    <div class="gc-body">${noteMd(c.noiDung || [])}</div>
  </section>
  <nav class="gc-pn">
    ${prev ? `<a class="btn" href="#/ghi-chu/${esc(prev.id)}">← ${esc(prev.tieuDe)}</a>` : '<span></span>'}
    ${next ? `<a class="btn" href="#/ghi-chu/${esc(next.id)}">${esc(next.tieuDe)} →</a>` : ''}
  </nav>`;
  labelSources(app);
  window.scrollTo(0, 0);
  app.onclick = e => {
    const b = e.target.closest('.gc-ex');
    if (!b || !app.contains(b)) return;
    const t = b.dataset.t;
    app.querySelectorAll('.gc-ex.on').forEach(x => x.classList.remove('on'));
    b.classList.add('on');
    (/\s/.test(t) ? A.speak(t) : A.playWord(t)).finally?.(() => b.classList.remove('on'));
  };
}

// ================= Tra từ điển =================
// Anh–Anh: Free Dictionary · Anh–Việt + cách dùng: vi.wiktionary · Câu ví dụ: Tatoeba. Cambridge chỉ mở bằng liên kết (chặn bot).
const POS_VI = { noun: 'danh từ', verb: 'động từ', adjective: 'tính từ', adverb: 'trạng từ', pronoun: 'đại từ', preposition: 'giới từ',
  conjunction: 'liên từ', interjection: 'thán từ', determiner: 'từ hạn định', article: 'mạo từ', numeral: 'số từ', exclamation: 'thán từ' };
const traCache = new Map();
const traGet = (kind, w) => {
  const k = kind + ':' + w;
  if (!traCache.has(k)) traCache.set(k, API.tra(kind, w)
    .catch(e => { traCache.delete(k); return { error: e.message }; }));
  return traCache.get(k);
};
const traRecent = () => { try { return JSON.parse(localStorage.getItem('spd.tratu') || '[]'); } catch { return []; } };
const traRemember = w => localStorage.setItem('spd.tratu', JSON.stringify([w, ...traRecent().filter(x => x !== w)].slice(0, 15)));

function viewTraTu(q) {
  const word = decodeURIComponent(q || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const recent = traRecent();
  app.innerHTML = `
  <h1>${bi('Tra từ điển', 'Dictionary')}</h1>
  <form class="tt-form" id="ttForm">
    <input id="ttQ" type="search" placeholder="Nhập từ tiếng Anh, ví dụ: take" value="${esc(word)}" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="40">
    <button class="btn primary" type="submit">Tra</button>
  </form>
  ${recent.length ? `<div class="tt-recent muted small">Đã tra: ${recent.map(w => `<a class="chip dn" href="#/tra-tu/${encodeURIComponent(w)}">${esc(w)}</a>`).join('')}</div>` : ''}
  <div id="ttOut"></div>`;
  const input = $('#ttQ');
  $('#ttForm').onsubmit = e => {
    e.preventDefault();
    const w = input.value.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!/^[a-z][a-z' -]{0,39}$/.test(w)) { alert('Chỉ nhập từ tiếng Anh (chữ cái, dấu cách, - và \').'); return; }
    location.hash = '#/tra-tu/' + encodeURIComponent(w);
  };
  if (!word) { input.focus(); return; }
  if (!/^[a-z][a-z' -]{0,39}$/.test(word)) { $('#ttOut').innerHTML = '<p class="err">Từ không hợp lệ.</p>'; return; }
  traRemember(word);
  renderTraTu(word);
}

// Âm tiết nhấn của từ trong bài: lấy theo IPA (âm tiết IPA cách nhau bằng dấu chấm), chỉ khi số âm tiết khớp phần đánh dấu
function stressOf(w) {
  const syl = (w[settings.accent] || w.uk || '').split('.');
  if (syl.length < 2 || syl.length !== w.m.split(' ').length) return -1;
  return syl.findIndex(x => x.includes('ˈ'));
}

// IPA của Free Dictionary (Wiktionary) ghi kiểu chặt: ɹ, ɚ, ɝ, dấu ":" … → đổi về cách ghi quen thuộc của Cambridge/Oxford
const ipaShow = s => String(s || '').replace(/ɹ/g, 'r').replace(/ɝː?/g, 'ɜːr').replace(/ɚ/g, 'ər').replace(/:/g, 'ː');

// Phân âm tự động (phan-am.js) cho từ chưa có trong bài, dùng IPA của từ điển: giọng đang chọn trước
function showAutoMark(word, phonetics, pos = []) {
  const box = $('#ttMark'); if (!box) return;
  const ipas = [...(phonetics || [])].sort((a, b) => (b.accent === settings.accent) - (a.accent === settings.accent)).map(p => p.text);
  const r = autoMark(word, ipas);
  if (!r) { box.innerHTML = ''; return null; }
  const note = !r.auto
    ? 'Từ điển không có IPA nên chỉ gạch phonogram, chưa đánh số âm.'
    : `Phân âm tự động theo IPA ${esc(ipaShow(r.ipa))} (Free Dictionary).`;
  box.innerHTML = `${renderMarking(r.m, { accent: settings.accent, stress: r.stress })}
    ${explainMark(r.m, { stress: r.stress, ipa: ipaShow(r.ipa), accent: settings.accent, pos,
      source: note + (r.unsure ? ' <span class="warn">⚠ Có chữ không đọc theo quy luật (từ bất quy tắc / chữ câm) — nên kiểm lại.</span>' : '') })}`;
  return r;
}

function renderTraTu(word) {
  const out = $('#ttOut');
  const cw = encodeURIComponent(word.replace(/ /g, '-'));
  const mine = D.wordMap.get(word);
  const wre = new RegExp(`\\b(${escRe(word)}\\w*)`, 'gi');
  const hl = s => esc(s).replace(wre, '<mark>$1</mark>');
  const sayBtn = (t, label = '▶') => `<button class="ic tt-say" data-say="${esc(t)}" title="Nghe">${label}</button>`;
  const loading = '<p class="muted">Đang tra…</p>';
  out.innerHTML = `
  <section class="tt-head">
    <div class="tt-word">${esc(word)}</div>
    <div class="tt-ipa" id="ttIpa"></div>
    <div class="tt-mark" id="ttMark">${mine
      ? `${renderMarking(mine.m, { accent: settings.accent, stress: stressOf(mine) })}${explainMark(mine.m, { stress: stressOf(mine), ipa: '/' + (mine[settings.accent] || mine.uk || '').replace(/\./g, '') + '/', accent: settings.accent,
          source: `Phân âm theo bài <a href="#/bai/${mine.lesson}">${esc(lessonLabel(lessonById(mine.lesson)))}</a> — ${esc(mine.vi)}` })}`
      : '<span class="muted small">Đang phân âm…</span>'}</div>
    <div class="tt-links">
      <button type="button" class="btn primary sm" id="ttPractice" title="Nghe mẫu rồi nói — app chấm phát âm">🎙 ${bi('Luyện đọc từ', 'Practise')}</button>
      <a class="btn sm" target="_blank" rel="noopener" href="https://dictionary.cambridge.org/dictionary/english/${cw}">Cambridge Anh–Anh ↗</a>
      <a class="btn sm" target="_blank" rel="noopener" href="https://dictionary.cambridge.org/dictionary/english-vietnamese/${cw}">Cambridge Anh–Việt ↗</a>
    </div>
    <nav class="tt-toc"><a class="chip dn" href="#ttEn">Anh–Anh</a><a class="chip dn" href="#ttVi">Anh–Việt</a><a class="chip dn" href="#ttEx">Câu ví dụ</a><a class="chip dn" href="#ttUse">Cách dùng</a></nav>
  </section>
  <section class="tt-sec" id="ttEn"><h2>${bi('Anh–Anh', 'English–English')}</h2><div class="tt-body">${loading}</div></section>
  <section class="tt-sec" id="ttVi"><h2>${bi('Anh–Việt', 'English–Vietnamese')}</h2><div class="tt-body">${loading}</div></section>
  <section class="tt-sec" id="ttEx"><h2>${bi('Câu ví dụ', 'Example sentences')}</h2><div class="tt-body">${loading}</div></section>
  <section class="tt-sec" id="ttUse"><h2>${bi('Cách dùng: cụm từ & thành ngữ', 'Usage: phrases & idioms')}</h2><div class="tt-body">${loading}</div></section>
  <p class="credit ghichu">Nguồn: Free Dictionary · Wiktionary · Tatoeba</p>`;

  // TOC cuộn trong trang (không đổi hash để khỏi chuyển trang)
  out.querySelector('.tt-toc').onclick = e => { const a = e.target.closest('a'); if (!a) return; e.preventDefault(); $(a.getAttribute('href')).scrollIntoView({ behavior: 'smooth' }); };
  const body = id => $(`#${id} .tt-body`);
  const fail = (id, msg) => { if (body(id)) body(id).innerHTML = `<p class="err">${esc(msg)}</p>`; };
  const token = playToken;
  const alive = () => token === playToken && document.body.contains(out);

  // Luyện đọc: đánh dấu + IPA lấy từ bài học nếu có, không thì từ phân âm tự động / từ điển (cập nhật khi tra xong)
  const pr = { mark: mine?.m, ipa: mine ? (mine[settings.accent] || mine.uk || '').replace(/\./g, '') : '' };
  $('#ttPractice').onclick = () => openPractice({ text: word, ipa: pr.ipa, mark: pr.mark, key: 'w:' + word, ref: () => A.playWord(word) });


  traGet('en', word).then(d => {
    if (!alive()) return;

    if (!mine) {
      const r = showAutoMark(word, d.error || d.notFound ? [] : d.phonetics, d.error || d.notFound ? [] : d.meanings.map(m => m.pos));
      if (r?.auto && !/\s/.test(word)) pr.mark = r.m;  // chỉ dùng khi đã đánh số âm; cụm nhiều từ thì hiện chữ thường
      if (r?.ipa) pr.ipa = ipaShow(r.ipa).replace(/^\/|\/$/g, '');
    }
    if (d.error) return fail('ttEn', 'Không tra được Free Dictionary: ' + d.error);
    if (d.notFound) { body('ttEn').innerHTML = `<p class="muted">Free Dictionary chưa có “${esc(word)}”. Xem Cambridge Anh–Anh ở nút phía trên.</p>`; return; }
    const ipaOfAcc = acc => (d.phonetics.find(p => p.accent === acc && p.text) || {}).text;
    const anyIpa = (d.phonetics.find(p => p.text) || {}).text || '';
    if (!pr.ipa) pr.ipa = ipaShow(ipaOfAcc(settings.accent) || anyIpa).replace(/^\/|\/$/g, '');
    $('#ttIpa').innerHTML = ['uk', 'us'].map(acc => `<button class="ipa-btn ${settings.accent === acc ? 'on' : ''}" data-acc="${acc}" data-srcw="${esc(word)}" data-srca="${acc}">${acc.toUpperCase()} ${esc(ipaShow(ipaOfAcc(acc) || anyIpa))} 🔊</button>`).join('');
    const chips = (list, cls) => list.length ? `<div class="tt-syn"><span class="muted small">${cls === 'syn' ? 'Đồng nghĩa' : 'Trái nghĩa'}:</span> ${list.slice(0, 12).map(s => `<a class="chip ${cls}" href="#/tra-tu/${encodeURIComponent(s.toLowerCase())}">${esc(s)}</a>`).join('')}</div>` : '';
    body('ttEn').innerHTML = d.meanings.map(m => {
      const syn = [...new Set([...m.syn, ...m.defs.flatMap(x => x.syn)])], ant = [...new Set([...m.ant, ...m.defs.flatMap(x => x.ant)])];
      return `<div class="tt-pos"><div class="tt-posname">${esc(m.pos)} <span class="muted">· ${esc(POS_VI[m.pos] || '')}</span></div>
        <ol>${m.defs.map(x => `<li>${esc(x.d)}${x.ex ? `<div class="tt-ex">${sayBtn(x.ex)} <span>${hl(x.ex)}</span></div>` : ''}</li>`).join('')}</ol>
        ${chips(syn, 'syn')}${chips(ant, 'ant')}</div>`;
    }).join('');
  });

  traGet('vi', word).then(d => {
    if (!alive()) return;
    if (d.error) { fail('ttVi', 'Không tra được Wiktionary: ' + d.error); fail('ttUse', 'Không tra được Wiktionary: ' + d.error); return; }
    const ex = list => list.length ? `<ul class="tt-exs">${list.map(e => `<li>${sayBtn(e.en)} <span>${hl(e.en)}</span>${e.vi ? ` <span class="tt-vi">— ${esc(e.vi)}</span>` : ''}</li>`).join('')}</ul>` : '';
    const src = d.url ? `<p class="muted small">Nguồn: <a target="_blank" rel="noopener" href="${esc(d.url)}">vi.wiktionary.org ↗</a></p>` : '';
    body('ttVi').innerHTML = d.pos?.length
      ? d.pos.map(p => `<div class="tt-pos"><div class="tt-posname">${esc(p.pos)}</div><ol>${p.senses.map(s => `<li>${esc(s.d)}${ex(s.ex)}</li>`).join('')}</ol></div>`).join('') + src
      : `<p class="muted">Wiktionary tiếng Việt chưa có nghĩa của “${esc(word)}”. Xem Cambridge Anh–Việt ở nút phía trên.</p>`;
    body('ttUse').innerHTML = d.expr?.length
      ? `<div class="tt-expr">${d.expr.map(x => `<div class="tt-x"><div class="tt-phrase">${sayBtn(x.phrase.replace(/^to /, ''))} <b>${esc(x.phrase)}</b></div>
          ${x.senses.length ? `<ol>${x.senses.map(s => `<li>${esc(s.d)}${ex(s.ex)}</li>`).join('')}</ol>` : ''}</div>`).join('')}</div>` + src
      : `<p class="muted">Chưa có cụm từ / thành ngữ cho “${esc(word)}” trong Wiktionary tiếng Việt. Các ví dụ dùng từ trong từng nghĩa ở phần Anh–Anh và Anh–Việt phía trên.</p>`;
  });

  traGet('vidu', word).then(d => {
    if (!alive()) return;
    if (d.error) return fail('ttEx', 'Không tra được Tatoeba: ' + d.error);
    body('ttEx').innerHTML = d.list?.length
      ? `<ul class="tt-exs big">${d.list.map(e => `<li>${sayBtn(e.en)} <span>${hl(e.en)}</span><div class="tt-vi">${esc(e.vi)}</div></li>`).join('')}</ul>
         <p class="muted small">${d.list.length}/${d.total} câu có bản dịch tiếng Việt · Nguồn: <a target="_blank" rel="noopener" href="https://tatoeba.org/vie/sentences/search?from=eng&to=vie&query=${encodeURIComponent(word)}">Tatoeba ↗</a></p>`
      : `<p class="muted">Tatoeba chưa có câu Anh–Việt chứa “${esc(word)}”.</p>`;
  });

  out.onclick = async e => {
    const s = e.target.closest('.tt-say');
    if (s) { A.speak(s.dataset.say); return; }
    const b = e.target.closest('[data-acc]');
    if (b) {
      A.playWord(word, b.dataset.acc);  // cùng nguồn với nhãn "người thật / giọng máy"
    }
  };
}

// ================= Danh sách quy tắc =================
function viewRules() {
  app.innerHTML = `
  <h1>${bi('29 quy tắc chính tả Spalding', "Spalding's 29 rules of spelling")}</h1>
  <ol class="rule-list">${D.rules.map(r => `
    <li class="${progress.done['R' + r.n] ? 'done' : ''}">
      <a href="#/bai/R${r.n}"><b>QT ${r.n}.</b> ${esc(r.title)} <span class="en">${esc(r.titleEn)}</span></a>
      <span class="muted small">bài ${D.lessonIdx.get('R' + r.n) + 1} · sau «${esc(D.ruleAfter.get(r.n).pg)}»</span>
    </li>`).join('')}</ol>`;
}

// ================= Ôn tập =================
function viewReview() {
  const learnedP = D.pg.filter(p => progress.done['P' + p.n]);
  const learnedW = D.lessons.filter(l => progress.done[l.id]).reduce((n, l) => n + wordsOf(l.id).length, 0);
  app.innerHTML = `
  <h1>${bi('Ôn tập', 'Review')}</h1>
  <div class="cards2">
    <div class="panel">
      <h2>${bi('Thẻ phonogram', 'Phonogram flashcards')}</h2>
      <p class="muted ghichu">Như ôn thẻ Spalding: nhìn phonogram, đọc to tất cả các âm theo đúng thứ tự, rồi lật thẻ để nghe và tự chấm.</p>
      <div class="opts"><label><input type="radio" name="fs" value="done" ${learnedP.length ? 'checked' : 'disabled'}> Phonogram đã học (${learnedP.length})</label>
        <label><input type="radio" name="fs" value="all" ${learnedP.length ? '' : 'checked'}> Cả ${D.pg.length} phonogram</label></div>
      <button class="btn primary" id="fcStart">Bắt đầu</button>
    </div>
    <div class="panel">
      <h2>${bi('Chính tả', 'Dictation')}</h2>
      <p class="muted ghichu">Nghe từ — câu ví dụ — từ một lần nữa, rồi gõ lại cách viết. Đây là hoạt động cốt lõi của phương pháp Spalding. Mỗi lượt tối đa 20 từ ngẫu nhiên.</p>
      <div class="opts"><label><input type="radio" name="ds" value="done" ${learnedW ? 'checked' : 'disabled'}> Từ của các bài đã hoàn thành (${learnedW})</label>
        <label><input type="radio" name="ds" value="all" ${learnedW ? '' : 'checked'}> Tất cả từ</label></div>
      <button class="btn primary" id="dcStart">Bắt đầu</button>
    </div>
  </div>
  <div id="reviewArea"></div>`;
  $('#fcStart').onclick = () => flashcards(app.querySelector('input[name=fs]:checked').value === 'all' ? D.pg : learnedP);
  $('#dcStart').onclick = () => { location.hash = '#/chinh-ta/' + app.querySelector('input[name=ds]:checked').value; };
}

function flashcards(list) {
  const deck = shuffle([...list]); let i = 0, ok = 0;
  const area = $('#reviewArea');
  function show() {
    playToken++; A.stopAll();
    if (i >= deck.length) { area.innerHTML = `<div class="panel center"><h2>Xong!</h2><p>Đọc đúng ${ok}/${deck.length} thẻ.</p></div>`; return; }
    const p = deck[i];
    area.innerHTML = `
    <div class="flash panel">
      <div class="count">${i + 1}/${deck.length}</div>
      <div class="fc-letters">${esc(p.pg)}</div>
      <div class="fc-ans" hidden>${p.sounds.map((s, k) => `<div>${k + 1}. <b>/${esc(s.sp)}/</b>${s.nt ? ` (${esc(s.nt)})` : ''} · IPA /${esc(s[settings.accent])}/ — ${esc(s.kw)}</div>`).join('')}</div>
      <div class="row center"><button class="btn primary" id="flip">${bi('Lật thẻ', 'Reveal')}</button></div>
      <div class="row center" id="judge" hidden>
        <button class="btn bad" id="no">✗ ${bi('Chưa đúng', 'Missed')}</button>
        <button class="btn ok" id="yes">✓ ${bi('Đúng', 'Got it')}</button>
        <button class="btn" id="again">▶ ${bi('Nghe lại', 'Replay')}</button>
      </div>
    </div>`;
    $('#flip').onclick = () => { $('.fc-ans', area).hidden = false; $('#judge').hidden = false; $('#flip').hidden = true; sayAll(p); };
    $('#again').onclick = () => sayAll(p);
    const judge = good => {
      const r = progress.review[p.pg] || { ok: 0, bad: 0 };
      good ? r.ok++ : r.bad++; progress.review[p.pg] = r; save();
      if (good) ok++; i++; show();
    };
    $('#yes').onclick = () => judge(true);
    $('#no').onclick = () => judge(false);
  }
  show();
  area.scrollIntoView({ behavior: 'smooth' });
}

// ================= Chính tả =================
function viewDictation(scope) {
  let list, title, back = '#/on-tap';
  if (scope === 'all') { list = D.lessons.flatMap(l => wordsOf(l.id)); title = 'Tất cả từ'; }
  else if (scope === 'done') { list = D.lessons.filter(l => progress.done[l.id]).flatMap(l => wordsOf(l.id)); title = 'Các bài đã hoàn thành'; }
  else {
    const l = lessonById(scope);
    if (!l) { app.innerHTML = '<div class="panel">Không có bài này.</div>'; return; }
    list = wordsOf(scope); title = `Bài ${l.idx + 1} · ${lessonLabel(l)}`; back = '#/bai/' + scope;
  }
  if (!list.length) { app.innerHTML = `<div class="panel">Chưa có từ để luyện. Hãy hoàn thành ít nhất một bài. <a href="#/">Về lộ trình</a></div>`; return; }
  const deck = /^[PR]\d/.test(scope) ? shuffle([...list]) : shuffle([...list]).slice(0, 20);
  let i = 0, right = 0; const wrong = [];
  const head = `<nav class="crumbs"><a href="${back}">← Quay lại</a> · ${bi('Chính tả', 'Dictation')} · ${title}</nav>`;

  function show() {
    playToken++; A.stopAll();
    if (i >= deck.length) {
      app.innerHTML = `${head}<div class="panel center"><h2>Kết quả: ${right}/${deck.length}</h2>
        ${wrong.length ? `<p>Các từ cần ôn lại:</p></div><div class="words">${wrong.map(w => wordCard(w)).join('')}</div><div class="row center">` : '<p>Đúng hết! 🎉</p>'}
        <button class="btn primary" id="again">Làm lại</button> <a class="btn" href="${back}">Quay lại</a></div>`;
      $('#again').onclick = () => viewDictation(scope);
      return;
    }
    const w = deck[i];
    app.innerHTML = `${head}
    <div class="dict panel">
      <div class="count">${i + 1}/${deck.length} · đúng ${right}</div>
      <div class="row center">
        <button class="btn primary big" id="dPlay">▶ ${bi('Nghe từ + câu', 'Word + sentence')}</button>
        <button class="btn" id="dWord">▶ ${bi('Chỉ từ', 'Word only')}</button>
        <button class="btn" id="dSlow">🐢 ${bi('Đọc chậm', 'Slow')}</button>
      </div>
      <p class="muted center">Gợi ý nghĩa: ${esc(w.vi)}</p>
      <form id="dForm" class="row center">
        <input id="dIn" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Gõ từ bạn nghe được…">
        <button class="btn primary">${bi('Kiểm tra', 'Check')}</button>
      </form>
      <div id="dRes"></div>
    </div>`;
    const token = playToken;
    const playFull = async () => { await A.playWord(w.w); await sleep(400); if (token !== playToken) return; await A.speak(w.ex); await sleep(400); if (token !== playToken) return; await A.playWord(w.w); };
    $('#dPlay').onclick = playFull;
    $('#dWord').onclick = () => A.playWord(w.w);
    $('#dSlow').onclick = () => A.speak(w.w, settings.accent, 0.55);
    $('#dIn').focus();
    playFull();
    $('#dForm').onsubmit = e => {
      e.preventDefault();
      const ans = $('#dIn').value.trim();
      if (!ans || $('#dIn').disabled) return;
      const ok = ans.toLowerCase() === w.w.toLowerCase() && (!/^[A-Z]/.test(w.w) || ans[0] === w.w[0]);
      if (ok) right++; else wrong.push(w);
      $('#dIn').disabled = true;
      $('#dRes').innerHTML = `
        <div class="d-res ${ok ? 'good' : 'bad'}">${ok ? '✓ Đúng' : `✗ Chưa đúng — bạn viết: <s>${esc(ans)}</s>${/^[A-Z]/.test(w.w) && ans.toLowerCase() === w.w.toLowerCase() ? ' (danh từ riêng phải viết hoa — quy tắc 26)' : ''}`}</div>
        <div class="target">${renderMarking(w.m, { accent: settings.accent })}</div>
        <div class="center muted">/${esc(w[settings.accent])}/ · ${esc(w.vi)}</div>
        <div class="row center"><button class="btn primary" id="dNext">${bi('Từ tiếp theo', 'Next')} →</button></div>`;
      $('#dNext').focus();
      $('#dNext').onclick = () => { i++; show(); };
    };
  }
  show();
}

// ================= Cài đặt =================
function applyFont() { document.documentElement.style.fontSize = (settings.fontScale || 112.5) + '%'; }

function viewSettings() {
  const totalSounds = D.pg.reduce((n, p) => n + p.sounds.length, 0);
  const recorded = D.pg.reduce((n, p) => n + p.sounds.filter((_, i) => A.hasSample(`P${p.n}-${i + 1}`)).length, 0);
  const vopts = acc => A.voicesFor(acc).map(v => `<option value="${esc(v.voiceURI)}" ${(acc === 'uk' ? settings.voiceUK : settings.voiceUS) === v.voiceURI ? 'selected' : ''}>${esc(v.name)}</option>`).join('');
  app.innerHTML = `
  <h1>${bi('Cài đặt', 'Settings')}</h1>
  <div class="panel form">
    <h2>${bi('Cỡ chữ', 'Text size')}</h2>
    <div class="row seg" id="sFont">${[[100, 'Nhỏ'], [112.5, 'Vừa'], [125, 'Lớn'], [137.5, 'Rất lớn']].map(([v, t]) =>
      `<button class="btn ${settings.fontScale === v ? 'primary' : ''}" data-f="${v}" style="font-size:${v / 112.5}rem">${t}</button>`).join('')}</div>
  </div>
  <div class="panel form">
    <h2>${bi('Giọng đọc', 'Accent & voices')}</h2>
    <label>Giọng mặc định <select id="sAcc"><option value="us">Anh–Mỹ (US)</option><option value="uk">Anh–Anh (UK)</option></select></label>
    <label>Giọng máy US <select id="sVUS"><option value="">Tự chọn</option>${vopts('us')}</select> <button class="btn sm" data-test="us">▶ Thử</button></label>
    <label>Giọng máy UK <select id="sVUK"><option value="">Tự chọn</option>${vopts('uk')}</select> <button class="btn sm" data-test="uk">▶ Thử</button></label>
    <label>Tốc độ đọc <input type="range" id="sRate" min="0.5" max="1.2" step="0.05" value="${settings.rate}"> <span id="sRateV">${settings.rate}</span></label>
  </div>
  <div class="panel form">
    <h2>${bi('Chấm phát âm', 'Pronunciation scoring')}</h2>
    <div class="row"><button class="btn" id="sTest">🎙 Thử chấm câu "Hello world"</button><span id="sTestR" class="muted"></span></div>
  </div>
  <div class="panel form">
    <h2>${bi('Chế độ giáo viên', 'Teacher mode')}</h2>
    <label class="toggle"><input type="checkbox" id="sTeach" ${settings.teacher ? 'checked' : ''}> Hiện nút thu âm mẫu cho từng âm của phonogram</label>
    <p class="muted small">Âm mẫu lưu trong thư mục <code>data/samples/</code> của ứng dụng. Đã thu ${recorded}/${totalSounds} âm. Khi có âm mẫu, nút ▶ phát âm mẫu thay vì từ khóa.</p>
  </div>
  <div class="panel form">
    <h2>${bi('Tiến độ', 'Progress')}</h2>
    <p class="muted small">Đã hoàn thành ${Object.keys(progress.done).length}/${D.lessons.length} bài. Tiến độ lưu trong trình duyệt này.</p>
    <div class="row"><button class="btn" id="sExport">⬇ Xuất tiến độ</button>
      <label class="btn">⬆ Nhập tiến độ<input type="file" id="sImport" accept=".json" hidden></label>
      <button class="btn bad" id="sReset">Xoá tiến độ</button></div>
  </div>`;
  $('#sAcc').value = settings.accent;
  $('#sAcc').onchange = e => { settings.accent = e.target.value; save(); renderAccent(); };
  $('#sVUS').onchange = e => { settings.voiceUS = e.target.value; save(); };
  $('#sVUK').onchange = e => { settings.voiceUK = e.target.value; save(); };
  app.querySelectorAll('[data-test]').forEach(b => b.onclick = () => A.speak('The quick brown fox jumps over the lazy dog.', b.dataset.test));
  $('#sFont').onclick = e => { const b = e.target.closest('[data-f]'); if (!b) return; settings.fontScale = +b.dataset.f; save(); applyFont(); viewSettings(); };
  $('#sRate').oninput = e => { settings.rate = +e.target.value; $('#sRateV').textContent = settings.rate; save(); };
  $('#sTeach').onchange = e => { settings.teacher = e.target.checked; save(); };
  $('#sTest').onclick = async () => {
    $('#sTestR').textContent = 'Hãy nói "Hello world"…';
    try { const r = await A.practice('Hello world'); $('#sTestR').textContent = `${r.score} điểm — nghe được “${r.heard}”`; }
    catch (e) { $('#sTestR').innerHTML = `<span class="err">${esc(e.message)}</span>`; }
  };
  $('#sExport').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(progress, null, 1)], { type: 'application/json' }));
    a.download = `tien-do-spalding-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  };
  $('#sImport').onchange = async e => {
    try { const j = JSON.parse(await e.target.files[0].text()); Object.assign(progress, j); save(); alert('Đã nhập tiến độ.'); viewSettings(); }
    catch { alert('File không hợp lệ.'); }
  };
  $('#sReset').onclick = () => { if (confirm('Xoá toàn bộ tiến độ và điểm số?')) { resetProgress(); viewSettings(); } };
}

// ================= Khởi động =================
$('#acc').onclick = e => {
  const b = e.target.closest('button[data-a]'); if (!b) return;
  settings.accent = b.dataset.a; save(); renderAccent(); route();
};

(async () => {
  try { await Promise.all([loadData(), A.loadSamples()]); }
  catch (e) {
    app.innerHTML = `<div class="panel err">${esc(e.message)}<br>Trên máy tính: chạy <b>start.bat</b> rồi mở http://localhost:3070. Không mở trực tiếp file index.html — cần mở qua server hoặc qua trang web của app.</div>`;
    return;
  }
  if (!(window.SpeechRecognition || window.webkitSpeechRecognition))
    $('#envWarn').innerHTML = 'Trình duyệt này không có nhận dạng giọng nói — hãy dùng <b>Chrome</b> hoặc <b>Edge</b> để chấm phát âm.';
  initBaiTap({ app, $, bi, shuffle, playSound, sayAll, stop: () => { playToken++; A.stopAll(); } });
  renderNavNotes();
  renderAccent();
  window.addEventListener('hashchange', route);
  let lblTimer;
  new MutationObserver(() => { clearTimeout(lblTimer); lblTimer = setTimeout(() => labelSources(app), 50); }).observe(app, { childList: true, subtree: true });
  // Danh sách giọng máy nạp chậm: dựng lại trang Cài đặt khi có
  window.addEventListener('voices-ready', () => { if (location.hash === '#/cai-dat') viewSettings(); });
  route();
})();
