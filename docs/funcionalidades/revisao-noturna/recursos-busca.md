# Recursos 4, 6 e 7 — busca, fixadas e retorno à chamada

27/11/2026. Branch `recursos-busca`, base `db8e746`. Escopo autorizado: só cliente; nenhuma alteração em server/, main, produção, rede, outras worktrees ou dependências. Um commit por recurso, seguido do commit de integração da `main` e do commit de documentação. As seções até "Revisão e limites" registram a primeira rodada (Codex, antes da integração); a seção "Retomada" no fim registra o estado atual.

## Confirmado — comportamento entregue

| Recurso | Arquivo:linha | Evidência |
| --- | --- | --- |
| 4 — Destaque seguro | `public/message-search.js:2` | TreeWalker/text nodes, mark.textContent; preserva links/estrutura e cobre mudanças de comprimento do lowercase Unicode. Sem innerHTML ou regex com entrada do usuário. Não remove acentos nem promete busca global. |
| 4 — Contador/teclado/vazio | `public/message-search.js:16`, `:22`–`:27` | Contador por mensagem no recorte carregado, anterior/próximo circular, Enter/Shift+Enter no campo, Escape/fechar, vazio distinto da boas-vindas. 105 mensagens e viewport 390×844 no check. |
| 4 — Falha recuperável | `public/app.js:36`, `public/message-search.js:24` | HTTP503 da busca atual descarta linhas obsoletas e paginação antiga; estado explícito de falha e retry por Enter, inclusive com mensagem WS entre erro e retry. Geração impede falha antiga de afetar outra conversa/conta. |
| 6 — Fixadas carregadas | `public/pinned-messages.js:4`–`:18`, `public/app.js:40` | Painel com autor, trecho, data, vazio e “Mostrando só o histórico carregado.”. A busca atual limita o recorte com aviso adicional. Botão pagina manualmente pela rotina existente; abrir não faz pedido de histórico. |
| 6 — Salto e atualização | `public/pinned-messages.js:10`, `public/app.js:421` | Clique fecha, foca e centraliza a linha conectada, preservando a busca. renderMessages atualiza painel após eventos de edição/fixação/desafixação/remoção WS e paginação. Canal/conta novos fecham painel; filtro impede vazamento visual do canal anterior. |
| 7 — Tentativa e prazo | `public/call-controls.js:121` (`createCallRejoinStatus`), `public/app.js:91` | Mostra tentativa de recuperação HTTP/WebSocket, fase e prazo calculado do mesmo deadline de três minutos criado na primeira queda. Não reinicia prazo em falhas sucessivas; timer visual é removido ao sair. |
| 7 — Cancelar e confirmar retorno | `public/app.js:88`, `:258` | Botão usa cancelRejoin/leave existentes. Sucesso só após joined aceito pela Call. Toast pede religar câmera/compartilhamento; nenhuma captura de vídeo volta automaticamente. Microfone preservado é reutilizado. |
| Carga inicial | `public/app.js:36`, `:40` | Busca/fixadas e seus CSS só carregam quando abertos; não acrescentam seis pedidos em cada reload. Reutiliza módulo/instância ao reabrir; import atrasado é ignorado após trocar conta/conversa ou sair. |

A arquitetura foi consultada no MCP graphify-local antes da leitura ampla: encontrou Call, renderMessages, cancelRejoin, resumeCall e os checks. Aviso real: grafo a905456, HEAD db8e746, 60 arquivos de código alterados. O grafo serviu de orientação; evidências acima foram reconferidas no código e no navegador.

## TDD — falhas anteriores e correções

