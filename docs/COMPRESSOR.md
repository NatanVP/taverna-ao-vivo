# Compressor do microfone

Áudio e vídeo → Compressor (reduzir picos de voz e gritos). Desligado por padrão;
a preferência é salva em roda-media. Aplica-se ao microfone enviado aos amigos
nas interfaces web/desktop/Android; não ao áudio recebido ou às transmissões.

AudioWorklet local, depois do filtro de ruído e do volume do microfone e antes
do medidor e da porta de voz. Threshold -18 dBFS, razão 4:1, knee suave de 12 dB,
ataque 3 ms e recuperação 150 ms. Não usa make-up gain: o ganho só pode reduzir
amostras. Foi usado um processador próprio porque DynamicsCompressorNode do
Chromium adicionou ganho aos trechos baixos no teste inicial. Não é limitador
instantâneo nem recupera áudio já distorcido na captura do microfone.

Ligar/desligar envia uma configuração ao worklet sem reabrir o microfone.
Se o processador falhar, desvia para áudio sem compressão e avisa o usuário.
O AGC do navegador continua uma opção independente; para avaliar o compressor
sozinho, deixe o ajuste automático de ganho desligado.

Verificações: artifacts/check-compressor.mjs e compressor-report.json usam áudio
sintético real no navegador, verificando voz baixa sem ganho adicional, redução
de trechos altos, bypass e liberação das trilhas. check-denoise-call.mjs verifica
as opções salvas e mute em chamada com RNNoise/DeepFilterNet e compressor ativo.
Não foi validado em celular físico nesta etapa.
