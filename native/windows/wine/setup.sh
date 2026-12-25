#!/bin/bash
# One-time setup: Wine 12.0-rc3 with our patch, a prefix, fonts and helper DLLs, all in $W.
# Ubuntu 24.04 x86_64. Nothing here changes a Wine you already have installed.
set -euo pipefail
. "$(dirname "$0")/env.sh"
V=12.0-rc3; mkdir -p "$W/dl"; cd "$W"
step() { echo "== $*"; }
get() { # url sha256 file
  echo "$2  $3" | sha256sum -c --status 2>/dev/null || curl -fsSL --retry 3 -o "$3" "$1"
  echo "$2  $3" | sha256sum -c --quiet
}

if [ -z "${SKIP_APT:-}" ]; then
  step "system packages"
  sudo=; [ "$(id -u)" = 0 ] || sudo=sudo
  $sudo env DEBIAN_FRONTEND=noninteractive apt-get install -y -q build-essential flex bison gettext \
    gcc-mingw-w64-x86-64 g++-mingw-w64-x86-64-posix xvfb x11-utils xdotool imagemagick \
    libx11-dev libfreetype-dev libxext-dev libxrandr-dev libxrender-dev libxi-dev libxcursor-dev \
    libxfixes-dev libxcomposite-dev libvulkan-dev libgl-dev libegl-dev libgnutls28-dev libfontconfig-dev \
    libgl1-mesa-dri fonts-inter fonts-jetbrains-mono python3-pefile python3-fonttools python3-brotli >"$W/apt.log" 2>&1 \
    || { tail -5 "$W/apt.log"; exit 1; }
fi

step "downloads"
get "https://dl.winehq.org/wine/source/12.0/wine-$V.tar.xz" 99e8c611ad69ceeabc62862d9bea4b11e8b81d8e3c3f9dcdf503311dfd3b60e5 dl/wine.tar.xz &
get "https://dl.winehq.org/wine-builds/ubuntu/pool/main/w/wine/wine-devel-amd64_12.0~rc3~noble-1_amd64.deb" 07c1b73a832d2a20bcea13cce1a75314e7d52792aa1396827e77675504e44742 dl/wine-amd64.deb &
get "https://dl.winehq.org/wine-builds/ubuntu/pool/main/w/wine/wine-devel_12.0~rc3~noble-1_amd64.deb" f5d39d2b8e4885151dd99b67251df0f5814ac42fc3bcbef42e9bcc27e8cd8585 dl/wine-devel.deb &
get https://registry.npmjs.org/@fontsource/selawik/-/selawik-5.2.1.tgz cf32b72132967d64b5091f02bdcc235a5b6fa03a943de511100ce12ece0ce0b0 dl/selawik.tgz &
get https://registry.npmjs.org/@fluentui/svg-icons/-/svg-icons-1.1.348.tgz 480f00b88a01e901091be5fe3dfa2aeece46d3ad31da68414327a7e6161b0183 dl/icons.tgz &
for j in $(jobs -p); do wait "$j"; done

step "Wine $V, patched modules"
rm -rf src wine root; mkdir src root
dpkg -x dl/wine-amd64.deb root; dpkg -x dl/wine-devel.deb root; mv root/opt/wine-devel wine; rm -rf root
tar xJf dl/wine.tar.xz -C src --strip-components=1
patch -s -p1 -d src < "$HERE/wine-$V.patch"
mods=$(sed -n 's#^+++ new/dlls/\([^/]*\)/.*#\1#p' "$HERE/wine-$V.patch" | sort -u)
mkdir -p build; cd build
[ -e Makefile ] || ../src/configure --enable-win64 --disable-tests CFLAGS=-O2 CROSSCFLAGS=-O2 >configure.log 2>&1 || { tail -5 configure.log; exit 1; }
make -j"$(nproc)" $(for m in $mods; do echo "dlls/$m/all"; done) >make.log 2>&1 || { grep -E "error|\*\*\*" make.log | head; exit 1; }
for m in $mods; do
  find "dlls/$m" -path '*x86_64-windows/*' \( -name '*.dll' -o -name '*.drv' \) -exec cp {} "$W/wine/lib/wine/x86_64-windows/" \;
  find "dlls/$m" -maxdepth 1 -name '*.so' -exec cp {} "$W/wine/lib/wine/x86_64-unix/" \;
done
cd "$W"

step "prefix"
start_display
wineserver -k 2>/dev/null || true; rm -rf prefix
WINEDLLOVERRIDES="mscoree,mshtml=" timeout 180 wineboot -i >/dev/null 2>&1
wine reg add 'HKCU\Software\Wine' /v Version /d win11 /f >/dev/null
cc=x86_64-w64-mingw32-gcc
$cc -shared -o "$SYS32/bcp47mrm.dll" "$HERE/extra/bcp47mrm.c"
$cc -shared -o "$SYS32/elscore.dll" "$HERE/extra/elscore.c"
$cc -shared -o "$SYS32/api-ms-win-appmodel-unlock-l1-1-0.dll" "$HERE/extra/unlock.c"
$cc -shared -o "$SYS32/ext-ms-win-windowing-internal-l1-1-0.dll" "$HERE/extra/winint.c"

step "fonts"
rm -rf fonts; mkdir -p fonts/selawik fonts/icons fonts/out
tar xzf dl/selawik.tgz -C fonts/selawik; tar xzf dl/icons.tgz -C fonts/icons
python3 "$HERE/fonts.py" "$W/fonts"
cp fonts/out/*.ttf prefix/drive_c/windows/Fonts/
{
  printf 'Windows Registry Editor Version 5.00\n\n[HKEY_LOCAL_MACHINE\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Fonts]\n'
  for f in fonts/out/*.ttf; do printf '"%s (TrueType)"="%s"\n' "$(fc-scan -f '%{fullname[0]}' "$f")" "$(basename "$f")"; done
  for c in UI.Composition.Compositor UI.Composition.CompositionCapabilities UI.Composition.CompositionEffectSourceParameter \
           Globalization.Calendar Globalization.DateTimeFormatting.DateTimeFormatter; do
    printf '\n[HKEY_LOCAL_MACHINE\\Software\\Microsoft\\WindowsRuntime\\ActivatableClassId\\Windows.%s]\n"DllPath"="C:\\\\windows\\\\system32\\\\wuicomp.dll"\n' "$c"
  done
} > setup.reg
wine regedit "Z:$W/setup.reg"
wineserver -w
echo "Done. Next: $HERE/build.sh"
