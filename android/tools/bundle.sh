#!/usr/bin/env bash
# Standalone Android SDK path. Sign release output on the owner's workstation.
set -euo pipefail
cd "$(dirname "$0")/.."
variant=${1:?debug or release}
case "$variant" in
  debug) suffix=.dev; label=-dev ;;
  release) suffix=; label= ;;
  *) exit 2 ;;
esac
: "${ANDROID_JAR:?API 36 android.jar}" "${BUILD_TOOLS:?Android 36 build tools directory}" "${BUNDLETOOL:?bundletool-all jar}"
root="$PWD/app/build/standalone/$variant"
rm -rf "$root"
mkdir -p "$root"/{classes,dex,module/manifest}
node tools/stage.cjs "$variant" "$root/module/assets"
src=app/src/main
cp -R "$src/assets/." "$root/module/assets/"
pkg=com.aynbeirut.wib$suffix
sed "s/<manifest /<manifest package=\"$pkg\" /" "$src/AndroidManifest.xml" > "$root/AndroidManifest.xml"
"$BUILD_TOOLS/aapt2" compile --dir "$src/res" -o "$root/res.zip"
"$BUILD_TOOLS/aapt2" link --proto-format -I "$ANDROID_JAR" --manifest "$root/AndroidManifest.xml" \
  --min-sdk-version 26 --target-sdk-version 36 --version-code 3 --version-name "0.10.0$label" \
  -o "$root/resource.apk" "$root/res.zip"
unzip -qo "$root/resource.apk" -d "$root/module"
mv "$root/module/AndroidManifest.xml" "$root/module/manifest/"
java -m jdk.compiler/com.sun.tools.javac.Main -source 11 -target 11 -classpath "$ANDROID_JAR" \
  -d "$root/classes" "$src/java/com/aynbeirut/wib/MainActivity.java"
java -cp "$BUILD_TOOLS/lib/d8.jar" com.android.tools.r8.D8 --release --min-api 26 \
  --lib "$ANDROID_JAR" --output "$root/dex" "$root"/classes/com/aynbeirut/wib/*.class
mv "$root/dex" "$root/module/"
(cd "$root/module" && zip -qr ../base.zip .)
java -jar "$BUNDLETOOL" build-bundle --modules="$root/base.zip" --output="$root/unsigned.aab"
java -jar "$BUNDLETOOL" validate --bundle="$root/unsigned.aab"
