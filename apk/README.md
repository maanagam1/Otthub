# OTT HUB — Android APK Packaging

This web environment does not include **Java JDK** or the **Android SDK / Gradle**, so a compiled `.apk` binary cannot be generated directly inside this sandbox.

Use either option below to produce a real, installable **OTT HUB** APK:

## Option 1: Build with Android Studio / Capacitor (Full Offline Wrapper)
Run on a computer with **Node.js 18+**, **Java JDK 17+**, and **Android Studio / Android SDK** (`ANDROID_HOME` configured):

```bash
chmod +x apk/build-apk.sh
./apk/build-apk.sh
```

The script builds `dist/`, generates the Capacitor Android project inside `apk/android/`, compiles it with Gradle, and copies the finished binary to:

```text
apk/OTT-HUB-debug.apk
```

For Google Sign-In inside the Android APK, add your debug/release **SHA-1** and **SHA-256** fingerprints in **Firebase Console → Project Settings → Your Android App (`com.otthub.app`)**.

## Option 2: Zero-Setup APK via PWABuilder
1. Publish/deploy this web app to your live HTTPS URL (the site already includes `/manifest.json`).
2. Open https://www.pwabuilder.com and paste your published URL.
3. Choose **Package for Stores → Android** and download the signed `.apk` / `.aab` package directly.
