# Queda progressiva do filtro por aparelho

**Objetivo:** DeepFilterNet → RNNoise → Padrão, preservando chamada/track/mute/PTT e preferências, sem servidor/APK/publicação.
**Arquitetura:** decisão pura em `noise-filter.js` (um módulo à parte estourava o limite de pedidos do servidor), substituição do estágio no grafo Microphone com saída estável; applyConstraints ou recaptura apenas da fonte para ativar supressão/eco do navegador. Persistência em roda-media e UI do filtro efetivo/reteste.
**Especificação:** pedido do Natan nesta sessão.

### Task 1: Degradar o filtro sem interromper voz
Implementar cadeia limitada, decisão local e controle explícito para tentar novamente.

**Files:**
- Modify: `public/noise-filter.js`
- Modify: `public/call-audio.js`
- Modify: `public/call.js`
- Modify: `public/app.js`
- Test: `test/noise-fallback.test.js`
- Test: `test/check-noise-fallback.mjs`
- Modify: `test/check-denoise.mjs`
- Modify: `test/check-denoise-call.mjs`
- Modify: `docs/ESTADO.md`

- [x] **Step 1: Demonstrar falhas** — unitário da decisão e Playwright com dois peers/getStats, logs RED guardados.
- [x] **Step 2: Implementar** — transição limitada, cancelamento/limpeza, fallback navegador real, persistência e UI/reteste.
- [x] **Step 3: Verificar e revisar** — npm test, test:browser, test:calls, ponte Android, denoise/compressor e novo check; capturas e revisão (sem agente independente: só a de quem concluiu).
- [x] **Step 4: Registrar e commitar** — git commit -m "Chamada: filtro de ruído cai para um mais leve quando o aparelho não aguenta"
