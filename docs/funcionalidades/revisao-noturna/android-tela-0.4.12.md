# Android 0.4.12 — tela apagada e silent

Investigação e patch em 27/11/2026. Escopo autorizado: Kotlin na cópia vendor compartilhada, patch e commits apenas na branch `android-tela`. Sem alteração em public/, main ou versão do servidor; nenhum APK gerado, assinado ou publicado.

## Confirmado

Os caminhos Kotlin abaixo têm prefixo `android/vendor/tailscale-android/android/src/main/java/com/tailscale/ipn/`.

- **Base íntegra:** HEAD do vendor `264102cc702fbd844e900227ee02e5cbb4d7f801`, conforme `android/UPSTREAM.md:5`. Um índice temporário recebeu `git show main:android/roda.patch` com `git apply --cached --binary`; `git diff --exit-code --stat` contra a cópia retornou **0**, sem saída. `temp_aar/` já existia, não rastreado e fora do patch; não foi alterado nem incluído.
- **A1:** a ponte ignorava `silent`, embora `public/notify.js:24` o enviasse. Agora `RodaActivity.kt:460` aceita booleano estrito, mantém false quando o campo está ausente e rejeita valores malformados; `RodaMessageNotifier.kt:50` aplica `setSilent(silent)` por notificação, preservando canal, contagem, privacidade e abertura.
- **S4:** antes, a reserva de microfone dependia de `callMicrophone`, que durante joining pode estar false. `RodaActivity.kt:157` agora reserva o tipo pela permissão já concedida, antes da track; `RodaCallPolicy.kt:7` calcula os tipos com permissões e versão Android. `RodaActivity.kt:601` reconcilia antes de `super.onPause()`. Sem permissão não inventa elegibilidade; início/upgrade continua proibido quando invisível (`:151`). Quando nem há solicitação anterior, informa para concluir a entrada no app.
- **Renderer:** `RodaActivity.kt:123` salva a política anterior, aplica `RENDERER_PRIORITY_IMPORTANT, false` na chamada e restaura ao encerrar/destruir. Também desfaz um onPause anterior se a ponte anunciar chamada após a pausa. A morte do renderer limpa o estado salvo antes da substituição (`:490`). A política padrão Android já é IMPORTANT sem waiver: ausência desta chamada explícita **não prova** perda de prioridade.
- **Locks/logs:** `RodaCallService.kt:67` adquire WifiLock HIGH_PERF durante o serviço; `:118` libera lock e receiver ao destruir. O wake lock parcial existente permanece com limite de 12 h. `:28`, `:60` e `:111` registram tela apagada/acesa, tipos efetivos/solicitados, interatividade, locks e modo/rota. `RodaActivity.kt:135`, `:490` e `:602` registram política do renderer, prioridade na morte e pausa. `isHeld` prova aquisição da API, não eficácia do rádio.
- **Pausa na página:** `rg -n 'visibilitychange|pagehide|pauseTimers' public -g '*.js' -g '!vendor/**'` encontrou somente `public/app.js:62`, que marca mensagens lidas. Nenhuma pausa de mídia encontrada. `RodaActivity.kt:601` preserva a WebView ativa enquanto callActive; nenhuma chamada a pauseTimers no código TAV. `public/` não foi alterado.

## Suspeitas e limites

A causa mais provável é uma restrição de execução ou transporte ao entrar em segundo plano com tela apagada; ainda não é possível escolher entre suspensão do renderer, economia Wi-Fi/Doze/fabricante e rota de áudio sem logs do celular. O patch trata lacunas concretas e acrescenta evidência, mas **não confirma a cura do relato**. S3 (reconciliação de rota/foco/dispositivos) não foi alterada: os novos logs ajudam a distingui-la. S1 persiste: WebRTC pertence à WebView, e destruir Activity/processo/renderer encerra a chamada.

`serviceState` na Activity registra solicitação, não confirmação do startForeground. Procure `foreground started requestedTypes=130` (mediaPlayback 2 | microphone 128) e o valor efetivo em `call resources ready`/SCREEN_OFF. Câmera acrescenta 64. Falta de permissão, entrada já invisível e falha real de startForeground continuam exigindo retorno ao app; não há bypass das restrições Android.

Na API 34+, HIGH_PERF é depreciado e convertido em LOW_LATENCY, cujo efeito depende de tela acesa/foreground. Portanto WifiLock **não garante** proteção com tela apagada nesses aparelhos. Não foi adicionada exceção de bateria, permissão nova, mudança de rede ou acesso à VPN.

