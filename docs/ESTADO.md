## 28/11/2026 — entrada só com usuário e senha; limpeza de referências

Removido o login por conta externa: módulo e rotas do servidor, seção da tela de entrada, canal IPC e ponte do desktop, e a origem de imagens externa na CSP. `RODA_AUTH_MODE` deixou de existir. Todos editam nome e avatar. Bancos antigos continuam abrindo: as colunas do login externo ficam como estão e não são mais lidas nem escritas. Uma conta criada por esse login (até esta mudança ele estava desligado, sem credenciais configuradas) aparece como `conta-xxxxxxxx`, sem foto externa, só continua com uma sessão já aberta (renovada enquanto for usada; parada por 90 dias, expira) e não tem senha local.

Cliente novo com servidor antigo: a tela de entrada local funciona. O restante do servidor muda só depois de reiniciar. App de computador: a remoção da ponte chega com um instalador novo. Os scripts Android usam o JDK 21 do `javac` no PATH quando `JAVA_HOME` não está definido.

Documentos, comentários e o aviso do pacote foram reescritos sem referências a outros aplicativos; dois documentos de evidência foram apagados. O patch Android perdeu a regra de exceção do proxy que só servia às imagens do login removido; `git apply --check` passa numa cópia limpa do upstream fixado (compilação do APK não refeita; vale no próximo APK).


## 29/11/2026 — servidor reiniciado, Android 0.4.14, computador 0.3.8 e release pública

- Servidor de produção reiniciado: `/api/meta` sem campos do login externo; rotas antigas não respondem.
- Android 0.4.13 publicado por engano a partir da base antiga (sem a detecção de fone). O `build-android.sh` só aplicava o patch no primeiro clone; agora recusa compilar se a base não corresponde ao `android/roda.patch` atual. Base sincronizada e **0.4.14** publicado (versionCode 299327120, mesmo certificado), com `RodaAudioDevices` e sem a regra de proxy antiga. Teste do túnel Android passou; não testado num celular real.
- Computador **0.3.8** (Windows e Linux) gerado sem a ponte do login externo. **Não foi publicado no atualizador dos amigos**, só na release do GitHub.
- Repositório público `NatanVP/taverna-ao-vivo` (commit único, sem histórico) e release `v0.3.8` com instalador Windows, pacote Linux, APK e SHA-256.

## 28/11/2026 — voz craquelando: investigação, ajuda, perfis e fone no Android

Branch `voz-ajuda-fone`. Investigação medida em `docs/funcionalidades/voz-craquelando.md` (causas confirmadas e suspeitas; reproduzir com `node test/measure-voice-path.mjs`). Corrigido: com o volume do microfone acima de 100% a voz enviada estourava (18% de distorção medidos) e um grito logo após voz baixa nivelada estourava na recepção; os dois worklets ganharam teto de pico. Volumes recebidos extremos (400% + 300%) ainda podem estourar.

Em Configurações → Voz e vídeo: “Problemas com a voz?” (recolhível, sintoma por sintoma e o que cada opção faz), perfis “Sem fone” e “Com fone” e “Voltar ao padrão”. No app Android há “Ajustar sozinho quando conectar ou tirar o fone” (ligado): aplica o perfil, o viva-voz e avisa; preserva o que foi mudado à mão na chamada e os filtros que falharam no aparelho. O evento vem do patch Android (`roda-native-audio-devices`), então só funciona com um APK novo; nada muda no PC nem no APK 0.4.12. Também: botão e títulos do diagnóstico no estilo das Configurações.

Validado: testes unitários e checks novos (`send-limiter`, `voice-profiles`, `check-voice-help` com a ponte simulada), testes JVM e compilação do patch numa cópia temporária (APK de depuração, sem assinatura de publicação). **Não publicado.** Não validado: celular real (evento de fone, troca de rota de áudio, Bluetooth), som real e perda de rede.

## 28/11/2026 — filtro de ruído cai para um mais leve

Branch `filtro-queda`, só cliente (início do Codex, revisado e concluído). Antes, quando o DeepFilterNet pesava, o filtro era desligado e o microfone, capturado sem a supressão do navegador, ficava sem filtro nenhum. Agora a cadeia é DeepFilterNet → RNNoise → Padrão do navegador, ao vivo, sem sair da sala e mantendo a mesma faixa enviada, o mudo e o PTT. No Padrão a supressão e o cancelamento de eco do navegador são ligados (mesmo com o eco desmarcado), recapturando só a origem se preciso. A decisão fica neste aparelho (`roda-media.noiseFallback`); Configurações mostra o filtro efetivo, os evitados e “Tentar filtros novamente”.

Corrigido na revisão, cada item com teste que falhou antes: erro do DeepFilterNet depois de iniciado não trocava o filtro e deixava o áudio cru passar; falha de download era gravada como aparelho fraco (agora só pula o filtro daquela vez); mensagem única para pesado, falho e não carregado; aviso de estado podia sobrescrever a decisão com uma cópia antiga.

A política ficou dentro de `noise-filter.js`: um arquivo a mais por carregamento estourava o limite de 600 pedidos por minuto do servidor e quebrava `check-unread` (HTTP 429).

Limite: o worklet do RNNoise não mede carga, então ele só cai por erro, nunca por estar pesado. Durante a troca ao vivo o áudio passa alguns instantes sem filtro. Não validado: Android físico (incluindo o celular em que apareceu o aviso), Electron empacotado, Windows real e sobrecarga real (simulada pela mensagem do worklet).
## 28/11/2026 — diagnóstico da chamada

Branch `diagnostico-chamada`, só cliente. Para investigar áudio que some com a tela apagada, cada chamada anota a cada 2 s, neste aparelho: horário (relógio e contador do app, para achar buracos), visibilidade e foco, mudo, estado dos AudioContext e dos elementos de voz, ponte Android e, por pessoa (só o começo do identificador), pacotes recebidos e enviados, par ICE e o nível da voz que chega. Guarda a chamada atual e a anterior no `localStorage` (até 30 min cada). Em Configurações → Voz e vídeo há o resumo e o botão “Enviar diagnóstico na conversa atual”, que anexa `diagnostico-chamada-AAAAMMDD-HHMM.json` pelo envio normal de arquivos, sem mexer no rascunho. O módulo só é carregado ao entrar na chamada ou abrir essa tela.

Achado: como a voz toca pelo Web Audio com o elemento mudo, o Chromium informa `audioLevel` e energia zero mesmo com som chegando. Por isso o nível é medido no próprio grafo de reprodução; os valores das estatísticas são gravados, mas só contam como silêncio se já tiverem saído do zero. Quem está calado também chega quase mudo: o resumo separa os períodos em que a pessoa aparecia falando.

Validado: `test/call-diagnostics.test.js`, `test/check-call-diagnostics.mjs` (JavaScript parado pelo depurador, com visibilidade e eventos simulados, porque o headless não esconde a página), `npm test`, test:browser, test:calls, ponte Android e checks de chamada e anexos. Medido no PC, pior caso (5 pessoas, 30 min): cerca de 2 milhões de caracteres por chamada, 25 ms para gravar a cada 10 s, arquivo de 4 MB. Não validado: Android físico (o ponto principal: tela apagada de verdade, congelamento da WebView e custo no celular), Electron empacotado e Windows real.

## 28/11/2026 — toques na tela cheia

Branch `tela-cheia-toques`, só cliente. No celular emulado, tocar em “Trocar câmera” na tela cheia saía da chamada (o botão ficava sob a barra) e o primeiro toque com os controles escondidos acionava o botão que reaparecia sob o dedo (sair, microfone, parar de assistir).

Agora o que o bloco desenha embaixo (trocar câmera, qualidade, legenda, quem assiste) fica acima da barra; o primeiro toque com os controles escondidos só os mostra, tocar na imagem os esconde e tocar na barra ou fora de um menu aberto não esconde; no modo expandido as ferramentas do canto e o botão de virar também somem; na miniatura da própria câmera o botão de virar não cobre mais o de tela cheia; e trocar a própria câmera mantém a tela cheia (se nenhuma câmera abrir, ela fecha). Com mouse nada mudou além das posições.

Validado: `test/check-fullscreen-taps.mjs` (Pixel 7, 360×640, celular deitado e PC; nativa e expandida), `npm test`, test:browser, test:calls, test:six, ponte Android e os checks Playwright de chamada. No `check-live-fullscreen`, o toque simulado no celular passou a incluir o `click`. Não validado: APK em Android físico (ajuste de toque, áreas seguras e câmera real), Electron empacotado e Windows real.

Pendente: quem assiste à câmera de outra pessoa em tela cheia ainda sai dela quando essa pessoa troca de câmera.

## 28/11/2026 — tela preta ao sair da live em tela cheia

Branch `live-tela-preta`, só cliente. Em tela cheia o CSS desenha só o bloco em destaque, sobre fundo preto (`public/style.css`, regras `:fullscreen`/`call-expanded`). Quando esse bloco sumia, a tela cheia continuava aberta e vazia: ✕ “Parar de assistir”, fim da transmissão, saída de quem transmitia, câmera desligada ou trocada e, na tela cheia nativa, sair da chamada (`leave()` só fechava o modo expandido). Acontecia no PC e no celular emulado.

Agora `closeCallFullscreen` fecha os dois modos; o ✕ sai da tela cheia antes de parar a live; `render()` sai dela quando não resta destaque; e, quando o streamer troca de janela, o destaque acompanha a mesma pessoa e a tela cheia continua.

Validado: `test/check-live-close-fullscreen.mjs` (28 cenários: PC e celular emulado, nativa e expandida; sem a correção, 22 falhavam), `npm test` 112/112, test:browser, test:calls, test:six, ponte Android e os checks Playwright de chamada e live. Não validado: APK em Android físico (a WebView deve receber `onHideCustomView`; nenhuma mudança nativa), Electron empacotado e Windows real.

