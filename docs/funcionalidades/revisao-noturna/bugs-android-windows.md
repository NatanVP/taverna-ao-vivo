# Android e desktop Windows — caça a bugs, Task 3

27/11/2026. Revisão somente de leitura do código, com este relatório como entrega. Nenhum APK compilado, nenhum instalador executado e nenhuma mudança de produto. Não houve acesso à produção, configuração da rede, `.env`, `data/` ou `desktop/update-public.pem`. Os testes usam seus diretórios temporários e portas efêmeras.

**Resultado:** há defeitos confirmados nas notificações Android, no ciclo de atalhos globais e na recuperação do launcher desktop; a atualização Windows também tem lacunas confirmadas de recuperação de falha. **Não foi comprovado que o 0.4.11 ainda reproduza o volume baixo ou a queda da chamada relatados pela pessoa do grupo do Natan.** Os riscos restantes de áudio/segundo plano estão separados como suspeitas, com roteiro para comprovação.

Severidade: **alta** = pode impedir uso ou interromper chamada/instalação; **média** = recurso falha ou incomoda com recuperação manual; **baixa** = limite de operação/diagnóstico. “Confirmado” qualifica o comportamento do código; consequências dependentes de sistema ou hardware são indicadas separadamente. Referências `android/roda.patch:N` usam as linhas do patch versionado, não as linhas Kotlin após aplicação.

## Base e método

- Lidos `.claude/CLAUDE.md`, `android/UPSTREAM.md`, `docs/funcionalidades/F10-volume-e-queda-android.md`, topo de `docs/ESTADO.md`, índice e passagem de N7. F10 descreve a correção de volume/canal, limitador e preservação da página; o topo do ESTADO registra também o nivelador de voz recebido, posterior ao APK.
- Graphify consultado antes da leitura ampla: `query_graph({question:"windows-updater capture-audio createAndroidCallBridge update-security",depth:1})`. Encontrou os módulos de atualização, captura e ponte, mas avisou `Grafo desatualizado (grafo a905456, HEAD 4ab7ef0); arquivos de código alterados: 9`. Linhas reconferidas diretamente.
- `git -C android/vendor/tailscale-android rev-parse HEAD` retornou `264102cc702fbd844e900227ee02e5cbb4d7f801`, igual a `android/UPSTREAM.md:5`. Isso confirma a revisão base, não a identidade do APK instalado no telefone. `android/vendor/tailscale-android/android/gradle.properties:1`: `androidApiLevel=36`; o build usa essa propriedade para target/compile SDK (`android/.../android/build.gradle.kts:19`, `:22`, `:27`), minSdk 26 em `:26`. Não inferir target SDK do APK publicado só pelo checkout.
- Leitura dirigida do patch: manifesto, Activity, serviço, política de rede, túnel, notificações e atualizador; leitura dos 11 arquivos `desktop/*.cjs`, exceto a chave PEM, e dos consumidores relevantes em `public/`. Nenhuma consulta ao serviço Tailscale ou à rede foi executada. Este é exame do código local, não certificação das regras de cada versão Android/Electron.

## Achados confirmados

### A1 — A opção “Som de mensagem” não silencia as notificações nativas Android

**Severidade: média. Confirmado no fluxo e por sondagem isolada.**

**Evidência:** `public/app.js:69` envia `silent: visible || !notifySettings().sound`. `public/notify.js:23` preserva o valor em `m`, mas `:24` monta uma mensagem Android sem `silent`. A Activity (`android/roda.patch:685`–`:689`) aceita apenas canal/título/corpo; `RodaMessageNotifier.show` não recebe silêncio (`:1135`) e cria canal HIGH com som (`:1139`–`:1140`), sem `setSilent` na notificação (`:1153`–`:1158`). Ao contrário, o desktop recebe `m` inteiro (`public/notify.js:25`).

**Impacto:** com o som desligado nas configurações TAV, uma notificação Android ainda pode tocar conforme as configurações do canal no sistema. Com a página visível em outra conversa também pode haver som nativo além do tlim web. A emissão sonora concreta depende do canal/DND do aparelho; a perda da preferência está comprovada.

