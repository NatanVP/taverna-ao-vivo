<p align="center">
  <img src="docs/media/capa.png" alt="Brasão do TAV, um D20 dourado com uma cantora erguendo uma caneca, o nome T·A·V, Taverna Ao Vivo, e o lema Chega mais. A sala é nossa." width="100%">
</p>

<p align="center">
  <strong>Chat, voz, vídeo e tela para a sua turma.</strong><br>
  Um servidor que roda no seu PC, sem nuvem de ninguém no meio.
</p>

<p align="center">
  <a href="LICENSE"><img alt="Licença MIT" src="https://img.shields.io/badge/licen%C3%A7a-MIT-E3A94F"></a>
  <img alt="Node 24" src="https://img.shields.io/badge/Node-24-3A2C14">
  <img alt="Plataformas" src="https://img.shields.io/badge/plataformas-navegador%20%C2%B7%20Windows%20%C2%B7%20Linux%20%C2%B7%20Android-26221E">
  <img alt="Até seis pessoas" src="https://img.shields.io/badge/chamada-at%C3%A9%206%20pessoas-D7B56D">
</p>

<p align="center">
  <a href="#recursos">Recursos</a> ·
  <a href="#instalar">Instalar</a> ·
  <a href="#aplicativos">Aplicativos</a> ·
  <a href="#seguran%C3%A7a-e-privacidade">Segurança</a> ·
  <a href="#testes">Testes</a> ·
  <a href="#como-contribuir">Contribuir</a>
</p>

<p align="center">
  <img src="docs/media/abertura.webp" alt="Um D20 dourado se desenha, cai no 20, vira o brasão do TAV e a câmera recua até a barra lateral do aplicativo" width="860">
</p>

<p align="center"><a href="docs/media/tav-apresentacao.mp4"><strong>▶ Assista à apresentação de 1 minuto</strong></a></p>

No vídeo: o chat da turma, a sala de voz, uma transmissão de tela, o painel de sons, os ajustes de voz, um clipe gravado e o perfil. Todas as telas são do TAV de verdade, gravadas com pessoas e dados de mentira.

---

## O que é o TAV

O **TAV, Taverna Ao Vivo**, é um lugar para um grupo pequeno de amigos conversar, entrar numa chamada, mostrar a tela e jogar junto. Ele foi feito para até **seis pessoas** e roda num **servidor que fica no seu próprio computador**.

