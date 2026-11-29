# Android em segundo plano, notificação da chamada e ícone TAV — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A chamada no Android sobrevive a trocar de app (microfone continua, não aparece offline), a notificação vira um controle da chamada e o app passa a se chamar TAV com o ícone da taverna; entregue como APK 0.4.9 pelo atualizador.

**Architecture:** Task 1 só cliente web (`public/`, chega na hora). Task 2 nativo + ponte JS (`RodaActivity.kt`, `RodaCallService.kt`, `public/android-call.js`). Task 3 recursos do APK (ícone, nome). Task 4 sincroniza `android/roda.patch` com o vendor, gera e publica o APK (autorizado pelo Natan em 29/10/2026).

**Tech Stack:** JS em módulos ES sem build; Kotlin (AndroidX, NotificationCompat); Playwright; Gradle via `scripts/atualizar-android.sh`.

**Spec:** relato da amiga do Natan ("se eu saio para outro app minha voz para de ser reconhecida e apareço como deslogada"), auditoria do Codex (job-49) e pedido do Natan: notificação estilo player com mudo, fone, desligar e abrir o app; ícone TAV no lugar do Roda.

## Global Constraints

- O código Android que vale é `android/vendor/tailscale-android` (gerou o 0.4.8); `android/roda.patch` está desatualizado e é regenerado no fim.
- Cliente novo funciona com o servidor atual; nada em `server/`.
- Conteúdo do usuário no DOM só via `textContent`; ponte nativa só aceita mensagens da origem confiável, ≤1024 bytes.
- Strings em português; estilo denso dos arquivos.
- Testes com `TMPDIR=/tmp`.
- Não ler `.env`, `data/`, `android-signing/`, `update-keys/`.

## Review Focus

- Queda do WebSocket durante a entrada (`call.joining`) também precisa reentrar, sem duplicar entrada.
- Mic mantido durante a reconexão não pode vazar áudio: sem peers, nada é enviado; mudo continua mudo.
- Botão de mudo/fone da notificação com a página em segundo plano tem que refletir o estado real (rótulo da ação muda).
- Renderer morto: a VPN e o processo continuam; a chamada é encerrada de forma visível, sem tela branca.
- Ícone legível em máscara redonda (launcher adaptativo) e no tema claro do launcher.

---

### Task 1: Microfone sobrevive à reconexão

Numa queda, a chamada guarda a captura do microfone e a reutiliza ao reentrar, em vez de pedir `getUserMedia` com o app em segundo plano; queda durante a entrada também reentra.

**Files:**
- Modify: `public/app.js`, `public/call.js`
- Test: `test/check-call-rejoin.mjs`

**Interfaces:**
- Produces: `call.leave(notify, {keepMic: true})` mantém `this.mic`/processamento vivos; `call.join(room, rtc)` reutiliza o mic guardado se a faixa ainda estiver `live`.

- [x] **Step 1: Teste falhando** — em `check-call-rejoin.mjs`: contar chamadas a `navigator.mediaDevices.getUserMedia` (init script) e afirmar que, após queda e reentrada, o contador não aumentou e a faixa de áudio enviada é a mesma (`id`); caso extra: derrubar o socket enquanto `call.joining` e afirmar que reentra.
- [x] **Step 2: Ver falhar** — `TMPDIR=/tmp node test/check-call-rejoin.mjs`.
- [x] **Step 3: Implementar** — `onclose` em `app.js` usa `keepMic` quando há rejoin; `cancelRejoin()` libera o mic guardado; condição de rejoin passa a aceitar `call.joining`.
- [x] **Step 4: Ver passar** — o check, `npm test`, `npm run test:browser`, `npm run test:calls`, `node test/android-call-bridge.mjs`, `check-chat-sync`.
- [x] **Step 5: Commit** — `git commit -m "Chamada mantém o microfone durante a reconexão e reentra se cair na entrada"`

### Task 2: Notificação de controle e app resistente no Android

Notificação com Mudo, Fone, Desligar e toque para abrir; WebView com renderer morto não derruba o app; mudanças de configuração não recriam a tela; logs `RodaCall` para diagnóstico.

