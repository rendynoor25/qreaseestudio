use std::path::Path;
use std::process::Command;

// The browser bundle and geometry bundles are generated, not committed.
// Build them before cargo embeds them with include_str!/include_bytes!.
fn main() {
    for path in [
        "web/studio",
        "web/line-geometry.ts",
        "web/cad-export.ts",
        "web/skp-import.ts",
        "scripts/build-studio.cjs",
        "scripts/build-line.cjs",
        "scripts/build-cad.cjs",
        "scripts/build-benchmark.cjs",
    ] {
        println!("cargo:rerun-if-changed={path}");
    }
    let root = std::env::var("CARGO_MANIFEST_DIR").unwrap_or_else(|_| ".".into());
    let mut command = if cfg!(windows) {
        let mut command = Command::new("cmd");
        command.args(["/C", "npm", "run", "build:web"]);
        command
    } else {
        let mut command = Command::new("npm");
        command.args(["run", "build:web"]);
        command
    };
    let status = command
        .current_dir(Path::new(&root))
        .status()
        .expect("Node.js/npm is required to build the web bundles. Run npm ci first.");
    assert!(status.success(), "npm run build:web failed");
}
