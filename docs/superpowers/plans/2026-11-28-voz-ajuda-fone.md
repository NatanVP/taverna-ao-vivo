# Ajuda para a voz craquelando e ajuste por fone Implementation Plan

> **For agentic workers:** execução direta nesta sessão (sem agentes), passo a passo com TDD.

**Goal:** descobrir o que faz a voz craquelar, picotar ou travar, explicar nas Configurações como resolver, oferecer perfis com e sem fone e ajustar sozinho no app Android.

**Architecture:** investigação medida com Playwright e mídia falsa; perfis e decisão do ajuste em um módulo puro (`public/voice-profiles.js`) carregado sob demanda; no Android, a Activity classifica as saídas de áudio e avisa a página por um evento `roda-native-audio-devices`.

**Tech Stack:** módulos ES sem build, Web Audio, WebRTC, `node:test`, Playwright, Kotlin com JUnit (patch sobre o Tailscale Android).

**Spec:** pedido do Natan repassado pelo orquestrador em 28/11/2026.

## Global Constraints

- Só `public/`, `test/`, `docs/` e `android/roda.patch`; sem `server/`, sem publicar, sem ler `data/`, sem tocar a `main` ou a produção.
- Sem evento nativo (APK antigo, PC, navegador) nada muda; a opção de ajuste automático só existe no app Android, ligada por padrão.
- Evento nativo: `roda-native-audio-devices` com `{headset: boolean, kind: 'wired'|'usb'|'bluetooth'|'none'}`, validado na página.
- Não sobrescrever o que a pessoa mudou à mão na mesma chamada; respeitar filtros evitados por aparelho fraco.
- Nenhum módulo novo no carregamento inicial da página (limite de 600 pedidos por minuto do servidor).
- Texto em português simples; conteúdo no DOM só por `textContent`.

## Review Focus

- Evento nativo com formato errado ou contraditório (`headset: true, kind: 'none'`): ignorado sem erro.
- Queda de rede com retorno à mesma chamada: as escolhas feitas à mão continuam valendo.
- App aberto sem fone pela primeira vez: nada muda sozinho.
- Perfil aplicado com filtro evitado no aparelho: o filtro efetivo continua o que funciona.
- Troca de fone fora de chamada: aplica sem abrir o microfone.

### Task 1: Limitar o pico da voz enviada
Se a medição confirmar amostras acima de 0 dBFS no envio, impedir o estouro sem alterar o som abaixo do teto.

**Files:**
- Modify: `public/compressor-worklet.js`
- Test: `test/send-limiter.test.js`

- [x] **Step 1: Medir o envio com ganho alto no navegador**
- [x] **Step 2: Escrever o teste do teto e vê-lo falhar**
- [x] **Step 3: Implementar o limitador de pico**
- [x] **Step 4: Commit** — `git commit -m "Chamada: voz enviada não estoura com ganho alto"`

### Task 2 [ANÁLISE]: Causas de voz craquelando
Listar cada configuração e caminho de áudio com evidência e medição, separando confirmado de suspeita.

**Files:**
- Create: `docs/funcionalidades/voz-craquelando.md`
- Test: `test/measure-voice-path.mjs`

- [x] **Step 1: Medir custo dos filtros, cortes do detector de voz, limitador de recepção, Opus e perda simulada**
- [x] **Step 2: Escrever o documento**
- [x] **Step 3: Commit** — `git commit -m "Chamada: investigação medida da voz craquelando"`

### Task 3: Ajuda e perfis em Voz e vídeo
Seção recolhível "Problemas com a voz?" com sintomas, explicação das opções, perfis com e sem fone e volta ao padrão.

**Files:**
- Create: `public/voice-profiles.js`
- Create: `public/voice-help.js`
- Modify: `public/app.js`
- Modify: `public/style.css`
- Test: `test/voice-profiles.test.js`
- Test: `test/check-voice-help.mjs`

- [x] **Step 1: Escrever testes dos perfis e o check da seção e vê-los falhar**
- [x] **Step 2: Implementar perfis e ajuda**
- [x] **Step 3: Conferir capturas no PC e no celular**
- [x] **Step 4: Commit** — `git commit -m "Chamada: ajuda para problemas de voz e perfis com e sem fone"`

### Task 4: Ajuste automático ao conectar ou tirar o fone
Decisão pura e ligação com o evento nativo, respeitando escolhas manuais.

**Files:**
- Modify: `public/voice-profiles.js`
- Modify: `public/voice-help.js`
- Modify: `public/android-call.js`
- Modify: `public/app.js`
- Modify: `public/call.js`
- Test: `test/voice-profiles.test.js`
- Test: `test/check-voice-help.mjs`

- [x] **Step 1: Escrever testes da decisão e do evento simulado e vê-los falhar**
- [x] **Step 2: Implementar**
- [x] **Step 3: Commit** — `git commit -m "Chamada: ajusta sozinho ao conectar ou tirar o fone no Android"`

### Task 5: Detectar o fone no app Android
Classificar as saídas de áudio e avisar a página, com teste JVM do classificador e compilação sem assinatura de publicação.

**Files:**
- Modify: `android/roda.patch`
- Modify: `android/UPSTREAM.md`
- Modify: `docs/ESTADO.md`

- [x] **Step 1: Compilar o patch atual numa cópia temporária**
- [x] **Step 2: Escrever o teste JVM do classificador e vê-lo falhar**
- [x] **Step 3: Implementar classificador e aviso à página**
- [x] **Step 4: Rodar testes JVM, compilar e conferir que o patch aplica em checkout limpo**
- [x] **Step 5: Commit** — `git commit -m "Android: detecta fone com fio, USB ou Bluetooth e avisa a página"`
