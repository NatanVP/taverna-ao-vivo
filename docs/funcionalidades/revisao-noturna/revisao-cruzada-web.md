# Revisão cruzada — web e servidor

27/11/2026. Diff solicitado: `d43b612...revisao-noturna -- public server test`. Ponta conferida no início e após as sondagens: **`3cdbc268c6f40858a8d986d202670c5708b7f0ca`**. Branch de recursos usada na simulação: `1f53661` (`revisao-noturna-recursos`). Código do outro trabalhador somente lido/executado em ambiente temporário, sem correção, checkout, merge ou edição naquela worktree.

Referências `public/`, `server/` e `test/` nesta revisão são da **branch revisao-noturna em 3cdbc26**, salvo menção explícita à branch de recursos. Por exemplo, `public/app.js:395` é a linha nessa ponta, não a linha da minha cópia de app.js. Scripts e logs de sondagem ficam em `artifacts/revisao-cruzada/` na worktree de recursos; o relatório é a única alteração versionada desta tarefa.

## Parecer

**Sem bloqueante confirmado de autorização ou injeção SQL. Aprovação condicional da integração:** resolver os três conflitos de app.js preservando os dois contratos e tratar explicitamente a pequena regressão de reenvio abaixo. Há dois problemas importantes residuais que **já existiam em d43b612**; não devem ser atribuídos como introduzidos pelo Codex 2. O custo do cursor também merece um ajuste pequeno antes de crescer o histórico.

| Classificação | Quantidade | Natureza |
| --- | --- | --- |
| Bloqueante | 0 | Nenhum bypass de acesso/injeção encontrado no diff |
| Importante | 2 | Corridas herdadas: close de sessão antiga e histórico anterior excluído |
| Menor | 2 | Reenvio após resseleção e piora de busca por limite do cursor |
| Integração importante | 1 | Três conflitos textuais que exigem composição manual |

Risco global: **moderado por estado assíncrono e integração**, sem regressão de segurança demonstrada. Não confundir “todos os testes passam” com ausência das quatro bordas reproduzidas.

## Método, histórico e alcance

Apliquei a skill `differential-review` solicitada, incluindo leitura de metodologia, modelo adversarial e formato de relatório. Foram examinados os **10/10 arquivos do diff** (238 linhas adicionadas, 30 removidas), seus testes e dependências diretas relevantes: `api`, `access`, `message`, `unread`, `Microphone`, `cameraBackground`, modal e comandos de música. Não fiz auditoria integral do repositório.

Consulta inicial Graphify: `query_graph({question:"refreshMessages createRoda access openSettings connect",depth:1})`. Resposta orientou os pontos de entrada, mas avisou `Grafo desatualizado (grafo a905456, HEAD d43b612)` e truncou o contexto. As conclusões usam leituras diretas e a ponta atual, não o grafo antigo.

Commits revistos, na ordem: `1648fb0` capturas; `e11368a` envio duplo; `0e3ea8a` upload; `704fbdc` reconexão; `163cc9d` teste denoise; `3ad7a54` cursor; `3cdbc26` Unicode. `git blame` mostrou que a autorização da rota e o antigo SQL vinham de `41943a8`; a query composta é de `3ad7a54`, e a conversão Unicode é de `3cdbc26`. Não foi removida uma checagem de acesso nesse trecho.

Raio de impacto levantado com `git grep`: a rota GET de mensagens é consumida em **três pontos de produção** (refresh em `public/app.js:339`, paginação em `:345`, fallback de não lidas em `public/unread.js:23`). `refreshMessages` tem três chamadas diretas (recovery, seleção e busca). O serializador `message` atende **cinco famílias de handler** (listar, criar, editar/fixar, apagar, reagir), com sete referências diretas/chamadas de serialização em `server/index.js:429`–`:468`.

## I1 — Importante, confirmado sob callback atrasado: um close da sessão antiga derruba o novo login

