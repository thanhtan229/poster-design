# TinixPoster — hiệu ứng ảnh và nền liên kết

## Bề mặt in của Hand-drawn

[TINIX] Sau khi kéo nét Hand-drawn, editor so alpha của nét với ảnh, lề khung và giấy bên dưới theo thứ tự vẽ. Phép dò dùng phép biến đổi của canvas, mask và phần ảnh đã crop. Bóng xem trước bị loại khỏi các bề mặt. Các vùng thuộc cùng cụm in được tính chung. Nếu cụm có độ phủ cao nhất khác cụm hiện tại, editor hiện nút chuyển, danh sách bề mặt và nút giữ.

Trong **Thiết lập → Bề mặt in**, chọn bề mặt hoặc **In trên nền trang**, rồi xác nhận. Editor ghi `printGroup` và `printRole` vào nhóm nét và lớp con trong cùng một bước hoàn tác. Bộ in ưu tiên tên và vai trò của mảnh mang nét. Dữ liệu nhận diện Hand-drawn đến từ `materialInkSource.id` theo quy ước `Hnn_…` có sẵn trong Material v2.

[TINIX] Khi chèn Sticker Hand-drawn, editor nhận diện bộ qua metadata `collection` hoặc tiền tố tên hiển thị bộ sưu tập `Hand-drawn · …` trong catalog cũ. Cả bấm và kéo thả đều lưu `materialCollection` trên lớp mới. Thả nét trên một khung ảnh tạo lớp riêng để người dùng chọn bề mặt in.

## Kiểm tra tự động trên GitHub

[TINIX] Workflow `.github/workflows/tinix-ci.yml` chạy trên PR vào `main` và sau mỗi lần cập nhật `main`. Runner Ubuntu dùng Node 24, cài phụ thuộc từ hai lockfile và chạy lint, kiểm kiểu Vue/service, Vite build và `npm run tinix:test`. Bộ test dùng dữ liệu tạm và bao gồm xuất lại cùng tờ JPG sau HTTP 408. Các bài cần trình duyệt dùng Chrome cài sẵn trên runner để tương thích với sandbox của Ubuntu 24.04. Xem kết quả ở tab **Checks** của PR.

## Cắt dán ảnh thật · bản đầu

### Quản lý đơn khách

Bấm **Đơn cắt dán** trên thanh trên để tìm tên khách, tiêu đề hoặc mã #ID; lọc trạng thái, xem ảnh đại diện/khổ in, mở thiết kế ở tab riêng và tải lại JPG trong danh sách bản khách đã duyệt. Trạng thái mặc định của đơn cũ là Đang làm. Chuyển **Đã duyệt** yêu cầu có bản khách đã duyệt; chuyển **Đã in** phải chọn cụ thể bản duyệt thuộc đơn; **Hoàn thành** yêu cầu đã ghi nhận bản in. Trạng thái được người làm cập nhật thủ công, không tự gửi duyệt hoặc tự in. Mở **Lịch sử trạng thái** để xem các lần chuyển và mã bản in; khi trở về trạng thái làm việc, lịch sử in trước vẫn còn.

Thông tin trạng thái lưu trong `collage_orders`, lịch sử bất biến theo thao tác trong `collage_order_events`, cùng SQLite nên nằm trong backup DB. Không di chuyển/xóa thiết kế hay bản duyệt cũ. Kiểm tra `node scripts/tinix-orders-test.cjs` trên server thử cổng 7009.

### Quản lý cụm trực quan

Trong mục Cắt dán, phần **Cụm in và cắt nổi trên trang** nằm ngay đầu panel. Bấm tên để đánh dấu khung bao trên canvas; chọn ảnh trực tiếp trên canvas cũng chọn cụm tương ứng. Tick nhiều cụm rồi **Gộp cụm đã chọn** để xuất chung một mảnh, không thay đổi tọa độ hoặc nhóm thiết kế. Cụm ghép mặc định Cắt nổi nếu ít nhất một cụm nguồn là Cắt nổi; có thể đổi lại. Đổi tên cụm dùng `printName`, không đổi tên từng lớp. Chọn một cụm ghép rồi **Tách cụm in/cắt** để bỏ liên kết `printGroup`; nhóm thiết kế và lớp con vẫn giữ nguyên. Cách in, gộp/tách và đổi tên có hoàn tác và được lưu trong thiết kế, dùng chung với bộ xuất JPG.

**Xem nền sạch trên canvas** chỉ tạm ẩn các cụm cắt nổi, không sửa `hidden`, không thay đổi thiết kế đã lưu hay bản khách đã duyệt. Có banner báo chế độ và nút Xem thành phẩm. Chuyển panel/trang hoặc mở lại thiết kế sẽ thoát chế độ này. Khung đánh dấu không tham gia xuất JPG; server dựng lại từ dữ liệu gốc theo `printRole`/`printGroup`, không chụp giao diện mô phỏng. `node scripts/tinix-print-groups-ui-test.cjs` kiểm tra chọn/đánh dấu, view không lưu, gộp/tách/đổi tên, vị trí không đổi, hoàn tác và mở lại.

### Bản khách đã duyệt và in lại

Trong hộp xuất: **Người làm đã xem file** chỉ cho phép tải bộ làm việc, không tự gắn trạng thái khách duyệt. Sau khi khách xác nhận đúng bộ JPG, tick riêng **Khách đã duyệt đúng bộ ảnh đang xem**, nhập ghi chú nếu cần rồi bấm **Lưu cố định bản khách đã duyệt**. Việc này ghi nhận xác nhận do người vận hành nhập; app không tự gửi ảnh hoặc thu thập phê duyệt từ khách.

Mỗi lần duyệt tạo bản lưu riêng theo ID thiết kế, không ghi đè bản duyệt trước. Snapshot đầy đủ của nền/tờ cắt/thành phẩm, cấu hình dàn tờ, tên đơn, thời điểm UTC và hai xác nhận được lưu trong bảng `approved_prints`. JPG được sao chép từ chính cache ảnh đã xem, không render lại. Bản lưu không phụ thuộc file ảnh nguồn còn tồn tại để in lại; snapshot JSON vẫn giữ dữ liệu thiết kế/tài nguyên tham chiếu, không phải bản sao nhúng toàn bộ ảnh nguồn để chỉnh sửa offline.

Nút **Bản khách đã duyệt** trên thanh trên tải danh sách cho thiết kế hiện tại, kèm thời điểm theo giờ máy và ghi chú; bấm xem hoặc tải lại bộ JPG. Mỗi file được kiểm tra SHA-256 trước khi trả về; thiếu/hỏng sẽ báo lỗi, tuyệt đối không âm thầm render thiết kế hiện tại. API không có thao tác sửa/xóa bản duyệt. Sửa thiết kế làm việc hoặc khởi động lại app không đổi JPG đã duyệt.

Lưu trữ lâu dài: `service/data/approved-prints/<id>/` (JPG + snapshot.json) và `service/data/poster.db`. Không nằm trong cache dọn ảnh của thư viện. `npm run tinix:backup` đã bao gồm thư mục `approved-prints`; khi khôi phục cần đưa cả DB và thư mục này về `service/data/`. Sao lưu đầy đủ thư mục dữ liệu vẫn cần thiết để phòng hỏng ổ đĩa.

Kiểm thử `node scripts/tinix-approved-print-test.cjs`: duyệt riêng, chặn bộ chưa đầy đủ, retry không nhân đôi, thay thiết kế/xóa job tạm không đổi bytes và phát hiện file hỏng. UI test kiểm tra duyệt, xem lịch sử và byte JPG trong lịch sử khớp bộ đã xem.

### Xuất bộ JPG cho cắt thủ công

- [TINIX] Hộp xuất bộ JPG chỉ theo dõi chữ ký toàn trang từ lúc bắt đầu tạo bản xem trước đến khi bỏ bộ đó. Sửa thiết kế hoặc thiết lập vẫn hủy xác nhận duyệt. Đóng hộp hoặc tạo bản xem trước thất bại sẽ ngừng theo dõi, tránh chuyển các ảnh nhúng lớn thành JSON trong lúc chỉnh sửa.
- [TINIX] Đổi lề hoặc khoảng cách hủy xác nhận duyệt ngay khi nhập. Hộp xuất tính lại số tờ khi xác nhận giá trị hợp lệ bằng Enter, rời ô nhập hoặc tạo bản xem trước. Điều này tránh chạy cả bước dàn tờ sau mỗi ký tự.
- [TINIX] Trang render tải riêng bố cục tờ cần vẽ qua `/api/tinix/collage-print/:id/sheet/:index`. Kiểm tra mép chỉ tải tờ thành phẩm. API `/data` vẫn trả snapshot đầy đủ cho các trình gọi cũ.
- [TINIX] `Preload.doms()` bỏ qua ảnh đã hoàn tất và đợi các ảnh còn lại song song qua sự kiện tải thành công hoặc lỗi. Trang render vẫn kiểm tra ảnh lỗi, đợi giải mã và đợi khung vẽ trước khi chụp. Trang HTML tìm thẻ ảnh bên trong khung, kể cả khi ảnh xoay có thêm lớp bọc.
- [TINIX] Mỗi bộ xuất dùng một Chromium với tab mới cho mỗi tờ hoặc lượt dựng đường cắt. Kết thúc, lỗi hoặc hủy sẽ giải phóng Chromium. API `finish` giữ snapshot và JPG để duyệt, còn `DELETE` hủy bộ và dọn tệp tạm. Chromium nhàn rỗi tự đóng sau 15 giây.

**Cập nhật khổ in và duyệt trước khi tải:** mọi JPG (nền, tất cả tờ chi tiết cắt, thành phẩm) dùng chính chiều rộng/cao pixel và DPI của trang thành phẩm; không còn lựa chọn A4/A3/khổ riêng. Chỉ chỉnh lề và khoảng cách; nếu thiếu chỗ tự thêm tờ cùng khổ. Mảnh không vừa sẽ yêu cầu giảm lề hoặc sửa cụm, không tự thu nhỏ.

Nút **Kiểm tra và tạo ảnh xem trước** lưu thiết kế, kiểm tra nguồn ảnh/font, cảnh báo độ phân giải hiệu dụng dưới 150 DPI, chữ dưới 8 pt, mảnh nhỏ hơn 5 mm và nội dung vượt trang. Lỗi tài nguyên hoặc chữ tràn khung khi render sẽ chặn xuất. Khi thành công, hộp xuất hiển thị JPG thật của từng file, bấm ảnh để xem lớn. Đánh dấu đã xem rồi **Tải bộ JPG (ZIP)**; ZIP chứa đúng blob JPG đã duyệt, không render lại. Thay đổi thiết kế hoặc thiết lập sau khi tạo preview sẽ vô hiệu xác nhận; cần tạo lại preview cho thiết lập mới. Đóng hộp giải phóng URL xem trước. Không thay thế việc kiểm tra bản in vật lý hoặc kiểm định màu máy in.

Kiểm tra bổ sung: `node scripts/tinix-print-preflight-test.cjs`, planner test, API test và UI test kiểm chứng mọi ảnh cùng khổ, duyệt trước khi tải và byte JPG trong ZIP giống ảnh xem trước.

Luồng hiện tại thay cho in hai bản giống nhau: **Xuất bộ JPG cắt dán** trên thanh trên → xác nhận khổ thành phẩm, chỉnh lề và khoảng cách → chọn từng cụm **In trên nền** hoặc **Cắt nổi** → **Kiểm tra và tạo ảnh xem trước** → duyệt từng JPG → **Tải bộ JPG (ZIP)**.

ZIP gồm `01_nen.jpg` (nền sạch chỉ giữ cụm in nền), `02_chi_tiet_cat_01.jpg`… (các mảnh đầy đủ trên giấy trắng), `03_thanh_pham.jpg` (ảnh hoàn thiện để duyệt/lắp). App không tự thu nhỏ hoặc xoay mảnh; dàn theo khung bao có tính góc xoay, chừa lề/khoảng cách và thêm tờ khi thiếu chỗ. Mảnh quá lớn sẽ yêu cầu giảm lề hoặc điều chỉnh cụm trong thiết kế. Mọi file ghi cùng DPI nguồn, kích thước mảnh giữ nguyên pixel theo trang nguồn. In đúng kích thước / 100%, không Fit to Page.

`printRole` lưu trên lớp; `printGroup` ghép khung và ảnh thành một mảnh trong mẫu mới. Nhóm thông thường và các lớp con cũng là một cụm. Mẫu cũ mặc định chủ thể có `cutoutEdit` và lớp tên chứa “cắt nổi” là mảnh nổi, còn lại in nền; có thể đổi trong hộp xuất. Với mẫu cũ chưa liên kết khung/ảnh, nhóm các lớp cần cắt chung bằng công cụ nhóm của editor trước khi xuất. Ảnh nền phải là tài nguyên đầy đủ sẵn có, không suy diễn hay sinh bù phần nền bị che.

Xuất sẽ lưu thiết kế một lần rồi tạo snapshot độc lập trên server; nền, tờ cắt và ảnh hoàn thiện đều dựng từ snapshot này, kể cả khi thiết kế được sửa sau đó. Snapshot giải phóng sau xuất hoặc hết hạn 30 phút. Xuất tuần tự, đóng gói khi toàn bộ JPG thành công; không tải bộ thiếu file.

Kiểm thử: `node scripts/tinix-collage-print-test.cjs` (39 tình huống dàn tờ và các bất biến), `node scripts/tinix-collage-print-api-test.cjs` (tạo thiết kế QA từ mẫu 39, xuất nhiều tờ và kiểm tra snapshot), `node scripts/tinix-collage-print-ui-test.cjs` (thiết kế QA 41, chọn cụm/giấy và tải ZIP qua UI). Bản in vật lý cần được kiểm tra trên máy in của người dùng.

### Duyệt và sửa tách nền

Ổn định WebView2: xem thử viền dùng ảnh tạm cạnh dài tối đa 700 px, thumbnail cao 100 px; ảnh in giữ nguyên độ phân giải nguồn. Canvas sửa dùng CPU backing và được tái sử dụng khi rê cọ. Hoàn tác giới hạn ngân sách khoảng 64 MB (tối thiểu một nét), canvas/bitmap được giải phóng khi đóng hoặc hoàn tất xử lý. Giới hạn canvas sửa 32 triệu pixel, 12000 px/cạnh; vượt giới hạn báo lỗi để chọn ảnh nhỏ hơn. Đây là giảm tải phía app, không phải kết luận nguyên nhân mọi lỗi WebView2 `0x80000003`.

Sau khi bấm tạo trang, cửa sổ duyệt mở trước khi dựng: chọn nền sáng/tối/ô caro, phóng 100–300%, cọ Xóa hoặc Giữ (khôi phục từ ảnh nguồn), hoàn tác tối đa 8 nét và đặt lại mặt nạ lúc mở. Viền trắng chỉnh 0–5 mm; hình nhỏ bên dưới cho xem riêng kết quả có viền. Nền kiểm tra không xuất ra JPG.

Ảnh nguồn, alpha đã sửa, ảnh chủ thể và ảnh viền lưu thành tài nguyên độc lập. `cutoutEdit` giữ URL nguồn/alpha, thông số mm và khung nguồn; `cutoutBorderUrl` hiển thị bên dưới ảnh cùng một widget để kéo/đổi kích thước cùng nhau. Chọn **Sửa chủ thể trên trang** trong mục Cắt dán để sửa tiếp sau khi lưu/mở lại. Thay viền hoặc sửa mặt nạ không gọi lại BiRefNet. Viền tính theo khổ mẫu 30 × 20 cm / 300 DPI, với chỗ trống cố định cho tối đa 5 mm; khi sửa trên trang dùng tỷ lệ hiện tại để tính viền. Nếu đổi khổ hoặc kéo giãn ảnh, mở sửa và áp dụng lại viền để xác lập độ dày vật lý mới. Ảnh từ phiên bản cũ đã gộp viền không có dữ liệu nguồn này; tạo lại trang để dùng tính năng sửa riêng.

> **Đã bỏ (2026-11-18):** luồng "Kỷ niệm" (một ảnh chính) dưới đây cùng `CollagePanel.vue`, `CutoutReview.vue`, `utils/tinix/collage.ts`, `cutout-edit.ts`, `collage-templates.json` và hai script test của nó đã xóa; mẫu cắt dán mới (TemplateLibrary) thay thế. Phần dưới chỉ để tra lịch sử. API service `/api/tinix/cutout/birefnet` vẫn giữ.

Mở mục **Cắt dán** ở thanh trái. Chọn mẫu, nhập **Tên khách / mã đơn**, chọn ảnh chính và 0–2 ảnh phụ từ thư viện hoặc file trên máy. Bấm **Tạo thiết kế cho khách mới**, duyệt mặt nạ/viền, bấm **Dùng kết quả này**. App luôn tạo bản ghi thiết kế mới (không gửi id cũ), lưu tên khách và phiên bản mẫu vào dữ liệu trang. Bấm **Mở thiết kế của khách** để mở tab riêng, chỉnh ảnh/chữ, Lưu và Xuất JPG. Thiết kế đang mở, kể cả phần chưa lưu, không bị thay đổi bởi thao tác tạo khách mới.

Tài nguyên, khổ in, giới hạn ảnh, vị trí khung/chủ thể, sticker, vùng chữ và font của mẫu nằm trong `src/assets/data/collage-templates.json`. Bộ dựng dùng cấu hình này và tạo UUID/lớp mới cho mỗi khách; không sinh ảnh lại và không sửa cấu hình mẫu. Để thay riêng một ảnh đã đặt: chọn ảnh trên canvas, vào Cắt dán → **Thay ảnh đang chọn từ thư viện**. Ảnh phụ giữ nguyên khung; chủ thể mới đi qua bước tách nền/duyệt và căn lại trong vùng hiện có, các lớp khác giữ nguyên.

Kiểm tra tách biệt khách, chọn thư viện, dùng lại tài nguyên, thay ảnh và JPG: `node scripts/tinix-collage-customer-test.cjs` trên app cổng 7001. Test dùng ảnh local có sẵn, giữ nguyên thiết kế mẫu 28 và tạo hai thiết kế QA khách A/B để kiểm chứng.

Mặc định **Chất lượng cao · BiRefNet / RTX 3090**: Python worker chạy CUDA FP16, model nạp một lần và tự nhả sau hai phút không xử lý. Chế độ **Nhanh · U²-Net** tiếp tục chạy ONNX trong trình duyệt. Không gọi dịch vụ sinh ảnh hoặc tải model trong lúc xử lý khách. PNG đã tách nền có tùy chọn bỏ qua suy luận; cả hai cách đều thêm viền trắng. Trong cùng phiên, dựng lại từ cùng ảnh chính và chế độ sẽ dùng kết quả đã xử lý. Nên chọn ảnh một người rõ ràng; ảnh nhiều người hiện chưa có bước chọn riêng một người.

Cài lần đầu: `powershell -ExecutionPolicy Bypass -File scripts/setup-birefnet.ps1`. Môi trường Python riêng ở `.runtime/birefnet-venv`; trọng số/code chính thức tại `.runtime/birefnet-model`, revision `e2bf8e4460fc8fa32bba5ea4d94b3233d367b0e4` của `ZhengPeng7/BiRefNet` (MIT). PyTorch 2.6.0 + CUDA 12.4 / torchvision 0.21.0, transformers 4.48.3. Có thể đặt `TINIX_BIREFNET_PYTHON` trỏ tới Python khác tương thích. GPU không khả dụng sẽ báo lỗi, không âm thầm chuyển CPU hoặc U²-Net.

API `POST /api/tinix/cutout/birefnet` nhận một multipart `file` tối đa 40 MB, trả PNG có alpha ở kích thước nguồn sau xoay EXIF. Giữ RGB nguồn, chỉ dự đoán alpha ở 1024 px rồi nội suy lên kích thước gốc. Cache tại `service/static/cutouts` theo SHA-256 ảnh + revision + thông số; một GPU job tại một thời điểm, tác vụ khác nhận 409 để thử lại. Worker đọc trọng số hoàn toàn offline. Ảnh cache/thiết kế đã lưu vẫn dùng được sau restart. Kiểm tra API/cache/lỗi và phục hồi: `node scripts/tinix-birefnet-test.cjs` trên app đang chạy (mặc định cổng 7009, đổi bằng `TINIX_APP_URL`).

Nút **Xuất JPG để in** lưu thiết kế rồi xuất trang hiện tại với ảnh đầy đủ, JPEG chất lượng 100/4:4:4, nền được ghép kín và mật độ DPI của trang. Mẫu mặc định 3543 × 2362 px / 300 DPI, tương ứng khoảng 30 × 20 cm. Nút này xuất ảnh hoàn thiện đơn lẻ; để sản xuất cắt dán hãy dùng Xuất bộ JPG theo hướng dẫn ở trên. Không xuất PDF, SVG đường cắt hoặc file hướng dẫn riêng trong luồng này. Những định dạng của editor thông thường vẫn được giữ.

Kiểm tra: `npm run v-build-hard`, `npm run tinix:test`. Kiểm tra trọn luồng với ba ảnh local có sẵn: `$env:TINIX_APP_URL='http://127.0.0.1:7009'; node scripts/tinix-collage-smoke.cjs` (cần app chạy, tạo một thiết kế mẫu để duyệt và lưu JPG vào `.runtime/collage-print.jpg`). Chưa xác minh trên máy in/cắt giấy vật lý.

## Sử dụng

Chọn một ảnh trên canvas, mở panel bên phải, mục **Hiệu ứng ảnh**.

- Chọn kiểu Gốc, Trắng đen, Nền mờ hoặc Nền trắng đen mờ; sau đó chỉnh riêng độ mờ, sáng, tương phản, bão hòa.
- Điều chỉnh độ dày/màu viền, bóng, hạt ảnh và vân giấy. Độ trong suốt vẫn nằm trong phần thiết lập ảnh.
- **Đặt lại hiệu ứng** giữ nguyên ảnh, vị trí và cách cắt.
- **Áp dụng cho tất cả ảnh trên trang** sao chép hiệu ứng sang mọi lớp ảnh đang hiển thị, bao gồm nền liên kết.
- **Tạo nền từ ảnh** thêm một lớp phủ kín trang ở dưới cùng, mặc định làm mờ. Khung chính được đánh dấu là khung nhận ảnh; nền không được tính là khung bổ sung.
- Với ảnh nền đã có (ví dụ nhập PSD), chọn lớp đó rồi chọn **Dùng ảnh từ khung** để gắn với khung chính, không cần tạo thêm nền.
- Kéo trực tiếp vùng nền đang lộ ra để căn ảnh bên trong khung nền; giữ Shift khi kéo để di chuyển cả khung. Chỉ chiều có phần ảnh dư mới kéo được; muốn dịch chuyển thêm, vào Cắt ảnh và tăng zoom.
- Chọn nền trong danh sách lớp để chỉnh hiệu ứng/cách căn riêng, chọn khung chính khác hoặc **Tách liên kết ảnh**. Khi tách, nền giữ ảnh hiện tại.

Một mẫu như Be Yourself dùng một khung chính và một nền liên kết: người dùng chỉ cần một ảnh. Thay ảnh chính cập nhật nền tự động; xóa ảnh chính sẽ xóa nền đi kèm. Nhân đôi khung chính sẽ nhân đôi nền và gắn nền mới với khung mới.

## Dữ liệu và xuất ảnh

`effects` lưu trên từng lớp ảnh; các mẫu cũ dùng mặc định không có hiệu ứng. `linkedPhotoId` trỏ đến UUID của khung chính trong cùng trang. Khi áp dụng mẫu hoặc nhân đôi, liên kết được đổi sang UUID mới. Nền có liên kết không tham gia đếm khung, ghép ảnh tự động hoặc số lần sử dụng trong dải ảnh.

Ảnh gốc không bị chỉnh sửa. Editor và trang vẽ xuất PNG dùng cùng bộ lọc/viền/vân; mức mờ và viền tính theo pixel của trang nên không phụ thuộc zoom. Khi xuất PNG, cả khung và nền lấy ảnh gốc chất lượng đầy đủ. Các hiệu ứng không được bảo đảm là lớp chỉnh sửa Photoshop khi xuất PSD.

## Kiểm thử

`npm run tinix:test` bao gồm kiểm thử giá trị mặc định, đếm khung liên kết, thay nguồn, xuất nguồn gốc, đổi UUID và liên kết không hợp lệ. `npm run v-build-hard` kiểm tra TypeScript và build frontend.

## Căn ảnh và vai trò trong mẫu

Kéo khung ảnh là di chuyển khung (từ 2026-11-19; trước đó mặc định là kéo ảnh bên trong). Chỉnh ảnh bên trong: xem mục "Chế độ chỉnh ảnh trong khung" bên dưới. Thanh **Phóng ảnh** tăng khoảng căn chỉnh. **Căn giữa ảnh** giữ mức phóng hiện tại, **Vừa khung** đặt phóng 1× và căn giữa.

Trong chế độ **Sửa mẫu**, chọn vai trò **Ảnh chính**, **Nền liên kết**, hoặc **Ảnh trang trí**. Chọn Nền liên kết rồi chọn một khung chính để hoàn tất. App không cho đổi vai trò ảnh chính khi còn nền phụ thuộc; hãy đổi nguồn nền hoặc tách liên kết trước. Thanh trạng thái ở trên canvas hiển thị số khung nhận ảnh, nền liên kết và cảnh báo mẫu chưa có khung hoặc nguồn nền bị thiếu/ẩn.

Các mẫu minh họa dùng ảnh thư viện hiện có: Be Yourself (trắng đen/mờ), New (vân giấy, ảnh chồng lớp, băng dính), Unveiling (tông ấm, hạt và nền mờ). Tông ấm có thanh riêng trong Hiệu ứng ảnh.

## Chọn nhiều lớp và menu chuột phải

- Ctrl+kéo vùng chọn thay thế; Ctrl+Shift+kéo thêm vùng; Ctrl+bấm thêm/bớt một lớp. Lớp ẩn/khóa không tham gia.
- Chuột phải trên vùng chọn giữ nguyên các lớp đang chọn. Menu có sao chép/dán/nhân đôi, nhóm/bỏ nhóm, sắp lớp, căn chỉnh, phân bố đều, khóa/ẩn và xóa. Phân bố đều cần ít nhất 3 lớp.
- Menu danh sách lớp có hiện/mở khóa tất cả, chọn tất cả/đảo lựa chọn và xóa tất cả trong trang hiện tại. Xóa tất cả có hoàn tác/làm lại và không tác động trang khác.
- `npm run tinix:test-ui` kiểm tra tương tác bằng trình duyệt tự động trên app đang chạy, không dùng chuột hệ thống. Có thể đặt `TINIX_APP_URL` để đổi địa chỉ. Các fixture chỉ nằm trong bộ nhớ trình duyệt, không lưu vào dữ liệu người dùng.

## Hồ sơ kỹ thuật font trước khi AI chọn font

Vào **Quản lý font → Chuẩn hóa font**, hoặc chạy `npm run tinix:normalize-fonts` khi server đang mở. Cần Python có `fontTools` và hỗ trợ Brotli để đọc WOFF2. Tiến trình sao lưu SQLite trước khi cập nhật và ghi báo cáo trong `.runtime/font-normalize/`.

Hồ sơ `fonts.technical` phiên bản 1 được trích từ tệp: family/subfamily, weight, width, italic, các trục biến thiên, đơn vị em, cap-height/x-height khi tệp có cung cấp và các dải Unicode. Từng nguồn được tải thử qua FontFace trong trình duyệt. Bốn nguồn font bên ngoài được lưu bản xác minh cục bộ để editor và server dùng cùng tệp. Tên định danh, alias, nhóm, tag và nguồn tag không bị thay đổi; cờ tiếng Việt được tính lại khi hồ sơ xác minh thành công.

