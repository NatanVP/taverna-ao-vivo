# Notificações e não lidas — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Contador de não lidas sincronizado entre aparelhos e notificação de mensagem no navegador, no desktop e no Android, entregue como Android 0.4.10 e desktop 0.3.6.

**Architecture:** Task 1 servidor (tabela `reads` + 2 rotas; vai à produção só com reinício autorizado). Task 2 cliente web (`public/unread.js`, `public/notify.js`), que escolhe a saída da notificação pela plataforma. Task 3 desktop (preload/main) e Task 4 Android (ponte `rodaNotify`) implementam essa saída. As quatro rodam em paralelo; as interfaces abaixo são o contrato.

**Tech Stack:** Express 5 + node:sqlite; JS ES modules sem build; Electron; Kotlin (NotificationCompat); Playwright.

**Spec:** `docs/funcionalidades/N9-notificacoes.md`

## Global Constraints

- Cliente novo funciona com servidor antigo: `/api/unread` 404 → contagem local por aparelho.
- Conteúdo do usuário no DOM só via `textContent`; mutações HTTP com `Origin` + `X-Roda-Request: 1`.
- Ponte nativa só aceita mensagens da origem confiável e do frame principal; tamanho limitado.
- Strings em português; estilo denso dos arquivos; sem dependências novas.
- Testes com `TMPDIR=/tmp`. Não ler `.env`, `data/`, `android-signing/`, `update-keys/`.

## Contrato entre as tasks

- Servidor: `GET /api/unread` → `{ channels: { [channelId]: { count: number, lastRead: number } } }` (só canais com acesso; `count` = mensagens de outras pessoas com `created > lastRead`). `POST /api/channels/:id/read` com `{ until: number }` → `{ lastRead }`; guarda `max(atual, min(until, agora))` e manda aos sockets da mesma pessoa `{ type: 'read', channelId, lastRead }`. Sem linha em `reads`: `lastRead = 0`, exceto pares usuário×canal que já existiam quando a tabela foi criada (recebem `now()` na migração, para ninguém ver o histórico todo como não lido).
- Web → Android: `window.rodaNotify.postMessage(JSON.stringify({ type: 'message', channelId, title, body }))` e `{ type: 'unread', total }`. Android → web: `window.dispatchEvent(new CustomEvent('roda-native-open-channel', { detail: channelId }))`.
- Web → desktop: `window.rodaDesktopNotify = { show({ channelId, title, body }), setUnread(total), onOpen(handler) }` (preload, só em http/https). `onOpen` chama `handler(channelId)` ao clicar na notificação.
- Sem nenhuma das duas: `Notification` do navegador (permissão pedida num gesto do usuário, ao ligar a chave ou no primeiro clique).

## Review Focus

- Edição e reação reenviam `type:'message'` com o mesmo id: não podem contar como nova nem notificar.
- Mensagem chegando no canal aberto com a janela escondida conta e notifica; ao voltar e ver, marca lida.
- Duas abas da mesma pessoa: ler numa zera a outra (evento `read`), sem laço de POSTs.
- Canal/DM criado depois da migração: mensagens dele contam (lastRead 0), e o novo usuário não trava com histórico grande ("99+").
- Notificação com nome/conteúdo hostil (HTML, 10 000 caracteres) é texto puro e truncada (título ≤ 80, corpo ≤ 160).

---

### Task 1: Servidor guarda até onde cada um leu

Tabela `reads` e as rotas `/api/unread` e `/api/channels/:id/read`.

**Files:**
- Modify: `server/index.js`
- Test: `test/server.test.js`

- [x] **Step 1: Testes falhando** — contagem só de outras pessoas; `read` zera e respeita `max`; `until` no futuro vira agora; canal sem acesso → 403/404 nas duas rotas; sem `X-Roda-Request` → recusado; evento `read` chega só aos sockets da mesma pessoa; par existente na migração começa sem não lidas.
- [x] **Step 2: Ver falhar** — `TMPDIR=/tmp npm test`.
- [x] **Step 3: Implementar** em `server/index.js` com `access()` e `rate()` como as rotas vizinhas.
- [x] **Step 4: Ver passar** — `TMPDIR=/tmp npm test`.
- [x] **Step 5: Commit** — `git commit -m "Servidor: guarda até onde cada pessoa leu e conta não lidas"`

### Task 2: Contador e notificação no cliente web

Números na lateral, no botão da lateral e no título; marca lida ao ver; notifica e toca o "tlim" conforme N9.

