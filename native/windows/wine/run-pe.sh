#!/bin/bash
# Lets the .NET build start the Windows SDK's tools (mt.exe) through Wine. Unix paths become Z: paths.
. "$(dirname "$(readlink -f "$0")")/env.sh"
export WINEDLLOVERRIDES="mscoree,mshtml="
exe=$1; shift; a=()
for x in "$@"; do
  case $x in
    -out:/*) x="-out:Z:${x#-out:}";;
    /*/*) x="Z:$x";;
  esac
  a+=("$x")
done
exec wine "$exe" "${a[@]}"
