# GitLab CI: Build APK → Firebase App Distribution → Telegram Notif

## Goal
Set up GitLab CI pipeline untuk BY ONE AYO:
1. Build APK (preview build) di GitLab CI runner
2. Upload APK ke Firebase App Distribution
3. Kirim link download + notif ke Telegram

## Current Context
- **Project:** `/home/fiqi/PROJECTS SM/by-one-ayo`
- **Monorepo structure:** `mobile/` (Expo RN), `server/` (NestJS)
- **Expo SDK:** ~54.0.33, React Native 0.81.5
- **EAS config:** `eas.json` sudah ada dengan profile `preview` (APK, internal distribution)
- **Package:** `com.laradinus.bya`
- **Android folder:** tidak ada di repo (di `.gitignore`, perlu di-generate)
- **EAS project ID:** `b8958342-01b5-4424-9c92-c897c1e265f3`
- **GitLab remote:** `git@gitlab.com:imhcode/boa-master.git` (branch `main`)
- **CI file:** belum ada

## Approach: EAS Build via GitLab CI

Karena tidak ada native `android/` folder di repo dan project menggunakan Expo managed workflow (newArchEnabled, eas.json), build APK paling reliable menggunakan **EAS Build CLI** di CI — bukan Gradle langsung. EAS menangani semua native code generation.

### Pipeline Flow
```
push tag v* / manual trigger
  → install deps (npm ci)
  → eas build --platform android --profile preview --non-interactive
  → download APK artifact
  → firebase appdistribution:distribute
  → curl Telegram Bot API (send message + document)
```

## Step-by-Step Plan

### Step 1: Update `.gitignore`
**File:** `mobile/.gitignore`
- Remove `/android` dari gitignore (EAS butuh native folder bisa exist, tapi kita build via EAS jadi sebenarnya tidak perlu commit)
- **Keputusan:** Tidak perlu ubah. EAS build di CI men-generate native folder sendiri. Biarkan `.gitignore` apa adanya.

### Step 2: Buat `.gitlab-ci.yml`
**File:** `.gitlab-ci.yml` (root repo)

```yaml
stages:
  - build
  - distribute

variables:
  WORKING_DIR: "mobile"
  NODE_VERSION: "20"
  EAS_CLI_VERSION: ">=16.25.0"

# Only trigger on tags or manual
build-apk:
  stage: build
  image: node:${NODE_VERSION}
  rules:
    - if: $CI_COMMIT_TAG =~ /^v*/
    - if: $CI_PIPELINE_SOURCE == "web"  # manual trigger from GitLab UI
  cache:
    key: ${CI_COMMIT_REF_SLUG}-node
    paths:
      - ${WORKING_DIR}/node_modules/
  before_script:
    - cd ${WORKING_DIR}
    - npm ci
    - npm install -g eas-cli
  script:
    - eas build --platform android --profile preview --non-interactive --no-wait=false
    # EAS build --no-wait=false blocks until build finishes
    # Output includes download URL
  artifacts:
    paths:
      - ${WORKING_DIR}/build/
    expire_in: 1 day

distribute-firebase:
  stage: distribute
  image: node:${NODE_VERSION}
  needs: [build-apk]
  dependencies: [build-apk]
  rules:
    - if: $CI_COMMIT_TAG =~ /^v*/
    - if: $CI_PIPELINE_SOURCE == "web"
  before_script:
    - cd ${WORKING_DIR}
    - npm install -g firebase-tools
  script:
    - |
      APK_PATH=$(find build/ -name "*.apk" | head -1)
      firebase appdistribution:distribute "$APK_PATH" \
        --app "$FIREBASE_APP_ID" \
        --token "$FIREBASE_TOKEN" \
        --groups "internal-testers" \
        --release-notes "Build $CI_COMMIT_TAG from pipeline #$CI_PIPELINE_ID"
  after_script:
    - |
      APK_PATH=$(find build/ -name "*.apk" | head -1)
      # Send to Telegram
      curl -s -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
        -H "Content-Type: application/json" \
        -d "{\"chat_id\": \"${TELEGRAM_CHAT_ID}\", \"text\": \"🚀 *BY ONE AYO* — New APK available!\n\nTag: \`$CI_COMMIT_TAG\`\nPipeline: \`#$CI_PIPELINE_ID\`\n[Download from Firebase](https://appdistribution.firebase.dev/i/$FIREBASE_APP_ID)\", \"parse_mode\": \"Markdown\"}"
      # Optionally send APK as document
      curl -s -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendDocument" \
        -F "chat_id=${TELEGRAM_CHAT_ID}" \
        -F "document=@${APK_PATH}" \
        -F "caption=\"📦 BY ONE AYO APK — $CI_COMMIT_TAG\""
```