- `TMPDIR=/tmp node test/check-message-search.mjs`: **exit1 antes**, searchbox “Buscar nesta conversa” ausente (toBeVisible, 5000ms). **exit0 depois**: busca literal segura, acentos/símbolos, 105 resultados paginados, navegação/teclado, vazio e 390×844. Regressões adicionais falharam com `0 de 100 resultados carregados` no503 e `1 de 1 resultados carregados` após WS; corrigidas com falha explícita, navegação desabilitada e retry.
- `TMPDIR=/tmp node test/check-pinned-messages.mjs`: **exit1 antes**, botão Mensagens fixadas ausente (Timeout30000ms). **exit0 depois**: nenhuma busca implícita, fixada na página anterior, atualização PATCH/WS, salto/foco, conteúdo literal, vazio e celular. Regressão extra demonstrou `#message-search Received: hidden` ao saltar durante busca; agora a busca é preservada. Um módulo opcional atrasado também ganhou regressão de logout: antes o painel era criado após sair (Expected0, Received1), depois não abre; import só aplica se conta/conversa/geração continuam válidas.
- `TMPDIR=/tmp node test/check-call-rejoin-status.mjs`: **exit1 antes**, #call-rejoin-status ausente (toBeVisible5000ms). **exit0 depois**: relógio controlado exercita prazo/tentativas reais, recuperação, cancelamento, expiração, logout, mesma track do microfone e ausência de câmera/tela automáticas. Teste não substitui rede/aparelho real.

## Gates executados

Todos os testes usam createRoda com pasta temporária e listen(0), nunca a porta4317. Logs de execução desta sessão em `/tmp/recursos-busca-*.log`.

| Comando | Resultado observado |
| --- | --- |
| `npm test` antes | exit0; tests95, pass95, fail0; 8963ms |
| `npm test` final | exit0; tests95, pass95, fail0; 5339ms |
| `npm run test:browser` | exit0; dois clientes, chat/HTML literal/anexo e RTP áudio/vídeo/tela sintéticos nos dois sentidos |
| `npm run test:calls` | exit0; cinco verificações: fundo/prévia/qualidade, preferências por participante, deafen, gravaçãoWebM, troca de tela com câmera |
| `node test/check-message-render.mjs` | exit0; prévia só para imagens (1 pedido), linhas inalteradas preservadas |
| `node test/check-history-pagination.mjs` | exit0; 205 mensagens empatadas sem perda e fallback sem cursor |
| `node test/check-unread.mjs` | exit0 após carga sob demanda; modo local ok, modo server ok |
| `node test/check-call-rejoin.mjs` | exit0; ok (track preservada, quedas repetidas e saída definitiva) |
| `node test/check-reconnect-history.mjs` | exit0; falhas HTTP e handshake atrasado recuperam mensagens após welcome, sem socket duplicado |
| Três checks novos acima | exit0 em todos |
| `node test/android-call-bridge.mjs` | exit0; errors [], androidDeviceTested false |
| `git diff --check` | exit0, sem saída |

Ocorrências da validação, sem ocultar falhas: check-reconnect-history imprimiu PASS e a primeira execução paralela terminou143; repetido isoladamente e na rodada final terminou0. check-unread falhou repetidamente no reload do modo servidor esperando Conectado (linha150). Diagnóstico com eventos de console confirmou HTTP429 e ausência de pageerror; o limite HTTP600/min já existe em `server/index.js:214`. O carregamento ansioso dos novos assets elevava pedidos nos reloads rápidos; carga sob demanda eliminou o problema, sem mudar servidor, limite, timeouts ou gate. O teste de navegador registra401 esperados antes da autenticação. Um teste intermediário de fixadas precisou abrir o drawer antes de trocar canal no viewport móvel; um erro intermediário de parêntese foi corrigido e conferido por node --check.

## Capturas inspecionadas

Todas em `artifacts/recursos-busca/` (ignoradas pelo git):

- busca-desktop.png e busca-celular.png;
- fixadas-desktop.png e fixadas-celular.png;
- retorno-desktop.png e retorno-celular.png.

Os seis PNGs foram abertos com view_image. A inspeção da busca levou a centralizar o resultado selecionado e testar toBeInViewport. As capturas móveis passaram a esperar o drawer fechado e reduzir animações, para não registrar a transição de resize como layout final. Não há overflow horizontal em390×844 nos checks.

## Revisão e limites

Revisão independente identificou os casos busca+salto e HTTP503/WS. Ambos ganharam regressões RED/GREEN; leitura final do revisor confirmou resolução sem pendência bloqueante.