**Files:**
- Modify: `android/vendor/tailscale-android/android/src/main/java/com/tailscale/ipn/RodaActivity.kt`, `.../RodaCallService.kt`, `android/vendor/tailscale-android/android/src/main/AndroidManifest.xml`, `public/android-call.js`, `public/app.js`
- Test: `test/android-call-bridge.mjs`

**Interfaces:**
- Produces: payload da ponte ganha `muted` e `deafened` (booleanos, opcionais para APK antigo); eventos `roda-native-mute` e `roda-native-deafen` (sem detalhe: alternam); `createAndroidCallBridge({stop, report, toggleMute, toggleDeafen})`.

- [x] **Step 1: Teste falhando** — `android-call-bridge.mjs`: payload contém `muted`/`deafened` corretos após mutar e ensurdecer; disparar `roda-native-mute` alterna o mic e reenvia payload; `roda-native-deafen` idem.
- [x] **Step 2: Ver falhar** — `TMPDIR=/tmp node test/android-call-bridge.mjs`.
- [x] **Step 3: JS** — ponte e `app.js` ligam os eventos aos mesmos caminhos dos botões da barra.
- [x] **Step 4: Kotlin** — serviço: ações MUTE/DEAFEN/END (PendingIntent de serviço) emitindo flows; rótulos "Ativar microfone"/"Silenciar", "Ativar áudio"/"Desativar áudio"; atualizar notificação sem reiniciar o FGS quando só muda mudo/fone (`NotificationManager.notify`); Activity encaminha como `roda-native-*`; `onRenderProcessGone` retorna `true`, destrói a WebView, recria e mostra a tela inicial com aviso; `configChanges` += `uiMode|density|fontScale|locale|layoutDirection|keyboard|navigation`; `Log` com tag `RodaCall` no ciclo de vida e nas exceções hoje engolidas.
- [x] **Step 5: Ver passar** — `android-call-bridge`, `npm test`, `test:browser`; `./gradlew compileReleaseKotlin` (feito na Task 4 se o sandbox não tiver rede).
- [x] **Step 6: Commit** — `git commit -m "Android: notificação controla a chamada e o app resiste a perder a página"`

### Task 3: Ícone e nome TAV

O app aparece como "TAV" com o brasão do `public/logo.svg`.

**Files:**
- Create: `android/vendor/tailscale-android/android/src/main/res/mipmap-*/tav_icon.png`, `.../mipmap-*/tav_icon_foreground.png`, `.../mipmap-anydpi-v26/tav_icon.xml`
- Modify: `android/vendor/tailscale-android/android/src/main/AndroidManifest.xml`, `.../RodaHomeView.kt`

- [x] **Step 1: Gerar PNGs** do `public/logo.svg` (rsvg-convert) em 48/72/96/144/192 px e o primeiro plano adaptativo 108dp com zona segura; fundo `#151311`.
- [x] **Step 2: Manifesto** — `android:icon`/`roundIcon` → `@mipmap/tav_icon`, `android:label="TAV"`; textos da tela inicial "TAV 0.4.9" e "Entrar na Taverna".
- [x] **Step 3: Conferir** — `aapt2 dump badging` no APK mostra `label='TAV'` e o ícone novo.
- [x] **Step 4: Commit** — `git commit -m "Android: ícone e nome TAV"`

### Task 4: APK 0.4.9 publicado

Regenera o patch, compila, assina e publica pelo atualizador.

**Files:**
- Modify: `android/roda.patch`, `scripts/build-android.sh`, `scripts/atualizar-android.sh`, `docs/ESTADO.md`

- [x] **Step 1: Regenerar `android/roda.patch`** a partir do vendor (`git diff` com arquivos novos) e conferir que aplica limpo numa cópia da revisão fixada.
- [x] **Step 2: Build** — `scripts/atualizar-android.sh 0.4.9 "…"` (padrão de versão nos scripts → 0.4.9); `apksigner verify`, certificado igual ao 0.4.8, versionCode maior.
- [x] **Step 3: Publicar e conferir download** HTTPS por tamanho e SHA-256.
- [x] **Step 4: Registrar** em `docs/ESTADO.md` — `git commit -m "Android 0.4.9: chamada em segundo plano, notificação de controle e ícone TAV"`
