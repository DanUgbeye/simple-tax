# Running the Windows app on Linux

Runs the real WinUI 3 app under a patched Wine, for screenshots and quick checks without
a Windows PC. It is not a replacement for testing on Windows.

Needs Ubuntu 24.04 (x86_64), the .NET 9 SDK, Rust with the `x86_64-pc-windows-gnu` target,
and about 6 GB of disk.

```sh
./setup.sh          # once: downloads and patches Wine, makes a prefix and fonts
./build.sh          # builds the app; run again after changing it
./run.sh --demo     # starts it with demo data
./keys.sh ctrl+n s:3 t:25000 shot:/tmp/new-expense.png Escape
./run.sh stop
```

Everything goes in `~/.cache/simpletax-wine` (set `SIMPLETAX_WINE` to change it). An
installed Wine isn't touched. `setup.sh` installs system packages with apt, and `build.sh`
registers `.exe` files with the kernel (binfmt_misc) until the next reboot, because the
.NET build runs a Windows tool. Both use sudo when needed.

## Limits

- **The mouse doesn't work.** Use the keyboard, or `keys.sh`.
- Fonts and icons are lookalikes, so text widths differ slightly from Windows.
- It draws on the CPU and isn't a NativeAOT build, so it says nothing about speed.
- Tied to exact versions: Wine 12.0-rc3 and Windows App SDK 2.7.2. `shim/hook.cpp` and
  `dlls.py` use fixed addresses in 2.7.2's DLLs, so a new SDK version needs them redone.

## What's here

| Path | What it is |
| --- | --- |
| `wine-12.0-rc3.patch` | Changes to Wine's own modules. |
| `shim/` | Stand-in for the parts of Windows' compositor and calendar that Wine lacks. |
| `extra/` | Tiny helper DLLs and the resource index settings. |
| `dlls.py` | Adjusts local copies of two Windows App SDK DLLs. No Microsoft files are in this repo. |
| `fonts.py` | Makes stand-in fonts from Selawik, Inter, Fluent icons and JetBrains Mono. |

## Changing Wine

The same changes, on top of Wine's full history, are the `main` branch of
[DanUgbeye/wine](https://github.com/DanUgbeye/wine) (`upstream` there is plain Wine). Edit them
there, then refresh the patch from a clone of it and run `setup.sh` again:

```sh
git diff --src-prefix=orig/ --dst-prefix=new/ origin/upstream...origin/main > path/to/wine-12.0-rc3.patch
```

## Not for upstream Wine

Don't send this to WineHQ. The code is AI-generated, and it was worked out partly by
disassembling Microsoft's DLLs. Wine's
[Clean Room Guidelines](https://gitlab.winehq.org/wine/wine/-/wikis/Clean-Room-Guidelines)
rule out both.

`wine-12.0-rc3.patch` is a change to Wine, so it is under Wine's licence, LGPL 2.1 or later.