**Correção sugerida:** adicionar `silent` opcional e validado à ponte; aplicar silêncio por notificação, preservando as preferências do canal Android. Novo cliente deve funcionar com APK antigo; até instalar APK corrigido, informar que o controle de som nativo depende das configurações Android.

**Entrega:** `public/notify.js` + **APK novo**; sem servidor/instalador Windows. **Aparelho real:** verificar app visível/oculto, canal alterado pelo usuário, DND e som desligado. Teste sintético abaixo confirma perda de campo, não emissão acústica.

### A2 — Após negar ou falhar a primeira solicitação, não há recuperação de permissão de notificações no aplicativo

**Severidade: média. Confirmado por leitura.**

**Evidência:** `android/roda.patch:332` retorna se `askedNotifications`; `:335`–`:337` persiste true **antes** de lançar o pedido; callback vazio em `:330`; a exceção em `:338` só registra log, sem desfazer o marcador. O marcador volta do armazenamento em `:485`. `public/notify.js:17` não pede permissão quando há ponte nativa. `RodaMessageNotifier` simplesmente retorna sem POST_NOTIFICATIONS em `android/roda.patch:1136`.

**Impacto:** negar uma vez ou uma falha ao abrir o diálogo deixa notificações ausentes; reativar “Notificações de mensagens” no TAV não resolve. A pessoa ainda pode conceder manualmente nas configurações Android. Não confundir isso com falha comprovada do serviço foreground.

**Correção sugerida:** mostrar estado “bloqueadas pelo Android” e botão explícito para configurações do app; só persistir o pedido depois de disparado e permitir recuperação de falha, sem repetir prompts a cada abertura.

**Entrega:** **APK novo**, com integração opcional do cliente. **Aparelho real:** Android 13/14/15, negar, conceder nas configurações, revogar e reabrir; simular exceção no launcher do pedido em teste de Activity.

### W1 — Instalação de atualização Windows não é transacional e seu resultado não é acompanhado

**Severidade: alta em falha de instalação. Confirmado quanto ao mecanismo; corrupção efetiva não reproduzida.**

**Evidência:** download seguro termina em rename de `.part` (`desktop/windows-updater.cjs:14`–`:18`), mas isso só protege o **instalador baixado**. Ao sair, o app verifica hash e aguarda apenas o evento `spawn`, usando processo detached (`:45`–`:49`). O NSIS espera o PID por 30 s (`tools/windows/installer.nsi:33`–`:43`) e executa `File /r` diretamente em `$INSTDIR` (`:52`–`:55`), sem diretório de staging, backup ou rollback no script. O app não observa o exit code posterior do instalador nem grava um recibo de resultado.

**Impacto:** erro de escrita, arquivo bloqueado ou interrupção durante a cópia pode deixar parte dos arquivos novos e parte dos antigos. O instalador pode abortar pelo timeout sem informar o resultado na próxima abertura. Uma assinatura válida não evita falha de cópia. Não foi demonstrado dano real numa instalação Windows nesta revisão.

**Correção sugerida:** instalar em staging/versão separada, validar conclusão e trocar o destino com estratégia de recuperação; persistir resultado/versão esperada para conferência no próximo início. Manter hash, assinatura e espera pelo fechamento; não interromper chamada para atualizar.

**Entrega:** **instalador novo** e, para acompanhar recibo, **desktop novo**. A recuperação inicial precisa vir no instalador que os clientes atuais baixarão. **Windows real:** disco cheio, arquivo bloqueado, interrupção de processo/cópia, reinício antes de concluir e timeout do processo antigo. Não simular desligamento na máquina do usuário.

### W2 — Falha inicial de conexão no launcher não volta a tentar quando o servidor retorna

**Severidade: média. Confirmado por leitura do fluxo.**

**Evidência:** `desktop/connect.js:23` define `autoOpened=true` antes da primeira conexão automática. Se `loadURL` falha, `desktop/main.cjs:166`–`:167` abre launcher com `failed=1`; a nova página inicia com `autoOpened=true` (`desktop/connect.js:6`). O polling a cada quatro segundos continua (`:38`), mas `:23` impede toda tentativa automática adicional.

**Impacto:** abrir o TAV enquanto o PC servidor está indisponível deixa o usuário preso na tela de conexão depois que ele volta; precisa clicar Entrar. A reconexão WebSocket de uma página que já carregou é outro caminho e existe (`public/app.js:181`–`:200`).