Pendências fora desta correção: no celular emulado, com a própria câmera em tela cheia, a barra de controles cobre o botão “Trocar câmera” e o toque aciona “Sair da chamada”; e trocar de câmera ainda sai da tela cheia (antes ficava preta).


## 27/11/2026 — recursos 4, 6 e 7 concluídos e integrados (retomada pelo Claude Code 2)

Branch `recursos-busca`: trabalho deixado pelo Codex revisado, histórico reorganizado (um commit por recurso) e `main` f2d960d integrada. Corrigidos na revisão, cada um com teste que falhou antes: botão de busca invisível no celular e botão de fixadas sem estilo antes do primeiro clique; barra de busca e aviso de retorno desalinhando a chamada com o chat à esquerda/direita; busca e salto para fixada sem efeito visível com o chat da chamada fechado; destaque do salto que não saía; destaque da busca lento com muitos trechos formatados (2,5 s → abaixo de 1 s com 16 mil nós); aviso de retorno preso ao trocar de sala durante a volta; e `check-unread` falhando por HTTP 429 depois da integração. Só cliente.

Validado: `npm test` 112/112, test:browser, test:calls, test:six, ponte Android, 30 checks Playwright e 3 execuções `--desktop`. Pendente: Android físico, Windows real, Electron empacotado e rede real. Detalhes: `docs/funcionalidades/revisao-noturna/recursos-busca.md`.

## 27/11/2026 — recurso 7, progresso do retorno à chamada

Na branch recursos-busca: estado visível de reconexão com tentativa, fase e prazo real dos três minutos; Cancelar retorno reutiliza cancelRejoin/leave. Confirmação do retorno espera joined e avisa para religar câmera/tela; sem captura automática. Microfone preservado, prazo original e cancelamento em logout/expiração mantidos.

TDD RED: status ausente; GREEN: check-call-rejoin-status cobre retorno, falhas repetidas, prazo/expiração/cancelamento/logout e 390×844. Gates: npm test95/95, test:browser, test:calls e checks de busca/fixadas/rejoin/render/paginação/unread/reconnect-history. Revisão encontrou e resolveu regressões busca+fixadas e503/WS. Carga sob demanda dos módulos de busca/fixadas evita HTTP429 nos reloads do check-unread sem alterar servidor/gates. Relatório com saídas, ocorrências e seis capturas inspecionadas: docs/funcionalidades/revisao-noturna/recursos-busca.md. Hardware Android/Electron real segue não validado.

## 27/11/2026 — recurso 6, painel de fixadas carregadas

Na branch recursos-busca: botão no cabeçalho abre painel DOM com fixadas da conversa já carregadas, autor/trecho/data, aviso explícito do alcance e paginação manual. Clique fecha e leva à linha com foco; lista atualiza com fixação/desafixação/remoção recebida pelo WebSocket. Não há endpoint novo nem varredura automática; busca ativa tem aviso adicional. Troca de canal/conta fecha o painel e filtra dados pelo canal atual.

TDD: check-pinned-messages falhou antes com botão ausente (Timeout 30000ms); passou após implementar. Cobre fixada fora da primeira página, contagem de pedidos, atualizações via PATCH/WS, salto/foco, HTML literal, estado vazio e 390×844. Capturas fixadas-{desktop,celular}.png em artifacts/recursos-busca, inspecionadas. Gates gerais ao término dos três recursos.

## 27/11/2026 — recurso 4, busca com destaque e navegação

Na branch recursos-busca: módulo message-search destaca por nós textuais, preserva links/HTML literal e usa o mesmo lower-case Unicode do servidor, sem remover acentos. Barra mostra resultados carregados, anterior/próximo, Enter/Shift+Enter, limpeza e vazio explícito; busca acessível no celular. Integração localizada em app.js, sem servidor novo.

TDD: check-message-search falhou antes com searchbox ausente; passou após implementação (105 resultados, símbolos, acentos, paginação, teclado e 390×844). check-message-render e check-history-pagination passaram; npm test inicial 95/95. Capturas em artifacts/recursos-busca/busca-{desktop,celular}.png, inspecionadas; a inspeção levou a corrigir o scroll para manter o resultado selecionado visível. Gates gerais ao término dos três recursos.

## 27/11/2026 — Atenuação local durante fala remota (recurso 10)

Opção em Voz e vídeo, ligada por padrão com redução de 65%. Ataque de 60 ms e retorno de 300 ms (constantes de tempo), com ganhos de atenuação separados dos volumes base. Tela recebida, soundboard e música de arquivo passam por GainNode próprio; YouTube usa fator suavizado na API de volume. Voz remota nunca passa por esses ganhos. Fala local, voz silenciada/volume zero, ensurdecer e track interrompida não acionam atenuação.

TDD: `test/call-ducking.test.js` falhou sem syncDucking; `check-call-ducking` mediu RMS 0,0706 sem a redução esperada antes do código. Depois: mídia ~0,0248, voz ~0,0707, base 1. Rampas WebAudio offline em 10/60/240/310/600/1800 ms: 0,9002/0,5891/0,3619/0,3727/0,7614/0,9956. Regressão adicional live+muted falhou antes e passou com handler onmute e filtro de track audível. `npm test`: 101/101. Navegador, chamadas, seis participantes, playback-limiter, voice-leveler, leveler-call, shared-sound-controls, watch-stream, stream-controls, live-fullscreen e novos checks passaram; logs em `artifacts/recursos-chamada/`. Música antiga também validada por check-call-updates. Revisão independente confirmou correção da interrupção de voz e não encontrou outros bugs concretos.

Capturas desktop e 390×844 de qualidade e atenuação inspecionadas. app.js mudou apenas import e chamada de duckingControls. Sem servidor/dependências novas/ponte nativa. Pendências: escuta física de bombeamento com fone, Android/Electron/Windows reais, seis máquinas/redes distintas e YouTube real (player simulado, sem acesso externo). Testes de seis participantes tiveram timeouts de clique com Chromiums concorrentes; repetição isolada passou sem alterar o gate compartilhado. Concorrência como causa segue suspeita.

## 27/11/2026 — Qualidade econômica por espectador (recurso 9)

Seletor Padrão/Econômico no tile recebido. Campo opcional `watchQuality`; limite de 2 Mbps/15 FPS no sender daquele espectador, preservando captura compartilhada, cliente antigo e perfil após troca de fonte. Sem mudança de servidor.

TDD: `test/stream-quality.test.js` falhou antes (perfil inexistente e 16 Mbps em vez de 2 Mbps); passou depois. `npm test`: 98/98; checks stream-quality (seis participantes, dois espectadores com perfis diferentes), watch-stream e stream-controls passaram. `npm run test:six`: 30 conexões, cinco espectadores, sétimo rejeitado; primeira tentativa simultânea a outros browsers expirou ao clicar e a repetição passou. Capturas inspecionadas em `artifacts/recursos-chamada/qualidade-{desktop,390}.png`. Desempenho em seis máquinas e Android físico não medidos.
# Atualização — 27/11/2026 (recursos do chat, branch `recursos-chat`)

- Markdown pequeno nas mensagens (recurso 8 da revisão noturna): `**negrito**`, `*itálico*`, `` `código` ``, bloco com três crases e citação com `> ` no início da linha. Parser em `public/markdown.js`, só com nós DOM; delimitador incompleto fica literal; um nível de citação e dois de ênfase; ênfase e código inline não atravessam linhas; `_sublinhado_` não é interpretado. Links clicáveis preservados. Só cliente.
- Citar mensagem (recurso 5): ação "Citar" acrescenta ao compositor o trecho com `> ` (até 5 linhas e 300 caracteres, sem a citação anterior) e uma linha `@autor`, editável antes de enviar; o rascunho existente é preservado, o trecho encolhe para caber em 8000 e, sem espaço para ao menos 20 caracteres, nada muda e aparece um aviso. É só texto: sem vínculo com a original, sem notificar a pessoa citada. Lógica em `public/quote.js`; testes `test/quote.test.js` e `test/check-chat-quote.mjs` (web, celular e `--desktop`).
- Validado: `test/check-chat-markdown.mjs` (casos, 3000 entradas aleatórias, 8000 caracteres, computador, celular 390x844 e `--desktop`), `check-chat-links` (web e `--desktop`), `check-message-render`, `npm test`. Falta conferir no WebView de um Android real.

# Atualização — 27/11/2026 manhã (pedidos do Natan; autorizado "manda a bala")

- Main recebeu a revisão noturna (links clicáveis, rascunhos, silenciar, correções) e `web-midia`: clicar na imagem abre visualizador (Esc/fora/×, baixar original) e a tela cheia da live tem botão "Sair da tela cheia", Esc, controles que somem após 3 s e ícone sincronizado com `fullscreenchange`.
- Servidor reiniciado às 07:40 (B3/B4/M2 e lido sincronizado do N9 ativos). Windows 0.3.7 publicado (download conferido por SHA-256). Android 0.4.12 publicado (versionCode 299296060; download conferido): serviço com tipo microfone desde a entrada, WifiLock, prioridade do renderer explícita, `silent` nas notificações, logs RodaCall de tela apagada/acesa.
- Validado: `npm test` 95/95, test:browser, test:calls, 9 checks da área + 2 novos (`check-image-lightbox`, `check-live-fullscreen`); gradle testDebugUnitTest (83) + compileReleaseKotlin; android-call-bridge.
- Depende do aparelho: voz sumindo com a tela apagada (causa ainda suspeita; pedir `adb logcat -s RodaCall` se repetir), onShowCustomView no Android, Windows real.
- Pendente: reinstalar o app Linux com o TAV fechado; o pacote Windows inclui pastas vazias `.agents/.aws/.codex` (criadas pelo sandbox do Codex) — ignorar no empacotador.

