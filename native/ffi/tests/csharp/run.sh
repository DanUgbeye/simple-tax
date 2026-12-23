#!/bin/sh
# Builds the core, regenerates the C# bindings, and runs this test against them.
# Needs the .NET SDK and uniffi-bindgen-cs (see native/README.md).
set -e
cd "$(dirname "$0")/../../.."
cargo build -q -p simpletax-ffi
uniffi-bindgen-cs --library target/debug/libsimpletax_ffi.so --config core/uniffi.toml --no-format -o ffi/bindings/csharp
LD_LIBRARY_PATH=$PWD/target/debug dotnet run --project ffi/tests/csharp -v q
