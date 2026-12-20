// Cài đặt và tiến độ — lưu trong trình duyệt (localStorage)
function load(key, def) {
  try { return { ...def, ...JSON.parse(localStorage.getItem(key) || '{}') }; }
  catch { return { ...def }; }
}

export const settings = load('spd.settings', {
  accent: 'us',          // 'us' | 'uk'
  rate: 0.9,             // tốc độ giọng máy đọc
  voiceUS: '', voiceUK: '',
  teacher: false,        // chế độ giáo viên: thu âm mẫu phonogram
  fontScale: 112.5,      // cỡ chữ gốc (%): 100 nhỏ · 112.5 vừa · 125 lớn · 137.5 rất lớn
});

export const progress = load('spd.progress', {
  done: {},     // { P1: '2026-12-10', R4: ... }
  best: {},     // { 'w:apple': 86, 's:apple': 72 }
  review: {},   // { a: { ok: 3, bad: 1 } } — ôn thẻ phonogram
  last: null,   // id bài gần nhất
  bt: { pg: {}, best: {} },  // bài tập phonogram: { pg: { a: { ok, bad, box } }, best: { 'ghep-am': 23 } }
});

export function save() {
  localStorage.setItem('spd.settings', JSON.stringify(settings));
  localStorage.setItem('spd.progress', JSON.stringify(progress));
}

export function setBest(key, score) {
  if (!(progress.best[key] >= score)) { progress.best[key] = score; save(); }
}

export function resetProgress() {
  progress.done = {}; progress.best = {}; progress.review = {}; progress.bt = { pg: {}, best: {} }; progress.last = null; save();
}

// Đã bỏ Azure (2026-12-11): xoá khóa cũ nếu còn lưu trong trình duyệt
if ('azureKey' in settings || 'azureRegion' in settings) { delete settings.azureKey; delete settings.azureRegion; save(); }