## 27/11/2026 — patch Android 0.4.12, tela apagada

Na branch `android-tela`, o patch reserva o tipo microphone com permissão antes da captura, explicita/restaura a prioridade do renderer durante chamada, mantém WifiLock no serviço e adiciona logs RodaCall de tela/tipos/locks. A ponte rodaNotify agora valida e respeita silent. Sem alteração em public/, build/assinatura/publicação de APK ou operação na main.

Validação: 83 testes Kotlin sem falhas, compileReleaseKotlin com BUILD SUCCESSFUL, npm test com 95/95 antes/depois; patch aplicado e conferido em cópia limpa da revisão fixada. A causa específica e a continuidade da voz com tela apagada dependem do celular; HIGH_PERF tem limitações nas APIs recentes e IMPORTANT,false já é o padrão Android. Evidências, referências, limites e roteiro: `docs/funcionalidades/revisao-noturna/android-tela-0.4.12.md`.

# Atualização — 27/11/2026 (revisão geral noturna: bugs web/Windows/Android)

- Resumo para o Natan: `docs/funcionalidades/revisao-noturna/RELATORIO.md`. Tudo em `revisao-noturna-integrada` (24 commits), fora da `main`.
- Corrigidos com teste: B1–B6, M1, M2, I1, I2 (web/servidor), W2, W3, W4, A1 (cliente), links externos do Electron restritos ao frame principal. Novos: links clicáveis, rascunho por conversa, silenciar conversa.
- Validado pelo orquestrador na ponta da integrada: `npm test` 95/95, test:browser, test:calls, test:six, android-call-bridge, 51 check-*.mjs, check-chat-links --desktop.
- Exige reinício do servidor: B3/B4/M2. Exige instalador: W2, W4, links do Electron. Exige APK: A1 (o patch ainda não lê `silent`), A2. Não corrigido: W1 (atualização Windows sem rollback).
- Depende de hardware real: Android físico (voz baixa e queda, suspeitas S1–S5), Windows real, áudio percebido.

# Integração noturna — etapa 5 (27/11/2026)

M2: SQL usa (created,rowid)<(?,?) com parâmetros vinculados e filtro de canal preservado. Teste history-query-plan vermelho antes mostrou índice só channel_id; verde depois mostrou channel_id e created. Benchmark da SQL real da rota, 50 mil registros e página before=500: mediana 3,095 ms antes → 0,133 ms depois, 100 resultados em ambos (fixture local, não produção). Histórico empatado, exclusão de âncora, Unicode, cursor inválido, DM inacessível e before legado verdes. Revisão independente sem bloqueios. Gates finais completos: 22 comandos, todos exit 0; npm test 93/93, test:browser, test:calls e todos os checks pedidos mais regressões novas. Uma execução final anterior foi interrompida com143; a rodada final-verificado foi concluída integralmente. Desktop não alterado; sem publicação/reinício.

# Integração noturna — etapa 4 (27/11/2026)

I2: eventos WS registrados antes de awaits; páginas antigas reconciliam edições/exclusões e são descartadas após nova época, conta, conversa ou conexão. Logs liberados no finally e invalidados por refresh. Teste check-older-reconciliation vermelho antes (older-0 apagada reaparecia), verde depois com edição e A→B→A. Paginação, chat-sync, reconexão, npm test 92/92 e test:browser passaram. Revisão independente sem bloqueios.

# Integração noturna — etapa 3 (27/11/2026)

I1: cada connect captura identidade do socket; onopen/onclose/onmessage e cargas assíncronas ignoram conexão anterior. Teste check-stale-socket vermelho antes (close4001 antigo mostrou login e encerrou chamada nova), verde após correção, também open/message antigos ignorados. check-reconnect-history, check-call-rejoin, npm test 92/92 e test:browser passaram. Revisão independente sem bloqueios; sem novos timers.

# Integração noturna — etapa 2 (27/11/2026)

M1: conclusão limpa o texto apenas quando a revisão enviada ainda é atual, mesmo após resseleção/A→B→A sem editar; a geração continua protegendo anexos. Teste check-message-reselect vermelho antes (texto enviado persistia), verde depois e reload vazio. check-draft-identical, message-submit, chat-drafts, npm test 92/92 e test:browser passaram. Revisão independente sem bloqueios.

# Integração noturna — etapa 1 (27/11/2026)

Merge de revisao-noturna em 796709d: preservados serialização/geração do compositor, owner/canal dos rascunhos e invalidação de upload em navegação/logout. Nova revisão de rascunho distingue edição idêntica: teste vermelho recebeu null no storage, verde após correção, com/sem A→B→A. A primeira bateria detectou perda de invalidação na resolução; corrigida e bateria integral repetida: 19 comandos, todos exit 0, npm test 92/92, browser/calls e checks pedidos. Logs artifacts/revisao-integrada/merge-verificado-*.log. Revisão independente confirmou upload corrigido; caso A→B→A sem edição será tratado junto de M1 no commit seguinte. Nenhum desktop alterado.
# Atualização — 27/11/2026 (correções desktop isoladas)

- Gates finais desktop: 13/13 comandos, todos código 0; npm test 92/92. Inclui test:desktop e todos os checks pedidos com guard por CLI -r confirmado no Electron. Revisão independente sem achados concretos. Relatório/TDD/limites e incidente inicial do guard em `docs/funcionalidades/revisao-noturna/correcoes-desktop.md`.
- W4: timeout nativo envia cancelamento por id; preload repassa e fecha somente painel legado da solicitação; picker web remove listeners/timer e tem prazo local para desktop antigo. check-screen-picker-timeout vermelho (modal visível após expirar), depois verde com id antigo, modal substituído e combinações legadas; npm test 92/92 e checks screen-picker/desktop-screen-picker passaram. Revisão independente sem achados concretos.
- Retry: intenção/URL/backoff em memória no main, consultados por IPC opcional restrito ao launcher; editar/manual/sucesso limpam estado. Unitário vermelho (URL anterior e intenção manual não limpa), depois 6/6; check-desktop-retry-storage vermelho com recarga real sem storage, depois verde; npm test 92/92. Guard Electron confirmado via -r (NODE_OPTIONS é removido pelo Playwright).
- Links: popups genéricos negados; preload captura clique real de âncora no frame principal e main valida fromPage + HTTP/HTTPS sem credenciais. check-external-frame vermelho (2 URLs de iframe encaminhadas), depois verde; check-chat-links --desktop e npm test 90/90 passaram. Guard tornou parent.filename opcional para subprocessos node --test, sem relaxar isolamento.
- Branch revisao-noturna-desktop; sem implantação. Mídia sintética não substitui Android/Windows físicos.

# Revisão noturna — item 6 (27/11/2026)

Menu Opções da conversa silencia/reativa mensagens por pessoa/conversa só neste aparelho. Não lidas e DND preservados, fallback em memória se storage falha. Teste vermelho antes (menu inexistente), verde depois; revisão independente sem bloqueios. Gates finais: npm test 90/90, test:browser, check-message-render, check-unread local/servidor, check-global-shortcuts, check-sound-shortcuts, check-chat-sync, novos links web/Electron, rascunhos e silenciar, mais check-call-rejoin: todos exit 0. Relatório: docs/funcionalidades/revisao-noturna/recursos-entrega.md. Android/Windows físicos e publicação pendentes; nenhuma main alterada.

# Revisão noturna — item 5 (27/11/2026)

Rascunho textual por usuário/conversa em localStorage, sem anexos; storage negado/quota mantém fallback em memória. Troca de conversa e logout conservam; envio concluído só limpa o texto enviado, sem apagar texto novo ou de outro canal/conta. Teste browser vermelho antes (geral vazava para jogos), verde depois; npm test 88/88, test:browser, check-chat-drafts, check-chat-sync e check-message-render passaram. Revisão independente sem bloqueios. Só public/, sem servidor/APK novo.

# Revisão noturna — item 4 (27/11/2026)

Links http/https renderizados só com nós DOM, pontuação fora, HTML literal, _blank/noopener/noreferrer. Teste web vermelho antes (zero links); Electron vermelho antes (navegador não chamado), verde após encaminhar URLs validadas ao shell mantendo janela. npm test 86/86, test:browser, check-message-render, check-chat-links web/Electron e check-desktop-received-image isolado passaram. Capturas 1440/390 px revisadas; revisão independente sem bloqueios. Android: código prevê ACTION_VIEW para HTTPS com gesto, mas sem aparelho não validamos target _blank; HTTP externo é bloqueado pelo patch atual. Exige desktop novo para encaminhamento externo, sem APK alterado.

# Revisão noturna — item 3 (27/11/2026)

Launcher tenta novamente com backoff de 2,5–30 s no endereço escolhido, sem reabrir VPN; editar cancela, manual=1 só inicia após gesto. Testes vermelhos antes (sem timer e URL anterior), verdes depois, inclusive submit manual. npm test 85/85; desktop Linux com rede/updater simulados passou. Check de sons/login também passou; sua primeira execução antecedeu a guarda e inicializou o leitor da chave pública, sem expor conteúdo. Nenhuma rede real foi modificada. Revisão independente sem bloqueios; depende de desktop empacotado para entrega e Windows real para integração.

# Revisão noturna — item 2 (27/11/2026)

Ponte de notificação Android inclui silent booleano, ignorável pelo APK antigo; comportamento nativo só muda após APK compatível. Teste vermelho antes (undefined em vez de true), verde depois; npm test 81/81, check-unread local/servidor e test:browser passaram. Revisão independente sem bloqueios; android/roda.patch intacto.

# Revisão noturna — item 1 (27/11/2026)

