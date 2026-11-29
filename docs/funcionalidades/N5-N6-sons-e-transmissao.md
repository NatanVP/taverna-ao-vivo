# N5 + N6 — Painel de sons com atalhos e "Assistir" a transmissão

Combinado com o Natan em 20/10/2026 (Taverna, parte 5). Maquete: `.superpowers/brainstorm/` (local).

## Por quê

- Sons: hoje não dá para saber se o seu som ainda está tocando nem tocar sem abrir o painel. O Natan quer tocar sons jogando, com o jogo em primeiro plano.
- Transmissão: hoje a tela vai para todos da sala automaticamente, e quem transmite manda uma cópia para cada pessoa. Ninguém sabe quem está vendo.

## Sons (N5) — decisões do Natan

1. **Tocar vira Parar** enquanto um som que *você* tocou está tocando; volta sozinho ao terminar.
2. **Cada um só para o próprio som.** Sons dos amigos não ganham "Parar" na sua tela.
3. Tocar outro som substitui o seu anterior (já é assim).
4. **Atalhos escolhidos por cada pessoa**: "Definir atalho" em cada som + um atalho "Parar meu som". Grava a combinação que a pessoa apertar. Salvos **neste aparelho**.
5. **Globais no app de computador** (Windows e Linux), mesmo jogando ou minimizado. No navegador e no Android, só com a Taverna em foco.
6. Fora de chamada o atalho não faz nada. Combinação repetida é recusada com aviso. A tela de gravação avisa que o jogo deixa de receber aquela tecla.
7. Atalhos editáveis no painel de sons (ao lado de cada som) e listados em Configurações → Atalhos.
8. Indicador discreto de quem está tocando o quê (ex.: "Bia: Risada").
9. **Fora do escopo:** pressionar para falar global (o atalho global não informa quando a tecla é solta).

## Transmissão (N6) — decisões do Natan

1. **Envio sob demanda:** a tela só é enviada para quem clica em **Assistir**. Ninguém assistindo = nada enviado.
2. Para quem não assiste: quadro "AO VIVO" com "Fulano está transmitindo", botão **Assistir** e o **olhinho com o número** de quem assiste; passar o mouse/tocar mostra os nomes.
3. Quem assiste também vê o olhinho e tem **Parar de assistir** (deixa de receber a tela e o som dela).
4. Para quem transmite, em **Configurações → Transmissão**: "Mostrar quem assiste" como **olhinho** (nomes ao passar o mouse) ou **fotos** empilhadas no canto, com **tamanho** e **transparência** ajustáveis.
5. Barra lateral: o selo "AO VIVO" ganha o número de quem assiste; clicar nele entra na sala e já assiste.

## Restrições

- Cliente novo precisa funcionar com o servidor antigo: pedidos de assistir trafegam pelo `signal` já existente (o servidor repassa sem olhar o conteúdo). Só o número na barra lateral para quem está fora da sala usa um campo novo `viewers` em `media` (servidor precisa reiniciar; antes disso o número só falta).
- Atalhos globais exigem o app desktop novo (0.3.5): `globalShortcut` no processo principal, `GlobalShortcutsPortal` ligado para Wayland, IPC validando `senderFrame`. Publicar a versão só com autorização.
- Malha P2P com até 6 pessoas e "perfect negotiation": adicionar/remover a faixa da tela por par deve renegociar sem derrubar áudio/câmera.
- Sem dependências novas; textos em português.

## Escolhas do Claude (a conferir no uso)

- Quem estava assistindo e o transmissor troca a fonte da tela continua assistindo.
- Ao começar a transmitir, ninguém recebe até clicar em Assistir — inclusive quem já estava na sala.
- Em "fotos", padrão: tamanho médio (28 px), transparência 20%; limites 20–56 px e 0–80%.
- Atalho no navegador/Android usa as mesmas combinações gravadas, ouvidas só com a Taverna em foco e fora de campos de texto.
- No KDE/Wayland, se o sistema recusar o atalho, a Taverna avisa "O sistema não liberou o atalho X" e ele continua valendo com a Taverna em foco.

## Testes que garantem

- Sons: botão alterna Tocar/Parar e volta ao fim; "Parar" só para o próprio; atalho em foco toca e para; combinação repetida recusada; Configurações → Atalhos lista os sons.
- Desktop: IPC de atalhos rejeita quadro de outra origem; aceleradores inválidos recusados; registro/cancelamento ao trocar a lista (`npm run test:desktop` exige sessão gráfica).
- Transmissão (2–3 navegadores): sem clicar, o outro não recebe vídeo da tela (`getStats` sem bytes de vídeo da tela); Assistir → recebe; olhinho mostra 1 e o nome; Parar de assistir → para de receber; configuração "fotos" mostra a foto com tamanho/transparência; 6 pessoas continua passando.
