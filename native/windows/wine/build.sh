#!/bin/bash
# Builds the app and puts the helper DLLs next to it, in $W/app. Run setup.sh once first.
set -euo pipefail
. "$(dirname "$0")/env.sh"
[ -x "$W/wine/bin/wine" ] || { echo "Run $HERE/setup.sh first." >&2; exit 1; }
proj=$NATIVE/windows/SimpleTax; triple=x86_64-pc-windows-gnu
start_display

# The build runs the SDK's mt.exe directly, so Linux has to know how to start .exe files.
reg=/proc/sys/fs/binfmt_misc
sudo=; [ "$(id -u)" = 0 ] || sudo=sudo
[ -e $reg/register ] || $sudo mount -t binfmt_misc none $reg
if ! grep -qs "^interpreter $HERE/run-pe.sh$" $reg/simpletax-pe; then
  [ ! -e $reg/simpletax-pe ] || echo -1 | $sudo tee $reg/simpletax-pe >/dev/null
  echo ":simpletax-pe:M::MZ::$HERE/run-pe.sh:" | $sudo tee $reg/register >/dev/null
fi

(cd "$NATIVE" && cargo build -q --release -p simpletax-ffi --target $triple)
dotnet restore "$proj" -v q -p:SelfContained=true
sdk=$(ls -d "$NUGET"/microsoft.windows.sdk.buildtools/10.0.28000.3231/bin/*/)
chmod +x "$sdk"/x86/*.exe
# The SDK asks for this file with different capitals; Linux cares.
(cd "$NUGET"/microsoft.windowsappsdk.winui/2.7.2/runtimes-framework/win-x64/native/Microsoft.UI.Xaml/Assets
 [ -e NoiseAsset_256X256_PNG.png ] || ln -s "$(ls | grep -ix NoiseAsset_256x256_png.png)" NoiseAsset_256X256_PNG.png)
log=$W/dotnet.log
dotnet build "$proj" -c Release -p:SkipCargo=true -p:SelfContained=true -p:RustTriple=$triple \
  -p:AppxGeneratePriEnabled=false -o "$W/app" >"$log" 2>&1 || { grep -E "error" "$log" | sort -u | head; exit 1; }

# Resource index
if [ ! -e "$W/pri/SimpleTax.pri" ]; then
  mkdir -p "$W/pri"; cp "$HERE/extra/priconfig.xml" "$sdk/x64/makepri.exe" "$W/pri/"
  ls "$NUGET"/microsoft.windowsappsdk.*/2.7.2/runtimes-framework/win-x64/native/*.pri | sed 's#^#Z:#; s#/#\\#g; s#$#\r#' > "$W/pri/pri.resfiles"
  d="Z:${W//\//\\}\\pri"
  (cd "$W/pri" && timeout 60 wine makepri.exe New /ProjectRoot "$d" /ConfigXml "$d\\priconfig.xml" \
     /OutputFile "$d\\SimpleTax.pri" /IndexName SimpleTax /Overwrite >makepri.log 2>&1 </dev/null) || { tr -d '\0' <"$W/pri/makepri.log" | tail -5; exit 1; }
fi
cp "$W/pri/SimpleTax.pri" "$W/app/SimpleTax.pri"; cp "$W/pri/SimpleTax.pri" "$W/app/resources.pri"

# Stand-in for the parts of Windows' compositor that Wine lacks.
mkdir -p "$W/shim"; cd "$W/shim"
udk=$NUGET/microsoft.windowsappsdk.interactiveexperiences/2.7.2/runtimes-framework/win-x64/native/Microsoft.Internal.FrameworkUdk.dll
python3 "$HERE/dlls.py" "$udk" "$HERE/shim" "$W"
x86_64-w64-mingw32-g++-posix -std=c++17 -O1 -w -shared -static -o dcomp.dll "$HERE"/shim/*.cpp "$HERE/shim/dcomp.def" \
  -lgdi32 -luser32 -lole32 -luuid -ldxguid -ld3d11 -ldxgi
echo 'int x;' > empty.c
x86_64-w64-mingw32-gcc -shared -nostdlib -Wl,--entry=0 -o udkproxy.dll empty.c udk.def
cp dcomp.dll "$W/app/dcomp.dll"; cp dcomp.dll "$SYS32/wuicomp.dll"
cp udkproxy.dll "$W/app/Microsoft.Internal.FrameworkUdk.dll"
cp "$SYS32"/{api-ms-win-appmodel-unlock-l1-1-0,ext-ms-win-windowing-internal-l1-1-0,bcp47mrm}.dll "$W/app/"
cp "$(ls "$NUGET"/microsoft.windowsdesktop.app.runtime.win-x64/*/runtimes/win-x64/native/D3DCompiler_47_cor3.dll | tail -1)" "$W/app/d3dcompiler_47.dll"
echo "Built $W/app. Next: $HERE/run.sh --demo"