Atalhos globais reservados só em chamada; saída/logout libera e retorno restaura. Teste novo vermelho antes (F8 registrado sem chamada), verde depois. npm test 80/80, test:browser, check-global-shortcuts e check-sound-shortcuts passaram. Revisão independente sem achados. Só public/, sem publicação; reserva real no Windows ainda depende de aparelho.
# Atualização — 27/11/2026 (correções web/servidor da revisão noturna)

- Gates finais da revisão: 12/12 comandos passaram; npm test 81/81. Revisão independente sem achados residuais após corrigir enumeração tardia de B1, ordem welcome/histórico de B2 e prova de dedup de T1. Evidências/TDD em `docs/funcionalidades/revisao-noturna/correcoes-web-servidor.md`; sem implantação.
- B4: SQLite usa função determinística roda_lower com a mesma conversão Unicode do cliente antes de LIMIT, sem remover acentos e sem migração/dependência. message-search.test falhou antes (0 em vez de 100), passou após correção (caixa PT/Unicode, paginação, SQL parametrizado); npm test 81/81 e check-history-pagination passaram.
- B3: histórico retorna historyCursor opcional (created,rowid); novo cliente usa cursor e mantém before, servidor aceita cliente antigo. message-history.test e check-history-pagination falharam antes (cursor ausente, 100 em vez de 200); depois passaram com empate/exclusão/DM negada/cursor inválido e fallback sem cursor. npm test 80/80 e check-chat-sync passaram.
- T1: teste de denoise verifica active/microphone/muted/deafened, identidade dos tracks e deduplicação semântica; nenhum código do app alterado por T1. Antes falhava Expected 3 / Received 4; depois passou inteiro, npm test 79/79 e android-call-bridge passaram. Android físico não validado.
- B2: recuperação repete /me e histórico, reutilizando socket aberto e ignorando respostas antigas. check-reconnect-history falhou antes (mensagem offline ausente), passou após falhas simuladas em /me e histórico sem sockets extras; npm test 79/79 e check-call-rejoin passaram.
- B6: navegar invalida a geração do upload e desbloqueia o compositor; finally antigo não afeta geração nova. check-upload-navigation falhou antes (prévia antigo.txt visível após A→B→A), passou depois; npm test 79/79 e check-chat-sync passaram.
- B5: guarda de envio antes do primeiro await; canal/anexo/geração capturados preservam rascunho novo. check-message-submit: vermelho com 2 mensagens em vez de 1, depois verde (inclui falha/repetição e troca de canal); npm test 79/79 e check-chat-sync passaram.
- B1: prévias de microfone e câmera bloqueiam aberturas concorrentes e liberam captura ao fechar/cancelar/falhar. TDD: check-settings-capture-lifecycle falhou antes (tracks ativos em ambas e falha de worklet), passou depois; npm test 79/79 e check-settings-window passaram.
- Mudanças isoladas na branch `revisao-noturna`; sem implantação. Captura sintética não substitui hardware real.

# Atualização — 13/11/2026 (nivelador de voz na recepção)

- Voz baixa em todos os clientes: microfones crus (ganho automático e compressor desligados por padrão) chegavam a −30/−40 dBFS e nada normalizava o nível; 200% são só +6 dB.
- Novo `public/leveler-worklet.js` (estilo AGC2 do WebRTC) por participante, antes do volume do usuário e do limitador: mede a fala, sobe até +24 dB rumo a −20 dBFS, segura o ganho no silêncio e não amplifica ruído. Opção "Nivelar volume das vozes recebidas" (ligada por padrão) em Configurações → Voz. Tela compartilhada não passa pelo nivelador.
- Validado: `npm test` 79/79; chamada real com 2 clientes (`check-leveler-call`): voz a −41,7 dB chega a −21,5 dB (+20 dB); `check-voice-leveler` (−40 → −20 dBFS, ruído −65 e voz −10 sem ganho); `check-playback-limiter`, `test:browser`, `test:calls`, `android-call-bridge`.
- Só `public/`: chega na hora para navegador, desktop e Android, sem APK nem reinício do servidor.
- Aprendizado: `assert.deepEqual` falhando em arrays de áudio grandes monta um diff de vários GB; o `systemd-oomd` derrubou o Alethe inteiro. Comparar amostras com laço próprio.

# Atualização — 07/11/2026 (volume da chamada e chamada estável no Android — F10; Android 0.4.11)

Relato: voz muito baixa no celular (175%/200% quase não mudam, viva-voz baixo) e a chamada saindo sozinha.
Combinado em `docs/funcionalidades/F10-volume-e-queda-android.md`; plano `docs/superpowers/plans/2026-11-07-volume-e-queda-android.md`.
Causas achadas no código: o Chromium da WebView toca a chamada como voz de chamada (`MODE_IN_COMMUNICATION`), mas as
teclas iam para o volume de mídia e o viva-voz forçava `MODE_NORMAL`; o reforço era ganho puro (corta o pico); e o app
voltava para o início e recarregava a página (`loadUrl`) sempre que o Tailscale piscava ou recriava o túnel.
**Cliente web** (chega na hora, funciona com o servidor atual; Codex + correção do orquestrador): saída da chamada passa
por barramento e limitador (−3 dBFS, 20:1, 3 ms/150 ms) — em 100% idêntico, com ganho 3,5× pico 0,93 e RMS +5,3 dB sem
cortar; `restartIce` após 4 s em `disconnected` (antes só em `failed`), repetindo se o reinício renegociou e falhou.
**APK 0.4.11** (Claude; revisão cruzada do Codex com 4 achados, 3 corrigidos): teclas de volume no volume de chamada
durante a chamada; viva-voz troca só o dispositivo e mantém o modo de chamada no Android 13+ (≤12: `MODE_NORMAL` só com
viva-voz, como o Element X); queda/troca da VPN com a página carregada mantém a página e só religa o túnel; Conectar não
recarrega página preservada; rede selecionada sem endereços conta como queda; logs `RodaCall` ("VPN lost", "page kept").
Validado (TMPDIR=/tmp): `npm test` (73), `check-playback-limiter` (novo), `test:browser`, `test:calls`, `test:six`,
`android-call-bridge`, `android-tunnel-browser`, `check-call-rejoin`, `check-call-updates`; Gradle `testDebugUnitTest`
(11 testes Roda) e `compileReleaseKotlin`; `roda.patch` regenerado e conferido com `git apply --check` na revisão
fixada; APK assinado com o certificado fixado, versionCode 299010390 (> 298881570). **Publicado em 07/11/2026** (autorizado pelo Natan); download HTTPS conferido por SHA-256.
Limitação: os testes Kotlin cobrem a política pura, não a Activity inteira (exigiria Robolectric).
Depende do celular real: volume do viva-voz e das teclas, oscilação de rede e segundo plano no aparelho dela.

# Atualização — 29/10/2026 (notificações de mensagem e não lidas — N9; Android 0.4.10, desktop 0.3.6)

Combinado em `docs/funcionalidades/N9-notificacoes.md`; plano `docs/superpowers/plans/2026-10-29-notificacoes.md`.
**Cliente web** (`public/unread.js`, `public/notify.js`, Claude Code 2): número âmbar em cada canal/sala/DM ("99+"),
total no ☰ do celular e no título "(N) TAV"; marca lida ao ver o canal com a janela visível e focada; "tlim" por
WebAudio com o app visível em outro canal (não no chat da sala em que se está na chamada); notificação "Bia em #geral"
+ começo da mensagem, tocar abre o canal; chaves "Notificações de mensagens" e "Som de mensagem" em Configurações ›
Aparência; respeita Não perturbe. Saída: ponte Android `rodaNotify`, ponte desktop `rodaDesktopNotify` ou
`Notification` do navegador.
**Servidor** (Codex; **precisa reiniciar** para valer): tabela `reads`, `GET /api/unread` (com `at`: conta mensagens
criadas antes dele), `POST /api/channels/:id/read` (marco monotônico, evento `read` só aos sockets da pessoa), evento de
mensagem com `new: true` só na criação. Migração inicia todos os pares existentes como lidos. **Com o servidor antigo**
(o que está rodando) o cliente conta por aparelho em `localStorage` — já em produção, pois `public/` é servido do disco.
**Desktop 0.3.6** (outro Claude): notificação nativa (silenciosa quando a página já tocou o tlim), clique traz a janela e
abre o canal, `setBadgeCount`, bolinha âmbar na barra do Windows, janela pisca; AppUserModelID `br.natan.roda` gravado no
atalho do menu Iniciar ao abrir. Empacotador deixava entrar `.alethe/` (worktrees dos agentes), `graphify-out/` e o
relatório local no pacote: excluídos, com `test/pack-ignore.test.js`. Instaladores Windows anteriores podem conter essas
pastas (sem `.env`/`data/`, que nunca são copiados para worktrees). Publicado: Windows 0.3.6 (download HTTPS conferido
por tamanho e SHA-256). Linux: não reinstalado porque o TAV estava aberto — rodar `node scripts/instalar-linux.mjs`.
**Android 0.4.10** (Codex): `RodaMessageNotifier` (canal "Mensagens do TAV", alta prioridade, uma notificação por canal
com contador, tela de bloqueio "Nova mensagem no TAV"), ponte `rodaNotify` com as checagens do `rodaCall`, toque abre o
canal (`roda-native-open-channel`), pede POST_NOTIFICATIONS ao carregar a página. Mesmo certificado do 0.4.9,
versionCode 298881570; publicado e download conferido. `android/roda.patch` regenerado e aplicado limpo na revisão fixada.
**Revisão** (Codex, 3 rodadas): 8 + 2 + 3 achados (marcos truncados em 32 bits, contagem dupla por reação, eventos
durante a carga, `read` antigo apagando mais novas, abrir canal antes do login, som duplicado, total > 9999...), todos
corrigidos com teste (`check-unread` reproduz a corrida da carga e falha no código antigo).
Validado (TMPDIR=/tmp): `npm test` (64), `test:browser`, `test:calls`, `check-unread` (modo local e servidor),
`check-chat-sync`, `check-call-rejoin`, `check-mobile-drawer`, `check-sidebar`, `check-chat-drawer`, `check-taverna-ui`,
`check-stream-controls`, `android-call-bridge`, `test:desktop` (Linux), `compileReleaseKotlin` + `assembleRelease`.
**Depende de hardware real:** notificação e toque no Android físico (inclusive se o WebView entrega mensagens com o app
em segundo plano fora de chamada), toast e barra de tarefas no Windows real, notificação no KDE.
**Pendente:** reiniciar o servidor (pedir ao Natan) para ligar a sincronização entre aparelhos.

