# Better Scroll

A personal Android app: a finite feed of news and preprints that learns what you like, short theory
courses in statistics and ML, daily puzzles and Bible reading. No server: GitHub Actions builds the
data, and everything about you stays on the phone.

## Install on the phone

1. On the phone, open this repository's **Releases** page and download `better-scroll.apk` from the
   release called `latest`.
2. Open the downloaded file. Android asks you to allow your browser (or Files app) to install unknown
   apps: allow it, then tap **Install**. Play Protect may warn that it does not know the developer.
3. Open Better Scroll. It works straight away from the data built into the app.
4. To update, download and open the newer APK. It installs over the old one and keeps your data.

The release appears after the **Android** workflow has run on the default branch. The first fresh
data appears after **Refresh data** has run (Actions tab, Refresh data, **Run workflow**).

## Signing

By default the APK is signed with `app/android/dev.keystore`, which is **public** (it is in this
repository, password `betterscroll-dev`). That makes every build install over the last with no setup,
but it also means **anyone can sign an APK that your phone would accept as an update**. Only install
APKs from this repository's releases.

To use a private key instead, create one and add these repository secrets (Settings, Secrets and
variables, Actions):

    keytool -genkeypair -keystore release.keystore -alias better-scroll -keyalg RSA -keysize 2048 -validity 10000
    base64 -w0 release.keystore

`ANDROID_KEYSTORE_BASE64` (the base64 output), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`,
`ANDROID_KEY_PASSWORD`. Set all four or none. Keep a copy of the keystore somewhere safe.

Changing key means **uninstalling the app first, which deletes its data: export a backup from the app
before you do**.

## How learning works

A small Bayesian logistic regression runs on the phone. Each item is described by a text embedding,
its topic and its source; what you read, save or dismiss updates a Gaussian posterior over the
weights, with mild forgetting. Each refresh ranks by Thompson sampling (one posterior draw), mixed
with recency and importance, then spreads out near-duplicates. Nothing is sent anywhere.

## Adding sources and courses

- **Source:** add a line to `pipeline/sources.yaml` (see `pipeline/README.md`). It is picked up by the
  next data refresh.
- **Course:** add `courses/<id>/course.json` and lesson files (format in `docs/ARCHITECTURE.md`), then
  run `python courses/build_courses.py --out out/courses.json` to check it.

## Data refresh

`.github/workflows/daily.yml` runs four times a day and replaces the `data` branch with a single
commit. If one generator fails, its previous file is kept and the run is marked failed.
**Scheduled workflows only run from the default branch.** GitHub disables schedules after 60 days
without repository activity; the workflow re-enables itself each run to prevent this, but if the app
goes stale, check the Actions tab.

## Local development

Needs Node 24, Python 3.12, and for the APK JDK 21 and the Android SDK (platform 37, build-tools 36).

    cd app && npm ci
    npm run dev          # in the browser
    npm test
    npm run android:apk  # set ANDROID_HOME; APK in android/app/build/outputs/apk/release/
    (cd android && ./gradlew :app:testDebugUnitTest)

From the repository root (use separate virtual environments for the two generators, as their pins differ):

    pip install -r pipeline/requirements.txt && python -m pipeline --out out/feed.json
    pip install -r games_gen/requirements.txt && python -m games_gen --out out/games.json
    pip install pyyaml && python courses/build_courses.py --out out/courses.json

## Cost

Nothing. GitHub Actions is free for public repositories, and there is no hosting.
