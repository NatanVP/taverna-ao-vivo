# Filtros de ruído do microfone

O seletor fica em Áudio e vídeo → Filtro de ruído. Os modos são Padrão do navegador,
RNNoise e DeepFilterNet 3. A caixa Supressão de ruído liga/desliga o filtro;
escolher um modo no seletor marca essa caixa. A opção é salva por dispositivo
em roda-media e pode ser aplicada durante a chamada.

Os modelos executam localmente em AudioWorklet/WASM a 48 kHz, mono, antes do ganho,
medidor e porta de atividade de voz. Nos modos RNNoise e DeepFilterNet, a supressão
nativa do navegador é desligada para evitar dois redutores em série. Cancelamento
de eco e ganho automático continuam sob as opções existentes. O filtro afeta o
microfone, não áudio de transmissão, música ou sons compartilhados.

Os ativos são servidos no mesmo endereço privado do Roda. Não há chamada a um
serviço externo de processamento. DeepFilterNet baixa aproximadamente 22 MB
(WASM mais modelo) na primeira carga; o navegador pode manter os ativos em cache.
Versões, licenças, fontes e hashes: public/vendor/denoise/NOTICE.md e manifest.json.

Uma troca só substitui o microfone da chamada depois da inicialização do novo
processador. Falhas de carga preservam o microfone anterior e mostram o erro;
a preferência de filtro é revertida. Falhas do processador durante a chamada ou
sobrecarga do DeepFilterNet desviam o sinal para o microfone sem esse filtro e
mostram um aviso. O usuário pode então escolher RNNoise/Padrão. Encerrar a chamada
fecha também microfones ainda inicializando. O modo Padrão permanece como padrão
para não ativar um modelo pesado sem escolha do usuário.

## Verificação

- artifacts/check-denoise.mjs / denoise-report.json: executa os dois motores WASM
  reais em Chromium, com ruído determinístico e voz de teste. Mede atenuação,
  presença de saída de voz, recuperação após falha simulada e encerramento das
  trilhas. Não é um benchmark perceptivo de qualidade nem comparação com Krisp.
- artifacts/check-denoise-call.mjs: troca Padrão/RNNoise/DeepFilterNet pela tela
  de configurações com uma chamada ativa e microfone silenciado; verifica mute,
  preferências e recuperação de download interrompido mantendo o microfone antigo.
  Inclui contrato Android, troca de câmera e encerramento da chamada.
- npm test: verificações de servidor, captura, isolamento e atualizadores.

A ponte Android foi exercitada em navegador. Não houve medição de bateria/latência
nem validação em um telefone físico nesta etapa. Todos os clientes carregam a
interface e os modelos do servidor; não é necessário um novo APK ou instalador.