# Atualização — 29/10/2026 (visual Carvão, N8)

Escolhido pelo Natan entre 3 versões no canvas (https://claude.ai/artifact/1G2QXoj79gNfCYvHSu5WBL): **A · Carvão**.
Paleta carvão quente + âmbar, sem roxo; canal selecionado com fundo neutro (sem faixa dourada); Cinzel só no
logo e no nome do canal; seções "Canais de texto / Canais de voz / Mensagens diretas"; pessoas em
"Na taverna — N" / "Fora — N"; campo "Conversar em #canal" (DM "Conversar com…", voz "Conversar na…"); grupo
"A Taverna" (ícone T); sem "O papo começa aqui", "Seu grupo, sua conversa", "Só quem foi convidado" nem os
rótulos em caixa alta acima dos títulos; caneca no botão de sons; AO VIVO, desligar e mudo em brasa;
"Conectado" em verde. Paleta pelo Claude Code 2, textos pelo Codex, revisão cruzada do Codex (5 achados de
contraste/cor, corrigidos).
Validado (TMPDIR=/tmp): `npm test` (52), sintaxe, `test:browser`, `test:calls`, `android-call-bridge`, novo
`check-carvao-visual` e `check-taverna-ui` atualizado (ambos falham no código antigo), `check-sidebar`,
`check-mobile-drawer`, `check-chat-drawer`, `check-settings-window`, `check-profile-card`, `check-sounds-login`,
`check-call-grid`, `check-stream-controls`, `check-sound-library`, `check-shared-sound-controls`,
`check-watch-stream`, `check-mobile-fullscreen`, `check-participant-menu`, `check-message-render`; capturas revistas.
Pendente: etapa 2 (nomes editáveis, exige reiniciar o servidor); "pedrinhas" decorativas da tela de login;
`scripts/capturas.mjs` trava no passo 11-celular-chat (já travava antes).

# Atualização — 29/10/2026 (chamada volta sozinha após queda; chat sincronizado)

Chamada: quando a conexão com o servidor cai (rede oscilando, Android trocando de app), o app agora
guarda a intenção de ficar na sala e reentra sozinho ao reconectar, mantendo mudo e ensurdecer
(câmera e tela não voltam sozinhas). Desistir: desligar (no app ou na notificação do Android), sair da
conta ou 3 min desde a primeira queda. Durante a espera a ponte Android continua dizendo "chamada
ativa com microfone", para o serviço em primeiro plano não parar (o Android não deixa religá-lo do
segundo plano). Só cliente (`public/app.js`, `public/android-call.js`); funciona com o servidor atual.
Chat (`public/app.js`): mensagem que chega durante o carregamento do histórico não some mais (sem
duplicar nem desordenar); "carregar anteriores" de outro canal é descartado; arquivo acima de 20 MB
não trava mais o envio; mensagem dos outros não puxa a tela para o fim enquanto você lê as antigas.
Revisão cruzada (Codex) achou 6 problemas na primeira versão; todos corrigidos e cobertos.
Validado (TMPDIR=/tmp): `npm test` (52), sintaxe, `test:browser`, `test:calls`, `test:six`, novos
`check-call-rejoin` e `check-chat-sync` (ambos falham no código antigo), `android-call-bridge` (queda
mantém o serviço; desligar pela notificação cancela), `check-message-render`, `check-chat-position`,
`check-chat-drawer`, `check-stream-controls`.
Depende de aparelho real: troca de app no Android com a VPN embutida, Doze/economia de bateria.

# Atualização — 29/10/2026 (controles em tela cheia na transmissão)

Bug relatado: em tela cheia vendo uma transmissão, a barra de controles (mic, ensurdecer, câmera, tela,
desligar) não aparecia e os botões do canto superior direito do vídeo respondiam mal. Causa: a barra
`#call-controls` fica fora do elemento em tela cheia (`#videos`), então ficava escondida/coberta; os botões
do canto dependiam de hover e eram pequenos. Na página normal (desktop e 390 px) a barra já aparecia.
- `public/call-fullscreen.js`: na tela cheia (nativa ou o modo expandido do Android) a barra entra no
  `#videos`, flutua por cima e some após 3 s parado; volta ao mexer o mouse, tocar ou teclar. Ao sair
  (ou ao desligar a chamada) ela volta para o lugar.
- `public/call.js`: a limpeza dos tiles só remove `.video-tile` (não apaga a barra emprestada).
- `public/style.css`: barra sobreposta, botões do canto sempre visíveis no tile focado, com 40 px.
Validado: `npm test` (52, com `TMPDIR=/tmp`; o TMPDIR do Alethe fica em `~/.cache` e o `send` devolve 404
para caminhos com pasta oculta, o que quebra 3 testes de servidor só nesse ambiente), novo
`test/check-stream-controls.mjs` (falha no código antigo em "barra (tela cheia)"), `test:browser`,
`test:calls`, `check-call-grid`, `check-mobile-fullscreen`, `check-watch-stream`, `check-panel-resize`,
`check-chat-drawer`, `check-mobile-drawer`, `check-participant-menu`, `check-call-updates`.
Depende de aparelho real: tela cheia no WebView do Android físico.

# Atualização — 20/10/2026 (nome TAV · Taverna Ao Vivo)

