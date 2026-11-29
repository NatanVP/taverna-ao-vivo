# Correções desktop da revisão noturna

Objetivo: corrigir as três pendências autorizadas somente na worktree revisao-desktop. Sem app.js/server, dependências, produção ou rede real. Guard de rede/atualizador em todos os testes Electron.

Arquitetura: IPC estreito para cliques do frame principal; intenção de retry em memória no main com API opcional; cancelamento do seletor identificado por solicitação, com compatibilidade legada.

### Task 1: Links externos só pelo frame principal
Reproduzir o problema e corrigir seu ciclo de vida sem ampliar privilégios.

**Files:**
- Modify: `desktop/main.cjs`
- Modify: `desktop/preload.cjs`
- Test: `test/check-external-frame.mjs`
- Modify: `docs/ESTADO.md`

- Create: `test/desktop-test-args.mjs`
- Create: `test/check-external-frame.mjs`
- Modify: `desktop/external-links.cjs`
- Modify: `test/desktop-network-guard.cjs`
- Modify: `test/check-chat-links.mjs`
- Modify: `test/check-desktop-screen-picker.mjs`
- Modify: `test/check-desktop-received-image.mjs`
- Modify: `test/check-sounds-login.mjs`
- Modify: `test/desktop.mjs`

- [x] **Step 1: teste vermelho** — reproduzir com frames externos, storage negado ou timeout real controlado.
- [x] **Step 2: correção e validação** — teste específico e `npm test`; incluir compatibilidade com componentes antigos.
- [x] **Step 3: commit** — `git commit -m "Desktop: restringir links externos ao frame principal"`

### Task 2: Retry sem depender de sessionStorage
Reproduzir o problema e corrigir seu ciclo de vida sem ampliar privilégios.

**Files:**
- Modify: `desktop/main.cjs`
- Modify: `desktop/preload.cjs`
- Modify: `desktop/connect.js`
- Test: `test/desktop-connect-retry.test.js`
- Modify: `docs/ESTADO.md`

- Create: `test/check-desktop-retry-storage.mjs`
- Test: `test/check-desktop-retry-storage.mjs`

- [x] **Step 1: teste vermelho** — reproduzir com frames externos, storage negado ou timeout real controlado.
- [x] **Step 2: correção e validação** — teste específico e `npm test`; incluir compatibilidade com componentes antigos.
- [x] **Step 3: commit** — `git commit -m "Desktop: preservar retry entre recargas sem storage"`

### Task 3: Expiração do seletor por solicitação
Reproduzir o problema e corrigir seu ciclo de vida sem ampliar privilégios.

**Files:**
- Modify: `desktop/main.cjs`
- Modify: `desktop/preload.cjs`
- Modify: `public/screen-picker.js`
- Test: `test/check-screen-picker-timeout.mjs`
- Modify: `docs/ESTADO.md`

- Create: `test/check-screen-picker-timeout.mjs`
- Create: `docs/funcionalidades/revisao-noturna/correcoes-desktop.md`

- [x] **Step 1: teste vermelho** — reproduzir com frames externos, storage negado ou timeout real controlado.
- [x] **Step 2: correção e validação** — teste específico e `npm test`; incluir compatibilidade com componentes antigos.
- [x] **Step 3: commit** — `git commit -m "Desktop: encerrar seletor de tela expirado por id"`

Gates finais: npm test, links --desktop, desktop-screen-picker, screen-picker, desktop-received-image, global-shortcuts, sounds-login e test:desktop, todos com guard; novos checks também. Revisão de segurança do IPC e cancelamento; sem merge/push/publicação.
