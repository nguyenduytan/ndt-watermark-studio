# NDT Watermark Studio · 1.0.0

## Windows x64

Chạy NDT Watermark Studio.exe. Cần WebView2 Runtime. Ứng dụng và trình cài đặt chưa ký số.

- Bản portable có portable.flag và lưu cấu hình, SQLite, WebView2 ở thư mục data cạnh chương trình. Giải nén vào nơi có thể ghi. Đừng công khai data vì có thể chứa dự án, logo, đường dẫn và thông tin khách hàng.
- Bản Setup tạo thư mục mới dưới vị trí được chọn. Để gỡ, đóng ứng dụng rồi xóa thư mục ứng dụng. Dữ liệu người dùng của bản cài đặt được giữ riêng trong AppData. Đường dẫn input/output trên bản cài đặt lưu ở %APPDATA%/com.nguyenduytan.ndtwatermark/settings.toml.
- Dùng nút VI hoặc EN để đổi ngôn ngữ. Đổi ngôn ngữ sẽ tải lại ứng dụng, hãy lưu dự án trước. Một số trợ giúp và thông báo kỹ thuật còn tiếng Anh.

## Chỉnh từng ảnh hoặc dùng nhiều lớp

1. Dùng Add photo folder để nhập JPEG, PNG và WebP trong thư mục, bật Include subfolders để lấy cả thư mục con. Hoặc chọn nhiều ảnh hoặc một video bằng trình chọn file.
2. Thêm chữ, logo, clip hoặc mã QR. Kéo dấu, dùng tay nắm ở góc để đổi cỡ, nút phía trên để xoay. Giữ Alt để bỏ hút vào tâm. Ctrl+Z và Ctrl+Y hoàn tác/làm lại thay đổi lớp.
3. Tab Style có các mẫu dựng sẵn. Tab Effects có glow kép, bóng, màu chuyển và viền theo alpha. Tab Motion cho phép đặt khung hình chính bằng cách tua video, chỉnh thông số và nhấn Capture keyframe. Kiểm tra video trước khi xuất.
4. Ghim cấu hình để cố định một ảnh, rồi chuyển sang ảnh khác để chỉnh cấu hình chung. Bỏ ghim để áp lại bộ lớp hiện tại. Xem lưới kiểm tra tối đa 12 ảnh đầu khớp bộ lọc. Tìm kiếm chỉ lọc chế độ xem, không giới hạn phạm vi xuất.
5. Thư viện lưu các lớp, logo hoặc bộ thương hiệu. Project lưu thêm khách hàng, tên dự án, mẫu tên file, định dạng, kích thước và chất lượng. Nút ↓ .ndtwm lưu mục ra file có cả media trên lớp, chỉ chia sẻ khi bạn có quyền. Không chứa ảnh nguồn, ghi đè từng ảnh hay tệp font tùy chỉnh. Tổng media trên các lớp tối đa 24 MiB mỗi mục. Desktop lưu SQLite, web lưu IndexedDB.
6. Chọn Export → Save to folder → Browse. Bấm ô đường dẫn để chọn toàn bộ rồi Ctrl+C. Tên trùng được thêm số. Mẫu tên hỗ trợ {filename}, {project}, {client}, {year}, {date}, {index:04}. Chọn Save current hoặc Save all photos. ZIP có giới hạn riêng.
7. Ảnh xuất từ editor tối đa 40 MP và 16.384 px mỗi cạnh. Rust mã hóa JPEG/PNG khi ghi thư mục với sao chép metadata tắt. Video đơn trong editor dùng MediaRecorder, hoạt động theo thời gian thực. Giữ cửa sổ hoạt động.

## Chạy lô nền riêng trên desktop

Nút Batch mở tác vụ độc lập với hàng đợi editor. Chọn thư mục nguồn, thư mục đích khác nguồn và một PNG làm dấu. Logo mặc định ở góc dưới phải. Có thể lưu các lớp tĩnh thành PNG trước rồi dùng chế độ phủ khung nếu tỷ lệ khung hình phù hợp. Không áp dụng trực tiếp chuyển động, biến từng file hoặc tên tùy chỉnh của editor. Đặt PNG ngoài thư mục nguồn. Mẫu tên riêng hỗ trợ {filename}, {index}, {index:04}. Khi quét đệ quy, đặt đích ngoài thư mục nguồn.

Ảnh JPEG/WebP xuất JPEG, PNG giữ PNG. Rayon xử lý nhiều ảnh đồng thời, tối đa 8 luồng. RAM là ngân sách ước lượng để giới hạn số pixel mỗi luồng. Giảm số luồng nếu ảnh lớn. Nút dừng/tạm dừng có hiệu lực giữa các file. Để tiếp tục, chọn lại cùng thư mục và logo, bật Skip completed files. Ứng dụng kiểm tra SHA-256 của nguồn, dấu, kết quả và đối chiếu thông số với SQLite. Sau khi thay đổi phiên bản, hãy xuất sang thư mục mới để tránh tạo thêm bản sao.

Video nền cần ffmpeg.exe 8+ cạnh ứng dụng, với libx264 và AAC. FFmpeg được cung cấp riêng. MP4, MOV, M4V, WebM và MKV được xử lý tuần tự ra MP4 H.264. Chỉ chọn NVENC, AMF hoặc QSV nếu máy hỗ trợ. Nếu encoder phần cứng báo lỗi, chọn CPU. Không có fallback tự động.

## CLI

Dùng các thư mục có sẵn. Watch quét mỗi 3 giây và đợi dung lượng, thời điểm sửa ổn định qua hai lượt. Ctrl+C để dừng. File lỗi cần xử lý lại sau khi sửa. Nhật ký .ndt-jobs.sqlite nằm trong thư mục đích.

```powershell
.\ndt.exe "D:\Input" "D:\Output" "D:\Brand\logo.png" --config job.toml
.\ndt.exe "D:\Input" "D:\Output" "D:\Brand\logo.png" --watch
.\ndt.exe "D:\Clips" "D:\Output" "D:\Brand\logo.png" --video
```

## Build từ thư mục gốc

Node.js 22+, Rust stable MSVC, Visual Studio C++ Build Tools, Windows SDK và WebView2. Cargo tải dependency lần đầu. Dùng desktop/package.ps1 để đóng gói sau khi build.

```powershell
cargo build --locked --release --manifest-path desktop/Cargo.toml
cargo build --locked --manifest-path desktop/Cargo.toml
$env:WEBVIEW2_USER_DATA_FOLDER = Join-Path $env:TEMP ([guid]::NewGuid().ToString())
& .\desktop\target\debug\ndt-watermark-studio.exe --smoke-test
```

Dựa trên Watermark Studio của Watermark Studio contributors. Giữ thông báo MIT trong LICENSE.
