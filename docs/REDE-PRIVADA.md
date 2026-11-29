# Conectar o grupo sem publicar o servidor

## Configuração deste computador — 10/10/2026

O Roda foi configurado para `https://natan.tailcdc9d1.ts.net`, mantendo o
servidor em `127.0.0.1:4317`. A configuração anterior está protegida em
`data/config-backups/env-before-https`. O HTTPS foi habilitado na conta
Tailscale. A ativação local do proxy exige executar:

```bash
sudo tailscale serve --bg http://127.0.0.1:4317
```

O comando foi executado e o Serve está ativo, restrito à tailnet. A página e
`/api/meta` responderam HTTP 200 pelo HTTPS, com certificado verificado.
Use `tailscale serve status` para conferir e acesse o endereço HTTPS também no PC.
No cliente desktop, use **Roda → Trocar servidor**. Entre com sua conta normal;
o perfil de teste sem senha fica indisponível no acesso de rede.

Esta configuração de acesso não comprova conectividade de mídia entre PCs.

O cadastro desta instalação foi configurado sem convite (`RODA_REQUIRE_INVITE=0`).
Depois de entrar na rede Tailscale, o amigo abre o endereço e escolhe **Criar conta**.
As novas contas são membros; a conta administradora existente não muda.
O código de convite descrito no roteiro genérico abaixo só se aplica se a
exigência for reativada.

## Caminho sugerido: PC + Tailscale Serve

A documentação consultada em 09/10/2026 informa plano pessoal gratuito para até seis usuários. Confirme o plano na conta antes de ativar recursos pagos. Todos precisam de Tailscale e autorização na rede; não compartilhem uma única identidade ou senha.

1. Instale Tailscale no anfitrião e nos computadores dos amigos e conecte as contas à mesma rede privada. O anfitrião deve conseguir alcançar cada participante. Configure a política de acesso para permitir somente os dispositivos/pessoas do grupo e as portas necessárias. A configuração padrão da conta pode ser mais ampla do que seu grupo precisa.
2. No PC anfitrião, consulte seu nome DNS na interface Tailscale, por exemplo `natan-pc.sua-rede.ts.net`.
3. Edite o `.env` na raiz do projeto, preservando as configurações existentes, e defina `RODA_ORIGIN=https://natan-pc.sua-rede.ts.net` com o nome real. Mantenha `RODA_HOST=127.0.0.1`. Em uma instalação nova, use `.env.example` como modelo.
4. Inicie `./iniciar-servidor.sh` (Linux) ou `iniciar-servidor.cmd` (Windows).
5. No terminal com Tailscale instalado, execute `tailscale serve --bg http://127.0.0.1:4317`. Siga a autorização de HTTPS se solicitada pelo Tailscale.
6. Abra o endereço HTTPS informado pelo Serve. O servidor confere esse endereço em `RODA_ORIGIN`; depois dessa configuração, use o endereço HTTPS também no anfitrião.
7. Envie a pasta/pacote do Roda, o endereço HTTPS e um convite individual para cada amigo.

Use **Serve**, que atende sua rede privada. A opção **Funnel** tem finalidade de exposição pública e não faz parte deste procedimento. Não há implantação na internet pública feita pelo assistente.

Documentação oficial: [Serve](https://tailscale.com/docs/features/tailscale-serve), [comando](https://tailscale.com/docs/reference/tailscale-cli/serve), [plano gratuito](https://tailscale.com/docs/reference/free-plans-discounts).

## Verificar a chamada

Uma conexão HTTPS/WebSocket funcionando não prova que o caminho de mídia está funcionando. No primeiro teste, abra a sala em dois PCs, confirme voz nos dois sentidos, ligue as duas câmeras e depois compartilhe tela. Teste também entre provedores diferentes. Na configuração inicial, a aplicação não contata servidores públicos de STUN/TURN; ela tenta candidatos locais disponíveis na rede privada.

Caso a chamada não conecte, o navegador pode não anunciar/usar os candidatos da VPN ou pode haver restrição de firewall. Use um TURN autenticado no PC/rede privada ou um serviço TURN externo. O Tailscale não foi configurado nem validado entre dois dispositivos nesta entrega.

## TURN coturn opcional

O backend já gera credenciais temporárias de uma hora no formato TURN REST do coturn. Não envie o segredo permanente aos clientes.

Instale coturn em um host da rede privada. Gere um segredo com `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` e mantenha-o privado. Exemplo de configuração a adaptar ao IP Tailscale real:

```
listening-ip=100.100.100.100
relay-ip=100.100.100.100
listening-port=3478
min-port=49160
max-port=49200
realm=roda-privada
use-auth-secret
static-auth-secret=COLOQUE_AQUI_O_SEGREDO_ALEATORIO
fingerprint
no-cli
no-multicast-peers
no-tls
no-dtls
user-quota=12
total-quota=96
```

Esse exemplo usa TURN UDP/TCP **dentro do Tailscale cifrado**. Não é configuração para abrir um relay à internet pública. Para deployment público, use TLS, certificados, endereços externos corretos, regras de peers, limites e firewall adequados. Não habilite `no-auth` nem `allow-loopback-peers`.

Permita acesso às portas de escuta e relay apenas entre os membros/dispositivos do grupo na rede privada. Confirme os parâmetros contra a versão instalada do coturn. Configure no `.env` do Roda:

```
RODA_TURN_URL=turn:100.100.100.100:3478?transport=udp,turn:100.100.100.100:3478?transport=tcp
RODA_TURN_SECRET=O_MESMO_SEGREDO_DO_COTURN
RODA_RELAY_ONLY=1
```

Reinicie o servidor e entre novamente na aplicação para buscar a configuração atualizada. Com relay obrigatório, todo o tráfego de mídia depende do host TURN, consome sua banda e passa pela rede privada. As credenciais duram uma hora; uma chamada muito longa pode precisar ser reconectada porque esta versão não renova as credenciais TURN em segundo plano.

Referência: [coturn / turnserver](https://github.com/coturn/coturn/wiki/turnserver). Integração compatível implementada, porém sem servidor coturn provisionado/testado nesta entrega.