**Local:** `public/app.js:183`–`:196`, especialmente `:185`, `:194` e `:196`. `server/index.js:275`–`:277` fecha os sockets da sessão encerrada com código 4001. **Origem:** herdado de d43b612; o commit B2 `704fbdc` não introduziu o handler, mas sua proteção de identidade cobre só o novo `recover`, não o `onclose` que o precede.

O callback de fechamento não verifica se o socket que gerou o evento ainda é `ws`. Ele consulta e modifica a chamada, os timers e a sessão globais. Se o fechamento 4001 da sessão anterior chegar depois de um novo login, executa `showLoggedOut()` sobre a sessão nova; também fecha seu socket e encerra a chamada nova.

**Evidência:** `TMPDIR=/tmp node artifacts/revisao-cruzada/stale-close.mjs`. O teste usa WebSocket real, adia a entrega do callback de close do primeiro socket, faz logout/login e entra em chamada com o segundo socket; só então entrega o evento antigo. Saída:

```text
Close antigo após novo login/join: {
  closeCode: 4001,
  authVisible: true,
  room: null,
  rejoining: false,
  currentSocketOpen: false
}
```

Executar a mesma sondagem com `--base` substitui apenas app.js pelo conteúdo de `git show d43b612:public/app.js`, mantendo o servidor temporário. O resultado é igual: confirma problema herdado. **Limite:** a ordenação atrasada foi induzida; não medi sua frequência natural na rede/Android.

**Impacto:** logout inesperado e queda da chamada logo após reentrada; um erro da sessão anterior passa a comandar a sessão atual. A sondagem demonstra saída visual e fechamento do socket; não demonstra revogação do cookie novo no servidor, bypass de autenticação nem acesso à conta de outra pessoa.

**Correção sugerida:** capturar o socket criado em variável local e ignorar callbacks de sockets obsoletos antes de tocar em estado global. Aplicar a identidade/época também a callbacks assíncronos após awaits, não apenas ao laço de retry. Teste versionado: close 4001 atrasado de A depois do welcome/join de B deve deixar B autenticado e conectado.

## I2 — Importante, confirmado e herdado: resposta antiga de “carregar anteriores” ressuscita mensagem excluída

**Local:** `public/app.js:344`–`:347`; processamento da exclusão em `:234`. **Origem:** handler de paginação já tinha essa corrida em d43b612; B3 altera a URL, sem reconciliar os eventos dessa requisição.

`refreshMessages` registra eventos em `historyLog`, mas “carregar anteriores” aguarda uma resposta independente e a incorpora apenas pelo par canal/busca. Uma mensagem que estava no snapshot HTTP antigo, ainda não montada no DOM, pode ser apagada via WebSocket durante a espera. O delete filtra a lista atual e não deixa tombstone; a resposta atrasada insere de volta a cópia apagada.

**Evidência:** `TMPDIR=/tmp node artifacts/revisao-cruzada/probes.mjs`. Fixture com 120 mensagens, captura do snapshot dos 20 anteriores, DELETE da primeira delas, uma mensagem-barreira via socket após o DELETE, liberação da resposta antiga:

```text
Histórico atrasado: mensagem excluída reaparece no DOM= 1 existe no banco= false
```

A opção `--base` reproduz o mesmo resultado no app.js antigo. Não houve violação de `access()`: a pessoa já tinha acesso à conversa; é consistência de exclusão, não autorização.

**Impacto:** conteúdo apagado continua aparecendo até nova carga; o mesmo padrão pode sobrescrever estado antigo de edição/reação. Só a exclusão foi reproduzida nesta rodada. O teste novo de paginação cobre exclusão da âncora **antes** da próxima requisição, mas não exclusão depois de obter o snapshot e antes de aplicá-lo.

**Correção sugerida:** reconciliar eventos concorrentes também nas páginas antigas (log/tombstones por requisição e época de conversa), ou descartar a página invalidada e repetir a carga. Incluir A→B→A e refresh/reconexão enquanto a página antiga está pendente. Não basta checar novamente `current===id`.

