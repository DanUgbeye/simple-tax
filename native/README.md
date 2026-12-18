# SimpleTax native

One Rust core, a native UI per platform.

| Folder | What |
| --- | --- |
| `core/` | Tax engine, records, encrypted SQLite storage. Shared by every app. |
| `gtk/` | Linux app (GTK4 + libadwaita). Ships as a `.deb`. |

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
