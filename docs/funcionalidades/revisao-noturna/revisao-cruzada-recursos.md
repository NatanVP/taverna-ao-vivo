# Revisão cruzada — recursos da revisão noturna

27/11/2026. Skill aplicada: `differential-review` 1.1.4. Comparação solicitada: `git -C ~/Projetos/roda diff d43b612...revisao-noturna-recursos`.

Snapshot revisado: **`1f53661a017b4aa17454d9909f4bddb5c86f1288`**, seis commits de recursos, worktree `revisao-recursos`, limpa durante o exame. Nossa branch para a análise de integração: **`3cdbc268c6f40858a8d986d202670c5708b7f0ca`**, worktree `revisao-noturna`. As referências de linhas abaixo são da worktree **revisao-recursos**, salvo indicação explícita da nossa branch.

**Conclusão:** nenhum bloqueante confirmado de XSS, protocolo perigoso ou credenciais encaminhadas ao shell. Há **um achado importante confirmado**, sobre a autoria dos popups encaminhados ao navegador externo, e **um menor confirmado**, sobre retry com storage indisponível. O merge tem **três conflitos textuais confirmados em `public/app.js`**, com risco importante de perder correções já testadas. Recomendo tratar a fronteira de popup antes de entregar o desktop novo e resolver o compositor combinando as duas implementações.

## Método e limites

- Regras de `.claude/CLAUDE.md` relidas. Graphify consultado antes da leitura ampla; grafo avisou revisão `a905456` desatualizada contra HEAD `d43b612`. Referências conferidas no código atual.
- Triage de 23 arquivos: nove de produção, onze de teste e três documentos. Leitura do diff completo de produção e dos testes alterados; dependências diretas de Electron/preload, notificações, player, armazenamento e chamada. Sem auditoria geral dos módulos inalterados.
- Fronteiras prioritárias: texto de membro do grupo → DOM; frame web externo → `shell.openExternal`; renderer → IPC de atalhos; conta/conversa → localStorage; launcher destruído/recriado → retry.
- Histórico: `git blame d43b612 -L 107,111 -- desktop/main.cjs` confirma que o baseline negava **todos** os popups desde `41943a8`; a ampliação de capacidade aparece em `af06f51`. Sandbox, contextIsolation e bloqueios de navegação não foram removidos.
- Código do outro agente e da nossa aplicação não foi alterado. Sondagens e saídas em `artifacts/revisao-cruzada-recursos/`, somente na nossa worktree. Não houve acesso a `.env`, `data/`, PEM, produção ou Tailscale.
- Electron executado com userData temporário e `test/desktop-network-guard.cjs` da branch revisada: VPN e atualizador substituídos antes da inicialização. `shell.openExternal` substituído por coletor, sem abrir navegador real. Servidor exclusivamente `createRoda({dataDir: mkdtempSync(...)})` + `listen(0)` e fechado em `finally`.
- A origem YouTube da sondagem foi respondida por `route.fulfill`, antes de tráfego externo. Não foi contatado o YouTube; o teste simula código de terceiro em origem já permitida pela CSP. Isso não afirma que o YouTube real esteja comprometido ou execute hoje o comportamento da sondagem.

## Achados

### R1 — Importante: popup de subframe externo chega ao shell, inclusive sem gesto

**Estado: confirmado no Electron isolado.** Arquivos: `desktop/main.cjs:111`, `desktop/external-links.cjs:3`; contexto em `desktop/main.cjs:26`–`:27`, `server/index.js:202` e `public/music.js:7`.

O `allowed` do novo handler usa a URL da **página principal**: `trusted(window.webContents.getURL())`. Não verifica qual frame iniciou o popup nem exige gesto. Assim, uma página principal legítima autoriza também pedidos feitos por iframe de outra origem. A CSP já permite frames `https://www.youtube.com`, usados pelo player; portanto não se pode assumir que todo JavaScript dentro do webContents é da origem do servidor.

**Reprodução/evidência:** `TMPDIR=/tmp node artifacts/revisao-cruzada-recursos/probe-electron-frame.mjs`. A sondagem carrega um iframe simulado de origem permitida; seu script chama `window.open` durante a carga e, depois, por botão. Saída real em `frame.log`/`frame-report.json`:

```json
{
  "withoutGesture": ["https://example.org/abertura-sem-gesto"],
  "external": [
    "https://example.org/abertura-sem-gesto",
    "https://example.org/abertura-do-frame"
  ],
  "electronWindows": 1
}
```

A janela principal continuou em `http://127.0.0.1:<porta temporária>`; não houve popup Electron. O encaminhamento ao shell ocorreu apesar de o iniciador ser externo e de a primeira abertura não ter gesto.

**Impacto/modelo:** script de terceiro executado em frame permitido ganha a capacidade de abrir URLs no navegador do sistema, podendo causar abas/janelas não solicitadas ou encaminhar a página de phishing. O conteúdo de uma mensagem de chat, sozinho, não executa esse script. Não há prova de RCE, abertura de `file:`, JavaScript ou perda de credenciais; a whitelist HTTP/HTTPS continua funcionando. Este não é um bypass dos IPC existentes — é uma nova capacidade sem a validação de frame que os IPC já têm.

**Correção sugerida:** manter o handler genérico de popups em `deny` e encaminhar cliques de links do chat por uma ponte estreita, cujo main valide `event.sender`, `event.senderFrame === webContents.mainFrame`, origem e URL HTTP/HTTPS sem credenciais, como `fromPage` já faz. Alternativamente, comprovar uma forma de validar o frame iniciador e a intenção do usuário no fluxo de popup, sem inferi-los pela URL principal nem confiar somente no `referrer` (os links usam `noreferrer`). Manter `will-navigate`, `will-redirect` e sandbox inalterados.

**Teste que falta:** iframe permitido tentando abrir link com e sem gesto deve produzir zero chamadas ao shell; clique em âncora válida da página principal deve produzir exatamente uma, com a janela principal na mesma origem. `test/desktop-external-links.test.js:3` testa só o helper com `allowed` já calculado; não pega a origem errada desse booleano.

### R2 — Menor: retry não sobrevive ao reload de falha sem sessionStorage

**Estado: confirmado com ponte/relógio isolados; não reproduzido com pane real de storage no Electron.** Arquivos: `desktop/connect.js:9`–`:10`, `:51`; recarga real no main em `desktop/main.cjs:168`. Introduzido pelo fluxo de `60b746c`.

`remember()` ignora falhas de escrita. Na mesma página, `pending` ainda permite retentar; porém uma falha de `loadURL` faz o main recarregar o launcher com `failed=1`. A nova página só retoma retry se conseguir restaurar `pending` do storage. Com storage bloqueado/quota excedida, fica sem `pending`; `autoOpened` já é true por `failed`, então o polling também não volta a conectar.

**Reprodução/evidência:** `node artifacts/revisao-cruzada-recursos/probe-retry-storage.mjs`, que executa o `desktop/connect.js` real em VM, com a ponte simulada, sem rede ou VPN:

```text
página inicial, storage indisponível: connectCalls=1, retryTimers=1, vpnCalls=0
página ?failed=1 após reload:          connectCalls=0, retryTimers=0, vpnCalls=0
```

**Impacto:** nesse ambiente, o usuário continua precisando clicar Entrar quando o servidor voltar. É limitação da recuperação, não laço infinito de CPU nem reabertura da VPN.

**Correção sugerida:** manter intenção/URL/backoff também no main, em memória por janela, e disponibilizar estado opcional ao novo launcher; ou outro mecanismo que atravesse `loadFile` sem depender exclusivamente do storage do renderer. Preservar a regra de que `manual=1` não inicia nem VPN nem conexão automaticamente.

**Teste que falta:** simular escrita negada antes de `connect`, recriar o launcher com `failed=1`, reabilitar o servidor e confirmar retry sem gesto e sem chamar `connectNetwork`. Os testes existentes usam storage funcional ao simular reload.

## Pontos examinados sem achado novo confirmado

### Links, protocolos e DOM

`public/message-links.js:4`–`:11` separa texto e âncoras com `createTextNode`/`textContent`. A regex só seleciona candidatos HTTP/HTTPS; `new URL` valida a URL, a whitelist valida protocolo e `username`/`password` precisam estar vazios. `javascript:`, `data:` e `file:` não viram destinos clicáveis por esse caminho. Mesmo que haja uma substring HTTP dentro de texto de outro esquema, o destino da âncora gerada continua HTTP/HTTPS, não o esquema exterior.