**Correção sugerida:** distinguir “não conectar por escolha do usuário/Trocar servidor” de “erro transitório”; oferecer ou fazer retry com backoff/cancelamento usando somente o endereço já selecionado. Evitar reabrir diálogos de VPN automaticamente.

**Entrega:** **desktop novo**, pois `desktop/connect.js` é empacotado; sem APK ou servidor. **Validação:** launcher contra servidor temporário indisponível e depois disponível; testar também manual=1, endereço inválido e cancelamento. Windows real só para integração da janela, não para provar o ramo lógico.

### W3 — Atalhos globais ficam registrados sem chamada e até na tela de login

**Severidade: média. Confirmado por leitura e sondagem isolada.**

**Evidência:** `public/app.js:83` chama `startShortcuts` na inicialização do módulo, antes do login, e apenas o callback testa `call.room`. `public/shortcuts.js:80`–`:85` envia todos os atalhos salvos imediatamente à ponte. `desktop/main.cjs:123`–`:126` registra globalmente; só desregistra em navegação ou saída (`:107`, `:191`). `public/app.js:257` encerra sessão/chamada sem desregistrar atalhos. O evento pause em `public/shortcuts.js:84` existe para o editor; não acompanha o ciclo de chamada.

**Impacto:** com um atalho salvo, uma tecla como F8 pode ficar reservada pelo TAV enquanto o amigo usa outro aplicativo, mesmo sem chamada; a ação do som não faz nada porque o callback retorna. É diferente da reserva explicitamente desejada durante o jogo/chamada.

**Correção sugerida:** registrar globais só quando a pessoa estiver na chamada; enviar lista vazia ao sair/logout e restaurar ao entrar. Acompanhar o estado durante reconexão, mantendo a função de parar som quando aplicável.

**Entrega:** pode ser **só `public/`**, usando `rodaShortcuts.set` existente; sem novo instalador/APK. **Windows real:** conferir que a tecla volta ao jogo após sair/logout; teste de ponte com stubs comprova ciclo lógico.

### W4 — Timeout do seletor de tela encerra a captura, mas deixa o diálogo da página aberto

**Severidade: baixa. Confirmado por leitura dos dois lados.**

**Evidência:** `desktop/main.cjs:34` chama `done(null)` depois de 120 s; `:36` remove o listener IPC e resolve a solicitação. Não há mensagem de cancelamento para o renderer. `public/screen-picker.js:8` só fecha o modal quando seu `finish` é chamado por interação/close; não recebe timeout nativo. `desktop/preload.cjs:29`–`:31` continua aguardando o handler da página.

**Impacto:** após deixar o seletor aberto por dois minutos, o amigo pode clicar Compartilhar e ver o modal fechar sem iniciar transmissão, pois a resposta chega a uma solicitação já cancelada.

**Correção sugerida:** cancelar/fechar o modal por id quando a solicitação expira ou a navegação cancela; mostrar aviso de expiração. Preservar resposta compatível para cliente antigo.

**Entrega:** **desktop novo + `public/`** para cancelamento com id; alternativa cliente com timeout um pouco menor pode mitigar sem instalador. **Validação:** relógio controlado, espera sem interação, renovar lista e resposta tardia; não exige Windows físico para provar o fluxo.

## Suspeitas ligadas a voz baixa e quedas

### S1 — Serviço foreground depende do estado da Activity/WebView e não hospeda o WebRTC

**Severidade potencial: alta. Suspeita de causa residual; os limites de ciclo de vida são confirmados.**

`android/roda.patch:828` evita `web.onPause()` se `callActive`. Porém `:829`–`:840` para serviço e destrói WebView em **qualquer** onDestroy; `:717`–`:729` trata morte do renderer encerrando chamada e criando nova WebView. O serviço retorna START_NOT_STICKY (`:935`) e encerra ao remover a tarefa (`:938`–`:939`). `onSaveInstanceState` salva só canal pendente (`:358`–`:360`), sem sala/mute/intenção de retorno. Não há migração da sessão WebRTC para o serviço.

