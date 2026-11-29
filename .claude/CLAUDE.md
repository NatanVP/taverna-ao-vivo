# Roda — harness do projeto

Chat + chamadas (voz, câmera, tela) para um grupo privado de até
6 pessoas. Servidor no PC do Natan, acesso pela tailnet em
`https://natan.tailcdc9d1.ts.net` (Tailscale Serve → `127.0.0.1:4317`).
Clientes: navegador, Electron (Linux/Windows) e APK Android (WebView + VPN
Tailscale embutida). Interface, mensagens de erro e docs em **português (BR)**.

## Trabalho em andamento

Revisão de funcionalidades com o Natan: `docs/funcionalidades/INDICE.md` (regras e lista) e
`docs/funcionalidades/N7-taverna-visual.md` (seção **Passagem para a próxima sessão**: pendências
de autorização e próximas partes). Leia os dois antes de continuar.

## Mapa do código

| Área | Arquivos | Notas |
| --- | --- | --- |
| Servidor | `server/index.js` (`createRoda`) | Express 5 + `ws` + `node:sqlite`. Uma função monta tudo; aceita `{dataDir, origin, requireInvite, testProfile}` para testes |
| Módulos do servidor | `server/{soundboard,music,android-updates,windows-updates,image-format}.js` | Padrão `installX({app, db, ...})` |
| Interface web | `public/app.js` (chat, perfil, configurações), `public/call.js` (classe `Call`: WebRTC em malha P2P, perfect negotiation) | JS puro em módulos ES, sem build, sem framework |
| Mídia | `public/call-audio.js`, `noise-filter.js`, `call-background.js` + `background-worker.js` (MediaPipe), worklets `*-worklet.js`, `call-recording.js`, `call-loopback.js` | Vendor em `public/vendor/` (MediaPipe, RNNoise, DeepFilterNet) com hashes em SOURCE.json/manifest.json |
| Desktop | `desktop/main.cjs`, `preload.cjs`, `linux-audio*.cjs` (parec/pactl), `capture-audio.cjs`, `windows-updater.cjs`, `update-security.cjs`, `private-network.cjs` | CommonJS. Renderer com sandbox + contextIsolation, sem Node |
| Android | `android/roda.patch` sobre `android/vendor/tailscale-android` (commit fixado em `android/UPSTREAM.md`) | Build: `scripts/build-android.sh` |
| Docs | `docs/ESTADO.md` (diário de entregas), `INVENTARIO.md`, `CHAMADAS.md`, `ARQUITETURA.md`, `TAVERNA-PROPOSTA.md` (roadmap proposto) | |

Versionado com git desde 20/10/2026 (branch `main`, só local, sem remoto).
Um commit por mudança coerente, mensagem em português. `data/`, `.env`, `dist/`
e `artifacts/` são ignorados; não force a inclusão deles.

## Testes — obrigatórios em toda mudança

Siga `superpowers:test-driven-development`: escreva o teste que falha primeiro,
depois a implementação. Antes de dizer que algo está pronto, use
`superpowers:verification-before-completion` e mostre a saída real dos comandos.

| Camada | Comando | Duração | Quando rodar |
| --- | --- | --- | --- |
| Unitário/integração (`node:test`) | `npm test` | ~3 s | **Sempre**, antes e depois de qualquer mudança |
| Navegador, 2 clientes WebRTC | `npm run test:browser` | ~30 s | Mudou `public/` ou sinalização WebSocket |
| Recursos de chamada | `npm run test:calls` | ~1 min | Mudou `call*.js`, configurações de mídia, gravação |
| 6 participantes | `npm run test:six` | ~1 min | Mudou negociação/peers/limite da sala |
| Ponte Android | `node test/android-call-bridge.mjs` | ~30 s | Mudou `android-call.js` ou estado da chamada |
| Desktop Electron | `npm run test:desktop` | — | Mudou `desktop/`; exige sessão gráfica |
| Regressões avulsas | `node test/check-*.mjs` | 1–15 s cada | 14 scripts Playwright (compressor, denoise, painéis, sons, renderização do chat...). Rode os que cobrem a área alterada; `artifacts/` só guarda relatórios e capturas |

Padrões de teste existentes, para reutilizar:
- Servidor: `createRoda({dataDir: mkdtempSync(...)})` + `listen(0)`; requisições
  com `Origin` e `X-Roda-Request: 1`; convite lido de `primeiro-convite.txt`.
- Cliente sem navegador: `Call.prototype.metodo.call(stubs)` com `globalThis.window/navigator` falsos (ver `test/capture-audio.test.js`).
- Playwright: Chromium com `--use-fake-device-for-media-stream`; espere estado via
  `expect.poll` sobre `getStats()`, nunca `sleep` fixo.
- Testes que dependem de hardware real (Android físico, Windows real, áudio do sistema)
  não são substituídos por mídia sintética: diga isso explicitamente no relatório.

## Invariantes de segurança — não regredir

Cada uma tem teste em `test/server.test.js` ou similar; mudanças nessas áreas
pedem `differential-review` ou `insecure-defaults` antes de concluir.

