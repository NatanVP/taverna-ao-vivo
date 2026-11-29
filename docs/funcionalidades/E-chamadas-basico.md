# Bloco E — Chamadas: o básico

Revisão com o Natan em 20/10/2026.

## Aprovadas como estão

| ID | Funcionalidade | Decisão | Teste que garante |
| --- | --- | --- | --- |
| E1 | Entrar/sair da sala, até 6, malha P2P | Manter | `test/browser.mjs`, `test/six-peers.mjs` |
| E3 | Entra com microfone ligado (exceto pressionar para falar) | Manter | `test/browser.mjs` |
| E4 | Desativar áudio também desliga o microfone e restaura depois | Manter | `test/call-features.mjs` |
| E5 | Câmera começa desligada; trocar frontal/traseira só no celular | Manter | `test/android-call-bridge.mjs` |
| E7 | Áudio da tela (Windows sem o som do Roda; Linux por aplicativo) | Manter. **Validado no uso real pelo Natan: som do jogo sem eco das vozes** | `test/capture-audio.test.js` |
| E8 | Sons de entrar/sair/mutar ligados por padrão | Manter. O teste novo achou e corrigiu um bloqueio dos sons nos primeiros 100 ms da página | `test/call-sounds.test.js` |
| E9 | Chamada continua ao navegar em outros canais | Manter | `test/browser.mjs` |

## E2 — Toque de chamada em DM ✅ implementado (20/10/2026)

1. Toca quando alguém entra na chamada da DM e a outra pessoa não está nela; sair e voltar toca de novo.
2. Toca por 30 s. Sem resposta: quem ligou vê "Fulano não atendeu" e continua na chamada sozinho.
3. Recusar: quem ligou vê "Fulano recusou" e continua na chamada.
4. Se a pessoa já está em outra chamada, o aviso diz que "Atender" sai da chamada atual.
5. Aviso na tela + som; com status Ocupado, só o aviso, sem som.
6. Roda aberto em vários aparelhos: toca em todos; atender ou recusar em um para o toque nos outros.
7. Só com o Roda aberto (navegador, desktop, app Android em primeiro plano). Notificação do Android em segundo plano → "A fazer".

Implementação prevista: o servidor decide quando tocar (ele já sabe quem está em cada sala) e avisa os clientes da outra pessoa por WebSocket. Não exige APK nem instalador novo.

## E6 — Seleção de tela no app desktop ✅ implementado (20/10/2026, app 0.3.4)

- **Windows**: seletor do Roda com miniaturas, abas Telas/Janelas, botão Atualizar e a opção "Transmitir som dos outros programas" na mesma tela.
- **Linux/Wayland (KDE do Natan)**: a tela/janela só pode ser escolhida no seletor do sistema (regra do Wayland: apps não enxergam janelas alheias). **Bug confirmado pelo Natan**: depois do seletor do KDE aparece uma caixa do Roda com um botão sem nome e "Cancelar". Ela será removida: a escolha do KDE é usada direto. A pergunta "qual aplicativo transmite o som" continua (a lista vem dos apps tocando áudio, não da janela escolhida).
- **Linux/X11**: mesmo seletor com miniaturas do Windows, sem a opção de som do Windows (o som segue pela pergunta do aplicativo).
- Exige versão nova do app desktop (0.3.4). No fim do bloco E: gerar, e perguntar ao Natan antes de publicar.

## Testes que garantem E2 e E6

- `test/dm-ring.test.js` — servidor: quem recebe, recusar, atender em outro aparelho, tempo esgotado, quem ligou sai, sala de voz não toca.
- `test/check-dm-ring.mjs` — navegador: aviso, Recusar, Atender, "não atendeu".
- `test/screen-sources.test.js` — decisão do fluxo (direto/seletor/cancelar) e validação da resposta da página.
- `test/check-screen-picker.mjs` — seletor na página: abas, miniaturas, áudio do Windows, cancelar, atualizar.
- `test/check-desktop-screen-picker.mjs` — app Electron de ponta a ponta, incluindo o caso Wayland (uma fonte, sem segunda escolha).

Não coberto automaticamente: o silêncio do toque com status Ocupado, o som chegando de fato às caixas de som, e o seletor real do KDE (exige interação humana). A repetição do toque é testada em `test/call-sounds.test.js`.

## Riscos aceitos

- Entrar e sair repetidamente de uma DM faz tocar várias vezes (só o limite geral do WebSocket).
- A página do Roda recebe miniaturas das janelas abertas ao clicar em compartilhar (antes só a caixa nativa via os nomes).
