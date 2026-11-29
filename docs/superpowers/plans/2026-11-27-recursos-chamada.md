# Recursos de chamada 9 e 10 — plano de implementação

**Goal:** permitir economia por espectador e atenuação local de mídia durante fala remota.
**Architecture:** sinal watch opcional, teto por RTCRtpSender e ganhos de atenuação separados dos ganhos base; servidor e tracks compartilhados preservados.
**Tech Stack:** módulos ES, WebRTC, WebAudio, node:test e Playwright.
**Spec:** candidatos 9 e 10 da revisão noturna; pedido direto do Natan.

## Limites e revisão

Só nesta worktree, sem servidor/ponte/publicação/dependências novas. Strings PT-BR, DOM seguro, visual Carvão. Compatibilidade com watch antigo; preservar perfis na troca de fonte; voz nunca atenuada; respeitar mudo/ensurdecer; restauração suave e preferência desligada. Hardware real fica explicitamente pendente.

### Task 1: Qualidade por espectador
A preferência opcional Econômico limita a 2 Mbps e 15 FPS o vídeo de tela apenas daquele espectador; Padrão mantém os limites do transmissor.

**Files:**
- Create: `public/stream-quality.js`
- Modify: `public/call.js`, `public/style.css`, `docs/ESTADO.md`
- Test: `test/stream-quality.test.js`, `test/check-stream-quality.mjs`

- [x] **Step 1: Reproduzir ausência de perfil** — testes de watch antigo, inválido, isolamento de dois espectadores e seis peers, troca de fonte e seletor mobile; confirmar falha antes da implementação.
- [x] **Step 2: Implementar perfil e seletor** — campo opcional watchQuality, parâmetros serializados por sender, sem applyConstraints do track; capturas desktop/390×844.
- [x] **Step 3: Verificar e registrar** — npm test, check-stream-quality, test:six e checks de transmissão; atualizar estado e inspecionar capturas.
- [x] **Step 4: Registrar commit** — `git commit -m "feat(chamada): permitir qualidade econômica por espectador"`.

### Task 2: Atenuação local de mídia
A fala remota audível reduz suavemente mídia local, mantendo voz e volume base independentes.

**Files:**
- Create: `public/call-ducking.js`
- Modify: `public/call-audio.js`, `public/call.js`, `public/music.js`, `public/app.js`, `docs/ESTADO.md`
- Test: `test/check-call-ducking.mjs`, `test/call-ducking.test.js`

- [x] **Step 1: Reproduzir ausência de atenuação** — medir WebAudio sintético com ataque/retorno, voz intacta, fala simultânea, mute/deafen e preferência desligada.
- [x] **Step 2: Implementar ganhos separados** — padrão ligado, redução de 65%, controle em Voz e vídeo, soundboard/tela/música; sem tocar áudio de outros aplicativos.
- [x] **Step 3: Verificar e revisar** — npm test, test:browser, test:calls, test:six, playback-limiter, voice-leveler, leveler-call, shared-sound-controls, watch-stream, stream-controls, live-fullscreen e checks novos; capturas inspecionadas.
- [x] **Step 4: Registrar commit** — `git commit -m "feat(áudio): atenuar mídia local durante fala remota"`.
