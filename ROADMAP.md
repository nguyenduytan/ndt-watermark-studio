# NDT Watermark Studio

## 1.0.2

Includes the 1.0.1 local fixes and the consolidated editor and native batch upgrade. See [the workflow guide](desktop/README.md) for examples and supported formats.

Editor features include logo recovery, library search, adaptive watermarking, WebGL 2 effects, zoom and pan, CSV recipients, export profiles, multiple photo outputs, folder actions and failed-item retry.

Windows native jobs support multiple PNG overlays, per-track placement and timing, FFmpeg software encoding and compatible hardware encoders. The 1.0.2 hardware check covered NVENC on RTX 4070 Ti. Intel QSV and AMD AMF need separate hardware validation.

## Next

- Native rendering of editable text, video layers and animated keyframes for unattended folder jobs.
- Cross-device benchmarks and testing for QSV and AMF.
- Signed Windows builds, additional platforms and offline install from a hosted web app.
