fn main() {
    println!("cargo:rerun-if-changed=src/convert.cc");
    let packages = ["harfbuzz-subset", "libwoff2enc", "libwoff2dec"];
    let mut build = cc::Build::new();
    build.cpp(true).std("c++17").file("src/convert.cc");
    for pkg in packages {
        let lib = pkg_config::Config::new()
            .cargo_metadata(false)
            .probe(pkg)
            .unwrap();
        build.includes(lib.include_paths);
    }
    build.compile("convert");
    // GNU linkers using --as-needed must see the static wrapper first.
    for pkg in packages {
        pkg_config::probe_library(pkg).unwrap();
    }
}
