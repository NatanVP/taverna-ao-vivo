# Revisão noturna: bugs do cliente web e do servidor

Data: 27/11/2026. Base: `5228c8c2149d918b81380e35d374b6a9fedfcf88`. Task 2 do plano da revisão noturna.

Resultado: **6 achados confirmados no app**, incluindo captura de microfone/câmera que sobrevive ao fechamento das configurações; **1 falha confirmada no teste avulso**, aparentemente desatualizado; **1 suspeita de localização**. Nenhuma correção de app foi feita. Sem commit/push.

## Método e limites

- Leitura inicial de `.claude/CLAUDE.md`, índice de funcionalidades, passagem do N7 e plano. Graphify consultado por `createRoda`, `Call`, WebSocket e reconexão: informou grafo desatualizado (`a905456` contra HEAD `5228c8c`); referências confirmadas no código atual.
- Servidores do app exclusivamente via `createRoda({dataDir: mkdtempSync(...)})` e `listen(0)`, em loopback; encerrados ao final. Nenhum acesso à produção, `.env`, `data/`, chaves ou configuração de rede.
- Comandos da matriz executados sequencialmente com `TMPDIR=/tmp`. Duração de parede medida por `time.monotonic()`. Saída completa em cada log da tabela. Artefatos são ignorados pelo Git: preservar/copiar antes de limpar a pasta.
- Três clientes Chromium em contextos isolados, dois desktop e um em **390×844**; microfone/câmera/tela sintéticos. Races reproduzidas com barreiras nas respostas HTTP e na resolução de `getUserMedia`, sem alterar os módulos do app. Esses atrasos são injeções controladas, não falhas do ambiente.
- Os três `check-*` de Electron inicialmente foram bloqueados preventivamente: `desktop/connect.js:34` consulta estado e pode conectar Tailscale. Depois todos foram executados com `NODE_OPTIONS=--require=<raiz>/artifacts/revisao-noturna/network-guard.cjs`, substituindo somente a importação de `private-network.cjs` no main por estado sem suporte e sem conexão automática. UserData temporário; servidor escolhido manualmente pelo teste. **Valida UI/IPC/Electron, não integração Tailscale.** O código do app permaneceu intacto.
- Os testes de limiter/leveler usam servidores HTTP locais de fixtures, sem banco do app. Não houve bloqueio de sandbox, ausência de navegador nem erro de rede local nesta rodada. Áudio real, Android físico, Windows real, segundo plano nativo e qualidade percebida de som não foram validados.

## Execução das suítes

**41 comandos distintos: 40 passaram e 1 falhou.** `npm test`: 79 testes, 79 passaram, 0 falhas. Três resultados com † usam o bloqueio de rede descrito acima. A repetição de denoise não entra nessa contagem.