AI chỉ nhận font có hồ sơ hợp lệ và còn khớp URL, kích thước và thời gian sửa tệp. Khi thêm font hoặc thay tệp, hãy chuẩn hóa lại. Lọc ứng viên theo từng ký tự nội dung (NFC), không suy đoán ngôn ngữ chỉ từ tên font. Font thiếu metadata vẫn có thể chọn thủ công, nhưng không được AI tự chọn. Khi AI dùng font thay thế hoặc điều chỉnh về biến thể thực có sẵn, kết quả dựng ghi chú rõ; gợi ý chữ đánh dấu font thay thế.

Editor, đo chữ và trang xuất PNG dùng chung đăng ký FontFace với weight/style/stretch chính xác; font biến thiên khai báo dải weight/width. Không ưu tiên font cùng tên đã cài trên hệ điều hành. Nếu trang xuất không tải được font có URL được yêu cầu, xuất ảnh báo lỗi thay vì âm thầm chụp font dự phòng.

Kết quả chuẩn hóa tại thời điểm triển khai: 1.275 bản ghi, 1.274 xác minh đầy đủ và 1 metadata chưa đủ; sửa 5 cờ tiếng Việt thành tổng 283 font. Đây là chuẩn hóa đầu vào; chưa triển khai so sánh hình ảnh để tìm font giống mẫu. Hồ sơ kỹ thuật không xác minh độ giống mẫu hoặc độ chính xác của các tag phong cách.

## So khớp hình ảnh chữ khi dựng theo mẫu

Trong **Trợ lý AI → Dựng theo mẫu**, chọn ảnh tham chiếu và bấm **Phân tích mẫu**. Tùy chọn **Tự so khớp ảnh chữ sau phân tích** được bật mặc định. Có thể tắt để phân tích bố cục trước rồi dùng **Tìm font gần mẫu** trên từng khối, hoặc **So khớp các khối chưa khóa**.

Mỗi khối chữ dùng 2–3 lượt AI có ghi lịch sử/chi phí: phân tích ảnh vùng chữ; sau đó so sánh ảnh mẫu với bảng chữ được render bằng tệp font đã chuẩn hóa. Kho được lọc theo độ phủ ký tự của cả nội dung gốc và nội dung mới. Nhóm/tag/tên nghi ngờ chỉ ưu tiên thứ tự, không còn giới hạn 36 font. Toàn bộ font hợp lệ được render theo từng lô nhỏ, dùng biến thể thật và thử các mức độ đậm của font biến thiên. So hình dáng nét chữ trên vùng mực đã bỏ khoảng trắng (hỗ trợ chữ sáng trên nền tối), tỉ lệ và mật độ nét để giữ 10 họ gần nhất; bổ sung lựa chọn theo metadata đến tối đa 14 họ đưa vào bảng AI so sánh. Mỗi họ chỉ chiếm một vị trí, tránh biến thể của cùng font lấn hết bảng. AI chỉ được trả nhãn ứng viên hợp lệ, không được tạo tên font mới.

Kết quả hiển thị ảnh vùng chữ gốc, 3–5 lựa chọn gần nhất nếu có, ảnh render, lý do và độ tin cậy do AI đánh giá. Đây không phải xác suất thống kê hoặc cam kết đúng font gốc. App chỉ tự áp dụng khi AI đạt từ 65%, điểm nét chữ đủ phù hợp, xếp hạng có khoảng cách rõ và các lượt đánh giá thống nhất. Khi có bất đồng hoặc bằng chứng yếu, giữ font hiện tại để người dùng chọn. Mức tin cậy AI cao không bỏ qua bước này. Nếu nhà cung cấp lỗi, giữ nguyên font hiện tại và hiện lỗi ngay tại khối chữ.

**Giữ font đã chọn** khóa lựa chọn của một khối trong phiên dựng; so khớp lại sẽ bỏ qua nó. Phân tích lại cùng ảnh giữ khóa khi nội dung và vai trò khối khớp. Chọn ảnh tham chiếu mới xóa kết quả cũ. Các preview so sánh dùng chữ đọc từ ảnh mẫu; chữ mới trong thiết kế vẫn được giữ nguyên.

Khi dựng, đo lại bằng font đã chọn và giới hạn chiều rộng khối chữ theo trang để tránh cắt chữ sau đổi font. Kết quả là lớp chữ sửa được, lưu và xuất PNG qua cùng cơ chế nạp biến thể font đã chuẩn hóa.

Kiểm thử: `npm run tinix:test` kiểm tra crop, danh sách hợp lệ, độ phủ ký tự, render thực qua Chromium và payload so sánh với nhà cung cấp giả. `npm run tinix:test-font-ui` dùng app đang chạy để kiểm tra auto/chọn tay, mức tin cậy thấp, khóa qua phân tích lại, lỗi nhà cung cấp và dựng chữ trong trang; không gọi AI trả phí và không lưu fixture vào dữ liệu người dùng. Đã kiểm thử riêng bằng nhà cung cấp thật với vùng chữ Be Yourself, lưu/mở lại và xuất PNG.

## Chỉnh vùng chữ trước so khớp và đo chất lượng

Trong mỗi khối ở **Dựng theo mẫu**, mở **Chỉnh vùng chữ và nội dung mẫu**. Kéo trên ảnh để chọn lại vùng, hoặc nhập X/Y/W/H theo phần trăm. Vùng chọn được chặn trong ảnh và hỗ trợ kéo từ mọi hướng. Thay đổi vùng không thay đổi vị trí/bố cục khối chữ của thiết kế; chỉ thay dữ liệu gửi so khớp. Các kết quả so sánh cũ bị xóa để không áp dụng nhầm.

**Chữ trong ảnh mẫu** cho phép sửa chữ OCR sai, xuống dòng như mẫu; để trống nếu muốn AI tự đọc. Đây là nội dung dùng render ứng viên, tách biệt với nội dung mới trong thiết kế. **Khôi phục vùng chữ ban đầu** trả về bbox AI phân tích ban đầu và bỏ phần sửa chữ mẫu. Khi khóa font, vùng và chữ mẫu cũng khóa; phân tích lại khối cùng nội dung/vai trò giữ các điều chỉnh đã khóa.

Đánh giá định lượng có thể chạy lại:

1. `npm run tinix:font-quality-fixtures`: tạo 10 ảnh chữ sạch từ font đã biết, gồm serif/sans/script/display và tiếng Việt, lưu manifest/ảnh trong `.runtime/font-quality/`.
2. `npm run tinix:font-quality -- --live --manifest .runtime/font-quality/cases.json`: gọi AI thật, có tính chi phí; lưu kết quả, ID công việc, danh sách font, Top 1/Top 3, font gốc vào shortlist và bảng render. Dùng `--resume` để không gọi lại ca đã có kết quả.

Top 3 được tính theo ID họ font khác nhau; biến thể cùng họ không chiếm nhiều vị trí. Sai ID dù hình dáng gần vẫn tính sai. Bộ đo này dùng ảnh render sạch và biết trước font, không đại diện mọi ảnh chụp, chữ méo, chữ hiệu ứng hoặc font không có trong kho. Mức tin cậy của AI chưa được hiệu chỉnh thống kê. So sánh với ứng viên đầu shortlist chỉ là mốc metadata của thuật toán hiện tại, không phải đo đầy đủ phiên bản dựng cũ.

Kiểm thử app `npm run tinix:test-font-ui` đã bao gồm vùng chọn kéo ngược, sửa chữ mẫu tách khỏi chữ thiết kế, chặn biên, khôi phục, vô hiệu hóa kết quả cũ, khóa và dựng chữ không bị cắt.

### Kết quả đo ban đầu (2026-11-15)

Đã chạy 10 ca qua nhà cung cấp AI thật: Top 1 đúng ID font = 1/10; Top 3 theo họ font khác nhau = 1/10; font gốc vào shortlist 4/10 và bảng render 1/10. Mốc ứng viên đầu shortlist dùng metadata đạt 0/10; không được diễn giải đây là cải thiện có ý nghĩa thống kê. Một số font khác có nét gần, nhưng không tính là đúng font gốc.

Điểm yếu chính là lọc theo tag/nhóm và tỉ lệ trước khi render, thường bỏ font đúng quá sớm. Kết quả hiện tại chưa đủ để coi độ tin cậy AI cao là đã xác định đúng font. Đây là mốc trước cải tiến shortlist; kết quả chạy lại cùng manifest được ghi bên dưới.

Báo cáo, kết quả JSON, ID lượt AI và trang so sánh nằm tại `.runtime/font-quality/REPORT.md`, `results.json`, `summary.json`, `review.html`. Ảnh và dữ liệu thử không đưa vào Git; công cụ tạo fixture và chạy đo được lưu trong repository để tái lập.

### Shortlist theo hình dáng nét chữ (2026-11-15)

Đã bỏ việc loại sớm theo nhóm/tag và tỉ lệ khối thô. Thuật toán `shape-scan-v2` đo mọi font đủ ký tự trước khi thu hẹp bảng so sánh; metadata là đường bổ sung để giảm lệ thuộc phép đo ảnh. Đo ảnh cục bộ không thay quyết định cuối của AI và không đồng nghĩa đã xác nhận đúng font. Với chữ nghiêng, nền phức tạp, khoảng cách chữ hoặc vùng cắt chưa chính xác, người dùng vẫn nên chỉnh vùng và xem các lựa chọn.

Để so sánh mà không ghi đè mốc cũ, đặt `TINIX_QUALITY_OUT=.runtime/font-quality-v2` rồi chạy bộ đo với manifest cũ. Sau khi có kết quả, `node scripts/tinix-font-quality.cjs --report-only --manifest .runtime/font-quality/cases.json --baseline .runtime/font-quality` tạo lại báo cáo và bảng trước/sau, không gọi AI. `--report-only` cũng bổ sung số biến thể đã đo và vị trí font gốc trong xếp hạng hình học từ các kết quả đã lưu. Không tạo lại fixture khi muốn so sánh cùng bộ ảnh.

Đã chạy lại đúng 10 ảnh/vùng chữ cũ bằng nhà cung cấp thật: thành công 10/10, không lỗi. Top 1 tăng từ **1/10 lên 7/10**, Top 3 từ **1/10 lên 9/10**. Font gốc còn trong pool từ 4/10 lên 10/10; được đưa vào bảng AI so sánh từ 1/10 lên 10/10. Xếp hình học cục bộ đặt font gốc đầu tiên 10/10 trên bộ ảnh sạch này. AI vẫn xếp Playfair Display thứ ba, Lora thứ tư và Bebas Neue thứ hai, nên không coi shortlist tốt là quyết định cuối đã hoàn hảo. Không suy rộng kết quả 10 ca sang mọi ảnh thực tế.

Trung vị thời gian 55 giây/ca, bao gồm render kho và hai lượt AI; mở rộng độ phủ có chi phí thời gian. Báo cáo so sánh và JSON ở `.runtime/font-quality-v2/REPORT.md`, `results.json`, `summary.json`, từng `case-N-match.json`; giữ nguyên baseline `.runtime/font-quality/`.

Xác minh: 14/14 nhóm kiểm thử offline đạt, kiểm thử tương tác font/crop/khóa/lỗi nhà cung cấp đạt, frontend build và service TypeScript đạt. Kiểm thử riêng trên app dùng ảnh Montserrat đã biết, gọi so khớp thật, chọn Montserrat 700, dựng, lưu/mở lại thiết kế QA số 17 và xuất PNG thành công (`.runtime/font-shortlist-export.png`). Phân tích bố cục trong ca QA này dùng fixture một khối chữ để kiểm tra riêng so khớp font; API so khớp và xuất ảnh chạy thật. Không ghi đè thiết kế người dùng.

## Xếp hạng font kết hợp và so sánh chi tiết

Sau bảng so sánh rộng, lấy tối đa 5 ứng viên từ ba font đầu theo hình dáng và ba font đầu theo AI. Thử các mức độ đậm lân cận của font biến thiên, kiểu nghiêng nếu tệp thực sự hỗ trợ và khoảng cách chữ từ −2 đến 4 px ở cỡ đo 72 px. Chỉ giữ thay đổi làm điểm nét gần hơn. Khoảng cách chữ được quy đổi theo phần trăm cỡ chữ để dựng, lưu và xuất nhất quán.

Lượt AI thứ ba so toàn văn và các ký tự phóng lớn (chỉ lấy ký tự có trong mẫu), chú ý chân chữ, đầu nét, hình dáng và dấu tiếng Việt. Nếu chỉ có một ứng viên thì bỏ qua lượt này. **Xem so sánh chi tiết ký tự** mở bảng render; nhãn trên bảng có tên font đối chiếu. Mỗi lựa chọn hiển thị thứ hạng theo nét, AI và chi tiết; dấu “–” nghĩa là font không được lượt đó xếp hạng.

Xếp hạng cuối kết hợp thứ hạng hình dáng và hai lượt AI. Trọng số hình dáng giảm khi sai khác ảnh lớn; đây là heuristic, không phải xác suất đúng font gốc. Khi có bất đồng, AI tin cậy thấp, nét không khớp hoặc hai ứng viên quá sát, app yêu cầu duyệt và không tự thay font. Chọn tay vẫn áp dụng được; **Giữ font đã chọn** cũng giữ khoảng cách chữ khi phân tích lại.

### Bộ kiểm chứng mở rộng

`npm run tinix:font-quality-expanded` tạo riêng 12 ca khó và manifest gộp 22 ca, không ghi đè 10 ca cũ. Có 6 ca phát triển và 6 ca holdout được cố định trước triển khai. Điều kiện gồm nền tối, gradient, tiếng Việt, nhiều dòng, giãn chữ, kiểu nghiêng thật và JPEG chất lượng thấp. Đây là ảnh tổng hợp có font gốc xác định, chưa phải dữ liệu ảnh chụp thực tế; các lượt đo gửi đúng nội dung chữ mẫu đã xác nhận để kiểm tra chọn font, không đo độ chính xác OCR. Công cụ từ chối tạo lại khi manifest đã tồn tại.

Dùng `TINIX_QUALITY_OUT` để tách mốc trước/sau; `--resume` chạy lại ca lỗi và bỏ qua ca đã thành công. Bộ đo kiểm tra nội dung, font, vùng chữ và hash ảnh khi tiếp tục. `--report-only --baseline <thư mục kết quả cũ>` tạo báo cáo trên các ca thực sự trùng nhau, tách development/holdout/regression và điều kiện ảnh; không gọi AI. Báo cáo ghi thêm số ca cho tự áp dụng và số ca đúng trong nhóm đó để tránh tăng tự động hóa bằng cách che giấu bất đồng.

### Kết quả xếp hạng kết hợp (2026-11-15)

Đã chạy 22/22 ca qua nhà cung cấp AI thật, không lỗi. Giữ nguyên 10 ca cũ, bổ sung 12 ca khó cố định trước triển khai; không chỉnh trọng số theo kết quả holdout.

|Nhóm|Chọn đúng đầu tiên trước|Sau|
|---|---:|---:|
|10 ca hồi quy|7/10|10/10|
|6 ca phát triển|5/6|6/6|
|6 ca kiểm chứng|1/6|6/6|

Tổng: Top 1 và Top 3 đều 22/22; font gốc trong bảng so sánh 22/22. Có 8 ca được phép tự áp dụng, 8 ca đúng; 14 ca yêu cầu duyệt. Đây là cờ đủ điều kiện của thuật toán khi chạy API, không phải số lần người dùng bấm xác nhận. Trung vị 69 giây/ca (gồm ba lượt AI), so với mốc v2 khoảng 55 giây trên bộ 10 ca cũ; các thời gian này còn phụ thuộc độ trễ nhà cung cấp.

Kết quả là trên ảnh tổng hợp có font gốc xác định và chữ mẫu đã xác nhận; chưa chứng minh độ chính xác 100% trên ảnh chụp, chữ hiệu ứng hoặc font ngoài kho. Mức tin cậy AI và điểm kết hợp chưa phải xác suất thống kê. Các font gần giống nhưng khác ID vẫn tính sai.

Báo cáo so sánh 12 ca mới: `.runtime/font-quality-v3/REPORT.md`; dữ liệu/ID lượt gọi: `results.json`, `summary.json`, từng `case-N-match.json`; trang xem ảnh: `review.html`. Mốc 10 ca cũ được giữ tại `.runtime/font-quality-v2/`, mốc 12 ca mới tại `.runtime/font-quality-expanded-baseline/`; manifest gộp tại `.runtime/font-quality-expanded/all-cases.json`.

Đã kiểm thử giao diện: giữ font khi AI tin cậy cao nhưng bất đồng; mở bảng chi tiết và tên font đối chiếu; chọn tay/khóa; vùng cắt; lỗi nhà cung cấp; dựng không cắt chữ. 14/14 nhóm kiểm thử offline, TypeScript service và build frontend đều đạt. Kiểm thử trên app gọi so khớp thật cho Playfair Display, dựng/lưu/mở lại thiết kế QA số 18 và xuất PNG tiếng Việt. Kiểm thử Raleway dùng lại kết quả AI thật đã lưu (không gọi lại nhà cung cấp), dựng/lưu/mở lại thiết kế QA số 19 và xác nhận giữ độ giãn chữ 1.3888888889%; xuất PNG thành công. Phân tích bố cục trong hai ca QA dùng fixture một khối chữ để kiểm tra riêng luồng font.

Ảnh xuất: `.runtime/font-v3-main-export.png` và `.runtime/font-v3-tracking-export.png`. Server chính phục vụ tại `http://127.0.0.1:7001`; server QA cổng 7002 được tắt sau khi hoàn tất đo.


## Duyệt font trên ảnh mẫu thực tế (2026-11-16)

Trong **Trợ lý AI → Dựng theo mẫu**, sau khi tìm font cho một khối, bấm **Duyệt và chỉnh font**. Màn hình mới đặt ảnh vùng chữ cạnh chữ render cùng nội dung mẫu; chuyển ứng viên bằng nút Trước/Sau hoặc phím ←/→ khi không nhập liệu. Có phóng xem 100/150/200%, độ đậm, kiểu nghiêng và giãn chữ (%). Font tĩnh chỉ dùng độ đậm/kiểu có thật; font biến thiên được chỉnh trong giới hạn hồ sơ. Preview tải tệp font thật; nếu tải lỗi, không cho xác nhận bằng font dự phòng.

Các thay đổi trong màn hình này là bản nháp: **Hủy** không đổi font, không ghi lịch sử. Chọn **Gần mẫu** hoặc **Chấp nhận được**, rồi **Xác nhận và dùng font** để áp dụng font/độ đậm/kiểu nghiêng/giãn chữ. Chọn **Chưa đạt** chỉ lưu nhận xét, giữ font hiện tại. Điều này ghi nhận mức gần giống do người duyệt xác nhận, không xác minh font gốc. Khóa font ngăn thay đổi thông số; vẫn có thể mở xem đối chiếu.

Lịch sử lưu tối đa 100 vùng trong localStorage của trình duyệt/cổng app đang dùng, không đồng bộ sang máy khác. Khóa SHA-256 bao gồm ảnh, vùng cắt, chữ mẫu và chữ thiết kế để tránh dùng nhầm đánh giá. Mở lại cùng vùng cho thấy lần duyệt trước; chọn font thủ công khác hoặc thay vùng xóa trạng thái xác nhận trên khối, không xóa lịch sử. **Xuất lịch sử duyệt** tải JSON gồm thông số và ghi chú, không nhúng ảnh tham chiếu. Nếu trình duyệt không lưu được lịch sử, hiện lỗi và không báo xác nhận thành công.

### Bộ ca ảnh thực tế và báo cáo duyệt

`npm run tinix:font-real-cases` lấy bốn ảnh poster người dùng đã gửi (Be Yourself, Tomorrow, New, Unveiling), đóng băng 22 vùng chữ vào `.runtime/font-real/cases.json`, sao chép ảnh tham chiếu, lưu hash, vùng cắt và chữ chép tay. `crops.html` giúp rà soát các vùng. Script từ chối ghi đè manifest đã tồn tại; ảnh và kết quả trong `.runtime/` không đưa vào Git. Chỉ lấy ảnh tham chiếu có sẵn, không thay bằng ảnh dựng tổng hợp.

`npm run tinix:font-real-quality -- --live` gọi API AI thật cho từng vùng; tự bỏ qua ca đã thành công và chạy lại ca lỗi khi chạy tiếp. Mỗi ca có chữ mẫu được xác nhận để đo so khớp font, không phải đo OCR. Ảnh/nội dung/vùng/nhãn ground truth thay đổi thì bộ đo từ chối dùng lại kết quả cũ. Có thể đặt `TINIX_APP_URL`, `TINIX_REAL_CASES_OUT`, `TINIX_REAL_QUALITY_OUT` hoặc truyền `--manifest` để chọn nơi chạy và nơi lưu.

Font gốc của bốn ảnh chưa được xác minh: các ca mang `groundTruth.kind=unknown`. Báo cáo không tính chúng thành đúng/sai Top 1/Top 3; chỉ tính độ chính xác trên ca có `groundTruth.kind=verified` và `fontId` xác minh riêng. Lỗi/không đọc được vùng vẫn hiện trong báo cáo, không bị loại âm thầm. Nhiều vùng cùng một poster không phải nhiều nguồn dữ liệu độc lập.

Kết quả nằm tại `.runtime/font-real-results/REPORT.md`, `summary.json`, `results.json`, từng `*-match.json` và `review.html`. Trang `review.html` đặt ảnh mẫu cạnh từng bản render, cho chọn font, mức gần giống và ghi chú, rồi xuất JSON. Dùng `npm run tinix:font-real-quality -- --report-only --reviews <file.json>` để nhập đánh giá và tạo lại báo cáo mà không gọi AI. Chỉ nhận đánh giá khớp mã ca/chữ ký và font trong danh sách. Có thể nhập lịch sử xuất từ app khi ảnh, bbox, chữ mẫu và chữ thiết kế trùng chính xác ca đo. Duyệt độ gần giống luôn tách khỏi nhãn font gốc; chưa duyệt thì ghi rõ chờ duyệt.

Kiểm thử bổ sung: `npm run tinix:test-font-review-ui` kiểm tra bản nháp/hủy, lưu/chọn ứng viên, lịch sử, nhận xét chưa đạt, tải font lỗi, điều khiển font tĩnh và dựng không cắt chữ. Bộ offline kiểm tra giới hạn kiểu font, khóa định danh vùng/nội dung, lịch sử tối đa 100 mục, dữ liệu lưu hỏng, tách font gốc/đánh giá gần giống và phát hiện manifest thay đổi.


Kiểm tra toàn luồng duyệt trên app bằng kết quả AI thật đã lưu của vùng THURSDAY: chọn Montserrat, chỉnh độ đậm 500 và giãn chữ 3%, xác nhận, dựng một khối chữ, lưu/mở lại và xuất PNG. Phân tích bố cục được cố định một khối để kiểm tra riêng font; không giả lập xuất PNG. Nhận xét do tự động hóa QA tạo ra không được nhập vào nhãn đánh giá con người của bộ ảnh thực tế. Công cụ tái lập: `npm run tinix:test-font-review-app` (cần các artifact ảnh thật/kết quả đã có); đầu ra tại `.runtime/font-review-app/`, gồm `review.png`, `export.png`, `design-id.txt` và bản ghi QA.

Kiểm tra bổ sung đã đạt: điều hướng bằng bàn phím, xuất JSON không nhúng ảnh, lỗi localStorage không xác nhận giả, và cửa sổ hẹp 700 px. `scripts/tinix-selftest/font-real-report-ui.cjs` kiểm tra chọn mức gần giống và tải JSON từ trang báo cáo offline, không gọi nhà cung cấp.


### Kết quả bộ ảnh thực tế và xác minh cuối

Đã chạy AI thật cho đủ **22/22 vùng chữ**, không còn ca lỗi. Font gốc đã xác minh: **0**; Top 1/Top 3 để `null`, không đưa ra tỷ lệ đúng font. Đánh giá con người đã nhập: **0**; **22 ca chờ duyệt mức gần giống**. Các lỗi fetch do cổng chính khởi động lại trong lúc chạy đã được chạy lại trên cổng QA riêng; kết quả cuối giữ đủ ca, không loại ca khó khỏi mẫu. Bộ ảnh thật đã cho thấy nhiều lựa chọn đầu khác phong cách mẫu, nên kết quả trên ảnh tổng hợp trước đây không được suy rộng thành độ chính xác ảnh thực tế. Bước cải thiện tách chữ/nền vẫn là công việc tiếp theo, chưa triển khai trong phạm vi này.

Xác minh cuối: build frontend đạt; TypeScript service đạt; **16/16 nhóm kiểm thử offline đạt**. Kiểm thử màn hình duyệt trên app chính đạt (hủy/xác nhận, tải font lỗi, bàn phím, lịch sử JSON, lỗi dung lượng lưu trữ, cửa sổ hẹp, vùng cắt, khóa và giữ font khi lỗi). Trang báo cáo offline cũng chọn/xuất được đánh giá JSON. Kiểm thử thực tế trên cổng 7001 dùng lại kết quả AI của mẫu THURSDAY, chọn Montserrat 500 với giãn chữ 3%, lưu/mở lại thiết kế QA **53**, giữ đúng thông số và xuất PNG thành công; artifact ở `.runtime/font-review-app/review.png`, `reopened.png`, `export.png`. Nhãn đánh giá do automation QA tạo không nhập vào bộ duyệt con người.

Server chính đã khởi động lại và xác minh `/` cùng `/design/list` trả HTTP 200. Cổng QA 7003 đã tắt. Kiểm tra toàn service cũng phát hiện tùy chọn `maxFiles` không được multiparty hỗ trợ trong phần tách nền đang phát triển song song; bỏ tùy chọn đó, giữ kiểm tra đúng một tệp và giới hạn dung lượng vốn có.


## Tách chữ phục vụ đo font (2026-11-16)

`font-extract.ts` trừ nền sáng/tối cục bộ bằng trung bình vùng lân cận, tạo mặt nạ chữ đen trên trắng. Không xóa thành phần nhỏ để giữ dấu và nét rời. Mặt nạ này được đưa trực tiếp vào `fontShape` thay cho ảnh crop gốc; toàn bộ lượt scan và tinh chỉnh ứng viên dùng cùng mô tả tham chiếu đã tách. Ảnh gốc vẫn dùng cho AI đối chiếu; không thay đổi ảnh người dùng.

API trả `processedPreview`, `shapeQuality` và thông tin `extraction` (phương pháp, tỷ lệ mực, biến thiên viền, vùng sử dụng được). Mở phần xem chữ sau xử lý tương phản để kiểm tra mất nét/dấu. Biến thiên nền mạnh, dưới bốn ký tự hoặc mặt nạ gần rỗng làm giảm trọng số hình dáng; khi chất lượng dưới 0.75 luôn yêu cầu duyệt, dù AI tin cậy cao. Đây là heuristic, không xác minh font gốc; nền ảnh có chi tiết vẫn có thể tạo mặt nạ sai.

Kiểm thử có nền gradient mô phỏng, hai cực sáng/tối, vùng trắng, hạ trọng số chất lượng thấp và chặn tự áp dụng. Kết quả bộ 22 ảnh thực tế mới được lưu riêng tại `.runtime/font-extract-results/`, giữ nguyên mốc `.runtime/font-real-results/`. Không có nhãn font gốc hoặc duyệt con người thì không tính độ chính xác Top 1/Top 3.


Lượt đo mới hoàn tất 22/22 ca, không lỗi; 13 vùng có chất lượng dưới 0.75. Không ca nào được tự áp dụng sau các kiểm tra bất đồng/chất lượng. Các ứng viên đầu vẫn có thể khác phong cách, nên chưa chứng minh tăng độ chính xác. Báo cáo đối chiếu `.runtime/font-extract-results/COMPARISON.md` ghi ứng viên trước/sau, chất lượng và trọng số hình dáng. Không có ground truth hoặc đánh giá người dùng thì Top 1/Top 3 vẫn null. Bộ đo không tự sinh nhãn duyệt con người.

