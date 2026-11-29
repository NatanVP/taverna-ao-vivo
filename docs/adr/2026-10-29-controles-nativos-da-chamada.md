# Controles nativos da chamada sem reiniciar o serviço

Data: 2026-10-29. Estado: implementado; falta validar num Android físico.

## Contexto

A notificação precisa refletir mudo/fone com a Activity oculta. A captura continua tendo a mesma duração quando o microfone é silenciado. Os tipos do serviço de primeiro plano só podem ser iniciados/alterados com a Activity visível (`RodaActivity.updateCallService`, `android/vendor/tailscale-android/android/src/main/java/com/tailscale/ipn/RodaActivity.kt:82`).

## Decisão

A página é a fonte do estado: a ponte publica `muted`/`deafened` e recebe eventos de alternância pelos mesmos métodos dos botões (`public/android-call.js:3`, `public/app.js:55`). O APK valida os dois campos como booleanos opcionais para aceitar páginas antigas. As ações nativas emitem flows; a Activity só encaminha os novos eventos à origem confiável. `RodaCallService.updateNotification` usa `NotificationManager.notify` apenas com serviço ativo, sem alterar seus tipos (`android/vendor/tailscale-android/android/src/main/java/com/tailscale/ipn/RodaCallService.kt:124`).

Se o renderer morrer, `onRenderProcessGone` cancela permissões/seleção de arquivo, fecha fullscreen, destrói a WebView, usa novamente `createBrowser`, encerra a chamada e apresenta a tela inicial com aviso. A VPN e o túnel permanecem ativos (`android/vendor/tailscale-android/android/src/main/java/com/tailscale/ipn/RodaActivity.kt:376`).

## Alternativas rejeitadas

- Reiniciar o serviço a cada alteração de mudo/fone: tenta iniciar um FGS em segundo plano.
- Alternar o estado apenas no Kotlin: diverge das regras e do estado real da chamada web.
- Recriar toda a Activity ao perder o renderer: executa a desmontagem do túnel em `onDestroy` (`android/vendor/tailscale-android/android/src/main/java/com/tailscale/ipn/RodaActivity.kt:483`).

## Consequências

A confirmação dos rótulos depende da resposta da página; não há estado otimista no serviço. Perder o renderer encerra a chamada e exige Entrar novamente. `compileReleaseKotlin` e `test/android-call-bridge.mjs` passaram fora do sandbox; comportamento num Android físico ainda não verificado.
