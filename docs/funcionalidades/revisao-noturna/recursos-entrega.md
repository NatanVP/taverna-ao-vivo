# Seis recursos da revisão — entrega isolada

27/11/2026. Branch `revisao-noturna-recursos`, worktree `~/Projetos/roda/.alethe/worktrees/revisao-recursos`. Implementação autorizada em seis commits, sem reiniciar/publicar produção e sem editar a main ou a worktree do Codex 2. Plano: `docs/superpowers/plans/2026-11-27-recursos-isolados.md`.

## Comportamento entregue e prova de TDD

| Item | Comportamento / evidência de código | Teste vermelho observado antes da correção | Verificação do item |
| --- | --- | --- | --- |
| 1 — W3 | `public/shortcuts.js:67`: retorna controlador de atividade; `public/app.js:690` acompanha `call.room`. Lista vazia fora de chamada; entrada/retorno restaura; callback inativo não executa som | `node --test test/shortcuts-lifecycle.test.js`: esperado `[]`, recebido `[{id:'stop',accelerator:'F8'}]` | npm test 80/80, test:browser, check-global-shortcuts e check-sound-shortcuts verdes |
| 2 — A1 cliente | `public/notify.js:24` inclui `silent` booleano na ponte sem mudar os campos antigos | `node --test test/notify-android-silent.test.js`: esperado true, recebido undefined | npm test 81/81, check-unread nos modos local/servidor, test:browser verdes |
| 3 — W2 | `desktop/connect.js:6`: estado pendente em sessionStorage; backoff 2,5–30 s; edição cancela; manual sem gesto fica parado, submit explícito pode retentar. Retry não chama connectNetwork | `node --test test/desktop-connect-retry.test.js`: “deve haver nova tentativa agendada”; URL recebida anterior.example em vez de escolhido.example. Caso adicional manual→submit→falha primeiro recebeu zero timers, depois passou | npm test 85/85, teste de launcher com ponte/relógio controlados e desktop Linux isolado verdes |
| 4 — links | `public/message-links.js:4`–`:8`: nós DOM/textContent, http/https, sem credenciais; pontuação final separada, _blank e noopener noreferrer. `desktop/main.cjs:111` chama `desktop/external-links.cjs`, que só encaminha URLs web de página confiável ao shell e sempre nega janela nova | `node test/check-chat-links.mjs`: esperado 2 âncoras, recebido 0. Depois do cliente, `--desktop`: esperado URL na chamada ao shell, recebido `[]`, antes de mudar o handler | npm test 86/86, test:browser, check-message-render, links web/Electron e check-desktop-received-image isolado verdes |
| 5 — rascunhos | `public/chat-drafts.js:3` chave por pessoa/canal; `public/app.js:317` restaura; `:382` captura pessoa/canal/texto antes de aguardar; `:386` limpa só texto enviado. Falha de storage mantém texto na página | `node test/check-chat-drafts.mjs`: ao abrir jogos, esperado vazio, recebido “Ana no geral”. Testes do helper começaram sem módulo e passaram após implementação | npm test 88/88, test:browser, check-chat-drafts, check-chat-sync e check-message-render verdes; inclui reload/logout/troca de conta e dois casos de POST lento |
| 6 — silenciar | Menu “Opções da conversa” em `public/app.js:407`; preferência por pessoa/canal em `public/channel-mute.js:3`; filtro `public/app.js:73` vem depois de atualizar não lidas e respeita DND | `node test/check-channel-mute.mjs`: timeout esperando botão “Opções da conversa”, inexistente antes. Helper começou sem módulo | check-channel-mute comprova silêncio de notificação/tlim, não lidas, persistência, contas separadas, DND e reativação; suíte final registrada abaixo |

Logs completos locais em `artifacts/revisao-recursos/1-red.log` até `6-red.log`, mais logs de helper/integração (`4-electron-red.log`, `3-manual-red.log`, `5-storage-red.log`, `6-storage-red.log`). Os logs não estão versionados; os trechos acima preservam a evidência essencial, e os testes novos estão em `test/`.

