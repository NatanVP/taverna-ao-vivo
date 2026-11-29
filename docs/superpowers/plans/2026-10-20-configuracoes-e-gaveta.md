# Taverna parte 4 — Configurações em páginas e chat em gaveta — Plano

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`).

**Goal:** Configurações numa janela grande com páginas e aplicação imediata; chat da chamada como gaveta com alça, contador e abertura automática opcional.

**Architecture:** Só cliente (`public/`), sem mudança no servidor. `openSettings(page)` em `app.js` reutiliza `#modal` com a classe `settings-mode` (menu lateral + página). Cada controle chama `applySetting(patch)`, que serializa `call.configure(patch)` numa fila e, em erro, devolve o controle ao valor salvo. `layout-controls.js` ganha a gaveta (`#chat-toggle` vira a alça) e expõe `dock`, `setDock`, `autoOpen`, `setAutoOpen`, `noteMessage()`.

**Spec:** `docs/funcionalidades/N7-taverna-visual.md`, seção "Parte 4".

## Global Constraints

- Strings em português; conteúdo via `textContent`; sem dependências novas.
- Preferências locais em `localStorage` com try/catch: `roda-chat-position`, `roda-hide-call-chat` (primeira vez: `true`), `roda-chat-auto-open`, `roda-reduce-motion`.
- Funcionar com o servidor atual (nenhum campo novo de API).

## Review Focus

- Erro ao aplicar (ex.: DeepFilterNet não baixa) → controle volta ao valor anterior, aviso aparece, janela continua aberta.
- Arrastar o volume dispara muitas aplicações → debounce de 200 ms; fila evita reabrir o microfone em paralelo.
- Prévia da câmera / medidor do microfone ligados ao trocar de página ou fechar → liberados.
- Tela estreita (390 px) → menu vira faixa rolável no topo, sem rolagem horizontal da página.
- Mensagem chegando com o chat aberto → contador não sobe; ao abrir, zera.

---

### Task 1: Janela de configurações em páginas

**Files:** `public/app.js` (substitui `settings()`, `editProfile()` vira página), `public/index.html` (título da engrenagem), `public/style.css`. Test: `test/check-settings-window.mjs` (novo); ajustar `test/call-features.mjs`, `test/check-denoise-call.mjs`, `test/check-profile-card.mjs`, `test/check-sidebar.mjs`, `test/check-taverna-ui.mjs`.

**Produces:** `openSettings(page?: 'conta'|'perfil'|'voz'|'camera'|'transmissao'|'atalhos'|'sons'|'aparencia')`.

- [ ] Teste falhando `check-settings-window.mjs`: engrenagem abre `#modal.settings-mode` em "Voz e vídeo"; menu com 8 páginas nos grupos Você/Chamada/Taverna e "Sair da conta"; nenhum botão "Salvar e aplicar"; trocar `audioBitrate` e `inputVolume` grava em `roda-media` sem clicar em nada; página Câmera mostra `[name=height]`; Aparência: "À direita" grava `roda-chat-position=right`, "Reduzir movimento" põe `reduce-motion` no `<html>` e persiste após recarregar; Minha conta mostra `@usuário` e o formulário de troca de senha; `#my-profile` abre em Perfil (`aria-current=page`) com "Salvar perfil"; em 390 px sem rolagem horizontal.
- [ ] Implementar; ajustar os testes antigos que clicavam em "Salvar e aplicar à chamada" (agora: mudar o campo e esperar `roda-media`), e os de perfil (janela continua aberta após salvar: fechar com `#close-modal`).
- [ ] Rodar o teste novo + ajustados + `npm test`. Commit.

### Task 2: Chat da chamada em gaveta

**Files:** `public/layout-controls.js`, `public/index.html` (alça sai do cabeçalho), `public/app.js` (contador e abertura automática no evento `message`), `public/style.css`. Test: `test/check-chat-drawer.mjs` (novo); ajustar `test/check-chat-position.mjs`, `test/check-chat-resize.mjs`.

**Consumes:** página Aparência da Task 1 chama `layoutControls.setDock(d)` / `setAutoOpen(b)`.

- [ ] Teste falhando `check-chat-drawer.mjs`: ao entrar na sala, `#chat` escondido e `#chat-toggle` com `aria-expanded=false` e "Chat"; sem `#chat-position` no cabeçalho; mensagem de outra pessoa → contador "1"; clicar abre e zera; recarregar e entrar de novo mantém aberto; com "À direita", alça recolhida encostada na borda direita do `main`; com "Abrir o chat sozinho" ligado, mensagem nova abre o chat.
- [ ] Implementar; ajustar `check-chat-position.mjs` (posição pelas configurações) e `check-chat-resize.mjs` (chat começa recolhido).
- [ ] Rodar novo + ajustados + `check-sidebar`, `check-taverna-ui`, `npm run test:browser`, `npm run test:calls`, `npm test`. Capturas revisadas. Commit, `docs/ESTADO.md`.