## M1 — Menor, regressão confirmada de B5: clicar no canal atual durante o POST deixa texto enviado pronto para duplicar

**Local:** `public/app.js:327`, `:392` e `:395`. **Commits:** `e11368a` introduz geração e limpeza condicionada; `0e3ea8a` mantém/incrementa a geração em toda seleção.

`selectChannel` incrementa `composerGeneration` mesmo quando `id` já é o canal atual. O envio pendente termina, mas a guarda de geração passa a impedir a limpeza, apesar de não haver novo texto nem outra conversa. Um novo Enter após o sucesso envia a mesma mensagem de novo. Isso é diferente do duplo Enter simultâneo, corretamente serializado.

**Evidência:** segunda parte de `probes.mjs`: segurar POST em geral, clicar no botão geral, liberar, aguardar sucesso e pressionar Enter sem editar. Resultado da ponta atual versus app.js da base:

```text
# revisao-noturna / 3cdbc26
Resseleção do canal atual durante POST: texto após sucesso= "Texto para envio lento"
Mensagens após novo Enter sem edição= 2
# app.js de d43b612, mesma fixture
Resseleção do canal atual durante POST: texto após sucesso= ""
Mensagens após novo Enter sem edição= 1
```

**Impacto:** duplicação acidental numa interação comum, sem perda de dados ou bypass de acesso.

**Correção sugerida:** não tratar resseleção efetivamente idêntica como nova geração do compositor, ou usar identidade/revisão do rascunho para distinguir navegação real de repetição do botão. Preservar o teste A→B→A/textos iguais; não remover toda a guarda de geração para resolver este caso.

## M2 — Menor, custo confirmado: o predicado composto deixa de usar created como limite do índice

**Local:** `server/index.js:428`; registro de função em `:55`. **Commits:** cursor `3ad7a54`, Unicode `3cdbc26`.

A disjunção `created<? OR (created=? AND rowid<?)` preserva a semântica, mas o plano observado usa apenas `channel_id` para buscar no índice. Páginas profundas percorrem entradas mais novas que não precisam devolver. Além disso, busca sem resultado passa pelo callback JavaScript de lower para cada conteúdo. A busca linear já existia; o que mudou é a travessia do limite e o custo de atravessar JS.

**Evidência:** `node artifacts/revisao-cruzada/query-cost.mjs`, SQLite em memória com 50.000 linhas de aproximadamente 128 caracteres, mesmo índice do produto e dez amostras por página profunda:

```text
base plano: SEARCH messages USING INDEX message_channel_time (channel_id=? AND created<?)
base página profunda, 50000 registros: mediana_ms= 0.072 resultados= 100
novo plano: SEARCH messages USING INDEX message_channel_time (channel_id=?)
novo página profunda, 50000 registros: mediana_ms= 2.947 resultados= 100
Busca sem resultado: callbacks JS= 50001 ms= 67.201
```

Os tempos são desta máquina e dessa fixture; não projetar diretamente para a produção. A operação é síncrona no processo Express. Um membro autenticado pode emitir buscas custosas, mas há limite HTTP global por IP (`server/index.js:214`) e o grupo é pequeno. Não há prova de indisponibilidade real ou DoS novo em produção.

**Correção sugerida:** avaliar comparação por tupla `(created,rowid)<(?,?)` com os mesmos testes de empate/legado. A sondagem EXPLAIN dessa forma voltou a mostrar `(channel_id=? AND created<?)`. Evitar lower de conteúdo no histórico sem q; para busca real, medir carga antes de criar coluna normalizada/índice adicional. Manter SQL parametrizado e filtro antes de LIMIT.

## Integração importante — três conflitos confirmados em app.js

Comando de simulação, escrevendo apenas cópias em artifacts, sem merge de branch/índice:

```text
git show d43b612:public/app.js > artifacts/revisao-cruzada/merge-base.js
git show revisao-noturna-recursos:public/app.js > artifacts/revisao-cruzada/merge-recursos.js
git show revisao-noturna:public/app.js > artifacts/revisao-cruzada/merge-web.js
git merge-file -p merge-recursos.js merge-base.js merge-web.js
# exit 3: três regiões em conflito
```

Na execução os argumentos tinham os caminhos completos dentro de artifacts. Resultado preservado em `artifacts/revisao-cruzada/merge-simulado.js`; marcadores nas linhas 27, 337 e 406 desse arquivo.

1. **Estado global:** web `public/app.js:24` declara `submitting/composerGeneration`; recursos `public/app.js:27`–`:30` declara dono/canal do rascunho e instâncias drafts/channelMute. Preservar ambos, sem duplicar `let deliberateLogout` ou perder os helpers.
2. **Seleção de conversa:** web `:327` invalida upload e geração; recursos `:317` salva o texto da pessoa/canal anterior e restaura o próximo. Preservar o salvamento antes de substituir o texto, e preservar a invalidação B6. Contemplar a resseleção idêntica de M1, sem pular a inicialização da primeira conversa.
3. **Envio:** web `:390`–`:396` traz serialização, snapshot de canal/anexo e guarda de geração; recursos `:381`–`:388` traz snapshot de pessoa, `saveDraft()` e `drafts.sent(owner,channel,content)`. Preservar todos. A confirmação do rascunho enviado deve tratar a pessoa/conversa original mesmo que o usuário tenha navegado; já a limpeza do DOM/anexo precisa da identidade/geração atual. Escolher o bloco de um lado inteiro perde uma das garantias.

Links em `messageText`, silêncio após não lidas, controller W3 em `updateCall` e limpeza de rascunho no logout não geraram conflito textual nessa simulação. Isso não garante ausência de conflito semântico: preservar imports e nomes que o trecho resolvido usa.

**Validação pós-resolução necessária:** ambos os grupos de testes, especialmente `check-message-submit`, `check-upload-navigation`, `check-chat-drafts`, `check-chat-sync`, `check-history-pagination`, `check-unread` e `check-channel-mute`, além de teste do caso M1. Não executei uma versão mesclada: a tarefa é revisão somente de leitura, e a simulação deliberadamente preservou os conflitos.

## Segurança e compatibilidade conferidas