Kiểm thử tách nền, hai cực sáng/tối, vùng trắng và giảm trọng số đã đạt; 16/16 nhóm hồi quy, build frontend và TypeScript service đạt. Kiểm thử app dùng kết quả mới của THURSDAY đã xác nhận có preview xử lý, duyệt Montserrat 500/giãn 3%, lưu/mở lại và xuất PNG tại `.runtime/font-extract-app/export.png`. Bố cục một khối dùng fixture để kiểm tra riêng luồng font; dữ liệu so khớp là kết quả API thật đã lưu.

[TINIX] Bé yêu v4: TemplateLibrary sinh cụm tên từng chữ qua shared/scrapbook-name.mjs khi tạo đơn; tự chia hai hàng, giữ trường tên nguồn, cập nhật liên kết khi đổi ID. CLI instantiate dùng cùng hàm. Kiểm thử: scripts/tinix-scrapbook-name-test.mjs; xuất thử đơn 209/210. Chưa kiểm thử toàn bộ thao tác tạo đơn qua giao diện với chủ thể mới.


[TINIX] Bé yêu v4 phiên bản 2 giới hạn vùng tên cách sticker máy ảnh; mặc định viền chủ thể mới 0 mm. Kiểm thử giao diện và xuất đơn 215 qua scripts/tinix-baby-v4-ui-test.cjs và tinix-production-pilot.cjs.


## Sửa mép và vá mảnh cắt

- Chọn lớp ảnh rồi mở **Xóa nền → Sửa mép và vá ảnh** để xem ảnh gốc và mảnh cắt song song. Bấm để đặt điểm góc, bấm và kéo để tạo tay nắm Bézier. Có thể kéo lại điểm và tay nắm. Đường bao cho phép khôi phục pixel gốc hoặc xóa vùng. Công cụ vá lấy pixel từ vùng còn nguyên trên mảnh hiện tại, dịch theo hai điểm đã chọn và chỉ dán trong đường bao. Có thể hoàn tác một vùng vừa áp dụng. Kết quả áp dụng vào luồng tạo viền trắng sẵn có khi tách ảnh trên canvas.
- Trong bảng **Lớp → Kiểm mép mảnh cắt**, xem các lớp ảnh và SVG có độ trong suốt trên nền sáng/tối ở kích thước lớp trên trang. Bảng đánh dấu nội dung cách mép tệp dưới 2 px, đốm alpha nhỏ tách rời và lỗi đọc. Cảnh báo cần xem bằng mắt vì các dấu trang trí có thể rời nhau có chủ ý.
- Trong **Lớp → Mở cặp ảnh để sửa mép**, chọn ảnh gốc và PNG đã tách có cùng kích thước, cùng vị trí nội dung. Công cụ mở trình sửa trực tiếp và tải PNG đã sửa khi áp dụng. Hai ảnh đầu vào được đọc tại máy và không chạy lại model tách nền.
- Trong **Lớp → Kiểm mép mảnh cắt → Sửa mảnh này**, áp dụng kết quả ngay vào lớp PNG, giữ vị trí và kích thước. Có thể xóa hoặc vá trực tiếp, hoặc thêm ảnh gốc cùng kích thước đã căn để khôi phục. Mở lại mảnh và chọn đường đã lưu để kéo điểm Bézier, đổi thao tác hoặc xóa đường. Lưu tệp bản thiết kế để giữ ảnh nguồn và các đường sửa trong bản nháp.
- Hai chức năng xử lý canvas trong trình duyệt, dùng tài nguyên sẵn có. Cọ của trình chỉnh cũ chỉ lưu mặt nạ, vì vậy ảnh đã áp dụng công cụ vá sẽ mở lại trong trình sửa đường cong để giữ nguyên màu vùng vá.

## Dựng mẫu cắt dán từ ảnh tham chiếu (2026-11-16)

- Mở **Dựng theo ảnh mẫu** trên thanh canvas, chọn ảnh rồi kéo **Khoanh vùng** ngay trên ảnh phủ. Chọn lớp trên canvas hoặc bảng Lớp, sau đó bấm **Gắn với lớp đang chọn**. Chọn vùng trong danh sách để mở lại lớp đã gắn. Lớp phủ có thể bật/tắt và đổi độ trong suốt, xuyên chuột ngoài lúc khoanh vùng. Ảnh được căn giữa theo tỷ lệ gốc; vùng lưu bằng tọa độ tương đối. Tệp bản nháp `.tinix.zip` giữ ảnh mẫu và liên kết theo từng trang. Khi mở lại, bật lớp phủ để căn tiếp. Ảnh mẫu xử lý cục bộ, tối đa 2.200 px cạnh dài sau khi thu nhỏ và chỉ hiện trong editor.
- **Tạo lớp từ vùng**: tạo khung bo góc có viền giấy và ảnh giữ chỗ, hoặc mở vùng đã căn trong hộp tách sticker và chuyển nét chữ sang SVG. Sau khi áp dụng, lớp mới gắn với vùng, giữ tọa độ theo phép căn của ảnh phủ. Khung giữ chỗ không đưa ảnh tham chiếu vào lớp ảnh. Sticker dùng bộ tách nền đang chọn và viền giấy nhúng trong PNG. Nhãn dùng nét SVG trên một miếng giấy liền. Thao tác ảnh tham chiếu và công cụ dựng vùng nằm trong `ReferenceGuide.vue`.

- **Lớp → Chuyển nét chữ sang SVG** thực hiện quy tắc 4.21 trong editor. Chọn PNG/JPEG/WebP đã cắt sát chữ, lấy màu mực trong lòng nét và màu giấy ngay cạnh chữ, rồi bấm **Dựng nét**. Giảm **Độ phủ tối thiểu** nếu nét còn mỏng. Tăng **Chi tiết nhỏ nhất** để lọc đốm và xem lại dấu tiếng Việt. PNG mặt nạ tùy chọn dùng alpha cùng kích thước ảnh để giới hạn vùng tách khi chữ sát trang trí khác. Xem trước rồi tải SVG hoặc thêm lớp SVG đổi màu được vào trang. Ảnh nguồn xử lý cục bộ trong trình duyệt. Lớp SVG lưu đường nét, còn nội dung chữ dùng lớp văn bản nếu cần gõ sửa.

Theo quy tắc 5.6, chạy `node scripts/tinix-cli.mjs drafts check-edges --input draft.json` trước khi render trang. Lệnh đọc từng lớp ảnh/SVG, raster hóa ở kích thước lớp, rồi đếm điểm ảnh có alpha > 8 trong dải 2 px ở bốn cạnh. Nhóm, nền và ảnh giữ chỗ được bỏ qua. Ảnh theo URL được tải từ app localhost.

- `ALPHA_NEAR_EDGE`: xem số điểm ở từng cạnh. Dáng khung hoặc mảnh chủ ý sát cạnh có thể báo mà vẫn đúng.
- `PNG_PROVENANCE_REVIEW`: draft chưa phân biệt PNG dựng mới với PNG tách từ ảnh ghép, nên lệnh liệt kê thận trọng mọi PNG trong suốt. Ưu tiên soi PNG tách từ ảnh ghép để phát hiện viền đứt hoặc nền cũ bám.
- `EMPTY_ASSET` / `ASSET_UNCHECKED`: mảnh trống hoặc không đọc được. Danh sách `review` là danh sách cần xem, không phải lỗi tiến trình. Lệnh kiểm alpha tài nguyên độc lập; mask, xoay và chồng lớp cần xem trên render toàn trang. Mã CLI ở `scripts/tinix-cli.mjs`, bộ kiểm ở `scripts/lib/draft-edges.mjs`.

Lệnh CLI dựng **bản nháp** mẫu cắt dán từ một ảnh chụp trang scrapbook thật: `reference grid`, `drafts from-reference`, `reference compare`. Không gọi AI trả phí. Cần app đang chạy (tải font, tách nền BiRefNet). Mã ở `scripts/lib/reference-build.mjs` và `scripts/lib/text-measure.mjs`; ví dụ spec ở `scripts/examples/smile-darling.spec.json` (chỉ có toạ độ và chữ, không có ảnh).

### Phân công người/tác tử và máy

Thử nghiệm cho thấy dò tự động "mù" không tách được các khung chồng lớp (thành phần màu trắng dính nhau, tỉ lệ lấp đầy 0,11–0,33). Vì vậy **vị trí, kích thước và góc xoay từng thành phần do người hoặc tác tử đọc từ ảnh** rồi ghi vào spec; máy làm phần đo đếm:

- cắt ảnh trong khung **đã duỗi thẳng** (khung xoay, ảnh bên trong vẫn thẳng);
- tách **sticker có họa tiết** bằng BiRefNet với lớp sửa mép khi cần theo quy tắc 4.22; nhãn `shape: "cutout"` lấy hình nét cọ từ mặt nạ tách nền rồi điền màu giấy;
- lấy màu nền, màu giấy khung (từ dải viền ngoài), màu nhãn, màu mực; dò các trái tim trắng làm nền;
- **tự khớp cỡ chữ**: đo "mực" chữ trong ảnh mẫu (ngưỡng Otsu), rồi đo font thật bằng Chromium của Puppeteer (cùng engine với bộ render, có kerning) để tìm cỡ chữ cho bề rộng mực bằng nhau; khung chữ luôn rộng hơn dòng dài nhất nên không xuống dòng; chữ nhiều dòng lấy `lineHeight` từ chiều cao mực mẫu; tâm mực trùng tâm mực trong ảnh mẫu.

### Quy trình

```text
node scripts/tinix-cli.mjs reference grid --input ref.png --output ref-grid.png            # lưới toạ độ (px ảnh gốc) để đọc vị trí
# viết spec.json (xem bên dưới), rồi:
node scripts/tinix-cli.mjs drafts from-reference --reference ref.png --spec spec.json --output draft.json --photos placeholder
node scripts/tinix-cli.mjs drafts validate --input draft.json
node scripts/tinix-cli.mjs drafts check-edges --input draft.json
node scripts/tinix-cli.mjs drafts render --input draft.json --output render.png
node scripts/tinix-cli.mjs reference compare --reference ref.png --draft draft.json --spec spec.json --output cmp.png
node scripts/tinix-cli.mjs templates save-collage --input draft.json --name "Tên mẫu"      # khi đã hài lòng
```

Tài nguyên ghi vào `service/static/collage/<name>/`. Mặc định `--photos placeholder`: khung ảnh dùng ảnh giữ chỗ trung tính, **không nhúng ảnh người của ảnh mẫu vào mẫu**. `--photos reference` chỉ để đo độ khớp (ảnh trong khung lấy từ ảnh mẫu). `reference compare` in MAE (0–255) và SSIM (1 = giống hệt) toàn trang và theo từng phần tử, kèm ảnh cạnh nhau (mẫu | render | bản đồ lệch).

Với ảnh ghép, ưu tiên BiRefNet cho mảnh nhiều nhánh, lá hoặc cánh hoa. Có thể dùng U²-Net cho mảnh đơn giản khi BiRefNet đang bận, rồi kiểm tra đủ chi tiết trước khi ghép. Trong phép thử ba mảnh của mẫu #68, U²-Net giữ được cụm lì xì, nhưng làm mất phần lớn cành đào và một bông hoa ở cụm bánh chưng. Khi đã có PNG cắt, mở lại đường sửa đã lưu từ bảng **Kiểm mép mảnh cắt** để tránh tách lại.

Để đối chiếu theo lớp và loại vùng giữ chỗ, chạy `node scripts/tinix-cli.mjs reference compare --reference ref.png --draft draft.json --output cmp.png`. Có thể thêm `--spec spec.json` để lấy điểm theo các vùng của spec. Lệnh dùng trang render hiện tại của app để lấy alpha từng lớp cùng bản render, không tạo thiết kế hay mẫu trong thư viện. Báo cáo JSON ghi tên, ID, số pixel, MAE và SSIM theo lớp. Màu xám trên bản đồ là vùng khung ảnh bị loại khỏi cả hai chỉ số. Viền giấy và sticker phủ lên khung vẫn được tính ở phần nhìn thấy. Điểm lớp đo vùng có pixel của lớp đó trên bản render. Hãy xem thêm ảnh đối chiếu để phát hiện chi tiết bị thiếu hoặc nằm ngoài vùng này.

### Spec

`name` (slug), `title`, `canvas.width` (mặc định 2400; chiều cao theo tỉ lệ ảnh mẫu), `background` (`color: "auto"`, `hearts: true`) và `elements` theo thứ tự lớp từ dưới lên:

| `type` | trường chính |
|---|---|
| `frame` | `center [x,y]`, `size [w,h]`, `rotate` (độ, dương = thuận chiều kim đồng hồ), `photos [{name, offset, size}]`, `paper` (`auto` hoặc `#rrggbb`) |
| `photo` | `center`, `size`, `rotate`, `mask` (`cloud`, `circle`, `ellipse`, `rounded`) |
| `label` | `center`, `size`, `rotate`, `shape` (`rect`, `ribbon` + `notch`, `cutout`), `color`, `text`, `font` (tên trong kho font), `textInk [x0,y0,x1,y1]` (vùng chứa chữ để đo mực), `textColor`, `fontSize` (bỏ trống để tự khớp), `letterSpacing`, `lineHeight` |
| `sticker` | `box [x0,y0,x1,y1]`; `keep` (`cutout` = tách nền BiRefNet, mặc định; `box` = giữ nguyên vùng chữ nhật, dùng khi tách nền cắt hụt); `mask` (với `keep: box`) |

`background.pattern: "reference"` lấy hoa văn nền (giấy hoa văn, họa tiết) từ chính ảnh mẫu: xóa vùng các phần tử (nới 10 px) rồi vá lỗ bằng đẩy-kéo (mịn, không tái tạo họa tiết trong lỗ vì chỗ đó bị phần tử che); bỏ qua dò trái tim. Đo trên mẫu Luna (ảnh giữ chỗ): MAE 45,7 → 38,8, SSIM 0,517 → 0,572; mẫu Smile: MAE 58,1 → 54,4, SSIM 0,519 → 0,553. Nền nhúng thành tệp `background.jpg` — chỉ vùng không có phần tử mới giữ nội dung ảnh mẫu; khung xoay có hộp bao rộng hơn khung nên vùng thừa bị vá mịn. Viền ngoài của ảnh mẫu (khung hộp, tường) cũng bị chép vào nền nếu nằm trong ảnh.

Toạ độ trong spec là **pixel của ảnh tham chiếu**. Spec sai hoặc font không có trong kho báo lỗi rõ (kèm gợi ý tên font gần giống) và không ghi tệp đầu ra.

### Kết quả trên trang "Smile, Darling" và các điều đã học

So với bản dựng thủ công bằng script, trên cùng ảnh mẫu (`--photos reference`): MAE 26,5 so với 28,5; sticker SSIM 0,82–0,87; "SAY CHEESE" 0,48 so với 0,39; chữ không còn tràn hay gãy dòng. Điểm yếu còn lại:

- **Toạ độ khung do người ước lượng**: hai khung ảnh lớn còn SSIM 0,52–0,54 (viền lệch vài pixel). Đã thử bước tự tinh chỉnh khung bằng leo đồi trên độ tương phản viền giấy: **làm kết quả tệ hơn** (SSIM toàn trang 0,652 → 0,599) nên đã gỡ bỏ. Dùng `reference compare` và bản đồ lệch để sửa spec bằng tay.
- **Font**: kho chỉ có `Amatic SC` bản mảnh nên "SMILE, DARLING" mảnh và cao hơn mẫu khi khớp theo bề rộng.
- **Nền**: chỉ dò được ~29 trái tim trong ~50 (tim bé hoặc bị khung che); tim bị che được vẽ trọn dưới khung nên không lộ.
- **SSIM phạt nặng chữ lệch vài pixel** (vùng chữ 0,23–0,48 dù nhìn bằng mắt khá gần); xem thêm ảnh cạnh nhau.
- Biểu tượng nhỏ trong nhãn (máy ảnh trên nhãn hồng) không tự giữ (nhãn `cutout` chỉ lấy hình dạng và màu): thêm một phần tử `sticker` với `keep: "box"` bao quanh biểu tượng, đặt SAU nhãn trong `elements`. Trên mẫu Smile: SSIM vùng nhãn 0,306 → 0,492 (biểu tượng 0,995).
- Màu giấy khung (`paper: auto`): giấy trắng/nhạt lấy các điểm sáng ít màu trong dải viền; nếu các điểm đó chiếm < 60% dải (viền kraft/màu) thì lấy trung vị mọi điểm trong dải. Trước đây khung kraft bị ra hồng vì chỉ lấy vài điểm sáng.
- Bóng đổ `effects.shadow` của ứng dụng vẽ theo **hình chữ nhật** của lớp, nên chỉ đặt cho lớp chữ nhật thật (giấy khung, nhãn `rect`); ruy băng đuôi én, nhãn `cutout` và ảnh có mặt nạ không có bóng, nếu không sẽ lộ khối vuông.
- **`textInk` phải sát chữ**: nếu vùng này bao cả viền giấy hoặc nền tối, chiều cao mực bị thổi phồng và chữ nhiều dòng bị giãn dòng quá thưa (nhãn "Lời nhắn": 1,67 → 1,14 sau khi thu hẹp). Công cụ cảnh báo khi `lineHeight` đo được > 1,5.
- **Ảnh mẫu thứ hai ("Luna", khung ảnh bé, `scripts/examples/luna-frame.spec.json`)**: MAE toàn trang 57,2 → 45,7 sau các sửa dưới đây (ảnh giữ chỗ nên MAE cao là bình thường). Phát hiện: (1) nền là giấy hoa văn (dứa trên nền xanh ngọc) nên "auto" từng ra nâu đen vì chỉ lấy điểm tối → nay lấy trung vị khi điểm tối chỉ là viền/bóng (ra xanh xám, gần màu thật); **hoa văn nền vẫn chưa được tái tạo**; (2) BiRefNet cắt hụt sticker mềm/nhiều lớp (số "110", mây chữ bút lông) → thêm `keep: "box"` (+ `mask`); (3) khung viền kraft (nâu) bị lấy màu giấy ra hồng vì dải viền ăn vào ảnh bên trong; (4) chữ trắng trên nhãn màu hoạt động khi đặt `textColor`. Thứ tự lớp trong spec quyết định sticker nào đè nhãn nào.
- **`reference nudge` (tự dịch tâm khung theo gradient) đã thử lần hai và KHÔNG hiệu quả — không đưa vào.** Cách làm: so gradient bản dựng `--photos reference` với ảnh mẫu, tìm (dx, dy) có NCC cao nhất trong vùng phần tử, rồi dựng lại. Kết quả trên mẫu Luna: SSIM toàn trang 0,655 → 0,651, khung "trái dưới" 0,461 → 0,436, "sơ sinh" 0,569 → 0,561 (NCC tăng nhưng chất lượng thật không tăng). Hai nguyên nhân: (1) ở chế độ `--photos reference` ảnh trong khung được cắt từ đúng vị trí khung trong ảnh mẫu, nên nội dung luôn "tự khớp" bất kể khung lệch bao nhiêu; chỉ viền giấy mới mang thông tin; (2) viền giấy bị gradient của ảnh lân cận và khung xoay kéo lệch. Cùng kết luận với thử nghiệm leo đồi theo độ tương phản viền trước đó. Muốn bớt việc đọc toạ độ bằng tay thì hướng còn lại là nhờ AI nhìn ảnh đề xuất spec đầu tiên (tốn phí API), không phải khớp ảnh thuần.
- Đo chữ bằng Chromium cần trang cùng nguồn gốc với máy chủ Tinix (trang `about:blank` bị chặn tải font: `NetworkError`).

Kiểm thử offline `scripts/tinix-reference-build-test.mjs` (trong `npm run tinix:test`) dùng ảnh tổng hợp có đáp án biết trước, bộ tách nền và bộ đo chữ giả: duỗi thẳng khung xoay 10° (đo hướng gradient chủ đạo, có phép đối chứng không duỗi), đếm trái tim, màu giấy/nền/mực, vị trí sticker, cỡ chữ tự khớp và khung chữ không tràn, ảnh giữ chỗ, so sánh, kiểm tra spec. Phần Chromium, BiRefNet và font thật không chạy trong CI.

## Dựng trang scrapbook từ ảnh thật bằng SVG (2026-11-17)

`scripts/tinix-build-moments.mjs` dựng một trang scrapbook 30×20 cm (2400×1600 px, 203,2 DPI) từ 5 ảnh trong thư viện (mã `--photos`), **không dùng pixel nào của ảnh mẫu**: mọi đồ họa vẽ bằng SVG/thuật toán, chữ dùng font thật (Pacifico, Patrick Hand). `--placeholders` dựng bản ảnh giữ chỗ để lưu thành mẫu. Kết quả là bản nháp `{global, layers}`; lưu bằng `designs create` hoặc `templates save-collage`.

Những điều đã học (đừng làm lại):
- **Mask của app kéo giãn theo khung** (`-webkit-mask-size: 100% 100%`), nên tạo SVG mask đúng tỉ lệ từng khung. Khung giấy phía sau (vòm, bo tròn) là ảnh PNG cùng hình dạng + viền trắng (nở ra bằng `stroke-width` nét trắng) + bóng nướng sẵn. `effects.shadow` vẽ theo hình chữ nhật nên không dùng cho hình bất kỳ.
- **Khung răng cưa (tem thư, lượn sóng) đẹp nhưng khó cắt tay** → dùng cạnh thẳng, góc bo.
- **Ảnh chính tách nền + viền trắng ôm dáng người**: tách bằng BiRefNet (`/api/tinix/cutout/birefnet`), kết quả lưu vào `service/static/collage/moments-a/cutout-<id>.png` nên lần dựng sau không gọi lại. Viền = nở alpha bằng blur + threshold, rồi làm mịn; thêm một đường viền xanh khói mảnh ngoài viền trắng vì viền trắng trên nền kem gần như vô hình. Độ dày hiện tại: trắng 20 px (~2,5 mm), xanh +5 px.
- **`sharp` chạy blur/threshold/linear theo thứ tự cố định bên trong**: gọi lặp `blur(...).threshold(...).blur(...).threshold(...)` trong một chuỗi sẽ ghi đè nhau (viền không hề nở ra). Phải tách mỗi phép thành một bước (`toBuffer`) và ép về 1 kênh (`extractChannel(0)`), nếu không buffer bị đọc lệch (hộp mờ, vệt sọc quanh chủ thể).
- Bộ xuất của app báo `TEXT_OVERFLOW` khi chữ xuống dòng ngoài ý muốn: font viết tay rộng (Pacifico) cần khung rộng ~0,55×cỡ chữ×số ký tự.
- **Xếp mảnh cắt tiết kiệm giấy**: bộ xếp (`src/utils/tinix/collage-print.ts`) xếp theo HỘP của từng mảnh. Lớp ảnh có phần đệm trong suốt (chỗ chứa bóng/viền của sticker) làm hộp phình ra (ruy băng nhìn thấy 800×120 nhưng hộp 1204×524). Khai báo `printInset` (số px đệm mỗi cạnh) trên lớp ảnh để hộp cắt chỉ tính phần nhìn thấy; hộp nhóm (cụm khung ảnh) phải sát nội dung thật (khung + băng dính nhô ra), đừng nới tùy ý. Trên trang "Little Moments": 20 mảnh từ 2 tờ (độ phủ 86% và 55%) xuống 1 tờ (~84%). Bộ xếp cũng thử thêm 80 thứ tự xáo trộn (hạt giống cố định, kết quả lặp lại được). Đổi mã bộ xếp thì phải khởi động lại service 7001 (và build lại frontend, dùng chung file) mới có hiệu lực.

## Đường cắt laser (SVG) cho bộ JPG cắt dán (2026-11-18)

Hộp "Xuất bộ JPG cắt dán" có hai tùy chọn mới: **Thêm file SVG đường cắt cho máy laser** và **Dấu căn laser**. Mỗi tờ chi tiết cắt (`02_chi_tiet_cat_NN.jpg`) có thêm `02_duong_cat_NN.svg` trong gói ZIP. API: `GET /api/tinix/collage-print/:id/cut/:index?inset=mm` (mặc định lùi 0,3 mm). Mã: `service/src/tinix/cutPaths.ts` (module thuần), route trong `collagePrint.ts`, dấu căn (`MARK`, `markCorners`) trong `src/utils/tinix/collage-print.ts`, test `scripts/tinix-cut-paths-test.cjs`.

