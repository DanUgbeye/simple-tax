#!/bin/sh
# Builds the core, regenerates the bindings, compiles this test against them and runs it.
set -e
cd "$(dirname "$0")/../../.."
cargo build -q -p simpletax-ffi
cargo run -q -p simpletax-ffi --bin uniffi-bindgen -- generate --library target/debug/libsimpletax_ffi.so --language swift --no-format --out-dir ffi/bindings/swift
out=target/swift-smoke && mkdir -p $out
swiftc -O -module-name Smoke -Xcc -fmodule-map-file=ffi/bindings/swift/SimpleTaxCoreFFI.modulemap -I ffi/bindings/swift \
  -L target/debug -lsimpletax_ffi ffi/bindings/swift/SimpleTaxCore.swift ffi/tests/swift/main.swift -o $out/smoke
LD_LIBRARY_PATH=target/debug $out/smoke
