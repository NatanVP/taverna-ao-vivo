# F10 — Volume da chamada e chamada estável no Android

Combinado com o Natan em 07/11/2026, depois do relato de uma pessoa do grupo: voz muito baixa (175% e 200% não
mudam quase nada, viva-voz baixo) e a chamada saindo sozinha, em segundo plano e às vezes com o app aberto.
Ele aprovou os quatro itens abaixo e pediu que a implementação fosse feita pelos agentes do Alethe.

## Por quê (diagnóstico)

1. **Teclas de volume no canal errado.** Ao abrir o microfone com cancelamento de eco, o Chromium da WebView
   põe o Android em `MODE_IN_COMMUNICATION` e toca a saída como voz de chamada
   (`media/audio/android/audio_manager_android.cc`). O TAV mandava as teclas para o volume de mídia
   (`STREAM_MUSIC`) e forçava `MODE_NORMAL` no viva-voz.
2. **Reforço sem efeito.** O reforço era ganho digital puro: acima do fundo de escala só corta o pico.
3. **Página recarregada na oscilação.** Quando o Tailscale saía de Running ou recriava o túnel
   (`updateTUN` → `builder.Establish()`), o app voltava para a tela inicial e fazia `loadUrl`: a chamada
   e a intenção de reentrar morriam.

Referências: Element X (`WebViewAudioManager.kt`, `MODE_IN_COMMUNICATION` no Android 13+), Jitsi
(`AudioModeModule.java`, `STREAM_VOICE_CALL`), Signal (`WebRtcCallActivity.kt`, `STREAM_VOICE_CALL`),
LiveKit (o modo de comunicação se desfaz sozinho no Android 11+).

## Decisões

1. **Teclas de volume** controlam o volume de chamada enquanto há chamada; fora dela, o padrão do sistema.
2. **Viva-voz** troca só o dispositivo de saída; o modo de chamada continua (Android 13+), como no Element X.
3. **Reforço com limitador** na saída da chamada: 175%/200% soam mais altos sem distorcer; em 100% nada muda.
4. **Oscilação de rede** com a página carregada não recarrega nem volta para o início; a página reconecta e
   volta para a sala sozinha. Mídia: `restartIce` após ~4 s em "reconectando", sem esperar a falha.
5. **Não entra agora:** a opção "áudio como mídia (mais alto)", que desliga o cancelamento de eco do aparelho.
   O Natan não pediu; ela fica como alternativa se o volume de chamada do aparelho dela for fraco por natureza.

## Testes que garantem

- `test/playback-limiter.test.js` e `test/check-playback-limiter.mjs`: grafo com limitador, pico ≤ 1 com
  ganho 3,5 e voz mais alta que em 100%; ICE reiniciado após `disconnected` sustentado.
- `RodaNetworkPolicyTest.kt`: página carregada não recarrega na queda/troca da VPN; página nunca carregada carrega.
- **Depende do celular real:** volume do viva-voz, teclas de volume e oscilação de rede no aparelho dela
  (`adb logcat -s RodaCall` mostra as quedas da VPN e se a página foi mantida).
