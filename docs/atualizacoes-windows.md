# Atualizações do Windows

A partir do Roda 0.3.2, o programa consulta o servidor privado 10 segundos após abrir e a cada 30 minutos. O menu Roda → Verificar atualizações permite consultar manualmente. Precisa do Tailscale conectado e do servidor ligado.

Uma versão mais nova é baixada em segundo plano, verificada e instalada silenciosamente ao sair do Roda. Depois, o usuário abre o programa normalmente. A instalação espera o processo encerrar; não fecha chamadas para atualizar. O componente Tailscale é ignorado durante essa atualização, e a pasta de configurações do usuário é preservada.

As versões 0.3.0 e 0.3.1 precisam instalar 0.3.2 manualmente uma vez: elas não possuem o atualizador.

## Publicar uma próxima versão

1. Aumentar a versão em package.json, package-lock.json (somente a raiz), desktop/preload.cjs e tools/windows/installer.nsi.
2. Executar scripts/build-windows.sh com Node e NSIS disponíveis.
3. Executar `node scripts/publish-windows.mjs`.

O script publica o instalador em data/releases/windows e atualiza o manifesto. Não é necessário reiniciar o servidor a cada publicação. Uma versão já publicada não pode receber bytes diferentes; aumente a versão para uma nova compilação.

A chave privada Ed25519 está em data/update-keys/windows-private.pem (permissão 0600) e NÃO entra no instalador. Faça backup privado dela: clientes existentes confiam na chave pública empacotada em desktop/update-public.pem. Não substitua essas chaves para resolver erros de publicação.

O atualizador usa um endereço HTTPS fixo, recusa redirecionamentos, valida assinatura do manifesto, produto, versão crescente, tamanho e SHA-256 do instalador. Downloads incompletos não são executados. A assinatura interna de atualização é independente da assinatura Authenticode/SmartScreen do Windows.

Verificações realizadas: testes de assinatura e metadados, download íntegro/corrompido, publicação/Range, compilação NSIS e inspeção do pacote. A instalação automática completa ainda precisa ser exercitada num Windows real quando houver a próxima versão.
