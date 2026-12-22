# Âm giọng Mỹ từ bảng phonogram của Logic of English — CHỈ DÙNG HỌC CÁ NHÂN.
# Bản quyền âm thanh thuộc Logic of English: KHÔNG đưa file âm lên git/web (public/ipa/loe/ đã nằm trong .gitignore).
#
# Chạy: python tools/am-loe.py        (cần ffmpeg có libvorbis, numpy; mạng để tải lần đầu)
# 1. Tải 75 file mp3 (mỗi file = một phonogram đọc liền các âm, ví dụ a = ă-ā-ä) vào public/ipa/loe/goc/
# 2. Cắt theo khoảng lặng thành từng âm, kiểm tra số đoạn khớp số âm của phonogram
# 3. Ghi public/ipa/loe/<ipa>.ogg cho từng âm IPA giọng Mỹ của app và public/ipa/loe/files.json
#    { "ipa": { "<IPA>": { "file": "...", "pg": "ai", "sp": "ā" } }, "pg": { "<phonogram>": "goc/<pg>.mp3" } }
# App tự dùng file này cho giọng Mỹ nếu có; không có (ví dụ bản web GitHub Pages) thì dùng Wikimedia như cũ.
import os, re, sys, json, subprocess, urllib.request, time
import numpy as np
sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'ipa', 'loe')
GOC = os.path.join(ROOT, 'goc')
URL = 'https://res.cloudinary.com/logic-of-english/video/upload/audio_BasicPhonogram_{}.mp3'

# Phonogram của Logic of English và các âm đọc trong file (theo thứ tự)
LOE = {
    'a': 'ă-ā-ä', 'ai': 'ā', 'ar': 'är', 'au': 'ä', 'augh': 'ä-ăf', 'aw': 'ä', 'ay': 'ā', 'b': 'b', 'bu': 'b',
    'c': 'k-s', 'cei': 'sē', 'ch': 'ch-k-sh', 'ci': 'sh', 'ck': 'k', 'd': 'd', 'dge': 'j', 'e': 'ĕ-ē', 'ea': 'ē-ĕ-ā',
    'ear': 'er', 'ed': 'ĕd-d-t', 'ee': 'ē', 'ei': 'ā-ē-ī', 'eigh': 'ā-ī', 'er': 'er', 'es': 'ĕz-z', 'ew': 'ö-ū',
    'ey': 'ā-ē', 'f': 'f', 'g': 'g-j', 'gn': 'n', 'gu': 'g-gw', 'h': 'h', 'i': 'ĭ-ī-ē-y', 'ie': 'ē', 'igh': 'ī',
    'ir': 'er', 'j': 'j', 'k': 'k', 'kn': 'n', 'l': 'l', 'm': 'm', 'n': 'n', 'ng': 'ng', 'o': 'ŏ-ō-ö', 'oa': 'ō',
    'oe': 'ō-ö', 'oi': 'oi', 'oo': 'ö-ü-ō', 'or': 'ōr', 'ou': 'ow-ō-ö-ŭ-ü', 'ough': 'ŏ-ō-ö-ow-ŭf-ŏf', 'ow': 'ow-ō',
    'oy': 'oi', 'p': 'p', 'ph': 'f', 'qu': 'kw-k', 'r': 'r', 's': 's-z', 'sh': 'sh', 'si': 'sh-zh', 't': 't',
    'tch': 'ch', 'th': 'th-TH', 'ti': 'sh', 'u': 'ŭ-ū-ö-ü', 'ui': 'ö', 'ur': 'er', 'v': 'v', 'w': 'w', 'wh': 'wh',
    'wor': 'wer', 'wr': 'r', 'x': 'ks-z', 'y': 'y-ĭ-ī-ē', 'z': 'z',
}

