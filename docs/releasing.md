# Releasing

```
your work ──▶ development ──PR──▶ staging ──PR──▶ main
              nothing runs        beta            release
```

| Branch | What it's for | What runs |
| --- | --- | --- |
| `development` | All the latest work. Commit here, or merge feature branches in. | Nothing. |
| `staging` | The next release, being tried out. | The PR tests and builds every app. Merging it publishes a beta, like `v0.4.0-beta.7`. |
| `main` | What people use. | The PR tests and builds every app. Merging it publishes the release, like `v0.4.0`. |

Work moves one way, so open the PR into `main` from `staging`. For an urgent fix, open a PR from a
`fix/…` branch into `main`, then merge `main` back into `staging` and `development`.

## Schedule

Every two weeks. If nothing is worth releasing, skip it.

1. **First week:** work on `development`.
2. **Friday:** run `scripts/version.sh set 0.4.0` on `development`, then open the PR into `staging`
   and merge it when it's green.
3. **Second week:** use the beta. Fixes go to `development` and reach `staging` by another PR,
   which makes the next beta.
4. **Friday:** open the PR from `staging` into `main` and merge it. If the version is already out,
   nothing is published.

Raise the last number for fixes (0.4.1) and the middle one for new things (0.5.0).

## What a release has

- `simpletax_*.deb` for Ubuntu 24.04 and Debian 13
- `simpletax-android.apk`
- `simpletax-windows-x64.zip`, which isn't signed, so Windows warns before opening it
- `simpletax-ios-simulator.zip`, for the simulator or [Appetize](https://appetize.io). Real iPhones
  need an Apple Developer account and signing, which isn't set up.

The web app is tested and built, but not published anywhere.

## Android signing key: do this before anyone keeps real records

Android only updates an app with a copy signed by the same key. Until the key below is set, every
build gets a different one, so updating means uninstalling, and that **deletes the records on the phone**.

```sh
keytool -genkeypair -keystore release.jks -alias simpletax -keyalg RSA -keysize 4096 -validity 10000
base64 -w0 release.jks
```

Use one password for both prompts. In the repository's *Settings → Secrets and variables → Actions*,
add `ANDROID_KEYSTORE` (the base64 text) and `ANDROID_KEYSTORE_PASSWORD`. Keep `release.jks` and the
password somewhere safe, outside the repository: if they're lost, installed apps can't be updated.
