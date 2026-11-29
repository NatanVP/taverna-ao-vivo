# Voz craquelando, picotando ou travando

Investigação de 28/11/2026. **Confirmado** = reproduzido ou medido aqui, ou certo pela leitura do código.
**Suspeita** = plausível, mas não reproduzido. Medições com `node test/measure-voice-path.mjs` num PC,
Chromium headless e áudio sintético; nenhum celular real foi medido.

## Confirmado

| # | Causa | Evidência | Como confirmar no uso | O que resolve |
| --- | --- | --- | --- | --- |
| 1 | **Volume do microfone acima de 100% estourava a voz enviada** (compressor desligado). **Corrigido.** | Tom 0,8 a 200%: pico 1,6, 54% das amostras acima de 0 dBFS, 18,3% de distorção em quem recebe. Depois do teto de pico: 0,98, 0% e 0,06%. Ganho em `public/call-audio.js:108`; teto em `public/compressor-worklet.js` | Antes: quem ouve percebia estalo/rachado nas falas fortes | Já corrigido. Preferir volume do microfone em 100% |
| 2 | **Grito logo depois de voz baixa nivelada estourava na recepção.** **Corrigido no volume normal.** | O nivelador soma até +24 dB (`public/leveler-worklet.js:5`); saída chegou a 1,081 (0,95% acima de 0 dBFS). Depois: 0,906, 0% | Estalo isolado quando alguém que fala baixo grita | Já corrigido |
| 3 | **Volume recebido e amplificação do celular muito altos estouram.** | Volume = recebido × volume da pessoa × amplificação do celular (`public/call.js:661`), até 12× e mais. Voz estável ficou em 0,96, mas grito com 400% + 300% chegou a 1,08 (13% acima de 0 dBFS): o limitador final (`public/call-audio.js:137`) não é absoluto | Estala só com volumes altos e falas fortes | Baixar “Volume recebido” para 100% e “Amplificação das vozes no celular” para 100–175% |
| 4 | **Detecção de voz corta o começo das palavras.** | Até metade do volume: 20 ms sem o detector, 43–96 ms com ele. Ele mede a cada 80 ms (`public/call-audio.js:27`) e fecha 220 ms depois (`:117`) | Primeira sílaba some; fala baixa “picota” | Desligar “Ativar microfone por detecção de voz” ou abaixar a sensibilidade (mais negativa, ex.: −55 dB); usar apertar para falar |
| 5 | **DeepFilterNet é pesado.** | Renderização de 20 s: 8,4% de um núcleo no PC, contra 1,4% do RNNoise, 0,4% do compressor e 0,3% do nivelador. Num celular, bem mais; o aviso “DeepFilterNet está pesado neste aparelho” já apareceu num celular do grupo | Voz robótica, estalos ou o aviso de filtro pesado | “Filtro de ruído” em RNNoise ou Padrão. Desde 28/11 o app troca sozinho quando o filtro avisa |
| 6 | **Qualidade de áudio define o envio.** | Medido: 64 kbps → 50 kbps enviados, 128 → 98, 384 → 188, sempre 50 pacotes/s (`public/stream-quality.js:9`). Numa chamada de 6, cada um envia a voz 5 vezes | Picote para todos quando a internet de quem fala é fraca | “Qualidade de áudio” em 64 kbps (voz continua boa) |
| 7 | **Parâmetros do Opus são os padrões do Chromium.** | SDP: `minptime=10;useinbandfec=1`: correção de erro ligada, sem DTX, sem estéreo, quadros de 20 ms. O app não altera o SDP | — | Nada a ajustar nas configurações |
| 8 | **Atenuação não mexe na voz.** | Só música, painel de sons e áudio de transmissões (`public/call-ducking.js:1`) | — | Não causa picote de voz |
| 9 | **Reprodução usa um único AudioContext para todas as vozes.** | `public/call-audio.js:142`; no PC: 48 kHz e 10,7 ms de latência base. O microfone usa outro, fixo em 48 kHz (`:12`) | — | Não há ajuste; o app não cria um contexto por pessoa |

## Suspeita

