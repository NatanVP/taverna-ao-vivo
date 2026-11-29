# Nivelador de voz na recepção — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:test-driven-development. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A voz de cada participante chega num nível alto e constante em qualquer cliente (navegador, desktop, Android), mesmo quando o microfone de quem fala é fraco.

**Architecture:** Só cliente web (`public/`, chega na hora, sem APK nem reinício do servidor). Cada participante ganha um AudioWorklet nivelador (estilo AGC2 do WebRTC) antes do ganho do usuário: `source→nivelador→gain→master→limitador→destination`.

**Diagnóstico (13/11/2026):** o padrão é `autoGain:false` e `compressor:false` (`public/call.js:35`); o compressor do microfone não tem ganho de compensação (`public/compressor-worklet.js:1`) e só abaixa. Microfone cru de notebook/celular fica em −30 a −40 dBFS RMS; 200% são só +6 dB e o limitador corta o resto. Nada normaliza o nível.

## Global Constraints

- Nada em `server/`; cliente novo funciona com o servidor atual.
- Estilo denso dos arquivos; strings visíveis em português.
- Testes com `TMPDIR=/tmp`.

---

### Task 1: Nivelador de voz por participante
Worklet que mede o nível da fala e aplica até +24 dB, segurando o ganho no silêncio; opção "Nivelar volume das vozes" ligada por padrão.

**Files:**
- Create: `public/leveler-worklet.js`
- Modify: `public/call-audio.js`
- Modify: `public/call.js`
- Modify: `public/app.js`
- Test: `test/playback-limiter.test.js`
- Test: `test/check-voice-leveler.mjs`

- [x] **Step 1: Teste que falha** — grafo com nivelador; Playwright com `OfflineAudioContext`: voz a −40 dBFS sai perto de −20 dBFS; silêncio/ruído a −65 dBFS não é amplificado; pico ≤ 1.
- [x] **Step 2: Implementar** — worklet + `Playback` carrega o módulo e insere o nó; configuração `voiceLeveler` (padrão `true`).
- [x] **Step 3: Ver passar** — `npm test`, `node test/check-voice-leveler.mjs`, `node test/check-playback-limiter.mjs`, `npm run test:browser`, `npm run test:calls`, `node test/android-call-bridge.mjs`.
- [x] **Step 4: Commit** — `git commit -m "Chamada: nivelador de voz na recepção"`
