# Integração da revisão noturna

**Goal:** Integrar 796709d à branch de recursos e corrigir M1/I1/I2/M2 sem alterar desktop.

**Architecture:** Preservar snapshots do compositor, revisão de rascunho, época do socket e reconciliação de histórico; manter protocolos opcionais.

**Spec:** Pedido de integração de 27/11/2026 e relatórios de revisão cruzada.

Gates da integração e finais: npm test, test:browser, test:calls, settings-capture-lifecycle, message-submit, upload-navigation, reconnect-history, history-pagination, denoise-call, chat-links web/Electron, chat-drafts, channel-mute, global-shortcuts, sound-shortcuts, chat-sync, unread e message-render; mais os novos testes. Somente servidores temporários, sem publicação.

### Task 1: Integrar branches e proteger nova edição idêntica
Entregar o comportamento com teste vermelho antes e um commit próprio.

**Files:**
- Modify: `public/app.js`
- Modify: `public/chat-drafts.js`
- Modify: `docs/ESTADO.md`
- Test: `test/check-draft-identical.mjs`

- [x] **Step 1: confirmar teste vermelho**
- [x] **Step 2: corrigir e verificar a área**
- [x] **Step 3: revisar e registrar evidências**
- [x] **Step 4: commit** — `git commit -m "Integração: correções web/servidor com os recursos da noite"`

### Task 2: M1: resseleção do mesmo canal
Entregar o comportamento com teste vermelho antes e um commit próprio.

**Files:**
- Modify: `public/app.js`
- Test: `test/check-message-reselect.mjs`

- [x] **Step 1: confirmar teste vermelho**
- [x] **Step 2: corrigir e verificar a área**
- [x] **Step 3: revisar e registrar evidências**
- [x] **Step 4: commit** — `git commit -m "Correção: preservar envio ao resselecionar a conversa atual"`

### Task 3: I1: eventos de socket obsoleto
Entregar o comportamento com teste vermelho antes e um commit próprio.

**Files:**
- Modify: `public/app.js`
- Test: `test/check-stale-socket.mjs`

- [x] **Step 1: confirmar teste vermelho**
- [x] **Step 2: corrigir e verificar a área**
- [x] **Step 3: revisar e registrar evidências**
- [x] **Step 4: commit** — `git commit -m "Correção: ignorar fechamento de socket de sessão anterior"`

### Task 4: I2: reconciliar páginas antigas
Entregar o comportamento com teste vermelho antes e um commit próprio.

**Files:**
- Modify: `public/app.js`
- Test: `test/check-older-reconciliation.mjs`

- [x] **Step 1: confirmar teste vermelho**
- [x] **Step 2: corrigir e verificar a área**
- [x] **Step 3: revisar e registrar evidências**
- [x] **Step 4: commit** — `git commit -m "Correção: reconciliar histórico anterior com eventos em tempo real"`

### Task 5: M2: cursor com limite indexado
Entregar o comportamento com teste vermelho antes e um commit próprio.

**Files:**
- Modify: `server/index.js`
- Test: `test/message-history.test.js`
- Test: `test/history-query-plan.test.js`
- Test: `test/benchmark-history.mjs`

- [x] **Step 1: confirmar teste vermelho**
- [x] **Step 2: corrigir e verificar a área**
- [x] **Step 3: revisar e registrar evidências**
- [x] **Step 4: commit** — `git commit -m "Correção: aproveitar índice na paginação do histórico"`
