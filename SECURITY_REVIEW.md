# Map Music Pro — revisão atual de segurança

Data: 04/12/2026  
Branch isolada: `security/firestore-hardening`  
Branch de origem preservada: `feature/firebase-session`  
Projeto Firebase de produção: `map-music-eb8aa`

## Estado atual

**Correções em andamento; não publicar ainda.**

As alterações abaixo estão somente na branch de segurança. A branch original e o Firebase de produção não foram modificados por esta revisão. O rascunho de regras não foi implantado e a migração de produção continua bloqueada.

## Correções implementadas nesta etapa

1. **Consulta de nome de usuário em modo fail-closed**
   - O helper `_query` agora possui um modo estrito.
   - `verificarNomeDisponivel` usa esse modo.
   - Erros HTTP e falhas de rede deixam de ser interpretados como resultado vazio/nome disponível; o método retorna indisponível em caso de falha.

2. **Privacidade da lista de participantes das salas**
   - A leitura de `salas/{codigo}/participantes` exige que a pessoa seja o anfitrião ou tenha seu próprio documento de participação registrado.
   - O fluxo do participante continua criando primeiro seu próprio registro e consultando a lista depois.
   - Foi adicionado teste para anfitrião, participante e usuário autenticado externo.

3. **Verificação sintática do JavaScript**
   - Foi adicionado teste que analisa sintaticamente todos os scripts JavaScript inline do `index.html`, sem executar o aplicativo ou acessar serviços externos.

## Validação automatizada

GitHub Actions — workflow `Firestore Rules Tests`:

- Execução: `47453597969`
- Resultado: **50 testes aprovados, 0 falhas**.
- O workflow instala dependências, inicia o Firestore Emulator isolado e executa `npm test`.
- A suíte inclui regras Firestore, auxiliares de migração, auditoria somente leitura e sintaxe dos scripts inline.

A aprovação valida os contratos automatizados e a compilação das regras no emulador. Não substitui testes manuais de todos os fluxos do aplicativo em navegador/tablet nem valida a configuração de produção.

## Auditoria somente leitura do Firestore de produção

A auditoria foi executada no projeto `map-music-eb8aa` por uma identidade com permissão de leitura. O script não contém operações de gravação, atualização ou exclusão.

Resultados informados pelo usuário:

| Coleção / verificação | Resultado |
| --- | ---: |
| Documentos examinados em `usuarios` | 3 |
| IDs de usuário inválidos/reservados | 1 |
| Perfis elegíveis | 2 |
| Perfis inválidos | 0 |
| Links HTTPS válidos | 1 |
| Links inválidos | 0 |
| IDs de perfil duplicados | 0 |
| Nomes de usuário duplicados | 0 |
| Documentos em `shows_voc` | 0 |
| Documentos em `letras_voc` | 2 |
| Documentos de `letras_voc` com proprietário não resolvido | 2 |

Nenhum documento foi criado, alterado ou apagado durante a auditoria.

### Interpretação dos dados legados

- O Espaço Vocalista foi removido da interface atual do Map Music Pro.
- No código atual, permanece um método leitor legado `listarLetrasVocalista`, que exige `ownerUid` e prefixo de UID.
- Não foi localizada rotina atual de criação/gravação para `letras_voc`.
- Os dois documentos antigos não puderam ser associados com segurança a um UID válido. Devem permanecer preservados; não serão excluídos nem migrados automaticamente.
- `shows_voc` estava vazio na auditoria.

## Bloqueios antes de implantação

1. **Migração dos perfis existentes:** a separação entre `usuarios`, `perfis_publicos` e `perfis_links` já está preparada no código, mas os dados antigos ainda não foram migrados. Sem essa etapa, perfis existentes podem não aparecer corretamente nas buscas e nos perfis de amigos após a ativação de regras restritivas.
2. **Backup e rollback:** é necessário definir e verificar backup integral, pré-validação, estratégia de rollback e reconciliação antes de qualquer escrita de migração.
3. **Regras de produção:** `firestore.rules.draft` continua sendo apenas rascunho. As regras atualmente ativas no Firebase não foram alteradas.
4. **Links seguros:** a geração/uso desse recurso permanece desativada até existir um fluxo de resgate seguro e funcional.
5. **Salas:** o código de acesso continua com quatro dígitos. As regras agora protegem a lista de participantes, mas o espaço reduzido de códigos ainda merece uma revisão de desenho para reduzir risco de tentativa automatizada sem quebrar convites existentes.
6. **Compatibilidade funcional:** ainda falta testar manualmente cadastro/login, edição de perfil, busca, amizade, notificações, presença, salas, chat, backup, setlists, músicas compartilhadas e administração com usuários distintos.
7. **Implantação coordenada:** as regras e o código precisam ser implantados em ordem compatível com a migração, com plano de retorno. Não publicar regras isoladamente.

## Proteções que permanecem ativas no processo

- Branch original preservada.
- Nenhuma alteração aplicada ao Firestore de produção.
- Nenhuma publicação do aplicativo.
- Migração APPLY permanece bloqueada em código.
- Documentos legados não resolvidos preservados.
- Rascunho de regras mantém negação padrão para coleções não explicitamente autorizadas.

