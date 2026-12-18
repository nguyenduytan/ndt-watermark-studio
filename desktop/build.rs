fn main() {
    std::fs::create_dir_all("ui").unwrap();
    std::fs::create_dir_all("ui/vendor").unwrap();
    for file in [
        "index.html",
        "studio.css",
        "ndt.css",
        "config.js",
        "output.js",
        "workspace.js",
        "renderer.js",
        "video-export.js",
        "studio.js",
        "samples.js",
        "vendor/qrcode.js",
        "vendor/qrcode_UTF8.js",
        "pro.js",
        "advanced.js",
        "pro.css",
        "effects.js",
        "library.js",
    ] {
        let from = format!("../{file}");
        println!("cargo:rerun-if-changed={from}");
        std::fs::copy(from, format!("ui/{file}")).unwrap();
    }
    tauri_build::build();
}
