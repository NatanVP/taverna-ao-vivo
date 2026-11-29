# Correções desktop — entrega isolada

27/11/2026. Worktree `~/Projetos/roda/.alethe/worktrees/revisao-desktop`, branch `revisao-noturna-desktop`, base `aa1992e`. Três commits, um por item autorizado. Sem alterações em `public/app.js`, `server/`, dependências, versão, main ou implantação.

## Correções e TDD

### 1. Links externos limitados ao frame principal

**Confirmado e corrigido.** `desktop/main.cjs:112` nega todo popup; `:113` encaminha apenas o IPC validado por `fromPage`: mesmo webContents, frame principal e origem TAV. `desktop/preload.cjs:10`–`:16` captura clique/auxclick real em âncora `_blank` somente no documento principal e não expõe uma API de abertura genérica à página. `desktop/external-links.cjs:3` conserva whitelist HTTP/HTTPS e rejeição de credenciais. Navegação, redirects, webviews, sandbox, contextIsolation e webSecurity mantidos.

Teste novo: `node test/check-external-frame.mjs`. Antes: esperado `[]`, recebidas `https://example.org/sem-gesto` e `https://example.org/do-frame` do iframe. Depois: zero encaminhamentos de iframe/popup; clique principal abre URL válida uma vez; uma janela Electron, mesma origem e iframe continua disponível. Conteúdo YouTube foi simulado com `route.fulfill`, sem rede externa; não é validação do serviço real. `check-chat-links --desktop` continua passando.

Logs: `links-red.log`, `links-guard-green.log`, `links-chat.log`. Uma repetição com o guard efetivo e mutação temporária restaurando somente o handler antigo também falhou nas duas URLs (`links-guard-red.log`); código foi restaurado em `finally` e o teste passou novamente (`links-guard-restored.log`). Nenhuma mutação ficou no commit.

### 2. Retry atravessa reload mesmo sem sessionStorage

**Confirmado e corrigido.** `desktop/main.cjs:41`–`:45` guarda URL normalizada e contador em memória durante `loadURL`; `:176` disponibiliza consulta/limpeza por IPC restrito a `isLauncher`. Sucesso, URL inválida, edição e “Trocar servidor” limpam a intenção. `desktop/preload.cjs:5` adiciona método opcional; `desktop/connect.js:48` consulta o main, com fallback ao storage anterior e sem iniciar VPN no caminho de falha/manual. Sem credenciais, query ou hash na URL aceita pelo main.

Testes: `node --test test/desktop-connect-retry.test.js` e novo `node test/check-desktop-retry-storage.mjs`. Vermelho: retornava URL anterior em vez da escolhida e não limpava intenção em manual; no Electron com storage negado e falha de `loadURL` simulada, a recarga mostrava o fallback `http://127.0.0.1:1`, não a porta temporária escolhida. Verde: seis testes de launcher passaram e o Electron fez exatamente duas tentativas no servidor temporário correto. A ponte opcional ausente continua coberta pelos quatro casos legados.

Logs: `retry-red.log`, `retry-desktop-red.log`, `retry-green.log`, `retry-desktop-green.log`; `retry-unit.log`: 92/92.

### 3. W4: expiração do seletor cancela a UI por ID

**Confirmado e corrigido.** `desktop/main.cjs:32`–`:37` conserva o ID da solicitação, envia `roda:pick-source-cancel` ao completar 120 s e remove listener/timer. `desktop/preload.cjs:37`–`:50` correlaciona pedidos, repassa ID/evento e mantém um fallback para handler web antigo: só fecha o painel DOM capturado para aquela solicitação se ainda estiver conectado ao mesmo diálogo. `public/screen-picker.js:3`–`:13` aceita ID opcional, ignora cancelamento alheio e limpa seus listeners; também tem prazo local de 120 s para desktop antigo. Conteúdo de outra janela modal não é fechado por timeout antigo.

Teste novo: `node test/check-screen-picker-timeout.mjs`. Antes: ao executar o callback nativo agendado para 120000 ms, `Expected: hidden / Received: visible` no seletor. Depois cobre expiração real controlada, ID antigo durante pedido novo, substituição do seletor por configurações, ausência de listener pendente, handler web legado e seletor novo sem ID. O relógio do main é controlado no teste; não se esperaram dois minutos nem se alterou o prazo de produção.

Logs: `picker-red.log`, `picker-green.log`, `picker-unit.log`, `picker-existing.log`, `picker-desktop-existing.log`. Todos verdes após correção.

## Isolamento dos testes: problema inicial e correção

O guard herdado por NODE_OPTIONS não bastava: o Playwright o remove ao lançar Electron (`node_modules/playwright-core/lib/coreBundle.js:45703`). Além disso, o guard original falhava em subprocessos node:test com `parent.filename === null`. O primeiro npm test falhou por essa infraestrutura; depois da verificação opcional do filename, a linha de base passou 90/90.

As primeiras execuções Electron, anteriores à entrada explícita, **não estavam com o guard ativo**: o inicializador passou pelo leitor da PEM pública; nenhum conteúdo foi exibido. No Linux, `private-network.status` retorna sem executar Tailscale; não houve configuração de VPN nem abertura do servidor de produção. Essas execuções não são usadas como prova de isolamento.

