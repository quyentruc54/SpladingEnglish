// Tải bản ghi âm IPA (giọng người, Wikimedia Commons) về public/ipa/ — chạy một lần.
// Chạy: node tools/tai-am-ipa.js
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, '..', 'public', 'ipa');
fs.mkdirSync(OUT, { recursive: true });

// Nguyên âm đơn: bản ghi đọc riêng âm đó.
const VOWELS = {
  'æ': 'Near-open_front_unrounded_vowel', 'ɑː': 'Open_back_unrounded_vowel', 'ɒ': 'Open_back_rounded_vowel',
  'ʌ': 'Open-mid_back_unrounded_vowel', 'ɔː': 'Open-mid_back_rounded_vowel', 'ɪ': 'Near-close_near-front_unrounded_vowel',
  'iː': 'Close_front_unrounded_vowel', 'uː': 'Close_back_rounded_vowel', 'ʊ': 'Near-close_near-back_rounded_vowel',
  'e': 'Open-mid_front_unrounded_vowel', 'ɜː': 'Open-mid_central_unrounded_vowel', 'ə': 'Mid-central_vowel',
};
// Phụ âm: Commons không có bản ghi phụ âm đứng riêng — phần lớn đọc kẹp giữa nguyên âm a (dạng "sa… asa").
// 2026-12-15: người dùng muốn bỏ "kèm a" → phần phụ âm được cắt riêng ra public/ipa/rieng/ (tools/cat-phu-am.py).
// App phát file trong rieng/ nếu có; 'goc' = bản ghi gốc. 'mau' = cách đọc ghi trên trang file gốc (chỉ để tham khảo).
const CONSONANTS = {
  p: ['Voiceless_bilabial_plosive'], b: ['Voiced_bilabial_plosive'], m: ['Bilabial_nasal'],
  w: ['Voiced_labio-velar_approximant'], f: ['Voiceless_labiodental_fricative'], v: ['Voiced_labiodental_fricative'],
  'θ': ['Voiceless_dental_fricative', 'θa · aθa'], 'ð': ['Voiced_dental_fricative', 'ða · aða'],
  t: ['Voiceless_alveolar_plosive'], d: ['Voiced_alveolar_plosive'], n: ['Alveolar_nasal', 'na · ana'],
  l: ['Alveolar_lateral_approximant'], r: ['Alveolar_approximant', 'ɹa · aɹa'],
  s: ['Voiceless_alveolar_sibilant', 'sa · asa'], z: ['Voiced_alveolar_sibilant', 'aza'],
  'ʃ': ['Voiceless_palato-alveolar_sibilant', 'ʃa · aʃa'], 'ʒ': ['Voiced_palato-alveolar_sibilant', 'ʒa · aʒa'],
  'tʃ': ['Voiceless_palato-alveolar_affricate', 'tʃaː · aˈtʃaː'], 'dʒ': ['Voiced_palato-alveolar_affricate'],
  k: ['Voiceless_velar_plosive'], 'ɡ': ['Voiced_velar_plosive'], 'ŋ': ['Velar_nasal'],
  h: ['Voiceless_glottal_fricative'], j: ['Palatal_approximant'],
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function download(name) {
  const file = path.join(OUT, name + '.ogg');
  if (fs.existsSync(file) && fs.readFileSync(file).subarray(0, 4).toString() === 'OggS') return 'có sẵn';
  for (let attempt = 1; attempt <= 6; attempt++) {
    const r = await fetch(`https://commons.wikimedia.org/wiki/Special:FilePath/${name}.ogg`, { headers: { 'User-Agent': 'SpaldingPhonicsLocal/1.0 (personal study app)' } });
    const buf = Buffer.from(await r.arrayBuffer());
    if (r.ok && buf.subarray(0, 4).toString() === 'OggS') { fs.writeFileSync(file, buf); await sleep(4000); return 'tải ' + buf.length + 'B'; }
    // 429 = tải quá nhanh: chờ theo Retry-After của Wikimedia (mặc định 30 giây × lần thử)
    const wait = r.status === 429 ? (+r.headers.get('retry-after') || 30 * attempt) * 1000 : 5000 * attempt;
    console.log(`  thử lại ${name} (HTTP ${r.status}) sau ${Math.round(wait / 1000)} giây`); await sleep(wait);
  }
  throw new Error('Không tải được ' + name);
}

(async () => {
  const meta = {};
  for (const [ipa, name] of Object.entries(VOWELS)) { console.log(ipa, await download(name)); meta[ipa] = name + '.ogg'; }
  for (const [ipa, [name, mau]] of Object.entries(CONSONANTS)) {
    console.log(ipa, await download(name));
    meta[ipa] = fs.existsSync(path.join(OUT, 'rieng', name + '.ogg'))
      ? { file: 'rieng/' + name + '.ogg', goc: name + '.ogg' }
      : { file: name + '.ogg', kem: true, ...(mau ? { mau } : {}) };  // chưa cắt: phát nguyên bản ghi
  }
  fs.writeFileSync(path.join(OUT, 'files.json'), JSON.stringify(meta, null, 1));
  console.log(`Xong: ${Object.keys(VOWELS).length} nguyên âm, ${Object.keys(CONSONANTS).length} phụ âm. Nguồn: Wikimedia Commons — xem public/ipa/NGUON.md`);
})();