- **File SVG**: đơn vị mm, tỉ lệ 1:1 (`width`/`height` bằng mm + `viewBox` cùng hệ). Lớp `Cat` (đỏ) là đường cắt, lớp `Can` (xanh) là ba dấu chữ L ở góc trên-trái, trên-phải, dưới-trái (cách mép 3 mm, cánh dài 5 mm; đỉnh chữ L là điểm căn). Dấu căn cũng được in lên JPG, nằm trong vùng lề (cần lề >= 4 mm).
- **Kiểm khả năng cắt ở khổ in thật** trong hộp Xuất bộ JPG cắt dán. Bảng trong `PrintBundle.vue` dùng `cut-readiness.ts` đọc lớp `Cat` của chính SVG xuất, gắn contour vào cụm đã xếp tờ và báo kích thước mm, số mảnh giấy rời, lỗ nhỏ và mảnh có chỗ nối hẹp. Ngưỡng mặc định 2 mm, chỉnh từ 1–10 mm. Lỗ đo theo đường kính lọt lớn nhất, chỗ nối hẹp nhận diện khi co đường bao nửa ngưỡng làm tách hai vùng giấy. Chỉ đo hình học sau bước lọc nhiễu của bộ xuất. Thao tác này dùng quy trình lưu thiết kế để tạo bộ in hiện có. Cần cắt thử để kiểm chứng trên vật liệu.
- **Kiểm cụm cắt này** xuất hiện khi chọn một lớp thuộc cụm cắt nổi. Tên cụm trong bảng kiểm của bộ xuất cũng mở cùng công cụ. `CutPieceReview.vue` và `cut-piece-review.ts` cắt khung render quanh cụm, lấy alpha từ hai nền và dùng chung hàm dò đường cắt ở DPI của tài liệu. Có thể bật đường bao trên canvas, thấy lỗ và vị trí ước lượng của chỗ nối hẹp, kiểm phần hình thực tế có vượt mép và phần hình vượt hộp xếp. Lấp lỗ, nối hai điểm hoặc căn hộp của nhóm không xoay đều có bản xem trước riêng. Bản vá giấy nằm dưới hình in, được hoàn tác cùng thao tác áp dụng. Kiểm lại tất cả tờ xuất trước khi duyệt in.
- [TINIX] **Kiểm mép thành phẩm** đo các lớp gần mép trên bản bố cục dùng để xuất. `print-trim-review.ts` dựng vùng quanh từng lớp cùng các nhóm cha bằng một PNG nền trong suốt tại độ phân giải 1:1. `trim-edge-scan.ts` đo trực tiếp những điểm có alpha từ 50% và đổi độ tràn sang mm ở DPI thật. Bảng phân biệt hộp lớp vượt mép với hình in vượt mép và báo riêng lớp chưa đo được. Xác nhận chi tiết chủ ý chạm mép sẽ bị xóa khi bố cục hay thiết lập xuất thay đổi.
- [TINIX] Khi đổi kích thước lớp trên canvas cắt dán, `ResizeTrimWarning.vue` kiểm lớp đã đổi và các lớp con gần mép sau khi kích thước ổn định. Cảnh báo ghi tên lớp, mép và độ tràn tính theo mm, đồng thời đánh dấu mép trên canvas. Canvas và hộp xuất dùng chung phép đo alpha và bộ nhớ đệm theo dữ liệu dựng.
- [TINIX] Nút đưa cụm vào mép đo các lớp trong cụm, xem trước khung và khoảng dịch nhỏ nhất theo khoảng cách mm được chọn, kiểm lại tại vị trí mới trước khi áp dụng. Khoảng cách được làm tròn lên theo pixel in và áp dụng cho các mép đang tràn. Lệnh dịch được ghi vào lịch sử hoàn tác. Khi lớp không đo được hoặc cả cụm không vừa trang, ứng dụng báo lỗi và giữ nguyên bố cục.
- [TINIX] Bảng **Cần sửa** trên canvas nhận cảnh báo mép và đường cắt, đồng thời nhận ghi chú do người dựng phát hiện khi đối chiếu ảnh mẫu. Chọn một mục để mở lớp và vùng ảnh mẫu đã gắn. Kiểm lại theo lớp hoặc theo cụm dùng cùng bộ đo với công cụ tương ứng. Các mục được giữ trong phiên của trang đang chỉnh.
- [TINIX] Lớp phủ ảnh mẫu đánh số và viền vàng vùng chưa gắn lớp hoặc có liên kết tới lớp đã xóa. Số vùng ở thanh công cụ mở lớp phủ và chọn vùng đầu tiên. Bấm khung vàng hoặc dùng Enter hay Space khi đang tập trung vào khung để chọn vùng. Khi gắn xong, khung vàng biến mất và vùng chưa gắn kế tiếp được chọn theo số thứ tự, vòng về đầu nếu cần. Chọn lớp trước khi gắn vùng mới.
- [TINIX] **Shift+G** gắn vùng tham chiếu đang chọn với lớp đang chọn khi bảng **Dựng theo ảnh mẫu** mở. Nút và phím tắt dùng cùng thao tác hoàn tác.
- [TINIX] Vùng chưa gắn hiển thị tối đa ba lớp nhìn thấy gần nhất theo độ chồng khung, khoảng cách tâm và kích thước. Bấm gợi ý để chọn lớp, sau đó thực hiện thao tác gắn.
- [TINIX] Xếp hạng ưu tiên lớp chữ nếu vùng khoanh phủ phần lớn chữ và lớp giấy nằm dưới thuộc cùng nhãn. Vùng phủ gần trọn tờ giấy vẫn dùng điểm hình học cho lớp giấy.
- [TINIX] Gợi ý trên canvas hiện loại **Chữ** hoặc **Giấy** cạnh tên lớp để người dựng nhận ra lớp cần chọn khi vùng khoanh bao cả nhãn.
- [TINIX] Khi hai gợi ý cùng loại trở lên mang tên chung như **Giấy 1** và **Giấy 2**, hiển thị ảnh thu nhỏ cùng tỷ lệ để so kích thước và góc xoay.
- [TINIX] Rê chuột hoặc đưa tiêu điểm bàn phím tới gợi ý để hiện viền xanh quanh lớp tương ứng trên canvas. Chọn gợi ý bằng thao tác bấm.
- [TINIX] Một cặp gợi ý có cùng hình, kích thước và góc xoay hiện **Trên/Dưới** khi hai lớp nằm chủ yếu theo chiều dọc, hoặc **Trái/Phải** khi nằm chủ yếu theo chiều ngang.
- [TINIX] Nếu có ba gợi ý giống nhau và tách vị trí rõ trên trục chính, lớp ở giữa nhận nhãn **Giữa**.
- [TINIX] Khi trục chính không tách được ba lớp giống nhau, hiện nhãn hai trục nếu mỗi lớp nằm ở một góc riêng và cách đủ xa đường giữa.
- [TINIX] Khi đổi giữa nhãn một trục và hai trục, giữ chế độ trước trong dải 10% quanh ngưỡng khoảng cách để tránh đổi liên tục khi căn chỉnh.
- [TINIX] `export-render` với `trimAlpha: true` trả PNG trong suốt từ cùng trang `Draw`. Trình chỉnh sửa cắt dán chuẩn bị phiên Chrome khi mở bản nháp hoặc chọn lớp. Phiên được dùng lại giữa các lượt kiểm và tự đóng sau 60 giây rảnh. Luồng dựng đường cắt vẫn giữ phép đo qua hai nền.
- Kết quả đo mép lưu trong bộ nhớ của editor theo lớp, bố cục trang, nhóm cha, nguồn ảnh liên kết và ETag của tài nguyên cục bộ. Khi tạo lại bộ xem trước, chỉ dựng lại các lớp đã đổi hoặc chưa xác minh được nguồn hay kết quả. Bảng ghi số lớp dùng lại, số lượt dựng và thời gian kiểm mép. Xác nhận chủ ý và lượt kiểm SVG cả bộ vẫn thực hiện trên bản xuất mới.
- Bộ xuất dùng lại JPG và SVG theo từng tờ đã xếp nếu bố cục, DPI, bản dựng frontend và tài nguyên cục bộ vẫn khớp. SVG còn kiểm vị trí xếp, dấu căn và độ lùi đường cắt. `printArtifactCache.ts` giữ kết quả theo thiết kế trong RAM tối đa 30 phút và 96 MiB, bỏ qua tài nguyên chưa xác minh. Mỗi bộ xuất vẫn có đủ tệp JPG riêng để lưu bản khách duyệt. Bảng kiểm tính lại từ SVG của bộ hiện tại và hiển thị số tệp dùng lại cùng tổng thời gian.
- [TINIX] Khi yêu cầu JPG nhận HTTP 408 lúc còn chờ trong hàng đợi, tác vụ bị hủy và giải phóng lượt render dùng chung. Có thể gửi lại cùng tờ trong bộ xuất hiện tại. Kiểm thử `print-jpg-retry.ts` chạy qua route HTTP và hàng đợi thật với bộ render giả lập.
- **Giữ vị trí xếp nếu vẫn đủ tờ** dùng vị trí từ bộ xem trước hoàn thành gần nhất của cùng thiết kế và trang trong editor. `collage-print.ts` ưu tiên cụm giữ nguyên kích thước, sau đó giữ cụm đã đổi nếu còn vừa với lề và khoảng cách hiện tại. Nếu cách giữ vị trí cần thêm giấy, dùng phương án xếp mới. Bảng xem trước ghi số cụm giữ vị trí và số tờ cắt phải dựng lại. Bỏ chọn tùy chọn để xếp lại toàn bộ.
- Khi mảnh lớn lên và vướng vị trí cũ, bộ xếp ưu tiên tìm chỗ trống trên tờ cũ rồi thử sắp lại các cụm trong chính tờ đó. Các tờ khác giữ nguyên khi phương án này vừa lề, đủ khoảng cách và không tốn thêm tờ so với các cách xếp hiện có.
- Nếu tờ cũ không còn đủ chỗ, bộ xếp thử cùng một tờ khác. Phương án hai tờ được chọn khi tuân thủ lề và khoảng cách, giữ nguyên vị trí trên các tờ ngoài phạm vi thử và không tốn thêm giấy so với xếp mới. Trong các phương án đạt, ưu tiên ít tờ thay đổi rồi nhiều cụm giữ vị trí.
- **Cách dò**: dựng tờ cắt (bỏ dấu căn) hai lần trên nền trắng và nền đen → alpha = 255 − trung bình(trắng − đen) (không cần trình duyệt hỗ trợ nền trong suốt) → mặt nạ alpha >= 128 → trường khoảng cách có dấu (Felzenszwalb) làm mịn Gauss σ 1,2 px → marching squares tại mức = khoảng lùi → Douglas–Peucker 0,05 mm. Bóng nướng sẵn trong PNG có alpha thấp nên bị bỏ qua. Vòng nhỏ hơn 1,5 mm² bị coi là nhiễu.
- **"Giữa viền trắng"**: khoảng lùi tính theo từng mảnh bằng thuộc tính `cutInset` (px thiết kế) trên lớp ảnh; mảnh không khai báo dùng mặc định 0,3 mm. Script `tinix-build-moments.mjs` khai báo: ảnh chính tách nền = 5 px viền xanh + 10 px (nửa viền trắng 20 px), sticker = nửa bề dày viền trắng.
- **Quy trình LightBurn (không camera)**: nhập SVG (kích thước đúng 300×200 mm); Start From: User Origin, Job Origin: Top-Left; đưa tia laser (chế độ đỏ/công suất thấp) lên đỉnh chữ L trên-trái đã in, bấm Set Origin; bấm Frame để tia chạy theo khung và kiểm tra hai dấu còn lại; lệch thì xoay/xê dịch giấy. Lớp xanh đặt Output tắt. In JPG ở 100%, không co vừa trang. Chưa thử trên máy laser thật: cắt thử trên giấy rẻ và công suất thấp trước.

## Trang "báo chí cắt dán" và hiệu ứng vân giấy (2026-11-18)

`scripts/tinix-build-newspaper.mjs` dựng trang "The Daily Family" (30×20 cm): nền giấy báo, ảnh trong khung giấy trắng cắt tay (mép lệch, góc vát, băng dính) dùng ảnh GỐC kèm hiệu ứng đen trắng của app (`effects.grayscale`; chọn "Gốc" trong bảng hiệu ứng là về màu), tiêu đề ghép từ chữ cắt rời (mỗi chữ là một lớp chữ có `backgroundColor`), một ảnh chủ đạo tách nền giữ màu (dùng lại kết quả tách nền của `tinix-build-moments.mjs` ở `service/static/collage/moments-a/cutout-1713.png`; chạy script đó trước để có tệp này).

- **Vân giấy / hạt ảnh có sẵn của app**: đặt `layer.effects = { paper: 0–100, grain: 0–100 }` trên lớp ảnh. Lưu ý: `imageLayer()` trong `scripts/lib/reference-build.mjs` **bỏ qua** trường `effects` truyền vào (chỉ nhận `shadow`), phải gán `layer.effects` sau khi tạo lớp. Tương tự `effects.grayscale`/`border`: phải gán `layer.effects` sau khi tạo lớp. Đừng tạo sẵn ảnh đen trắng bằng sharp (bản đầu làm vậy nên chọn "Gốc" không về màu được).
- **Lỗi đã sửa**: lớp phủ vân giấy trong `ImageAppearance.vue` có `z-index:1` nên vẽ đè lên MỌI lớp phía sau (chữ đen (20,20,20) thành xám (~45–50)). Bỏ `z-index` để lớp phủ chỉ nằm trong lớp ảnh của nó. Phải build lại frontend (`npx vite build`, hoặc khởi động lại `tinix:prod`) mới thấy trong bản dựng.
- Khung ảnh cắt tay: `handCut()` sinh đa giác (bốn góc lệch, mỗi cạnh hai điểm gãy, tùy chọn vát một góc) dùng làm mask của ảnh và làm đường viền khung giấy trắng (nét `stroke` trắng + bóng nướng sẵn). Toàn đường thẳng nên dễ cắt tay; băng dính đặt ở chỗ trống, đừng để đè chữ.
- Chữ rộng (Playfair 700 ở cỡ lớn, câu trích dài) dễ báo `TEXT_OVERFLOW` vì khung chữ mặc định cao 1,6 lần cỡ chữ: đặt chiều cao khung đủ cho số dòng.

**Khung ảnh đa dạng (trang báo chí, cập nhật 2026-11-17):** vì dùng máy cắt nên không còn ràng buộc đường thẳng. `shapePath(kind,w,h)` trong `scripts/tinix-build-newspaper.mjs` trả path SVG kín (`ellipse`, `cloud`, `flower`, `heart`), dùng chung cho mask ảnh và khung giấy trắng (stroke dày). Thêm dáng mới: thêm một hàm bán kính theo góc (hoặc đường tham số) vào `shapePath`. Nên luôn đổi dáng khung giữa các ảnh trong một trang.

**Bố cục chồng lấn (trang báo chí, 2026-11-17):** khung ảnh lớn đè lên nhau và lên ảnh tách nền, thêm sticker (sao, tim) và nhãn (HAPPINESS, SMILE) để lấp chỗ trống như trang scrapbook thật. Thứ tự lớp = thứ tự dòng trong script (dòng sau nằm trên); `await slot(...)` đặt khung nằm dưới trước. Mỗi mảnh vẫn là mảnh `raised` riêng nên bộ xếp tờ cắt không bị ảnh hưởng bởi chồng lấn trên trang thành phẩm.

**Ảnh tách nền cỡ lớn (trang báo chí, 2026-11-17):** hàm `hero(name, photo, x, y, targetH)` tách nền (BiRefNet qua service 7001, cache ở `service/static/collage/moments-a/cutout-<mã ảnh>.png`) rồi viền trắng + bóng; ba ảnh chủ đạo cao 760–1000 px đè lên khung và `paperShape` (giấy hình hoa/tim màu). Khung ảnh thường chỉ dùng cho ảnh phụ (đám mây, elip). Cần service 7001 chạy khi dựng lần đầu với ảnh chưa có cache.

**Chữ dán die-cut (trang báo chí, 2026-11-17):** `dieText(...)` dùng hiệu ứng chữ gốc của app (`textEffects`): lớp 1 nét viền trắng dày + bóng tạo viền cắt ôm theo nét chữ, lớp 2 tô màu chữ. Các lớp hiệu ứng vẽ đè lên chữ gốc nên phải có lớp tô màu nằm trên cùng, nếu không viền trắng che mất chữ. Pacifico thiếu dấu nặng (ạ) nên tránh chữ có dấu nặng với font này.

**Xuất cắt trang báo chí (kiểm tra 2026-11-17):** chữ lớn in thẳng lên nền (tên báo, dòng số báo, chân trang…) phải đặt `printRole: 'base'` (tham số `base: true` của `text()`), nếu không bộ xếp coi là mảnh cắt rời và báo "không vừa khổ giấy". Chữ trên ô màu phải dùng `backgroundColor` của chính lớp chữ (một mảnh duy nhất), không vẽ ô riêng rồi đặt chữ lên. Bộ xuất cho 3 tờ cắt 30×20 cm không cảnh báo; SVG laser có đường cắt ôm đúng từng mảnh (đã chồng thử lên tờ cắt).

**Khung + ảnh là một mảnh (trang báo chí):** `slot()` gói khung giấy trắng và ảnh vào cùng một nhóm (`groupLayer`, cùng `printGroup`) nên bộ xếp tờ cắt coi là một mảnh duy nhất, ảnh in sẵn trên viền trắng. Trước đây khung và ảnh là hai lớp rời nên ra một mảnh giấy trắng trống và một mảnh ảnh riêng.

**Quy tắc thiết kế + bộ dựng dùng chung (2026-11-17):** các quy tắc rút ra từ trang báo chí nằm ở `DESIGN-RULES.md`; các hàm dựng (`slot`, `hero`, `dieText`, `paperShape`, `shapePath`, sticker...) được tách khỏi `scripts/tinix-build-newspaper.mjs` sang `scripts/lib/collage-kit.mjs` (`createCollageKit`) để mẫu mới dùng lại. Skill `.claude/skills/tinix-collage-design` chỉ trỏ tới file quy tắc.

**Kit mở rộng + mẫu "Little One" (2026-11-17):** `collage-kit.mjs` thêm khung/ảnh nghiêng (`rot` của `slot`/`hero`), `patternBackground`, `label` (ribbon/tag/torn/stitch), `themeSticker` (cake/camera/arrow), viền mực `edge` cho `dieText`. Mẫu thử `scripts/tinix-build-little-one.mjs` (nền pastel chấm, ảnh màu, 3 ảnh tách nền, chữ ONE ghép + Happy Days, 5 nhãn). Dựng: `node scripts/tinix-build-little-one.mjs --output FILE`. Xuất cắt không cảnh báo.

## Dựng theo ảnh mẫu bằng spec bố cục + ảnh chồng (2026-11-19)

Dùng khi cần trang giống ảnh mẫu (tranh minh họa có nhiều chồng lấn) mà **không** cắt pixel của ảnh mẫu. Ví dụ: `scripts/tinix-build-tet-svg.mjs` + `scripts/specs/tet-yeu-thuong.json`.

1. **Đo một lần thành spec JSON** (`ref`, `items[]`: `id`, `type`, `box:[x,y,w,h]` chưa xoay theo điểm ảnh ảnh mẫu, `rot`, `z`). Dùng `reference grid` để đọc tọa độ; vẽ khung bao của spec đè lên ảnh mẫu để kiểm phép đo **trước** khi dựng. Chiều xoay: dương = thuận chiều kim đồng hồ; đo cạnh trên/dưới của khung, đừng đoán.
2. **Script dựng đọc spec**, xếp lớp đúng `z`, gắn `specId` cho lớp chính của từng mục. Không viết cứng tọa độ trong code; sửa vị trí = sửa spec.
3. **Kiểm bằng máy, không bằng mắt**: `node scripts/tinix-cli.mjs reference check-layout --input DRAFT --spec SPEC` (vị trí, cỡ, góc, thứ tự lớp; mục `specCenterOnly`/`specSkip` chỉ so tâm hoặc bỏ qua) và `reference overlay --reference REF --render PNG --output OUT [--mode blend|diff]` để xem chồng mờ. Chữ: so bằng ảnh chồng vì hộp lớp chữ khác hộp nét chữ.
4. **Hình trang trí tự vẽ SVG** (nguồn không bản quyền): art vẽ theo tọa độ ảnh mẫu, co đều vào hộp spec (`decoBox`), chừa đệm cho viền trắng, **cắt theo mép trang** nếu chạm mép (tránh cảnh báo "vượt mép"). Lớp ảnh phải gán `rotate` dạng chuỗi `"Ndeg"`; truyền qua `place(..., {rotate})` bị bỏ qua.
5. **Nền giấy xé**: các mảng giấy `paper` z thấp vẽ chung một lớp nền in (viền gợn bằng điểm lệch ngẫu nhiên hạt giống cố định, vân giấy bằng `feTurbulence`, loang màu tần số thấp); mảng giấy z cao (đám kem sau chữ) là mảnh dán riêng.
6. Nhãn kiểu `cloud` (siêu elip có múi) trong `collage-kit` cho nhãn dạng mây.

## Thiết kế lưu thành tệp trên máy (.tinix.zip) — không quản lý đơn (2026-11-19)
Người dùng tự lưu mỗi thiết kế theo tên khách trong thư mục máy tính, nên bỏ luồng "Tạo đơn khách" và lưu CSDL.
- **Dùng mẫu**: tab Cắt dán → "Dùng mẫu này" mở thẳng mẫu lên canvas (`openTemplateOnCanvas`), hỏi nếu trang đang mở có thay đổi chưa lưu. Thay ảnh/chữ ngay trên canvas. Mẫu có "chủ thể tách nền" vẫn dùng tab "Cách cũ" (Sửa chủ thể trên trang).
- **Lưu về máy** (nút trên thanh, Ctrl+S, menu Tệp): `src/utils/tinix/design-file.ts` đóng gói `design.json` + mọi ảnh `/static/...` (trừ font) thành ZIP không nén (`zip.ts`). Chrome/Edge dùng File System Access: lần đầu hỏi nơi lưu, lần sau ghi đè đúng tệp; trình duyệt khác tải file xuống. Mở tệp: `unzip.ts` đọc ZIP, `POST /api/tinix/local-assets/missing` + `PUT /api/tinix/local-asset?path=` (`service/src/tinix/localDesign.ts`) ghi lại ảnh còn thiếu **đúng đường dẫn cũ** nên không cần sửa URL. Font không nằm trong tệp: mở xong báo font thiếu.
- "Thay đổi chưa lưu" so theo lịch sử hoàn tác (không so JSON: editor tự chuẩn hóa dữ liệu sau khi nạp). Bản nháp tự động mỗi 30 giây vào IndexedDB (`tinix-drafts`), hỏi khôi phục khi mở app; xóa khi lưu về máy.
- **Xuất ảnh không ghi CSDL**: `POST /api/tinix/export-render` (`collagePrint.ts`) nhận bố cục đang mở, dựng bằng Puppeteer qua job `exportJob` + `relaxed=1` (ảnh gốc, nhưng không chặn khi chữ tràn), trả PNG/JPG kèm DPI. Dùng cho Xuất JPG để in, Tải ảnh xuống (trang có mặt nạ/SVG), Xuất nhiều trang. Riêng "Xuất bộ JPG cắt dán" (PrintBundle) vẫn cần bản lưu CSDL (`saveToDb`).
- Ẩn nút "Đơn cắt dán" và "Bản khách đã duyệt" khỏi thanh trên (mã `CustomerOrders.vue`, `ApprovedPrints.vue` giữ nguyên). **Lưu ý**: "Xóa ảnh chưa dùng" chỉ giữ ảnh của thiết kế/mẫu trong CSDL, nên ảnh chỉ nằm trong tệp .tinix.zip có thể bị xóa; mở lại tệp sẽ ghi ảnh về.
- Sửa file gốc (đánh dấu `[TINIX]`): `HeaderOptions.vue`, `Index.vue`, `Folder.vue`, `service/src/utils/download-single.ts` (`relaxed=1`), `service/src/utils/timeout.ts`, `service/src/main.ts`.

## Phóng to / xoay ảnh trong khung ảnh (2026-11-19)
Khung ảnh `fit: 'cover'` trước chỉ kéo ảnh (cropX/cropY) và có thanh phóng 1–3×. Nay có thêm:
- (Cách lăn chuột ban đầu đã bỏ — xem mục "Chế độ chỉnh ảnh trong khung".)
- Panel "Căn ảnh và khung": thanh phóng tới 5×, thanh **Xoay ảnh** (−180°…180°), nút xoay trái/phải 90°, "Vừa khung" đặt lại cả xoay.
- Dữ liệu: trường `imgRotate` (độ) trên lớp ảnh; xoay quanh **tâm khung**, áp sau phép phóng quanh điểm căn nên `imgRotate = 0` giống hệt cách cũ. Khi xoay, ảnh được vẽ ở cỡ phủ khung (`RotatedCover.vue`) để phần ảnh thừa hiện ra, và mức phóng tự nâng tới mức đủ phủ khung (`coverMinZoom` trong `src/utils/tinix/photo-frame.ts`); căn sát mép ảnh khi đang xoay vẫn có thể lộ nền — dùng "Căn giữa ảnh". Kéo ảnh khi đã xoay đi theo con trỏ (`unrotateDelta`).
- Xuất ảnh (Chromium của service) dùng cùng thành phần nên khớp canvas. Chưa hỗ trợ: ảnh xem trước thẻ mẫu (`CollagePreviewNode`) và xuất PSD bỏ qua xoay/phóng ảnh trong khung (như vốn bỏ qua phóng).
- Sửa file gốc (`[TINIX]`): `wImage.vue`, `ImageSurface.vue`, `wImageSetting.ts`, `store/design/widget/index.ts`.

## Chế độ chỉnh ảnh trong khung (2026-11-19)
Lăn chuột khó dùng nên thay bằng tay nắm riêng của ảnh, tách hẳn khỏi tay nắm của khung:
- **Bình thường**: kéo khung = di chuyển khung (bỏ hai nút "Căn ảnh / Di chuyển khung"; trường `frameDragMode` còn trong dữ liệu cũ nhưng không dùng). Khung trong cụm: nhấp chọn cả cụm như trước.
- **Nhấp đúp** vào khung (hoặc nút "Chỉnh ảnh trong khung" trên panel) → `PhotoEditOverlay.vue` (gắn trong `designBoard/index.vue`, trên mọi lớp): khung đứng yên với viền đứt, cả tấm ảnh hiện mờ 40% kể cả phần ngoài khung, viền + 4 tay nắm **màu cam ở góc tấm ảnh**. Kéo ảnh = di chuyển, kéo góc = phóng/thu (giữ góc đối diện), kéo nút tròn dưới khung = xoay quanh tâm khung (Shift: bước 15°, tự hút về 0/90/180° trong 2°). Mũi tên dịch ảnh 1 px (Shift 10 px). Thanh nhỏ trên khung hiện mức phóng/góc và nút **Xong**.
- Thoát: nhấp trên canvas ngoài ảnh, Enter, Esc, "Xong", hoặc đổi đối tượng/trang. Khung trong cụm: thoát xong chọn lại cả cụm (kéo một khung con đang được chọn làm cụm nhảy sai chỗ — lỗi có sẵn của editor). Panel bên phải vẫn dùng được trong lúc chỉnh. Mỗi lần kéo là một bước hoàn tác.
- Không cho lộ nền khung: không xoay → điểm căn kẹp trong 0–100%; đã xoay → kéo/thu bị chặn ở vị trí cuối còn phủ kín (`coversFrame`), còn xoay/kéo thanh phóng thì phóng thêm **quanh tâm khung** tới mức nhỏ nhất đủ phủ (`liftToCover`, tìm nhị phân). Phóng quanh điểm căn không đủ khi điểm căn ở mép ảnh (0/100%) — trước đó xoay ở trạng thái này nhảy thẳng lên 3–5×.
- Hình học (`photo-frame.ts`): ảnh đã phóng, chưa xoay có góc trên-trái `x = cropX·(w − z·sw)` (`imageRect`), nghịch đảo là `cropForTopLeft`; con trỏ → hệ khung (bỏ xoay khung quanh tâm phần tử trên màn hình) → hệ ảnh (bỏ `imgRotate` quanh tâm khung).
- Sửa file gốc (`[TINIX]`): `Moveable.vue` (dragStart: chỉ chặn kéo khung khi đang chỉnh ảnh), `designBoard/index.vue` (gắn overlay), `wImage.vue` (nhấp đúp; bỏ lăn chuột và kéo-để-căn).
- Chưa làm: khung lật (`flip`) — overlay không lật theo, kéo ảnh sẽ ngược chiều.

## Gọn nút Lưu/Xuất (2026-11-19)
Thanh trên chỉ còn **Lưu** (ra tệp `.tinix.zip`, Ctrl+S; cạnh ô tên có chỉ báo "Đã lưu / ● Chưa lưu" lấy từ `isDirty()` — `savedSignature` nay là `ref`) và **Xuất**. Bỏ các nút Tải ảnh xuống / Xuất JPG để in / Xuất nhiều trang / Xuất PSD / Xuất bộ JPG cắt dán và mục "Thước & đường gióng" trong menu Tệp (thước đã có trên thanh thước của canvas).
- `src/views/components/ExportDialog.vue`: hộp thoại Xuất duy nhất. Định dạng JPG để in (mặc định, nhớ lựa chọn lần trước ở `localStorage['tinix-export-prefs']`) · PNG · PSD · Bộ tờ in cắt dán (chỉ trang cắt dán; đóng hộp thoại rồi mở `PrintBundle` qua `ref.open()`). Trang: đang mở hoặc chọn nhiều (gói ZIP). Chất lượng: đủ độ phân giải / 50%. PNG một trang 100% vẫn dùng đường nhanh `HeaderOptions.download()`. JPG qua `renderPageOnServer(…,'jpg')` (chất lượng 100, 4:4:4) rồi thu nhỏ bằng canvas nếu chọn 50%.
- Sửa file gốc (`[TINIX]`): `views/Index.vue`, `views/components/HeaderOptions.vue`, `views/components/Folder.vue`, `PrintBundle.vue` (bỏ nút riêng, thêm `defineExpose({open})`).

## Dự án = thiết kế + ảnh của khách (2026-11-19)
Menu **Tệp** dùng ngôn ngữ dự án: Dự án mới… · Mở dự án… · Mở gần đây · Lưu dự án · Lưu thành bản khác… · Lưu đè mẫu / Lưu thành mẫu mới · Xuất… (xem "Gom lệnh lưu mẫu vào menu Tệp"). "Dự án mới" vẫn mở tab mới với trang trắng; tên dự án là ô tên ở thanh trên (gợi ý tên khách), cũng là tên tệp `.tinix.zip` khi lưu.
- **Ảnh theo dự án**: `src/utils/tinix/project.ts` (`project.paths` = đường dẫn ảnh gốc `/static/photos/…`; `stripScope`). Dải ảnh có hai chế độ **Ảnh dự án (n)** (mặc định) / **Kho chung (m)**. Ảnh thuộc dự án khi: tải lên lúc dự án đang mở (kể cả ảnh trùng đã có trong kho), đang nằm trên canvas, hoặc "Thêm vào dự án" từ kho chung. Mở dự án/mẫu mới ⇒ `resetProject()` (dải ảnh trống, có nút "Mở kho chung"). Kho ảnh (bảng `user_images`) vẫn dùng chung; ảnh ★ và sticker/chất liệu dùng chung mọi dự án.
- **Tệp .tinix.zip phiên bản 2**: `design.json` có thêm `project.photos` (url/web/thumb/hash/kích thước/tên/ngày chụp) và `assets/static/photos/…` gồm **cả ảnh chưa dùng** (original + web + thumb). Tệp phiên bản 1 vẫn mở được (ảnh trên canvas trở thành ảnh dự án).
- Mở tệp: ghi lại ảnh thiếu (`PUT /api/tinix/local-asset`) rồi `POST /api/tinix/photos/import` (`importPhoto` trong `service/src/tinix/photos/core.ts`: chỉ nhận `/static/photos/<tên>.<đuôi ảnh>`, tệp phải tồn tại, không tạo trùng theo hash/đường dẫn) để ảnh hiện lại trong dải ảnh trên máy khác.
- **Gần đây**: handle tệp (File System Access) lưu ở IndexedDB `tinix-recent` (tối đa 8); mở lại hỏi cấp quyền; tệp đã bị xóa/di chuyển ⇒ báo và gỡ khỏi danh sách. Bản nháp tự động (`tinix-drafts`) lưu thêm `paths`.
- Chưa làm: tùy chọn "bỏ ảnh chưa dùng khi lưu" (tệp dự án chứa mọi ảnh khách đã nhập, có thể nặng); danh sách ảnh dự án không tự đồng bộ giữa hai tab đang mở cùng lúc.