## Próxima sequência técnica

1. Revisar o restante do cliente contra cada regra e cada coleção usada.
2. Corrigir incompatibilidades identificadas sem remover funcionalidades.
3. Ampliar testes automatizados para os fluxos críticos e executar a suíte no emulador.
4. Preparar backup, pré-validação e rollback da migração de perfis.
5. Executar dry-run e revisar contagens antes de solicitar autorização específica para qualquer gravação em produção.
6. Somente depois, solicitar autorização separada para implantar regras e publicar o aplicativo.

**Conclusão:** houve avanço verificável e os 50 testes automatizados passaram. O Map Music Pro ainda não está liberado para publicação; a migração dos perfis, a compatibilidade integral e a implantação segura continuam pendentes.
## Estado atualizado — 05/12/2026

Este bloco substitui as afirmações de status mais antigas acima, que registravam ausência de testes e de configuração do emulador.

- A branch `security/firestore-hardening` agora contém `firestore.rules.draft`, configuração de teste do Firebase Emulator Suite, testes de regras, testes de helpers de migração, auditoria somente leitura e teste de sintaxe de scripts inline.
- Correção aplicada: verificação de disponibilidade de nome usa consulta estrita e falha fechada diante de erro HTTP/rede; as demais consultas mantêm o comportamento legado.
- Correção aplicada no rascunho de regras: leitura do documento principal da sala e da lista de participantes limitada ao anfitrião, a amigos com amizade aceita ou a participantes já registrados. A criação de presença também exige amizade aceita com o anfitrião.
- CI no GitHub Actions: execução 47453597969 concluída com sucesso, **50 testes aprovados e 0 falhas**. Inclui testes do Firestore Emulator Suite e análise sintática dos scripts inline. Não substitui teste funcional manual no navegador/tablet.
- Auditoria real de produção executada anteriormente com identidade de leitura somente. Resultado agregado: `usuarios` examinados 3 (2 elegíveis, 1 ID reservado/inválido); `shows_voc` examinados 0; `letras_voc` examinados 2, ambos sem proprietário inferível com segurança. Nenhum dado foi escrito, alterado ou apagado.
- Os dois documentos antigos de `letras_voc` e o documento com ID reservado em `usuarios` permanecem preservados. Nenhuma migração APPLY foi executada.
- A regra draft ainda requer revisão de compatibilidade dos fluxos de solicitações, notificações, chat, backups, estatísticas, perfis e links públicos. O fluxo de salas foi endurecido: código de quatro dígitos não basta; o usuário precisa ser amigo aceito do anfitrião ou participante já registrado. O convite de sala só é gravado se o remetente for o anfitrião de uma sala ativa e o destinatário for amigo aceito.
- `firestore.rules.draft` não foi implantado. As regras de produção permanecem inalteradas; nenhuma publicação foi feita.
- A branch original `feature/firebase-session` permanece sem alterações.

## Critérios ainda obrigatórios antes da publicação

1. Testar no tablet/navegador os fluxos reais de cadastro, login, edição de perfil, busca, amizade, notificações, presença, criação/entrada/saída de salas, chat, backup, setlists e músicas compartilhadas.
2. Revisar o modelo de autorização de salas e o mecanismo de convite, considerando códigos de quatro dígitos e leitura do documento principal por usuários autenticados.
3. Validar regras contra consultas reais usadas pelo cliente e garantir migração compatível de documentos existentes.
4. Preparar backup verificável e rollback para qualquer migração ou implantação de regras.
5. Executar uma etapa separada de pré-produção e só então solicitar confirmação específica para publicar regras e código.

**Status atual: correções em branch isolada; 51/51 testes automatizados aprovados no run 47454499257; produção intacta; não liberar publicação ainda sem testes funcionais no tablet e plano de implantação/rollback.**
## Revisão de salas e convites — 04/12/2026

- Encontrado e corrigido um segundo bloco duplicado `match /salas/{codigo}` que concedia `allow get: if signedIn()`. No Firestore, permissões de blocos `match` sobrepostos são aditivas; a regra permissiva anulava a restrição pretendida.
- Removido o bloco duplicado e confirmado que não há caminhos `match` duplicados no arquivo de regras.
- Leitura de `salas/{codigo}` agora exige que o usuário seja anfitrião, amigo com amizade aceita do anfitrião ou participante já registrado.
- Criação/atualização de `salas/{codigo}/participantes/{uid}` exige usuário dono do UID, sala ativa e amizade aceita com o anfitrião. Isso impede entrar por tentativa de códigos curtos.
- Criação de notificação `convite_sala` exige amizade aceita, sala existente e ativa, e remetente igual ao host da sala indicada.
- Testes adicionados para leitura por anfitrião/amigo/terceiro, tentativa de entrada sem amizade e validação do convite/sala. GitHub Actions run 47454499257 concluiu com **51 testes aprovados, 0 falhas**.
- Impacto funcional intencional: compartilhar o código de quatro dígitos com alguém que não seja amigo aceito não concede acesso. Para entrar, o usuário precisa primeiro ter amizade aceita com o anfitrião. O fluxo atual de convite dentro do aplicativo já parte da lista de amigos.
- A branch continua isolada; regras de produção não foram alteradas.