`target=_blank` e `rel=noopener noreferrer` estão presentes. Pontuação removida da URL volta como nó de texto. Não foi introduzido `innerHTML` nem interpretação de conteúdo do usuário como markup. A sondagem adicional do helper confirmou que `javascript:`, `data:`, `file:` e credenciais literais/codificadas não chegaram ao shell; apenas `https://example.org/` e `http://example.org/` foram encaminhados.

`desktop/external-links.cjs:3` repete a validação da URL no main. O handler sempre retorna `{action:'deny'}`; `desktop/main.cjs:112`–`:114` mantém bloqueios de navegação, redirecionamento e webview. `desktop/main.cjs:107` mantém sandbox, contextIsolation, webSecurity e ausência de nodeIntegration. R1 é sobre a autoria do pedido, não sobre esses bloqueios.

### Retry, manual e VPN

O timer em `desktop/connect.js:14` tem backoff de 2,5 s até 30 s. As tentativas podem continuar indefinidamente enquanto a intenção existir, mas não há laço apertado; `busy` impede tentativas concorrentes na mesma página. Editar o campo limpa intenção/timer (`:16`). `manual=1` limpa estado salvo e bloqueia automação até submit explícito. `failed=1` não chama VPN; `connectNetwork` só permanece na inicialização normal com estado Stopped e no botão explícito. Não executei esses comandos reais de rede.

### Atalhos, saída e reconexão

`public/shortcuts.js:68`–`:97` tem guarda `active`, revogação por lista vazia e número de revisão para descartar respostas antigas. O callback de disparo também verifica atividade e modo de gravação. `public/app.js:690` sincroniza com `call.room`; `Call.leave` limpa a sala antes do callback `changed`, tanto na saída quanto na queda de socket. Ao reentrar, `joined` restabelece a sala e a sincronização. `desktop/main.cjs:121`–`:130` mantém `fromPage`, valida lista e substitui registros de forma síncrona; navegação principal também revoga tudo em `:108`.

Não confirmei corrida que deixe som executando depois de logout. O teste unitário de lifecycle passou; a nova revisão de promessa protege o estado local, e o main atual não tem await entre unregister/register. Não foi executado nesta revisão teste de competição real no sistema operacional nem cadastro global durante reconexão no Electron.

### Rascunhos, contas e storage cheio

`public/chat-drafts.js:3`–`:6` e `public/channel-mute.js:3`–`:5` usam chaves com usuário e canal codificados, Map e conjunto de valores sujos por chave. Nenhuma preferência de uma conta é lida pela chave de outra. Falha de escrita/leitura conserva fallback em memória **na página atual**, inclusive quando o storage ainda devolve texto antigo. Isso não promete persistência após encerrar a página, conforme o relatório da implementação.

`public/app.js:29` usa o proprietário do rascunho, não o `me` possivelmente já trocado; `closeDraft` salva e limpa os marcadores no logout (`:263`); `selectChannel` restaura pelo novo `me.id` (`:317`); conclusão de POST captura `owner`/canal e confere a conta antes de alterar o campo (`:382`–`:387`). Testes de helpers cobrem contas diferentes, canais e quota. Não encontrei vazamento entre contas no fluxo revisado. É isolamento de UI/chaves, não criptografia contra alguém com acesso ao perfil local/DevTools.

O filtro de silêncio vem depois da atualização de não lidas e conserva DND (`public/app.js:73`). `public/notify.js:24` preserva `silent` no payload Android, mas não corrige sozinho o APK antigo; essa limitação está declarada em `recursos-entrega.md` e não foi apresentada como validação em aparelho.

## Integração com nossas correções: conflitos confirmados

Comando de simulação, com três snapshots em **artifacts da nossa worktree** e sem merge/index/checkout:

```text
git merge-file -p app-nossa.js app-base.js app-recursos.js
código: 3
Hunks em conflito: 3
```