- Host canônico + `Origin` e cabeçalho `X-Roda-Request: 1` em toda mutação HTTP e no upgrade WebSocket.
- Remetente sempre vem da sessão; `access(channelId, userId)` antes de ler/escrever canal, DM, arquivo ou sinal.
- Sessões e convites guardados como hash SHA-256; senhas com scrypt N=131072, no máximo 2 derivações simultâneas.
- Conteúdo do usuário entra no DOM só via `textContent`; arquivos servidos como download com `nosniff`.
- Electron: `sandbox`, `contextIsolation`, sem `nodeIntegration`; IPC valida `senderFrame`; navegação para outras origens bloqueada.
- Perfil de teste (`!test`) só com servidor em loopback e origem HTTP localhost.
- Atualizadores: Windows exige manifesto Ed25519; Android exige certificado fixado e versionCode crescente.

## Nunca fazer sem pedir

- Ler ou alterar `.env`, `data/` (banco real, `android-signing/`, `update-keys/`, convites) ou `desktop/update-public.pem`.
- Parar/reiniciar o servidor em produção na porta 4317, mexer em `tailscale serve` ou na rede.
- Publicar versões (`scripts/atualizar-android.sh`, `publish-*.mjs`): isso entrega código aos amigos.

## Convenções

- Imite o estilo do arquivo que está editando: o código é denso (várias instruções
  por linha, nomes curtos) em `public/` e `server/`. Não reformate arquivos inteiros.
- Implantação desencontrada: o servidor em produção (PID do `iniciar-servidor.sh`)
  serve `public/` direto do disco, então o cliente novo chega na hora, mas o código
  de `server/` só muda ao reiniciar (o que exige pedir). Todo cliente novo precisa
  funcionar com o servidor antigo: trate campos novos da API como opcionais.
- Strings visíveis e mensagens de erro em português; comentários curtos em inglês são aceitos.
- Sem dependências novas sem necessidade clara (hoje: só `express` e `ws` em produção).
- Versão: `package.json` é a fonte (`/api/meta` lê de lá). `package-lock.json`,
  `desktop/preload.cjs` e `tools/windows/installer.nsi` repetem o número;
  `test/version.test.js` falha se divergirem.
- Ao concluir uma entrega, registre em `docs/ESTADO.md`: o que mudou, o que foi
  validado e o que ainda depende de hardware real.

## Fluxo de trabalho com as skills (obrigatório)

Toda mudança passa por estas etapas, na ordem. Carregue cada skill com a
ferramenta Skill no momento indicado; seguir o método "de cabeça" não conta.

| Etapa | Skills | Saída esperada |
| --- | --- | --- |
| 1. Entender o que existe | `audit-context-building` (código de segurança ou denso), MCP `context7` para APIs de Express 5, ws, Electron, WebRTC, MediaPipe | Comportamento atual descrito com arquivo:linha |
| 2. Ver funcionando | `webapp-testing` ou `agent-browser` contra um servidor de teste (`createRoda` em pasta temporária), nunca a produção | Capturas/relato do comportamento real |
| 3. Combinar com o Natan | `superpowers:brainstorming` | Como a funcionalidade deve funcionar, aprovado por ele |
| 4. Planejar | `superpowers:writing-plans` (mudança com mais de um arquivo) | Plano com testes listados |
| 5. Implementar | `superpowers:test-driven-development`; `frontend-design` para interface; `property-based-testing` para validadores; `superpowers:systematic-debugging` em bug | Teste falhando → código → teste passando |
| 6. Verificar | `superpowers:verification-before-completion`; testes da área (o hook diz quais); `/verify` | Saída real dos comandos |
| 7. Revisar | `superpowers:requesting-code-review`; `differential-review` se tocou servidor, desktop ou atualizadores; `insecure-defaults:audit` se mudou configuração | Achados resolvidos ou explicados |
| 8. Fechar | commit; `docs/ESTADO.md`; `claudeception` se houve aprendizado não óbvio | Commit + registro |

Mudança pequena (uma linha, texto, estilo) pode pular as etapas 3 e 4, nunca a 5, 6 e 8.

### Hooks que fiscalizam o fluxo (`.claude/settings.json`)

- **Ao editar** (`hooks/skill-gate.py`): diz quais skills e testes valem para a área,
  segundo `.claude/skill-map.json`, uma vez por área por sessão. Não ignore.
- **Ao concluir** (`hooks/stop-gate.py`): com mudança de código não commitada, roda
  `npm test` e impede a conclusão se falhar. Os testes de navegador continuam por
  sua conta (etapa 6).

### Revisão de funcionalidades com o Natan

Para cada funcionalidade do inventário (`docs/INVENTARIO.md`): etapas 1 e 2 para
mostrar como ela funciona hoje → o Natan diz como quer → etapas 3 a 8. Registre o
combinado em `docs/funcionalidades/<nome>.md` (comportamento desejado, decisões,
testes que o garantem) antes de implementar. Uma funcionalidade por vez; commit
ao fim de cada uma.

### Outras ferramentas instaladas

| Situação | Ferramenta |
| --- | --- |
| Desfazer um passo / achar qual edição quebrou um teste | mod time-machine: `/tm timeline`, `/tm why`, `/tm restore <n>` |
| Comando destrutivo bloqueado pedindo código | mod launch-codes: é intencional; explique e deixe o Natan decidir |
| Natan precisa fornecer um segredo (TURN) | mod secret-box (`request_secret`): nunca peça no chat |
| Dependências npm ou vendor novos | `supply-chain-risk-auditor` |
| SAST amplo | `static-analysis:semgrep` / `static-analysis:codeql` |
| Trabalho isolado e grande | `superpowers:using-git-worktrees`, `superpowers:subagent-driven-development` (só se o Natan pedir agentes) |