## Gộp tab "Mẫu" và "Cắt dán" (2026-11-18)
- Chỉ gộp ở giao diện; hai bảng DB (`templates`, `collage_templates`) giữ nguyên. Tab "Cắt dán" đã bỏ khỏi `WidgetClassifyList.ts`.
- `TempListWrap.vue` [TINIX]: thanh lọc loại (Tất cả / Cắt dán / Thiết kế thường); mẫu cắt dán (`TemplateLibrary`, tải một lần) xếp trước lưới mẫu thường (phân trang). Mẫu cắt dán không có nhóm/số ảnh nên ẩn khi đang lọc theo nhóm hoặc số ảnh. Ô tìm kiếm của tab Mẫu lọc cả hai (`TemplateLibrary` nhận prop `search`).
- Trên trang cắt dán (`dPage.collage`), đầu tab Mẫu hiện `PrintGroups` (Cụm in và cắt nổi).
- Thẻ mẫu cắt dán có nhãn "Cắt dán"; menu ⋯ thêm **Đổi tên / danh mục** (`PATCH /api/tinix/collage-templates/:id`, không tạo phiên bản) và **Xóa mẫu** (`DELETE …/:id`, xóa cả `collage_template_versions`).

## Nhóm chủ đề dùng chung cho mẫu thường và mẫu cắt dán (2026-11-18)
- **Loại** (Cắt dán / Thường) là thuộc tính cố định, chọn ở thanh lọc loại (nhớ lựa chọn trong `localStorage` `tinix.templateType`). **Nhóm chủ đề** (`template_categories` type 0) dùng chung cho cả hai loại.
- `service/src/tinix/collageGroups.ts` (`ensureCollageSchema`, gọi trong `migrate.ts` và trước mỗi truy vấn): bảng `collage_template_group_links`, cột `collage_templates.photo_slots` (số lớp ảnh `slot`), `used_at` ở cả `templates` và `collage_templates`, `template_categories.hidden`. Lần đầu tạo bảng liên kết: danh mục cũ `collage_templates.category` được chuyển thành nhóm cùng tên (tạo nhóm nếu chưa có, so tên bằng `groupKey`). Cột `category` vẫn giữ; mẫu mới lưu kèm `category` (CLI) tự gắn nhóm cùng tên.
- Số đếm: `design/template/categories` và `design/template/photo-counts` nhận `kind` = all | collage | normal (mặc định `normal`, trang quản trị không đổi). `templateGroups.ts` [TINIX]: cộng số mẫu cắt dán, `groupUsage`/`deleteGroupDetach` tính cả liên kết mẫu cắt dán.
- Nhóm ẩn: menu ⋯ của nhóm → Ẩn nhóm (`POST /api/tinix/template-categories/:id/hidden`). Mẫu chỉ thuộc nhóm ẩn không hiện và không được đếm ở "Tất cả" (`visibleCondition`, thêm vào `baseConditions` của `db/templates.ts` [TINIX]); vẫn xem được khi chọn đúng nhóm. Thanh nhóm có nút "Xem nhóm ẩn (n)".
- Dùng gần đây: `POST /api/tinix/template-used {kind,id}` khi bấm dùng mẫu; danh sách mẫu thường `ORDER BY used_at DESC, id DESC` (`db/templates.ts` [TINIX]), mẫu cắt dán `used_at, updated_at`.
- Thẻ mẫu cắt dán: dòng phụ hiện tên nhóm; menu ⋯ có **Nhóm…** (`PUT …/:id/groups`), **Lịch sử phiên bản…** (`GET …/:id/versions`, mở phiên bản cũ lên trang, không sửa ngược), **Đổi tên…** (chỉ tên).
- (2026-11-18) Thẻ mẫu cắt dán trình bày giống mẫu thường: chỉ ảnh xem trước (xếp cột kiểu masonry), bấm ảnh để dùng, nhãn "Cắt dán" và "n ảnh", menu ⋯ hiện khi rê chuột; bỏ nút "Dùng mẫu này" và dòng tên/phiên bản (xem trong tooltip). `PrintGroups.vue` [TINIX] mặc định thu gọn, bấm tiêu đề (kèm số cụm) để mở; thu gọn lại thì bỏ chọn cụm và tắt "nền sạch".

## Bỏ liên kết "Mã nguồn" ở thanh trái (2026-11-18)
- Gỡ liên kết GitHub "Mã nguồn" dưới thanh trái trong `widgetPanel.vue` [TINIX] và CSS `.github` đi kèm. Các liên kết khác tới repo gốc (trong `Helper.vue`, `Moveable.vue`) giữ nguyên.

## Bỏ tab "Của tôi" (2026-11-18)
- Đã gỡ mục `Của tôi` (`user-wrap`) khỏi `WidgetClassifyList.ts` [TINIX]; thanh trái còn Mẫu, Chất liệu, Chữ, Ảnh, Công cụ. Lý do: tab con "Tài nguyên" chỉ là lời nhắc về dải ảnh; "Thiết kế của tôi" là chỗ lưu thứ ba (DB) trong khi thiết kế lưu bằng tệp `.tinix.zip` + danh sách dự án gần đây.
- Giữ nguyên `UserWrap.vue`, API thiết kế và bảng `designs` (dữ liệu cũ, công cụ dòng lệnh còn dùng). Muốn mở lại: thêm lại mục vào `WidgetClassifyList.ts`.

## Bỏ tab "Công cụ" + chọn model tách nền (2026-11-18)
- Đã gỡ tab `Công cụ` (`tools-list-wrap`) khỏi `WidgetClassifyList.ts` và dòng nhảy tới tab này khi có `?koutu` ở `widgetPanel.vue` [TINIX]. Thanh trái còn Mẫu, Chất liệu, Chữ, Ảnh. Nút tách nền vẫn ở thanh thuộc tính khi chọn ảnh ("Xóa nền"). Mã QR không còn lối vào giao diện (file `ToolsListWrap.vue` và widget `wQrcode` giữ nguyên; muốn mở lại thì thêm mục vào `WidgetClassifyList.ts`).
- Cửa sổ "Xóa nền bằng AI" (`ImageCutout/index.vue`, `method.ts` [TINIX]) có ô **Model tách nền**: *Chất lượng cao · BiRefNet* (mặc định; GPU local qua `POST /api/tinix/cutout/birefnet`) hoặc *Nhanh · U²-Net* (rembg-web trong trình duyệt). Lựa chọn nhớ ở `localStorage` `tinix.cutoutEngine`; đổi model khi đã có ảnh thì tách lại. BiRefNet lỗi (service tắt, chưa cài model, bận) → báo và tự dùng U²-Net. Mã dùng chung: `src/utils/tinix/cutout-engine.ts`.

## Viền trắng hình dán bám theo người (2026-11-18)
- **Vì sao điểm ảnh thật:** `collage-print.ts` bỏ viền giả khi dựng tờ cắt (`effects.border/shadow` về 0, xóa `cutoutBorderUrl`) và đường cắt laser (`cutPaths.ts`) dò từ phần trong suốt của lớp ảnh rồi lùi `cutInset`. Nên viền trắng phải nằm trong chính PNG của lớp ảnh, kèm `cutInset = nửa bề dày viền` (px trang) và `printInset` = đệm trong suốt ngoài viền.
- `src/utils/tinix/sticker-border.ts`: dựng PNG có viền bằng canvas trong trình duyệt — cắt theo khung người (alpha), nở đường bao theo hình tròn (vòng offset), làm mượt (mờ + ngưỡng), lấp lỗ kín nhỏ; dựng mặt nạ ở tối đa ~1500 px rồi phóng lên khổ đầy đủ. Không cần service.
- `src/utils/tinix/sticker-apply.ts`: `applyStickerBorder(image, mm, dpi)` tải ảnh chưa viền (`image.stickerBorder.baseUrl`, giữ lại để đổi bề dày không mất chất lượng), dựng PNG mới, tải lên (`api.material.upload`), đổi `imgUrl` + hộp lớp sao cho người đứng nguyên chỗ (tính cả xoay/đổi cỡ), đặt `cutInset`/`printInset`. `mm = 0` khôi phục ảnh và hộp gốc. Khóa bỏ đi được gán `undefined` (không `delete`: lớp đang chọn là bản sao, khóa xóa không lan về kho dữ liệu). Không dùng cho khung ảnh `fit: 'cover'`.
- UI: `StickerBorderPanel.vue` (thanh "Bề dày viền 0–8 mm" trong bảng thuộc tính ảnh, ghi lịch sử hoàn tác) và ô "Viền trắng hình dán (mm)" trong cửa sổ Xóa nền (nhớ ở `localStorage` `tinix.stickerBorderMm`; áp ngay sau khi bấm Hoàn tất). `photo-source.ts` [TINIX] tính `stickerBorder.baseUrl` là tài nguyên của thiết kế (giữ khi dọn ảnh/sao lưu).
- Lưu ý: mỗi lần đổi bề dày tải lên một PNG mới; ảnh cũ không còn ai dùng dọn bằng "Xóa ảnh chưa dùng". Chưa chạy được bộ xuất cắt dán/laser trọn vẹn trên ảnh có viền (cần thiết kế đã lưu); đã kiểm tra `printUnits` đọc đúng `cutInset`/`printInset` và vị trí điểm ảnh người không đổi khi xoay 30°.

## Gom lệnh lưu mẫu vào menu Tệp (2026-11-18)
- Menu **Tệp** (`Folder.vue` [TINIX]): Dự án mới · Mở dự án · Mở gần đây · Lưu dự án · Lưu thành bản khác · **Lưu đè mẫu “tên”** (chỉ khi trang mở từ một mẫu, hỏi lại trước khi ghi) · **Lưu thành mẫu mới** · Thoát chế độ sửa mẫu (chỉ ở Quản trị → Sửa mẫu) · Xuất.
- `src/utils/tinix/template-save.ts`: `templateSource` nhớ mẫu đang mở (`kind` collage/normal, `id`, tên, `version`). Đặt ở `TemplateLibrary.useTemplate` (qua `openTemplateOnCanvas(…, source)`), `TempListWrap.selectItem` [TINIX] và `HeaderOptions.load` khi có `?tempid=` [TINIX]; `applyLayouts` (mở tệp/dự án) xóa đi. Lưu mới: trang đã áp dụng ZIP hợp lệ dùng loại Cắt dán trước khi xét mẫu đang mở và `page.collage`. Dấu ZIP thuộc trang và đi cùng Undo/draft. Menu chặn thao tác lặp trong lúc gửi, sau khi tạo hiển thị mã và phiên bản; tên tự đặt "Mẫu <id>" phía service; đánh dấu vừa dùng để nằm đầu thư viện. Ở chế độ sửa mẫu, Lưu đè gọi `saveTemp` gốc (giữ đường lưu mẫu thành phần tempType 1).
- Thanh trên (`Index.vue`, `HeaderOptions.vue` [TINIX]): chỉ còn nút **Xuất**; bỏ nút Lưu (Ctrl+S vẫn lưu dự án) và cặp "Lưu mẫu / Hủy" của chế độ sửa mẫu. Bỏ hàm `saveAsTemplate` cũ trong `HeaderOptions`.
- Thư viện mẫu cắt dán (`TemplateLibrary.vue`): bỏ Làm mới, Lưu trang đang mở thành mẫu, Mở tệp, Lưu về máy, hộp thoại lưu (tên/nhóm/vai trò lớp — `templateRole` không còn nơi nào đọc; số khung ảnh tính từ `slot`), Lưu thành phiên bản mới, Nhân bản từ trang, Lịch sử phiên bản. Menu ⋯ còn Đổi tên, Nhóm, Xóa.
- Service: `POST /api/tinix/collage-templates` không bắt buộc tên (mới → "Mẫu <id>", lưu đè → giữ tên cũ), `version` không bắt buộc khi lưu đè; mỗi lần lưu vẫn ghi `collage_template_versions` nhưng chỉ giữ **1 bản mới nhất** (`KEEP_VERSIONS=1`, xem mục "Mẫu cắt dán chỉ giữ 1 phiên bản"). `service/src/service/admin.ts` [TINIX]: mẫu thường mới không tên → "Mẫu <id>".

## Sửa mẫu cắt dán giống mẫu thường (2026-11-18)
- Thẻ mẫu cắt dán dùng cùng bộ nút với thẻ mẫu thường (hiện khi rê chuột): **Sửa · Nhóm · Xóa**; bỏ menu ⋯ và hộp đổi tên (đổi tên = sửa ô tên ở thanh trên rồi Lưu đè). Nhãn "Cắt dán" ẩn khi rê chuột để khỏi đè lên nút.
- **Sửa** mở tab mới `/home?ctemplate=<id>&edit=1` (chế độ Sửa mẫu: bảng Layer có "Đánh dấu khung ảnh", ô "Vai trò ảnh", trạng thái khung ảnh). `HeaderOptions.load` [TINIX] nạp mẫu bằng `GET /api/tinix/collage-templates/:id` (route mới) rồi `applyLayouts`; `Index.vue` [TINIX] không hỏi khôi phục bản nháp khi có `ctemplate`. Tên mẫu = ô tên thanh trên.
- **Tệp → Lưu đè mẫu** (và Ctrl+S) chỉ có khi đang ở chế độ Sửa mẫu → hết nguy cơ ghi đè mẫu bằng ảnh khách khi chỉ bấm dùng mẫu; không còn hộp xác nhận. Mẫu cắt dán: `overwriteCollageTemplate(name)` (`template-save.ts`); mẫu thường: `saveTemp` gốc. Khi chỉ dùng mẫu, menu chỉ có "Lưu thành mẫu mới".
- Lưu mẫu xong ghi `localStorage['tinix.templatesChangedAt']`; `TemplateLibrary` và `TempListWrap` nghe sự kiện `storage` để tab thư viện tự tải lại (không còn nút Làm mới).
- Số khung ảnh (`photo_slots`) tính từ cờ `slot` của lớp ảnh: chỉ đặt được ở chế độ Sửa mẫu. Mẫu mới tạo từ trang chưa đánh dấu khung sẽ có 0 khung ảnh cho đến khi Sửa.

## Mẫu cắt dán chỉ giữ 1 phiên bản (2026-11-18)
- `KEEP_VERSIONS = 1` (`service/src/tinix/collageTemplates.ts`): mỗi lần lưu mẫu cắt dán vẫn ghi `collage_template_versions` nhưng xóa mọi bản cũ hơn, chỉ còn bản mới nhất (cũng là bản trong `collage_templates`). Bỏ route `GET /api/tinix/collage-templates/:id/versions` (giao diện lịch sử đã bỏ từ trước). Mẫu cũ còn nhiều phiên bản sẽ được dọn ở lần lưu kế tiếp. Bản sao lưu hằng ngày (`tinix:backup`) là chỗ khôi phục duy nhất khi lỡ ghi đè.

## Sửa lỗi: dùng mẫu/mở tệp không thoát chế độ Sửa mẫu (2026-11-18)
- `applyLayouts` (`design-file.ts`) giờ gọi `managerEdit(false)` và bỏ `ctemplate`/`edit` khỏi địa chỉ, trừ khi `keepTemplateEdit` (chỉ `HeaderOptions.load` truyền `true` khi tab Sửa mẫu tự nạp mẫu cần sửa). Lỗi cũ: ở tab đang Sửa mẫu, bấm dùng một mẫu cắt dán khác (hoặc mở tệp/dự án gần đây/khôi phục bản nháp) vẫn giữ chế độ Sửa, nên menu Tệp còn "Lưu đè mẫu" và lưu đè nhầm vào mẫu đã sửa trước đó (mẫu thường đã được `TempListWrap.selectItem` thoát chế độ Sửa từ trước).
- Cũng sửa 2 lỗi lint của `extractAssets.ts` / `ExtractAssetsDialog.vue` (code vừa merge vào main làm `npm run lint` hết sạch lỗi) để giữ 0 lỗi.

## Mẫu chỉ lưu bố cục, bỏ nút Sửa (2026-11-18)
- `src/utils/tinix/template-sanitize.ts`: khi lưu mẫu (Lưu đè / Lưu thành mẫu mới, cả mẫu thường lẫn cắt dán), mỗi lớp ảnh dùng **ảnh tải lên** (`/static/photos`, `/static/user`, `/static/cutouts`, `blob:`; xét cả `origin.original`, `stickerBorder.baseUrl`, `cutoutBorderUrl`) giữ nguyên vị trí/kích thước/góc xoay/khung/hiệu ứng nhưng đổi ảnh thành **ảnh giữ chỗ SVG nhúng** (không tạo tệp), `fit:'cover'`, `slot:true`:
  - ảnh thường → khung ảnh (ô xám, biểu tượng ảnh), `templateRole:'photo'`;
  - ảnh tách nền (có `stickerBorder`/`cutoutEdit`/`cutoutBorderUrl` hoặc nằm ở `/static/cutouts`) → khung tách nền (viền nét đứt, biểu tượng người, chữ "Tách nền · viền n mm"), `templateRole:'subject'`, `templateBorderMm` = bề dày viền cũ. Viền/ảnh tách nền cũ không vào mẫu → "Xóa ảnh chưa dùng" dọn được.
  - Bỏ `origin`, `stickerBorder`, `cutoutEdit`, `cutoutBorderUrl`, `cutInset`, `printInset`, `imgRotate`, `cropEdit`; nền liên kết (`linkedPhotoId`) cũng thành ảnh giữ chỗ nhưng không thành khung riêng; ảnh nền trang tải lên bị bỏ.
  - Giữ nguyên ảnh thư viện: `/static/template`, `/static/collage`, `/static/materials`, `/static/favorites` (★), `/static/ai`, `data:`, URL ngoài.
  - Chỉ đổi bản sao dữ liệu đem lưu; trang trên canvas không đổi. Thông báo sau khi lưu ghi số ảnh đã để trống.
- Bỏ nút **Sửa** trên thẻ mẫu (thường + cắt dán) và tab `?ctemplate=…&edit=1`; thẻ còn Nhóm · Xóa. Trang mở từ một mẫu luôn có **Tệp → Lưu đè mẫu** (tên = ô tên thanh trên), không hỏi lại vì ảnh khách không thể lọt vào mẫu. Ctrl+S vẫn là Lưu dự án.
- Công cụ đánh dấu khung ảnh luôn hiện: `layerList.vue` [TINIX] (ô chọn + "Đánh dấu khung ảnh"), `ImageFramePanel.vue` (Vai trò ảnh); `TemplatePhotoStatus.vue` hiện khi trang mở từ một mẫu.
- Quản trị → Sửa (`Admin.vue`, `?tempid&edit=1`) vẫn giữ: mẫu thành phần (tempType 1) lưu bằng `saveTemp` gốc; mẫu thường lưu qua `overwriteTemplate` (đã làm sạch).
- Mẫu có sẵn đang chứa ảnh `/static/photos` (21 mẫu cắt dán, 3 mẫu thường lúc triển khai) không bị đổi cho tới lần Lưu đè kế tiếp.
- (2026-11-19) Sửa: hình người tách nền do công cụ dòng lệnh dựng (`kit.hero`, tệp `/static/collage/<mẫu>/hero-*.png`, viền trắng gộp sẵn, có `cutInset`) nằm trong thư mục ảnh mẫu nên trước đây bị coi là ảnh thư viện và không thành khung tách nền. Nay `isCliHeroUrl` nhận theo tên tệp `hero-` (không dựa vào `cutInset` vì vài script đặt `cutInset` cho ruy băng/nhãn trang trí); bề dày viền suy từ `cutInset × 2` theo DPI trang. Lúc sửa có 52 lớp như vậy ở 19 mẫu cắt dán; chúng thành khung tách nền ở lần Lưu đè kế tiếp.

## Khung tách nền tự tách nền + thêm viền (2026-11-19)
- `src/utils/tinix/subject-fill.ts`: lớp ảnh có `templateRole:'subject'` (khung tách nền) nhận ảnh → tách nền (model đang chọn ở cửa sổ Xóa nền; BiRefNet lỗi thì U²-Net trong trình duyệt), cắt sát vùng có người (alpha), tải lên, đặt vừa hộp khung trừ phần viền — chân chạm đáy khung, giữa theo chiều ngang, tính cả góc xoay — rồi `applyStickerBorder` với `templateBorderMm`. Hộp khung gốc nhớ ở `subjectFrame` để lần thay ảnh sau đặt đúng chỗ. Lỗi thì giữ ảnh vừa thả và báo.
- Nối vào: thả một ảnh lên khung (`designBoard/index.vue` [TINIX]), **Thay ảnh** (`wImageStyle.vue` [TINIX] `selectDone`), Tự áp dụng mẫu / áp mẫu nhiều ảnh (`photo-place.ts` `applyTemplateToPage`, chạy lần lượt từng khung sau khi dựng trang). Chưa nối: "Đổi bố cục" (`changePagePhotos`) vì đường này lấy khung của mẫu khác.
- Mục **Vai trò ảnh** (`ImageFramePanel.vue`) có thêm "Khung tách nền — tự tách nền + thêm viền" và ô "Viền trắng khi tự tách nền (mm)"; `photoRole` (`template-photo.ts`) trả `'subject'`. Biến ảnh thư viện thành khung tách nền bằng cách này.
- Đo thử (BiRefNet GPU, ảnh 3 người 850×1250): lần đầu ~33 giây (nạp model), lần sau ~4 giây.
- Kèm: sửa 2 lỗi lint `no-void` trong `extractAssets.ts` (code mới vào main).

## Đổi màu chính ảnh PNG + hình phẳng của bộ dựng thành SVG (2026-11-19)
- **Đổi màu chính** (bảng thuộc tính ảnh, `ImageRecolorPanel.vue`; nối ở `wImageStyle.vue` [TINIX]): chọn một màu trong bảng màu của ảnh → màu mới → độ rộng màu (0–100) → Áp dụng; "Khôi phục màu gốc". Chỉ hiện với lớp ảnh trang trí (không phải khung đặt ảnh người dùng `slot`, không phải nền liên kết).
- `src/utils/tinix/image-recolor.ts`: hàm thuần `paletteFromPixels` (bỏ điểm trung tính: viền giấy, bóng) và `recolorPixels` (màu nguồn có sắc → so theo sắc độ; trung tính → theo khoảng cách RGB; giữ sáng tối tương đối; đo "trung tính" bằng chroma, KHÔNG bằng độ bão hòa HSL — điểm trắng ngả vàng có bão hòa HSL ~1 và từng bị đổi màu nhầm). Kiểm thử: `scripts/tinix-recolor-test.cjs` (trong `tinix:test`).
- `src/utils/tinix/recolor-apply.ts`: luôn đổi từ ảnh gốc `image.recolor.originalUrl` (không giảm chất lượng khi đổi nhiều lần); ảnh có viền hình dán thì đổi `stickerBorder.baseUrl` rồi dựng lại viền, nên chỉnh bề dày viền sau đó vẫn giữ màu mới. Mỗi lần áp dụng tải lên một PNG mới (`api.material.upload`); `photo-source.ts` [TINIX] tính `recolor.originalUrl` là tài nguyên đang dùng.
- Ảnh ở máy chủ khác không cho đọc điểm ảnh (CORS) thì bảng màu trống và báo "không có vùng màu rõ để đổi".
- **Xem trước tức thì** (2026-11-19): bỏ nút Áp dụng. Đang kéo trong bảng màu/thanh độ rộng (`input`) → dựng ảnh thu nhỏ ≤ 400 px, gán tạm `imgUrl` = data URL + `updateDWidgets()` (lớp đang chọn là bản sao), không tải lên, không ghi lịch sử; đóng bảng màu/thả thanh trượt (`change`, `blur`) → trả `imgUrl` cũ rồi `applyRecolor` đầy đủ độ phân giải, một lần tải lên, một bước hoàn tác; rời bảng giữa chừng thì trả ảnh cũ. Dùng `toDataURL` (đồng bộ), không dùng `toBlob`: `toBlob` bị trình duyệt xếp lịch nền, đo ~1 giây mỗi khung trong khi tính màu chỉ ~2 ms. Đo: ~40–80 ms mỗi khung xem trước (400 px). Khóa của bảng chỉ theo `uuid` (không theo `imgUrl`, vì data URL tạm sẽ dựng lại bảng giữa chừng); bảng tự đọc lại màu khi ảnh gốc đổi.
- **Bộ dựng cắt dán** (quy tắc 4.12): `scripts/lib/svg-layer.mjs` (`tokenizeColors`, `uniqueIds`, `buildSvgMarkup`, `svgLayer`). `createCollageKit({ vector = true })`: `starSticker`, `heartSticker`, `paperShape`, nền của `label`, `themeSticker` thành lớp `w-svg`; `kit.vectorPlace(...)` cho script tự vẽ. `tinix-build-tet-svg.mjs` [TINIX] `decoBox`: mảnh không chạm mép trang thành SVG (giữ bộ lọc STICK), mảnh chạm mép vẫn PNG cắt theo mép trang. `vector: false` trả về PNG như cũ.
- Đổi id trong `<defs>` thành id riêng theo nội dung (`uniqueIds`): nhiều SVG nội tuyến trên một trang trùng id `sh` thì trình duyệt dùng chung bộ lọc đầu tiên (bóng sai vùng, bị cắt). Kiểm thử: `scripts/tinix-svg-layer-test.mjs`.
- Mẫu đã dựng trước đây vẫn là PNG; chỉ mẫu dựng lại/dựng mới mới có lớp SVG.
- Sửa lỗi gốc `wSvg.vue` / `wSvgStatic.vue` [TINIX] (`deepElement`): chỉ thay chỗ đặt màu ở 2 tầng phần tử đầu, hình lồng nhóm trong nhóm (sticker máy ảnh: `svg > g(scale) > g(bóng) > rect`) hiện màu đen. Nay duyệt hết các tầng. Thử trên app (editor nhánh, service 7001): 5 lớp SVG của bộ dựng hiện đúng màu, đổi màu sao giữ viền trắng; tim PNG đổi màu → khôi phục → hoàn tác/làm lại đúng.

## Tách phần tử: chữ kèm khung thành một mục Chữ (2026-11-19)
- `src/common/methods/extractAssets.ts`: lớp nằm trong **nhóm chữ** (nhóm có chữ, không chứa ảnh người dùng `slot`/`linkedPhotoId`) chỉ đi theo mục Chữ của nhóm, không bị tách riêng sang Hình ảnh/Khung/SVG. Chỉ lấy nhóm chữ ngoài cùng (nhóm con không thành mục lặp). Cụm ảnh người + chú thích giữ cách cũ (khung là chất liệu, ảnh người bỏ).
- Chữ rời nằm trên một hình rời ngay bên dưới (≥ 85% diện tích chữ nằm trong hình, hình ≤ 8 lần tổng diện tích chữ, không phải ảnh người dùng, không phủ kín trang, không phải khung mask) → tự gộp thành một mục Chữ, `source: 'onShape'`, hộp thoại gắn nhãn "Gợi ý · chữ trên khung". Nhiều dòng chữ trên cùng một khung gộp chung.
- Hộp tách: ô xem trước mục Chữ vẽ lại cả nhóm (`src/components/business/extract-assets/TextGroupPreview.vue`: ảnh, SVG đã thay màu, chữ thuần không dùng v-html; hiệu ứng viền chữ die-cut không vẽ).
- Đo trên 6 mẫu cắt dán thật (mẫu "Wander" và "Nhật ký hành trình"): mỗi nhãn còn một mục Chữ, bớt 2–6 khung bị tách thừa mỗi mẫu. Kiểm thử: `scripts/tinix-extract-assets-test.cjs` (7 trường hợp, trong `tinix:test`).

