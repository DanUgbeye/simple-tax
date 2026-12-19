#!/bin/sh
# Compiles the iOS app's model layer with the Swift bindings and runs Tests/linux/main.swift.
# Works on macOS and Linux (no SwiftUI needed).
set -e
cd "$(dirname "$0")/../../.."
cargo build -q -p simpletax-ffi
out=target/apple-model-test && mkdir -p $out
swiftc -swift-version 5 -module-name SimpleTax \
  -Xcc -fmodule-map-file=ffi/bindings/swift/SimpleTaxCoreFFI.modulemap -I ffi/bindings/swift \
  -L target/debug -lsimpletax_ffi \
  ffi/bindings/swift/SimpleTaxCore.swift apple/SimpleTax/Model/*.swift apple/Tests/linux/main.swift -o $out/test
LD_LIBRARY_PATH=target/debug DYLD_LIBRARY_PATH=target/debug $out/test