| Comando | Duração (s) | Código / resultado | Log |
| --- | ---: | --- | --- |
| `npm test` | 5.33 | 0 / passou | `artifacts/revisao-noturna/test-00.log` |
| `npm run test:browser` | 5.92 | 0 / passou | `artifacts/revisao-noturna/test-01.log` |
| `npm run test:calls` | 14.22 | 0 / passou | `artifacts/revisao-noturna/test-02.log` |
| `npm run test:six` | 6.93 | 0 / passou | `artifacts/revisao-noturna/test-03.log` |
| `node test/android-call-bridge.mjs` | 10.08 | 0 / passou | `artifacts/revisao-noturna/test-04.log` |
| `node test/check-call-grid.mjs` | 2.27 | 0 / passou | `artifacts/revisao-noturna/test-05.log` |
| `node test/check-call-rejoin.mjs` | 18.00 | 0 / passou | `artifacts/revisao-noturna/test-06.log` |
| `node test/check-call-updates.mjs` | 1.67 | 0 / passou | `artifacts/revisao-noturna/test-07.log` |
| `node test/check-carvao-visual.mjs` | 1.07 | 0 / passou | `artifacts/revisao-noturna/test-08.log` |
| `node test/check-chat-drawer.mjs` | 3.27 | 0 / passou | `artifacts/revisao-noturna/test-09.log` |
| `node test/check-chat-position.mjs` | 2.42 | 0 / passou | `artifacts/revisao-noturna/test-10.log` |
| `node test/check-chat-resize.mjs` | 2.12 | 0 / passou | `artifacts/revisao-noturna/test-11.log` |
| `node test/check-chat-sync.mjs` | 11.53 | 0 / passou | `artifacts/revisao-noturna/test-12.log` |
| `node test/check-compressor.mjs` | 2.57 | 0 / passou | `artifacts/revisao-noturna/test-13.log` |
| `node test/check-denoise-call.mjs` | 3.07 | 1 / falhou | `artifacts/revisao-noturna/test-14.log` |
| `node test/check-denoise.mjs` | 12.79 | 0 / passou | `artifacts/revisao-noturna/test-15.log` |
| `node test/check-desktop-received-image.mjs` † | 3.11 | 0 / passou | `artifacts/revisao-noturna/check-desktop-received-image-final.log` |
| `node test/check-desktop-screen-picker.mjs` † | 2.38 | 0 / passou | `artifacts/revisao-noturna/check-desktop-screen-picker-final.log` |
| `node test/check-dm-ring.mjs` | 5.37 | 0 / passou | `artifacts/revisao-noturna/test-18.log` |
| `node test/check-emoji-picker.mjs` | 5.83 | 0 / passou | `artifacts/revisao-noturna/test-19.log` |
| `node test/check-global-shortcuts.mjs` | 1.67 | 0 / passou | `artifacts/revisao-noturna/test-20.log` |
| `node test/check-leveler-call.mjs` | 12.74 | 0 / passou | `artifacts/revisao-noturna/test-21.log` |
| `node test/check-message-render.mjs` | 1.52 | 0 / passou | `artifacts/revisao-noturna/test-22.log` |
| `node test/check-mobile-drawer.mjs` | 3.17 | 0 / passou | `artifacts/revisao-noturna/test-23.log` |
| `node test/check-mobile-fullscreen.mjs` | 0.72 | 0 / passou | `artifacts/revisao-noturna/test-24.log` |
| `node test/check-panel-resize.mjs` | 1.42 | 0 / passou | `artifacts/revisao-noturna/test-25.log` |
| `node test/check-participant-menu.mjs` | 1.72 | 0 / passou | `artifacts/revisao-noturna/test-26.log` |
| `node test/check-playback-limiter.mjs` | 0.61 | 0 / passou | `artifacts/revisao-noturna/test-27.log` |
| `node test/check-profile-card.mjs` | 2.47 | 0 / passou | `artifacts/revisao-noturna/test-28.log` |
| `node test/check-screen-picker.mjs` | 1.52 | 0 / passou | `artifacts/revisao-noturna/test-29.log` |
| `node test/check-settings-window.mjs` | 2.27 | 0 / passou | `artifacts/revisao-noturna/test-30.log` |
| `node test/check-shared-sound-controls.mjs` | 2.62 | 0 / passou | `artifacts/revisao-noturna/test-31.log` |
| `node test/check-sidebar.mjs` | 2.87 | 0 / passou | `artifacts/revisao-noturna/test-32.log` |
| `node test/check-sound-library.mjs` | 2.17 | 0 / passou | `artifacts/revisao-noturna/test-33.log` |
| `node test/check-sound-shortcuts.mjs` | 5.48 | 0 / passou | `artifacts/revisao-noturna/test-34.log` |
| `node test/check-sounds-login.mjs` † | 3.13 | 0 / passou | `artifacts/revisao-noturna/check-sounds-login-final.log` |
| `node test/check-stream-controls.mjs` | 2.97 | 0 / passou | `artifacts/revisao-noturna/test-36.log` |
| `node test/check-taverna-ui.mjs` | 1.92 | 0 / passou | `artifacts/revisao-noturna/test-37.log` |
| `node test/check-unread.mjs` | 18.80 | 0 / passou | `artifacts/revisao-noturna/check-unread-final.log` |
| `node test/check-voice-leveler.mjs` | 0.49 | 0 / passou | `artifacts/revisao-noturna/check-voice-leveler-final.log` |
| `node test/check-watch-stream.mjs` | 5.48 | 0 / passou | `artifacts/revisao-noturna/check-watch-stream-final.log` |