**Impacto possível:** destruição da Activity/processo/renderer acaba com a chamada e sua intenção de retorno, mesmo se a VPN continuar. Remover a tarefa encerra de propósito; não registrar esse gesto como bug do 0.4.11. **Não há evidência de que apenas bloquear a tela provoque onDestroy neste aparelho.** O manifesto cobre várias mudanças de configuração (`:73`), inclusive orientação.

**Correção sugerida:** primeiro correlacionar logs de ciclo de vida e morte de renderer com o relato; explicar encerramento quando a tarefa é removida. Se ocorrer morte sem gesto, avaliar retenção adequada de sessão ou mídia fora da Activity, sem restaurar microfone automaticamente após morte de processo.

**Entrega:** **APK novo** para mudança de ciclo de vida; `public/` sozinho não mantém WebRTC após renderer morto. **Real:** tela bloqueada e alternância de apps por 30–60 min, pressão de memória, economia de bateria e logs `RodaCall`; comparar `onStop`, `onDestroy`, `renderer gone` e morte do processo. Não reproduzido.

### S2 — Wake lock existe, mas não demonstra proteção contra Doze/fabricante; não há política Wi-Fi/bateria no serviço TAV

**Severidade potencial: alta. Suspeita, não defeito demonstrado por ausência de WifiLock.**

`android/roda.patch:923`–`:926` adquire PARTIAL_WAKE_LOCK por 12 h e `:951` libera. Não há WifiLock, fluxo de exclusão de otimização de bateria ou política Doze em RodaActivity/RodaCallService no patch. A VPN herdada é outro componente; não concluí que ela também não tenha proteção. A expiração de 12 h é limite defensivo explícito, não causa provável de uma chamada curta.

**Impacto possível:** tela apagada/economia agressiva pode afetar rede ou renderer em aparelhos específicos apesar do serviço. **Correção sugerida:** medir antes de pedir permissões ou introduzir WifiLock; oferecer instrução de bateria por fabricante só se o diagnóstico justificar. Não prometer que wake lock resolve a rede.

**Entrega:** política nativa nova exige **APK**; orientação poderia ser cliente/documentação. **Real:** aparelho dela, Wi-Fi e rede móvel, carregador conectado/desconectado, tela apagada, economia ativa/inativa; observar se o evento é VPN perdida, socket ou processo morto. Não executei mudança de rede nem ferramentas Doze.

### S3 — Modo/rota de áudio só são aplicados quando muda o booleano de viva-voz

**Severidade potencial: alta para áudio inaudível/baixo. Suspeita de integração com Chromium e Bluetooth.**

`android/roda.patch:903` condiciona modo/rota a `routedSpeaker != speaker`; `:918` memoriza o booleano. A Activity também evita atualizar o serviço com estado idêntico (`:388`–`:389`). `:912`–`:917` só escolhe alto-falante integrado ou limpa a escolha; não implementa seletor de fone/Bluetooth, callback de dispositivos, pedido de foco ou ciclo SCO no código TAV examinado. Isso **não prova** que Chromium/sistema não façam foco ou SCO. O serviço captura `previousMode` em `:905` e restaura em `:947`; se Chromium já estava em modo de chamada, a ordem de restauração precisa ser observada.

**Impacto possível:** conectar/desconectar fone, ligação telefônica ou alteração de modo pelo Chromium pode deixar o booleano UI coerente com uma rota que já mudou. Teclas controlam VOICE_CALL (`:369`); o modo em Android ≤12 com speaker usa MODE_NORMAL (`:957`–`:960`), combinação que merece medição de qual stream é realmente audível nessas versões, sem invalidar a decisão F10.

**Correção sugerida:** instrumentar modo/dispositivo/foco efetivos e callbacks; reconciliar estado ao retomar ou trocar dispositivo, sem competir com o gerenciador de áudio Chromium. Não adicionar SCO ou BLUETOOTH_CONNECT sem comprovar necessidade no caminho usado.

**Entrega:** **APK novo** se confirmado; cliente pode mostrar erro/estado, mas não corrige roteamento Android. **Real:** API 29/32/33/34/35, viva-voz alternado, fone com fio/Bluetooth, ligação concorrente e retorno ao app; registrar rota e stream cujas teclas mudam o volume. Não reproduzido.

