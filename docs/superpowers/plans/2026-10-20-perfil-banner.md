# Taverna parte 3 — Banner e cartão de perfil — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Perfil com banner (imagem, GIF ou cor) e título opcional, mostrado num cartão ao clicar em alguém.

**Architecture:** Servidor guarda o banner como BLOB numa tabela `banners`, com revisão na URL (mesmo padrão da foto). `PATCH /api/profile` aceita `title` e `bannerColor` opcionais. No cliente, `profileCard(u)` substitui o modal de perfil alheio; o editor ganha banner, cor e título com prévia do cartão.

**Tech Stack:** Express 5, node:sqlite, JS puro, Playwright.

**Spec:** `docs/funcionalidades/N7-taverna-visual.md` (parte 3) + decisões abaixo (o Natan pediu para seguir sem perguntas; são escolhas do Claude).

## Decisões (escolhas do Claude, a confirmar no uso)

- Banner: imagem PNG/JPG/WebP recortada no navegador para 960×384 (5:2) e enviada como PNG (≤ 2 MB), ou GIF animado (≤ 5 MB, até 1500×1000, mesmo validador da foto).
- Sem imagem: cor do banner escolhida (`#rrggbb`); sem cor, gradiente padrão do tema.
- Título opcional de até 40 caracteres ("Barda de nível 7"), embaixo do nome no cartão.
- Cartão abre ao clicar: na lista de membros, no nome/foto do autor de uma mensagem e no menu do participante. Mostra banner, foto, nome, título, @usuário, status, bio e "Enviar mensagem" (admin: "Remover acesso"). O próprio cartão tem "Editar perfil".
- Painel do usuário (rodapé) continua abrindo o editor direto.

## Global Constraints

- Cliente novo funciona com servidor antigo: `title`, `bannerColor`, `bannerUrl` são opcionais; editor só envia banner se a rota existir (erro 404 vira mensagem em português).
- Cliente antigo com servidor novo: `PATCH /api/profile` sem `title`/`bannerColor` mantém os valores salvos.
- Conteúdo do usuário só via `textContent`; cor aplicada via CSSOM depois de validar `^#[0-9a-f]{6}$`; URL do banner validada por regex antes de usar.
- Mutação HTTP com Origin + `X-Roda-Request: 1` (já garantido pelo middleware).

## Review Focus

- Cliente antigo salvando o perfil apaga título/cor → teste no servidor.
- Banner PNG com dimensões erradas ou arquivo não-imagem → 400.
- Usuário removido: `/api/banners/:id` → 404.
- Cor maliciosa (`red;background:url(...)`) → 400.
- Pessoa sem banner nem cor → gradiente, sem erro.

---

### Task 1: Servidor — título, cor e banner

**Files:** Modify `server/index.js`, `server/image-format.js`. Test: `test/profile-banner.test.js`.

**Interfaces — Produces:** `safeUser` com `title: string`, `bannerColor: string|null`, `bannerUrl: string|null` (`/api/banners/<id>?v=<uuid>`); rotas `PUT/DELETE /api/profile/banner`, `GET /api/banners/:id`; `validGif(b,{maxBytes,maxWidth,maxHeight})` em image-format.js (`validAvatarGif` passa a usá-lo).

- [ ] Teste falhando: título e cor salvos e devolvidos em `/api/users`; PATCH sem os campos mantém; cor inválida e título > 40 → 400; PUT banner PNG 960×384 → `bannerUrl`, GET devolve `image/png`; PNG 512×512 → 400; GIF válido → 200; DELETE → `bannerUrl:null`; usuário removido → 404.
- [ ] Rodar `node --test test/profile-banner.test.js` → FAIL.
- [ ] Implementar: colunas `title`, `banner_color`, `banner_revision`; tabela `banners(user_id PK, image BLOB)`; rotas no padrão da foto (rate limit 20/10 min, transação, `users-changed`).
- [ ] `npm test` → PASS. Commit.

### Task 2: Cliente — cartão de perfil e editor

**Files:** Modify `public/app.js`, `public/style.css`. Test: `test/check-profile-card.mjs`.

**Interfaces — Consumes:** campos da Task 1. **Produces:** `profileCard(u)`, `paintBanner(node,u)`.

- [ ] Teste Playwright falhando: Ana define título "Barda de nível 7", cor e banner pelo editor; Bia clica no nome da Ana numa mensagem → cartão com banner `img`, título, bio e "Enviar mensagem" que abre a DM; cartão de quem não tem banner usa a cor; clicar em si mesmo na lista mostra "Editar perfil".
- [ ] Rodar `node test/check-profile-card.mjs` → FAIL.
- [ ] Implementar `profileCard`, clique no autor da mensagem, editor com banner (recorte 960×384 / GIF), cor, título, remover banner, prévia.
- [ ] Rodar o teste novo, `check-sidebar.mjs`, `check-taverna-ui.mjs`, `check-message-render.mjs`, `npm run test:browser` → PASS. Capturas com `scripts/capturas.mjs` revisadas.
- [ ] Commit; `docs/ESTADO.md` e N7 atualizados; reiniciar servidor de produção (autorizado em 20/10).
