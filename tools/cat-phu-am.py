# Tách riêng phần PHỤ ÂM khỏi bản ghi Wikimedia dạng "Ca · aCa" (bỏ nguyên âm a đi kèm).
# Chạy: python tools/cat-phu-am.py   (cần ffmpeg có libvorbis, numpy, scipy)
# Vào: public/ipa/<file>.ogg (theo files.json) → Ra: public/ipa/rieng/<file>.ogg
# Cách cắt (2026-12-15):
#  - Tìm các đoạn nguyên âm a bằng năng lượng dải 500–1500 Hz.
#  - Âm kéo dài được (m n ŋ l w j f v θ ð s z ʃ ʒ h): lấy đoạn GIỮA hai chữ a cuối ("aCa"), chừa 25 ms đầu / 20 ms cuối.
#  - Âm bật p t k: tiếng nổ + hơi bật ~50 ms. b d ɡ: tiếng nổ + ~18 ms đầu hữu thanh. tʃ dʒ: từ lúc nổ tới khi vào nguyên âm.
#  - r: lấy đầu tiếng thứ nhất "ɹa" (0,29–0,46 s), vì "aɹa" dính liền.
#  - Fade vào 12 ms, fade ra 20–30 ms; chuẩn hoá ~ -20 dBFS RMS; thêm 80 ms lặng hai đầu.
import os, sys, json, subprocess, tempfile, numpy as np, scipy.io.wavfile as wf, scipy.signal as ss
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'ipa')
OUT = os.path.join(ROOT, 'rieng'); os.makedirs(OUT, exist_ok=True)
STOP = {'p', 'b', 't', 'd', 'k', 'ɡ', 'tʃ', 'dʒ'}; VL = {'p', 't', 'k'}; VD = {'b', 'd', 'ɡ'}
HOP = 0.005

def read(f):
    tmp = os.path.join(tempfile.gettempdir(), 'cat-phu-am.wav')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', f, '-ac', '1', tmp], check=True)
    sr, x = wf.read(tmp); return sr, x.astype(np.float64) / 32768

def env(x, sr, lo, hi):
    b, a = ss.butter(4, [lo / (sr / 2), hi / (sr / 2)], 'band'); y = ss.filtfilt(b, a, x)
    n, w = int(HOP * sr), int(0.02 * sr)
    e = np.array([np.sqrt(np.mean(y[i:i + w] ** 2) + 1e-12) for i in range(0, len(y) - w, n)])
    return 20 * np.log10(e / e.max())

def runs(mask, minlen):
    r, i = [], 0
    while i < len(mask):
        if mask[i]:
            j = i
            while j < len(mask) and mask[j]: j += 1
            if j - i >= minlen: r.append((i, j))
            i = j
        else: i += 1
    return r

def window(k, x, sr):
    ev, ea = env(x, sr, 500, 1500), env(x, sr, 100, 8000)
    V = runs(ev > -14, 8); start = runs(ea > -40, 4)[0][0]
    if k == 'r': return 0.29, 0.46
    b = V[-1][0]
    if k in STOP:
        a = b
        while a > 0 and ea[a - 1] > -38: a -= 1
        a, b = a * HOP, b * HOP
        if k in VL: return a - 0.005, a + 0.05
        if k in VD: return a - 0.005, b + 0.018
        return a, b + 0.02
    a = V[-2][1] if len(V) >= 2 else start
    return a * HOP + 0.025, b * HOP - 0.02

meta = json.load(open(os.path.join(ROOT, 'files.json'), encoding='utf8'))
for k, v in meta.items():
    if not isinstance(v, dict) or 'ghep' in v: continue  # mục ghép do tools/ghep-am.py tạo
    goc = v.get('goc') or v['file']
    sr, x = read(os.path.join(ROOT, goc))
    a, b = window(k, x, sr); a = max(0, a)
    y = x[int(a * sr):int(b * sr)].copy()
    fi, fo = int(0.012 * sr), int((0.03 if k in VL | VD else 0.02) * sr)
    y[:fi] *= np.linspace(0, 1, fi); y[-fo:] *= np.linspace(1, 0, fo) ** 2
    y *= min(10 ** (-20 / 20) / np.sqrt(np.mean(y ** 2)), 0.95 / abs(y).max())
    pad = np.zeros(int(0.08 * sr)); y = np.concatenate([pad, y, pad])
    tmp = os.path.join(tempfile.gettempdir(), 'cat-phu-am-out.wav'); wf.write(tmp, sr, (y * 32767).astype(np.int16))
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', tmp, '-c:a', 'libvorbis', '-q:a', '6', os.path.join(OUT, goc)], check=True)
    meta[k] = {'file': 'rieng/' + goc, 'goc': goc}
    sys.stdout.buffer.write(f'{k}: {a:.3f}–{b:.3f} s\n'.encode('utf8'))
json.dump(meta, open(os.path.join(ROOT, 'files.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