### S4 — Início da chamada seguido de ocultação rápida pode deixar o serviço só com tipo mediaPlayback

**Severidade potencial: alta. Suspeita de corrida.**

`public/android-call.js:37` considera `joining` ativo, mas microphone só quando há `mic` ou `rejoining`. A Activity só inicia/atualiza tipos enquanto visível (`android/roda.patch:384`–`:387`); quando oculta apenas atualiza a notificação (`:382`). O serviço inicia sempre com mediaPlayback e acrescenta microphone/camera conforme extras/permissões (`:894`–`:900`).

**Impacto possível:** iniciar e minimizar antes de terminar consentimento/captura pode deixar tipo de microfone pendente até voltar ao app. Falta confirmar a sequência concreta de mensagens e a consequência para captura em Android 14/15. Não há prova de bypass das restrições: o código já evita upgrade escondido.

**Correção sugerida:** estabelecer e confirmar o estado nativo elegível antes de anunciar chamada pronta para segundo plano; avisar quando falta concluir a entrada em primeiro plano. Manter o serviço existente na reconexão, sem tentar iniciá-lo arbitrariamente oculto.

**Entrega:** provável **APK + cliente**; teste de Activity com ponte e atraso de getUserMedia antes de aparelho. **Real:** instalação limpa, concessão/negação de microfone/câmera, entrar e bloquear imediatamente, API 33/34/35 e retorno da VPN em segundo plano.

### S5 — Sem nivelador/worklet, o fallback pode voltar a soar baixo sem diagnóstico claro

**Severidade potencial: média. Suspeita de causa de volume residual.**

`public/call-audio.js:94` converte falha de carregar `leveler-worklet.js` em false silenciosamente; `:113`–`:115` segue sem nivelador. `public/call.js:654` calcula reforço Android, `:658` usa grafo WebAudio e `:659` limita volume do elemento a 1 no fallback sem roteamento. Portanto não atribuir voz baixa à ausência do nivelador antes de conferir carregamento/AudioContext. A documentação do nível −40 → −20 dBFS está em `docs/ESTADO.md:3`–`:7`; não é medição do celular dela.

**Correção sugerida:** indicador técnico discreto de nivelador ativo/bypass e motivo; verificar retomada de AudioContext na mudança de rota (`public/android-call.js:18`–`:26`). Não aumentar ganho indiscriminadamente nem desligar AEC por padrão.

**Entrega:** potencialmente **só `public/`**, sem APK/instalador. **Real:** confirmar worklet carregado, estado AudioContext, voz baixa comparada a som de teste e posição de volume Android; medir em alto-falante e fone. Não comprovado neste aparelho.

## Cobertura dos demais caminhos: o que já está protegido e limites

