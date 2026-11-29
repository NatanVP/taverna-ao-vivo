#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
# Usa o JDK de JAVA_HOME ou, sem ele, o javac e o java do PATH.
jdk_bin="${JAVA_HOME:+$JAVA_HOME/bin/}"
output="$(mktemp -d)"
trap 'rm -rf "$output"' EXIT
"${jdk_bin}javac" -d "$output" android/vendor/tailscale-android/android/src/main/java/com/tailscale/ipn/RodaTunnelProxy.java test/android/RodaTunnelProxyTest.java
"${jdk_bin}java" -cp "$output" RodaTunnelProxyTest
