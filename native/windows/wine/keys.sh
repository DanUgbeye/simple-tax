#!/bin/bash
# keys.sh <step>...: drives the running app. Steps: a key (Tab, ctrl+n), t:TEXT, s:SECONDS, shot:FILE.png
#   keys.sh ctrl+n s:3 t:25000 shot:/tmp/new-expense.png Escape
. "$(dirname "$0")/env.sh"
win=$(xdotool search --name '^SimpleTax$' | tail -1)
[ -n "$win" ] || { echo "The app isn't running." >&2; exit 1; }
xdotool windowfocus "$win"; sleep .3
for step in "$@"; do
  case $step in
    s:*) sleep "${step#s:}";;
    shot:*) import -window root -crop 1232x855+4+1 +repage "${step#shot:}";;
    t:*) xdotool type --delay 80 "${step#t:}";;
    *) xdotool key "$step"; sleep .35;;
  esac
done
