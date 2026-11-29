# Recursos 4, 6 e 7 — busca, fixadas e reconexão

**Objetivo:** implementar os três recursos autorizados pelo Natan, só no cliente e na branch recursos-busca.
**Arquitetura:** módulos DOM pequenos, integrados por chamadas localizadas em app.js e folhas CSS próprias. Sem servidor, dependências ou captura automática de câmera/tela.
**Especificação:** candidatos 4, 6 e 7 da revisão noturna; pedido desta sessão.

### Task 1: Busca com destaque
Implementar busca carregada com destaques seguros e navegação, sem ampliar o alcance dos dados atuais.

**Files:**
- Create: `public/message-search.js`
- Create: `public/message-search.css`
- Test: `test/check-message-search.mjs`
- Modify: `public/app.js`
- Modify: `public/index.html`
- Modify: `docs/ESTADO.md`

- [x] **Step 1: Demonstrar regressão** — escrever teste Playwright com createRoda temporário e listen(0), executar e guardar a falha anterior.
- [x] **Step 2: Implementar módulo e integração** — nós DOM seguros, controles acessíveis e viewport 390×844.
- [x] **Step 3: Verificar** — novo teste, checks da área e captura em artifacts/recursos-busca; inspeção visual.
- [x] **Step 4: Registrar entrega** — git commit -m "Chat: busca na conversa com destaque e navegação entre resultados"

### Task 2: Painel de fixadas
Implementar fixadas do histórico carregado e salto para mensagem, sem ampliar o alcance dos dados atuais.

**Files:**
- Create: `public/pinned-messages.js`
- Create: `public/pinned-messages.css`
- Test: `test/check-pinned-messages.mjs`
- Modify: `public/app.js`
- Modify: `public/index.html`
- Modify: `docs/ESTADO.md`

- [x] **Step 1: Demonstrar regressão** — escrever teste Playwright com createRoda temporário e listen(0), executar e guardar a falha anterior.
- [x] **Step 2: Implementar módulo e integração** — nós DOM seguros, controles acessíveis e viewport 390×844.
- [x] **Step 3: Verificar** — novo teste, checks da área e captura em artifacts/recursos-busca; inspeção visual.
- [x] **Step 4: Registrar entrega** — git commit -m "Chat: painel das mensagens fixadas já carregadas"

### Task 3: Progresso da reconexão
Implementar tentativa, prazo e cancelamento do retorno à chamada, sem ampliar o alcance dos dados atuais.

**Files:**
- Create: `docs/funcionalidades/revisao-noturna/recursos-busca.md`
- Test: `test/check-call-rejoin-status.mjs`
- Modify: `public/app.js`
- Modify: `public/call-controls.js`
- Modify: `public/style.css`
- Modify: `public/index.html`
- Modify: `docs/ESTADO.md`

- [x] **Step 1: Demonstrar regressão** — escrever teste Playwright com createRoda temporário e listen(0), executar e guardar a falha anterior.
- [x] **Step 2: Implementar módulo e integração** — nós DOM seguros, controles acessíveis e viewport 390×844.
- [x] **Step 3: Verificar** — novo teste, checks da área e captura em artifacts/recursos-busca; inspeção visual.
- [x] **Step 4: Registrar entrega** — git commit -m "Chamada: progresso do retorno após queda, com opção de cancelar"

## Gates finais

npm test; npm run test:browser; npm run test:calls; check-call-rejoin; check-reconnect-history; check-message-render; check-history-pagination; check-unread; novos checks. Revisão independente e relatório final ao Claude Code por palco ask.
