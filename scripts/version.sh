#!/bin/bash
# The native apps' version, which is written in several places.
#   scripts/version.sh             print it
#   scripts/version.sh check       fail if the places disagree
#   scripts/version.sh set 0.4.0   change it everywhere
set -euo pipefail
cd "$(dirname "$0")/../native"
current=$(sed -n 's/^version = "\(.*\)"$/\1/p' Cargo.toml | head -1)

# file | text around the version, with @ where it goes
places='Cargo.toml|version = "@"
apple/project.yml|MARKETING_VERSION: "@"
apple/SimpleTax/Views/MoreViews.swift|SimpleTax @ ·
android/app/build.gradle.kts|versionName = "@"
android/app/src/main/java/ng/simpletax/app/ui/More.kt|SimpleTax @ ·
windows/SimpleTax/SimpleTax.csproj|<Version>@</Version>
windows/SimpleTax/app.manifest|assemblyIdentity version="@.0"
windows/SimpleTax/UI/MorePages.cs|SimpleTax @ ·'

check() {
  local bad=0
  while IFS='|' read -r file text; do
    grep -qF -- "${text/@/$1}" "$file" || { echo "native/$file doesn't say ${text/@/$1}" >&2; bad=1; }
  done <<<"$places"
  return $bad
}

case ${1:-} in
  "") echo "$current";;
  check) check "$current" && echo "$current everywhere";;
  set)
    new=${2:-}
    [[ $new =~ ^([0-9]+)\.([0-9]+)\.([0-9]+)$ ]] || { echo "Give a version like 0.4.0" >&2; exit 1; }
    code=$((BASH_REMATCH[1] * 10000 + BASH_REMATCH[2] * 100 + BASH_REMATCH[3]))
    check "$current"
    while IFS='|' read -r file text; do
      OLD=${text/@/$current} NEW=${text/@/$new} perl -pi -e 's/\Q$ENV{OLD}\E/$ENV{NEW}/' "$file"
    done <<<"$places"
    # Android only updates an app to a higher versionCode.
    CODE=$code perl -pi -e 's/versionCode = \d+/versionCode = $ENV{CODE}/' android/app/build.gradle.kts
    NEW=$new perl -0pi -e 's/(name = "simpletax(?:-core|-ffi)?"\nversion = ")[^"]*/$1$ENV{NEW}/g' Cargo.lock
    check "$new" && echo "$current → $new";;
  *) sed -n 2,5p "../scripts/version.sh"; exit 1;;
esac