# IPA giọng Mỹ của app → (phonogram LOE, âm thứ mấy, tính từ 0). Ưu tiên phonogram chỉ có một âm (file sạch, không phải cắt).
MAP = {
    'æ': ('a', 0), 'eɪ': ('ai', 0), 'ɑː': ('au', 0), 'k': ('k', 0), 's': ('s', 0), 'd': ('d', 0), 'f': ('f', 0),
    'ɡ': ('g', 0), 'dʒ': ('j', 0), 'oʊ': ('oa', 0), 'uː': ('ui', 0), 'z': ('z', 0), 'kw': ('qu', 0), 'b': ('b', 0),
    'e': ('e', 0), 'iː': ('ee', 0), 'h': ('h', 0), 'ɪ': ('i', 0), 'aɪ': ('igh', 0), 'l': ('l', 0), 'm': ('m', 0),
    'n': ('n', 0), 'p': ('p', 0), 'r': ('r', 0), 't': ('t', 0), 'ʌ': ('u', 0), 'juː': ('u', 1), 'ʊ': ('u', 3),
    'v': ('v', 0), 'w': ('w', 0), 'ks': ('x', 0), 'j': ('y', 0), 'ʃ': ('sh', 0), 'θ': ('th', 0), 'ð': ('th', 1),
    'aʊ': ('ow', 0), 'ɔːr': ('or', 0), 'tʃ': ('tch', 0), 'ɑːr': ('ar', 0), 'ɔɪ': ('oi', 0), 'ɝː': ('er', 0),
    'wɝː': ('wor', 0), 'ŋ': ('ng', 0), 'ɪd': ('ed', 0), 'ɡw': ('gu', 1), 'ʌf': ('ough', 4), 'ɑːf': ('ough', 5),
    'ʒ': ('si', 1),
    # phonogram bổ sung (71–75)
    'æf': ('augh', 1), 'siː': ('cei', 0), 'ɪz': ('es', 0),
}
PAD, FADE_IN, FADE_OUT = 0.06, 0.01, 0.03
HOP, MAX_EXT_IN, MAX_EXT_OUT = 0.01, 0.1, 0.3

def download():
    os.makedirs(GOC, exist_ok=True)
    for pg in LOE:
        f = os.path.join(GOC, pg + '.mp3')
        if os.path.exists(f) and os.path.getsize(f) > 1000: continue
        req = urllib.request.Request(URL.format(pg), headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(req, timeout=30) as r, open(f, 'wb') as o: o.write(r.read())
        print('tải', pg); time.sleep(0.3)

def duration(f):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f],
                         capture_output=True, text=True, check=True).stdout
    return float(out)