## Thư viện thành phần / chất liệu: sửa, lưu đè, xóa hẳn (2026-11-19)
- API `service/src/tinix/library.ts` (nối ở `main.ts` [TINIX]): thành phần (mẫu type=1) `GET /api/tinix/library/comp/:id`, `POST …/comp/save` (không id = tạo; có id = chỉ đổi trường được gửi: tên, danh mục, dữ liệu), `…/comp/duplicate`, `…/comp/delete` (**xóa hẳn** theo yêu cầu người dùng); chất liệu `…/material/create|update|delete` xác định theo **(danh mục, url)** chứ không theo vị trí (xóa một mục không làm lệch mục sau); `update` nhận `patch` (tên, loại, url, thumb, model) và `toCate` (chuyển danh mục). Xóa chất liệu giữ tệp ảnh.
- Ảnh bìa thành phần chụp lại sau mỗi lần lưu dữ liệu; trả `coverOk` để giao diện báo khi dịch vụ chụp ảnh không chạy (thay cho lỗi im lặng trước đây). `TINIX_LIBRARY_NO_COVER=1` tắt chụp (kiểm thử trên DB tạm không được gọi dịch vụ thật ở 7001 với id của DB khác).
- Nguồn gốc khi chèn: `libraryRef` ({kind:'comp', id} trên nhóm gốc; {kind:'material', cate, url} trên lớp ảnh/SVG) gắn ở `CompListWrap.vue` (bấm + kéo thả), `GraphListWrap.vue` (bấm) và `setWidgetData.ts` (kéo thả chất liệu) [TINIX].
- Lưu ngược (`src/utils/tinix/library-save.ts`, menu chuột phải → **Thư viện**, `RcMenu.vue` / `rcMenuData.ts` [TINIX]): "Lưu đè vào thư viện" (hỏi lại kèm ảnh bìa bản cũ) khi lớp có `libraryRef`; "Lưu thành mục mới" / "Lưu vào thư viện" (hỏi tên; danh mục theo mục gốc hoặc mặc định). Nhóm hoặc lớp có chữ → thành phần tab Chữ; một ảnh/SVG → chất liệu. Lưu xong lớp trỏ sang mục vừa lưu. Không ghi lịch sử hoàn tác (thao tác thư viện).
- Menu "⋯" trên từng ô của tab Chữ / Chất liệu (`src/components/business/library/LibraryItemMenu.vue`, `LibraryInfoDialog.vue`): Sửa thông tin (tên, danh mục, loại chất liệu), Nhân bản (thành phần, ảnh bìa riêng), Xóa hẳn (hỏi lại). Thư viện đổi → sự kiện `tinix:library-changed` → hai tab tải lại (tab Chữ xóa bộ nhớ đệm dữ liệu thành phần).
- Kiểm thử: `scripts/tinix-selftest/library.ts` (trong `tinix:test`). Thử trên editor với service của nhánh ở cổng 7002 (dùng chung dữ liệu thật, chỉ trên mục thử rồi xóa): chèn → sửa màu → lưu thành mục mới → lưu đè (ảnh bìa chụp lại đúng) → đổi tên → xóa hẳn; chất liệu: lưu vào thư viện → chuyển sang danh mục Khung kèm đổi loại → xóa (tệp ảnh còn).
- Khối **Thư viện** ở đầu bảng Thiết lập (`LibraryPanel.vue`, nối ở `stylePanel.vue` [TINIX]): cùng các lệnh của menu chuột phải → Thư viện, kèm tên mục gốc ("Chèn từ thư viện: …") để dễ tìm hơn menu chuột phải (người dùng tìm lệnh lưu trong menu Tệp mà không thấy).

## Tìm mẫu theo mã số (2026-11-19)

Ô tìm mẫu (cắt dán và mẫu thường) khớp **tên hoặc đúng mã số** mẫu: gõ `66` ra mẫu mã 66 (khớp đúng, không khớp từng phần nên `6` không ra mọi mẫu có số 6). Trước đây chỉ khớp tên nên mẫu có tên tự đặt không chứa mã thì không tìm được bằng mã. Sửa ở `TemplateLibrary.vue` (hàm `nameOrIdMatch`, lọc phía trình duyệt) và `service/src/db/templates.ts` (`title LIKE ... OR CAST(id AS TEXT) = ...`); chỗ nào cũng có comment `[TINIX]`. Phần service cần khởi động lại service để có hiệu lực.

## Nhập bộ ba ảnh nguyên liệu

Trong bảng **Dựng theo ảnh mẫu**, mở **Tách mảnh từ PNG**. [TINIX] Khi chọn thư mục, TinixPoster gợi ý ảnh mẫu, ảnh nền và PNG các mảnh dựa vào tên tệp, alpha, tỷ lệ ảnh và độ tương phản cục bộ. Các ô có thể sửa và sẽ để trống nếu dấu hiệu chưa đủ rõ. Bản xem trước cho đổi ngưỡng alpha, chọn mảnh để tách hoặc gộp và đánh dấu khung ảnh hoặc ảnh chủ đạo. TinixPoster đặt nền, lưu ảnh mẫu làm lớp phủ và đưa các lớp lên canvas theo vị trí trên tấm PNG trong một thao tác có thể hoàn tác. Dùng các vùng tham chiếu để căn bố cục thành phẩm.

[TINIX] **Sơ đồ bố cục** là tùy chọn. Khi ảnh sơ đồ cùng tỷ lệ với ảnh mẫu, **Gợi ý khung từ sơ đồ** tìm các nhãn khung ngắn và dùng họa tiết trên khung để gợi ý vị trí. Xem trực tiếp các dấu gợi ý trên sơ đồ rồi chọn kết quả đúng hoặc kéo khung đích để căn. Kết quả tự động luôn chờ duyệt và sơ đồ không thay ảnh mẫu trên canvas.

[TINIX] Nếu sơ đồ ghi mã dạng **F01–F09**, chọn mã tương ứng trên từng khung PNG trước khi bấm **Gợi ý khung từ sơ đồ**. Công cụ đọc tiêu đề mã ngay trong trình duyệt và khoanh tìm trong vùng mang mã đó. Mã thiếu, trùng hoặc không đọc rõ sẽ báo để kiểm tra. Gán mã vẫn cần một lần nếu tấm PNG chỉ có khung và không mang mã. Kiểm vị trí, kích thước và góc riêng sau khi ghép.

[TINIX] Với nhãn chỉ có mã trên nền sáng, công cụ đọc ba ký tự từ lòng nhãn. Cách này vẫn tìm được nhãn khi viền tối chạm ảnh. Kết quả trùng cùng mã và vị trí từ hai cách dò chỉ được tính một lần. Nếu cùng mã xuất hiện ở hai vị trí, công cụ giữ cảnh báo trùng.

[TINIX] Có thể đặt một tệp `layout.json` cùng thư mục ảnh và bấm **Gợi ý khung từ layout.json**. TinixPoster kiểm tên và kích thước gốc của hai ảnh, tìm vùng alpha đủ khớp với từng mã F01–F09, rồi hiển thị vị trí để duyệt. Rê chuột hoặc chuyển tiêu điểm vào thẻ khung để xem hình đặt trên ảnh mẫu. Bấm **Duyệt tất cả khung đã ghép** để chọn các vị trí từ tệp trong một lượt. Có thể bỏ chọn từng khung trước khi đưa các mảnh lên canvas. Bản nháp phiên dựng giữ mã và vị trí đã gợi ý.

[TINIX] Trong **Tách mảnh từ PNG**, chọn **Chọn ZIP nguyên liệu** với `01_anh_mau.png`, `02_nen_sach.png`, `03_so_do_bo_cuc.png`, `04_tam_manh_RGBA.png` và `layout.json` phiên bản 1. Bảng **Kiểm ZIP trước khi nhập** so cụm alpha từ ngưỡng 4 với lõi từ ngưỡng 128, kiểm độ khớp hộp `source` theo ngưỡng 90% và báo các trường bắt buộc còn thiếu theo mã. Vùng PNG đáng kể chưa có mã được định danh bằng tọa độ góc trái trên tấm nguồn. Kiểm này dựa trên PNG và JSON, nên cần đối chiếu sơ đồ nếu muốn xác định tên của vùng chưa khai báo. Với gói đạt, nhấn **Đưa lên canvas** để áp dụng vị trí trong JSON. Với gói ghép một phần, xem báo cáo và kiểm các thẻ trước khi nhập thủ công.

[TINIX] Bấm mã trong cảnh báo để khoanh vùng trên tấm PNG nguồn. Cảnh báo dính alpha ưu tiên hộp lõi của mảnh, cảnh báo lệch `source` hiện hộp đã khai báo, còn mảnh chưa có mã hiện hộp vùng tìm được. Cảnh báo thiếu trường chỉ mở được vùng khi JSON có hộp `source` đầy đủ và nằm trong tấm PNG. Tọa độ rê chuột hiển thị theo pixel gốc.

[TINIX] **Sao chép báo cáo** chép toàn bộ kết quả kiểm ZIP dưới dạng văn bản để bàn giao sửa nguyên liệu. Báo cáo giữ mã hoặc định danh vùng, hộp `x, y, width, height` theo pixel của PNG gốc và trường JSON thiếu. Khi trình duyệt từ chối quyền clipboard, bảng chọn sẵn văn bản để sao chép thủ công.

[TINIX] Với vùng PNG chưa khai báo, bấm chọn vùng rồi chọn **Trùng với khung Fxx** nếu chi tiết đã có trên khung tương ứng. Có thể đổi lại **Cần bổ sung mã**. Báo cáo sao chép chia hai nhóm, giữ nguyên tọa độ và số cảnh báo tự động. Phân loại áp dụng cho lượt kiểm ZIP hiện tại.

[TINIX] Khi chọn một vùng chưa khai báo, công cụ so dáng, phân bố màu và độ sáng họa tiết với các chi tiết trên khung PNG qua nhiều mức thu phóng và góc xoay nhỏ. Chỉ gợi ý khi mức khớp đủ cao và vượt rõ khung xếp thứ hai. Nút xác nhận mới cập nhật phân loại và báo cáo. Danh sách khung vẫn cho chọn thủ công.

[TINIX] Chạy `node scripts/tinix-cli.mjs drafts from-material-zip --input kit.zip --directory .runtime/reference/ten-luot` để kiểm và dựng bộ ZIP ngoài giao diện. Thư mục đích phải mới và thư mục cha phải có sẵn. Gói đạt xuất `report.json`, `draft.json` và `render.png`. Gói có cảnh báo hoặc mảnh chưa ghép được xuất `report.json` và trả mã thoát 1. Nếu chỉ lỗi render, báo cáo ghi `render-failed` và bản nháp vẫn có thể dùng với `drafts render`. Lệnh giữ vùng ảnh thay riêng, dùng khổ in trong JSON nếu có, và render qua API của app đang chạy mà không tạo thiết kế hay mẫu trong thư viện.

[TINIX] Cầu MCP chạy qua stdio. Cài phụ thuộc bằng `npm --prefix scripts/tinix-mcp ci` và trỏ lệnh stdio của client đến `node <đường dẫn tuyệt đối>/scripts/tinix-mcp/server.mjs`. Công cụ `build_material_draft` nhận tệp ZIP qua `openai/fileParams` và gọi CLI với TinixPoster ở `127.0.0.1:7001`. Báo cáo trả về theo mã và tọa độ. Với gói đạt, MCP trả thêm PNG xem trước tối đa 960 px mỗi cạnh. Tệp đầy đủ nằm tại `.runtime/mcp-material/<jobId>/result/`. Theo mặc định cầu tải từ CDN `oaiusercontent.com`. Nếu workspace dùng CDN tệp khác, người vận hành có thể thêm đúng hostname tin cậy vào `TINIX_MCP_FILE_HOSTS` bằng danh sách phân cách dấu phẩy.

[TINIX] Để dùng từ ChatGPT web, tạo hoặc dùng lại Secure MCP Tunnel gắn với workspace, cấu hình tunnel chạy lệnh stdio trên, rồi thêm custom MCP server qua kết nối **Tunnel** trong workspace. Tunnel cần quyền và khóa chạy trên OpenAI Platform của workspace. Thử trước bằng ZIP tạo ngay trong chat và kiểm công cụ nhận được tệp qua `openai/fileParams`. Hai gói Sweet Memories đã được thử qua MCP stdio với tệp fixture và URL giả lập. Đây là phép kiểm cục bộ của cầu MCP và chưa xác nhận việc chuyển tệp từ ChatGPT web.

[TINIX] Nếu ZIP tạo trong chat bị chặn, thử đính kèm lại từ Library hoặc Space. Công cụ phân biệt thiếu đối tượng tệp, đường dẫn `sandbox:`, URL sai định dạng và CDN chưa được phép. Với CDN lạ, báo hostname để kiểm tra mà không trả đường dẫn tải đầy đủ hay chữ ký.

[TINIX] Lượt ChatGPT web tạo ZIP “Một ngày ở Đà Lạt” chuyển URL tải HTTPS tại `oaisdmntprindiasocentral.blob.core.windows.net`. Cầu MCP cho phép đúng hostname này. Các tài khoản lưu trữ Azure khác vẫn cần xác minh riêng.

[TINIX] `fill_material_draft_photos` tạo bản sao từ `job_id` đã render, nhận mảng sáu tệp `photos` theo thứ tự F01–F06 và tệp `subject` là PNG đã tách nền. Báo cáo dựng mới có `photoSlots` để ghép theo mã. Với bản cũ hoặc khi thiếu mã, dựng lại ZIP để lấy ánh xạ hoặc truyền sáu UUID khung qua `photo_slot_ids`. Công cụ giữ mặt nạ, góc xoay, thứ tự lớp và bề dày viền SUBJECT theo bản nháp nguồn, rồi trả ảnh xem trước. Sau khi cập nhật cầu MCP, làm mới danh sách công cụ của plugin ChatGPT nếu công cụ mới chưa xuất hiện.

[TINIX] `preview_material_subject_cutout` nhận một ảnh gốc JPEG, PNG hoặc WebP đính kèm (tối đa 16 MiB, 32 triệu pixel). Công cụ gọi BiRefNet cục bộ ở cổng 7001, trả PNG trong suốt để duyệt với cạnh dài tối đa 1.280 px, kèm kích thước kết quả đầy đủ. Lượt xem trước không gắn SUBJECT, sửa bản nháp hay lưu mẫu. Sau khi duyệt, dùng PNG đầy đủ của BiRefNet làm đầu vào riêng cho bước gắn ảnh. Làm mới kết nối MCP trong ChatGPT khi triển khai công cụ này.

[TINIX] Luồng làm mẫu từ ảnh gốc qua ChatGPT dùng `build_material_draft` sau khi duyệt demo, rồi gọi `fill_material_draft_photos` với sáu ảnh F01–F06, ảnh chủ đạo gốc và `subject_mode: "birefnet"`. Lệnh gắn ảnh dùng trực tiếp PNG đầy đủ từ BiRefNet và giữ dữ liệu ảnh nguồn lẫn alpha để SUBJECT chỉnh riêng. Bản nháp nguồn giữ nguyên. Phản hồi có `subjectCutout` với tên model và kích thước PNG. Khi gửi PNG đã tách sẵn, dùng `subject_mode: "transparent_png"` hoặc bỏ tham số. Sau khi gắn, kiểm crop bằng `review_material_photo_crops` và gửi ảnh render để duyệt. Làm mới định nghĩa công cụ MCP sau khi nâng cấp.

[TINIX] `get_material_draft_render` trả ảnh từ PNG đã lưu theo `job_id`, có thể thu nhỏ để hiển thị trong chat. Xem trạng thái crop thực tế bằng thao tác này. Khi cần sửa SUBJECT, bật `include_subject_source` để nhận ảnh gốc, ảnh trong suốt hiện tại và kích thước hệ tọa độ. Sau khi duyệt vùng chỉnh, gọi `edit_material_subject_mask` với `job_id` cùng danh sách `operations`, mỗi mục có `mode` (`restore` hoặc `erase`) và `points` theo pixel ảnh gốc từ góc trên trái. Công cụ giữ sáu khung và crop, tính viền trắng của SUBJECT theo số mm đã lưu, render bản sao và trả hai ảnh trước–sau. Bản gốc và thư viện mẫu giữ nguyên.

[TINIX] Gọi `compare_material_draft_to_approved_demo` sau khi `build_material_draft` trả `rendered` và trước khi gắn ảnh khách. Cung cấp `job_id` và ảnh demo đã duyệt qua tệp đính kèm riêng `approved_demo`. Công cụ so với PNG đã lưu, loại pixel lòng khung và SUBJECT theo mặt nạ ở vị trí của bản dựng, giữ viền và các lớp trang trí đang nhìn thấy. Báo MAE 0–255, số pixel và đóng góp vào sai khác toàn trang của nền, viền khung và trang trí; bản đồ xám là vùng đã bỏ qua. Nếu vị trí ảnh trong demo lệch khỏi bản dựng, phần ảnh demo nằm ngoài mặt nạ bản dựng vẫn ảnh hưởng điểm. Xem bản đối chiếu trước khi quyết định sửa; công cụ không ghi bản nháp hoặc mẫu.

[TINIX] MCP có luồng sản xuất scrapbook duyệt một lần. ChatGPT dựng ba composition phân lớp, máy cục bộ kết xuất demo và ZIP bằng exporter Scrapbook Story Studio v1.2.13. Sửa tự động giới hạn trong quyền đã cấp. QA thị giác đọc ảnh thật và chỉ bàn giao khi có căn cứ; MAE/SSIM dùng để hỗ trợ. Xem [hướng dẫn và audit](scripts/tinix-mcp/SCRAPBOOK-WORKFLOW.md) để chuẩn bị đầu vào, gọi tiếp từ bước lỗi, nhận tệp và chạy kiểm thử.

[TINIX] Khi chưa có ảnh khách, chọn `mode: "template"` trong `prepare_scrapbook_workflow`. Công cụ render 2–6 demo từ tài nguyên phân lớp có ảnh minh họa và chỉ đóng ZIP cho demo đã chọn. Bản nhập có đủ bảy vị trí ảnh thay riêng; bỏ bước gắn ảnh, BiRefNet và kiểm crop khách. Cổng QA vẫn đối chiếu với demo khóa, rồi trả render placeholder, ZIP, ảnh đối chiếu và QA JSON.

[TINIX] Nhấp đúp khung thay ảnh hoặc chọn **Chỉnh ảnh trong khung**. Thanh chỉnh có **Lấp đầy** (`cover`) và **Vừa ảnh** (`contain`). Kéo ảnh để căn, kéo tay nắm góc để phóng/thu. Khung có mặt nạ giữ nguyên thứ tự lớp trên canvas và mặc định ẩn ảnh mờ ngoài khung để xem đúng kết quả. Mỗi lần kéo hoặc đổi chế độ là một bước hoàn tác.

[TINIX] Nút **Gợi ý căn theo mặt** gọi `POST /api/tinix/photo-faces` theo yêu cầu, dùng OpenCV YuNet cục bộ và chỉ giữ ảnh trong bộ nhớ khi chạy. Cài OpenCV với `FaceDetectorYN` cho Python dùng bởi service và đặt trọng số YuNet ở `.runtime/face-crop/yunet.onnx` hoặc cấu hình `TINIX_FACE_MODEL`. Mặc định gọi `python` trên PATH, có thể đặt `TINIX_FACE_PYTHON`. Khởi động lại service sau khi cập nhật. Trình chỉnh ảnh kiểm mặt nạ và alpha của những lớp hiển thị phía trên trong một lượt render vùng khung. Công cụ thử Lấp đầy trước, sau đó thử Vừa ảnh. Người dùng có thể tự thu đến 0,75× để tránh lớp phủ. Gợi ý hiện ngay trên canvas và hoàn tác được. Nếu vẫn có mặt sát mép hoặc bị che, canvas báo cần kiểm và căn thêm.

[TINIX] Khi còn mặt bị che, canvas tô đỏ giao giữa vùng mặt và alpha của lớp phủ, rồi thử các hướng kéo ở mức phóng hiện tại. Chỉ hiện mũi tên khi có hướng cải thiện độ nhìn thấy. Bấm vùng đỏ để chọn lớp che ngay tại điểm đó. Cầu render kiểm alpha các lớp từ trên xuống trong một vùng nhỏ, giữ thứ tự lớp và bỏ qua phần trong suốt. Có thể dùng Tab rồi Enter trên vùng đỏ. Dấu và mũi tên cập nhật khi căn ảnh, xoay theo khung và không xuất hiện trong ảnh render thành phẩm.

[TINIX] Gợi ý thử Vừa ảnh từ 0,98× xuống tối đa 0,85× khi xác minh vùng che chỉ thuộc lớp giấy cùng nhóm với khung. Với mỗi mức thu, thử lại điểm căn trên cả hai trục và lấy mức thu ít nhất giữ đủ mặt theo mặt nạ, đồng thời hết vùng tô đỏ. Công cụ bỏ qua lượt thu này nếu còn sticker hoặc nhãn che.

[TINIX] **Áp dụng hướng kéo** dùng đúng điểm căn đã tính cho mũi tên, giữ mức phóng và hình học khung. Canvas kiểm lại vùng che từ dữ liệu sẵn có ngay sau khi dịch. Thao tác có một bước hoàn tác qua thanh công cụ hoặc Ctrl+Z.

[TINIX] **Kiểm crop theo lô** trên canvas kiểm các khung ảnh chính đang hiện và có thể chỉnh, bỏ qua SUBJECT và ảnh nền liên kết. Bảng báo riêng khung đang đạt, khung có gợi ý đạt, khung cần căn tay và khung không phát hiện mặt. Nút áp dụng cập nhật các gợi ý đã kiểm trong một bước hoàn tác. Lượt kiểm đi từ lớp trên xuống để kiểm lớp dưới với crop dự kiến của lớp trên. **Mở khung** chuyển kết quả dò mặt sang trình chỉnh để hiện vùng che và hướng kéo sẵn. Nếu chưa áp dụng các crop dự kiến, công cụ tính lại lớp che từ ảnh chụp trạng thái hiện tại và dùng lại kết quả dò mặt. Khi bố cục đã đổi ngoài lượt kiểm, chạy lại bảng trước khi dùng kết quả.

[TINIX] Bảng crop hiện mức phóng, tỷ lệ lòng khung nhìn thấy nằm ngoài ảnh và ảnh xem trước cho từng gợi ý có thể áp dụng. Ảnh xem trước của các khung lấy từ một lượt render toàn trang dự kiến, giữ giấy và lớp phủ. Tỷ lệ nền lộ là ước tính theo mặt nạ và hình học ảnh, bỏ phần bị giấy hoặc sticker che.

[TINIX] **Áp dụng riêng** chỉ ghi crop của dòng đã chọn và tạo một bước hoàn tác. Khi còn gợi ý khác và các khung chồng lên nhau, kiểm lại crop được chọn trên bố cục hiện tại rồi làm mới các dòng còn lại sau khi áp dụng.

[TINIX] Có thể đánh dấu nhiều dòng và bấm **Áp dụng dòng đã chọn**. Các crop đã chọn được ghi trong một bước hoàn tác. Nếu nhóm đã chọn có thể phụ thuộc vào khung chồng lên còn lại, bảng kiểm lại cả nhóm trước khi ghi và làm mới các gợi ý còn chờ.

[TINIX] ChatGPT web có thể gọi `review_material_photo_crops` bằng mã bản nháp đã thay ảnh. Công cụ trả `reviewId`, kết quả F01–F06, mức phóng, tỷ lệ nền lộ và ảnh xem trước của các gợi ý đạt. Sau khi chọn mã khung, gọi `apply_material_photo_crops` với `job_id`, `review_id` và `frame_codes`. Một phần gợi ý được kiểm lại trên bố cục chỉ có các crop đã chọn. Bản sao có mã riêng, dùng cùng sáu khung và SUBJECT thay riêng, nằm ngoài thư viện. Cầu nối dùng bộ dò mặt cục bộ và API render cổng 7001. Khi nâng cấp, khởi động lại tunnel và làm mới danh sách công cụ trong ChatGPT.

[TINIX] Bảng kiểm crop có mục **Vùng an toàn trên ảnh gốc** cho crop đề xuất hoặc vị trí hiện tại của ảnh. Với MCP, truyền `safe_area_frame_codes` vào `review_material_photo_crops` để nhận cùng lớp phủ cho các khung được chọn. Màu tối chỉ vùng ngoài mặt nạ, cam đỏ chỉ vùng bị lớp trên che, màu ảnh gốc chỉ phần nhìn thấy. Lớp phủ chỉ dùng khi xem trước. Có thể đặt `TINIX_APP_URL` tới một bản TinixPoster ở `http://127.0.0.1:<cổng>` khi kiểm crop qua MCP để lấy mặt nạ và ảnh xem trước từ cùng bản dựng frontend.

[TINIX] Ảnh xem trước toàn trang của `review_material_photo_crops` dùng bản nhẹ tối đa 1.600 px cạnh dài cho ảnh nhúng trong các khung F01–F06, tạo trong bộ nhớ của lượt xem trước. Kiểm crop, lớp phủ vùng an toàn, SUBJECT, bản nháp đã áp dụng và render xuất ảnh tiếp tục lấy nguồn đầy đủ.

[TINIX] Kéo trên ảnh xem trước để khoanh một chi tiết quan trọng cho mỗi khung. Bảng báo ngay tỷ lệ vùng bị cắt bởi mặt nạ và tỷ lệ vùng bị lớp phía trên che. Tỷ lệ được tính trên toàn bộ hình chữ nhật đã khoanh. Vùng khoanh được dùng lại khi chạy kiểm trên cùng trang với cùng ảnh; nó chỉ thuộc phiên kiểm và không được ghi vào thiết kế.

[TINIX] **Gợi ý căn để giữ chi tiết** tìm điểm căn và mức phóng giúp giảm diện tích bị mất của vùng khoanh, ưu tiên giữ rõ mọi khuôn mặt đã phát hiện. Bảng hiển thị tỷ lệ mất trước và sau. Ảnh chỉ đổi vị trí khi áp dụng gợi ý.

[TINIX] Bảng kiểm dùng lại khuôn mặt, mặt nạ và lớp che của lượt kiểm gần nhất khi gợi ý cho một khung. Ảnh xem trước của dòng vừa đổi dùng vùng PNG trên trang gốc qua `POST /api/tinix/export-render` với `region: { x, y, width, height }` (pixel nguyên). Dịch vụ chụp vùng này trong Chrome đang mở. Tọa độ nền, khung và thứ tự lớp giữ theo trang gốc. Lượt kiểm theo lô vẫn chia sẻ một bản render toàn trang. Nếu bố cục đã đổi hoặc khung chồng khung khác, bảng kiểm lại cả lượt để cập nhật các lớp che phụ thuộc.

[TINIX] Trước khi gửi yêu cầu render vùng, bảng bỏ các lớp ảnh có biên sau xoay chắc chắn nằm ngoài vùng chụp. Giữ nền trang, thứ tự lớp, nhóm cha, nguồn ảnh liên kết, lớp có bóng và lớp chưa xác định được vùng vẽ. Thay đổi chỉ áp dụng cho ảnh xem trước của một khung.

