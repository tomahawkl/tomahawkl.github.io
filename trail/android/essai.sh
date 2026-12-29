#!/bin/bash
# Essaie l'appli sur un Android virtuel : essai.sh <36 | dernier> <cible 34 | 36>. Prévu pour les machines de GitHub (accélération KVM).
# La copie essayée lit le site de ce dossier, servi en local, et porte une clé jetable : rien de personnel, rien de publié.
set -eu
trap 'exit 3' ERR
D=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d); S="$ANDROID_HOME"; export ANDROID_AVD_HOME="$T/avd"; mkdir "$T/avd"; M="$S/cmdline-tools/latest/bin"
export PATH="$S/platform-tools:$S/emulator:$PATH"
(yes || true) | "$M/sdkmanager" --licenses > /dev/null 2>&1 || true
"$M/sdkmanager" --list 2> /dev/null | grep -o 'system-images;android-[0-9.]*;google_apis[a-z_0-9]*;x86_64' | sort -t- -k3 -V -u > "$T/images"
if [ "$1" = dernier ]; then I=$(grep -v "playstore\|ps16k" "$T/images" | tail -1 || true); I=${I:-$(tail -1 "$T/images")}; else I=$(grep "android-$1;" "$T/images" | grep -v 'playstore\|ps16k' | head -1); fi
echo "Android virtuel : $I, cible $2"
"$M/sdkmanager" "platforms;android-34" "build-tools;35.0.0" platform-tools emulator "$I" > /dev/null

# Copie d'essai : site local, page observable, cible choisie
cp -r "$D" "$T/android"
sed -i 's#https://tomahawkl.github.io/trail/#http://localhost:8407/#; s#https://tomahawkl.github.io#http://localhost:8407#; s#super.onCreate(b);#super.onCreate(b); WebView.setWebContentsDebuggingEnabled(true);#' "$T/android/src/fr/trace/trail/Accueil.java"
sed -i "s/usesCleartextTraffic=\"false\"/usesCleartextTraffic=\"true\"/; s/targetSdkVersion=\"34\"/targetSdkVersion=\"$2\"/" "$T/android/AndroidManifest.xml"
printf essai-jetable > "$T/passe"
keytool -genkeypair -keystore "$T/cle.jks" -storepass essai-jetable -alias e -keyalg RSA -validity 30 -dname CN=essai > /dev/null 2>&1
sh "$T/android/construire.sh" "$S" "$T/cle.jks" "$T/passe" "$T/essai.apk" > "$T/fabrique" 2>&1 || { tail -5 "$T/fabrique"; exit 3; }

(cd "$D/.." && exec python3 -m http.server 8407 --bind 127.0.0.1 > /dev/null 2>&1) &
echo no | "$M/avdmanager" create avd -n essai -k "$I" -d pixel_7 > "$T/creation" 2>&1 || { tail -5 "$T/creation"; exit 3; }
emulator -avd essai -no-window -no-audio -no-boot-anim -no-snapshot -memory ${MEMOIRE:-4096} -gpu swiftshader_indirect > "$T/emulateur" 2>&1 &
timeout 420 adb wait-for-device shell 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 2; done' || { echo "Android n'a pas démarré"; tail -15 "$T/emulateur"; exit 3; }
adb shell settings put global window_animation_scale 0
adb reverse tcp:8407 tcp:8407
# Un Android qui refuse d'installer l'appli est un vrai défaut ; un réseau coupé n'en est pas un
curl -sf -m 30 -o /dev/null --retry 3 'https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json?lon=6.95&lat=48.29&resource=ign_rge_alti_wld&zonly=true' || { echo "Service de cartes injoignable"; exit 3; }
adb install -g "$T/essai.apk" > "$T/pose" 2>&1 || { echo "KO  installation refusée : $(tail -2 "$T/pose" | tr '\n' ' ' | cut -c1-200)"; grep -q INSTALL_ "$T/pose" && exit 1; exit 3; }
trap - ERR
c=0; timeout 780 node "$D/${3:-essai}.js" || c=$?; [ "$c" -gt 1 ] && exit 3; exit "$c"
