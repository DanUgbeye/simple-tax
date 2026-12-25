#!/bin/bash
# run.sh [app args]: starts the app, e.g. `run.sh --demo`. Log: $W/run.log. Stop it with `run.sh stop`.
. "$(dirname "$0")/env.sh"
if [ "${1:-}" = stop ]; then wineserver -k; exit 0; fi
start_display || exit 1
cd "$W/app" || exit 1
setsid wine SimpleTax.exe "$@" >"$W/run.log" 2>&1 &
for _ in $(seq 60); do xdotool search --name '^SimpleTax$' >/dev/null 2>&1 && break; sleep 1; done
xdotool search --name '^SimpleTax$' >/dev/null 2>&1 || { echo "No window after 60 s:"; tail -5 "$W/run.log"; exit 1; }
sleep 10  # first frame
echo "Running. Drive it with $HERE/keys.sh"
