# SimpleTax native

One Rust core, a native UI per platform.

| Folder | What |
| --- | --- |
| `core/` | Tax engine, records, encrypted SQLite storage. Shared by every app. |
| `gtk/` | Linux app (GTK4 + libadwaita). Ships as a `.deb`. |
| `ffi/` | The core as one native library + generated Swift/Kotlin/C# bindings (UniFFI). |
| `android/` | Android app (Jetpack Compose). |
| `apple/` | iOS app (SwiftUI). |
| `windows/` | Windows app (WinUI 3, C#, NativeAOT). |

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

## Swift, Kotlin and C# (UniFFI)

`ffi/` builds the core as one native library (`libsimpletax_ffi`) and generates
the bindings in `ffi/bindings/` (`SimpleTaxCore.swift`, `ng.simpletax.core`, `SimpleTax.Core`).
UniFFI is pinned to 0.32.2, the newest that the C# generator
([uniffi-bindgen-cs](https://github.com/NordSecurity/uniffi-bindgen-cs)) supports.

```sh
cargo build --release -p simpletax-ffi
cargo run -p simpletax-ffi --bin uniffi-bindgen -- generate \
  --library target/debug/libsimpletax_ffi.so --language swift --out-dir ffi/bindings/swift

# C#
cargo install uniffi-bindgen-cs --locked \
  --git https://github.com/NordSecurity/uniffi-bindgen-cs --tag v0.12.1+v0.32.2
uniffi-bindgen-cs --library target/debug/libsimpletax_ffi.so --config core/uniffi.toml \
  --no-format -o ffi/bindings/csharp
```

Both bindings are tested against the real core (seed demo data, check the tax,
save an expense, refuse a wrong passcode):

```sh
ffi/tests/swift/run.sh                       # needs swiftc
ffi/tests/csharp/run.sh                      # needs the .NET SDK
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

Without a Mac, `apple/simulator.sh` runs on a rented one. It builds the app, taps through it
in Apple's simulator, and saves screenshots, a video (`tour.mp4`) and a simulator build:

- **Codemagic** (`codemagic.yaml`, 250 free Mac minutes a month): start the *iOS simulator*
  workflow with **Enable SSH/VNC access** ticked, then open the VNC address it shows to use
  the simulator yourself.
- **GitHub Actions** (`.github/workflows/build.yml`): runs for pull requests into `staging` and `main`.
  The run's page has the screenshots and video (`screens-ios`) and the build (`release-ios`).
- **In a browser**: upload `SimpleTax-simulator.zip` from either one to
  [Appetize](https://appetize.io) (free: 30 minutes a month, 3 minutes at a time).

The app's model layer (navigation, unlock, the expenses list, the share text)
has no SwiftUI in it and is tested against the real core on any machine:

```sh
apple/Tests/linux/run.sh
```

## Windows

WinUI 3 (Windows App SDK 2.7) in C#, on the core through the C# bindings. The pages
are built in C# rather than XAML markup: same Fluent controls, nothing to compile
from XAML, and the whole app type-checks on any OS. Unpackaged and self-contained,
published with NativeAOT (no JIT, fast start).

Pages: unlock / first profile, Overview, Income (source and payout pages), Expenses
(search, filters, by month), Reliefs, Reports (copy or save a summary) and Settings,
with forms for expenses, sources, payouts, payslips and reliefs. Ctrl+N adds an
expense anywhere, Ctrl+L locks, Alt+Left goes back; it locks itself after 5 minutes
away. Data lives in `%LOCALAPPDATA%\SimpleTax`.

On Windows 10/11 with the .NET 9 SDK and Rust (MSVC target):

```powershell
cd native\windows\SimpleTax
dotnet run -- --demo                          # debug, opens the example profile (246810)
dotnet publish -c Release -r win-x64          # NativeAOT → bin\Release\...\win-x64\publish\
dotnet publish -c Release -r win-arm64 -p:Platform=ARM64
```

The build runs `cargo build --release -p simpletax-ffi --target <x86_64|aarch64>-pc-windows-msvc`
first and copies `simpletax_ffi.dll` next to the app (`-p:SkipCargo=true` to skip).

On Linux or macOS (no Windows needed):

```sh
windows/Tests/run.sh   # the app's model layer against the real core
windows/check.sh       # compiles the whole app against the WinUI 3 API
```

`check.sh` skips the Windows-only packaging steps, so its output doesn't run. The core
itself cross-compiles: `cargo build --release -p simpletax-ffi --target x86_64-pc-windows-gnu`
(with mingw-w64) gives a DLL that exports everything the bindings call.

To run the app itself on Linux, for screenshots, see [`windows/wine`](windows/wine/README.md).