**Files:**
- Create: `public/unread.js`, `public/notify.js`
- Modify: `public/app.js`, `public/style.css`, `public/index.html` (se precisar das chaves)
- Test: `test/check-unread.mjs`

- [x] **Step 1: Teste falhando** `test/check-unread.mjs` — Ana e Bia; Bia manda em #geral com Ana na DM → número 1 em #geral e título "(1) TAV"; reação/edição não sobe; Ana abre #geral → some; segunda aba da Ana zera pelo evento `read`; com `/api/unread` bloqueado (route 404) o número ainda aparece; `Notification` falso registra chamadas: notifica quando a página está escondida ou em outro canal, não quando está vendo o canal; chave desligada → nenhuma notificação; título/corpo truncados e sem HTML.
- [x] **Step 2: Ver falhar** — `TMPDIR=/tmp node test/check-unread.mjs`.
- [x] **Step 3: Implementar** `unread.js` (estado, servidor ou `localStorage` `tav-read:<userId>`, marca lida com janela visível e focada) e `notify.js` (`createNotifier({ openChannel })` → `{ notify({ channelId, title, body }), setUnread(total) }`, escolhe Android/desktop/navegador; "tlim" por WebAudio); chaves em Configurações (`localStorage` `tav-notify`).
- [x] **Step 4: Ver passar** — o check, `npm test`, `npm run test:browser`, `check-mobile-drawer`, `check-sidebar`, `check-chat-drawer`, `check-taverna-ui`, `node test/android-call-bridge.mjs`.
- [x] **Step 5: Commit** — `git commit -m "Não lidas e notificação de mensagens no cliente"`

### Task 3: Notificação no desktop

Notificação nativa do Electron, clique abre o canal, número na barra de tarefas; versão 0.3.6.

**Files:**
- Modify: `desktop/preload.cjs`, `desktop/main.cjs`, `package.json`, `package-lock.json`, `tools/windows/installer.nsi`
- Test: `test/desktop-notify.test.js`

- [x] **Step 1: Teste falhando** — validação pura (exportada de um módulo `desktop/notify.cjs`): título/corpo truncados, `channelId` inválido recusado, total fora de 0–9999 recusado.
- [x] **Step 2: Implementar** — IPC com `senderFrame` validado; `Notification` do Electron; clique → `show()`/`focus()` + `roda:notify-open`; `app.setBadgeCount`, `setOverlayIcon` no Windows, `flashFrame` quando sobe com a janela sem foco; `app.setAppUserModelId` igual ao do atalho do instalador.
- [x] **Step 3: Ver passar** — `TMPDIR=/tmp npm test` (inclui `version.test.js` com 0.3.6), `npm run test:desktop` se houver sessão gráfica.
- [x] **Step 4: Commit** — `git commit -m "Desktop 0.3.6: notificação de mensagens e não lidas na barra de tarefas"`

### Task 4: Notificação no Android

Ponte `rodaNotify`, canal "Mensagens do TAV", toque abre o canal; APK 0.4.10.

**Files:**
- Modify: `android/vendor/tailscale-android/android/src/main/java/com/tailscale/ipn/RodaActivity.kt`
- Create: `android/vendor/tailscale-android/android/src/main/java/com/tailscale/ipn/RodaMessageNotifier.kt`
- Modify: `android/roda.patch`, `scripts/build-android.sh`, `scripts/atualizar-android.sh`

- [x] **Step 1: Implementar** — listener `rodaNotify` com as mesmas checagens do `rodaCall` (≤2048 bytes); canal IMPORTANCE_HIGH; uma notificação por canal (id estável), `setNumber`, `publicVersion` "Nova mensagem no TAV", `VISIBILITY_PRIVATE`; toque → Activity com extra validado → `roda-native-open-channel`; `unread` 0 cancela as de mensagem; pedir `POST_NOTIFICATIONS` (13+).
- [x] **Step 2: Compilar** — `./gradlew --offline --no-daemon compileReleaseKotlin -ProdaVersion=0.4.10`.
- [x] **Step 3: Build, conferir assinatura e publicar** — `scripts/build-android.sh`, certificado igual ao 0.4.9, versionCode maior, `publish-android.mjs`.
- [x] **Step 4: Registrar** em `docs/ESTADO.md` — `git commit -m "Android 0.4.10 e desktop 0.3.6: notificações de mensagem e não lidas"`