| # | Causa possível | Por que se suspeita | Como confirmar | O que testar |
| --- | --- | --- | --- | --- |
| A | Aparelho sem fôlego: vídeo em 1080p, tela a 1080p60 e 16 Mbps, fundo de câmera | Padrões altos (`public/call.js:34-35`); em malha, cada pessoa recebe uma codificação própria; o fundo usa um modelo em tempo real (`public/call-background.js`). Áudio disputa processador e banda | Enviar o diagnóstico da chamada e comparar com a câmera desligada | Câmera em 720p/30 fps, fundo “Nenhum”, transmissão em 720p/30 fps |
| B | Perda de pacotes e atraso da rede | Opus tem correção de erro, mas rede ruim gera trechos remendados. A simulação de perda do Chromium (CDP) **não afetou** o WebRTC: nada medido | Diagnóstico da chamada: “sem áudio chegando”, `lost`, `concealed`, `jitter`; Conexão e qualidade | Trocar Wi-Fi por cabo ou dados móveis; 64 kbps; pausar downloads |
| C | Fone Bluetooth usando o perfil de chamada (8/16 kHz) | Com o microfone do fone ativo, o Android costuma usar o perfil de voz, de qualidade baixa; o app não escolhe o dispositivo Bluetooth | Comparar com fone com fio | Fone com fio ou USB; ou usar o microfone do celular |
| D | Cancelamento de eco “cortando” quando os dois falam | Comportamento comum do cancelador em alto-falante; não medido | Falar ao mesmo tempo com e sem fone | Usar fone e desligar o cancelamento |
| E | Sem fone e sem cancelamento de eco: microfonia e chiado | Conhecido; não reproduzido (não há alto-falante real) | Ouvir a própria voz voltando | Ligar o cancelamento de eco ou usar fone |
| F | Ajuste automático de ganho aumentando ruído e subindo/baixando o volume | `autoGainControl` do navegador (`public/call.js:109`); desligado por padrão | Volume “respirando” nas pausas | Desligar “Ajuste automático do ganho” |
| G | Nivelador aumentando o chiado de quem tem microfone ruidoso | Até +24 dB sobre voz baixa com ruído junto | Chiado só em uma pessoa | Desligar “Nivelar volume das vozes recebidas” |
| H | DeepFilterNet apagando voz baixa | Atenua até 25 dB (`public/noise-filter.js:24`); não medido com fala real | Voz “robótica” ou sumindo com ele | RNNoise ou Padrão |
| I | Detector de voz pior com o app em segundo plano | Usa `setInterval` na página; navegadores atrasam temporizadores ocultos. Não reproduzido (uma página tocando áudio costuma ser poupada) | Picote só com a tela apagada | Desligar a detecção de voz |
| J | Troca de microfone durante a chamada | Mudar filtro, eco ou ganho reabre o microfone (`public/call.js:81`) | Corte curto ao mudar uma opção | Normal; ajustar antes de falar |

## Perfis escolhidos a partir disto

| Opção | Sem fone (alto-falante) | Com fone | Por quê |
| --- | --- | --- | --- |
| Cancelamento de eco | ligado | desligado | Pedido; sem alto-falante não há eco, e sem o cancelador a voz não é cortada (D) |
| Supressão e filtro de ruído | ligado, RNNoise | ligado, RNNoise | Leve (5); se já tiver falhado no aparelho, o app usa o Padrão |
| Ajuste automático do ganho | desligado | desligado | F |
| Volume do microfone | 100% | 100% | 1 |
| Detecção de voz | desligada | desligada | 4 |
| Compressor | desligado | desligado | O teto de pico já evita o estouro |
| Volume recebido | 100% | 100% | 3 |
| Amplificação no celular | 175% | 100% | 3: no fone a voz já chega perto do ouvido |
| Viva-voz (app Android) | ligado | desligado | Pedido |

“Voltar ao padrão” repõe os valores iniciais do app nessas e nas demais opções de voz (Padrão do
navegador como filtro, eco ligado, 128 kbps). Não apaga a lista de filtros que falharam neste aparelho.
