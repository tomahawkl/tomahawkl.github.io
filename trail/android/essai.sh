#!/bin/bash
# Essaie l'appli sur un Android virtuel : essai.sh <36 | dernier> <cible 34 | 36>. Prévu pour les machines de GitHub (accélération KVM).
# La copie essayée lit le site de ce dossier, servi en local, et porte une clé jetable : rien de personnel, rien de publié.
set -eu
D=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d); S="$ANDROID_HOME"; export ANDROID_AVD_HOME="$T/avd"; mkdir "$T/avd"; M="$S/cmdline-tools/latest/bin"
export PATH="$S/platform-tools:$S/emulator:$PATH"
(yes || true) | "$M/sdkmanager" --licenses > /dev/null 2>&1 || true
"$M/sdkmanager" --list 2> /dev/null | grep -o 'system-images;android-[0-9.]*;google_apis[a-z_0-9]*;x86_64' | grep -v ps16k | sort -t- -k3 -V -u > "$T/images"
if [ "$1" = dernier ]; then I=$(grep -v playstore "$T/images" | tail -1); else I=$(grep "android-$1;" "$T/images" | grep -v playstore | head -1); fi
echo "Android virtuel : $I, cible $2"
"$M/sdkmanager" "platforms;android-34" "build-tools;35.0.0" platform-tools emulator "$I" > /dev/null

# Copie d'essai : site local, page observable, cible choisie
cp -r "$D" "$T/android"
sed -i 's#https://tomahawkl.github.io/trail/#http://localhost:8407/#; s#https://tomahawkl.github.io#http://localhost:8407#; s#super.onCreate(b);#super.onCreate(b); WebView.setWebContentsDebuggingEnabled(true);#' "$T/android/src/fr/trace/trail/Accueil.java"
sed -i "s/usesCleartextTraffic=\"false\"/usesCleartextTraffic=\"true\"/; s/targetSdkVersion=\"34\"/targetSdkVersion=\"$2\"/" "$T/android/AndroidManifest.xml"
printf essai-jetable > "$T/passe"
keytool -genkeypair -keystore "$T/cle.jks" -storepass essai-jetable -alias e -keyalg RSA -validity 30 -dname CN=essai > /dev/null 2>&1
sh "$T/android/construire.sh" "$S" "$T/cle.jks" "$T/passe" "$T/essai.apk" > "$T/fabrique" 2>&1 || { tail -5 "$T/fabrique"; exit 1; }

(cd "$D/.." && exec python3 -m http.server 8407 --bind 127.0.0.1 > /dev/null 2>&1) &
echo no | "$M/avdmanager" create avd -n essai -k "$I" -d pixel_7 > "$T/creation" 2>&1 || { tail -5 "$T/creation"; exit 1; }
emulator -avd essai -no-window -no-audio -no-boot-anim -no-snapshot -memory 4096 -gpu swiftshader_indirect > "$T/emulateur" 2>&1 &
timeout 420 adb wait-for-device shell 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 2; done' || { echo "Android n'a pas démarré"; tail -15 "$T/emulateur"; exit 1; }
adb shell settings put global window_animation_scale 0
adb reverse tcp:8407 tcp:8407
adb install -g "$T/essai.apk" > /dev/null
timeout 540 node "$D/essai.js"
