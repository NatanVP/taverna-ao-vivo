# Correções web e servidor da revisão noturna

**Objetivo:** corrigir os achados autorizados da Task 4, somente nesta worktree, com TDD e sete commits independentes.

**Arquitetura:** estado e gerações locais nas operações assíncronas; API de histórico continua retornando array, com cursor por mensagem opcional e fallback `before`. Busca Unicode normalizada no servidor.

**Restrições:** sem dependências, produção, rede, publicação ou arquivos secretos. Cliente e servidor novos aceitam pares antigos.

**Revisão:** cancelamento antes/depois da captura; falhas e reenvio; A→B→A; falha HTTP com WS aberto; cursor malformado/DM alheia e empates; Unicode além da primeira página.

### Task 1: B1: encerrar prévias concorrentes
Reproduzir o achado, corrigir a causa e comprovar a regressão.

**Files:**
- Test: `test/check-settings-capture-lifecycle.mjs`
- Modify: `public/app.js`
- Modify: `docs/ESTADO.md`

- [x] **Step 1: teste vermelho** — executar `node test/check-settings-capture-lifecycle.mjs` no código anterior e registrar falha.
- [x] **Step 2: correção mínima e testes** — executar `npm test` e o check da área; preservar compatibilidade e erros visíveis.
- [x] **Step 3: commit** — `git commit -m "Chamada: encerrar capturas das configurações"`

### Task 2: B5: serializar envio do compositor
Reproduzir o achado, corrigir a causa e comprovar a regressão.

**Files:**
- Test: `test/check-message-submit.mjs`
- Modify: `public/app.js`
- Modify: `docs/ESTADO.md`

- [x] **Step 1: teste vermelho** — executar `node test/check-message-submit.mjs` no código anterior e registrar falha.
- [x] **Step 2: correção mínima e testes** — executar `npm test` e o check da área; preservar compatibilidade e erros visíveis.
- [x] **Step 3: commit** — `git commit -m "Chat: impedir envio duplicado pelo Enter"`

### Task 3: B6: invalidar uploads na navegação
Reproduzir o achado, corrigir a causa e comprovar a regressão.

**Files:**
- Test: `test/check-upload-navigation.mjs`
- Modify: `public/app.js`
- Modify: `docs/ESTADO.md`

- [x] **Step 1: teste vermelho** — executar `node test/check-upload-navigation.mjs` no código anterior e registrar falha.
- [x] **Step 2: correção mínima e testes** — executar `npm test` e o check da área; preservar compatibilidade e erros visíveis.
- [x] **Step 3: commit** — `git commit -m "Chat: descartar upload ao trocar de conversa"`

### Task 4: B2: recuperar histórico na reconexão
Reproduzir o achado, corrigir a causa e comprovar a regressão.

**Files:**
- Test: `test/check-reconnect-history.mjs`
- Modify: `public/app.js`
- Modify: `docs/ESTADO.md`

- [x] **Step 1: teste vermelho** — executar `node test/check-reconnect-history.mjs` no código anterior e registrar falha.
- [x] **Step 2: correção mínima e testes** — executar `npm test` e o check da área; preservar compatibilidade e erros visíveis.
- [x] **Step 3: commit** — `git commit -m "Chat: recuperar histórico após falha na reconexão"`

### Task 5: T1: verificar contrato semântico Android
Reproduzir o achado, corrigir a causa e comprovar a regressão.

**Files:**
- Test: `test/check-denoise-call.mjs`
- Modify: `test/check-denoise-call.mjs`
- Modify: `docs/ESTADO.md`

- [x] **Step 1: teste vermelho** — executar `node test/check-denoise-call.mjs` no código anterior e registrar falha.
- [x] **Step 2: correção mínima e testes** — executar `npm test` e o check da área; preservar compatibilidade e erros visíveis.
- [x] **Step 3: commit** — `git commit -m "Chamada: alinhar teste de denoise à ponte Android"`

### Task 6: B3: cursor composto opcional
Reproduzir o achado, corrigir a causa e comprovar a regressão.

**Files:**
- Test: `test/message-history.test.js`
- Modify: `server/index.js`
- Modify: `docs/ESTADO.md`

- [x] **Step 1: teste vermelho** — executar `node --test test/message-history.test.js` no código anterior e registrar falha.
- [x] **Step 2: correção mínima e testes** — executar `npm test` e o check da área; preservar compatibilidade e erros visíveis.
- [x] **Step 3: commit** — `git commit -m "Chat: paginar mensagens com horários empatados"`

### Task 7: B4: busca Unicode
Reproduzir o achado, corrigir a causa e comprovar a regressão.

**Files:**
- Test: `test/message-search.test.js`
- Modify: `server/index.js`
- Modify: `docs/ESTADO.md`

- [x] **Step 1: teste vermelho** — executar `node --test test/message-search.test.js` no código anterior e registrar falha.
- [x] **Step 2: correção mínima e testes** — executar `npm test` e o check da área; preservar compatibilidade e erros visíveis.
- [x] **Step 3: commit** — `git commit -m "Chat: buscar mensagens com caixa Unicode"`

## Gates finais
`npm test`, `npm run test:browser`, `npm run test:calls`, checks de chat-sync, unread, call-rejoin e todos os checks novos. Revisar diff e reportar ao Claude Code, sem merge na main.
