# Nguồn bản ghi âm IPA

Tất cả bản ghi trong thư mục này lấy từ Wikimedia Commons. Trang của từng file: `https://commons.wikimedia.org/wiki/File:<tên file>`, ví dụ https://commons.wikimedia.org/wiki/File:Near-open_front_unrounded_vowel.ogg

## 12 nguyên âm đơn

- Đọc riêng từng nguyên âm.
- Người đọc: Denelson83 (theo ghi nhận bản quyền trên trang file).
- Giấy phép: CC BY-SA 3.0 (https://creativecommons.org/licenses/by-sa/3.0/).

## 24 phụ âm

- **Không có bản ghi phụ âm đứng riêng** trên Commons. Phần lớn file đọc phụ âm kẹp giữa nguyên âm a, ví dụ `[sa asa]`, `[θa aθa]`, `[ɹa aɹa]`.
- Từ 2026-12-15, ứng dụng **không phát nguyên file** nữa mà phát bản đã cắt riêng phần phụ âm trong thư mục `rieng/` (tạo bằng `python tools/cat-phu-am.py`; cách cắt ghi ở đầu file đó). File gốc vẫn giữ ở thư mục này (`goc` trong `files.json`). Bản cắt là tác phẩm phái sinh, cùng giấy phép với file gốc.
- Các file f, v, ɡ ngắn hơn hẳn (khoảng 0,7–0,9 giây), có thể đọc theo dạng khác. Nên nghe lại.
- Người đọc: nhiều người, ghi trên trang từng file (ví dụ Peter Isotalo cho s, ʃ, ʒ; Erutuon cho ɹ).
- Giấy phép: phần lớn GFDL, kèm CC BY-SA 3.0 theo đợt chuyển đổi giấy phép của Wikimedia. `Voiceless_palato-alveolar_affricate.ogg` (tʃ) là CC BY-SA 3.0. `Voiced_palato-alveolar_affricate.ogg` (dʒ) là phạm vi công cộng (public domain).

| IPA | File | IPA | File |
|---|---|---|---|
| p | Voiceless_bilabial_plosive.ogg | n | Alveolar_nasal.ogg |
| b | Voiced_bilabial_plosive.ogg | l | Alveolar_lateral_approximant.ogg |
| m | Bilabial_nasal.ogg | r (ɹ) | Alveolar_approximant.ogg |
| w | Voiced_labio-velar_approximant.ogg | s | Voiceless_alveolar_sibilant.ogg |
| f | Voiceless_labiodental_fricative.ogg | z | Voiced_alveolar_sibilant.ogg |
| v | Voiced_labiodental_fricative.ogg | ʃ | Voiceless_palato-alveolar_sibilant.ogg |
| θ | Voiceless_dental_fricative.ogg | ʒ | Voiced_palato-alveolar_sibilant.ogg |
| ð | Voiced_dental_fricative.ogg | tʃ | Voiceless_palato-alveolar_affricate.ogg |
| t | Voiceless_alveolar_plosive.ogg | dʒ | Voiced_palato-alveolar_affricate.ogg |
| d | Voiced_alveolar_plosive.ogg | k | Voiceless_velar_plosive.ogg |
| ŋ | Velar_nasal.ogg | ɡ | Voiced_velar_plosive.ogg |
| h | Voiceless_glottal_fricative.ogg | j | Palatal_approximant.ogg |

## Lưu ý chung

Đây là bản ghi IPA chuẩn ngữ âm học, không mang giọng Anh hay Mỹ riêng. Ứng dụng chọn bản ghi theo ký hiệu IPA của giọng đang chọn. Commons không có bản ghi chuẩn cho nguyên âm đôi (/eɪ/, /aɪ/, /aʊ/, /əʊ/, /ɔɪ/) và cụm âm (/kw/, /ks/, /juː/…). Cụm âm được **ghép** từ các bản ghi ở đây (`rieng/ghep-*.ogg`, tạo bằng `python tools/ghep-am.py`); nguyên âm đôi và âm có r kiểu Mỹ dùng giọng máy của trình duyệt.

Tải lại bằng lệnh: `node tools/tai-am-ipa.js`

## Âm giọng Mỹ Logic of English (chỉ trên máy cá nhân)

Từ 2026-12-22, khi chọn giọng **Mỹ**, app ưu tiên âm lấy từ [bảng phonogram của Logic of English](https://logicofenglish.com/pages/phonogram-chart) nếu máy có thư mục `public/ipa/loe/`. Thứ tự ưu tiên: âm giáo viên thu → Logic of English → Wikimedia → giọng máy.

- Bản quyền âm thanh thuộc Logic of English; điều khoản của họ không cho sao chép hay phân phối lại. Vì vậy **chỉ dùng học cá nhân**: thư mục `public/ipa/loe/` nằm trong `.gitignore`, không có trên git và bản web GitHub Pages (bản web vẫn dùng Wikimedia như cũ).
- Tạo trên từng máy: `python tools/am-loe.py` (cần ffmpeg có libvorbis, numpy, mạng). Script tải 75 file mp3 vào `loe/goc/`, cắt theo khoảng lặng thành từng âm, ghi `loe/<âm>.ogg` và `loe/files.json`.
- Mỗi file gốc là cả phonogram đọc liền các âm (ví dụ `a` = ă-ā-ä). Bảng IPA → phonogram nằm ở biến `MAP` trong script; ưu tiên phonogram chỉ có một âm (ví dụ /eɪ/ lấy từ `ai`, /aɪ/ từ `igh`).
- Trang phonogram có thêm nút **▶ Nghe cả phonogram (US)** phát nguyên file gốc; thứ tự âm của Logic of English có thể khác Spalding.
