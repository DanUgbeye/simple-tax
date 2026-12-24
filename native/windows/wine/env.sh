# Shared settings. Everything is built in $W, outside the repo.
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
NATIVE=$(cd "$HERE/../.." && pwd)
W=${SIMPLETAX_WINE:-$HOME/.cache/simpletax-wine}
NUGET=${NUGET_PACKAGES:-$HOME/.nuget/packages}
SYS32=$W/prefix/drive_c/windows/system32
export WINEPREFIX=$W/prefix DISPLAY=${SIMPLETAX_DISPLAY:-:77} WINEDEBUG=${WINEDEBUG--all}
export WINEDLLOVERRIDES="mshtml=;dcomp=n;d3dcompiler_47=n,b"
export PATH=$W/wine/bin:$PATH DOTNET_NOLOGO=1 DOTNET_CLI_TELEMETRY_OPTOUT=1
start_display() {
  xdpyinfo >/dev/null 2>&1 && return
  setsid Xvfb "$DISPLAY" -screen 0 1400x950x24 +extension GLX >/dev/null 2>&1 &
  for _ in $(seq 50); do xdpyinfo >/dev/null 2>&1 && return; sleep .1; done
  echo "Xvfb did not start on $DISPLAY" >&2; return 1
}