Nome visível agora é **TAV** (Tav do Baldur's Gate 3 + "Taverna Ao Vivo"). Marca escolhida: versão 9 "T · A · V" do
canvas (letras em Cinzel ouro chapado separadas por losangos, "Taverna Ao Vivo" embaixo), ao lado do D20 da tiefling,
no login e na barra lateral. Título da página, da janela e do menu do app de computador, página de conexão, grupo
das configurações, textos que citavam "a Taverna", nome do arquivo de gravação (`TAV-…webm`) e `Name=TAV` no
instalador Linux. Contas, IDs, pacote e atualizadores não mudam. Ícone do app continua o mesmo.
Detalhes escondidos: sozinho na sala ("Tem algum vivo? Por enquanto só você na sala."), Voz e vídeo → teste do
microfone ("Testa a voz"), reconexão ("Todo aventureiro volta…" no aviso e na dica do status).
Validado: `npm test` (52), `check-taverna-ui`, `check-settings-window`, `check-sidebar` (sala vazia),
`check-mobile-drawer`, `check-profile-card`, `check-chat-drawer`, `test:browser`, `test:desktop`.
Sem teste automático: o texto da reconexão (exige derrubar o WebSocket). APK e .exe ainda dizem "Taverna"/"Roda".

# Atualização — 20/10/2026 (logo novo: tiefling no D20)

Escolhido pelo Natan: "S1 · Ouro na madeira" (canvas https://claude.ai/artifact/YGNCTnEcuvzC41VN8KXB4j).
Silhueta gerada no ChatGPT, vetorizada com potrace; o braço com a caneca, os chifres e a cauda saem do D20 com
sombra (recorte por um polígono único; `rect` menos polígono deixava uma linha fina no Chrome).
- `public/logo.svg`: marca no login (64 px) e na barra lateral (52 px) no lugar do hexágono "20"; favicon.
- `desktop/icon.png` (512 px): ícone da janela; `scripts/instalar-linux.mjs` instala em `hicolor` e usa `Icon=roda-privada`.
Validado: `test/logo.test.js` (SVG sem script nem referência externa, favicon e marca), `npm test` (52), telas
da Taverna, barra lateral, gaveta, configurações, `test:desktop`. Ícone do .exe do Windows e do Android: ainda o antigo.

# Atualização — 20/10/2026 (atalhos globais no Linux/Wayland: causa e correção)

Causa: o portal `GlobalShortcuts` do KDE recusava com "An app id is required". O Electron se identifica pelo nome do
`package.json` (`roda-privada`) e o portal exige `roda-privada.desktop`; o atalho instalado era `roda.desktop`.
`globalShortcut.register` devolve `true` mesmo assim, então a Taverna não avisava nada.
Correção: `scripts/instalar-linux.mjs` gera o app (`pack:linux`), instala em `~/.local/share/roda-desktop` (anterior
em `.anterior`) e grava `roda-privada.desktop` (Name=Taverna), removendo o `roda.desktop` antigo.
No PC do Natan: `.desktop` trocado e app reiniciado; o KDE registrou o grupo "Taverna" com Ctrl+1 (visto por
`dbus-monitor` e em `~/.config/kglobalshortcutsrc`). Teste: `test/linux-install.test.js`. O Natan testou: **continua não funcionando**
fora de foco. Ele decidiu deixar de lado ("feature boba"). Próximo passo, se voltar: ver no `dbus-monitor` se o
portal envia `Activated` ao apertar a tecla.

# Atualização — 20/10/2026 (app de computador 0.3.5 instalado no PC do Natan)

Gerado com `npm run pack:linux` e instalado em `~/.local/share/roda-desktop` (pasta comum, não AppImage; atalho
"Taverna" em `~/.local/share/applications/roda.desktop`). A 0.3.3 ficou em `~/.local/share/roda-desktop.0.3.3-antigo`.
Não foi publicado para os amigos. Empacotador agora exclui `.claude`, `.superpowers` (tinha `.last-token` local),
`.git*` e scripts de servidor, que entravam no pacote. Pacotes Windows antigos podem conter essas pastas.
Validado: `npm run test:desktop` e `npm test` (48). Atalhos globais no KDE/Wayland: falta o Natan testar com jogo.

# Atualização — 20/10/2026 (Taverna, parte 6: celular)

**Gaveta de canais:** até 650 px a barra de canais deixou de ser uma coluna espremida de 135 px. Começa fechada, o ☰
abre por cima do chat (até 300 px, com fundo escurecido) e fecha ao escolher canal, sala, DM, perfil ou
configurações, ao tocar fora ou com Esc. Microfone e fone do rodapé não fecham. Fechada, fica `inert`.
**Áudio desligado:** na sala de voz da barra lateral aparecem microfone e fone riscados (antes só o fone).
**Viva-voz (Android):** ícone desenhado como os outros botões, junto de microfone e fone; aceso quando ligado.
**Trocar câmera:** botão "Trocar câmera" no seu próprio quadro (Android e celular), com o nome da câmera de destino
para leitores de tela; o botão da barra continua.
Android recebe tudo sem APK novo (a WebView carrega `public/` do servidor).
Validado: `npm test` (48), `test:browser`, `test:calls`, `test:six`, `android-call-bridge`, `check-mobile-drawer`
(novo), `check-sidebar`, painéis/chat/grade/menu/tela cheia. Pendente de hardware: uso num Android físico.

# Atualização — 20/10/2026 (galeria de imagens dos sons)

Sons podem usar uma imagem no lugar do emoji. As imagens ficam numa **galeria do grupo** (seção "Imagens do grupo"
no seletor do painel de sons): PNG/JPG/WebP recortadas em 128×128 no navegador, ou GIF animado até 1 MB e 256×256;
até 200 imagens; quem enviou ou o admin remove (o som volta a ficar sem ícone). A imagem aparece na lista e no selo
do quadro de quem toca. Servidor: tabela `sound_icons`, coluna `soundboard.icon`, rotas `/api/sound-icons`.
Validado: `test/sound-icons.test.js`, `check-emoji-picker` (envio, reuso, selo), testes de som, `test:browser`,
`test:calls`, `npm test` (48). Servidor reiniciado.

# Atualização — 20/10/2026 (emojis e som no quadro)

**Emojis:** 1870 emojis padrão (Unicode 15.1/CLDR 46 em português, até Emoji 15.0, sem variações de tom de pele),
gerados por `scripts/gerar-emojis.mjs` em `public/vendor/emoji/` (fontes e hashes em `SOURCE.json`). Um seletor só,
com busca em português, categorias e recentes, usado em: mensagem, reações (qualquer emoji; máximo 20 diferentes
por mensagem), emoji do perfil e emoji de cada som (escolhido ao salvar; autor ou admin troca depois). GIFs e
emojis de imagem ficaram fora, a pedido do Natan.

**Som no quadro:** quem toca um som ganha um selo "😂 Risada" no canto do quadro na chamada.

Atalho global no Linux não funcionou porque o app instalado é o 0.3.3 (sem atalhos globais); testar com
`npm run desktop` ou o 0.3.5 quando publicado.

Validado: `npm test` (46), `check-emoji-picker`, `check-message-render`, `check-sound-shortcuts`, testes de som,
configurações, perfil, barra lateral, `test:browser`, `test:calls`. Servidor reiniciado.

# Atualização — 20/10/2026 (Taverna, parte 5: sons e transmissão)

**Painel de sons:** o botão do seu som vira "Parar" enquanto toca; cada som mostra quem está tocando. Cada pessoa grava
os próprios atalhos (um por som e um "Parar meu som"), salvos no aparelho. Teclas de digitação exigem Ctrl/Alt/Super.
No app de computador 0.3.5 os atalhos são globais (`globalShortcut`, portal do Wayland); o que o sistema recusar avisa e
continua valendo com a Taverna em foco. No navegador e no Android, só em foco. Também em Configurações → Atalhos.

**Transmissão sob demanda:** a tela só vai para quem clica em **Assistir** (pedido pelo canal `signal`, sem passar
pelo servidor). Quadro "AO VIVO" com Assistir e olhinho com o número; quem assiste tem "Parar de assistir". Quem
transmite escolhe em Configurações → Transmissão entre olhinho e fotos (tamanho 20–56 px, transparência 0–80%). O
selo AO VIVO da barra lateral mostra quantos assistem e, clicado, entra na sala e assiste. Trocar a fonte mantém quem
assiste. Servidor: `media.viewers` (0–5), reiniciado em 20/10.

Validado: `npm test` (41); `check-sound-shortcuts`, `check-global-shortcuts` (ponte simulada), `check-watch-stream`
(3 navegadores), `test:desktop` (Electron real, sem registrar atalho no sistema), `test:six` (5 clicam Assistir),
`test:browser`, `test:calls`, ponte Android, sidebar e demais checks de chamada. **Pendente de hardware/uso real:**
atalho global no KDE/Wayland (diálogo do sistema) e no Windows; app 0.3.5 ainda **não publicado**.

# Correção — 20/10/2026 (quadros da chamada)

Sozinho na chamada, o próprio quadro ocupava a largura toda (916×573 px) e o painel ganhava barra de rolagem
com o chat aberto. Causa: grade `auto-fit` esticava a única coluna e a altura vinha da largura; o painel não tinha
altura própria. Agora o painel tem altura (55% com o chat embaixo, ajustável) e `public/call-grid.js` calcula o
maior quadro que cabe sem rolar, limitado a 640 px. O modo destacado e a tela cheia não mudam.
Teste: `test/check-call-grid.mjs` (1 e 2 pessoas, chat aberto/recolhido, celular). Também passaram `npm test`,
`test:browser`, `test:calls`, `test:six`, ponte Android, tela cheia no celular, painéis, gaveta e menu do participante.

# Atualização — 20/10/2026 (Taverna, parte 4)

**Configurações em páginas** numa janela grande (menu: Você → Minha conta, Perfil; Chamada → Voz e vídeo,
Câmera, Transmissão, Atalhos, Sons; Taverna → Aparência; Sair da conta). Sem botão de salvar: cada ajuste
vale na hora, em fila (o microfone não reabre em paralelo); se falhar, o controle volta ao valor anterior.
Perfil continua com "Salvar perfil" e a janela fica aberta depois de salvar.

**Chat da chamada em gaveta**: alça só com uma seta na borda (para cima embaixo, para a esquerda à direita, para a direita à esquerda; sem texto, a pedido do Natan) com contador de
mensagens novas; começa recolhido na primeira chamada e depois lembra. Posição do chat, "abrir sozinho
quando chega mensagem" e "reduzir movimento" ficam em Aparência. Só cliente; nada muda no servidor.

Validado: `npm test` (37); novos `check-settings-window.mjs` e `check-chat-drawer.mjs`; ajustados
`check-chat-position`, `check-chat-resize`, `check-profile-card`, `check-sidebar`, `check-taverna-ui`,
`call-features`, `check-denoise-call`; também `test:browser`, `test:calls`, `test:six`, `android-call-bridge`,
`check-participant-menu`, `check-compressor`, `check-call-updates`, `check-panel-resize`,
`check-mobile-fullscreen`, `check-dm-ring`, `check-sounds-login`, `check-message-render`, sons. Capturas revisadas.
Uso real pendente; desktop Electron não reexecutado (sem mudança em `desktop/`).

# Atualização — 20/10/2026 (Taverna, parte 3)

Servidor de produção reiniciado às 16:34 (systemd `roda-server.service`) com o código das partes 1 e 2:
status novos, ícones de mudo/transmissão na barra lateral e toque de chamada em DM ativos.

Perfil com **banner** (imagem recortada 5:2 ou GIF animado, ou uma cor; sem nenhum dos dois, gradiente
do tema) e **título** opcional. Clicar no nome ou na foto de quem escreveu, na lista de membros ou no
menu do participante abre o **cartão de perfil** (banner, foto, nome, título, @usuário, status, bio,
Enviar mensagem). O próprio cartão leva ao editor, que mostra a prévia ao vivo.

Validado: `npm test` (37), `test/profile-banner.test.js`, `test/check-profile-card.mjs`,
`check-sidebar`, `check-taverna-ui`, `check-message-render`, `check-participant-menu`,
`check-sounds-login`, `npm run test:browser`; capturas revisadas. Cliente novo com servidor antigo:
o banner pede reinício do servidor; título/cor são ignorados. Uso real pelos amigos pendente.

# Atualização — 10/10/2026

Cadastro sem convite ativado nesta instalação e conferido pelo HTTPS. Novas
contas recebem o papel de membro; o administrador existente é preservado.
A interface mostra **Criar conta** e **Compartilhar acesso**, sem pedir código.
Verificações cobriram permissões, cadastro na interface móvel e autenticação.

Acesso privado HTTPS ativado em `https://natan.tailcdc9d1.ts.net` via Tailscale
Serve, com backend em localhost. Página e API verificadas com certificado válido.
Os amigos ainda precisam entrar na rede e validar as chamadas entre dispositivos.
Use conta normal no endereço HTTPS; o perfil de teste sem senha fica desabilitado
nesse modo. No desktop: **Roda → Trocar servidor** e informar o novo endereço.

Perfil de teste local adicionado e habilitado: botões na entrada e na barra
lateral, conta de membro sem senha, acesso limitado ao anfitrião local e
revogação quando o recurso é desativado. Entrada pela interface e controles de
acesso foram verificados. Lista consolidada em [INVENTARIO.md](INVENTARIO.md).

Roda 0.2.0 amplia as chamadas conforme [CHAMADAS.md](CHAMADAS.md).

Validação da versão 0.2.0: quatro testes de servidor/ciclo de mídia passaram; dois navegadores trocaram áudio, câmera e tela; as verificações novas cobriram fundo segmentado, ajustes ao vivo, volume por participante, desativação de áudio, gravação e troca de tela. Seis clientes simulados formaram 30 conexões e cinco receberam a tela. O cliente Linux foi executado com mídia sintética. Windows foi empacotado, sem execução em Windows real; áudio de sistema Linux/Windows ainda exige validação física.

A senha mínima agora é de 8 caracteres. O estado abaixo registra a entrega anterior; não descreve a situação atual de contas nem de processos abertos.

---

# Estado da entrega — 09/10/2026

## Entregue

Versão 0.1.0 funcional na pasta `~/Projetos/roda`. Servidor local iniciado em `http://127.0.0.1:4317`; cliente Linux aberto na tela de conexão. Nenhuma conta de produção foi criada pelo assistente. Convite administrativo de uso único em `data/primeiro-convite.txt`.

Pacotes portáteis e hashes em `dist/`: Linux x64 `.tar.gz` e Windows x64 `.zip`. Inspeção do conteúdo dos dois `app.asar` confirmou exclusão do banco, convites, `.env`, testes e evidências.

## Validação executada

- `npm test`: 3 testes passaram, incluindo fluxo integrado de contas/permissões/DMs/arquivos/sessões/WebSocket/persistência e duas condições de corrida de captura.
- `npm run test:browser`: passou com dois contextos isolados; cadastro pela interface, chat, anexo, neutralização de HTML, áudio RTP, vídeo decodificado em ambos, tela e câmera simultâneas, silenciar, sair, layout de 390 px.
- `npm run test:six`: passou com seis contextos na mesma máquina; 30 conexões de peers conectadas, tela recebida e decodificada por cinco receptores, sétimo participante rejeitado.
- `npm run test:desktop`: passou no pacote Linux; login, conexão WebSocket, sandbox, isolamento, ausência de Node no renderer, pedido de consentimento e dispositivos sintéticos de microfone/câmera.
- `npm audit`: zero vulnerabilidades reportadas nas dependências instaladas no momento da verificação. Isso não é uma auditoria de segurança do aplicativo.

A falha inicial de conexão com múltiplos peers foi corrigida designando um único iniciador da primeira oferta de cada par. A negociação posterior mantém tratamento de colisões para câmera/tela simultâneas. Os testes de dois e seis clientes passaram após a correção.

## Pendências concretas

1. Usuário escolheu Tailscale. Ainda falta configurar a rede e adicionar os participantes. Roteiro privado em `REDE-PRIVADA.md`.
2. Configurar endereço HTTPS e conectividade de mídia para computadores distintos; TURN pode ser necessário. Coturn/Cloudflare não provisionados.
3. Executar pacote em Windows real, testar microfone/câmera físicos e áudio de tela, principalmente no Linux/Wayland. A execução desktop validada foi Linux e a mídia era sintética.
4. Testar seis computadores e diferentes provedores. Se a malha pesar no upload, escolher SFU.
5. Expandir funcionalidades conforme a lista em `ARQUITETURA.md`.

O usuário confirmou: até seis pessoas, PC pode permanecer ligado, Windows e Linux; celular pode usar navegador. Nome Roda é provisório.


## Aplicativos com conexão privada — 11/10/2026, versão 0.3.0

- Instalador Windows gerado em `dist/Roda-0.3.0-Windows-Instalador.exe`: instala Roda por usuário e baixa o MSI oficial do Tailscale com checksum/assinatura verificados; pede UAC para o componente. Launcher reconecta rede parada, inicia autenticação individual no primeiro uso e abre o servidor privado quando a rede está pronta.
- APK release assinado em `dist/Roda-0.3.0-Android.apk`: applicationId br.roda.app, VPN nativa integrada usando fork fixado do cliente Android Tailscale BSD-3-Clause, interface WebView HTTPS com permissões de microfone/câmera restritas ao servidor, seletor de arquivos e recuperação de erro. Assinatura própria preservada fora dos pacotes, em data/android-signing.
- Android: mínimo API 26, alvo 36, bibliotecas ARM32/ARM64/x86/x86_64. Ainda sem compartilhamento da própria tela via MediaProjection e sem serviço de chamadas em segundo plano. Login local é o caminho previsto; OAuth/saída Bluetooth/downloads de mídia precisam de adaptação/validação Android.
- Fonte Android reproduzível via android/roda.patch e commit em android/UPSTREAM.md. Scripts de compilação em scripts/build-android.sh e scripts/build-windows.sh. Guia de uso e limites: docs/APLICATIVOS.md.
- Verificações concluídas: assembleDebug/assembleRelease + lint vital Android; assinatura APK v2/v3; manifesto/launcher/arquiteturas/licenças; compilação NSIS sem avisos; ausência de dados privados no pacote Windows; teste desktop Linux de login/WebSocket/isolamento/mídia sintética; 5 testes de lógica do cliente Windows; launcher com conexão automática/troca manual/retentativa. Servidor HTTPS respondeu 200.
- Limite da validação: nenhum Android físico nem Windows real conectado neste ambiente. A instalação, VPN e chamadas reais entre esses aparelhos ainda precisam de validação. Não foi provisionada conta, auth key ou alteração na rede dos amigos.


## Android 0.3.1 — erro de DNS no WebView

Usuário relatou ERR_NAME_NOT_RESOLVED no Roda, com o mesmo endereço funcionando no Chrome do celular. Servidor respondeu HTTPS 200; Moto G84 conectado na tailnet e respondeu ao ping. Falha isolada ao navegador interno, sem evidência de indisponibilidade do servidor ou de DNS quebrado em todo o celular.

RodaActivity agora aguarda uma rede VPN com DNS disponível, associa o processo à rede VPN e só depois cria o WebView. Remove a associação ao perder a rede/destruir a Activity. Transporte Go da VPN mantém os sockets protegidos e explicitamente associados à rede física. A interface também apresenta os códigos de falha de carregamento e mantém cancelamento de erro TLS.

Artefato: dist/Roda-0.3.1-Android.apk. assembleRelease e lint vital passaram; assinatura validada e comparada com 0.3.0; versionCode crescente e mesmo applicationId permitem atualização sobre o APK atual. Ainda falta confirmar no aparelho que a mudança resolve o erro relatado. Nenhuma configuração global de DNS, conta ou servidor foi alterada.


## Android 0.4.0 — atualizações pelo próprio aplicativo

APK compilado, assinado com a chave anterior e publicado em data/releases/android. Link privado estável: https://natan.tailcdc9d1.ts.net/api/updates/android/download. Servidor reiniciado para ativar os endpoints; não precisa de reinício a cada nova publicação.

RodaUpdater consulta o catálogo através da Network VPN, mostra nova versão, pede confirmação do download e oferece instalação separada para não interromper chamadas automaticamente. Confere HTTPS sem redirecionamentos, tamanho, SHA-256, packageName, versionCode crescente e certificado igual ao app instalado. Usa FileProvider restrito ao cache e a autorização REQUEST_INSTALL_PACKAGES. Instalação final é confirmada pelo Android. Não há ponte JavaScript para instalação.

Publicação: scripts/atualizar-android.sh VERSAO "Notas" compila/assina/publica. O publicador verifica assinatura com apksigner, certificado fixado em android/release-config.json, identidade release, tamanho e monotonicidade da versão; catálogo trocado atomicamente. Arquivos antigos persistem para downloads em andamento. O catálogo/download não exige login do chat, mas está na rede privada e sujeito ao host canônico; não expõe banco, chaves ou diretórios.

Validação: 14 testes Node passaram, incluindo feed, range, bytes exatos, host inválido, caminhos inválidos, metadados corrompidos, arquivo truncado e catálogo atualizado sem perder URL antiga. Publicador testado com APK válido, downgrade e arquivo inválido. Download HTTPS completo comparado com SHA-256 do APK publicado. assembleRelease/lint vital passaram; certificado igual ao 0.3.1 e versionCode maior. Fluxo de permissões/instalação no Android real ainda depende do teste no celular. Windows continua sem atualizador integrado.


## Android 0.4.1 — segunda correção da abertura pela VPN

O usuário reportou persistência do erro após a tentativa anterior. O servidor continuava respondendo por HTTPS e o telefone estava conectado à tailnet; nenhum telefone estava disponível por ADB. A versão instalada no telefone ainda não foi confirmada nesta etapa.

RodaActivity passa a configurar ProxyController antes de carregar a página, com um túnel CONNECT local limitado ao host natan.tailcdc9d1.ts.net:443. O IPv4 vem do mapa de peers autenticado da VPN e cada socket é associado à Network VPN. Não usa DNS para alcançar o servidor, nem IP fixo no APK, nem exceção de validação TLS. O atualizador usa o mesmo transporte. O botão Navegador abre o endereço privado no navegador padrão como alternativa.

Validação: testes Java de transporte binário bidirecional, half-close, rejeição de outros destinos/portas/métodos, limite de cabeçalho, falha de conexão e encerramento ao perder rede; curl HTTPS contra o servidor real pelo túnel; Chromium carregou login e catálogo de atualizações com DNS do servidor explicitamente desabilitado, sem ignorar certificado. A execução Android real, inclusive WebView, bindSocket e mídia, ainda depende da confirmação no celular.

Reprodução dos testes: bash scripts/test-android-tunnel.sh; node test/android-tunnel-browser.mjs (requer host privado ativo, JDK e Playwright instalados). APK 0.4.1 usa a mesma chave das versões anteriores.

Publicação concluída: Android 0.4.1, versionCode 298622390; assembleRelease/lint vital e verificação de assinatura passaram. O catálogo e o link estável HTTPS entregaram a nova versão; download completo conferido por tamanho e SHA-256 com o APK local.


## Android 0.4.2 — internet do celular ao conectar a VPN

Usuário confirmou que a rede integrada do Roda fazia também o Chrome perder acesso à internet; “Bloquear conexões sem VPN” já estava desativado. A VPN anterior incluía outros apps e o Roda associava todo o processo à Network VPN. A causa exata da falha no aparelho não foi observada por ADB.

IPNService agora inclui explicitamente só br.roda.app na VPN, mantendo DNS e rotas dos outros aplicativos fora dela. Removida a associação global do processo; o túnel HTTPS continua usando bindSocket na VPN. SettingsView informa o escopo fixo. O navegador externo não usa mais a rede integrada; removido o botão que abriria um endereço privado inacessível nesse modo. Atualizador nativo permanece.

Os testes de transporte e Chromium com DNS do servidor desativado passaram. Não havia Android conectado por ADB; roteamento por aplicativo e chamadas no aparelho ainda precisam de confirmação. Não foi alterada a rede do PC, nem habilitado exit node, nem alterado DNS global da tailnet.

Publicação concluída: Android 0.4.2, versionCode 298623120. assembleRelease/lint vital e assinatura verificados; download HTTPS completo corresponde por tamanho e SHA-256 ao APK local. Atualização disponível pelo próprio Roda.


## Android 0.4.3 — tela inicial e chat sem barras extras

Após captura do aparelho confirmando Roda 0.4.2 com chat aberto, o usuário pediu remover as barras Rede/Atualizações da conversa e reuni-las em uma tela inicial estilizada. Implementada RodaHomeView com identidade escura/verde, cartões, botões de rede e atualizador, e Entrar no Roda habilitado após carregar a página. A WebView ocupa toda a área do app no chat. Voltar retorna ao painel sem recarregar a conversa; uma segunda ação Voltar fecha a Activity. VPN perdida e erros de carregamento retornam ao painel.

Consulta manual do catálogo agora indica imediatamente que está verificando. O layout nativo é rolável para telas pequenas/fontes ampliadas e limita largura em tablets. O conteúdo web atrás do painel é ocultado para acessibilidade. Sem dispositivo Android conectado para inspeção visual ou teste de gestos/chamadas nesta etapa.

Publicada Android 0.4.3 (versionCode 298627210). assembleRelease/lint vital e assinatura verificados. Download HTTPS completo conferido com APK local por tamanho e SHA-256. Disponível no atualizador e em dist/Roda-0.4.3-Android.apk.


## Participantes no celular — interface web

O painel da galera era ocultado abaixo de 1100 px sem acesso alternativo. Adicionado botão de participantes na barra superior, ao lado de configurações, e painel lateral modal para celular/tablet. A mesma lista atualizada por presença é movida entre a coluna desktop e o painel móvel, preservando perfil e conversa privada. Fecha por X, toque no fundo ou Escape; usa diálogo nativo com foco modal, nome acessível e estado expandido. Ao abrir um perfil ou sair da conta, o painel fecha.

Validação Playwright com banco temporário: abrir por toque em 390 px, selecionar perfil e iniciar DM, fechar por três caminhos, retorno de foco, ausência de transbordamento em 320/360/650/800/1100 px, alternância para desktop 1440 px e volta preservando a lista; sem erros JavaScript. Captura em artifacts/mobile-participants.png e relatório em artifacts/mobile-participants-report.json. Arquivos confirmados no HTTPS privado. Mudança web entregue sem novo APK; exige recarregar a interface/reabrir o aplicativo.


## Conversas recolhíveis, chamada sem chat e fotos na grade

Interface web: botão de menu na barra superior recolhe/restaura a coluna de conversas; preferências ficam salvas neste dispositivo. A chamada ganha Esconder/Mostrar chat, preservando os controles e usando a área disponível para a grade. Ao navegar a um canal de texto, o chat volta a aparecer. Essas mudanças não removem streams nem renegociam mídia.

Os blocos de chamada usam a foto do perfil local e remoto; emoji fica como fallback. A grade atualiza ao alterar/remover foto, reaproveita a imagem entre renders e oculta o avatar quando a câmera está visível.

Validação: 14 testes Node passaram. Playwright com duas contas temporárias, microfones/câmeras sintéticos e conexão WebRTC verificou fotos decodificadas dos dois lados, troca de foto durante chamada, remoção/fallback, câmera ligada/desligada, painéis recolhidos sem interromper conexão, chat restaurado em texto e layouts 320/390/800/1440 px sem transbordamento. Evidências: artifacts/call-focus-report.json e artifacts/call-focus-mobile.png. Arquivos conferidos no HTTPS; nenhuma atualização de APK necessária.


## Android 0.4.4 — suporte ao segundo plano durante a chamada

Usuário pediu que trocar de aplicativo não encerre a call. Implementado RodaCallService com tipos mediaPlayback/microphone/camera, permissões correspondentes, notificação de chamada com retorno/encerramento, e wake lock parcial liberado ao parar (máximo 12 h). Estado de captura é enviado por ponte WebMessageListener restrita à origem principal, sem expor outros recursos nativos. A mensagem é deduplicada; silenciar preserva o tipo microfone enquanto o stream existe.

Activity mantém WebView ativa no onPause durante chamada/ingresso. Voltar da conversa abre o início, e dali minimiza se há chamada. O serviço não reinicia sozinho e termina se a tarefa for removida; force-stop, destruição da Activity e morte do processo continuam encerrando a sessão. A arquitetura segue baseada em WebRTC/WebView.

Teste Playwright com captura real sintética validou contrato de mensagens (início, mic, câmera, deduplicação, navegação), alerta de falha nativa e desligamento por evento da notificação; evidência artifacts/android-call-bridge-report.json. Nenhum Android físico disponível: não foi validado áudio bidirecional após Home/bloqueio nem comportamento sob Doze/economia de bateria. O teste em duas pessoas no aparelho continua necessário.

Publicação concluída: Android 0.4.4 (versionCode 298627400). assembleRelease/lint vital, assinatura, manifesto de serviço/permissões e download HTTPS completo verificados. Disponível pelo atualizador e em dist/Roda-0.4.4-Android.apk.


## Versionamento e correções de consistência — 20/10/2026

Projeto passou a usar git (branch `main`, local). O commit inicial registra o estado 0.3.3 antes destas mudanças.

- Os 13 testes `check-*.mjs` saíram de `artifacts/` (ignorado pelo git) para `test/`. `check-denoise` dependia de uma gravação em `/tmp` que não existia mais; agora gera uma voz sintética determinística.
- `/api/meta` respondia versão 0.2.0 fixa; agora lê o `package.json`. `test/version.test.js` também confere lockfile, preload e instalador Windows.
- ARQUITETURA.md dizia sessões de sete dias; o código usa 90 dias com renovação no máximo diária. Documentação corrigida e comportamento fixado em `test/session.test.js`. Prazo não foi alterado.
- Anexos guardam se são imagem (detectado pelo conteúdo no upload; anexos antigos calculados uma vez na leitura, arquivo ausente vira "não imagem" sem quebrar a conversa). O chat só pede prévia de imagens e reaproveita linhas de mensagens que não mudaram. Antes, cada mensagem nova recriava a lista inteira e cada anexo não-imagem gerava um pedido 415 sem cache.

Validação: `npm test`, testes de navegador, chamadas, seis participantes, ponte Android e os 14 `check-*`. Mudança de interface entregue pelo servidor; exige recarregar a página/app, sem novo APK ou instalador. Servidor em produção não foi reiniciado: a coluna nova é criada no próximo início. Até lá o cliente novo, sem o campo `image`, continua pedindo a prévia de todo anexo (comportamento anterior).

## Android 0.4.9 — chamada em segundo plano, notificação de controle e ícone TAV — 29/10/2026

**Relato:** ao abrir outro app, a voz parava de chegar na chamada e a pessoa aparecia como desconectada.
**Causa principal (já corrigida no cliente em `2e2d0a6`):** qualquer queda do WebSocket chamava `call.leave`, a ponte avisava o Android que a chamada tinha acabado, o serviço de primeiro plano era encerrado e a WebView pausada em segundo plano.
**Cliente web (sem APK):** durante a reconexão o microfone é mantido e reutilizado (o Android pode negar uma captura nova em segundo plano); queda durante a entrada também volta à sala; uma segunda queda durante a volta não perde a intenção; o prazo de 3 min cancela uma entrada pendente.
**APK 0.4.9:** notificação com Silenciar/Ativar microfone, Desativar/Ativar áudio e Desligar (atualiza sem reiniciar o serviço; eventos `roda-native-mute`/`roda-native-deafen`); `onRenderProcessGone` recria a WebView sem derrubar o app e a VPN (após crash, só recarrega quando a pessoa toca em Conectar rede); `configChanges` cobre modo escuro, fonte, idioma e teclado; logs `RodaCall` (`adb logcat -s RodaCall`). Nome do app "TAV", ícone adaptativo do brasão (`public/logo.svg`), tela inicial nativa nas cores Carvão.
`android/roda.patch` regenerado do vendor (estava atrás do 0.4.8: faltavam viva-voz e tela cheia) e conferido com `git apply --check` na revisão fixada.
Validação: `npm test` (52), `test:browser`, `test:calls`, `test:six`, `android-call-bridge`, `check-call-rejoin` (casos novos falham no código antigo), `check-chat-sync`, `check-stream-controls`, `check-carvao-visual`, `check-taverna-ui`, `check-mobile-drawer`; `compileReleaseKotlin` e `assembleRelease`; certificado igual ao 0.4.8, versionCode 298880420; download HTTPS conferido por tamanho e SHA-256. Revisão cruzada: Codex revisou a reconexão (2 achados) e o Kotlin (3 achados), todos corrigidos.
Pendente de hardware: nada foi testado num Android físico (troca de app, notificação, renderer morto, ícone no launcher).