## Pesquisa nas fontes oficiais

- [WebView — Renderer Importance API](https://developer.android.com/reference/android/webkit/WebView#setRendererPriorityPolicy(int,boolean)): padrão IMPORTANT independentemente da visibilidade; política trata prioridade/OOM, não prova isoladamente ausência de freezer.
- [WifiManager](https://developer.android.com/reference/android/net/wifi/WifiManager): HIGH_PERF tinha suporte a chamadas com tela apagada; conversão/restrições acima nas APIs recentes.
- [Jitsi — serviço de conferência](https://github.com/jitsi/jitsi-meet/blob/master/android/sdk/src/main/java/org/jitsi/meet/sdk/JitsiMeetOngoingConferenceService.java): serviço foreground com mediaPlayback|microphone na API 30+, tratamento de falha e START_NOT_STICKY. O SDK usa React Native/WebRTC; não equivale a WebRTC de uma WebView.
- [Element X — CallForegroundService](https://github.com/element-hq/element-x-android/blob/develop/features/call/impl/src/main/kotlin/io/element/android/features/call/impl/services/CallForegroundService.kt): verifica RECORD_AUDIO e mantém tipo microphone; [WebViewAudioManager](https://github.com/element-hq/element-x-android/blob/develop/features/call/impl/src/main/kotlin/io/element/android/features/call/impl/utils/WebViewAudioManager.kt) gerencia áudio WebView e proximity wake lock. Não encontrei prova de uma política mágica de renderer que elimine os limites Android. Nenhum código desses projetos foi copiado.

## Validação real dos comandos

Ambiente, sem executar os scripts de build/publicação: JAVA_HOME apontando para um JDK 21, ANDROID_HOME=~/.local/share/roda-toolchain/android-sdk, TOOLCHAINDIR=~/.local/share/roda-toolchain/go; JAVA_HOME/bin no PATH. Gradle executado no diretório `android/vendor/tailscale-android/android`.

- `npm test` antes: `tests 95`, `pass 95`, `fail 0` (5456 ms).
- Regressões Kotlin antes da correção das decisões: `83 tests completed, 3 failed`; reserva de microfone, combinação com câmera e silent falharam por AssertionError. A primeira tentativa também detectou símbolo novo ainda ausente; o teste foi então executado com o comportamento antigo nas decisões extraídas, para obter falha de asserção.
- `./gradlew testDebugUnitTest compileReleaseKotlin --console=plain`: `BUILD SUCCESSFUL in 10s`, `34 actionable tasks: 14 executed, 20 up-to-date`. XML: **83 tests, 0 failures, 0 errors, 12 suites**. Avisos de depreciação de isSpeakerphoneOn/HIGH_PERF e aviso JVM de class sharing; nenhum erro.
- `TMPDIR=/tmp node test/android-call-bridge.mjs`: exit **0**, dez verificações da ponte, `"errors": []`, `"androidDeviceTested": false`. Servidor criado com dataDir temporário e listen(0), sem produção.
- `npm test` depois: `tests 95`, `pass 95`, `fail 0` (5772 ms).
- Patch gerado com índice temporário e `git diff --cached --binary HEAD`, incluindo explicitamente os dois arquivos novos e excluindo temp_aar. `git apply --check` em checkout limpo via `git archive` do commit fixado: **exit 0**. Depois de aplicar, os **31 arquivos** modificados são byte a byte iguais à cópia vendor.
- Revisão independente: sem regressão concreta bloqueante; destacou os limites de WifiLock, ausência de confirmação do serviço na Activity e cobertura apenas das decisões puras nos novos testes.

## O que só o aparelho confirma

Instalar o APK que o Natan gerar; manter uma chamada e deixar a tela apagar pelo descanso, sem remover a tarefa, por pelo menos 30 minutos. Conferir recepção e envio de voz, Wi-Fi e dados móveis separadamente, rota usada, Android/modelo/WebView e economia de bateria. Coletar os logs RodaCall de início, SCREEN_OFF, SCREEN_ON, tipos 130/194, prioridade/waive, locks, morte do renderer e destruição do serviço. Comparar bloqueio após chamada estabelecida e imediatamente ao entrar, incluindo primeira concessão de permissão. Encerrar chamada e confirmar liberação; ligar/desligar som de mensagem e confirmar silêncio real. Testes locais não executam Android nem provam renderer/locks/FGS sob tela apagada.

Aprendizado avaliado com claudeception: nenhuma skill nova; as conclusões são documentação oficial e hipóteses ainda não verificadas em hardware.