[TINIX] Khi kiểm lại cả bộ trên cùng trang, bảng dùng lại kết quả dò mặt, mặt nạ và gợi ý cũ của khung có cùng ảnh, thông số và các lớp che theo thứ tự vẽ. Nếu lớp che đổi, bảng tính lại mặt nạ và dùng lại kết quả dò của ảnh còn nguyên. Khi đổi trang hoặc mở lại trình chỉnh, lượt kiểm đầu xây lại dữ liệu.

[TINIX] Khi thay ảnh trong khung, bảng dò mặt trên ảnh mới và dùng lại mặt nạ lớp che nếu hình học khung, lớp che, thứ tự vẽ và nguồn ảnh liên kết của chúng vẫn khớp. Phép thử để phân biệt mép giấy với lớp che khác dùng lại mặt nạ phụ khi gặp cùng nhóm lớp trong dữ liệu lớp che đã kiểm. Khi đổi lớp che, bảng tính lại cả mặt nạ chính và mặt nạ phụ cần dùng.

[TINIX] Bảng giữ ảnh xem trước theo từng vùng khung trong bộ nhớ. Nếu vùng chụp và các lớp có thể ảnh hưởng đến vùng đó vẫn giống nhau sau khi áp dụng thử gợi ý, bảng dùng lại ảnh cũ. Sau thay đổi cục bộ, chỉ vùng có đầu vào đã đổi được render lại. Lượt đầu khi cần nhiều ảnh xem trước có thể dùng chung một lần render toàn trang. Đổi trang sẽ xóa bộ nhớ này.

[TINIX] Kết quả kiểm theo từng khung, gồm số mặt giữ được, mức phóng và nền lộ, hiển thị khi đã tính xong. Khi bảng dựng ảnh xem trước, tổng kết vẫn hiện và dòng chưa có ảnh có trạng thái tải riêng. Có thể **Áp dụng riêng** hoặc **Áp dụng dòng đã chọn** trong giai đoạn này. Bảng so các lớp che trong bố cục chỉ áp dụng nhóm đó với dữ liệu đã kiểm, rồi chỉ render lại mặt nạ và kiểm các dòng đã chọn có lớp che thay đổi. Khi nhóm đạt, bảng ghi cả nhóm trong một bước hoàn tác và làm mới các kết quả phụ thuộc.

[TINIX] Lượt làm mới sau khi áp dụng có thể dùng lại mặt nạ vừa render trong bước kiểm nhóm. Bảng đối chiếu đầu vào với cả mặt nạ trong lượt kiểm trước lẫn mặt nạ vừa kiểm nhóm. Nếu các crop còn chờ dẫn đến bố cục lớp che khác, bảng dùng mặt nạ khớp với bố cục đang đánh giá.

[TINIX] Khi nhiều dòng đã chọn cần kiểm lớp che, bảng chạy tối đa hai lượt render mặt nạ song song trên cùng bố cục dự kiến. Chỉ ghi cả nhóm sau khi tất cả dòng cần kiểm đều đạt. Một lượt lỗi hoặc một dòng không đạt sẽ giữ nguyên crop của cả nhóm.

[TINIX] Khi người dùng áp dụng nhóm cần kiểm lớp che, bảng tạm dừng yêu cầu ảnh xem trước đang chạy để nhường hai lượt render cho mặt nạ. Trình render đóng trang xem trước bị hủy, giữ trình duyệt dùng chung và chạy lại ảnh xem trước nếu nhóm bị từ chối. Khi nhóm đạt, bảng làm mới theo bố cục đã áp dụng.

[TINIX] Bảng crop dùng mã phiên bản của lớp và chuỗi tài nguyên để kiểm bố cục, mặt nạ và ảnh xem trước. Mã phiên bản chỉ dùng trong bộ nhớ và không thay nguồn ảnh khi render. Một Web Worker chuẩn bị dữ liệu JSON cho yêu cầu render từ bảng để tránh chuyển chuỗi ảnh lớn sang byte trên luồng giao diện. Lịch sử áp dụng nhóm lưu các trường crop thay đổi của từng khung trong một bước hoàn tác.

[TINIX] Ảnh xem trước crop giải mã PNG rồi lấy từng vùng để tạo ảnh thu nhỏ. Bước này không đọc toàn bộ mảng RGBA của trang. Web Worker đọc alpha của lòng khung và lớp che cho bảng kiểm. Bảng dùng lại lớp phủ vùng an toàn khi khung, crop và lớp che còn khớp, hoặc mã hóa ảnh phủ mới bất đồng bộ. Nếu trình duyệt thiếu hỗ trợ, bước đọc alpha dùng canvas.

[TINIX] Lượt làm mới sau khi áp dụng một nhóm crop render riêng từng vùng xem trước cần cập nhật, tối đa hai vùng song song. Quy tắc này vẫn áp dụng khi ảnh xem trước của lượt đầu bị hủy và bộ nhớ ảnh thu nhỏ còn trống.

[TINIX] `submit_material_feedback` nhận `job_id` của đúng bản đã xem, `summary` và danh sách `issues` tùy chọn với các trường `layer`, `observed`, `expected`. Công cụ trả `feedbackId` và lưu văn bản trong `.runtime/mcp-material/<jobId>/feedback/<feedbackId>/feedback.json`. Chỉ gửi nhận xét, tránh đưa ảnh khách, thông tin khách hoặc URL tải tệp vào báo cáo. Codex đọc báo cáo cục bộ và ghi kết quả bằng hàm `writeFeedbackResult` trong `scripts/tinix-mcp/feedback.mjs`. ChatGPT gọi `get_material_feedback_result` với cả `job_id` và `feedback_id` để đọc trạng thái `pending` hoặc `reviewed` và nội dung. Hai thao tác được công bố qua plugin, còn việc ghi kết quả chỉ thực hiện cục bộ. Báo cáo không sửa bản nháp hay lưu vào thư viện.

[TINIX] `layout.json` phiên bản 1 có thể thêm mảng `decorations`. Mỗi mục dùng `code` dạng `D01`, `source` và `target` như khung ảnh, cùng số nguyên `z` để xếp lớp từ dưới lên. Gán `z` cho cả khung khi cần xen khung với trang trí. Có thể thêm `subjectZ` để đặt một lớp ảnh chủ đạo thay riêng đã có trên canvas vào cùng thứ tự. Mỗi giá trị thứ tự phải duy nhất. Các gói chỉ khai báo khung vẫn dùng được.

[TINIX] Để tự tạo ảnh chủ đạo trên canvas trống, thêm `subject` gồm `target` và `borderMm` tùy chọn, đồng thời khai báo `subjectZ`. `target` dùng tâm, kích thước trước xoay và góc trong hệ tọa độ ảnh mẫu, giống các khung. TinixPoster tạo một lớp giữ chỗ tách nền thay riêng ở đúng thứ tự. Khi trang đã có ảnh chủ đạo, TinixPoster dùng lớp đó và giữ nội dung của lớp.

[TINIX] Gói có thể khai báo khổ in bằng `"print": { "widthMm": 150, "heightMm": 200, "dpi": 300 }`. Khổ in phải cùng tỷ lệ với ảnh mẫu, có tính sai số làm tròn pixel. Khi nhập vào trang trống, TinixPoster đổi kích thước và DPI của trang cùng lượt dựng. Trang đã có lớp giữ khổ hiện tại.

[TINIX] **Kiểm nhanh sau khi nhập ZIP** hiện khổ canvas, DPI, số khung và mảnh trang trí đã có vị trí. Bấm tên một mảnh cần đặt để chọn lớp đó trên canvas. Báo cáo cũng ghi rõ khi gói thiếu khổ in hoặc canvas chưa có vùng ảnh chủ đạo thay riêng.

[TINIX] Trong **Cụm in và cắt**, dùng **Chỉ cắt viền ngoài** cho cụm cắt nổi cần bỏ lỗ cắt bên trong. Tùy chọn áp dụng cho SVG xuất và kiểm mảnh, đồng thời giữ hình in và các phần rời của cụm.

[TINIX] Có thể đặt `"cutOuterOnly": true` trên từng mục trong `decorations` hoặc `frames` của `layout.json` phiên bản 1. Khi ghép được mảnh, TinixPoster bật tùy chọn cắt viền ngoài cho cụm tương ứng. Bỏ trường hoặc đặt `false` để dùng đường cắt mặc định.

[TINIX] Khi chuyển lớp ảnh, bảng thuộc tính dựng lại dữ liệu từ cấu hình ảnh mặc định và lớp đang chọn. Việc thay ảnh liên tiếp giữ đúng cụm in cắt của mỗi khung và lớp ảnh chủ đạo.

[TINIX] Bật **Chỉ hiện khung chưa duyệt** để thu gọn danh sách còn các khung chưa có vị trí hoặc có vị trí chưa duyệt. Bộ lọc giữ số thứ tự mảnh theo sơ đồ và chỉ đổi danh sách đang xem.

[TINIX] Thẻ khung hiển thị **Chưa có vị trí** khi chưa có gợi ý đặt và **Chờ duyệt** khi đã có vị trí chưa được chọn.

[TINIX] Bộ đếm khung chưa có vị trí và chờ duyệt luôn tính trên toàn bộ các khung, kể cả khi đang lọc danh sách.

[TINIX] Bấm vào một bộ đếm để chỉ hiện nhóm khung tương ứng. Bấm lại bộ đếm đang chọn để trở về danh sách đầy đủ.

[TINIX] Bật **Phủ viền khung lên ảnh mẫu** để xem mép ngoài và mép lòng ảnh ở đúng vị trí, kích thước và góc sẽ nhập. So các mép còn nhìn thấy khi khung bị che. Trong lượt duyệt, đánh dấu **Cần kiểm vị trí** ở khung còn lệch để bỏ qua khung đó khi duyệt hàng loạt. Bỏ đánh dấu sau khi đã kiểm hoặc căn lại vị trí.

[TINIX] Trên thẻ đã đánh dấu, bấm **Căn vị trí** để mở thẳng công cụ kéo khung đích cho mảnh đó.

[TINIX] Công cụ nạp vị trí, kích thước và góc hiện tại của khung đã đánh dấu. Kéo bên trong khung để dời mảnh, kéo một tay nắm ở góc để đổi cỡ trong khi giữ tỷ lệ và góc đối diện, hoặc bắt đầu từ ngoài khung để vẽ vùng mới. Thoát trước khi chỉnh sẽ giữ đề xuất và dấu cần kiểm.

[TINIX] Bấm **Hoàn tác lần căn vừa rồi** ngay trong bảng để khôi phục vị trí và trạng thái duyệt trước lần chỉnh gần nhất của khung đang căn.

```json
{
  "version": 1,
  "sheet": { "file": "pieces.png", "width": 1250, "height": 1507 },
  "reference": { "file": "reference.png", "width": 1086, "height": 1448 },
  "frames": [{
    "code": "F02",
    "source": { "x": 382, "y": 24, "width": 370, "height": 362 },
    "target": { "x": 536, "y": 500, "width": 380, "height": 506, "angle": 0 }
  }]
}
```

`source` là hộp alpha trên tấm mảnh tính từ góc trái trên, bằng pixel nguyên. `target.x` và `target.y` là tâm trên ảnh mẫu. `target.width` và `target.height` là kích thước mảnh trước khi xoay, tính theo pixel của ảnh mẫu và không gồm đệm trong suốt. Góc dương xoay theo chiều kim đồng hồ. Có thể khai báo một phần các khung và dùng sơ đồ cho phần còn lại. Giữ một mã cho mỗi khung và lấy tọa độ từ tài liệu nguồn để tránh truyền sai vị trí.

[TINIX] Với khung vòm có lòng trong suốt, công cụ thử bám mép trong gần mã đã ghép. Tâm, chiều rộng, chiều cao và góc được dò từ đường bao của lòng PNG. Nếu mép trong thiếu tín hiệu, giữ gợi ý từ họa tiết. Kết quả vẫn chờ duyệt. Khi áp dụng, lớp giấy và mặt nạ ảnh đi cùng hình học mới, ảnh khách vẫn dùng chế độ phủ khung.

[TINIX] Với Polaroid có lòng chữ nhật và chân giấy rộng, lấy vùng từ mã trên sơ đồ rồi bám bốn cạnh trong trên ảnh mẫu. Điểm bám ưu tiên đoạn có giấy sáng ở phía ngoài và có tín hiệu trên cả bốn cạnh, để giảm nhầm với đường mạnh xuất hiện trong ảnh. Nếu thiếu tín hiệu, giữ gợi ý từ họa tiết để người dùng kiểm và căn lại.

[TINIX] Với khung chân giấy ngắn, phân biệt lòng gần chữ nhật và lòng bo góc từ mặt nạ PNG. Với khung tem, dùng ba cạnh rõ nhất và giữ tâm gần mã trên sơ đồ khi một cạnh bị ảnh chủ đạo che. Với khung bo góc, dùng đường bao cong của mặt nạ và kiểm tín hiệu trên bốn phía. Với các khung đã bám lòng ảnh, dùng alpha của giấy đã xoay để giới hạn vị trí gợi ý trong mép trang. Tất cả gợi ý vẫn chờ người dùng duyệt.

[TINIX] Ô nhãn ngắn chỉ có mã vẫn dùng được khi đọc rõ tiêu đề F0n. Sau khi ghép mã, đối chiếu gợi ý cục bộ với mép lòng ảnh trong ảnh hoàn chỉnh. Với vòm, oval và khung bo góc, thử khoảng tìm rộng hơn quanh nhãn. Nếu ảnh hoàn chỉnh cho một đường bao đủ rõ và gợi ý khác đáng kể, hiện **Căn lại theo ảnh mẫu, cần kiểm**. Người dùng vẫn duyệt trước khi áp dụng.

[TINIX] Khi hai gợi ý cho khung vòm lệch nhau, thử chấm điểm đồng thời mép giấy và mép lòng ảnh ở phần vòm và các cạnh bên. Giữ chiều cao theo sơ đồ trong giới hạn hẹp và tránh để ảnh chủ đạo tạo đáy giả. Gợi ý này mang nhãn **Bám mép giấy và lòng ảnh, cần kiểm**.

[TINIX] Sau khi có gợi ý cho khung vòm đã gán mã, **Đặt điểm đáy vòm** cho bấm giữa mép giấy dưới cùng trên sơ đồ. Công cụ giữ điểm đó trong lúc dò chiều cao, chiều rộng và góc theo các đoạn mép còn thấy. Nếu đáy bị che, người dùng ước lượng vị trí; nếu tín hiệu mép quá yếu, giữ gợi ý cũ. Duyệt vị trí trước khi đưa lên canvas.

[TINIX] Với khung Polaroid hoặc khung tem đã có gợi ý, dùng **Chọn cạnh chuẩn** để kéo từ đầu này đến đầu kia của một cạnh thẳng trong lòng ảnh trên ảnh hoàn chỉnh. Cạnh này chốt một kích thước và hướng cạnh; chiều còn lại dùng kích thước gợi ý và tỷ lệ lòng PNG để ước lượng. Xem trước vị trí rồi duyệt trước khi đưa lên canvas.

### Gợi ý vị trí trên ảnh mẫu

[TINIX] Sau khi tách PNG, nút **Gợi ý vị trí và góc xoay** dò vị trí, tỉ lệ và góc từ pixel gốc của mảnh. Xem tâm từng mảnh trên ảnh mẫu và chọn các gợi ý muốn áp dụng. Các mảnh chưa chọn được đưa lên canvas theo bố cục tấm PNG để căn sau. Vai trò ảnh chủ đạo do người dựng chọn.

[TINIX] Với các mảnh dễ nhầm, chọn **Khoanh vùng tìm** trên thẻ mảnh rồi kéo một khung ngay trên ảnh mẫu. TinixPoster tìm lại tâm, tỉ lệ và góc cho mảnh đó trong vùng đã chọn. Nút **Bỏ vùng tìm** cho phép dò lại trên toàn ảnh.

[TINIX] Sau khi khoanh vùng, chọn **Chỉ hướng** và kéo mũi tên theo trục ngang của mảnh sau khi xoay. TinixPoster thử các góc gần hướng đó trong vùng đã khoanh. **Bỏ hướng** trả mảnh về lượt dò góc tự do trong cùng vùng.

[TINIX] Chọn **Đặt tâm** rồi bấm đúng vị trí trên ảnh mẫu khi đã biết mảnh cần đặt ở đâu. Điểm đó cố định tâm khi tính lại kích thước và góc. **Bỏ điểm tâm** đưa mảnh về lượt dò theo vùng và hướng đã chọn.

[TINIX] Chọn **Kéo khung đích** trên thẻ mảnh rồi kéo hai góc đối diện ngay trên ảnh mẫu. TinixPoster đặt tâm vào giữa khung và phóng mảnh lớn nhất vừa khung theo tỷ lệ gốc, có tính góc đã chỉ hướng nếu có. Có thể dùng khi chưa chạy gợi ý. Lượt gợi ý tiếp theo giữ khung đã đặt. **Đổi khung đích** cho kéo lại và **Bỏ khung đích** trả mảnh về cách dò vị trí thông thường. Khung đích được giữ khi lưu và mở lại phiên dựng cục bộ.

[TINIX] Bật **Cho kéo vượt mép ảnh mẫu** khi đặt giấy chủ ý tràn mép. Vùng xám ngoài nét đứt cho kéo thêm tối đa 25% cạnh ngắn về mỗi phía. Canvas giữ phần đặt vượt mép và cắt hiển thị theo khổ trang. Mở lại khung có phần nằm ngoài ảnh sẽ tự mở vùng kéo đó. Khoanh vùng tìm và các công cụ dò khác vẫn dùng vùng trong ảnh.

[TINIX] Sau khi kéo khung đích, chỉnh **Góc xoay** và **Cạnh ưu tiên** ngay cạnh bản xem trước. **Vừa cả hai chiều** giữ toàn bộ mảnh trong khung. **Theo chiều rộng** hoặc **Theo chiều cao** khớp cạnh đã chọn sau khi xoay, vẫn giữ tỷ lệ gốc nên cạnh kia có thể vượt khung. Góc và cạnh ưu tiên được giữ khi kéo lại khung hoặc mở lại phiên dựng.

[TINIX] **Tách mảnh từ PNG** tự gán **Khung ảnh** khi tìm được một lòng trong suốt lớn, khép kín trong mảnh. Có thể đổi vai trò hoặc bấm **Sửa lòng ảnh tự nhận** để xem đường bao và chỉnh lại. Khi đưa lên canvas, ảnh giữ chỗ nằm dưới PNG gốc và lấn nhẹ dưới viền để tránh khe. Vai trò và đường đã chỉnh vẫn được giữ khi lưu phiên dựng hoặc quét lại mảnh khớp một-một. Nếu PNG còn ảnh minh họa, gán mảnh là **Khung ảnh**, bấm **Khoanh lòng ảnh**, đi theo mép trong và vòng qua nhãn, băng dính, rồi bấm **Dùng lòng ảnh**. Với đường khoanh tay, TinixPoster xóa phần ảnh cũ trong lòng khung trước khi đặt ảnh thay riêng.

[TINIX] Khi mở **Sửa lòng ảnh**, chế độ **Kéo điểm** hiển thị các điểm đã lưu. Chọn mức **Phóng to** đến 400%, cuộn tới đoạn cần sửa rồi kéo điểm. Bản xem trước thay đổi theo đường khoanh. **Hoàn tác kéo điểm** lùi một lượt kéo, còn **Dùng lòng ảnh** áp dụng đường sửa vào phiên dựng.

[TINIX] Bật **Kéo đoạn mép** để kéo các điểm liền nhau theo đường khoanh trong một lượt. Chọn đoạn 8, 16 hoặc 32 px theo kích thước ảnh mảnh gốc. Điểm đang kéo dịch đủ, các điểm về hai đầu đoạn dịch ít dần. Một lần hoàn tác khôi phục toàn bộ điểm của lượt kéo.

[TINIX] Với vệt dài, bật **Chọn hai đầu đoạn** rồi bấm hai điểm trên đường khoanh. Đoạn màu xanh là phần sẽ dịch, mặc định theo cung ngắn hơn. Dùng **Đổi phía đoạn** nếu cần cung còn lại. **Khóa vùng băng dính** cho kéo khung bảo vệ chi tiết ngay trên mảnh. Các mép chạm vùng khóa giữ nguyên, và đường khoanh không kéo xuyên qua vùng đó. Bản xem trước cập nhật trong khi kéo. Đường khoanh đã chỉnh được lưu khi bấm **Dùng lòng ảnh**. Vùng khóa dùng trong lượt sửa đang mở.

[TINIX] Với góc bo, bật thêm **Kéo vuông góc với mép** sau khi chọn hai đầu đoạn. Kéo vào hoặc ra khỏi mép tại một điểm. TinixPoster dùng độ dịch vuông góc ở điểm kéo cho toàn đoạn, theo đường vuông góc riêng tại mỗi điểm. Độ dịch giảm dần về hai đầu và giữ nguyên vùng đã khóa.

[TINIX] Dùng **Làm mượt đoạn đã chọn** để giảm khấc sau khi kéo. Bản xem trước cập nhật ngay, hai đầu đoạn và các mép chạm vùng khóa giữ nguyên. Mỗi lần bấm giới hạn dịch chuyển ở 2 px của ảnh mảnh gốc. **Hoàn tác làm mượt** trả lại đường khoanh trước lần bấm. **Dùng lòng ảnh** lưu đường đã duyệt.

[TINIX] Chọn hai đầu đoạn, bấm **Lấy màu viền giấy** rồi lấy mẫu ở phần giấy sạch gần mép trong. Đường cam cho xem gợi ý khi tìm thấy chuyển tiếp giấy–ảnh gần nhiều điểm kề nhau. Hai đầu và vùng khóa giữ nguyên. Dùng **Áp dụng gợi ý mép** để nhận đường cam hoặc **Bỏ gợi ý mép** để giữ đường hiện tại. Khi màu giấy và ảnh khó phân biệt, TinixPoster báo thiếu dấu hiệu.

[TINIX] Dùng **Xếp lớp trên ảnh mẫu** để xem các mảnh chồng lên nhau. Chọn mảnh trên bản xem trước hoặc trong danh sách, chọn một mảnh làm mốc rồi bấm **Đặt dưới** hoặc **Đặt trên**. Canvas dùng đúng thứ tự đã xem trước.

[TINIX] Trong **Xếp lớp trên ảnh mẫu**, chọn nhãn cần đọc rõ rồi bấm **Tìm mảnh che chữ**. TinixPoster đo phần nét đậm bị các mảnh phía trên che và đề xuất đưa từng mảnh xuống làm lớp lót. Kiểm lại phần chữ và bố cục sau khi áp dụng gợi ý.

[TINIX] **Kiểm phần bị che** đo phần diện tích đục bị che trên mảnh trang trí hoặc khung ảnh đã chọn. Xem gợi ý trên ảnh mẫu trước khi đưa mảnh che xuống làm lớp lót, vì băng keo và các chi tiết chồng mép có thể được đặt có chủ ý.

[TINIX] Trong **Xếp lớp trên ảnh mẫu**, chọn mảnh rồi bấm **So mép với ảnh mẫu**. TinixPoster so màu tại vùng giao sau khi căn cục bộ bản xem trước, hiển thị cả thứ tự đã khớp và gợi ý cần duyệt. Chỉ dùng gợi ý khi mép và màu trên ảnh mẫu đủ rõ để phân biệt hai mảnh.

[TINIX] Khi **So mép với ảnh mẫu** thiếu dấu hiệu, chọn hai mảnh trong **Xếp lớp trên ảnh mẫu**, bấm **Khoanh mép bị ngắt** rồi khoanh cả đoạn viền còn nhìn thấy và phần giấy bên cạnh. Một vùng quá hẹp có thể thiếu độ dài mép để so.

[TINIX] **Khoanh mép bị ngắt** kiểm vùng gốc trước. Khi thiếu dấu hiệu, TinixPoster thử nới từng cạnh tối đa hai lượt, giới hạn lượt cuối ở 2,4% cạnh ngắn ảnh mẫu. Khung nét đứt đánh dấu vùng gốc, khung liền đánh dấu vùng đã kiểm.

[TINIX] Khi khoanh mép bị ngắt, dấu hiệu của mảnh phía trên cần được đối chiếu với mảnh còn lại tại cùng đoạn mép. TinixPoster tìm phần mảnh dưới kéo qua đường giao và khớp màu ở phía còn lộ trên ảnh mẫu rồi mới hiện gợi ý thứ tự.

[TINIX] Khi cả hai cách xếp trên/dưới cùng có dấu hiệu tại mép giao, chỉ gợi ý nếu một cách khớp rõ hơn. Vùng còn mơ hồ được giữ để người dựng kiểm trực tiếp trên ảnh mẫu.

[TINIX] Khi hai viền sáng gây nhầm, TinixPoster có thể dùng các ô màu lặp lại của băng caro để phân biệt. Gợi ý theo họa tiết vẫn cần dấu hiệu của cả hai mảnh tại cùng mép giao.

[TINIX] **Tách mảnh từ PNG** vẫn tự chọn ngưỡng khi mở ảnh. Nếu bản xem trước có vệt nhỏ tách rời, bật **Lọc vệt alpha rời** để quét lại ở ngưỡng hiện tại. Chức năng chỉ bỏ vùng alpha dưới 16, rộng hoặc cao tối đa 2 pixel và đứng rời ở ngưỡng 4. [TINIX] Khi quét lại cùng PNG, TinixPoster giữ vai trò, vùng tìm, hướng, điểm tâm và thứ tự lớp cho mảnh ghép được một-một với kết quả trước. Khi chỉ lệch nhẹ ở viền, vùng pixel chung phải đạt ít nhất 97% vùng hợp và mép chỉ lệch tối đa 3 pixel. Mảnh đổi viền vẫn được đánh dấu **Cần kiểm lại**. Mảnh mới, tách hoặc gộp cần gán lại thiết lập. Khi thay PNG, TinixPoster bắt đầu danh sách mới.

[TINIX] Trong hộp thoại đang mở, quay lại một cấu hình ngưỡng và lọc gần đây sẽ khôi phục thiết lập của mảnh xuất hiện lại nếu vùng pixel khớp chính xác. Mảnh còn hiện diện giữ chỉnh sửa mới nhất. Bộ nhớ giữ tối đa ba cấu hình gần nhất và được xóa khi đổi ảnh nguyên liệu hoặc ảnh mẫu.

[TINIX] Nút **Lưu phiên dựng vào bản nháp** và thao tác đóng hộp thoại giữ ba tệp đã chọn, ngưỡng, tùy chọn lọc, vai trò, vị trí và thứ tự lớp trong trang hiện tại. Mở lại hộp thoại trong bản nháp hoặc tệp `.tinix.zip` đã lưu để tiếp tục. TinixPoster lưu các pixel theo đoạn liên tiếp và giữ tối đa ba cấu hình quét gần đây. Khi đưa mảnh lên canvas, phiên đang dựng được thay bằng các lớp thành phẩm. Dữ liệu phiên dựng được bỏ khỏi bản lưu vào thư viện mẫu.

## Scrapbook A–Z · P1

[TINIX] `prepare_generated_scrapbook_workflow` dùng catalog tài nguyên theo batch để dựng đồng thời demo và kit đã kiểm từ một manifest. MCP giữ hash preview, manifest và ZIP; khi duyệt, dùng đúng bytes ZIP của demo đã chọn. Luồng nhập ZIP phân lớp cũ vẫn được giữ. Xem hợp đồng, kiểm Skill và lệnh thử tại `scripts/tinix-mcp/SCRAPBOOK-WORKFLOW.md`.

## Scrapbook A–Z · P2

[TINIX] `audit_scrapbook_source` kiểm bằng alpha trong kit, kiểm nguồn tĩnh và bảy sentinel. `repair_scrapbook_source_asset` chỉ thay từ nguồn sạch đã kiểm lên một workflow mới, giữ hash và báo cáo trước/sau để duyệt. Xem điều kiện bàn giao và lệnh thử trong `scripts/tinix-mcp/SCRAPBOOK-WORKFLOW.md`.

