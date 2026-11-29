#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
project="$PWD"
roda_version="${RODA_VERSION:-0.4.12}"
[[ "$roda_version" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-[a-zA-Z0-9.-]+)?$ ]] || { echo "Versão inválida." >&2; exit 1; }
source_dir="$project/android/vendor/tailscale-android"
revision=264102cc702fbd844e900227ee02e5cbb4d7f801
: "${JAVA_HOME:?Configure JAVA_HOME para JDK 21}"
: "${ANDROID_HOME:?Configure ANDROID_HOME para o SDK Android}"
: "${TOOLCHAINDIR:?Configure TOOLCHAINDIR para Go 1.27.2}"
export TOOLCHAIN_DIR="$TOOLCHAINDIR"
export PATH="$JAVA_HOME/bin:$TOOLCHAINDIR/bin:$PATH"
if [[ ! -d "$source_dir/.git" ]]; then
  git clone https://github.com/tailscale/tailscale-android.git "$source_dir"
  git -C "$source_dir" checkout "$revision"
  git -C "$source_dir" apply "$project/android/roda.patch"
fi
[[ "$(git -C "$source_dir" rev-parse HEAD)" == "$revision" ]] || { echo 'Revisão da base Android divergente.' >&2; exit 1; }
# A pasta só recebe o patch no primeiro clone: recuse compilar se ela não estiver exatamente com o android/roda.patch atual
# (a 0.4.13 saiu de uma pasta antiga, sem a detecção de fone).
git -C "$source_dir" apply --check -R "$project/android/roda.patch" 2>/dev/null || { echo 'A base Android não corresponde ao android/roda.patch atual. Reaplique o patch (veja docs/APLICATIVOS.md, Compilação) antes de compilar.' >&2; exit 1; }
cd "$source_dir"
if [[ ! -s android/libs/libtailscale.aar ]]; then
  make build-unstripped-aar
  python3 - <<'PY'
from pathlib import Path
import os,subprocess,zipfile,tempfile
strip=Path(os.environ['ANDROID_HOME'])/'ndk/23.1.7779620/toolchains/llvm/prebuilt/linux-x86_64/bin/llvm-strip'
with tempfile.TemporaryDirectory() as directory:
 root=Path(directory)
 with zipfile.ZipFile('android/libs/libtailscale_unstripped.aar') as z: z.extractall(root)
 for p in root.glob('jni/*/*.so'): subprocess.run([str(strip),'--strip-debug',str(p)],check=True)
 with zipfile.ZipFile('android/libs/libtailscale.aar','w',zipfile.ZIP_DEFLATED) as z:
  for p in root.rglob('*'):
   if p.is_file(): z.writestr(str(p.relative_to(root)),p.read_bytes())
PY
fi
cd android
./gradlew --no-daemon assembleRelease -ProdaVersion="$roda_version"
cd "$project"
umask 077
signing_dir="$project/data/android-signing"
mkdir -p "$signing_dir" "$project/dist"
if [[ ! -f "$signing_dir/roda.jks" ]]; then
  [[ ! -f "$signing_dir/password" ]] || { echo 'Senha existente sem keystore: restaure o backup da chave.' >&2; exit 1; }
  openssl rand -hex 32 > "$signing_dir/password"
  keytool -genkeypair -keystore "$signing_dir/roda.jks" -storepass:file "$signing_dir/password" -keypass:file "$signing_dir/password" -alias roda -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=Roda Private App' >/dev/null 2>&1
fi
build_tools="$ANDROID_HOME/build-tools/36.0.0"
"$build_tools/zipalign" -P 16 -f 4 "$source_dir/android/build/outputs/apk/release/android-release-unsigned.apk" "$project/dist/Roda-$roda_version-Android-unsigned.apk"
"$build_tools/apksigner" sign --ks "$signing_dir/roda.jks" --ks-pass "file:$signing_dir/password" --out "$project/dist/Roda-$roda_version-Android.apk" "$project/dist/Roda-$roda_version-Android-unsigned.apk"
"$build_tools/apksigner" verify "$project/dist/Roda-$roda_version-Android.apk"
rm "$project/dist/Roda-$roda_version-Android-unsigned.apk"
chmod 644 "$project/dist/Roda-$roda_version-Android.apk"
echo "APK: $project/dist/Roda-$roda_version-Android.apk"
