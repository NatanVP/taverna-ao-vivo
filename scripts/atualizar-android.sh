#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export RODA_VERSION="${1:-0.4.12}"
# Sem JAVA_HOME, usa o JDK do javac que está no PATH. O build exige a versão 21.
if [[ -z "${JAVA_HOME:-}" ]]; then
  javac_path="$(command -v javac)" || { echo 'JDK 21 não encontrado: instale-o ou defina JAVA_HOME.' >&2; exit 1; }
  JAVA_HOME="$(dirname "$(dirname "$(readlink -f "$javac_path")")")"
fi
[[ "$("$JAVA_HOME/bin/javac" -version 2>&1)" == "javac 21"* ]] || { echo "JDK 21 não encontrado em $JAVA_HOME: defina JAVA_HOME." >&2; exit 1; }
export JAVA_HOME
export ANDROID_HOME="${ANDROID_HOME:-$HOME/.local/share/roda-toolchain/android-sdk}"
export TOOLCHAINDIR="${TOOLCHAINDIR:-$HOME/.local/share/roda-toolchain/go}"
export PATH="$JAVA_HOME/bin:$HOME/.local/share/roda-toolchain/node-v24.21.0-linux-x64/bin:$PATH"
./scripts/build-android.sh
node --env-file-if-exists=.env scripts/publish-android.mjs "dist/Roda-$RODA_VERSION-Android.apk" "${2:-Melhorias e correções do Roda.}"
