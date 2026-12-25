#!/bin/sh
# Runs the Windows app's model layer against the real core, on any OS with the .NET SDK.
set -e
cd "$(dirname "$0")/../.."
cargo build -q -p simpletax-ffi
LD_LIBRARY_PATH=$PWD/target/debug DYLD_LIBRARY_PATH=$PWD/target/debug dotnet run --project windows/Tests -v q
