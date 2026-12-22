#!/usr/bin/env bash
set -euo pipefail

# Builds OTT HUB into a debug Android APK.
# Requirements: Node.js 18+, Java JDK 17+, and Android SDK (ANDROID_HOME set).

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

if ! command -v java >/dev/null 2>&1 || [ -z "${ANDROID_HOME:-}" ]; then
  echo "ERROR: Java JDK 17+ and ANDROID_HOME (Android SDK) are required to build an APK."
  echo "See apk/README.md for setup instructions."
  exit 1
fi

echo "1/4 Building web app..."
cd "$ROOT_DIR"
npm run build

echo "2/4 Preparing Capacitor Android project in apk/android..."
cd "$SCRIPT_DIR"
if [ ! -f package.json ]; then
  npm init -y >/dev/null
fi
npm install --no-audit --no-fund @capacitor/core @capacitor/cli @capacitor/android

if [ ! -d android ]; then
  npx cap add android
fi

echo "3/4 Syncing built web assets..."
npx cap copy android

echo "4/4 Compiling APK with Gradle..."
cd android
./gradlew assembleDebug

OUT_APK="$SCRIPT_DIR/OTT-HUB-debug.apk"
cp app/build/outputs/apk/debug/app-debug.apk "$OUT_APK"
echo "Done! APK saved to: $OUT_APK"
