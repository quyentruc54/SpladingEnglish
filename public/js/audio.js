// Âm thanh: giọng máy đọc, âm từ điển, âm mẫu giáo viên, thu âm và chấm điểm
import { settings } from './store.js';
import * as API from './api.js';

const LANG = { us: 'en-US', uk: 'en-GB' };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- Giọng máy đọc (Text-to-Speech của trình duyệt) ----------
let voices = [];
function refreshVoices() { voices = speechSynthesis.getVoices(); window.dispatchEvent(new Event('voices-ready')); }
if ('speechSynthesis' in window) { refreshVoices(); speechSynthesis.onvoiceschanged = refreshVoices; }

export function voicesFor(accent) {
  const lang = LANG[accent].toLowerCase();
  return voices.filter(v => v.lang.toLowerCase().replace('_', '-') === lang);
}

function pickVoice(accent) {
  const chosen = accent === 'uk' ? settings.voiceUK : settings.voiceUS;
  const list = voicesFor(accent);
  return list.find(v => v.voiceURI === chosen)
    || list.find(v => /natural|online/i.test(v.name))
    || list.find(v => /google/i.test(v.name))
    || list[0] || null;
}

export function speak(text, accent = settings.accent, rate = settings.rate) {
  return new Promise(resolve => {
    if (!('speechSynthesis' in window)) return resolve();
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = LANG[accent]; u.rate = rate;
    const v = pickVoice(accent); if (v) u.voice = v;
    u.onend = u.onerror = () => resolve();
    speechSynthesis.speak(u);
  });
}

// ---------- Phát một URL âm thanh ----------
let current = null;
export function stopAll() {
  if (current) { current.pause(); current = null; }
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}
export function playUrl(url) {
  return new Promise((resolve, reject) => {
    stopAll();
    const a = new Audio(url); current = a;
    a.onended = () => resolve();
    a.onerror = () => reject(new Error('Không phát được âm thanh'));
    a.play().catch(reject);
  });
}

// ---------- Từ điển (qua server cục bộ, hoặc gọi thẳng khi chạy dạng trang tĩnh — xem api.js) ----------
const dictCache = new Map();
export async function dict(word) {
  const k = word.toLowerCase();
  if (!dictCache.has(k)) dictCache.set(k, API.dict(k));
  return dictCache.get(k);
}

// Phát âm một từ: ưu tiên file âm thanh từ điển đúng giọng, nếu không có thì dùng giọng máy
export async function playWord(word, accent = settings.accent) {
  const d = await dict(word);
  const ph = (d.phonetics || []).find(p => p.audio && p.accent === accent);
  if (ph) {
    try { await playUrl(ph.audio); return 'dict'; } catch { /* rơi xuống TTS */ }
  }
  await speak(word, accent);
  return 'tts';
}
export async function hasDictAudio(word, accent) {
  const d = await dict(word);
  return (d.phonetics || []).some(p => p.audio && p.accent === accent);
}

// ---------- Âm mẫu giáo viên (server: thư mục data/samples; trang tĩnh: IndexedDB của trình duyệt) ----------
let samples = new Set();
export async function loadSamples() {
  try { samples = new Set(await API.listSamples()); } catch { samples = new Set(); }
}
export const hasSample = id => samples.has(id);
export const sampleUrl = id => API.sampleUrl(id);
export async function saveSample(id, blob) {
  await API.saveSample(id, blob);
  samples.add(id);
}
export async function deleteSample(id) {
  await API.deleteSample(id);
  samples.delete(id);
}

// ---------- Thu âm ----------
function pickMime() {
  for (const t of ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']) {
    if (window.MediaRecorder && MediaRecorder.isTypeSupported(t)) return t;
  }
  return '';
}

export async function startRecording() {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Trình duyệt không cho phép dùng micro.');
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const mime = pickMime();
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  const chunks = [];
  rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  const done = new Promise(res => { rec.onstop = () => { stream.getTracks().forEach(t => t.stop()); res(new Blob(chunks, { type: rec.mimeType || 'audio/webm' })); }; });
  rec.start();
  return { stop: () => { if (rec.state !== 'inactive') rec.stop(); return done; } };
}

