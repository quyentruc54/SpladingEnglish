# Ghép CỤM ÂM không có bản ghi riêng (kw, ks, juː, ɪd…) từ các bản ghi giọng người đã có:
# phụ âm đã tách trong public/ipa/rieng/ (tools/cat-phu-am.py) + nguyên âm đơn Wikimedia.
# Chạy: python tools/ghep-am.py   (sau cat-phu-am.py; cần ffmpeg có libvorbis, numpy)
# Ra: public/ipa/rieng/ghep-<tên>.ogg và mục { file, ghep: [...] } trong public/ipa/files.json
# Nguyên âm đôi (eɪ, aɪ…) KHÔNG ghép được tự nhiên → app dùng giọng máy (xem TTS_AM trong public/js/app.js).
import os, sys, json, subprocess, tempfile, numpy as np, scipy.io.wavfile as wf
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'ipa')
GHEP = {  # IPA của âm → các phần ghép (khóa trong files.json), tên file
    'kw': (['k', 'w'], 'kw'), 'ks': (['k', 's'], 'ks'), 'ɡw': (['ɡ', 'w'], 'gw'), 'juː': (['j', 'uː'], 'ju'),
    'ɪd': (['ɪ', 'd'], 'id'), 'ʌf': (['ʌ', 'f'], 'uhf'), 'ɒf': (['ɒ', 'f'], 'of'), 'ɑːf': (['ɑː', 'f'], 'ahf'), 'wɜː': (['w', 'ɜː'], 'wer'),
    'siː': (['s', 'iː'], 'see'), 'ɪz': (['ɪ', 'z'], 'iz'), 'æf': (['æ', 'f'], 'af'),  # phonogram bổ sung cei, es, augh
}
SHORT = {'ɪ', 'ʌ', 'ɒ', 'æ'}  # nguyên âm ngắn: cắt còn 0,22 s; nguyên âm dài: 0,4 s
tmp = os.path.join(tempfile.gettempdir(), 'ghep-am.wav')

def read(f, sr=44100):
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', f, '-ac', '1', '-ar', str(sr), tmp], check=True)
    return wf.read(tmp)[1].astype(np.float64) / 32768

def trim(x, sr=44100):  # bỏ lặng hai đầu (ngưỡng -35 dB so với đỉnh)
    w = int(0.01 * sr); e = np.array([np.sqrt(np.mean(x[i:i + w] ** 2)) for i in range(0, len(x) - w, w)])
    on = np.where(20 * np.log10(e / e.max() + 1e-12) > -35)[0]
    return x[on[0] * w:(on[-1] + 1) * w]

meta = json.load(open(os.path.join(ROOT, 'files.json'), encoding='utf8'))
for ipa, (parts, name) in GHEP.items():
    segs = []
    for p in parts:
        e = meta[p]; x = trim(read(os.path.join(ROOT, e if isinstance(e, str) else e['file'])))
        if isinstance(e, str): x = x[:int((0.22 if p in SHORT else 0.4) * 44100)]  # nguyên âm
        x = x * (10 ** (-20 / 20) / np.sqrt(np.mean(x ** 2)))
        f = int(0.012 * 44100); x[:f] *= np.linspace(0, 1, f); x[-f:] *= np.linspace(1, 0, f)
        segs.append(x)
    gap = np.zeros(int(0.015 * 44100))  # khoảng nghỉ rất ngắn giữa hai phần
    y = np.concatenate([segs[0]] + [np.concatenate([gap, s]) for s in segs[1:]])
    y *= min(1, 0.95 / abs(y).max())
    pad = np.zeros(int(0.08 * 44100)); y = np.concatenate([pad, y, pad])
    wf.write(tmp, 44100, (y * 32767).astype(np.int16))
    out = 'rieng/ghep-' + name + '.ogg'
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', tmp, '-c:a', 'libvorbis', '-q:a', '6', os.path.join(ROOT, out)], check=True)
    meta[ipa] = {'file': out, 'ghep': parts}
    sys.stdout.buffer.write(f'{ipa} = {" + ".join(parts)} → {out} ({len(y) / 44100:.2f}s)\n'.encode('utf8'))
json.dump(meta, open(os.path.join(ROOT, 'files.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