Agora `test/desktop-test-args.mjs` injeta `-r test/desktop-network-guard.cjs` na CLI do Electron, preservando o diretório real da aplicação; `verifyDesktopGuard` exige o marcador no **main do Electron** antes de continuar. Todos os checks Electron pedidos foram adaptados e repetidos com essa entrada. O guard substitui apenas dependências do main: VPN não pode ser acionada e atualizador não carrega sua chave. A proteção de atualização de produção não foi alterada.

O helper recusa a opção de testar um pacote instalado (`RODA_TEST_PACKAGED`), porque esse modo não foi certificado com a injeção do guard. Todos os gates desta entrega usam Electron de desenvolvimento, userData e banco temporários, mídia sintética e sources simulados; shell externo substituído nos testes de links.

## Gates finais

Trecho real do unitário: `tests 92 / pass 92 / fail 0`. **13/13 comandos, todos código 0.** TMPDIR=/tmp; Node recebe o guard por NODE_OPTIONS e cada Electron recebe também `-r` com confirmação explícita.

| Comando | Código | Duração (s) | Saída completa |
| --- | ---: | ---: | --- |
| `npm test` | 0 | 5.60 | `artifacts/revisao-desktop/final-00.log` |
| `node test/check-chat-links.mjs --desktop` | 0 | 1.57 | `artifacts/revisao-desktop/final-01.log` |
| `node test/check-desktop-screen-picker.mjs` | 0 | 2.38 | `artifacts/revisao-desktop/final-02.log` |
| `node test/check-screen-picker.mjs` | 0 | 1.52 | `artifacts/revisao-desktop/final-03.log` |
| `node test/check-desktop-received-image.mjs` | 0 | 3.06 | `artifacts/revisao-desktop/final-04.log` |
| `node test/check-global-shortcuts.mjs` | 0 | 1.61 | `artifacts/revisao-desktop/final-05.log` |
| `node test/check-sounds-login.mjs` | 0 | 4.74 | `artifacts/revisao-desktop/final-06.log` |
| `npm run test:desktop` | 0 | 2.83 | `artifacts/revisao-desktop/final-07.log` |
| `node test/check-external-frame.mjs` | 0 | 1.69 | `artifacts/revisao-desktop/final-08.log` |
| `node test/check-desktop-retry-storage.mjs` | 0 | 3.80 | `artifacts/revisao-desktop/final-09.log` |
| `node test/check-screen-picker-timeout.mjs` | 0 | 2.19 | `artifacts/revisao-desktop/final-10.log` |
| `npm run test:browser` | 0 | 4.64 | `artifacts/revisao-desktop/final-11.log` |
| `npm run test:calls` | 0 | 8.40 | `artifacts/revisao-desktop/final-12.log` |

Trechos dos novos checks:

```text
PASS: subframe e popups negados; clique do frame principal abre link seguro; prévia externa permanece disponível.
PASS: main conserva URL entre reloads, mesmo sem sessionStorage; segunda tentativa abre servidor temporário.
PASS: timeout fecha por id, ignora id antigo e modal substituído, limpa listener; combinações legadas cancelam sem travar.
```

## Revisão diferencial e compatibilidade

Revisão independente somente leitura, desde `aa1992e` e incluindo WIP de W4: sem achados concretos de segurança/lifecycle nas alterações e dependências examinadas. Gates foram executados pelo implementador, não pelo revisor. Risco revisado: alto na fronteira renderer→shell e médio nos estados de retry/cancelamento; sem relaxamento de controles de acesso. Não é auditoria de todo o projeto nem medição percentual de cobertura.

A capacidade nova tem um IPC próprio com `fromPage`; o callback genérico de popup só nega. O histórico do baseline autorizava pelo endereço principal, e o teste reproduziu abertura vinda de frame externo. Protocolo, credenciais e remetente agora são verificados em camadas diferentes. Retry só expõe estado para o launcher principal autorizado; cancelamento usa IDs criados pelo main e o renderer apenas cancela sua própria UI. Nenhuma interface HTML interpolada foi introduzida.

Compatibilidade: sem editar app.js, o spread existente de `onPickSource` transmite o ID opcional ao módulo novo. Cliente antigo recebe campo adicional ignorável; preload novo fecha seu próprio painel no timeout. Desktop antigo não envia cancelamento; módulo web novo encerra por prazo local. A API opcional de retry não quebra o launcher com preload antigo, que conserva o caminho anterior pelo storage. Não foram alterados payloads de sinalização/chamada nem servidor.

## Pendências e entrega

- Sem publicação, merge na main ou reinício de produção. Desktop precisa ser empacotado/instalado numa entrega futura autorizada; não foi feito aqui.
- Windows real, portais físicos de captura, navegador padrão do sistema, som real e serviço YouTube não foram certificados. Os checks usam mídia/sources e conteúdo remoto simulados, sem rede externa.
- No retry, estado em memória atravessa reload da janela, não reinício completo do processo com storage indisponível. Essa persistência entre reinícios não foi solicitada.
- O fallback de UI antiga depende da estrutura legada `.screen-sources` dentro do modal, exercitada pelo teste de compatibilidade.
- Não ficaram suspeitas bloqueantes pendentes nesta revisão. Public/app.js e server/ permaneceram idênticos à base; integração fica com o orquestrador.

Plano concluído: `docs/superpowers/plans/2026-11-27-correcoes-desktop.md`. Hashes finais: `git log --reverse --oneline aa1992e..HEAD`. Logs são ignorados pelo Git e estão em `artifacts/revisao-desktop/` desta worktree.