| Área | Leitura/evidência | Conclusão desta rodada |
| --- | --- | --- |
| Queda/troca de VPN Android | `android/roda.patch:409`–`:430`, `:578`–`:656`; política `:1183`–`:1197` | Página carregada é preservada; sockets do túnel são fechados e novas conexões usam a rede selecionada. Não achei regressão estática que prove reload a cada oscilação no 0.4.11 |
| Túnel HTTPS | `android/roda.patch:1243`, `:1311`–`:1322`, `:1342` | Loopback efêmero, somente CONNECT ao host:443 fixo, timeout de cabeçalho, TLS ponta a ponta; disconnect fecha sockets. Não executado nem alterado |
| Reconexão cliente | `public/app.js:170`–`:200`; `public/call.js:326`–`:338` | Retorno por até três minutos; mantém mic/mute/ensurdecer, não câmera/tela. ICE tenta após ~4 s disconnected. Prazo de três minutos é política explícita, não bug inferido |
| Tipos/permissões Android | `android/roda.patch:37`–`:41`, `:65`–`:66`, `:445`–`:465`, `:784`–`:799`; manifesto aplicado `android/vendor/.../android/src/main/AndroidManifest.xml:22`–`:24` | Existem POST_NOTIFICATIONS e FOREGROUND_SERVICE herdadas, além dos tipos e pedidos runtime de mídia. Não alegar falta de permissão só por não aparecer como adição no patch. API 13/14/15 exige validação integrada, especialmente S4 |
| Serviço e ações da chamada | `android/roda.patch:885`–`:900`, `:973`–`:999` | Serviço não exportado; notificação persistente, PendingIntents imutáveis, desligar/mute/deafen; falhas chegam à página (`:564`). Não demonstrado que as ações funcionem com renderer suspenso |
| Notificação fora de chamada | `android/roda.patch:828`, `:685`–`:689` | Notificações dependem da WebView entregar mensagem; fora de chamada ela pode ser pausada. Não há push independente nesses caminhos. Limitação confirmada, entrega com tela apagada ainda não medida; arquitetura de push/serviço novo exigiria APK e possivelmente servidor |
| Atualizador Android | `android/roda.patch:1420`–`:1427`, `:1496`–`:1506`, `:1512`–`:1542`, `:1560` | Sem redirect, tamanho/hash/identidade/versão crescente e certificado igual ao instalado; parcial validado antes de rename; revalida antes de instalar. Certificado extraído do pacote instalado, não da WebView. Cancelamento/rede ruim podem exigir download de novo, não achei aceitação comprovada de APK incompleto |
| Atualização interrompe chamada Android | `android/roda.patch:1545`–`:1552` | Há aviso/consentimento explícito para terminar chamada antes. Não é atualização automática escondida. Permissão de instalar abre configurações nativas |
| Assinatura Windows | `desktop/update-security.cjs:5`–`:7`; `test/windows-updates.test.js:16` | Verifica assinatura do payload antes de parsear; restringe produto, versão, tamanho, hash e path. Fixture Ed25519 testada. Não li a chave de produção; não certifiquei seu algoritmo/conteúdo |
| Download Windows | `desktop/windows-updater.cjs:14`–`:18`, `:33`, `:45` | Parcial não vira instalador válido sem tamanho/hash; cache conferido e hash repetido ao sair. Isso não elimina W1 na instalação efetiva |
| Captura Windows | `desktop/capture-audio.cjs:4`–`:11`; `desktop/main.cjs:68`, `:91`–`:101`; `public/screen-picker.js:35`–`:40` | Usa loopbackWithoutChrome em builds aceitas, sem fallback loopback comum; consentimento avisa que entram **todos os outros programas**, não só a janela. Isolamento/ausência de eco precisa Windows real; não classifiquei o escopo global avisado como vazamento oculto |
| Electron | `desktop/main.cjs:26`, `:58`, `:106`, `:110`–`:113`, `:120`–`:121`, `:138`–`:139`, `:153`–`:154`, `:181`–`:184` | sandbox/contextIsolation/webSecurity ligados, Node desligado; pontes sensíveis validam frame principal e origem; popups/webviews e navegação fora da origem bloqueados. Sem bypass confirmado nesta leitura |
| Exceção menor de IPC | `desktop/main.cjs:169`–`:171` | `roda:previous` verifica WebContents e file:, mas não caminho exato/mainFrame como `isLauncher`. Só retorna endereço salvo; não há cadeia de exploração demonstrada. Baixa prioridade: uniformizar validação num desktop futuro |
| Permissão de mídia desktop | `desktop/main.cjs:56`–`:64` | Origem confiável + consentimento de sessão; display capture exige origem/gesto e escolha. Troca de servidor zera aprovação em `:41`, `:115`. Não substitui permissão do Windows |
| Toast/barra Windows | `desktop/main.cjs:48`–`:49`, `:134`–`:161`; `desktop/notify.cjs:6`–`:16` | AppUserModelID e atalho, notificações com clique, badge/overlay e flash; entradas limitadas. Exige Windows físico para verificar integração, especialmente instalações personalizadas |
| Fechar/tray | `desktop/main.cjs:192` e ausência de Tray nesse módulo | Fechar última janela sai, encerra mídia e pode iniciar atualização pendente. Não há minimizar para tray nesse caminho; comportamento confirmado, não bug sem requisito de continuar fechado |
| Múltiplas instâncias | `desktop/main.cjs:50`–`:54` | Lock impede segunda instância e traz janela existente. Reabertura durante instalação ainda merece teste W1 |

## Verificações realizadas e reprodução

`TMPDIR=/tmp npm test > /tmp/roda-android-windows-audit-tests.log 2>&1` terminou com **exit 0**:

```text
ℹ tests 79
ℹ suites 0
ℹ pass 79
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 4692.0518
```

Testes existentes incluem assinatura/download/lifecycle do atualizador, notificações desktop, captura, limitador e ICE. `test/windows-updater-lifecycle.test.js:18`–`:21` substitui filesystem da chave por chave efêmera e HTTPS/spawn por stubs; não executa atualizador real nem lê a PEM proibida. Os testes de servidor usam `createRoda` com mkdtemp e listen(0), por exemplo `test/server.test.js:10`. Não houve teste contra rede real.

**Sondagens Node/VM sem Electron, sem conexão e sem arquivos de teste novos:** carreguei `public/notify.js` numa VM removendo apenas `export`, com `window.rodaNotify.postMessage` gravando a mensagem em memória; chamei `notify(...silent:true)`. Para atalhos carreguei `public/shortcuts.js`, storage sintético com `{"stop":"F8"}` e ponte `set` gravando a lista; chamei `startShortcuts` sem chamada/login. Saída real:

```text
Ponte Android: silent solicitado=true; campo transmitido= false
Atalhos sem chamada/login: registros solicitados= 1 acelerador= F8
Sessão gráfica: DISPLAY definido= true WAYLAND_DISPLAY definido= true
```

Buscas dirigidas que orientaram a leitura:

```bash
rg -n '^diff|WakeLock|WifiLock|onDestroy|onRenderProcessGone|onPause|AudioFocus|SCO|CommunicationDevice|Battery|permission|onLost' android/roda.patch
rg -n 'WifiLock|wifiLock|requestAudioFocus|AudioFocus|Bluetooth|SCO|BLUETOOTH_CONNECT|IGNORE_BATTERY|isIgnoringBattery' android/roda.patch
nl -ba android/roda.patch | sed -n '659,1000p'
nl -ba android/roda.patch | sed -n '1350,1573p'
nl -ba desktop/main.cjs
nl -ba desktop/windows-updater.cjs
nl -ba tools/windows/installer.nsi
```

A segunda busca não retornou correspondências no patch (limite do código TAV examinado, não prova de ausência no Chromium ou serviço VPN). Os achados citam os ramos lidos, não só resultados negativos.

**Kotlin/Gradle:** somente lidos. `android/vendor/tailscale-android/android/src/test/java/com/tailscale/ipn/RodaNetworkPolicyTest.kt:10`–`:62` cobre política pura de queda/troca/reload; `:66`–`:80` cobre callMode. Não cobre execução da Activity, foreground service, focus, permissões, dispositivos ou fabricante. Não executei Gradle nem compilei APK.

**Desktop gráfico não executado:** existe sessão gráfica, mas `test/desktop.mjs:9` inicia o app; `desktop/main.cjs:55` chama `installUpdater`, cujo `desktop/windows-updater.cjs:23` lê `desktop/update-public.pem` incondicionalmente, inclusive no Linux. Executar esse teste violaria a restrição de leitura desta tarefa. Mantive testes unitários com chave sintética; não pedi exceção nem modifiquei o teste para contornar a regra.

## Ordem recomendada para triagem

1. Reproduzir A1 e corrigir o campo silencioso com fallback para APK antigo; é defeito concreto, independente de hardware para a lógica.
2. Corrigir W3 em `public/` e testar saída/logout/reconexão; menor custo de entrega.
3. Reproduzir W2 em launcher isolado; planejar junto da próxima versão desktop e W4.
4. Tratar W1 antes de ampliar atualizações automáticas; testar falhas num Windows descartável e preservar instalador antigo recuperável.
5. Para o relato de uma pessoa do grupo: colher modelo/Android/versão efetivamente instalada, rota, volume de chamada e logs existentes; testar S1–S5 nessa ordem de diagnóstico, sem concluir que WifiLock, permissão extra ou mais ganho sejam a solução. Confirmar especialmente se houve morte de renderer/processo ou só perda de socket.

Commit e eventual atualização consolidada de ESTADO ficam com o orquestrador. Não houve correção de código nesta Task; “testes verdes” não certifica áudio/segundo plano no celular nem instalação/captura no Windows real.
