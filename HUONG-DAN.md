# Spalding · IPA — Hướng dẫn sử dụng

Ứng dụng web học phát âm và đánh vần tiếng Anh theo phương pháp Spalding, ghi chuẩn IPA Anh–Anh và Anh–Mỹ. Chạy trên máy cá nhân, cần kết nối Internet.

## Chạy ứng dụng

1. Nhấp đúp **`start.bat`**. Cửa sổ đen là server, cần giữ nguyên cửa sổ này trong lúc học.
2. Trình duyệt tự mở **http://localhost:3070**. Nên dùng **Microsoft Edge** hoặc **Chrome**, vì hai trình duyệt này có nhận dạng giọng nói và giọng máy đọc tốt.
3. Lần đầu bấm 🎙, trình duyệt sẽ hỏi quyền dùng micro. Hãy chọn **Cho phép**.
4. Muốn tắt ứng dụng thì đóng cửa sổ đen.

Ứng dụng chỉ cần Node.js, máy này đã có sẵn, không phải cài thêm thư viện nào.

### Chạy server bằng tay

Dùng cách này khi không muốn dùng `start.bat`, hoặc khi cần xem lỗi của server.

1. Mở **PowerShell** (hoặc Command Prompt) rồi vào thư mục ứng dụng:
   ```
   cd /d F:\claude\SpladingEnghish
   ```
   Trong PowerShell thì bỏ `/d`: `cd F:\claude\SpladingEnghish`.
2. Kiểm tra Node.js (cần bản 18 trở lên; máy này đang có v26):
   ```
   node -v
   ```
3. Chạy server:
   ```
   node server.js
   ```
   Thấy dòng `Spalding Phonics đang chạy: http://localhost:3070` là xong. Giữ nguyên cửa sổ này.
4. Mở trình duyệt, vào **http://localhost:3070**.
5. Tắt server: bấm **Ctrl + C** trong cửa sổ đó (hoặc đóng cửa sổ).

**Chạy ở cổng khác** (ví dụ 3080), trong PowerShell:
```
$env:PORT=3080; node server.js
```
Trong Command Prompt: `set PORT=3080 && node server.js`. Sau đó mở http://localhost:3080.

**Lỗi `EADDRINUSE: address already in use 127.0.0.1:3070`** nghĩa là đã có một server khác đang chạy ở cổng 3070 (thường là cửa sổ `start.bat` cũ còn mở). Có hai cách:
- Dùng luôn server đang chạy: chỉ cần mở http://localhost:3070.
- Hoặc tắt nó rồi chạy lại. Trong PowerShell:
  ```
  Get-NetTCPConnection -LocalPort 3070 -State Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
  ```
  Trong Command Prompt: chạy `netstat -ano | findstr :3070` để xem số PID ở cột cuối, rồi `taskkill /PID <số PID> /F`.

**Khi nào phải khởi động lại server:**
- Sửa `server.js` thì phải tắt server rồi chạy lại `node server.js`.
- Sửa file trong `public/` (giao diện) hoặc `noidung/` (nội dung) thì **không** cần khởi động lại, chỉ cần tải lại trang bằng **Ctrl + F5**.

**Kiểm tra nội dung** sau khi sửa các file JSON trong `noidung/`:
```
node tools/kiem-tra.js
```

## Mở trên máy tính bảng không cần Node.js (bản web)

App có bản web tại **https://quyentruc54.github.io/SpladingEnglish/**. Bản này dùng được trên mọi máy có Chrome hoặc Edge, không phải cài gì thêm.

1. Trên máy tính bảng, mở **Chrome** và vào địa chỉ trên.
2. Bấm ⋮ → **Thêm vào màn hình chính** để có biểu tượng mở nhanh như một app.
3. Lần đầu bấm 🎙 thì chọn **Cho phép** dùng micro.

Bản web khác bản chạy bằng `start.bat` ở mấy điểm:
- Tra từ và âm giọng người thật được lấy thẳng từ Free Dictionary, vi.wiktionary và Tatoeba, kết quả lưu lại trong trình duyệt. Các từ đã có trong `data/cache` thì mở được ngay.
- Âm mẫu giáo viên thu và tiến độ học được lưu **trong trình duyệt của từng máy**, không lưu vào thư mục `data/samples`. Xoá dữ liệu Chrome thì sẽ mất.
- Cập nhật bản web: sửa file rồi đẩy lên GitHub (nhánh `main`); khoảng 1–2 phút sau trang tự cập nhật.