| Área | Evidência e conclusão |
| --- | --- |
| Autenticação e acesso | `server/index.js:272` aplica requireUser; `:418`–`:419` chama access antes de ler cursor/mensagens. `access` em `:123`–`:126` usa id parametrizado e membros do canal. Cursor não é autorização |
| Injeção | Em `:428`, canal, datas, sequência e q são parâmetros `?`. Cursor só aceita dois inteiros seguros (`:424`–`:426`); não entra como fragmento SQL. Teste de busca com `' OR 1=1 --` retorna vazio |
| Ordenação/cursor | Tupla created/rowid desempata; boundary independe da sobrevivência da mensagem-âncora. Teste passa com 205 empatadas, âncora apagada, cursores inválidos e DM inacessível. Não achei quebra de autorização por cursor de outro canal |
| Novo cliente × servidor antigo | Cliente só manda cursor se `historyCursor` vier (`public/app.js:345`); sem campo usa before. Formato continua array. Teste browser cobre remoção do campo, não um servidor antigo binário independente. Continuam as limitações antigas de empate e Unicode enquanto o servidor for antigo |
| Cliente antigo × servidor novo | before sem cursor mantém exclusão estrita por data: sequence=0 e rowid positivo (`server/index.js:421`, `:428`). Campo JSON extra é ignorável. A velha perda de empates do cliente antigo continua; não é regressão nem paridade automática |
| Unicode | `roda_lower` usa String.toLowerCase, igual ao filtro de texto do cliente (`public/app.js:356`). Não remove acentos nem promete equivalência por locale/normalização. Filtro ocorre antes de LIMIT, com testes de caixa acentuada, grego e İ |
| Persistência | Não há alteração de esquema para cursor/lower. A função é registrada em cada conexão de createRoda; precisa reiniciar servidor para entregá-la. Cliente novo mantém fallback antes disso |
| Capturas B1 | Guardas opening e generation impedem aquisições paralelas e resultados de página abandonada. Mic fechada ao cancelar/falhar; câmera raw guardada em pending e output liberado se stale (`public/app.js:548`, `:565`–`:571`, `:591`, `:613`–`:619`). Testes confirmam tracks terminadas, enumeração tardia e falha no worklet |
| Timers/efeitos | Medidor de microfone é limpo em stop (`:548`); callback cancelado não cria novo medidor. CameraBackground tem seu próprio cleanup e timeout (`public/call-background.js:10`–`:31`). Não demonstrei stream permanente vazando após a correção. O teste B1 não atrasa init real de fundo nem comprova término de worker em todos os modelos |
| Reconexão B2 | Retry HTTP e espera de welcome têm identidade local e removem listeners message/close (`public/app.js:197`–`:213`). Check cobre falhas 503, upgrade atrasado e só um socket aberto. Não cobre I1; HTTP/handshake que nunca terminam também não foram exercitados |
| Envio B5 | Guarda submitting é sincrônica antes do primeiro await e liberada em finally; snapshot impede envio ao canal errado. Tests cobrem Enter repetido, falha 503 e texto igual em outra conversa. Falta caso M1 |
| Upload B6 | Nova seleção incrementa attachmentUpload e solta uploadPending; resposta antiga não pode substituir novo anexo (`public/app.js:327`, `:406`–`:411`). Check cobre A→B→A e novo anexo |
| Denoise teste | `test/check-denoise-call.mjs:63`–`:78` passa a verificar estado mute/deafen da ponte e identidade das tracks, em vez de exigir contagem de mensagens imutável. Mantém deduplicação de payload idêntico. É alinhamento do contrato, não relaxamento para esconder captura extra |

## Execuções e limitações

Todos os servidores usados foram `createRoda({dataDir:mkdtempSync(...),requireInvite:false})`, porta `listen(0)`. Sondagens SQL usaram apenas `DatabaseSync(':memory:')`. Cwd de execução e saídas de artifacts foram a worktree **revisao-recursos**. Não rodei Electron, Tailscale, ferramentas de rede, produção, Gradle ou publicação. Nenhum arquivo proibido foi lido.

Comando da suíte Node da ponta revisada, iniciado a partir da minha worktree:

```text
TMPDIR=/tmp node --test ~/Projetos/roda/.alethe/worktrees/revisao-noturna/test/*.test.js
ℹ tests 81
ℹ pass 81
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ duration_ms 5069.605142
```

Também executados pelo caminho absoluto dos scripts da branch revisada, todos **exit 0**:

```text
check-history-pagination: exit 0
check-message-submit: exit 0
check-upload-navigation: exit 0
check-settings-capture-lifecycle: exit 0
check-reconnect-history: exit 0
check-denoise-call: exit 0
```

Logs: `artifacts/revisao-cruzada/target-all-unit.log`, nomes dos checks acima, `probes.log`, `probes-base.log`, `stale-close.log`, `stale-close-base.log`, `query-cost.log`. As falhas de produto I1/I2/M1 são saídas esperadas das sondagens de diagnóstico, não falhas desses checks oficiais. Números de performance não são benchmark de produção. Sem certificação de hardware real ou do código após o merge.

Verificação da worktree do relatório: `TMPDIR=/tmp npm test` terminou com 90 testes aprovados, zero falhas, exit 0 (`artifacts/revisao-cruzada/own-unit.log`). A ponta revisada permaneceu 3cdbc26 ao concluir. Apenas este relatório é incluído no commit solicitado; os scripts de sondagem permanecem em artifacts.