- 🍺 **Servidor seu**: mensagens, arquivos e contas ficam num banco SQLite na sua máquina.
- 🎲 **Chamada direta entre as pessoas**: voz, câmera e tela vão de um para o outro por WebRTC, em malha. O servidor só faz a sinalização.
- 🛡️ **Acesso privado**: a ideia é publicar o servidor só para a sua rede privada (por exemplo, com o [Tailscale](https://tailscale.com)). Quem não está nela não enxerga nem a tela de entrada.
- 🗡️ **Visual de taverna**: madeira escura, ouro velho e o brasão do D20. A interface e as mensagens são em português do Brasil.

No código, o projeto ainda se chama **Roda** (o nome antigo): é o nome do pacote, do servidor e dos scripts.

---

## Recursos

### Sala de voz com um clique

Clique numa sala de voz e você já está na chamada. Quem fala ganha o contorno aceso, e dá para ligar câmera e tela ao mesmo tempo. Cabem seis pessoas, cada uma com o seu volume.

<p align="center"><img src="docs/media/chamada.webp" alt="A Lia clica em Sala da galera, os quadros da chamada aparecem e o contorno passa de quem fala para quem responde" width="860"></p>

- Microfone por detecção de voz (com sensibilidade) ou **aperte para falar** (Espaço, V, B ou F8, e atalhos globais no app de computador).
- Volume geral e volume de voz e de tela **por pessoa**, além de silenciar alguém só para você.
- **Nivelador de vozes recebidas**, para quem fala baixo não sumir, e **atenuação** dos outros sons enquanto alguém fala.
- Câmera com **fundo desfocado, cor ou imagem**, processados no seu aparelho.
- Grade que se ajusta ao espaço, foco numa pessoa, tela cheia e janela flutuante.
- A chamada **volta sozinha** se a conexão cair e mantém o estado do microfone.

### Sua tela, ao vivo

Transmita a tela (com o áudio dela) para quem está na sala. Quem quiser assistir toca em **Assistir**, e você vê quem está vendo. A qualidade é sua: de 720p a 2160p, de 15 a 60 quadros por segundo, ou a resolução original da tela, e cada espectador recebe uma qualidade econômica se a conexão dele for fraca.

<p align="center"><img src="docs/media/live.webp" alt="A câmera mergulha na transmissão do Rafa até o mapa da partida de RPG ocupar a tela, com a frase Sua tela, ao vivo" width="860"></p>

### Conversa que fica

Canais de texto e mensagens diretas, com histórico guardado, **reações**, **mensagens fixadas**, **anexos** de até 20 MB, indicador de digitação, contagem de não lidas, notificações e uma **busca** que destaca o resultado na conversa.

<p align="center"><img src="docs/media/banner-chat.png" alt="Banner: Conversa que fica, com a busca destacando a palavra mapa no chat" width="100%"></p>

### Um som pra todos

O **painel de sons** do grupo guarda trechos de até 60 segundos. O som toca no aparelho de cada pessoa da chamada, sem passar pelo seu microfone, e cada um pode ter atalhos próprios.

<p align="center"><img src="docs/media/banner-sons.png" alt="Banner: Um som pra todos, com o painel de sons tocando Vitória" width="100%"></p>

### Voz limpa, sem eco

Filtro de ruído no próprio aparelho (**RNNoise** ou **DeepFilterNet**), cancelamento de eco e ganho automático. Se o aparelho for fraco para o filtro escolhido, o TAV cai sozinho para um mais leve. Em **Configurações → Voz e vídeo**:

- a ajuda **"Problemas com a voz? Teste estas configurações"**, com o que fazer para chiado, voz robótica, eco, volume que sobe e desce e travamentos;
- os perfis prontos **Sem fone** e **Com fone**. No app Android, o perfil certo entra sozinho quando você conecta ou tira o fone;
- um **diagnóstico da chamada** que pode ser enviado na conversa, para investigar quedas de áudio.

<p align="center"><img src="docs/media/banner-voz.png" alt="Banner: Voz limpa, sem eco, com a ajuda Problemas com a voz aberta" width="100%"></p>

### Guardou o lance

Grave até **dois minutos** da sua tela ou câmera. Se as outras pessoas permitirem, a voz delas entra junto. O arquivo WebM fica salvo no seu computador.

<p align="center"><img src="docs/media/banner-clipe.png" alt="Banner: Guardou o lance, com a gravação da tela em andamento" width="100%"></p>

### Do seu jeito

Perfil com banner (imagem ou GIF), foto ou GIF animado, avatar em emoji, título, bio e status: **online**, **ausente** (automático depois de 10 minutos parado), **não perturbe** (silencia o toque de chamada) ou **invisível**.

<p align="center"><img src="docs/media/banner-perfil.png" alt="Banner: Do seu jeito, com o cartão de perfil da Lia, Mestre da mesa" width="100%"></p>

### No PC e no celular

<p align="center"><img src="docs/media/banner-aparelhos.png" alt="Banner: No PC e no celular, com o TAV num monitor e no celular" width="100%"></p>

Veja [Aplicativos](#aplicativos).

---

## Instalar

O servidor precisa do **Node.js 24** e roda em Linux ou Windows.

```bash
git clone https://github.com/NatanVP/taverna-ao-vivo.git
cd taverna-ao-vivo
npm install
npm start            # ou ./iniciar-servidor.sh
```

O servidor sobe em `http://127.0.0.1:4317`. Na primeira vez, ele grava um convite de uso único em `data/primeiro-convite.txt`: a conta criada com ele é a **administradora**. Depois disso, use **Convidar um amigo** dentro do TAV.

Para os amigos entrarem, publique o servidor só na sua rede privada. Com o Tailscale, por exemplo:

```bash
tailscale serve --bg 4317
```

e defina `RODA_ORIGIN` com o endereço HTTPS que ele mostrar.

### Configuração

As opções vêm de variáveis de ambiente ou de um arquivo `.env` na pasta do projeto.

| Variável | Padrão | Para que serve |
| --- | --- | --- |
| `PORT` | `4317` | Porta do servidor |
| `RODA_HOST` | `127.0.0.1` | Interface de rede; deixe em loopback e publique pela rede privada |
| `RODA_ORIGIN` | vazio | Endereço público canônico (ex.: `https://minha-maquina.minha-rede.ts.net`) |
| `RODA_DATA` | `./data` | Pasta do banco, dos anexos e das chaves |
| `RODA_REQUIRE_INVITE` | `1` | `0` libera o cadastro sem convite |
| `RODA_TEST_PROFILE` | `0` | `1` mostra o perfil de teste (só em loopback) |
| `RODA_STUN_URL` | vazio | Servidor STUN próprio |
| `RODA_TURN_URL` e `RODA_TURN_SECRET` | vazio | Servidor TURN (credenciais temporárias) para redes que bloqueiam conexão direta |
| `RODA_RELAY_ONLY` | `0` | `1` força todo o tráfego pelo TURN |

---

## Aplicativos

Baixe o instalador do Windows, o pacote do Linux e o APK do Android na [página de releases](https://github.com/NatanVP/taverna-ao-vivo/releases/latest).

| Onde | Como usar |
| --- | --- |
| **Navegador** | Abra o endereço do servidor. Funciona no computador e no celular, com layout próprio para telas pequenas. |
| **Windows e Linux** | App em Electron: `npm run desktop` para testar, `npm run pack:windows` ou `npm run pack:linux` para gerar o pacote. Traz atalhos globais, áudio da tela no Linux e atualização assinada no Windows. |
| **Android** | APK com a conexão privada do Tailscale embutida, só para o próprio app. A chamada continua com a tela apagada e tem notificação de controle. Gere com `scripts/build-android.sh`. |

Detalhes de compilação, limites e atualizações em [docs/APLICATIVOS.md](docs/APLICATIVOS.md) e [docs/ATUALIZACOES.md](docs/ATUALIZACOES.md).

---

## Segurança e privacidade

- Toda mudança feita pela web exige o host canônico, o cabeçalho `Origin` e o cabeçalho `X-Roda-Request`, inclusive a conexão WebSocket.
- Sessões e convites são guardados só como hash SHA-256, e as senhas usam scrypt.
- O remetente de cada mensagem sai da sessão, e o servidor confere o acesso antes de qualquer leitura ou escrita em canal, mensagem direta, arquivo ou sinal.
- O conteúdo das pessoas entra na página só como texto, e os arquivos são servidos como download.
- O app de computador roda com sandbox e isolamento de contexto, sem Node no renderer.
- Atualização assinada: o Windows exige um manifesto Ed25519, e o Android exige o certificado fixado e uma versão sempre maior.

Cada uma dessas regras tem teste. Veja [docs/ARQUITETURA.md](docs/ARQUITETURA.md).

---

## Testes

| Camada | Comando |
| --- | --- |
| Servidor e unidades | `npm test` |
| Navegador com dois clientes WebRTC | `npm run test:browser` |
| Recursos de chamada | `npm run test:calls` |
| Seis participantes | `npm run test:six` |
| App de computador | `npm run test:desktop` |
| Regressões específicas | `node test/check-*.mjs` |

Os testes de navegador usam Chromium pelo Playwright, com câmera e microfone simulados.

---

## Mapa do código

| Área | Onde |
| --- | --- |
| Servidor | `server/index.js` (Express 5, `ws` e `node:sqlite`) e os módulos `server/*.js` |
| Interface | `public/app.js` e `public/call.js`, em JavaScript puro com módulos ES, sem build e sem framework |
| Mídia | `public/call-audio.js`, `noise-filter.js`, `call-background.js` e os worklets de áudio |
| Computador | `desktop/` (Electron) |
| Android | `android/roda.patch` sobre o app do Tailscale (commit fixado em `android/UPSTREAM.md`) |
| Documentação | `docs/` (estado, chamadas, arquitetura, inventário) |

---

## Como contribuir

Issues e pull requests são bem-vindos. Antes de enviar:

1. Escreva o teste que falha primeiro e depois a correção.
2. Rode `npm test` e os testes de navegador da área que você mexeu.
3. Mantenha a interface e as mensagens em português do Brasil.

---

## Licença

O código do TAV está sob a [licença MIT](LICENSE).

Componentes de terceiros mantêm as próprias licenças:
- o app Android é derivado do [Tailscale para Android](https://github.com/tailscale/tailscale-android) (BSD-3-Clause);
- o MediaPipe usa Apache 2.0;
- o RNNoise e o DeepFilterNet trazem as licenças e os avisos em `public/vendor/denoise/`;
- as fontes Cinzel e Alegreya Sans usam a SIL Open Font License.

O TAV não é um aplicativo oficial da Tailscale.
