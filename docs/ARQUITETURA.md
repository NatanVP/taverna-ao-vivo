# Roda: decisões

Pesquisa e implementação inicial em 09/10/2026. Grupo-alvo: até seis pessoas, Windows e Linux, computador do anfitrião ligado. Interface acessível por navegador no celular; a validação móvel realizada foi apenas de layout.

## Implementação atual

```
Roda desktop (Electron isolado) / navegador HTTPS
       | HTTP: contas, histórico, arquivos
       | WebSocket: eventos e sinalização autenticada
       v
PC anfitrião: Node.js 24 + Express + WebSocket + SQLite
       |
       +-- data/roda.sqlite e arquivos privados

Participante <====== WebRTC DTLS-SRTP ======> Participante
              conexão direta ou TURN
```

O desktop usa a interface servida pelo anfitrião. Os amigos precisam do pacote do cliente e do endereço; não precisam instalar Node. Só o anfitrião executa o servidor. O SQLite mantém histórico, perfis, sessões e convites. Não há servidor corporativo a reconstruir.

As chamadas usam malha P2P: cada participante envia mídia aos demais. Isso reduz a necessidade de servidor de mídia, mas uma transmissão de 8 Mbps para cinco colegas pode exigir aproximadamente 40 Mbps de upload, antes de câmera, áudio e overhead. A opção 4K/60 fps solicita essa qualidade; não garante que todos os equipamentos e redes consigam entregá-la. Para muitas câmeras simultâneas ou conexões fracas, migrar a mídia para uma SFU será preferível.

## Hospedagem pesquisada

| Opção | Custo e requisitos | Situação |
|---|---|---|
| PC + rede privada Tailscale | Plano pessoal atual de até 6 usuários; PC e internet do anfitrião ligados; cada participante instala Tailscale | Recomendada para o grupo; aguarda configuração da rede/conta |
| PC + TURN próprio | Usa banda e energia do PC; autenticação temporária; conectividade, portas e firewall precisam ser configurados | Backend possui suporte a coturn; relay não foi implantado |
| Cloudflare Workers + D1 + Durable Objects + Realtime | Limites gratuitos separados para aplicação/dados e franquia de mídia; demanda conta e outra implantação do backend | Alternativa pesquisada, não implementada |

Na documentação consultada, Cloudflare Realtime SFU e TURN compartilham 1.000 GB de saída gratuitos por mês e o excedente custa US$ 0,05/GB. A franquia não significa uso ilimitado gratuito. Workers Free anuncia 100.000 requisições/dia. O servidor Node/SQLite atual não roda integralmente em um Worker: armazenamento e coordenação teriam de ser portados. Um túnel HTTP não substitui TURN/SFU para mídia WebRTC.

Referências oficiais: [Cloudflare Realtime](https://developers.cloudflare.com/realtime/sfu/platform/pricing/), [Workers](https://developers.cloudflare.com/workers/platform/limits/), [Tailscale gratuito](https://tailscale.com/docs/reference/free-plans-discounts), [Serve](https://tailscale.com/docs/features/tailscale-serve).

## Segurança implementada e limites

- Cadastro fechado por convite aleatório, hash do convite no banco, expiração e consumo atômico. Primeiro convite cria o administrador; convites seguintes não concedem esse papel.
- Senhas derivadas com scrypt N=131072, r=8, p=1 e salt por conta. Duas derivações simultâneas no máximo. Não há senha padrão.
- Sessões aleatórias armazenadas como hash; cookie HttpOnly, SameSite=Strict, Secure quando o endereço é HTTPS; expiração em 90 dias, renovada no máximo uma vez por dia enquanto a conta é usada (sessão parada por 90 dias expira). Logout, troca de senha e remoção revogam sessões.
- Origem e Host verificados em HTTP/WebSocket; cabeçalho de requisição nas mutações; limites de tamanho, frequência, conexões e capacidade da sala. O proxy não é confiado para inventar endereços IP.
- Permissão conferida no servidor para cada DM, arquivo, mensagem e sinal de chamada. O identificador do remetente vem da sessão, nunca de um campo enviado pelo cliente.
- Conteúdo de mensagens inserido como texto. Arquivos servidos como download, `nosniff`, sem execução de HTML/SVG. Limite atual de 20 MB por arquivo e 1 GB total; não existe varredura antivírus nem limpeza de arquivos órfãos nesta versão.
- Renderer Electron com sandbox, isolamento de contexto e sem integração Node. IPC do seletor de servidor limitado à janela local. URLs remotas exigem HTTPS; navegação a outras origens e novas janelas bloqueadas; permissão de mídia e escolha da fonte de tela explícitas.
- Capturas encerradas quando a pessoa sai; resultados tardios de pedidos de permissão são descartados e suas tracks encerradas.
- Dados do servidor ficam acessíveis ao dono do PC. O chat não tem criptografia ponta a ponta nem criptografia própria do banco em repouso. WebRTC cifra mídia no transporte. Isso não oferece verificação independente da identidade dos participantes contra um servidor comprometido. O servidor pode entregar atualizações de interface aos clientes.
- A segurança não foi auditada externamente. O fato de serem amigos não elimina necessidade de atualizações, revogação e backups protegidos. Executáveis distribuídos não têm assinatura comercial nem atualização automática.

Referências: [OWASP senhas](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [autenticação](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html), [WebSocket](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html), [Electron](https://www.electronjs.org/docs/latest/tutorial/security), [negociação WebRTC](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Perfect_negotiation), [captura de tela](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia), [coturn](https://github.com/coturn/coturn/wiki/turnserver).

## Escopo restante para a solicitação integral

A versão 0.1 é uma base funcional. Ainda faltam, entre outros: avatares/imagens animadas, banners, emojis personalizados e stickers, Markdown completo, threads, respostas encadeadas, menções/notificações, permissões por categoria, múltiplas comunidades, recuperação de senha amigável, compartilhamento de áudio do sistema confiável no Linux, gravação/streaming avançado, SFU, atualização e assinatura dos clientes, testes de carga com seis PCs, validação física Windows e celular e implantação externa.