**Confirmado:** funcionamento em Chromium com media fake e viewport móvel, segurança do DOM nos casos testados, compatibilidade com os endpoints atuais e com a paginação sem cursor. **Não medido em hardware:** teclado/voz/rede real do Android, WebView com tela apagada, aplicativo Electron instalado e qualidade física da captura. Não há alegação de lista completa de fixadas, busca global, restauração automática de vídeo ou mudança de protocolo. O servidor e os clientes antigos continuam com os mesmos campos/rotas.

## Retomada — Claude Code 2 (27/11/2026)

A cota do Codex acabou com o recurso 7 sem commit. Histórico reorganizado com autosquash (conflitos em `public/app.js` resolvidos; árvore final conferida como idêntica à anterior), mensagens em português e `main` f2d960d integrada. `test/.debug-unread.mjs` já não existia.

### Falha do recurso 7 sem a implementação (confirmado)

Cópia dos arquivos sem `call-rejoin-status` + o teste novo: exit 1, `expect(locator('#call-rejoin-status')).toBeVisible()` → `element(s) not found`.

### Defeitos achados na revisão, corrigidos (confirmado, teste falhou antes)

| Defeito | Evidência antes | Correção |
| --- | --- | --- |
| Busca inacessível no celular: o botão só aparecia com um CSS carregado ao clicar nele | `locator.tap` expirou em `#search-button` (390×844 recém-aberto); o check antigo carregava o CSS na tela larga | `public/style.css:72` |
| Botão de fixadas com 22 px até o primeiro clique | `Expected: >= 32, Received: 22` | `public/style.css:71` |
| Barra de busca fora do chat com o chat ao lado da chamada (chegava a 40 px de largura) | `barra dentro do chat (right…) Received: false` e medidas das caixas | barra fixa no topo do chat, `public/message-search.js:23` |
| Aviso de retorno ocupando célula errada da grade | `aviso em linha própria com o chat à right Received: false` | linha própria, `public/style.css:352` |
| Busca/salto sem efeito visível com o chat da chamada fechado | `#chat` `Received: hidden` no check de fixadas | `revealChat`, `public/app.js:37` |
| Destaque do salto para fixada permanecia | `.message-jump Expected: 0, Received: 1` | `public/pinned-messages.js:10` |
| Destaque da busca quadrático (resultados × trechos) | 2473 ms com 16 mil nós (limite 1000) | varredura única, `public/message-search.js:10` |
| Trocar de sala durante a volta deixava o aviso e a intenção antiga | `#call-rejoin-status Expected: hidden` | `public/app.js:261` |
| `check-unread` falhava após a integração | contagem instrumentada: 429 em `/markdown.js` no pedido 575 da página; `main` sem 429 | aviso passou a `call-controls.js` e `style.css`; contagem voltou à da `main` (566) |

### Gates no resultado integrado

`npm test` 112/112; test:browser; test:calls; test:six; `android-call-bridge`; checks message-search, pinned-messages, call-rejoin-status, call-rejoin, reconnect-history, history-pagination, unread, message-render, chat-markdown, chat-quote, chat-links, chat-drafts, chat-sync, chat-position, chat-drawer, mobile-drawer, taverna-ui, carvao-visual, chat-resize, panel-resize, older-reconciliation, channel-mute, message-reselect, message-submit, external-frame, stream-quality, call-ducking, ducking-call, sidebar e dm-ring; chat-links, chat-markdown e chat-quote com `--desktop`.

### Pendências

- **Confirmado por leitura, fora do escopo (servidor):** o limite de 600 pedidos por minuto usa `req.socket.remoteAddress` (`server/index.js:214`); atrás do Tailscale Serve, que entrega em 127.0.0.1, o limite tende a ser dividido pelo grupo todo. O efeito em produção é **suspeita**, não medido. Cada carregamento da página pede cerca de 38 arquivos, e o `check-unread` fica perto do limite também na `main`: um arquivo novo carregado sempre pode fazê-lo falhar de novo.
- **Confirmado por leitura:** buscar um texto com marcas de Markdown (`**mapa**`) devolve a mensagem sem destaque; o painel de fixadas mostra o texto cru.
- Sem lista completa de fixadas nem busca global; Android físico, Windows real, Electron empacotado e rede real não testados.
- Revisão desta retomada feita só pelo Claude Code 2, sem subagente.
