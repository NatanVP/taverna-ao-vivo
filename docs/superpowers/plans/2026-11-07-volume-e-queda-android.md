# Volume alto e chamada que não cai no Android — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:test-driven-development. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No celular, a voz da chamada fica realmente mais alta (teclas de volume e viva-voz funcionando, reforço sem distorcer) e uma oscilação de rede não derruba nem recarrega a chamada.

**Architecture:** Task 1 só cliente web (`public/`, chega na hora, sem APK). Task 2 nativo (`RodaActivity.kt`, `RodaCallService.kt` no vendor). Task 3 sincroniza `android/roda.patch`, versão 0.4.11, gera o APK; publicar só com confirmação do Natan.

**Spec (diagnóstico de 07/11/2026, aprovado pelo Natan):**
- Chromium põe o Android em `MODE_IN_COMMUNICATION` ao abrir o microfone com AEC e toca a saída como `AAUDIO_USAGE_VOICE_COMMUNICATION` (`media/audio/android/audio_manager_android.cc`). O TAV manda as teclas para `STREAM_MUSIC` e força `MODE_NORMAL` no viva-voz: teclas mexem no volume errado e o viva-voz briga com o Chromium. Element X, Jitsi e Signal usam `MODE_IN_COMMUNICATION` + `STREAM_VOICE_CALL`.
- Reforço de 175%/200% é `GainNode` puro: acima do fundo de escala só corta pico.
- `showPageIfReady()`/`releaseNetwork()` voltam para a tela inicial e fazem `web.loadUrl(server)` quando o Tailscale sai de Running ou recria o TUN (`libtailscale/net.go` `updateTUN` → `builder.Establish()`): a página recarrega e a chamada morre.

## Global Constraints

- Cliente novo funciona com o servidor atual; nada em `server/`.
- Estilo denso dos arquivos; strings visíveis em português.
- Testes com `TMPDIR=/tmp`.
- Não ler `.env`, `data/`, `android-signing/`, `update-keys/`. Não publicar versão.

---

### Task 1: Reforço com limitador e religar mídia cedo
Saída de áudio passa por um limitador para o reforço deixar a voz mais alta sem distorcer; ICE é reiniciado após alguns segundos em `disconnected`.

**Files:**
- Modify: `public/call-audio.js`
- Modify: `public/call.js`
- Test: `test/playback-limiter.test.js`
- Test: `test/check-playback-limiter.mjs`

- [x] **Step 1: Teste que falha** — grafo `source→gain→barramento→limitador→destination` e restartIce após `disconnected` sustentado (stubs, `node:test`); Playwright com `OfflineAudioContext`: seno 0,5 com ganho 3,5 sai com pico ≤ 1 e RMS maior que com ganho 1.
- [x] **Step 2: Implementar** — `Playback` com barramento mestre + `DynamicsCompressorNode` como limitador; `oniceconnectionstatechange` agenda `restartIce` em `disconnected` e cancela ao voltar.
- [x] **Step 3: Ver passar** — `npm test`, `node test/check-playback-limiter.mjs`, `npm run test:browser`, `npm run test:calls`, `node test/android-call-bridge.mjs`.
- [x] **Step 4: Commit** — `git commit -m "Chamada: reforço de voz com limitador e ICE reiniciado cedo"`

### Task 2: Android no modo de chamada e sem recarregar na oscilação
Volume de chamada nas teclas, viva-voz sem trocar o modo, e a página continua aberta quando a VPN pisca ou troca de rede.

**Files:**
- Modify: `android/vendor/tailscale-android/android/src/main/java/com/tailscale/ipn/RodaActivity.kt`
- Modify: `android/vendor/tailscale-android/android/src/main/java/com/tailscale/ipn/RodaCallService.kt`
- Create: `android/vendor/tailscale-android/android/src/main/java/com/tailscale/ipn/RodaNetworkPolicy.kt`
- Test: `android/vendor/tailscale-android/android/src/test/java/com/tailscale/ipn/RodaNetworkPolicyTest.kt`

- [x] **Step 1: Teste que falha** — política pura: página carregada + rede piscou/trocou → não recarrega, só rebinda; página nunca carregada → carrega.
- [x] **Step 2: Implementar** — `volumeControlStream` = `STREAM_VOICE_CALL` com chamada ativa, padrão fora dela; serviço mantém `MODE_IN_COMMUNICATION` e troca só o dispositivo (`setCommunicationDevice`/`isSpeakerphoneOn`); queda/troca da VPN com página carregada não chama `showHome()` nem `loadUrl`; logs `RodaCall` no ponto da queda.
- [x] **Step 3: Ver passar** — `./gradlew testDebugUnitTest compileReleaseKotlin`, `node test/android-call-bridge.mjs`, `node test/android-tunnel-browser.mjs`.
- [x] **Step 4: Commit** — `git commit -m "Android: volume de chamada nas teclas, viva-voz no modo de chamada e oscilação da VPN sem recarregar"`

### Task 3: APK 0.4.11
Regenera `android/roda.patch`, sobe a versão e gera o APK assinado; publicar só com confirmação.

**Files:**
- Modify: `android/roda.patch`
- Modify: `scripts/build-android.sh`
- Modify: `docs/ESTADO.md`
- Create: `docs/funcionalidades/F10-volume-e-queda-android.md`

- [x] **Step 1: Regenerar o patch** — a partir do vendor, conferido com `git apply --check` numa cópia da revisão fixada.
- [x] **Step 2: Gerar o APK** — `scripts/build-android.sh` com `RODA_VERSION=0.4.11`; `apksigner verify`.
- [x] **Step 3: Registrar** — `docs/ESTADO.md` e o combinado em `docs/funcionalidades/F10-volume-e-queda-android.md`, com o que depende do celular real.
- [x] **Step 4: Commit** — `git commit -m "Android 0.4.11: volume de chamada e chamada estável na oscilação da rede"`
