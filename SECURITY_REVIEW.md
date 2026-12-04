# Revisão de segurança — Map Music Pro

Data: 04/12/2026

Branch de trabalho: `security/firestore-hardening`

Branch de origem: `feature/firebase-session`

## Alterações já aplicadas nesta branch

- As gravações de links seguros agora usam o Firebase ID Token.
- O envio de solicitações agora usa autenticação.
- A criação de salas agora usa autenticação.
- A publicação de setlists e músicas compartilhadas agora exige autenticação.
- Os documentos públicos compartilhados passam a registrar o UID do criador, preparando autorização de escrita e exclusão por proprietário.

Commit: `0000f75aeece6b5d589bbc4e528d0b7a29a8c9f4`

## Achados que exigem correção antes de ativar regras restritivas

1. **Perfis:** a coleção `usuarios` é consultada para busca, sugestões, perfil de amigos e painel administrativo. O documento também armazena dados privados, como e-mail. Regras do Firestore não filtram campos individualmente. É necessário migrar os campos públicos para uma coleção `perfis_publicos` e ajustar as consultas antes de restringir a leitura de `usuarios`.
2. **Solicitações:** aceitar/recusar usa atualização parcial do documento. As regras devem permitir apenas ao destinatário alterar o status para estados válidos, e validar remetente/destinatário na criação.
3. **Notificações:** a função cliente permite indicar o UID destinatário. É necessário revisar os pontos de chamada e validar o remetente para impedir envio arbitrário ou falsificação.
4. **Salas:** o documento guarda estado, host, viewers e contagem. As operações de entrada/saída alteram um mapa de participantes. As regras precisam validar alterações de um único participante e impedir que um viewer altere o estado da apresentação ou o host.
5. **Chat global e mensagens de sala:** validar UID do autor, tamanho e campos permitidos na criação; restringir exclusão ao autor ou administrador.
6. **Presença e estatísticas:** validar UID do documento e limitar atualização ao proprietário; dados de presença podem ser legíveis apenas para usuários autenticados.
7. **Backups:** leitura e escrita somente pelo UID proprietário ou administrador.
8. **Links seguros:** a leitura por token é um fluxo de compartilhamento que ainda precisa ser mapeado integralmente; não liberar listagem pública nem gravação pública.
9. **Shows e letras:** a listagem atual lê documentos da coleção e filtra pelo prefixo do UID no navegador. É necessário migrar para consultas que permitam às regras comprovar o acesso ao proprietário.

## Limitação de validação

O repositório não contém `firestore.rules`, `firebase.json`, `.firebaserc` nem configuração de testes/emulador nos caminhos verificados. O conector disponível permite editar o GitHub, mas não oferece acesso ao projeto Firebase nem ao Firestore Emulator nesta sessão.

Por isso, este commit contém correções de autenticação no cliente, mas **não contém regras Firestore finais**. Não seria seguro inventar regras sem validar o modelo de dados e os fluxos acima: isso poderia expor dados privados ou bloquear funcionalidades legítimas.

## Próximas etapas obrigatórias

- Criar e migrar `perfis_publicos` sem perder perfis existentes.
- Corrigir validações de solicitações, notificações, salas e mensagens.
- Escrever `firestore.rules` e `firebase.json` para o modelo final.
- Executar testes com Firebase Emulator Suite: usuário A, usuário B, administrador, anônimo, proprietário e não proprietário.
- Validar fluxos funcionais: cadastro/login, perfil, busca, amigos, notificações, presença, salas, mensagens, backup, setlists e links compartilhados.
- Só então solicitar autorização separada para publicar as regras em produção.

**Status:** alterações parciais em branch isolada; regras ainda não implantadas; testes locais e de emulador não executados; produção inalterada.


## Auditoria administrativa complementar — 04/12/2026

- O painel administrativo e as operações sensíveis do cliente verificam a Custom Claim Firebase `admin === true`. O e-mail administrativo fixo não é usado isoladamente para conceder acesso.
- Não foi localizada rotina de atribuição da claim no HTML. A claim deve ser atribuída exclusivamente em ambiente confiável via Firebase Admin SDK.
- As verificações de claim no JavaScript não substituem regras do servidor. Todas as operações administrativas devem exigir `request.auth.token.admin == true`.
- Foi corrigido um fluxo de migração que enviava `status: 'ativo'` ao criar um novo UID. Agora o novo perfil começa como `pendente`; o método de autoedição não aceita status e preserva o valor existente. O perfil administrativo inicial continua podendo ser criado como ativo somente com claim admin.
- Regra obrigatória: usuário comum só pode criar perfil pendente e não pode alterar `status`, `statusEm` ou `acessoExpiraEm`.

## Bloqueio do recurso de link seguro

A UI chama `_verificarLinkSeguro()`, mas a função não existe no artefato auditado. A geração usa `Math.random` e Base64 (não hash criptográfico). Não liberar leitura/escrita pública para `links_seguros` nem usar esses links para autorizar acesso. A implementação correta exige serviço confiável, token criptograficamente aleatório, hash SHA-256, expiração e consumo atômico de uso único.

## Limites desta auditoria

Inspeção estática no GitHub. Não houve teste de runtime, Emulator Suite, migração real ou acesso ao Firestore de produção. A branch original e o projeto Firebase permanecem sem alterações.


## Atualização da revisão — implementação e rascunho de regras

As observações históricas acima descrevem os achados iniciais. O estado atual da branch inclui as correções e os bloqueios seguintes:

- Perfis públicos e privados foram separados. Busca, sugestões e perfis de terceiros usam `perfis_publicos`; e-mail, status e credenciais permanecem em `usuarios`. Links sociais ficam em `perfis_links`, lidos apenas após confirmação de amizade aceita.
- Gravações do próprio perfil usam allowlist; usuário comum não deve conseguir alterar status ou campos administrativos. Cadastro e migração de UID criam perfil como `pendente`.
- Solicitações, notificações, backups, estatísticas, presença e chat passaram a validar UID/sessão no cliente. A autorização real continua dependendo das regras.
- Presença de salas foi separada em `salas/{codigo}/participantes/{uid}`; somente o host atualiza o estado principal.
- Setlists e músicas públicas usam métodos de gravação dedicados com UID do proprietário, slug validado e conteúdo escapado ao renderizar.
- O script de migração continua dry-run por padrão, agora também adiciona `ownerUid` às coleções legadas de shows/letras e remove campos privados antigos de `perfis_publicos` quando executado com `--apply`. Não altera nem apaga documentos de `usuarios`.
- A geração de links seguros foi desativada na interface até existir uma rotina de resgate/verificação funcional. A coleção `links_seguros` fica negada no rascunho de regras.
- Existe agora `firestore.rules.draft`, com políticas iniciais e negação padrão. **Não é arquivo ativo nem está pronto para publicação.** Não há `firebase.json`, configuração do Emulator Suite ou testes de regras no repositório.
- Foram executadas verificações estáticas de estrutura no código e no rascunho. Não houve teste de runtime, compilação das regras, build concluído, migração real ou teste no Firebase.

## Estado de CI e publicação

- GitHub Actions não retornou workflows para o commit consultado.
- O status Vercel reportou `build-rate-limit`; não há confirmação de build concluído.
- A branch `security/firestore-hardening` está isolada de `feature/firebase-session`.
- Nenhuma regra foi publicada e nenhum dado do Firebase de produção foi alterado.

