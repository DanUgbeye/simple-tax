#!/bin/sh
# Builds the shared Rust core for iPhone and the simulator and packs it as
# build/SimpleTaxCoreFFI.xcframework, with the Swift bindings regenerated to match.
# Needs a Mac with Xcode and rustup.
set -e
cd "$(dirname "$0")/.."
out=apple/build

for t in aarch64-apple-ios aarch64-apple-ios-sim x86_64-apple-ios; do
  rustup target add "$t" >/dev/null
  cargo build --release -p simpletax-ffi --target "$t"
done

# Bindings come from the host build of the same code.
cargo build -p simpletax-ffi
cargo run -q -p simpletax-ffi --bin uniffi-bindgen -- generate \
  --library target/debug/libsimpletax_ffi.dylib --language swift --out-dir ffi/bindings/swift

rm -rf "$out" && mkdir -p "$out/headers" "$out/sim"
cp ffi/bindings/swift/SimpleTaxCoreFFI.h "$out/headers/"
cp ffi/bindings/swift/SimpleTaxCoreFFI.modulemap "$out/headers/module.modulemap"
lipo -create target/aarch64-apple-ios-sim/release/libsimpletax_ffi.a target/x86_64-apple-ios/release/libsimpletax_ffi.a \
  -output "$out/sim/libsimpletax_ffi.a"
xcodebuild -create-xcframework \
  -library target/aarch64-apple-ios/release/libsimpletax_ffi.a -headers "$out/headers" \
  -library "$out/sim/libsimpletax_ffi.a" -headers "$out/headers" \
  -output "$out/SimpleTaxCoreFFI.xcframework"
echo "Built $out/SimpleTaxCoreFFI.xcframework"
