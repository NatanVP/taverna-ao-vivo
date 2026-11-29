# Revisão noturna — seis recursos isolados

**Goal:** Entregar os seis itens autorizados, com TDD e um commit por item.

**Architecture:** Helpers locais sem rotas novas; integrações pontuais em app.js. Desktop abre links no navegador com validação estrita.

**Tech Stack:** JavaScript ES modules, Electron, node:test e Playwright existentes.

**Spec:** Pedido do usuário em 27/11/2026; matriz e relatório em docs/funcionalidades/revisao-noturna/.

## Restrições

Só esta worktree; nenhuma produção, VPN real, publicação, dependência nova ou alteração Android nativa. Servidores temporários com listen(0).

## Foco de revisão

Sair/logout libera teclas; cliente antigo tolera silent; manual=1 não conecta; URLs perigosas não abrem; envio lento não apaga rascunho novo; silenciar não muda não lidas.

### Task 1: Atalhos só durante chamada
Entregar o comportamento autorizado preservando os demais fluxos.

**Files:**
- Modify: `public/shortcuts.js`
- Modify: `public/app.js`
- Test: `test/shortcuts-lifecycle.test.js`
- Test: `test/check-global-shortcuts.mjs`

- [x] **Step 1: teste vermelho** — executar teste versionado antes da mudança e registrar a falha.
- [x] **Step 2: implementação mínima** — tratar os casos de revisão aplicáveis.
- [x] **Step 3: verificar** — npm test e check da área, revisar diff e atualizar ESTADO.
- [x] **Step 4: commit** — `git commit -m "Correção: registrar atalhos globais só durante chamadas"`

### Task 2: Silêncio opcional na ponte Android
Entregar o comportamento autorizado preservando os demais fluxos.

**Files:**
- Modify: `public/notify.js`
- Test: `test/notify-android-silent.test.js`

- [x] **Step 1: teste vermelho** — executar teste versionado antes da mudança e registrar a falha.
- [x] **Step 2: implementação mínima** — tratar os casos de revisão aplicáveis.
- [x] **Step 3: verificar** — npm test e check da área, revisar diff e atualizar ESTADO.
- [x] **Step 4: commit** — `git commit -m "Correção: encaminhar silêncio das notificações ao Android"`

### Task 3: Retentar conexão desktop
Entregar o comportamento autorizado preservando os demais fluxos.

**Files:**
- Modify: `desktop/connect.js`
- Test: `test/desktop-connect-retry.test.js`

- [x] **Step 1: teste vermelho** — executar teste versionado antes da mudança e registrar a falha.
- [x] **Step 2: implementação mínima** — tratar os casos de revisão aplicáveis.
- [x] **Step 3: verificar** — npm test e check da área, revisar diff e atualizar ESTADO.
- [x] **Step 4: commit** — `git commit -m "Correção: retentar conexão transitória no desktop"`

### Task 4: Links seguros no chat
Entregar o comportamento autorizado preservando os demais fluxos.

**Files:**
- Modify: `public/app.js`
- Modify: `desktop/main.cjs`
- Test: `test/check-chat-links.mjs`
- Test: `test/desktop-external-links.test.js`
- Create: `public/message-links.js`
- Create: `desktop/external-links.cjs`

- [x] **Step 1: teste vermelho** — executar teste versionado antes da mudança e registrar a falha.
- [x] **Step 2: implementação mínima** — tratar os casos de revisão aplicáveis.
- [x] **Step 3: verificar** — npm test e check da área, revisar diff e atualizar ESTADO.
- [x] **Step 4: commit** — `git commit -m "Recurso: links seguros e clicáveis no chat"`

### Task 5: Rascunhos por pessoa e conversa
Entregar o comportamento autorizado preservando os demais fluxos.

**Files:**
- Modify: `public/app.js`
- Test: `test/check-chat-drafts.mjs`
- Test: `test/chat-drafts.test.js`
- Create: `public/chat-drafts.js`

- [x] **Step 1: teste vermelho** — executar teste versionado antes da mudança e registrar a falha.
- [x] **Step 2: implementação mínima** — tratar os casos de revisão aplicáveis.
- [x] **Step 3: verificar** — npm test e check da área, revisar diff e atualizar ESTADO.
- [x] **Step 4: commit** — `git commit -m "Recurso: preservar rascunhos por pessoa e conversa"`

### Task 6: Silenciar conversa neste aparelho
Entregar o comportamento autorizado preservando os demais fluxos.

**Files:**
- Modify: `public/app.js`
- Test: `test/check-channel-mute.mjs`
- Test: `test/channel-mute.test.js`
- Create: `public/channel-mute.js`

- [x] **Step 1: teste vermelho** — executar teste versionado antes da mudança e registrar a falha.
- [x] **Step 2: implementação mínima** — tratar os casos de revisão aplicáveis.
- [x] **Step 3: verificar** — npm test e check da área, revisar diff e atualizar ESTADO.
- [x] **Step 4: commit** — `git commit -m "Recurso: silenciar notificações por conversa"`