[TINIX] Bằng chứng RGB trùng ảnh minh họa chặn bàn giao và chặn dùng làm donor ngay cả khi hash nguồn đã được đánh dấu tin cậy. Nền được kiểm trên màu RGB thật sau bước exporter bỏ alpha.

## Scrapbook A–Z · P3

[TINIX] MCP 1.3.0 thêm `orchestrate_scrapbook_workflow` với QA nguồn trước preview, biên nhận từng thao tác và bàn giao theo hash. QA yêu cầu biên nhận sinh thủ tục khi thiếu mẫu RGB. Công cụ băm gói Skill thật trên host trước khi tạo batch. Xem hợp đồng tại `scripts/tinix-mcp/SCRAPBOOK-WORKFLOW.md`.

## [TINIX] Nghiệm thu xuất ZIP từ job đã thay ảnh

QA dựng ngược ghép nền PNG bán trong suốt lên trắng như bộ nhập trước khi so với render đã lưu. Smoke test gắn lại ảnh với thuộc tính crop của từng khung trong job rồi so alpha SUBJECT sau giải mã. Gói nguyên liệu v1 vẫn dùng khung giữ chỗ. Bản nháp QA có ảnh khách chỉ nằm trong runtime cục bộ.

[TINIX] Harness GUI thay ảnh bảy lớp dùng menu Tệp để lưu/mở lại tệp dự án trong thư mục tạm. Sau khi xóa design QA, harness truy vấn lại đúng ID để xác nhận bản ghi đã biến mất.

[TINIX] Hợp đồng P4 giữ preview trước duyệt và khóa SHA cho preset ren thêu đã bật. Nguồn có manifest Mixed Handcut v1 phải trả kết quả hình học đạt qua các cổng kiểm. Stdio trả SHA checkout và generator cho prepare/status để đối chiếu runtime.

[TINIX] Preflight staging một lệnh kiểm 19 công cụ MCP, prepare hai demo tổng hợp, ZIP SHA-256 và dựng ngược từ layout. Chạy trong linked worktree riêng không có Materials runtime, chỉ giữ báo cáo QA, không gọi renderer. Xem lệnh trong `scripts/tinix-mcp/SCRAPBOOK-WORKFLOW.md`.

<!-- [TINIX] Backup timestamp directories are claimed exclusively. Archive verification matches every eligible file and verifies restored bytes before retention. An empty eligible tree is valid only if the source inventory is empty. -->

[TINIX] Backup Windows có đường dẫn Unicode dùng Python 3.11+ chuẩn để tạo tar PAX UTF-8 và đối chiếu SHA-256 sau khôi phục cách ly. Ca ASCII giữ System32 tar. Xem điều kiện môi trường và lệnh phục hồi offline trong `scripts/TINIX-BACKUP-RECOVERY.md`.

- [TINIX] Khung SUBJECT giữ alpha PNG sẵn có theo byte định dạng và alpha giải mã, cắt vùng alpha=0 ngoài hộp. Ảnh đục vẫn dùng engine tách nền hiện hành. Drag, Thay ảnh và tự áp dụng mẫu đi qua cùng hàm.
`[TINIX]` SUBJECT thay ảnh được ghi vào hoàn tác sau khi đã xử lý PNG và viền. Tự áp dụng chuẩn bị lớp ảnh trước khi chèn trang, để một lượt Undo bỏ đúng trang mới và Redo lấy lại ảnh đã hoàn thiện.
## Đồng bộ font TinixPoster sang Windows

`npm run tinix:sync-windows-fonts -- --dry-run` xem trước; `npm run tinix:sync-windows-fonts` cài các font chưa đăng ký cùng tên vào tài khoản Windows hiện tại. Lệnh quét `service/static/fonts` (TTF, OTF, WOFF, WOFF2, kể cả thư mục con), chuyển WOFF/WOFF2 sang TTF/OTF, không ghi đè font đã có hoặc xóa font. Cần Python cùng `fontTools` và `brotli`; font trùng tên được bỏ qua, kể cả khi nội dung khác. Nếu ứng dụng chưa thấy font mới, đóng và mở lại ứng dụng. `TINIX_FONT_DIR` cho phép chọn thư mục nguồn khác khi kiểm thử. Lệnh `tinix:winfonts` hiện có đi theo chiều ngược lại, từ Windows vào TinixPoster.

Sau khi thêm font thành công trong Quản lý font, thông báo gợi ý lệnh đồng bộ Windows và lưu ý font từ URL ngoài cần có tệp cục bộ; chỉnh font không hiện thông báo. Đồng bộ hỗ trợ cả WOFF tải lên từ giao diện, chuyển thành TTF/OTF trước khi cài.

## Tìm và chọn asset trong thư viện

- [TINIX] Enter và nút kính lúp gửi cùng một form trong Chất liệu, Chữ và Ảnh. Trước đây ô tìm chỉ cập nhật v-model, callback Chất liệu thay danh mục thật bằng tiêu đề kết quả và `design/material` bỏ qua tham số tìm. API chuẩn hóa chữ hoa/thường, dấu tiếng Việt (gồm đ/Đ) và khoảng trắng. Chất liệu và Ảnh tìm trên tên và tag hiện có rồi mới phân trang, Chữ tìm trên tiêu đề thành phần trước khi phân trang. Mỗi lần tìm hoặc xóa từ khóa quay về trang 1 của phạm vi đang mở. Phản hồi cũ không được ghi vào phiên tìm mới.
- [TINIX] Thẻ hiển thị tên catalog và phần Thiết lập → Thư viện tra cứu tên theo mã thành phần hoặc cặp danh mục/URL gốc, kể cả với bản thiết kế cũ. Khi chèn, Layer dùng tên catalog. Thẻ mask dùng nền xám riêng, lề 10 px và `object-fit: contain`. Canvas tiếp tục dùng URL gốc làm mặt nạ.
- [TINIX] API danh sách Chữ trả thêm trạng thái dựa trên cấu trúc lớp. `w-text` là chữ live (cờ `editable` chỉ là trạng thái soạn hiện tại). Chữ ảnh nhận diện bằng vai trò chữ của lớp hoặc cặp UUID `fixed-label-…` / `fixed-label-…-image` có quan hệ cha–con trong dữ liệu bảng chữ cố định cũ. Thành phần có cả hai loại được ghi là sửa được một phần. Ảnh giấy đi cùng chữ live không làm đổi nhãn. Dữ liệu thiếu dấu hiệu có nhãn chưa xác định.
- [TINIX] `npm run tinix:test-ui -- library` chạy ba ca hồi quy trên Chromium với catalog tổng hợp trong SQLite tạm. Ca tìm kiếm đi qua API thật của nhánh và kiểm mục thứ 41, hai cách gửi và việc xóa từ khóa. Ca mask kiểm pixel của cả ba dáng trắng. Ca chữ mở bảng giấy từ thư viện và sửa lớp chữ ngay trên canvas. Kết quả từng ca nằm trong `.runtime/ui-tests/results.json`. Ca kéo nền cũ dùng điểm nằm trên vùng canvas trống để tránh thanh ảnh và nút điều khiển artboard.

## Kiểm thử giao diện khung ảnh

- [TINIX] `npm run tinix:test-ui -- image-frame` dùng nhấp đúp thật trên canvas để mở chế độ chỉnh ảnh. Ca kiểm kéo khung bên ngoài chế độ chỉnh và kiểm riêng kéo ảnh, phóng bằng tay nắm góc, xoay, đổi cách vừa ảnh, đặt lại và thoát. Ca cũng kiểm hoàn tác phóng ảnh bằng bàn phím và luồng vai trò ảnh liên kết. Lệnh `npm run tinix:test-ui` chạy ca `image-frame/double-click-edit` trong cùng runner. Trạng thái và `durationMs` của ca được ghi vào `.runtime/ui-tests/results.json` ngay cả khi chạy riêng hoặc khi ca thất bại.

- [TINIX] Ca `undo/feedback` giả lập bộ hẹn giờ 8 giây của thông báo trong Chromium ở hai phép kiểm hover và tự đóng. Ca vẫn kiểm các thao tác hoàn tác, nút đóng thủ công và dữ liệu lớp. Kiểm thêm thông báo còn hiện ở 7.999 ms và tự đóng ở 8.000 ms. Các bộ hẹn giờ ngắn của giao diện tiếp tục chạy theo thời gian thực.

- [TINIX] Ca `menu/menu` chờ menu con mở, menu lệnh đóng, trạng thái lớp render và vùng kéo chọn xuất hiện hoặc biến mất. Khi hoàn tác/làm lại, ca đợi trạng thái lớp và chọn trang hoàn tất trước thao tác kế tiếp. Các phép kiểm hiện có giữ nguyên. Cấu hình chờ này chỉ dùng cho ca `menu/menu`.

## Nhấp đúp qua viền giấy của khung ảnh F02

- [TINIX] Chromium gửi nhấp đúp tới hộp của ảnh viền dù pixel tại lòng khung trong suốt. Editor kiểm alpha tại điểm nhấp trên các lớp cùng nhóm, theo biến đổi hiện tại của canvas, rồi chỉ chuyển sang ảnh khi điểm đó nằm trong mask. Vùng viền đặc và vùng ngoài mask giữ cách xử lý cũ. Ca image-frame kiểm khung có xoay, cả ba vùng và thao tác chọn đúng lớp.

- [TINIX] `node scripts/tinix-selftest/frame-photo-live.cjs --app http://127.0.0.1:7022 --db <poster.db> --out .runtime/frame-photo` kiểm hai mẫu catalog #74 và #75 trên bản frontend thử có luồng in. Runner mở cơ sở dữ liệu ở chế độ chỉ đọc và chặn các yêu cầu ghi hoặc xuất in. `latest.json` ghi `photo` và `printDialog` riêng cho mỗi mẫu. Mỗi bước có `status`, `durationMs` cho toàn bước và `openDurationMs` từ thao tác mở đến khi giao diện hiện hoặc hết hạn. Thời gian mở để `null` khi chưa thử thao tác. Nếu lỗi chuẩn bị làm cả bước không chạy, báo `BO_QUA` và để cả hai thời gian `null`.
- [TINIX] Khi luồng in lỗi, `printDialog.failedOperation` ghi mã thao tác ổn định (`id`), tên thao tác (`label`), cờ `timedOut` và giới hạn chờ `timeoutMs` nếu thao tác có cấu hình. Báo cáo phân biệt các nút Xuất, Bộ tờ in cắt dán, Tiếp tục, lúc chờ hộp thoại hiện, các bước xác minh trong hộp thoại và bước đóng. Tên thao tác cũng xuất hiện trong `errors`.
- [TINIX] Sau khi mở hộp thoại Xuất, F02 chờ nhóm định dạng đã hiện và có lựa chọn. Nếu thiếu “Bộ tờ in cắt dán”, bước `check-print-bundle-format` ghi `PRINT_BUNDLE_FORMAT_MISSING`, các định dạng đang có, và `timedOut: false`. Hết thời gian chờ danh sách và hết thời gian chờ khi bấm định dạng đã có vẫn được ghi ở các bước riêng.
- [TINIX] `node --test scripts/tinix-selftest/frame-photo-formats.test.cjs` chạy hai ca Chromium nhanh với danh sách định dạng giả lập. Hai ca dùng cùng hàm kiểm và ghi kết quả của F02. Ca có định dạng chờ danh sách sẵn sàng rồi kiểm mở và đóng hộp thoại in. Ca thiếu định dạng kiểm mã lỗi, danh sách hiện có và cờ hết hạn. Lệnh không cần mở TinixPoster hay đọc catalog.
- [TINIX] Bộ kiểm trước phát hành `npm run tinix:test` chạy cả hai ca nhanh F02 trong nhóm **F02: danh sách định dạng xuất in**. Workflow TinixPoster CI dùng cùng lệnh. Nếu một ca thất bại, nhóm F02 và toàn bộ lệnh báo lỗi.

### Deploy frontend local và kiểm nhập Material v2

[TINIX] Khi service TinixPoster đang phục vụ frontend ở `127.0.0.1:7001`, chạy tại thư mục gốc repo bằng PowerShell.

```powershell
$env:VITE_ENABLE_MATERIAL_V2 = 'true'
npm run tinix:deploy-frontend
```

Lệnh build vào thư mục tạm, chép asset trước rồi thay `dist/index.html`. Mỗi lượt deploy ghi mã riêng trong HTML, kể cả khi nội dung build trùng bản trước. Dùng `-- --dist <thư-mục-thử>` để thử xuất sang thư mục khác. Khi service chạy mã có trình theo dõi, mỗi hash frontend mới kích hoạt một lượt kiểm, với `buildSha256` trong báo cáo khớp `deployedSha256` của lệnh deploy.

Đặt đúng ZIP kiểm thử tại `.runtime/frame-photo-fixtures/locked-material.zip`. SHA-256 đã xác thực là `07564ff1a487e9a9d04186c8464e23f8610b132f2abdb8cf56fefabe4ccd31ec`. Nếu chưa có fixture local, lượt tự động ghi `BO_QUA` cho Material v2; F02 vẫn chạy. Lệnh thủ công `node scripts/tinix-selftest/frame-photo-live.cjs --material-v2` yêu cầu ZIP hợp lệ.

Báo cáo tự động nằm ở `.runtime/frame-photo-7001-auto/latest.json` và thư mục `material-v2-history/` bên cạnh. `materialV2.importDurationMs` đo từ lúc chọn ZIP đến khi canvas tải xong; mỗi báo cáo ghi SHA ZIP, SHA frontend và kết quả đối chiếu catalog. Trình kiểm dùng phiên trình duyệt riêng và chặn yêu cầu ghi.

## Preflight trước khi chuyển cổng production

- [TINIX] `scripts/tinix-release-preflight.ps1` chọn một đường dẫn Node tuyệt đối. Lệnh kiểm tiến trình đang chạy và tiến trình con cùng trả đúng executable; đồng thời xác minh SHA index trên service thử localhost với DB và static tạm.
- [TINIX] `scripts/tinix-release-requests.mjs` dùng chung phép phân loại với bộ kiểm trình duyệt khi phát hành A9. Chỉ POST rỗng đến đúng endpoint warmup cùng origin được phân loại là thao tác trong bộ nhớ. Preflight yêu cầu HTTP 204 và kiểm SHA của mọi tệp DB/static trước và sau.
- [TINIX] Quy trình A9 cục bộ gọi preflight trước khi dừng listener production. Chạy `activate.ps1 -PreflightOnly` trong thư mục bàn giao cục bộ để chỉ kiểm candidate, hoặc gọi script PowerShell trong repo với `-ReleaseRoot`, `-IndexSha256` và `-Port`. Kết quả khác PASS chặn bước chuyển cổng.
- [TINIX] Báo cáo preflight ghi `timingsMs.backendStartup` từ lúc gọi tiến trình backend đến khi service báo đã lắng nghe, và `timingsMs.rendererWarmup` từ lúc gửi POST đến khi đọc xong phản hồi HTTP 204. Hai số đo dùng đồng hồ đơn điệu và không gồm bước đối chiếu SHA.

### Preflight font Material v2 cho Bản 05

- [TINIX] Dùng lệnh phát hành Bản 05 dưới đây trước khi chuyển cổng. Lệnh luôn truyền `-MaterialV2ReviewRoot` vào preflight và yêu cầu kết quả đạt cho cả D01 và D04. Mặc định dùng `D:/TinixCreativeStudio/projects/STILL-HERE-001`. Nếu đặt hồ sơ ở máy khác, chỉ định `-MaterialV2ReviewRoot` với gốc dự án tại máy đó. Bản build cần bật `VITE_ENABLE_MATERIAL_V2=true`. Gốc dự án chứa ZIP trong `MATERIAL-V2-WINDOWS-QA-02` và Draw Owner trong `POLAROID-VI-REVIEW-05`. Hai tệp được ràng buộc bằng SHA-256.

```powershell
./scripts/tinix-release-material-v2-review05.ps1 -ReleaseRoot $releaseRoot -IndexSha256 $indexSha256 -Port 17207 -ReceiptPath $qaReceipt
```

- [TINIX] Khi đã được phép chuyển cổng, dùng cùng lệnh với `-ReceiptPath $qaReceipt -SwitchScript $activationScript` và cùng `-ReleaseRoot` / `-IndexSha256`. Biên nhận ghi đường dẫn importer Chromium thực tải cùng SHA-256 đối chiếu với HTTP mới và tệp build. Lệnh yêu cầu D01 và D04 đạt, rồi đọc lại SHA của `dist/index.html` và bundle importer ngay trước khi gọi script kích hoạt. Biên nhận thiếu chứng cứ bundle cần chạy lại Windows QA. Script kích hoạt nhận `-ReleaseRoot` và `-IndexSha256` đã xác minh.
- [TINIX] `./scripts/tinix-release-material-v2-review05.test.ps1` chạy trên Windows CI. Bài kiểm dùng build tạm và script chuyển cổng mô phỏng. Build khớp phải gọi script một lần. Sửa riêng bundle và giữ nguyên SHA của index phải bị chặn, với số lần gọi thêm bằng 0.
- [TINIX] Bài kiểm đọc ba hồ sơ font từ API production và xác nhận tệp font theo SHA. Backend cô lập phải trả lại hồ sơ giống hệt qua API trước khi Chromium nhập ZIP và render Draw 1×. Dữ liệu font thử chỉ nằm trong thư mục tạm của preflight.
- [TINIX] Xem `materialV2Typography.regions.D01` và `D04` trong JSON. Mỗi vùng ghi số pixel có ít nhất một kênh RGB lệch trên 20 mức, giới hạn đã duyệt, MAE RGB thang 0–255 và lệch kênh lớn nhất. D01 đạt khi có tối đa 12.500 pixel lệch và D04 đạt khi có tối đa 4.100 pixel lệch. Chỉ cần một vùng vượt giới hạn, preflight trả `FAIL` và mã thoát khác 0, kèm báo cáo đo. Lỗi thiếu hoặc lệch hồ sơ, SHA, nhập ZIP hay Draw làm preflight thất bại. Preflight chung vẫn chạy được khi không chọn bài kiểm Bản 05.

### Khởi động A9 bằng Node đã qua preflight

- [TINIX] Khi bản A9 có marker `active`, launcher đọc `preflight-last.json`, kiểm đường dẫn và phiên bản Node rồi gọi ts-node trực tiếp bằng executable đó. Bản phát hành được giữ nguyên qua lần khởi động lại. Báo cáo preflight thiếu hoặc Node đổi phiên bản thì dừng khởi động A9.
- [TINIX] Launcher mở watcher riêng cho bản A9 đã ghim. Watcher dùng bộ kiểm F02/Material v2 ở chế độ chỉ đọc và lưu báo cáo. Nó không quyết định phát hành, thay frontend hoặc ghi catalog. Launcher giữ đường khởi động hiện có cho checkout không ghim A9.

### Kiểm bundle Chromium khi nhập GUI A9

[TINIX] `scripts/tinix-a9-gui-check.mjs` kiểm ZIP A9 qua nút nhập v2, Save/Reopen và Draw. Bộ kiểm phát hiện URL script entry và importer từ phản hồi Chromium. Với mỗi script, SHA-256 của Chromium, phản hồi HTTP mới và tệp trong `dist` phải trùng. Index đang phục vụ cũng phải khớp tệp release trước và sau lượt kiểm.

```powershell
node scripts/tinix-a9-gui-check.mjs --app http://127.0.0.1:7033 `
  --release $releaseRoot --out $qaOutput --archive $a9Zip `
  --approved-draw $approvedDraw --review-lock $reviewLock `
  --baseline $lockReceipt --db $protectedCatalogDb
```

[TINIX] `--release` trỏ tới gốc bản đang phục vụ, có `dist/index.html`. Biên nhận `--baseline` chứa `locks.zip`, `locks.draw`, `locks.reviewLock` và `catalog81` với `version`, `layoutSha256`, `rowSha256`. Catalog được mở chỉ đọc. Mỗi lượt tạo thư mục kết quả riêng dưới `--out`; nên đặt tại `.runtime/` vì bản Save/Reopen và Draw có thể chứa ảnh riêng tư.

### Kiểm GUI A9 khi khởi động launcher

[TINIX] Watcher của bản A9 đã ghim chạy một lượt kiểm GUI A9 sau khi frontend sẵn sàng, rồi tiếp tục theo dõi F02. Đặt `a9-gui-qa.json` cạnh thư mục `release` trong thư mục ghim cục bộ. Tệp cấu hình nhận bốn đường dẫn `archive`, `approved-draw`, `review-lock` và `baseline`; đường dẫn tương đối tính từ tệp cấu hình. Watcher lấy cổng, thư mục release và DB của chính service đang theo dõi.

[TINIX] Báo cáo nằm ở `.runtime/a9-gui-<cổng>-auto/startup-*/startup.json` và dẫn đến báo cáo GUI chi tiết. Thiếu cấu hình ghi `SKIP`, lỗi ghi `FAIL`. Kết quả không điều khiển service, frontend hoặc rollback. Giữ cấu hình và toàn bộ thư mục kết quả ngoài Git.

### Material v2 giữ kiểu chữ và cụm in

- [TINIX] Build Windows QA tối thiểu `2.0.1-material-v2-qa.1` đọc `liveText.fontStyle`, `printGroup` và `cutOuterOnly`; bật `VITE_ENABLE_MATERIAL_V2=true` khi build. Kiểu nghiêng của nét chữ dùng thuộc tính CSS của widget chữ, độc lập với góc xoay lớp. Font thư viện được so SHA-256 trước khi mở.
- [TINIX] Cụm in dùng các lớp độc lập theo z-order. Bộ xếp áp kiểu cắt ngoài cho toàn mảnh khi một lớp gốc cùng cụm khai báo true. Các lớp bóng chỉ xem trước bị loại khỏi tờ nền và tờ cắt. Draw thành phẩm vẫn giữ các lớp này.
- [TINIX] Tái sử dụng đường xuất ráp đã dùng trong hồ sơ Windows Bản 05. `PrintBundle.vue`, khóa i18n và service xuất ảnh chuyển khoảng lùi SVG vào tác vụ xuất, rồi dùng đường cắt cuối để dựng nét đứt lùi 2 mm và đánh số trên nền/tờ cắt. Xem `docs/MATERIAL_V2_FORMAT.md` cho hợp đồng và tương thích.
- [TINIX] `scripts/tinix-sample-draw-layers.mjs` chuẩn hóa các PNG ảnh độc lập bằng Draw 1× trên nền trong suốt. Tách ảnh và mask khi lấy mẫu slot, lưu SHA của PNG, thiết kế nguồn và frontend trong `sampling.json`. Bản PNG đã đúng kích thước giữ byte nguồn.
- [TINIX] Khi tích hợp vào production, giữ chế độ chỉ xem trước trong hộp thoại Bộ in và trên canvas nền sạch, cờ lưu mẫu từ ZIP Material v2 cũ, chỗ dư cho chân chữ và cache contour gốc của bản Windows đang chạy. Bộ xếp vẫn áp cờ cắt ngoài ở cấp mảnh vật lý.

## Viền SUBJECT khi thay ảnh

- [TINIX] Editor lấy kiểu, độ dày và màu từ `subjectBorder` của từng ô khi thay ảnh. Các ô cũ dùng `templateBorderMm` nếu chưa có preset. Khung `subjectFrame` giữ vị trí neo.
- `stickerBorder` lưu kiểu, màu, mm và nguồn PNG chưa viền. Viền cotton dùng tệp thớ tổng hợp `src/utils/tinix/assets/cotton-relief.png`. Gói dự án lưu cả ảnh viền lẫn nguồn để mở lại và sửa tiếp.
- Trên mẫu có artwork SUBJECT đã ghép sẵn, editor lưu preset để áp lên lần thay ảnh tiếp theo.

- [TINIX] Chạy `npm run tinix:test-ui:subject:live -- --app http://127.0.0.1:7001 --build <sha256-index> --archive <zip-A9> --out <thư-mục-mới>`. Thêm `--dist <dist>` để kiểm bản ứng viên với catalog chỉ đọc trước khi triển khai. Bài kiểm dùng bản sao #88 và PNG tổng hợp, thử cả preset cotton ngà 1 mm lẫn ô cũ 2,5 mm, buộc editor phục hồi hai PNG từ ZIP và đối chiếu SHA của Draw. Mọi thao tác ghi chỉ đến cổng QA trong bộ nhớ hoặc thư mục kết quả cục bộ.

## Danh sách mẫu cắt dán dạng gọn `?lite=1` (2026-12-10)
- Sự cố: `GET /api/tinix/collage-templates` trả dữ liệu đầy đủ của mọi mẫu (ảnh nhúng base64) trong một chuỗi JSON. Ở 17 mẫu chuỗi đã ~525 triệu ký tự, sát giới hạn chuỗi V8 (~537 triệu); thêm mẫu thứ 18 (~21,5 MB) làm service báo `Invalid string length` (500) và trang chủ không tải được mẫu nào. Trình duyệt cũng không parse nổi chuỗi cỡ đó.
- `service/src/tinix/collagePreview.ts` (mới) + `collageTemplates.ts`: `GET /api/tinix/collage-templates?lite=1` trả thông tin thẻ (không có `data`) kèm `preview`: bố cục giữ nguyên, ảnh nhúng ≥ 24.000 ký tự thu nhỏ theo trang 320 px (WebP), bỏ `global.record` (ảnh duyệt A9 ~7 MB mỗi mẫu). Bộ nhớ đệm theo (id, version, updated_at); chỉ đọc `data` từ DB khi chưa có đệm. Đo với 18 mẫu: 546 MB → 5,9 MB; lần đầu sau khởi động ~14 giây, sau đó ~0,7 giây.
- `TemplateLibrary.vue`: tải danh sách gọn, thẻ dựng từ `preview`; bấm mẫu mới lấy dữ liệu đầy đủ qua `GET /:id`.
- `scripts/tinix-cli.mjs`: `templates get --kind collage` và `drafts … --kind collage` lấy theo `GET /:id`; `status` và `templates list --kind collage` dùng `?lite=1` (kết quả có `preview` thay cho `data`).
- [TINIX] Danh sách gọn là mặc định cho `GET /api/tinix/collage-templates`; `?lite=1` trả cùng kết quả. Script kiểm thử vòng đời tra ID trong danh sách rồi tải dữ liệu thiết kế qua `GET /api/tinix/collage-templates/:id`.
- [TINIX] Chạy `node scripts/tinix-custom-template-e2e.cjs` với `TINIX_APP_URL` trỏ đến cổng thử nghiệm localhost và `TINIX_TEST_DB` trỏ đến bản sao SQLite mà service thử nghiệm đang dùng. Bài kiểm dựng trang thử từ thiết kế #41, dùng **Tệp → Lưu thành mẫu mới**, mở thẻ trong thư viện, lưu đè và mở lại trong phiên trình duyệt mới. Nó kiểm tra ảnh giữ chỗ, nền liên kết, phiên bản và dữ liệu nguồn, rồi dọn bản ghi thử.
- [TINIX] `scripts/tinix-release-preflight.ps1` chạy bài kiểm vòng đời mặc định sau bước warmup và ghi kết quả vào `catalogLifecycle`. Truyền thêm `-CatalogDbPath <đường-dẫn-tuyệt-đối-tới-poster.db>` để kiểm trên catalog thực tế. Preflight đọc nguồn ở chế độ chỉ đọc và chép các mẫu đang dùng, nhóm và thiết kế #41 vào SQLite tạm. Khi không truyền đường dẫn, preflight dùng dữ liệu tổng hợp. Lưu hoặc mở lại thất bại làm preflight thoát lỗi. Service và dữ liệu tạm được dọn sau khi kiểm tra.
- [TINIX] Với `-CatalogDbPath`, Chromium mở thẻ mẫu #82 từ thư viện, xác nhận API chi tiết trả HTTP 200 và đối chiếu đúng 53 mã lớp trên canvas với SQLite. Kết quả nằm ở `catalogLifecycle.sample82`. Thiếu mẫu hoặc thiếu lớp làm preflight thất bại.