## Entrega e compatibilidade

- Itens 1, 2, 5 e 6 só precisam de cliente web novo. Links do chat também são cliente; encaminhamento ao navegador externo no Electron exige desktop atualizado. W2 altera arquivos empacotados e exige desktop novo. Não houve mudança de servidor, Android nativo, versão ou dependências.
- `silent` é opcional para o APK antigo, que continua funcionando e ignorando o campo. A correção nativa para realmente respeitar silêncio ainda está pendente; não foi implementada nesta tarefa.
- Android WebView não foi executado em aparelho: o patch atual abre HTTPS externo com gesto (`android/roda.patch:732`–`:737`), mas bloqueia HTTP externo nesse fluxo. Não se confirmou o comportamento de _blank em aparelho; não se alterou o patch.
- Electron foi exercitado com shell.openExternal substituído para observar o encaminhamento sem abrir navegador/rede real. Confirmado: URL encaminhada, janela permanece na conversa, popup não é criado, protocolo perigoso não é encaminhado. Navegador padrão e integração Windows real permanecem por validar.
- Rascunhos guardam apenas texto, não anexos. Quando storage não funciona, sobrevivem às trocas dentro da página, sem promessa de persistir após encerrá-la. Não são enviados ao servidor.
- Silenciar é preferência local por conta e conversa; inclui só mensagens/tlim, preserva não lidas e não muda o toque de chamada. Sem storage, vale durante a página atual.

## Revisão e segurança

Revisão independente dos itens 1–6 sem bloqueios no resultado final. No item 3, a revisão confirmou a necessidade de permitir retry após um submit explícito em manual; teste vermelho e correção foram feitos antes do commit.

Revisão diferencial do desktop: a única ampliação de capacidade é abrir URLs web no navegador externo. `desktop/external-links.cjs:3` mantém whitelist http/https e recusa credenciais, e `desktop/main.cjs:111` exige página atual confiável. Não foram relaxados sandbox, contextIsolation, webSecurity, validação de IPC, bloqueio de navegação ou webviews. Protocolos file/data/javascript e página não confiável estão nos testes. Nenhum innerHTML novo foi introduzido.

`test/desktop-network-guard.cjs` substitui apenas dependências nos testes Electron: private-network não pode chamar Tailscale, e installUpdater não lê a PEM. O comportamento dos validadores de atualização continua coberto pela suíte com chaves efêmeras. Um check legado de sons/login foi inicialmente executado sem a guarda e inicializou o leitor da chave pública; nenhum conteúdo foi impresso. As execuções seguintes de Electron usaram a guarda. Não houve comando de configuração ou alteração da VPN real.

Capturas de links em 1440 e 390 px e menu de conversa em 390 px foram inspecionadas em `artifacts/revisao-recursos/`. Interface mantém a paleta, tipografia e modal existentes.

## Gates finais

Executados nesta worktree com TMPDIR=/tmp: **90 testes passaram, zero falhas**, e **todos os 12 comandos terminaram com exit 0**. O registro do último item em `docs/ESTADO.md` repete os resultados. Saídas integrais em `artifacts/revisao-recursos/final-*.log`. Nenhum teste abaixo usa produção:

- `npm test` (inclui todos os novos testes node:test).
- `npm run test:browser`.
- `node test/check-message-render.mjs`.
- `node test/check-unread.mjs` (local e servidor).
- `node test/check-global-shortcuts.mjs`.
- `node test/check-sound-shortcuts.mjs`.
- `node test/check-chat-sync.mjs`.
- Novos: `node test/check-chat-links.mjs`, também `--desktop`; `node test/check-chat-drafts.mjs`; `node test/check-channel-mute.mjs`.
- Adicional: `node test/check-call-rejoin.mjs`.

Servidores dos testes criados com createRoda, mkdtemp e listen(0). Hardware físico Android, Windows e rede entre os amigos não foram certificados. Nenhuma publicação ou merge na main foi realizado.