Trechos reais:

```text
npm test
ℹ tests 79
ℹ pass 79
ℹ fail 0
ℹ duration_ms 5170.294182

node test/check-chat-sync.mjs
PASS: histórico reconciliado com o WebSocket, anteriores descartado ao trocar de canal, upload não trava, rolagem respeita a leitura.

node test/check-unread.mjs
unread: modo local ok
unread: modo server ok

node test/check-denoise-call.mjs
Expected: 3
Received: 4
at .../test/check-denoise-call.mjs:65:60
```

A falha de denoise levou 3,07 s na matriz; repetição isolada levou 2,86 s, também código 1 e mesmo trecho. Logs: `test-14.log` e `denoise-repeat.log`. Não é falha de sandbox/navegador: o teste abriu o app, trocou filtros e chegou à asserção. Ver T1 para a interpretação.

## Achados confirmados no app

### B1 — Captura permanece ativa após fechar configurações

**Severidade: alta. Estado: confirmado em microfone e câmera.** Captura local continua sem a janela de prévia/teste; não foi demonstrada transmissão dessa captura para outra pessoa.

**Local:** `public/app.js:529`, `public/app.js:541`, `public/app.js:545`; equivalente da câmera em `public/app.js:565`, `public/app.js:581`, `public/app.js:585`.

**Reprodução:** abrir Voz e vídeo; atrasar a resolução de `getUserMedia`; clicar duas vezes em “Testar microfone” antes da primeira captura terminar; liberar as duas; fechar configurações. Repetir na página Câmera com “Prévia da câmera”. Os dois handlers passam pelo teste de variável vazia e criam capturas. A segunda atribuição sobrescreve a primeira; `stop()` conhece só a última. O primeiro Microphone mantém também seu contexto de áudio e intervalos.

**Evidência:** `TMPDIR=/tmp node artifacts/revisao-noturna/races.mjs`, saída `races.log`/`races.json`: após o fechamento e a limpeza de pelo menos uma captura, os tracks das duas capturas ficam `[["live"],["ended"]]`. O script encerra explicitamente os streams restantes antes de fechar o navegador. Captura de tela: `microfone-apos-fechar.png` (o estado `readyState` é a prova; screenshot sozinho não prova captura).

**Correção sugerida:** exclusão mútua durante a abertura da prévia/teste; token de geração por página; liberar cada stream/processador adquirido se cancelado, substituído ou falhar; guardar timers por execução e descartar todos na saída. Aplicar o mesmo controle às duas páginas.

**Teste que pegaria:** resolver duas aquisições atrasadas em ambas as ordens; fechar/trocar página; exigir que **todos** os tracks estejam `ended`, contextos fechados e nenhum medidor continue agendado. Cobrir também rejeição de `processor.start()`.

### B2 — Reconexão após falha HTTP transitória não recupera histórico

**Severidade: média. Estado: confirmado.** O indicador volta a “Conectado”, mas mensagens recebidas durante a queda não aparecem até selecionar novamente o canal.

**Local:** `public/app.js:198`, `public/app.js:199`, `public/app.js:207`.

**Reprodução:** cliente A conectado em geral; fechar seu WebSocket; B envia mensagem enquanto A está desconectado; fazer só a primeira requisição de recuperação `/api/me` retornar 503. Na tentativa seguinte o timer chama diretamente `connect`, sem `refreshMessages`; o `welcome` carrega não lidas, mas não o histórico.

**Evidência:** `TMPDIR=/tmp node artifacts/revisao-noturna/reconnect.mjs`, `reconnect.log`: `{"afterReconnect":0,"afterChannelSelection":1}`. A mensagem existe no servidor, reaparece ao selecionar geral. Screenshot `reconectado-sem-historico.png`. A resposta 503 foi induzida para exercitar o ramo de recuperação.

**Correção sugerida:** centralizar a recuperação HTTP+socket+histórico, ou reconciliar o histórico em cada `welcome` com geração da conexão/canal; manter tentativas de ressincronização quando HTTP falhar com socket aberto.

