#!/bin/sh
# Compiles the Windows app on any OS with the .NET SDK, to type-check it against the
# real WinUI 3 API. The PRI and manifest steps need Windows tools, so they're skipped:
# the result doesn't run. Build for real on Windows (see native/README.md).
set -e
cd "$(dirname "$0")/SimpleTax"
dotnet build -c Release -p:SkipCargo=true -p:AppxGeneratePriEnabled=false -p:WindowsAppSDKSelfContained=false -v q -clp:NoSummary "$@"