def envelope(f, af=None):
    """Độ lớn (dB RMS) theo từng khung HOP giây; af = bộ lọc ffmpeg (ví dụ lọc thông cao)."""
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', f] + (['-af', af] if af else []) + ['-ac', '1', '-ar', '16000', '-f', 's16le', '-'],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.int16) / 32768
    n = int(16000 * HOP)
    return 20 * np.log10(np.sqrt(np.mean(x[:len(x) // n * n].reshape(-1, n) ** 2, 1)) + 1e-9)

def regions(f, noise, d, total):
    """Các đoạn có tiếng (start, end) ở ngưỡng noise dB, khoảng lặng tối thiểu d giây."""
    err = subprocess.run(['ffmpeg', '-hide_banner', '-i', f, '-af', f'silencedetect=noise={noise}dB:d={d}', '-f', 'null', '-'],
                         capture_output=True, text=True).stderr
    starts = [float(x) for x in re.findall(r'silence_start: ([\d.]+)', err)]
    ends = [float(x) for x in re.findall(r'silence_end: ([\d.]+)', err)]
    # đoạn có tiếng = từ silence_end tới silence_start kế tiếp
    edges = sorted([(t, 'e') for t in ends] + [(t, 's') for t in starts])
    segs, cur = [], 0.0 if not starts or starts[0] > 0.01 else None
    for t, k in edges:
        if k == 'e': cur = t
        elif cur is not None:
            if t - cur > 0.05: segs.append((cur, t))
            cur = None
    if cur is not None and total - cur > 0.05: segs.append((cur, total))
    return segs

def segments(f, n):
    """n đoạn âm. Đếm đoạn ở ngưỡng cao (tách rõ), rồi nới biên theo ngưỡng thấp để không cụt
    phần nhỏ tiếng như đuôi /f/ trong ŭf, ŏf hay hơi bật của p t k."""
    total = duration(f)
    for noise in (-35, -40, -30, -45, -28, -50):
        for d in (0.15, 0.12, 0.2, 0.1, 0.25):
            segs = regions(f, noise, d, total)
            if len(segs) != n: continue
            e, h = envelope(f), envelope(f, 'highpass=f=2500,highpass=f=2500')  # h: dải cao, nơi âm xát f s th rõ hơn nền ồn
            m = min(len(e), len(h)); e, h = e[:m], h[:m]
            fl = lambda v: np.percentile(v[v > -150], 10) if (v > -150).any() else -60
            floor, hfloor = fl(e), fl(h)
            out = []
            for i, (a, b) in enumerate(segs):
                ia, ib = int(a / HOP), min(int(b / HOP), len(e) - 1)
                thr = max(floor + 12, e[ia:ib + 1].max() - 32)  # còn tiếng: trên nền ồn 12 dB và không quá 32 dB dưới đỉnh
                on = lambda j: e[j] > thr or h[j] > hfloor + 15
                lo = out[-1][1] + 0.08 if out else 0.0
                hi = segs[i + 1][0] - 0.08 if i + 1 < n else total
                lo, hi = max(lo, a - MAX_EXT_IN), min(hi, b + MAX_EXT_OUT)
                while ia > 0 and (ia - 1) * HOP >= lo and on(ia - 1): ia -= 1
                while ib + 1 < len(e) and (ib + 1) * HOP <= hi and on(ib + 1): ib += 1
                out.append((min(a, ia * HOP), max(b, (ib + 1) * HOP)))
            return out
    raise RuntimeError(f'{os.path.basename(f)}: không cắt được đúng {n} đoạn')

def cut(src, a, b, out):
    a, b = max(0, a - PAD), b + PAD
    dur = b - a
    af = f'afade=t=in:d={FADE_IN},afade=t=out:st={dur - FADE_OUT:.3f}:d={FADE_OUT},adelay=40|40,apad=pad_dur=0.06'
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-ss', f'{a:.3f}', '-t', f'{dur:.3f}', '-i', src,
                    '-af', af, '-ac', '1', '-c:a', 'libvorbis', '-q:a', '6', out], check=True)

def safe(ipa):
    return 'am-' + '-'.join(f'{ord(c):04x}' for c in ipa)

def main():
    download()
    cache, res = {}, {'ipa': {}, 'pg': {pg: f'goc/{pg}.mp3' for pg in LOE}}
    for ipa, (pg, k) in MAP.items():
        sounds = LOE[pg].split('-')
        src = os.path.join(GOC, pg + '.mp3')
        if pg not in cache: cache[pg] = segments(src, len(sounds))
        a, b = cache[pg][k]
        name = safe(ipa) + '.ogg'
        cut(src, a, b, os.path.join(ROOT, name))
        res['ipa'][ipa] = {'file': name, 'pg': pg, 'sp': sounds[k]}
        print(f'{ipa:5} ← {pg} âm {k + 1} /{sounds[k]}/  {a:.2f}–{b:.2f}s')
    # Kiểm tra toàn bộ: mọi file nhiều âm cắt được đúng số đoạn
    bad = []
    for pg, s in LOE.items():
        try: segments(os.path.join(GOC, pg + '.mp3'), len(s.split('-')))
        except RuntimeError as e: bad.append(str(e))
    with open(os.path.join(ROOT, 'files.json'), 'w', encoding='utf8') as o: json.dump(res, o, ensure_ascii=False, indent=1)
    print(f'Xong: {len(res["ipa"])} âm → public/ipa/loe/files.json')
    if bad: print('Cảnh báo (không ảnh hưởng các âm đã dùng):', *bad, sep='\n  ')

if __name__ == '__main__':
    main()