**Teste que pegaria:** queda de WS + uma falha `/me` + mensagem offline; após reconectar, exigir presença da mensagem exatamente uma vez sem navegação manual.

### B3 — Paginação perde mensagens empatadas no milissegundo do cursor

**Severidade: média. Estado: confirmado; já mencionado como pendência no N7.** Não há exclusão do banco: as mensagens ficam inacessíveis pela paginação.

**Local:** `server/index.js:420`, `server/index.js:421`, `public/app.js:329`.

**Reprodução:** criar mais de 100 mensagens num canal com o mesmo `created`; abrir histórico e carregar anteriores. A ordenação desempata por `rowid`, mas o cursor contém só `created` e usa `<`, descartando o restante daquele timestamp.

**Evidência:** `TMPDIR=/tmp node artifacts/revisao-noturna/explore.mjs`, `exploration.json`, caso “paginação com empate no timestamp”: `{"inseridas":105,"primeira":100,"anteriores":0,"totalRecuperadas":100}`. Fixture inserida diretamente **somente no SQLite temporário** para tornar o empate determinístico; não foi usada a base real. Uma colisão na fronteira já basta, não são necessárias 105 mensagens reais no mesmo ms.

**Correção sugerida:** cursor composto estável `(created, sequência/id ordenável)` e filtro compatível com a ordenação. Tratar cursor novo como opcional para compatibilidade entre cliente novo e servidor antigo.

**Teste que pegaria:** percorrer duas páginas com timestamps empatados na fronteira e verificar união exata dos IDs, sem perdas/duplicatas; repetir com busca.

### B4 — Busca ignora mensagens ao mudar a caixa de letras acentuadas

**Severidade: média. Estado: confirmado.** O filtro do navegador usa `toLowerCase`, mas o `lower` do SQLite usado na consulta não cobre a mesma conversão Unicode.

**Local:** `server/index.js:421`; filtro adicional em `public/app.js:340`.

**Reprodução:** enviar “ÁRVORE na praça”; buscar “árvore”. Busca com “ÁRVORE” encontra a mensagem; a versão minúscula não encontra.

**Evidência:** `TMPDIR=/tmp node artifacts/revisao-noturna/explore.mjs`, caso “busca Unicode”: `{"maiuscula":1,"minuscula":0}`. A mensagem aparece em `desktop-chat.png` e `mobile-chat.png`.

**Correção sugerida:** normalização Unicode idêntica na indexação/consulta e no cliente. Decidir separadamente se busca deve ignorar acentos; este achado é sobre caixa, sem pedir remoção dos acentos.

**Teste que pegaria:** conteúdo “ÁRVORE”, consulta “árvore”, e inverso; incluir “AÇÃO/ação” e casos ASCII, com paginação.

### B5 — Enter repetido duplica mensagem durante envio pendente

**Severidade: média. Estado: confirmado.** Desabilitar o botão de enviar não bloqueia `requestSubmit()` chamado pelo teclado.

**Local:** `public/app.js:374`, `public/app.js:376`, `public/app.js:381`.

**Reprodução:** atrasar POST de mensagens; escrever uma mensagem e pressionar Enter duas vezes antes da resposta. O handler não verifica envio em andamento e dispara dois POSTs.

**Evidência:** `TMPDIR=/tmp node artifacts/revisao-noturna/races.mjs`, `races.log`: `{"name":"Enter duas vezes durante envio","requests":2,"rows":2}`. Duas mensagens reais distintas são persistidas/exibidas.

**Correção sugerida:** guarda de envio antes do primeiro `await`, com liberação em `finally`; capturar canal/conteúdo/anexo daquela operação e não limpar um rascunho novo na conclusão. Idempotência no servidor é uma proteção adicional para reenvios.

**Teste que pegaria:** POST atrasado + dois Enter; exigir um único POST/ID. Acrescentar falha do POST seguida de nova tentativa e troca de canal durante o envio.

### B6 — Upload pendente reaparece depois de sair e voltar ao canal

**Severidade: média. Estado: confirmado.** Um anexo que a navegação visualmente descartou volta ao compositor e pode entrar na próxima mensagem sem nova escolha do arquivo.

**Local:** `public/app.js:311`, `public/app.js:387`, `public/app.js:390`, `public/app.js:391`.

