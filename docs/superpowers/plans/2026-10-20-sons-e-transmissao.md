# Taverna parte 5 — Sons com atalhos e "Assistir" à transmissão — Plano

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`).

**Goal:** Tocar/Parar e atalhos (em foco e globais no desktop) no painel de sons; transmissão enviada só a quem clica em Assistir, com quem assiste visível.

**Spec:** `docs/funcionalidades/N5-N6-sons-e-transmissao.md`.

## Global Constraints

- Cliente novo + servidor antigo: assistir usa `signal` (repassado sem inspeção); `media.viewers` é opcional.
- Atalhos salvos em `localStorage['roda-sound-shortcuts']` = `{ [soundId|'stop']: accelerator }`; formato de acelerador do Electron (`Control+Alt+1`, `Shift+F9`, `num5`).
- IPC novo valida `fromPage(event)`; sem `nodeIntegration`; versão 0.3.5 nos quatro lugares.
- Textos em português; sem dependências novas.

## Review Focus

- Pessoa entra na sala com transmissão em andamento → vê "Assistir", não recebe nada até clicar.
- Transmissor troca a fonte da tela → quem assistia continua recebendo.
- Quem assiste sai da sala ou para de assistir → transmissor para de enviar a esse par (sem derrubar áudio/câmera).
- Atalho apertado com campo de texto em foco (navegador) → não dispara.
- Atalho global que o sistema recusa → aviso, e ele continua valendo em foco.

---

### Task 1: Tocar/Parar, indicador e atalhos em foco

**Files:** create `public/shortcuts.js`; modify `public/soundboard.js`, `public/call.js` (guardar `soundId` em `boardSounds`, avisar mudança), `public/app.js` (página Atalhos, ligar atalhos), `public/style.css`. Test: `test/check-sound-shortcuts.mjs` (novo), `test/shortcuts.test.js` (unidade).

**Produces:** `shortcuts.js`: `accelerator(event: KeyboardEvent): string|null` (null para tecla só de modificador), `matches(event, accel): boolean`, `loadShortcuts(): object`, `saveShortcut(id, accel|null): {ok, conflict?}`, `startShortcuts({play(id), stop()})`; `call.boardSounds.get(userId)` = `{source, gain, soundId}`; evento `window` `roda-board-sounds`.

- [ ] Unidade (falhando): `accelerator` de Ctrl+Alt+1 → `Control+Alt+1`; Shift+F9 → `Shift+F9`; só Ctrl → `null`; `matches` ida e volta; `saveShortcut` recusa repetida com `conflict` = id dono.
- [ ] Navegador (falhando): A e B na sala com um som salvo; A clica Tocar → botão vira "Parar" e o indicador mostra "Ana: <nome>" em B; B não vê "Parar" para esse som; fim do som → volta "Tocar"; A define atalho Control+Alt+1 (aviso de que o jogo não recebe a tecla visível), fecha o painel, aperta → B recebe `sound-play`; atalho de "Parar meu som" para; atalho repetido mostra aviso; Configurações → Atalhos lista o som com o atalho; com foco no campo de mensagem o atalho não dispara.
- [ ] Implementar; `npm test`, teste novo, `check-sound-library`, `check-shared-sound-controls`. Commit.

### Task 2: Atalhos globais no desktop

**Files:** create `desktop/shortcuts.cjs` (`validShortcuts(list) → [{id, accelerator}]`, lança erro em entrada inválida); modify `desktop/main.cjs` (switch `GlobalShortcutsPortal`, `ipcMain.handle('roda:shortcuts-set')` com `fromPage`, `globalShortcut.register`, envia `roda:shortcut` ao renderer, `unregisterAll` ao sair), `desktop/preload.cjs` (`rodaShortcuts.set(list) → {failed:[]}`, `onTrigger(fn)`), `public/shortcuts.js` (usa `rodaShortcuts` quando existe; os que falharem ficam só em foco e geram aviso); versão 0.3.5 em `package.json`, `package-lock.json`, `desktop/preload.cjs`, `tools/windows/installer.nsi`. Test: `test/desktop-shortcuts.test.js`.

- [ ] Unidade (falhando): aceita `Control+Alt+1`, `Shift+F9`; recusa id fora de `^[a-z0-9-]{1,64}$`, acelerador com caracteres fora de `[A-Za-z0-9+]` ou > 40, mais de 64 itens, não-array.
- [ ] Implementar; `npm test` (inclui `version.test.js`); `npm run test:desktop` se houver sessão gráfica (dizer se não rodou). Commit. **Não publicar** sem autorização.

### Task 3: Assistir à transmissão e quem assiste

**Files:** modify `public/call.js` (streamer: `viewers: Set<peerId>`, faixas da tela só para quem assiste, `signal {watch}` / `{viewers}`; viewer: `watching: Set<peerId>`, quadro "AO VIVO" com Assistir, olhinho, Parar de assistir; `state().viewers`), `public/app.js` (Configurações → Transmissão: modo olhinho/fotos, tamanho, transparência; barra lateral: número e clique para assistir), `public/style.css`, `server/index.js` (`media.viewers` 0–5). Test: `test/check-watch-stream.mjs` (novo), `test/status-presence.test.js` (viewers), ajustar `test/six-peers.mjs`, `test/call-features.mjs` e outros que esperavam receber a tela sozinhos.

**Settings novos (call.settings):** `viewerDisplay: 'eye'|'faces'` (padrão `eye`), `viewerSize: '28'` (20–56), `viewerOpacity: '20'` (0–80).

- [ ] Servidor (falhando): `media` com `viewers: 3` é repassado em `media`/`presence-media`; `viewers: 99` vira 5; ausente vira 0.
- [ ] Navegador (falhando): A transmite; B vê quadro com "Assistir" e sem `<video>` de tela; `getStats` de B sem bytes de vídeo além da câmera; B clica Assistir → vídeo da tela com `videoWidth > 0`; A vê olhinho "1" com título contendo "bia"; B vê olhinho "1"; A troca para fotos (Configurações → Transmissão) → `.viewer-faces .avatar` com tamanho 28 px e opacidade 0.8; B Parar de assistir → volta "Assistir" e A mostra 0; A para e reinicia a tela → B precisa clicar de novo; C fora da sala vê "AO VIVO" com "1" na barra lateral depois que B assiste.
- [ ] Implementar; rodar teste novo, `test:six` (ajustado: cinco clicam Assistir e recebem), `test:calls`, `test:browser`, `android-call-bridge`, `check-call-grid`, `check-screen-picker`, `check-mobile-fullscreen`, `npm test`. Revisão diferencial (servidor). Commit; `docs/ESTADO.md`; pedir para reiniciar o servidor (autorizado na sessão) e reiniciar.