Base de conteúdo: `d43b612:public/app.js`; lados: nossa HEAD `3cdbc26` e recursos `1f53661`. Evidência completa em `artifacts/revisao-cruzada-recursos/app-conflitos.js`. Isso confirma os conflitos; não confirma um bug numa integração que ainda não foi feita.

| Local em recursos / nossa branch | Combinação necessária |
| --- | --- |
| `public/app.js:27` / nossa `:24` | Manter `submitting` e `composerGeneration`, **e** `draftUser`, `draftChannel`, `drafts`, `channelMute`, `saveDraft`, `closeDraft`. Escolher só um lado pode deixar referências sem declaração ou perder B5. |
| `public/app.js:316`–`:318` / nossa `:326`–`:327` | Salvar o rascunho com marcadores antigos, invalidar upload/geração do compositor e restaurar o rascunho do novo usuário/canal. Não remover `attachmentUpload++` nem `uploadPending=false` de B6 ao adicionar persistência. |
| `public/app.js:381`–`:388` / nossa `:390` em diante | Manter guarda anterior ao await/finally de B5, captura do proprietário/canal/anexo, geração do compositor e atualização seletiva de rascunho. Não trocar guarda de geração por comparação de ID: A→B→A volta ao mesmo ID. |

**Importante para o terceiro conflito:** `drafts.sent(owner, channel, content)` compara apenas texto (`public/chat-drafts.js:6`). Preservar só a guarda de geração para o campo visual, mas chamar `sent` incondicionalmente, ainda pode remover do storage um novo rascunho de conteúdo igual criado durante o envio antigo. Esta é **suspeita de integração**, não falha reproduzida da branch mesclada: combinar proprietário/geração com uma revisão do rascunho para distinguir o texto enviado de uma nova edição idêntica.

Preservar também `closeDraft` no logout, `saveDraft` no beforeunload, `messageText` no render, filtro de silêncio e `syncShortcuts` em `updateCall`. As regiões das nossas correções B1 (prévia/enumeração), B2 (HTTP/welcome) e B3 (cursor) não estão nos três conflitos textuais; não sobrescrever o arquivo inteiro pelo lado de recursos. `docs/ESTADO.md` também contém adições concorrentes no topo: concatenar ambos os registros, sem apagar evidências.

**Gates recomendados depois de resolver o merge:** testes de ambos os lados; especificamente Enter repetido, upload A→B→A, rascunho novo e idêntico após A→B→A com POST lento (incluindo reload), logout/login em conta diferente enquanto POST está pendente, armazenamento negado/quota cheia, chamadas/reconexão/atalhos, enumeração tardia de dispositivos e paginação com/sem cursor.

## Execução desta revisão e cobertura

Comando realmente executado, a partir da nossa worktree:

```text
node --test ../revisao-recursos/test/desktop-external-links.test.js \
 ../revisao-recursos/test/desktop-connect-retry.test.js \
 ../revisao-recursos/test/shortcuts-lifecycle.test.js \
 ../revisao-recursos/test/chat-drafts.test.js \
 ../revisao-recursos/test/channel-mute.test.js \
 ../revisao-recursos/test/notify-android-silent.test.js

tests 11 / pass 11 / fail 0 / duration_ms 77.646859
```

Saída: `artifacts/revisao-cruzada-recursos/unitarios.log`. As sondagens adicionais foram descritas em R1/R2. Não rodei npm test nem todos os checks da outra branch; os 90/90 citados em `recursos-entrega.md` são evidência do autor, não uma execução minha. Não houve falha de ambiente nas sondagens desta revisão.

Alcance quantitativo dos novos caminhos: `messageText` tem um chamador no render; `openExternalLink` tem um handler chamador, acionável por frames desse webContents; `createDrafts` e `createChannelMute` são instanciados uma vez no app. A política de rascunho atinge seleção/envio/input/logout/unload; o controlador de atalhos acompanha `updateCall` em entradas/saídas/reconexão. A revisão não mede percentual de cobertura nem certifica Windows, Android, navegador padrão ou permissões reais do sistema.

**Commit:** não executado: a última regra da tarefa proíbe `git commit/push` e reserva o commit ao orquestrador, apesar da solicitação anterior conflitante. Mensagem solicitada para o orquestrador: `Revisão: revisão cruzada dos recursos`.
