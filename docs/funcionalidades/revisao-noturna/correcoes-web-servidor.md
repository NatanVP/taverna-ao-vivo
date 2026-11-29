# Correções web e servidor — revisão noturna

27/11/2026. Worktree exclusiva: `~/Projetos/roda/.alethe/worktrees/revisao-noturna`, branch `revisao-noturna`. Base `33d5575`. Sete commits, um por achado, sem merge na main, publicação ou reinício da produção. O diff final limita código de produção a `public/app.js` e `server/index.js`; T1 muda somente teste.

## Alterações e provas de TDD

Todos os comandos abaixo foram executados com `TMPDIR=/tmp`. Os testes Playwright usam servidor isolado com `createRoda({dataDir: mkdtempSync(...)})`, `listen(0)` e encerramento em `finally`.

| Achado | Commit (mensagem) | Teste versionado | Vermelho observado antes da correção |
| --- | --- | --- | --- |
| B1 | Chamada: encerrar capturas das configurações | `node test/check-settings-capture-lifecycle.mjs` | tracks ativos após fechar microfone/câmera; falha do worklet mantém captura; complemento da revisão: enumeração atrasada monta controles das duas páginas antigas |
| B5 | Chat: impedir envio duplicado pelo Enter | `node test/check-message-submit.mjs` | `Expected: 1 / Received: 2` mensagens após dois Enter |
| B6 | Chat: descartar upload ao trocar de conversa | `node test/check-upload-navigation.mjs` | prévia `antigo.txt` visível após A→B→A, quando deveria estar oculta |
| B2 | Chat: recuperar histórico após falha na reconexão | `node test/check-reconnect-history.mjs` | mensagem offline: `Expected: 1 / Received: 0` após voltar a Conectado; complemento da revisão: consulta de histórico antes de welcome |
| T1 | Chamada: alinhar teste de denoise à ponte Android | `node test/check-denoise-call.mjs` | teste anterior: `Expected: 3 / Received: 4`; teste novo com mutação removendo dedup: `Expected: 6 / Received: 7` |
| B3 | Chat: paginar mensagens com horários empatados | `node --test test/message-history.test.js`; `node test/check-history-pagination.mjs` | cursor ausente; UI `Expected: 200 / Received: 100` |
| B4 | Chat: buscar mensagens com caixa Unicode | `node --test test/message-search.test.js` | busca `árvore`: `0 !== 100` apesar das mensagens existentes |

Logs vermelhos completos: `artifacts/revisao-noturna/{B1,B5,B6,B2,T1,B3,B4}-red.log`, `B1-enumeration-red.log`, `B2-welcome-red.log`, `B3-browser-red.log` e `T1-dedup-red.log`. Correspondentes verdes preservados na mesma pasta. A mutação de T1 foi aplicada temporariamente **nesta worktree**, restaurada em `finally`; `public/android-call.js` não aparece no diff final.

### Comportamento resultante

- **B1 — alta, confirmado e corrigido:** `public/app.js:547` e `:590` serializam a abertura, invalidam gerações na saída, liberam recursos locais na falha e descartam enumeração tardia mesmo com `#modal-content` reutilizado. Teste cobre cliques concorrentes, fechamento durante/depois da aquisição, falha de inicialização e troca de aba durante enumeração. Todos os tracks ficam encerrados. Não foi alegada transmissão das capturas vazadas.
- **B5 — média, confirmado e corrigido:** `public/app.js:391` bloqueia reentrada antes do primeiro await, captura canal/anexo/geração e preserva rascunho de outra navegação. Teste cobre persistência única, repetição após erro e texto igual no novo canal.
- **B6 — média, confirmado e corrigido:** `public/app.js:327` invalida upload e remove bloqueio ao navegar; o `finally` antigo não altera a geração nova. Teste cobre A→B→A, envio no outro canal e anexo novo.
- **B2 — média, confirmado e corrigido:** `public/app.js:197` repete recuperação de `/me` e histórico; aguarda welcome do socket novo, reutiliza socket aberto e descarta resposta de socket substituído/logout. Teste injeta falha em cada etapa, atrasa handshake real, recupera mensagens uma vez e verifica um único socket aberto.
- **T1 — baixa, falha de teste corrigida:** teste verifica payload `active`, `microphone`, `muted`, `deafened` e identidade dos tracks. Selecionar novamente a mesma sala executa uma atualização idêntica real da ponte; a contagem não pode crescer. Mudo continua notificando o estado conforme contrato atual, sem encerrar captura. Nenhuma mudança permanente na ponte.
- **B3 — média, confirmado e corrigido:** `server/index.js:177` inclui `historyCursor` por mensagem; `:418` aceita cursor `(created,rowid)` e mantém a mesma ordenação, array e parâmetro `before`. Validação rejeita cursor malformado/fora da faixa; controle de acesso continua antes da consulta. A fronteira funciona mesmo se a mensagem âncora for apagada.
- **B4 — média, confirmado e corrigido:** `server/index.js:55` registra função SQLite determinística `roda_lower` via JS `toLowerCase`; `:428` aplica antes do LIMIT. Sem migração, índice novo ou dependência. Testes incluem português, grego, I turco com ponto, ASCII, paginação de 106 resultados, 110 mensagens recentes sem correspondência e literal semelhante a SQL. Acentos continuam significativos.