**Reprodução:** em A, selecionar arquivo; segurar a resposta do upload; ir a B e voltar a A; liberar a resposta antiga. `selectChannel` limpa o anexo, mas não invalida `attachmentUpload`; o ID do canal volta a ser igual e a resposta passa pela validação.

**Evidência:** `TMPDIR=/tmp node artifacts/revisao-noturna/explore.mjs`, caso “upload antigo A→B→A”: `Anexo: antigo.txt× Remover`. Screenshot `upload-antigo.png`.

**Correção sugerida:** invalidar geração/abortar upload na navegação; separar estado de upload e rascunho por geração do compositor. Não deixar `uploadPending` de uma geração cancelada bloquear a nova conversa.

**Teste que pegaria:** A→B→A com upload atrasado, sem upload novo; garantir prévia ausente e mensagem seguinte sem attachment antigo. O `check-chat-sync` atual cobre outros casos, mas não esse retorno ao mesmo ID.

## Falha confirmada de teste, distinta de bug do app

### T1 — Denoise exige contrato antigo da ponte Android

**Severidade: baixa. Estado: falha confirmada; causa mais provável: asserção desatualizada.** Não classificar como microfone quebrado ou falha de ambiente.

**Local:** `test/check-denoise-call.mjs:65`; contrato atual em `public/android-call.js:37`, deduplicação em `public/android-call.js:38`.

**Reprodução/evidência:** `node test/check-denoise-call.mjs`, duas execuções: `Expected: 3 / Received: 4`, linha 65. O teste exige contagem inalterada ao silenciar; o JSON agora contém `muted`, que muda quando o track é silenciado. `node test/android-call-bridge.mjs` passou.

**Correção sugerida:** atualizar a expectativa para verificar `active: true`, `microphone: true`, `muted: true`, preservação do track e ausência de duplicatas quando o estado não muda. Não remover notificações de mudo do app para satisfazer uma contagem antiga.

**Teste que pegaria:** comparar o payload semântico antes/depois de silenciar e desensurdecer, além de deduplicação de estados idênticos. A suíte avulsa precisa passar inteira depois do ajuste; nesta análise ela permanece vermelha, sem alteração de código/teste versionado.

## Suspeita separada dos confirmados

### S1 — Erros nativos de captura/rede podem aparecer em inglês

**Severidade: baixa. Estado: suspeita por leitura; não reproduzido nesta rodada.**

**Local:** `public/app.js:35`, `public/app.js:38`, `public/call.js:166`, `public/call.js:535`.

**Evidência:** `attempt` mostra diretamente `e.message`; textos portugueses de captura concatenam erros nativos. Uma rejeição `TypeError`/`DOMException` pode trazer texto do navegador em inglês. Não encontrei rótulo estático em inglês nos fluxos visualizados; nomes técnicos de codecs/filtros não foram tratados como erro de tradução.

**Como reproduzir/confirmar:** abortar uma requisição de upload ou negar captura, em navegador configurado em inglês, e observar toast.

**Correção sugerida:** mensagens de erro de domínio em português por operação, preservando detalhes técnicos só no diagnóstico.

**Teste que pegaria:** injetar `Failed to fetch`/`Permission denied` e verificar orientação em português no toast sem depender da língua do navegador.

## Exploração e verificações sem achado

Comando principal: `TMPDIR=/tmp node artifacts/revisao-noturna/explore.mjs`. Casos/saídas detalhados em `exploration.json`, script preservado na mesma pasta.

