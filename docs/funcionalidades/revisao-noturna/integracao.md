# Integração noturna

Worktree revisao-integrada; nenhum desktop alterado, publicação ou reinício de produção. Testes usam createRoda com mkdtemp e listen(0).

## Etapa 1

Merge de revisao-noturna em 796709d: preservados serialização/geração do compositor, owner/canal dos rascunhos e invalidação de upload em navegação/logout. Nova revisão de rascunho distingue edição idêntica: teste vermelho recebeu null no storage, verde após correção, com/sem A→B→A. A primeira bateria detectou perda de invalidação na resolução; corrigida e bateria integral repetida: 19 comandos, todos exit 0, npm test 92/92, browser/calls e checks pedidos. Logs artifacts/revisao-integrada/merge-verificado-*.log. Revisão independente confirmou upload corrigido; caso A→B→A sem edição será tratado junto de M1 no commit seguinte. Nenhum desktop alterado.

## Etapa 2

M1: conclusão limpa o texto apenas quando a revisão enviada ainda é atual, mesmo após resseleção/A→B→A sem editar; a geração continua protegendo anexos. Teste check-message-reselect vermelho antes (texto enviado persistia), verde depois e reload vazio. check-draft-identical, message-submit, chat-drafts, npm test 92/92 e test:browser passaram. Revisão independente sem bloqueios.

## Etapa 3

I1: cada connect captura identidade do socket; onopen/onclose/onmessage e cargas assíncronas ignoram conexão anterior. Teste check-stale-socket vermelho antes (close4001 antigo mostrou login e encerrou chamada nova), verde após correção, também open/message antigos ignorados. check-reconnect-history, check-call-rejoin, npm test 92/92 e test:browser passaram. Revisão independente sem bloqueios; sem novos timers.

## Etapa 4

I2: eventos WS registrados antes de awaits; páginas antigas reconciliam edições/exclusões e são descartadas após nova época, conta, conversa ou conexão. Logs liberados no finally e invalidados por refresh. Teste check-older-reconciliation vermelho antes (older-0 apagada reaparecia), verde depois com edição e A→B→A. Paginação, chat-sync, reconexão, npm test 92/92 e test:browser passaram. Revisão independente sem bloqueios.

## Etapa 5

M2: SQL usa (created,rowid)<(?,?) com parâmetros vinculados e filtro de canal preservado. Teste history-query-plan vermelho antes mostrou índice só channel_id; verde depois mostrou channel_id e created. Benchmark da SQL real da rota, 50 mil registros e página before=500: mediana 3,095 ms antes → 0,133 ms depois, 100 resultados em ambos (fixture local, não produção). Histórico empatado, exclusão de âncora, Unicode, cursor inválido, DM inacessível e before legado verdes. Revisão independente sem bloqueios. Gates finais completos: 22 comandos, todos exit 0; npm test 93/93, test:browser, test:calls e todos os checks pedidos mais regressões novas. Uma execução final anterior foi interrompida com143; a rodada final-verificado foi concluída integralmente. Desktop não alterado; sem publicação/reinício.

## Evidências finais e entrega

- Integração: `5f92514`, pais recursos e `796709d` (revisao-noturna).
- M1: `6c69bba`; I1: `90c5927`; I2: `9981a03`. Este commit fecha M2.
- Vermelhos: `merge-red.log` (storage null em vez de nova edição idêntica), `M1-red.log` (texto enviado no campo), `I1-red.log` (nova sessão derrubada), `I2-red.log` (mensagem excluída reaparece), `M2-red.log` (created não usado como limite de índice).
- Medidas: `M2-before.log` e `M2-after.log`, geradas por `TMPDIR=/tmp node test/benchmark-history.mjs`. EXPLAIN passou de `(channel_id=?)` a `(channel_id=? AND created<?)`; a latência não é um limiar fixo de teste.
- Logs em `artifacts/revisao-integrada/`. A rodada de integração `merge-verificado` concluiu 19 comandos verdes; `final-verificado` concluiu os 22 abaixo.

```text
npm test: 93 testes, 93 passaram, 0 falhas, exit 0
npm run test:browser: exit 0
npm run test:calls: exit 0
check-settings-capture-lifecycle: exit 0
check-message-submit: exit 0
check-upload-navigation: exit 0
check-reconnect-history: exit 0
check-history-pagination: exit 0
check-denoise-call: exit 0
check-chat-links: exit 0
check-chat-drafts: exit 0
check-channel-mute: exit 0
check-global-shortcuts: exit 0
check-sound-shortcuts: exit 0
check-chat-sync: exit 0
check-unread: exit 0
check-message-render: exit 0
check-draft-identical: exit 0
check-message-reselect: exit 0
check-stale-socket: exit 0
check-older-reconciliation: exit 0
check-chat-links --desktop: exit 0
```

Revisão diferencial de M2: `server/index.js:419` mantém access antes da leitura; `:424`–`:426` conserva validação dos inteiros; `:428` mantém parâmetros preparados, ORDER BY e LIMIT. Nenhuma migração de dados/coluna, novo endpoint ou dependência. Cliente sem historyCursor continua usando before; servidor antigo continua sendo aceito pelo cliente, com limitações de empate já documentadas. A busca Unicode continua linear quando não há correspondência; M2 otimiza a fronteira da página, não cria índice textual.

Pendências de entrega: esta branch não foi integrada à main nem publicada. Alterações de servidor exigem reinício autorizado; correções de popup/retry em desktop pertencem à worktree do Codex 2 e não foram incluídas aqui. O teste Electron usa rede/updater/shell isolados. Android e Windows físicos, roteamento de áudio e navegador padrão real não foram certificados.
