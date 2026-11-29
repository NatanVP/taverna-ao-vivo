# Visual "Carvão" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar o visual do TAV pela paleta "Carvão" combinada, tirando os vícios de tela gerada por IA, sem mudar o servidor.

**Architecture:** Só cliente. Task 1 mexe em cores, fontes e estilos (`public/style.css`); Task 2 mexe em textos e marcação (`public/index.html`, `public/app.js`, `public/call-controls.js`). As duas rodam em paralelo em worktrees separadas e são integradas no fim.

**Tech Stack:** CSS puro denso, JS em módulos ES sem build, Playwright (`@playwright/test`) para os checks.

**Spec:** `docs/funcionalidades/N8-visual-carvao.md` (canvas de referência: versão A · Carvão em https://claude.ai/artifact/1G2QXoj79gNfCYvHSu5WBL)

## Global Constraints

- Cores exatas: chat `#1c1a17`, laterais `#151311`, barra do usuário `#121110`, campos `#26221e`, selecionado `#2e2925`, linhas `#2b2723`, texto `#efe6d8`, secundário `#ab9f8f`, âmbar `#e3a94f`, tinta sobre âmbar `#1c1408`, verde `#5fbf7f`, brasa `#d9603f`.
- Nenhuma cor roxa (`--arcane` `#b49be8` some; usos viram âmbar ou brasa).
- Cinzel só em `.brand` e no título do canal no topo (`.topbar strong`); o resto em Alegreya Sans, sem versalete nem caixa alta forçada.
- Strings em português; o cliente novo funciona com o servidor atual (sem mudar `server/`).
- Estilo denso do arquivo editado; não reformatar arquivos inteiros. Nada de dependência nova.
- Testes com `TMPDIR=/tmp` (o TMPDIR do Alethe fica em `~/.cache` e derruba 3 testes de servidor).

## Review Focus

- Contraste: texto secundário e rótulos pequenos ≥4,5:1 sobre `#151311` e `#1c1a17`.
- Celular (390 px): gaveta de canais e barra de chamada continuam usáveis (check-mobile-drawer, check-stream-controls).
- Elementos que usavam `--green` como dourado (botões primários, links, selos) não podem ficar verdes por engano: `--green` hoje é o dourado de destaque.
- DM e sala de voz: placeholder do campo de mensagem correto ("Conversar com Bia", "Conversar na Sala da galera").
- Janela de configurações e cartão de perfil continuam legíveis com a paleta nova (check-settings-window, check-profile-card).

---

### Task 1: Paleta Carvão, fontes e canal selecionado

Troca os tokens de cor e os estilos que dão cara de IA, sem mexer em texto.

**Files:**
- Modify: `public/style.css`
- Test: `test/check-carvao-visual.mjs`

**Interfaces:**
- Produces: tokens em `:root` com os nomes atuais mantidos (`--bg --panel --panel2 --line --text --muted --danger --ok --off`), mais `--accent` (âmbar), `--accent-ink`, `--accent-dim`, `--speak` (verde), `--ember` passa a ser a brasa `#d9603f`; `--green` e `--green-dim` passam a ser apelidos de `--accent`/`--accent-dim` para não quebrar regras antigas.

- [x] **Step 1: Escrever `test/check-carvao-visual.mjs` (falhando)**
  Servidor `createRoda` em pasta temporária, 1 usuário, padrão de `test/check-stream-controls.mjs`. Asserções: `getComputedStyle(body).backgroundColor` ou do chat = `rgb(28, 26, 23)`; sidebar `rgb(21, 19, 17)`; `.sidebar nav button.selected` com `box-shadow: none` e fundo `rgb(46, 41, 37)`; nenhuma regra computada em elementos visíveis com a cor `rgb(180, 155, 232)`; `.section-label` e `.people-group` sem `Cinzel` no `fontFamily` e `textTransform` ≠ `uppercase`; `.brand` com Cinzel.
- [x] **Step 2: Rodar e ver falhar** — `TMPDIR=/tmp node test/check-carvao-visual.mjs` → falha na cor de fundo.
- [x] **Step 3: Implementar em `public/style.css`** — novos valores no `:root`; `.sidebar nav button.selected{background:var(--panel2);color:var(--text);box-shadow:none}`; contador de não lidos em âmbar; `.live-badge`/selo AO VIVO e botão de desligar em brasa; anel de quem fala em `--speak` com brilho `0 0 22px rgba(227,169,79,.28)`; trocar `var(--arcane)` (9 usos) por âmbar ou brasa; tirar `--display` de `.section-label,.people-heading,.eyebrow,.people-group,.auth-story h1,.auth-card h2,.welcome h1,.modal-head h2,.call-heading strong,.account-summary strong,.profile-card-name` (fica em `.brand` e `.topbar strong`); tirar a faixa lateral de `.sound-library-row.playing`.
- [x] **Step 4: Rodar e ver passar** — o check novo, `npm test`, `npm run test:browser`, `check-sidebar`, `check-mobile-drawer`, `check-settings-window`, `check-profile-card`, `check-call-grid`, `check-stream-controls`, todos com `TMPDIR=/tmp`; olhar `node scripts/capturas.mjs <pasta>`.
- [x] **Step 5: Commit** — `git commit -m "Visual Carvão: paleta quente sem roxo, canal selecionado neutro, Cinzel só na marca"`

### Task 2: Textos e enfeites

Troca o palavreado combinado e remove as frases de enfeite.

**Files:**
- Modify: `public/index.html`, `public/app.js`, `public/call-controls.js`
- Test: `test/check-taverna-ui.mjs`

**Interfaces:**
- Consumes: nada da Task 1 (classes existentes continuam).
- Produces: `#message-input` com placeholder dinâmico por canal; ícone `icon('mug')` em `call-controls.js` usado no botão de sons.

- [x] **Step 1: Atualizar `test/check-taverna-ui.mjs` (falhando)** — rótulos visíveis "Canais de texto", "Canais de voz", "Mensagens diretas"; título da lista de pessoas começa com "Na taverna — "; grupo mostra "A Taverna"; `#channel-subtitle` vazio/oculto em canal de texto; sem os textos "Seu grupo, sua conversa", "Só quem foi convidado", "Um cantinho para conversar sem pressa", "O papo começa aqui"; placeholder `Conversar em #geral`, numa DM `Conversar com <nome>`, na sala de voz `Conversar na Sala da galera`; dica "Enter envia · Shift+Enter quebra a linha" continua; botão de sons contém o ícone de caneca (`svg[data-icon="mug"]` ou equivalente).
- [x] **Step 2: Rodar e ver falhar** — `TMPDIR=/tmp node test/check-taverna-ui.mjs`.
- [x] **Step 3: Implementar** — `index.html`: rótulos (sem caixa alta no texto), "A nossa roda" → "A Taverna", remover o bloco "✳ Só quem foi convidado…" e "Seu grupo, sua conversa ●", "A GALERA" → "Na taverna"; `app.js`: em `selectChannel` subtítulo só para DM/voz (canal de texto sem tópico), placeholder conforme o tipo, título de pessoas "Na taverna — N" e grupo dos offline "Fora — N"; `call-controls.js`: ícone `mug` (caneca em traço) no botão do painel de sons.
- [x] **Step 4: Rodar e ver passar** — o check atualizado, `npm test`, `npm run test:browser`, `check-sidebar`, `check-chat-drawer`, `check-mobile-drawer`, `check-sound-library`, `check-shared-sound-controls`, com `TMPDIR=/tmp`.
- [x] **Step 5: Commit** — `git commit -m "Visual Carvão: textos da taverna e sem frases de enfeite"`

### Task 3 [ANÁLISE]: Integração e revisão visual

Junta as duas tasks, revisa com o impeccable e registra.

**Files:**
- Modify: `docs/ESTADO.md`, `docs/funcionalidades/INDICE.md`

- [x] **Step 1: Integrar as duas worktrees no main e rodar todos os checks das Tasks 1 e 2**
- [x] **Step 2: Revisão cruzada do diff (quem não escreveu) e crítica com a skill impeccable sobre as capturas**
- [x] **Step 3: Registrar em `docs/ESTADO.md` e `INDICE.md`** — `git commit -m "Estado: visual Carvão entregue"`
