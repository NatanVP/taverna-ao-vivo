# Revisão geral noturna — bugs web/Windows/Android

Pedido do Natan (27/11/2026, sessão autônoma de noite): revisar o TAV (Roda), achar bugs que ele não viu (web, Windows, Android), melhorar o que existe e
fechar o que for seguro. Sem publicar versão, sem reiniciar a produção, sem tocar `.env`/`data/`.
Saída das análises: `docs/funcionalidades/revisao-noturna/`.

### Task 1 [ANÁLISE]: Recursos candidatos
Codex lê o código do TAV e lista o que falta, o que pode melhorar e o que já está bom.

- [x] **Step 1: levantar funcionalidades candidatas**
- [x] **Step 2: comparar com o código atual do TAV (arquivo:linha)**
- [x] **Step 3: priorizar por esforço × ganho para 6 amigos**
- [x] **Step 4: commit**: `git commit -m "Revisão: recursos candidatos"`

### Task 2 [ANÁLISE]: Caça a bugs no cliente web e no servidor
Codex 2 roda as suítes, explora com Playwright num servidor temporário e lê o código procurando falhas reais.

**Files:**
- Create: `docs/funcionalidades/revisao-noturna/bugs-web-servidor.md`

- [x] **Step 1: rodar npm test, test:browser, test:calls, test:six e os check-*.mjs**
- [x] **Step 2: exploração com Playwright em servidor temporário (desktop e celular)**
- [x] **Step 3: leitura dirigida de app.js, call.js, server/index.js**
- [x] **Step 4: commit**: `git commit -m "Revisão: bugs do cliente web e do servidor"`

### Task 3 [ANÁLISE]: Caça a bugs no Android e no desktop Windows
Leitura do `android/roda.patch` e de `desktop/` atrás de falhas de chamada em segundo plano, reconexão, atualizador e áudio.

**Files:**
- Create: `docs/funcionalidades/revisao-noturna/bugs-android-windows.md`

- [x] **Step 1: revisar roda.patch (serviço de chamada, VPN, WebView, notificações)**
- [x] **Step 2: revisar desktop/ (main, preload, updater, captura de áudio)**
- [ ] **Step 3: commit**: `git commit -m "Revisão: bugs do Android e do Windows"`

### Task 4: Correções seguras da rodada 1
Bugs confirmados que só mexem em `public/` (chegam sem reinício) ou em `server/`/`desktop/` com teste, um commit por correção.

**Files:**
- Modify: `public/app.js`
- Modify: `public/call.js`
- Test: `test/`

- [x] **Step 1: triagem dos achados das Tasks 1–3**
- [x] **Step 2: teste falhando → correção → teste passando, por achado**
- [x] **Step 3: revisão cruzada entre os trabalhadores**
- [x] **Step 4: commit**: `git commit -m "Correções da revisão noturna"`

### Task 5: Relatório da manhã
Resumo para o Natan: o que foi corrigido, o que ficou para decidir, o que depende de aparelho real.

**Files:**
- Create: `docs/funcionalidades/revisao-noturna/RELATORIO.md`
- Modify: `docs/ESTADO.md`

- [x] **Step 1: consolidar e rodar os gates no resultado final**
- [x] **Step 2: commit**: `git commit -m "Estado: revisão geral noturna"`