### Step 3: Setup CI/CD Variables di GitLab
**Location:** GitLab → Settings → CI/CD → Variables

| Variable | Value | Protected | Masked |
|----------|-------|-----------|--------|
| `EXPO_TOKEN` | EAS access token (dari `eas login` → token) | ✅ | ✅ |
| `FIREBASE_APP_ID` | Firebase Android App ID (e.g. `1:123:android:abc`) | ✅ | ❌ |
| `FIREBASE_TOKEN` | Firebase CI token (`firebase login:ci`) | ✅ | ✅ |
| `TELEGRAM_BOT_TOKEN` | Hermes bot token | ✅ | ✅ |
| `TELEGRAM_CHAT_ID` | Fiqi's chat ID (191238951) | ✅ | ❌ |

### Step 4: Fix EAS Build Download di CI
**Problem:** `eas build` by default upload ke EAS servers, perlu download APK setelah selesai.
**Solution:** Gunakan `--local` flag untuk build di runner langsung (lebih reliable untuk CI).

Revisi Step 2 — gunakan **local build**:
```yaml
script:
  - eas build --platform android --profile preview --local --non-interactive
  - mkdir -p build/
  - find . -name "*.apk" -exec cp {} build/ \;
```

Ini menghindari dependency ke EAS cloud build queue dan menghasilkan APK langsung di filesystem.

### Step 5: Verify Android SDK di Runner
**Problem:** `eas build --local` butuh Android SDK (JAVA_HOME, ANDROID_HOME).
**Solution:** Gunakan Docker image yang sudah include Android SDK, atau install di `before_script`.

Image rekomendasi: `cimg/android:2024.07` (CircleCI) atau custom image.

**Better approach:** Gunakan `node` image + install Android SDK di `before_script`:

```yaml
before_script:
  - cd ${WORKING_DIR}
  - npm ci
  - npm install -g eas-cli
  - |
    apt-get update && apt-get install -y --no-install-recommends \
      openjdk-17-jdk-headless \
      wget unzip
    export ANDROID_HOME=/opt/android-sdk
    mkdir -p $ANDROID_HOME/cmdline-tools
    wget -q https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip -O /tmp/cmdline-tools.zip
    unzip -q /tmp/cmdline-tools.zip -d $ANDROID_HOME/cmdline-tools
    mv $ANDROID_HOME/cmdline-tools/cmdline-tools $ANDROID_HOME/cmdline-tools/latest
    export PATH=$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$PATH
    yes | sdkmanager --licenses > /dev/null
    sdkmanager "platform-tools" "platforms;android-35" "build-tools;35.0.0"
  export JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64
  export ANDROID_HOME=/opt/android-sdk
```

### Step 6: Test Pipeline
1. Commit `.gitlab-ci.yml` dan push ke `main`
2. Trigger manual dari GitLab UI (CI/CD → Pipelines → Run pipeline)
3. Atau push tag: `git tag v0.1.0-preview && git push --tags`

## Files to Create/Modify

| File | Action | Description |
|------|--------|-------------|
| `.gitlab-ci.yml` | CREATE | Pipeline definition (root repo) |
| `mobile/.gitignore` | NO CHANGE | Biarkan apa adanya |

## Pre-requisites (Fiqi perlu lakukan manual)

1. **EAS Token:** `eas login` di lokal → copy token dari `~/.expo/pass` atau `eas whoami`
2. **Firebase:**
   - Project sudah ada di Firebase Console?
   - Jika belum: buat project → tambah Android app (package `com.laradinus.bya`) → download `google-services.json`
   - Dapatkan App ID dari Project Settings
   - Generate CI token: `firebase login:ci`
3. **GitLab Runner:** Shared runner sudah cukup (Docker executor), atau setup private runner jika build butuh resource besar
4. **Telegram:** Token bot dan chat_id sudah ada (Hermes bot)

## Risks & Tradeoffs

| Risk | Mitigation |
|------|------------|
| Build lama (10-20 min) karena install Android SDK setiap kali | Gunakan cache untuk `$ANDROID_HOME` dan `node_modules` |
| EAS local build butuh banyak disk/RAM | Gunakan runner dengan min 8GB RAM, 20GB disk |
| Firebase App Distribution tester list | Pastikan group `internal-testers` sudah dibuat dan Fiqi ditambahkan |
| APK size besar | Profile `preview` sudah set APK (bukan AAB), ukuran reasonable |

## Open Questions

1. **Firebase project sudah ada?** Perlu setup atau sudah?
2. **Runner specs?** Shared GitLab runner (free tier) punya Docker executor, tapi resource terbatas. Build APK bisa timeout 1hr default.
3. **Mau trigger otomatis per push ke `main`, atau hanya per tag?** Plan saat ini: per tag + manual.
4. **Testing group di Firebase?** Siapa saja yang dapat akses APK?