## Compatibilidade de implantação

Novo cliente consulta cursor somente quando o servidor o fornece (`public/app.js:345`) e continua enviando `before`. O teste de navegador retira `historyCursor` das respostas para simular servidor antigo e confirma paginação normal de 120 mensagens. Servidor novo continua aceitando chamadas antigas só com `before` e retornando array, acrescido de campo ignorável por clientes antigos. O novo cursor usa parâmetros SQL, não concede acesso ao canal e não depende de consultar a âncora apagada.

Com servidor antigo, o cliente conserva o funcionamento anterior; corrigir empates e busca Unicode no servidor só terá efeito depois de uma implantação autorizada. **Esta tarefa não implantou nada.**

## Validação por achado

Após cada correção: `npm test` e o check específico. B1 também `check-settings-window`; B5/B6/B3 também `check-chat-sync`; B2 também `check-call-rejoin`; T1 também `android-call-bridge`. Unitários passaram de 79 para 80 com B3 e 81 com B4. Registros por etapa em `artifacts/revisao-noturna/*-unit.log` e checks associados; detalhes também em `docs/ESTADO.md`.

## Gates finais sobre o código corrigido

Todos passaram, sem bloqueio de sandbox/navegador/rede local:

| Comando | Código | Duração (s) | Saída completa |
| --- | ---: | ---: | --- |
| `npm test` | 0 | 4.96 | `artifacts/revisao-noturna/final-00.log` |
| `npm run test:browser` | 0 | 5.17 | `artifacts/revisao-noturna/final-01.log` |
| `npm run test:calls` | 0 | 8.54 | `artifacts/revisao-noturna/final-02.log` |
| `node test/check-chat-sync.mjs` | 0 | 10.29 | `artifacts/revisao-noturna/final-03.log` |
| `node test/check-unread.mjs` | 0 | 18.68 | `artifacts/revisao-noturna/final-04.log` |
| `node test/check-call-rejoin.mjs` | 0 | 18.01 | `artifacts/revisao-noturna/final-05.log` |
| `node test/check-settings-capture-lifecycle.mjs` | 0 | 2.83 | `artifacts/revisao-noturna/final-06.log` |
| `node test/check-message-submit.mjs` | 0 | 1.19 | `artifacts/revisao-noturna/final-07.log` |
| `node test/check-upload-navigation.mjs` | 0 | 1.36 | `artifacts/revisao-noturna/final-08.log` |
| `node test/check-reconnect-history.mjs` | 0 | 19.67 | `artifacts/revisao-noturna/final-09.log` |
| `node test/check-history-pagination.mjs` | 0 | 3.05 | `artifacts/revisao-noturna/final-10.log` |
| `node test/check-denoise-call.mjs` | 0 | 4.24 | `artifacts/revisao-noturna/final-11.log` |

Trechos reais da última execução:

```text
npm test: tests 81 / pass 81 / fail 0
check-settings-capture-lifecycle: PASS: prévias de microfone/câmera serializadas; fechar/cancelar/falhar libera todas as capturas.
check-message-submit: PASS: Enter serializado, falha permite repetir, resposta antiga preserva rascunho do novo canal.
check-upload-navigation: PASS: upload descartado ao navegar, nova conversa desbloqueada e novo anexo preservado.
check-reconnect-history: PASS: falhas HTTP e handshake atrasado recuperam mensagens após welcome, sem socket duplicado.
check-history-pagination: PASS: 205 mensagens empatadas sem perda e fallback para servidor sem cursor.
check-denoise-call: errors: [] / androidDeviceTested: false
```

A primeira rodada de gates, antes de concluir a revisão, passou 11/12 e falhou no novo caso de enumeração tardia de B1. Foi corrigido e a rodada inteira repetida; primeira rodada em `artifacts/revisao-noturna/gates-antes-revisao/`, sem classificar a falha como ambiente. Uma rodada intermediária passou 12/12 antes de incluir o caso de handshake atrasado; seus logs estão em `gates-antes-welcome/`. A tabela acima é a repetição final após ambas as revisões.

## Revisão diferencial e independente

**Recomendação:** aprovar para integração/revisão da branch, condicionando implantação à autorização separada. Risco das mudanças: médio (estado assíncrono e histórico), com testes de regressão. Achados residuais confirmados na revisão final: **0 críticos, 0 altos, 0 médios, 0 baixos**. Sem medição percentual de cobertura; não se trata de auditoria de todo o projeto.

**Escopo:** dois arquivos de produção e oito arquivos de teste (sete novos e um atualizado), mais plano/estado/documentação. Comparação de `33d5575..HEAD`, leitura de funções e dependências diretas, git blame do histórico e análise de cenários de acesso/cancelamento. Graphify consultado e aviso de grafo desatualizado respeitado; linhas conferidas no código da worktree.

**Alcance:** `message()` tem sete referências de chamada em histórico/criação/edição/exclusão/reação. Seu campo opcional aparece também nos eventos WS, evitando que uma edição/reação remova o cursor da primeira mensagem. `roda_lower` é usado na consulta de histórico (um consumidor SQL). Sem alterações em autenticação, criptografia, atualizadores, IPC ou transporte WebRTC.

**Segurança:** `access` continua antes de interpretar o cursor/consultar histórico. SQL continua parametrizado; cursor de DM inacessível retorna 404 e cursor inválido em canal acessível retorna 400. Host, Origin, X-Roda-Request, sessão e identificação do remetente não foram alterados; testes de servidor seguem verdes. Nenhuma verificação de segurança foi removida no diff ou no blame examinado. Arquivos e DOM continuam nos caminhos já existentes, sem introdução de HTML interpolado.

A revisão independente encontrou três pontos: enumeração tardia de B1 (alta), prova de dedup de T1 que não exercitava `update` (baixa) e consulta de histórico antes de welcome em B2 (média). Todos foram reproduzidos/corrigidos e incorporados aos commits dos respectivos achados; os revisores confirmaram os deltas. A prova de mutação demonstrou que o teste agora falha se a deduplicação for removida. Um revisor inicial foi interrompido por limite de uso; revisão posterior prosseguiu após renovação. Revisores não executaram gates; os comandos acima foram executados pelo implementador.

## Fora do escopo e limites

- S1, localização de erros nativos, permanece **suspeita**, sem correção: a ordem autorizada cobre B1/B5/B6/B2/T1/B3/B4; não foi confirmada nesta entrega.
- Sem produção, publicação, merge na main ou configuração de rede. B3/B4 requerem servidor novo em implantação futura autorizada.
- Câmera/microfone/tela dos checks são sintéticos. Android físico, Windows real, políticas de segundo plano, fidelidade acústica e notificação nativa não foram validados.
- Não houve benchmark de histórico volumoso; o case folding Unicode roda por linha na consulta e foi verificado funcionalmente, sem migração de banco.

Plano específico concluído em `docs/superpowers/plans/2026-11-27-correcoes-web-servidor.md`. Hashes finais: executar `git log --reverse --oneline 33d5575..HEAD` na branch. Artefatos são ignorados pelo Git; preservar a pasta para consultar saídas integrais.