Cũng có thể không đưa lên mạng: dùng một app phát web tĩnh trên máy tính bảng (ví dụ *Simple HTTP Server*), chọn thư mục `SpladingEnghish`, rồi mở `http://localhost:<cổng>/public/` trong Chrome.

## Chạy trên máy tính bảng Android bằng Termux

App chạy trên máy tính bảng qua **Termux** (ứng dụng dòng lệnh cho Android). Chạy ngay trên máy tính bảng thì địa chỉ là `localhost`, nên trình duyệt cho dùng micro để chấm phát âm. Nếu mở app từ máy tính qua mạng Wi-Fi thì không dùng được micro.

**Cài một lần:**
1. Cài **Termux** từ **F-Droid** (https://f-droid.org/packages/com.termux/). Không dùng bản trên Google Play vì đã cũ, không cài được Node.js.
2. Mở Termux, gõ lần lượt từng dòng (gặp câu hỏi thì bấm `y`):
   ```
   pkg update
   pkg install nodejs
   termux-setup-storage
   ```
   Lệnh cuối sẽ hỏi quyền truy cập bộ nhớ, chọn **Cho phép**.
3. Chép app vào Termux (thư mục app đã được chép vào **Download/SpladingEnghish** trên máy tính bảng):
   ```
   cp -r ~/storage/downloads/SpladingEnghish ~/
   ```

**Mỗi lần học:**
1. Mở Termux, gõ:
   ```
   cd ~/SpladingEnghish && node server.js
   ```
2. Mở **Chrome** trên máy tính bảng, vào **http://localhost:3070**. Mẹo: trong Chrome bấm ⋮ → **Thêm vào màn hình chính** để có biểu tượng mở nhanh.
3. Học xong: trong Termux bấm **Ctrl + C** (phím Ctrl nằm trên thanh phím phụ), hoặc vuốt thông báo Termux xuống rồi bấm **Exit**.

**Cập nhật app sau khi sửa trên máy tính:** chép lại thư mục vào Download của máy tính bảng rồi chạy trong Termux:
```
cp -r ~/storage/downloads/SpladingEnghish/. ~/SpladingEnghish/
```
Âm mẫu giáo viên thu trên máy tính bảng nằm ở `~/SpladingEnghish/data/samples/` và không bị lệnh trên xoá.

## Các phần chính

| Màn hình | Nội dung |
|---|---|
| **Lộ trình** | 99 bài chia 4 nhóm màu: **nguyên âm đơn** (đỏ), **phụ âm đơn** (xanh dương), **nguyên âm ghép** (vàng), **phụ âm ghép** (tím). Trong mỗi nhóm, âm phát âm/đặt lưỡi gần giống nhau đứng cạnh nhau. 29 quy tắc (ô xám viền nét đứt) xen giữa, mỗi quy tắc ngay sau phonogram liên quan cuối cùng |
| **Bài phonogram** | Các âm theo thứ tự với phiên âm Spalding, IPA UK/US và từ khóa. Có nút nghe mẫu, luyện đọc, ghi chú chỗ đã sửa theo WRTR và chỗ cần kiểm |
| **Bài quy tắc** | Song ngữ Anh–Việt, nghe đọc quy tắc, từ vựng minh họa |
| **Từ vựng** | Đánh dấu Spalding, IPA UK/US, nghĩa tiếng Việt, câu ví dụ, luyện từ và luyện câu, định nghĩa tiếng Anh, liên kết sang Cambridge |
| **Tra từ** | Tra bất kì từ tiếng Anh, kết quả xếp lần lượt: **Anh–Anh** (định nghĩa, ví dụ, đồng nghĩa/trái nghĩa), **Anh–Việt** (nghĩa theo từ loại kèm cụm dùng), **Câu ví dụ** song ngữ, **Cách dùng** (cụm từ, thành ngữ). Bấm ▶ để nghe. Có nút mở Cambridge Anh–Anh / Anh–Việt. Mỗi thẻ từ vựng có liên kết "Tra từ đầy đủ" |
| **Đọc âm nào?** | 24 phonogram nhiều âm: khi nào đọc âm nào, chia 3 mức (do quy tắc / có xu hướng / phải thuộc), kèm 4 nguyên tắc chung cho nguyên âm. Mỗi bài phonogram nhiều âm cũng có khối "Khi nào đọc âm nào?" |
| **Đuôi & nối âm** | Cách đọc đuôi -s/-es (/ɪz/, /s/, /z/), đuôi -ed (/ɪd/, /t/, /d/) và 8 kiểu nối âm khi nói. Bấm vào ví dụ để nghe. Bài phonogram «s», «ed» và quy tắc 28 có liên kết sang |
| **Ghi chú** | Các chủ điểm ghi chú (ví dụ: /iː/, /ɪ/ và /i/ khác nhau thế nào). Bấm vào từ ví dụ để nghe. Thêm chủ điểm mới trong `noidung/ghi-chu.json` (cú pháp ghi ở đầu file), hoặc nhờ Claude thêm |
| **Bảng phonogram** | Bảng 75 thẻ (70 Spalding + 5 bổ sung từ Logic of English): bấm để nghe, có chế độ ẩn âm để tự kiểm tra |
| **Ôn tập** | Ôn thẻ phonogram kiểu Spalding và chính tả (nghe từ, nghe câu, nghe lại từ, rồi gõ) |
| **Cài đặt** | Giọng US/UK, chọn giọng máy, tốc độ, cỡ chữ, chế độ giáo viên, xuất/nhập tiến độ |

Menu nằm ở thanh bên trái (màn hình hẹp thì chuyển thành thanh ngang phía trên). Nút **US / UK** ở cuối thanh menu dùng để đổi nhanh giọng chuẩn.

### Cách đọc phần đánh dấu Spalding

- Số nhỏ phía trên chữ: âm thứ mấy của phonogram. Không ghi số nghĩa là âm 1.
- Gạch chân: phonogram có từ hai chữ cái trở lên (sh, ee, igh…).
- Số dưới chữ e: e câm thuộc loại mấy, theo quy tắc 7.
- Rê chuột lên một chữ để xem âm của nó. Bấm vào chữ để mở bài của phonogram đó.

## Nguồn âm thanh và cách chấm điểm

| Thành phần | Nguồn |
|---|---|
| Âm của từ | Bản ghi giọng người thật từ Free Dictionary API (dữ liệu Wiktionary), đúng giọng UK/US. Từ nào không có bản ghi thì dùng giọng máy |
| Âm riêng của từng phonogram (nút **▶ Âm**) | Thứ tự ưu tiên: (1) âm giáo viên tự thu; (2) bản ghi giọng người từ Wikimedia Commons (lưu sẵn trong `public/ipa/`, nguồn ở `public/ipa/NGUON.md`): 12 nguyên âm đơn đọc riêng, 24 phụ âm đã được **tách riêng** khỏi bản ghi gốc dạng "sa… asa" (bỏ nguyên âm a; âm bật p/t/k/b/d/g chỉ còn tiếng nổ ngắn). Cắt lại bằng `python tools/cat-phu-am.py`. (3) Cụm âm (/kw/, /ks/, /ɡw/, /juː/, /ɪd/, /ʌf/, /ɒf/, /wɜː/) **ghép** từ các bản ghi giọng người trên (nhãn **ghép**, tạo bằng `python tools/ghep-am.py`). (4) Nguyên âm đôi (/eɪ/, /aɪ/, /aʊ/, /oʊ/, /ɔɪ/) và âm có r kiểu Mỹ (/ɑːr/, /ɔːr/, /ɝː/): **giọng máy** của trình duyệt đọc một chữ có đúng âm đó ("A", "eye", "ow", "oh", "oy", "are", "or", "err"), nút có nhãn **giọng máy**. Giáo viên thu âm mẫu thì âm thu sẽ được dùng thay. Hiện tất cả các âm đều nghe được |
| Từ khóa (nút **▶ Từ**) | Luôn có ở mỗi âm: nghe âm đó trong từ khóa |
| Câu ví dụ | Giọng máy của trình duyệt. Trên Edge nên chọn giọng "Natural" |
| Chấm phát âm | Nhận dạng giọng nói của Chrome/Edge: chấm theo việc máy có nhận ra đúng từ/câu không. Cách này **không** chấm được từng âm |

**Nhãn nguồn âm:** cạnh mỗi nút phát một từ có nhãn **người thật** (bản ghi giọng người từ Wiktionary, qua Free Dictionary API) hoặc **giọng máy** (giọng máy của trình duyệt, khi chưa có bản ghi đúng giọng UK/US). Câu ví dụ và cụm từ luôn đọc bằng giọng máy. Âm thanh trong app **không** lấy từ Cambridge.

**Về Cambridge Dictionary:** Cambridge chặn mọi truy cập tự động (bảo vệ Cloudflare), nên ứng dụng không tự tra Cambridge được. Mỗi từ có nút mở thẳng trang Cambridge Anh–Anh và Anh–Việt trong trình duyệt để bạn đối chiếu.

**Nguồn của trang Tra từ:** Anh–Anh từ Free Dictionary API (Wiktionary tiếng Anh, CC BY-SA); Anh–Việt và cụm từ/thành ngữ từ Wiktionary tiếng Việt (CC BY-SA); câu ví dụ Anh–Việt từ Tatoeba (CC BY 2.0 FR). Kết quả được lưu trong `data/cache/en`, `data/cache/vi`, `data/cache/vidu` để lần sau tra nhanh và tra được khi mất mạng.

## Chế độ giáo viên: thu âm mẫu cho phonogram

1. Vào **Cài đặt**, bật **Chế độ giáo viên**.
2. Mở một bài phonogram. Ở mỗi âm, bấm **● Thu**, đọc âm đó, rồi bấm **■ Dừng**.
3. Âm mẫu được lưu vào `data/samples/` (tên file dạng `P1-2.webm`, nghĩa là phonogram 1, âm 2). Sau khi thu, nút ▶ của âm đó phát âm mẫu thay cho từ khóa.

## Sửa nội dung

Toàn bộ nội dung nằm trong thư mục `noidung/` và có thể sửa mà không cần đụng vào code:

| File | Nội dung |
|---|---|
| `noidung/phonograms.json` | 70 phonogram Spalding, rồi 5 phonogram bổ sung từ Logic of English (augh, bu, cei, es, tch; có `"bs":"loe"`): các âm (Spalding, IPA UK, IPA US, từ khóa), ghi chú đã sửa (`doi`), ghi chú cần kiểm (`kiem`), ghi chú khác Spalding (`loe`). Phonogram bổ sung không dùng khi tự phân âm từ mới; từ cũ vẫn đánh dấu theo Spalding |
| `noidung/lo-trinh.json` | Thứ tự phonogram trên Lộ trình, chia nhóm (tên, màu, danh sách phonogram). Phải đủ mọi phonogram (75), mỗi cái một lần; đổi thứ tự trong `pg` là lộ trình đổi theo |
| `noidung/khi-nao.json` | Khi nào đọc âm nào: mỗi phonogram nhiều âm có `muc` (mức chắc chắn), `qt` (số quy tắc), `am` (một dòng cho mỗi âm, đúng thứ tự âm), `ghiChu` |
| `noidung/doc-noi.json` | Đuôi -s/-es, -ed, nối âm: mỗi phần có `nhom` (trường hợp, `khiNao`, `viDu` với `t` = chữ, `d` = cách đọc gợi ý) và `luuY` |
| `noidung/rules.json` | 29 quy tắc: tiếng Anh, tiếng Việt, vị trí trong lộ trình (`after` = đứng sau phonogram số mấy) |
| `noidung/words.json` | Từ vựng theo bài (`P1`… cho phonogram, `R1`… cho quy tắc) |

Cách viết phần đánh dấu từ (`m`):
- Âm tiết cách nhau bằng **dấu cách**.
- Phonogram trong cùng âm tiết cách nhau bằng **dấu chấm**.
- Số ngay sau phonogram là âm thứ mấy.
- `e#1` đến `e#5` là e câm loại 1 đến 5.

Ví dụ: `n.a2 v.y4` (navy), `l.i.t t.l.e#4` (little).

Sau khi sửa, chạy lệnh dưới đây để kiểm tra lỗi và cập nhật các bảng `.md` trong `Tailieu/`:

```
node tools/kiem-tra.js --xuat
```

Công cụ kiểm tra: phần đánh dấu có ghép lại đúng thành từ không, phonogram có tồn tại không, số thứ tự âm có hợp lệ không, mỗi từ khóa có đúng âm của nó không, và có từ nào bị trùng không.

## Những chỗ cần giáo viên kiểm tra

- `Tailieu/70-phonograms-spalding.md`: bảng phonogram đã sửa theo WRTR, có thêm cột IPA US, kèm danh sách thay đổi so với bản cũ và các mục cần đối chiếu với ấn bản sách. Bản cũ được giữ ở `Tailieu/70-phonograms-spalding.ban-cu.md`.
- `Tailieu/tu-vung-can-kiem.md`: toàn bộ 354 từ (đánh dấu, IPA, nghĩa, câu ví dụ) để duyệt.
