# NDT Watermark Studio

Offline photo and video watermarking for Windows and the web. Edit layered marks, preview client proofs and export to a local folder. No account or upload service.

[Open editor](https://new.id.vn/ndt-watermark-studio/) · [Try sample photos](https://new.id.vn/ndt-watermark-studio/?demo) · [Download latest release](https://github.com/nguyenduytan/ndt-watermark-studio/releases/latest) · [Hướng dẫn tiếng Việt](desktop/README.md)

![NDT Watermark Studio with sample photos and a layered proof](docs/studio.png)

## What's new in 1.0.2

- Import logo folders, filter favorites, and reconnect missing media by unique filename.
- Pan with Space and drag, zoom with the wheel, and toggle safe margins. Adaptive marks adjust placement, contrast and opacity. WebGL 2 accelerates gradients, tint and alpha outlines with Canvas fallback.
- Import CSV recipients, choose extra photo profiles and retry failed items from Export Center. Download a CSV report for your records.
- Use Windows Batch for multiple PNG layers and timed overlays. The CLI accepts additional `--logo` arguments and `[[tracks]]` in TOML. The editor handles live text variables and keyframe animation.

## Choose a workflow

| Workflow | Use it for | Output |
|---|---|---|
| Editor on desktop or web | Text, transparent logos, QR codes, video overlays, client variables, per-photo overrides | Single photo or video, photo ZIP or folder |
| Windows Batch | Up to 16 PNG layers with individual position, size, opacity and video in/out points | Parallel photo processing or sequential MP4 encoding with resume |
| Windows CLI | Repeatable jobs, watched folders, TOML options | Same engine as Batch |

**Windows x64** requires WebView2 Runtime. Extract the portable ZIP to a writable folder, or run Setup and choose a parent directory. Run `NDT Watermark Studio.exe`. Both packages are unsigned. For native video jobs, supply a compatible [FFmpeg](https://ffmpeg.org/download.html) 8+ build with libx264 and AAC beside the executable. FFmpeg is distributed separately.

**Offline web** users can extract the Web ZIP and open `index.html`. Chrome and Edge support direct folder export in compatible contexts. The editor also offers download and ZIP. Browser video uses MediaRecorder in real time. Keep the tab visible and check format availability on your device.

## First export

1. Add photos or one video. Enable **Include subfolders** before choosing a folder.
2. Add a text layer, image, QR or video. Drag, resize and rotate it. Try glow, shadow, gradient, alpha outline, smart contrast or video keyframes.
3. Use **Pin** for individual photos. For multiple recipients include a visible `{client}` or `{proof}` text layer on every photo, including pinned ones.
4. Open **Export**, choose a destination and set a name such as `{client}-{index:04}-{filename}`. For hundreds of photos prefer a folder, with a separate output directory. Check a proof before sending the batch.

The editor defaults to 5,000 sources, 10,000 outputs, 32 layers and 250 MiB of encoded photos per ZIP. Actual capacity depends on memory and image dimensions. The native batch engine handles up to 10,000 inputs per run. Pause and stop take effect between files. Hardware encoding requires compatible drivers and FFmpeg support. Use CPU if unavailable.

## Lưu dự án và dữ liệu riêng tư

Thư viện dùng SQLite trên desktop và IndexedDB trên web. File `.ndtwm` xuất từ thư viện có thể chứa logo, clip, tên khách và cấu hình xuất. Ảnh nguồn, video nguồn, phông tùy chỉnh và cấu hình ghim riêng từng ảnh cần quản lý riêng. Giữ riêng thư mục `data` của bản portable và file `.ndt-jobs.sqlite` của CLI.

Chỉnh giới hạn trong Settings hoặc `config.js`. GitHub Pages của dự án dùng chế độ public để ẩn phần chỉnh giới hạn. Với tên miền khác, đặt `mode: 'public'` khi triển khai. Cấu hình phía trình duyệt có thể đọc được, đừng đặt bí mật trong đó.

[Privacy](privacy.html) · [Automation API](AGENTS.md) · [CLI and build](desktop/README.md) · [Roadmap](ROADMAP.md)

## Development

Serve this directory as static files or open the local HTML. Run `node tests/renderer.test.js`, `node tests/video-export.test.js` and `cargo test --locked --manifest-path desktop/Cargo.toml`. Browser checks use Playwright Chromium and a writable `dist` directory. Set CHROME_PATH to your Chromium executable for the folder check.

Based on [Watermark Studio](https://github.com/bdunn77/watermark-studio). [MIT license](LICENSE) · [QR Code Generator license](vendor/QR-LICENSE.txt)

Made with ❤️ by Tony Nguyễn
