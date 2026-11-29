# Revisão geral noturna — relatório da manhã (27/11/2026)

Sessão autônoma de 01h às 07h30: Claude Code orquestrando, dois Codex trabalhando. Nada foi publicado, o servidor
de produção não foi reiniciado e `.env`/`data/` não foram tocados.

## Onde está o trabalho

- **Tudo junto na branch `revisao-noturna-integrada`** (worktree `.alethe/worktrees/revisao-integrada`), 24 commits
  sobre a `main`. A `main` não recebeu código, porque a produção serve `public/` direto do disco da `main` e uma edição
  ali chegaria aos amigos sem a sua revisão.
- Branches intermediárias, já incluídas na integrada: `revisao-noturna` (web/servidor), `revisao-noturna-recursos`
  (Android/Windows + recursos), `revisao-noturna-desktop` (Electron).
- Relatórios desta pasta: `bugs-web-servidor.md`, `bugs-android-windows.md`,
  `correcoes-web-servidor.md`, `recursos-entrega.md`, `revisao-cruzada-web.md`, `revisao-cruzada-recursos.md`,
  `correcoes-desktop.md`, `integracao.md`.

## Verificação final (rodada pelo orquestrador na ponta `18c3aad`)

`harness-check` PASS (node-unit, js-syntax); `npm test` 95/95; `test:browser`, `test:calls`, `test:six`,
`android-call-bridge` com saída 0; os 51 `test/check-*.mjs` com saída 0; `check-chat-links --desktop` com saída 0.
Os testes de Electron rodam com `test/desktop-network-guard.cjs` (sem Tailscale, sem atualizador). `test:desktop` foi
rodado pelo Codex 2 com o guard, não repetido pelo orquestrador.

## Corrigido (cada item com teste que falhava antes)

| # | Problema | Onde chega |
| --- | --- | --- |
| B1 | Microfone/câmera continuavam ligados depois de fechar as Configurações | cliente |
| B5, M1 | Mensagem duplicada (Enter repetido; clicar no canal atual durante o envio) | cliente |
| B6 | Anexo antigo reaparecia ao ir A→B→A durante o upload | cliente |
| B2 | Reconexão após falha HTTP voltava sem as mensagens perdidas | cliente |
| I1 | Fechamento atrasado do socket antigo derrubava o login/a chamada nova | cliente |
| I2 | "Carregar anteriores" lento ressuscitava mensagem apagada | cliente |
| B3, M2 | Paginação perdia mensagens com o mesmo horário; cursor novo usa o índice (3,1 → 0,13 ms, base sintética de 50 mil) | **servidor** |
| B4 | Busca "árvore" não achava "ÁRVORE" | **servidor** |
| W3 | Atalhos globais (ex. F8) ficavam presos fora da chamada e no login | cliente |
| A1 | "Som de mensagem" desligado não silenciava a notificação do Android | cliente + **APK** |
| W2 | Desktop ficava preso na tela de conexão quando o servidor voltava | **instalador** |
| W4 | Seletor de tela expirado (2 min) deixava o modal aberto e inútil | cliente + **instalador** |
| Segurança | Electron autorizava abrir link pela URL da janela: um iframe abria link sem clique. Agora só clique real no documento principal, http/https, sem credenciais | **instalador** |
| T1 | Teste de denoise desatualizado | teste |

## Recursos novos

- Links http/https clicáveis no chat (nós DOM, sem `innerHTML`; no desktop abre no navegador do sistema).
- Rascunho por pessoa e por conversa.
- Silenciar notificações por conversa (as não lidas continuam contando; o Não perturbe continua valendo).

## Precisa de você

1. Revisar e juntar `revisao-noturna-integrada` na `main`. O cliente novo funciona com o servidor antigo, e chega aos
   amigos assim que entrar na `main`.
2. Autorizar o reinício do servidor: liga B3/B4/M2 e o lido sincronizado do N9, pendente desde 29/10.
3. Gerar e publicar o instalador Windows (W2, W4, segurança dos links) e o APK (A1: precisa ler `silent` em
   `android/roda.patch`, ainda não feito).
4. Escolher os próximos recursos candidatos: busca com destaque, citar mensagem, painel de fixadas, estado da
   reconexão da chamada, Markdown pequeno, qualidade econômica por espectador, abaixar sons quando alguém fala.

## Achado e não corrigido

- **W1 (alto):** a atualização do Windows copia direto em cima da instalação; uma falha no meio deixa versões
  misturadas. Precisa de staging/rollback no NSIS e de teste num Windows descartável.
- **A2:** depois de negar a permissão de notificação uma vez, o Android nunca mais pede (precisa de APK).
- **Voz baixa e queda no Android (suspeitas S1–S5, ver `bugs-android-windows.md`):** WebView destruída mata a chamada;
  não há WifiLock nem isenção de bateria; a rota de áudio só é reaplicada quando muda o viva-voz; entrar e minimizar
  rápido; nivelador que falha em silêncio. Para confirmar: `adb logcat -s RodaCall` no celular dela durante uma queda.
- O `INDICE.md` está desatualizado em vários itens que já existem (não lidas, ausente automático, toque em DM).

## Depende de hardware real

Android físico (notificações, segundo plano, rota de áudio), Windows real (instalador, navegador padrão, toast),
áudio percebido. Os testes usam mídia sintética.

## Transparência

Nos primeiros testes de Electron, o app de teste leu `desktop/update-public.pem` (a chave pública do atualizador, sem
imprimir o conteúdo) antes de o isolamento valer. Isso foi corrigido com `verifyDesktopGuard` obrigatório e todos os
testes de Electron foram repetidos isolados. Nenhum acesso a `.env`, `data/`, à rede ou ao Tailscale.
