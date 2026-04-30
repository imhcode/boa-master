# Plan: Build APK EAS Local — BY ONE AYO

## Goal
Build APK preview dari project BY ONE AYO menggunakan EAS Build secara local di laptop ini.

## Environment (sudah tersedia)

| Komponen | Value |
|----------|-------|
| Android SDK | `/media/fiqi/WORK/Android/android-sdk` |
| Platform | android-36 |
| Build Tools | 35.0.0, 36.0.0 |
| NDK | 27.1.12297006 |
| JDK | OpenJDK 17 (`/usr/lib/jvm/java-17-openjdk-amd64`) |
| EAS CLI | 16.25.0 |
| Node | v22.20.0 |
| Project | `/home/fiqi/PROJECTS SM/by-one-ayo/mobile` |
| EAS Profile | `preview` (APK, internal distribution) |
| Package | `com.laradinus.bya` |

## Steps

### Step 1: Set JAVA_HOME
JAVA_HOME belum di-set di `.bashrc`. Perlu di-set sebelum build.
```
export JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64
```

### Step 2: Cek keystore / signing config
EAS local build untuk APK release butuh keystore.
- Cek apakah ada keystore yang sudah pernah dibuat untuk project ini
- Jika belum: EAS bisa generate otomatis (`--local` pertama kali akan minta buat keystore)
- Atau setup manual di `eas.json` → `preview.android.k`

### Step 3: Generate native project
Jika folder `android/` belum ada di `mobile/`:
```
cd mobile
npx expo prebuild --platform android --clean
```

### Step 4: Run EAS local build
```
cd mobile
eas build --platform android --profile preview --local
```

### Step 5: Locate APK
Output APK berada di:
```
~/PROJECTS SM/by-one-ayo/mobile/build/
```
File: `app-preview-release.apk` (atau nama serupa)

### Step 6: Distribute (opsional)
- Upload manual ke Firebase App Distribution
- Kirim ke Telegram langsung via bot
- Atau copy ke device via `adb install`

## Risks

| Risk | Mitigation |
|------|------------|
| JAVA_HOME tidak set | Export manual atau tambah ke .bashrc |
| Keystore belum ada | EAS auto-generate saat first build |
| Disk space | Build cache ~2-5GB, pastikan ruang cukup di `/media/fiqi/WORK` |
| Build lama (10-20 min) | First build paling lama, selanjutnya incremental lebih cepat |
