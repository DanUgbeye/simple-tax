# SimpleTax native

One Rust core, a native UI per platform.

| Folder | What |
| --- | --- |
| `core/` | Tax engine, records, encrypted SQLite storage. Shared by every app. |
| `gtk/` | Linux app (GTK4 + libadwaita). Ships as a `.deb`. |
| `ffi/` | The core as one native library + generated Swift/Kotlin bindings (UniFFI). |
| `android/` | Android app (Jetpack Compose). |
| `apple/` | iOS app (SwiftUI). |

## Linux `.deb`

Needs GTK 4.14+ and libadwaita 1.5+ (Ubuntu 24.04, Debian 13).

```sh
sudo apt install libgtk-4-dev libadwaita-1-dev
cargo install cargo-deb
cd native
cargo deb -p simpletax          # → target/debian/simpletax_*.deb
sudo apt install ./target/debian/simpletax_*.deb
```

Try it with example data (passcode `246810`):

```sh
SIMPLETAX_DEMO=1 simpletax
```

## Tests

```sh
cargo test --release            # tax parity with the TS engine + storage encryption
cargo run --release -p simpletax-core --example bench
```

## Swift and Kotlin (UniFFI)

`ffi/` builds the core as one native library (`libsimpletax_ffi`) and generates
the bindings in `ffi/bindings/` (`SimpleTaxCore.swift`, `ng.simpletax.core`).

```sh
cargo build --release -p simpletax-ffi
cargo run -p simpletax-ffi --bin uniffi-bindgen -- generate \
  --library target/debug/libsimpletax_ffi.so --language swift --out-dir ffi/bindings/swift
```

Both bindings are tested against the real core (seed demo data, check the tax,
save an expense, refuse a wrong passcode):

```sh
ffi/tests/swift/run.sh                       # needs swiftc
(cd android && ./gradlew testDebugUnitTest)  # Kotlin, on this machine's JVM
```

iOS/macOS link `libsimpletax_ffi.a` (build an XCFramework on a Mac); Android
loads `libsimpletax_ffi.so` built with the NDK (`cargo ndk`).

## Android

Needs the Android SDK (platform 35) and NDK 27, plus `cargo install cargo-ndk`
and `rustup target add aarch64-linux-android x86_64-linux-android`.

```sh
cd native/android
./gradlew assembleRelease        # builds the core for arm64 + x86_64, then the APK
./gradlew verifyPaparazziDebug   # screenshot tests (recordPaparazziDebug to update)
```

The APK is in `app/build/outputs/apk/release/`. Screens render on the real
core with the example data; the images are in `app/src/test/snapshots/images/`.

## iOS

On a Mac with Xcode 15+, rustup and [XcodeGen](https://github.com/yonaskolb/XcodeGen):

```sh
cd native/apple
./build-xcframework.sh     # the core for iPhone + simulator → build/SimpleTaxCoreFFI.xcframework
xcodegen                   # → SimpleTax.xcodeproj
open SimpleTax.xcodeproj   # run; tick "-demo" in the scheme for the example profile
```

The app's model layer (navigation, unlock, the expenses list, the share text)
has no SwiftUI in it and is tested against the real core on any machine:

```sh
apple/Tests/linux/run.sh
```
