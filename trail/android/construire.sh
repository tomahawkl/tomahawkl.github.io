#!/bin/sh
# Fabrique l'appli sans Gradle ni bibliothèque : construire.sh <SDK Android> <clé.jks> <fichier du mot de passe> <sortie.apk>
set -e
D=$(cd "$(dirname "$0")" && pwd); B="$1/build-tools/35.0.0"; J="$1/platforms/android-34/android.jar"; T=$(mktemp -d)
"$B/aapt2" compile --dir "$D/res" -o "$T/res.zip"
"$B/aapt2" link -o "$T/a.apk" -I "$J" --manifest "$D/AndroidManifest.xml" --java "$T/gen" "$T/res.zip"
mkdir "$T/cl" && javac -nowarn -source 11 -target 11 -encoding UTF-8 -classpath "$J" -d "$T/cl" $(find "$D/src" "$T/gen" -name '*.java')
"$B/d8" --release --min-api 29 --lib "$J" --output "$T" $(find "$T/cl" -name '*.class')
(cd "$T" && zip -q a.apk classes.dex)
"$B/zipalign" -f 4 "$T/a.apk" "$T/b.apk"
"$B/apksigner" sign --ks "$2" --ks-pass "file:$3" --out "$4" "$T/b.apk"
"$B/apksigner" verify --print-certs "$4" | grep SHA-256