- Editar, reagir e apagar funcionaram em dois clientes, incluindo atualização remota. Anexo de texto e `ClipboardEvent` com PNG geraram mensagem e prévia remota. A colagem foi sintética; não é validação do clipboard nativo do sistema.
- DM: o membro recebeu a mensagem; terceiro recebeu **404** ao tentar ler a conversa. Casos adicionais de toque/recusa constam do `check-dm-ring`, que passou.
- Perfil: nome/bio/avatar atualizados; janela de perfil e páginas de configurações acessíveis. Sons, atalhos, volumes e compartilhamento são cobertos pelos `check-*` aprovados; não medimos fidelidade/volume acústico.
- Chamada: três clientes, dois peers por cliente; mudo, câmera, tela, saída, reentrada. Após queda do WS, estado observado no primeiro cliente: `peers: 2, mic: false, camera: false, screen: false`. Câmera/tela não voltarem automaticamente é o comportamento explícito do código, não um bug. A suíte de navegador confirmou RTP de áudio/vídeo com dispositivos sintéticos; não confundir com teste de hardware.
- Não lidas: `check-unread` passou em modos local e servidor; `check-chat-drawer` passou. Não foi verificada notificação nativa em Android/Windows reais.
- Viewport 390×844: `scrollWidth: 390, innerWidth: 390`; inspeção das imagens de chat e chamada sem transbordamento horizontal. Não é emulação de todas as políticas de um celular nem validação por toque físico.
- Console: nenhum `pageerror` na exploração final. Único erro de console registrado foi **500 deliberadamente induzido** na reação; toast mostrou “Falha induzida na revisão”. A função `button` já aplica `attempt` (`public/app.js:108`); a hipótese inicial de rejeição não tratada foi descartada.
- Dois timeouts nas primeiras versões do explorador vieram de procurar ações ocultas antes de hover. Corrigido o roteiro para passar o mouse na mensagem antes de editar/apagar; a execução final passou. Não são bugs classificados do app.
- Ensaio de sinalização com sete contas (`node artifacts/revisao-noturna/seven.mjs`): seis entradas aceitas, sétima recusada com “A sala está cheia (6 pessoas).” Não é um ensaio RTP de sete clientes.

Capturas inspecionadas: `desktop-chat.png`, `mobile-chat.png`, `desktop-call.png`, `mobile-call.png`, `configuracoes.png`, `perfil.png`; complementares `upload-antigo.png`, `microfone-apos-fechar.png`, `reconectado-sem-historico.png`. Todas em `artifacts/revisao-noturna/`.

## Leitura dirigida e invariantes de segurança

- `server/index.js:209` valida Host; `:211` valida Origin e `X-Roda-Request` nas mutações HTTP. Upgrade em `:509` valida Host/Origin e sessão em `:510`. **Divergência documental existente:** CLAUDE menciona o cabeçalho também no upgrade, mas o código não o exige (a API WebSocket do navegador não oferece cabeçalho personalizado). Não foi demonstrada regressão ou bypass por isso; manter a proteção de Origin/Host e revisar a redação da invariante ao tratar esse ponto.
- Remetente HTTP vem de `req.user` e sinal de `c.user`; acesso a mensagens `:418`, uploads `:464`, arquivos `:475`/`:480`/`:487`, DM e ingresso/sinal em `:523`/`:543`. A tentativa de terceiro ler DM falhou como esperado. Não realizei auditoria exaustiva de todos os módulos auxiliares.
- Hash SHA-256 em `server/index.js:20`, scrypt N=131072 em `:25`, limite de duas derivações em `:191`; perfil de teste restringido a loopback/origem HTTP local em `:98`. Testes de servidor/perfil de teste aprovados.
- DOM em `public/app.js:22` usa `textContent`; HTML injetado foi tratado como texto pela suíte browser. Download em `server/index.js:488` força attachment e middleware `:204` inclui `nosniff`. Prévia tem tipo validado em `:476`.
- Limpeza de chamada em `public/call.js:178` invalida geração, fecha peers/streams, gravação e playback; `:201` limpa timer ICE. Captura pendente em `:489` descarta stream de geração antiga. Testes de lifecycle e rejoin passaram. O vazamento confirmado B1 fica nas prévias de configurações em `app.js`, fora desse mecanismo.
- Electron: teste adaptado de imagem recebida imprimiu `{sandbox:true, contextIsolation:true, nodeIntegration:false, webSecurity:true}`; testes unitários de IPC/atualizadores passaram. Não lemos chave pública proibida nem alteramos/publicamos atualizadores.

`git diff --exit-code -- public server test` retornou **0**, sem saída. Alterações preexistentes fora desses diretórios foram preservadas. Passos 1–3 da Task 2 concluídos; commit permanece com o orquestrador por instrução explícita.
