use super::*;
use std::time::Duration;

pub fn active() -> bool {
    std::env::args().any(|a| a == "--smoke-test")
}

pub fn setup(app: tauri::AppHandle) -> PathBuf {
    let root = std::env::temp_dir().join(format!("ndt-smoke-{}", std::process::id()));
    fs::create_dir(&root).unwrap();
    let input = root.join("in");
    let out = root.join("out");
    fs::create_dir(&input).unwrap();
    fs::create_dir(&out).unwrap();
    let image = encode(&[12, 15, 101, 255].repeat(320 * 200), 320, 200, 90, false).unwrap();
    for i in 0..501 {
        fs::write(input.join(format!("Ảnh-{i:04}.png")), &image).unwrap();
    }
    fs::write(out.join("Ảnh-0000-proof.jpg"), b"original").unwrap();
    println!("Smoke test: {}", root.display());
    let config = root.join("settings.toml");
    std::thread::spawn(move || {
        for _ in 0..900 {
            std::thread::sleep(Duration::from_millis(100));
            if out.join("large-proof.jpg").exists() {
                std::thread::sleep(Duration::from_millis(500));
                let alpha = image::open(out.join("alpha-proof.png")).is_ok_and(|img| {
                    let pixels = img.to_rgba8();
                    pixels.get_pixel(0, 0)[3] == 0 && pixels.pixels().any(|p| p[3] == 255)
                });
                let large = image::open(out.join("large-proof.jpg")).is_ok_and(|img| {
                    img.width() == 6000
                        && img.height() == 4000
                        && img.to_rgb8().pixels().any(|p| p[0] > 150)
                });
                println!("Transparent PNG: {alpha}, 24 MP: {large}");
                let valid = alpha
                    && large
                    && fs::read_dir(&out).unwrap().count() == 504
                    && fs::read(out.join("Ảnh-0000-proof.jpg")).unwrap() == b"original"
                    && (0..501).all(|i| {
                        let suffix = if i == 0 { " (2)" } else { "" };
                        image::open(out.join(format!("Ảnh-{i:04}-proof{suffix}.jpg"))).is_ok_and(
                            |img| img.width() == 320 && img.to_rgb8().pixels().any(|p| p[0] > 150),
                        )
                    });
                println!("501 JPEGs with visible watermark, duplicate preserved: {valid}");
                if valid {
                    fs::remove_dir_all(&root).unwrap();
                }
                app.exit(if valid { 0 } else { 1 });
                return;
            }
        }
        eprintln!(
            "Timed out with {} files",
            fs::read_dir(&out).unwrap().count()
        );
        app.exit(2);
    });
    config
}
