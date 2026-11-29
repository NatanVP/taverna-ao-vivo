# Diagnóstico da chamada

**Objetivo:** registrar números da chamada no aparelho para investigar quedas de áudio com a tela apagada, resumir em Configurações e enviar como anexo na conversa atual.
**Arquitetura:** `public/call-diagnostics.js` (amostra a cada 2 s, buffer circular de 900 amostras, última e atual sessão em `localStorage`, análise pura), carregado sob demanda para não somar pedidos ao carregamento da página. Só cliente.

### Task 1: Registrar, resumir e enviar o diagnóstico
Gravar números da chamada, detectar buracos e silêncios e enviar o arquivo pelo fluxo de anexos.

**Files:**
- Create: `public/call-diagnostics.js`
- Test: `test/call-diagnostics.test.js`
- Test: `test/check-call-diagnostics.mjs`
- Modify: `public/call.js`
- Modify: `public/app.js`
- Modify: `docs/ESTADO.md`

- [x] **Step 1: Demonstrar falhas** — unitário da análise e Playwright com dois clientes, JavaScript parado pelo depurador (o headless não esconde a página), áudio mudo e contexto de áudio suspenso.
- [x] **Step 2: Implementar** — gravação, análise, seção em Configurações e envio.
- [x] **Step 3: Verificar** — npm test, test:browser, test:calls, ponte Android, checks de chamada e de anexo; capturas.
- [x] **Step 4: Registrar e commitar** — `git commit -m "Chamada: diagnóstico para quedas de áudio com a tela apagada"`