// ---------- Chấm điểm ----------
const norm = s => s.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z' ]+/g, ' ').replace(/\s+/g, ' ').trim();

function lev(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

// Ghép từ mục tiêu với từ nghe được (LCS) để biết từ nào đúng
function alignWords(target, heard) {
  const n = target.length, m = heard.length;
  const dp = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    dp[i][j] = target[i] === heard[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const ok = Array(n).fill(false);
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (target[i] === heard[j]) { ok[i] = true; i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++;
  }
  return ok;
}

export function scoreWeb(target, alts) {
  const tw = norm(target).split(' ').filter(Boolean);
  if (!alts.length) return { engine: 'web', score: 0, heard: '', alts: [], words: tw.map(w => ({ w, ok: false })), note: 'Không nghe thấy giọng nói.' };
  let best = null;
  alts.forEach((a, idx) => {
    const aw = norm(a.t).split(' ').filter(Boolean);
    const ok = alignWords(tw, aw);
    const ratio = ok.filter(Boolean).length / tw.length;
    const sim = 1 - lev(norm(target), norm(a.t)) / Math.max(norm(target).length, norm(a.t).length, 1);
    const val = ratio * 2 + sim - idx * 0.05;
    if (!best || val > best.val) best = { val, idx, ratio, sim, ok, a };
  });
  const conf = best.a.c > 0 ? best.a.c : 0.75;
  const rank = best.idx === 0 ? 1 : 0.85;
  let score;
  if (best.ratio === 1) score = 100 * rank * (0.7 + 0.3 * conf);
  else if (tw.length === 1) score = 55 * best.sim * rank;
  else score = 100 * best.ratio * rank * (0.7 + 0.3 * conf);
  return {
    engine: 'web', score: Math.round(score), heard: best.a.t, alts: alts.map(a => a.t),
    words: tw.map((w, i) => ({ w, ok: best.ok[i] })),
  };
}

const SR_ERR = {
  'not-allowed': 'Chưa cho phép dùng micro. Bấm biểu tượng ổ khóa trên thanh địa chỉ để cho phép.',
  'network': 'Nhận dạng giọng nói cần kết nối Internet.',
  'audio-capture': 'Không tìm thấy micro.',
  'language-not-supported': 'Trình duyệt không hỗ trợ ngôn ngữ này.',
};

export function recognize(target, accent) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return Promise.reject(new Error('Trình duyệt này không có nhận dạng giọng nói. Hãy dùng Chrome hoặc Edge.'));
  return new Promise((resolve, reject) => {
    const r = new SR();
    r.lang = LANG[accent]; r.maxAlternatives = 5; r.interimResults = false; r.continuous = false;
    let alts = null, failed = false;
    r.onresult = e => { alts = Array.from(e.results[0]).map(a => ({ t: a.transcript, c: a.confidence })); };
    r.onerror = e => {
      if (e.error === 'no-speech' || e.error === 'aborted') { alts = alts || []; return; }
      failed = true; reject(new Error(SR_ERR[e.error] || 'Lỗi nhận dạng: ' + e.error));
    };
    r.onend = () => { if (!failed) resolve(scoreWeb(target, alts || [])); };
    r.start();
    setTimeout(() => { try { r.stop(); } catch { } }, Math.min(15000, 4000 + target.length * 120));
  });
}

// Thu âm + chấm điểm cùng lúc; trả về kết quả kèm bản ghi để nghe lại
export async function practice(target, accent = settings.accent) {
  const recording = await startRecording();
  let result;
  try {
    result = await recognize(target, accent);
  } catch (e) {
    await recording.stop();
    throw e;
  }
  await sleep(150);
  const blob = await recording.stop();
  result.audioUrl = URL.createObjectURL(blob);
  return result;
}
