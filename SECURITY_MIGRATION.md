# Map Music Pro — endurecimento de segurança

## Escopo desta branch

Esta branch contém alterações de cliente e regras preparadas para validação local. Ela não publica regras, não altera o projeto Firebase remoto e não contém credenciais administrativas.

## Mudanças já aplicadas no cliente

- Consultas e carregamento de perfis públicos migrados para `perfis_publicos/{uid}`.
- Campos públicos são projetados por lista de permissões; email e controles administrativos ficam em `usuarios/{uid}`.
- Consultas de `shows_voc` e `letras_voc` usam `ownerUid == uid`, em vez de baixar toda a coleção.
- Criação de solicitações, convites de sala e mensagens de sala valida o UID da sessão no cliente; as regras repetem a validação no servidor.
- Novas contas criadas pelo cliente ficam com status `pendente`; somente a custom claim administrativa pode ativá-las. A formalização de conta local também respeita esse fluxo. As regras do Firestore verificam `status == ativo` e `acessoExpiraEm` em cada operação protegida, não apenas na interface.
- Documentos públicos de setlists e músicas passam a gravar `ownerUid`.
- Links sociais foram separados em `links_perfil/{uid}` e só podem ser lidos pelo dono ou por amigos com solicitação aceita; apenas URLs HTTP/HTTPS são aceitas.
- Códigos novos de sala usam 8 dígitos criptograficamente aleatórios. Códigos antigos de 4 dígitos não aceitam novos participantes; host e viewers já registrados mantêm acesso temporário, e a reconexão do host gera um código novo.
- Novas salas exigem códigos numéricos de 8 dígitos; salas legadas fora desse padrão continuam acessíveis somente ao host e aos participantes já registrados.

## Pré-requisitos de migração de dados

Antes de ativar estas regras em qualquer projeto:
1. Fazer backup e executar `node scripts/migrate-firestore-security.js` em modo simulação. O script prepara `perfis_publicos/{uid}` com lista de campos permitidos, separa links sociais, identifica os documentos vocais pelo prefixo do UID e marca como `pendente` contas antigas sem status definido. Essas contas exigem revisão e ativação explícita por administrador; o script não presume que registros antigos estejam autorizados.
2. Revisar a saída e os conflitos. Somente após backup e conferência, executar `node scripts/migrate-firestore-security.js --apply --confirm-project=map-music-eb8aa --backup-verified` em ambiente controlado. O script lista até 50 documentos vocais sem UID identificável e interrompe a aplicação se houver algum; também interrompe diante de conflito de proprietário. Resolva esses casos antes de aplicar para evitar perda de acesso a conteúdo legado.
3. Confirmar que todos os documentos de compartilhamento existentes têm proprietário identificável. Os documentos antigos continuam legíveis publicamente, mas somente os que tiverem `ownerUid` poderão ser atualizados ou apagados pelo proprietário.
4. Confirmar o formato de todas as salas e dos documentos de notificação legados.

## Administração

O script `scripts/set-admin-claim.js` atribui a custom claim somente após consultar o usuário no Firebase Auth e confirmar o e-mail administrativo autorizado. Ele requer `firebase-admin` e uma service account mantida fora do repositório. Não execute até confirmar que o UID é o da conta correta.



A regra administrativa exige a custom claim Firebase `admin: true`. O script `scripts/set-admin-claim.js` está preparado para atribuí-la somente após confirmar o e-mail administrativo no Firebase Auth. Ele ainda não foi executado. O script fixa o projeto `map-music-eb8aa` e exige confirmação explícita do destino. A operação deve ocorrer exclusivamente em ambiente confiável com Firebase Admin SDK. O cliente web não pode conceder a própria claim. O e-mail administrativo ou um PIN no navegador não substituem a claim.

## Testes

Os testes automatizados ficam em `tests/firestore.rules.test.js`. Para executá-los localmente:

```sh
npm install
npm run test:all
```

O primeiro comando instala Firebase CLI e bibliotecas de teste. O segundo valida a sintaxe, testa os bloqueios de confirmação dos scripts privilegiados, executa as regras no emulador Firestore e roda a integração Auth + Firestore (cadastro pendente, bloqueio de autoativação, conta ativa e custom claim administrativa). Nenhum deploy é executado.

No Windows, após baixar e extrair o ZIP desta branch, há dois atalhos:
- Dê duplo clique em `TESTAR-SEGURANCA.cmd` para instalar as ferramentas, auditar dependências e executar todos os testes.
- Dê duplo clique em `ABRIR-APP-LOCAL.cmd` para iniciar Auth/Firestore Emulator, servidor local e abrir o app com `?emulator=1`.

Para testar manualmente o app sem tocar no Firebase de produção:
1. Execute `npm run emulator:start` para iniciar Auth, Firestore e a interface local dos emuladores.
2. Em outro terminal, inicie o servidor web: `npx -y http-server -p 8080`.
3. Abra `http://127.0.0.1:8080/?emulator=1`. O parâmetro só ativa os emuladores quando o host é localhost/127.0.0.1.
4. Cadastre uma conta de teste no app. Ela existe somente no Auth Emulator.
5. Abra `http://127.0.0.1:4000/auth`, copie o UID da conta e execute `npm run emulator:activate -- UID` para ativar um usuário comum de teste ou `npm run emulator:activate -- UID --admin` para testar o painel administrativo. Esse script fixa os endpoints em loopback e não acessa produção.
6. Saia e entre novamente no app para renovar o ID Token.

O servidor web usa a porta 8080 e o emulador Firestore usa 8085 para evitar conflito.

## Limites antes da publicação

- A bateria automatizada inclui 22 testes de regras Firestore, 5 testes dos bloqueios de segurança dos scripts administrativos/migração, verificação de sintaxe dos scripts, teste de integração Auth + Firestore Emulator e auditoria de dependências sem vulnerabilidades de nível alto ou crítico. A execução mais recente aprovada no GitHub Actions validou a sintaxe de 10 scripts inline, passou nos 22 testes de regras Firestore e aprovou a integração Auth + Firestore Emulator.
- A migração de documentos existentes precisa ser feita e conferida com backup.
- A atribuição da custom claim administrativa precisa ser executada em ambiente confiável, após confirmação do UID e da service account.
- Os fluxos de sala e notificações devem ser validados no emulador e depois em projeto Firebase de homologação separado.
- Não publicar as regras até concluir esses passos.


## Itens ainda não liberados para publicação

- A migração de dados de produção não foi executada. Ela exige backup, revisão do modo simulação e autorização explícita.
- A custom claim `admin: true` ainda precisa ser atribuída à conta administrativa correta em ambiente confiável; o script está preparado, mas não foi executado.
- O fluxo legado de link seguro `?lseg=` já não possui implementação de `_verificarLinkSeguro()` no código-base. A regra mantém `links_seguros` restrita a administradores; esse fluxo precisa de um endpoint de resgate no servidor antes de ser considerado funcional.
- Os links públicos antigos permanecem legíveis. Como os documentos antigos de setlists e músicas não têm proprietário identificável, não são alterados pelo script de migração; ao compartilhar novamente, o cliente cria um slug novo quando o antigo não pode ser atualizado.
- Os testes automatizados não substituem a validação visual e funcional do aplicativo completo em navegador, com contas de teste no emulador Auth/Firestore.
