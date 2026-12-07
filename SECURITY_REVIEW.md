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


## Exclusão completa de contas — 05/12/2026

Foi implementada na branch isolada uma primeira versão do backend de exclusão de contas, sem implantação em produção.

### Componentes adicionados

- `functions/index.js`: Cloud Functions v2 callable para exclusão própria e exclusão administrativa.
- `functions/deletion-service.js`: serviço de remoção por etapas, com paginação e retomada.
- `functions/deletion-service.test.js`: testes unitários do serviço.
- `functions/deletion-service.integration.test.js`: teste integrado com Firestore Emulator e Auth Emulator.
- `.github/workflows/account-deletion-tests.yml`: CI para testes unitários e de integração.
- `firebase.json`: configuração do runtime Node.js 22 e emulador Auth.

### Regras de autorização

- Exclusão própria usa o UID verificado do token; não aceita UID de destino fornecido pelo cliente.
- Exige autenticação recente (janela de cinco minutos). O cliente reautentica com e-mail e senha antes de chamar a função.
- Exclusão administrativa exige Custom Claim `admin === true`, verificada no servidor.
- Contas administrativas e identificadores locais reservados `admin`, `admin_local` e `local` são protegidos contra esse fluxo.
- O Firebase Authentication é removido somente depois das etapas de dados.
- O estado do job fica em coleção interna sem acesso pelas regras públicas do Firestore. A função agendada tenta retomar jobs interrompidos.

### Escopo de limpeza

- Remove salas cujo `hostUid` corresponde à conta excluída, incluindo subcoleções por exclusão recursiva.
- Em salas de outros anfitriões, remove apenas o documento de participação do UID excluído.
- Remove registros identificados pelo UID em solicitações, notificações, chat global, setlists, músicas públicas, shows vocais, letras vocais, perfil público, links, presença, estatísticas, backup e perfil privado.
- Preserva documentos de `letras_voc` sem `ownerUid` identificável e não seleciona documentos de terceiros.
- A sala de outro anfitrião e as participações de outras pessoas são preservadas.

### Testes automatizados

GitHub Actions, execução de 05/12/2026:

- Workflow `Account deletion backend tests`, execução `47518718935`: **10 testes unitários aprovados e 1 teste de integração aprovado**.
- Workflow `Firestore Rules Tests`, execução `47518718930`: concluído com sucesso; suíte de regras Firestore já validada em 51 testes.
- O teste de integração executou exclusivamente nos emuladores com projeto `demo-map-music-rules`; não acessou o projeto Firebase de produção.

### Limitações ainda abertas

1. Os testes atuais cobrem o serviço de dados nos emuladores, mas ainda falta validar o protocolo callable ponta a ponta com o aplicativo e os tokens reais de autenticação.
2. Ainda é necessário testar no navegador/tablet os modais administrativos e o fluxo de exclusão própria.
3. A execução agendada de recuperação foi implementada, mas ainda requer validação operacional no ambiente de pré-produção.
4. A implantação de Cloud Functions agendadas pode exigir habilitação de APIs e plano de faturamento compatível; isso deve ser confirmado antes de qualquer deploy.
5. A limpeza de arquivos externos/Storage não foi incluída: a auditoria do cliente ainda precisa confirmar se existem arquivos pertencentes ao usuário fora das coleções Firestore.
6. Os jobs de exclusão são retidos na coleção interna para rastreabilidade; política de retenção/expurgo deve ser definida antes de produção.

**Status:** backend implementado e testes de serviço aprovados em emuladores. Não publicar ainda. Não houve deploy, exclusão real, alteração das regras de produção ou migração de dados.


## Adaptação ao plano gratuito Spark — 05/12/2026

O proprietário confirmou que não contratará plano pago. A exclusão via Cloud Functions não será implantada.

### Alterações na branch isolada

- Adicionado `scripts/process-account-deletion.js`: rotina administrativa local usando Firebase Admin SDK e Application Default Credentials, sem chave JSON e sem Cloud Functions.
- Adicionada documentação `scripts/ACCOUNT_DELETION_SPARK.md` com pré-requisitos, IAM mínimo, autenticação ADC, prévia e aplicação.
- A rotina opera em modo somente leitura por padrão. A aplicação exige simultaneamente `--apply`, `--confirm-uid` com o UID exato e `--backup-confirmed`.
- A rotina reutiliza o serviço de exclusão por etapas já testado; protege UIDs reservados e contas com Custom Claim `admin=true`; preserva letras vocais sem proprietário inequívoco e salas de outros anfitriões.
- O cliente deixou de chamar URLs de Cloud Functions inexistentes no plano Spark. As opções de exclusão própria e administrativa informam que o processamento precisa ser feito pelo administrador fora do aplicativo, em vez de aparentar uma exclusão concluída.
- Nenhuma regra Firestore foi aberta para permitir que clientes removam dados de terceiros.

### Validação automatizada desta adaptação

- GitHub Actions, execução 47520768363: **55 testes aprovados, 0 falhas**.
- Inclui quatro testes novos da CLI: modo de prévia por padrão, leitura das flags explícitas de aplicação/backup e rejeição de argumentos inválidos.
- Os testes da CLI validam a segurança dos argumentos, não executam exclusão contra produção nem substituem um teste operacional com emuladores.
- A rotina ainda precisa ser ensaiada em ambiente local/emulador antes de qualquer uso real.

### Limitação funcional assumida no Spark

A exclusão de conta não é automática nem instantânea dentro do aplicativo. Um administrador precisa executar a rotina localmente. A exclusão administrativa não está disponível no painel web. Essa limitação deve ser aceita explicitamente antes da publicação; se exclusão imediata pelo próprio usuário for requisito obrigatório, o aplicativo ainda não está pronto para publicar.

### Estado de produção

- Nenhuma função foi implantada.
- Nenhuma regra foi implantada.
- Nenhum dado de produção foi alterado ou removido.
- Nenhum upgrade ou cobrança foi ativado.


## Segunda etapa da auditoria REST — 05/12/2026

Foram corrigidos três contratos de payload entre o cliente e as regras do Firestore:

1. **Chat global:** quando a foto ultrapassa o limite de 100.000 caracteres aceito pelas regras, a mensagem é enviada sem foto em vez de falhar integralmente por tamanho.
2. **Estatísticas:** `salvarEstatistica` agora aceita somente `totalMusicas`, `totalEventos`, `bpmMedio` e `ultimaMusica`, valida tipos e rejeita valores numéricos não finitos ou negativos. Isso alinha o cliente à allowlist das regras.
3. **Presença/perfil público:** nome, instrumento e profileId são normalizados e limitados antes do envio; o método retorna falha se a gravação de presença ou perfil falhar, em vez de informar sucesso indevidamente.

Também foi removida a mensagem de diagnóstico que sugeria liberar `allow read, write: if true`. Agora orienta a revisar a regra específica sem ampliar permissões globalmente.

### Testes desta etapa

GitHub Actions — execução 47522144327:

- **59 testes aprovados, 0 falhas**.
- Inclui quatro testes de regressão para os limites de foto, allowlist de estatísticas, normalização de presença e ausência de recomendação de regra permissiva.
- Inclui os testes anteriores das regras Firestore, auditoria, CLI e sintaxe JavaScript.

Esses testes validam contratos estáticos e regras no emulador; não substituem ainda o ensaio manual do aplicativo em navegador/tablet nem o ensaio de exclusão local em emulador.


## Revisão complementar de segurança e validação — 05/12/2026

### Correções adicionais nesta rodada

- A interface administrativa agora informa corretamente que, no plano Firebase Spark, a exclusão de conta não é executada pelo aplicativo. O procedimento é manual pelo CLI local, com prévia, backup verificado e UID confirmado. A tela não apresenta mais uma promessa de exclusão pelo backend que não está disponível no Spark.
- A regra draft de `usuarios/{uid}` agora nega exclusão por qualquer cliente, inclusive sessão com Custom Claim admin. A remoção do perfil privado só deve ocorrer pelo procedimento confiável com Firebase Admin SDK, evitando apagar apenas o documento e deixar a conta Auth ativa.
- O endpoint callable de autoexclusão consulta também o registro atual do Firebase Authentication para conferir `customClaims.admin`. Assim, uma sessão antiga cujo ID token ainda não recebeu a claim administrativa não consegue apagar a própria conta.
- O teste callable agora cobre esse cenário de token antigo após atribuição da claim admin.
- Removidos logs temporários de caminhos/documentos da rotina de exclusão.

### CI atualizado

- Firestore Rules Tests — execução `47526621498`, commit `4495e69976692d3c243891a0efbe9977d4bd22a1`: **61 aprovados, 0 falhas, 1 teste ignorado**. O teste ignorado exige Auth Emulator e é executado na bateria backend separada.
- Account deletion backend tests — execução `47526621453`, mesmo commit: concluída com sucesso. Inclui CLI Spark, Firestore/Auth Emulator, protocolo callable e proteção contra autoexclusão de conta administrativa com token antigo.

### Pendências que continuam bloqueando publicação

1. A migração dos dois perfis elegíveis para `perfis_publicos` e dos links para `perfis_links` não foi executada. O APPLY continua bloqueado em código até existir pré-validação, backup verificável, consistência e rollback.
2. Os dois documentos legados de `letras_voc` sem proprietário inferível e o ID reservado/inválido em `usuarios` continuam preservados; não devem ser migrados ou excluídos automaticamente.
3. Faltam testes funcionais reais no navegador/tablet para cadastro, login, perfil, busca, amizade, notificações, presença, salas, chat, backup e compartilhamento.
4. O código de sala de quatro dígitos ainda exige revisão de desenho; a regra impede entrada de não-amigo, mas o espaço curto de códigos continua sendo uma limitação.
5. O inventário da coleção legada `amigos` e a política de retenção dos jobs `__accountDeletionJobs` precisam ser concluídos antes de declarar a exclusão de dados integral.
6. No plano Spark, exclusão pelo aplicativo e Cloud Functions agendadas não estão disponíveis. O caminho operacional atual é o CLI administrativo local; não executar APPLY sem autorização separada e permissões mínimas confirmadas.
7. `firestore.rules.draft` permanece não implantado; nenhuma alteração foi feita no Firestore de produção nem na branch original.

**Conclusão atualizada:** as baterias automatizadas de regras e exclusão passaram no commit indicado, mas isso não libera a publicação. A migração, a validação funcional no navegador/tablet e a preparação de implantação/rollback continuam obrigatórias.


## Auditoria complementar de integridade da exclusão — 05/12/2026

### Escopo e correções na rotina de salas

- A etapa `foreignRoomMemberships` usa uma consulta de grupo de coleções chamada `participantes`. Como esse tipo de consulta é global, a rotina agora valida o caminho completo do documento e só remove documentos no formato `salas/{codigo}/participantes/{uid}`.
- A consulta não limita a primeira página antes da validação de caminho. Isso evita concluir a etapa prematuramente caso documentos de outra coleção chamada `participantes` apareçam antes dos documentos de salas.
- A remoção de uma associação do usuário em sala alheia agora percorre também as subcoleções daquele documento de participante. A sala, os demais participantes e suas subcoleções permanecem intactos.
- A exclusão de sala própria continua limitada à consulta `salas.where('hostUid', '==', uid)` e percorre somente a árvore da referência selecionada.
- Removido log temporário que imprimia caminhos de salas durante a exclusão.

### Inventário das amizades legadas

- O cliente atual lista amizades consultando `solicitacoes` nos dois sentidos, com `status == 'aceito'`.
- A coleção `amigos` aparece no cliente somente em tentativas antigas de exclusão best-effort de dois IDs derivados dos UIDs; não foi encontrada leitura ou gravação atual dessa coleção no cliente.
- A rotina de exclusão não apaga documentos de `amigos`. O formato e o conteúdo dos documentos legados ainda não foram confirmados por inventário somente leitura; não é seguro presumir que todos os documentos possam ser removidos com base apenas no ID.
- Pendência: executar inventário somente leitura da coleção `amigos` em produção, identificar o esquema real e decidir uma limpeza específica sem afetar contas ativas. Até lá, os documentos ficam preservados.

### Arquivos e dados locais

- Não foi encontrada integração com Firebase Storage (SDK, upload ou delete de objetos) no cliente atual.
- Fotos e banners de perfil são mantidos como campos dos documentos Firestore; backups de músicas e eventos ficam em `backups/{uid}` e também no `localStorage` do navegador.
- O CLI administrativo remove dados no servidor, mas não consegue apagar remotamente o `localStorage` de outros dispositivos do usuário. A saída normal do aplicativo limpa os dados locais do navegador atual; dispositivos já desconectados precisam de limpeza local ou de uma rotina de limpeza ao detectar sessão inválida.
- Não foi identificado um repositório externo de arquivos para excluir nesta versão; revalidar se o aplicativo passar a usar Firebase Storage ou outro provedor.

### CI após as correções de integridade

Commit `499250a4535b8e9940b6cb358c9a855946ff9b51`:

- Account deletion backend tests — execução #46: concluída com sucesso. Logs: suíte principal **62/62 aprovados** e suíte de integração Spark **15/15 aprovados**.
- Firestore Rules Tests — execução #146: concluída com sucesso. **61 aprovados, 0 falhas, 1 ignorado** (teste que exige Auth Emulator, coberto na bateria backend).
- A integração inclui cenário sintético com outra coleção chamada `participantes` fora de `salas`, além de subcoleções no participante excluído e no participante preservado.

### Pendências restantes

1. Inventariar `amigos` em produção somente leitura; não excluir documentos até confirmar esquema e vínculo.
2. Definir retenção/expurgo de `__accountDeletionJobs`, que conserva UID, ator, etapas e contagem para auditoria.
3. Definir experiência de limpeza local em dispositivos que não estejam conectados quando a conta for excluída pelo administrador.
4. Ensaiar o CLI com dados exclusivamente sintéticos em emulador e revisar permissões IAM antes de qualquer operação real.

**Estado:** as correções de integridade de salas passaram no CI em emuladores. A exclusão integral ainda não pode ser declarada completa enquanto a coleção legada `amigos` e a retenção de dados locais/jobs não tiverem tratamento definido. Nenhuma operação foi executada em produção.


## Atualização de validação e auditoria — 05/12/2026 (commit f15dcc2a)

### CI confirmado no commit atual

- Firestore Rules Tests — execuções #200 (push) e #201 (pull request): **66/66 testes aprovados, zero falhas, zero cancelados e zero ignorados**.
- Account deletion backend tests — execuções #77 (push) e #78 (pull request): concluídas com sucesso. A bateria integrada informa **15/15 testes aprovados, zero falhas, zero cancelados e zero ignorados**.
- As falhas anteriores #198/#199 e #75/#76 pertenciam ao commit intermediário `e95d4257`. O teste que falhou foi `auditoria consulta somente as coleções previstas`: a expectativa do teste não reconhecia as duas coleções de destino. A correção entrou no commit seguinte e as execuções do commit atual passaram.

### Auditoria somente leitura ampliada

- O script `scripts/audit-firestore-readonly.js` agora consulta seis coleções: `usuarios`, `amigos`, `shows_voc`, `letras_voc`, `perfis_publicos` e `perfis_links`.
- Também contabiliza perfis/links de destino existentes e vínculos com UIDs ainda presentes em `usuarios`, sem imprimir identificadores ou dados pessoais.
- A alteração do script foi validada no CI, mas a nova auditoria em produção ainda não foi executada. Ela requer o computador e a identidade de leitura configurada.

### Estado de release

- PR #1 continua aberto em modo draft; branch `security/firestore-hardening`, commit atual `f15dcc2adb348c2990ebe1abaca92af8298fb9fd`.
- Não houve deploy das regras, migração APPLY ou publicação do aplicativo. Produção e branch original permanecem intactas.
- Próxima ação operacional: executar a auditoria ampliada somente leitura em produção e revisar os resultados antes de qualquer migração. Em paralelo, concluir compatibilidade do cliente com as regras e os testes funcionais em navegador/tablet.
- A migração APPLY permanece bloqueada até que backup restaurável e rollback automatizado sejam comprovados. Os documentos legados sem proprietário resolvido e o ID reservado continuam preservados.

**Conclusão:** o commit atual está verde nas duas baterias do CI. Isso elimina a regressão do teste de auditoria, mas não equivale à aprovação de produção nem libera publicação.

## Proteção adicional contra implantação acidental — 05/12/2026

- A configuração padrão `firebase.json` não aponta mais para `firestore.rules.draft`. Ela aponta para `firestore.rules.production-not-configured`, arquivo deliberadamente inexistente nesta branch. Assim, uma tentativa de publicar regras usando a configuração padrão deve falhar por ausência do arquivo, em vez de enviar o rascunho de segurança à produção.
- A configuração de testes foi separada em `firebase.emulator.json`, que aponta explicitamente para `firestore.rules.draft`.
- O script `npm run emulators:exec` e os dois workflows do GitHub Actions usam explicitamente `--config firebase.emulator.json`.
- Esta é uma barreira contra erro operacional, não uma autorização para deploy. Antes de produção, será necessário criar e revisar um arquivo de regras de produção e executar uma implantação coordenada, somente após migração e backup.
- Nenhuma regra foi implantada em produção. A mudança afeta somente a branch `security/firestore-hardening`.

## Coleção legada `amigos` — revisão pendente

- A interface atual deriva a lista de amigos de documentos `solicitacoes` com `status: 'aceito'`; não depende de leituras da coleção `amigos`.
- A função de desfazer amizade ainda tenta apagar os documentos antigos `amigos/{uid}_{outroUid}` e `amigos/{outroUid}_{uid}`, em paralelo à remoção das solicitações.
- As regras draft negam leitura e escrita em `amigos`, pois os registros duplicados são considerados legados e não usados pelo cliente atual.
- O serviço administrativo de exclusão de conta ainda não possui estágio para `amigos`. A auditoria somente leitura foi preparada para contar documentos, nomes de campos e valores de campos que correspondam a UIDs atuais, sem imprimir UIDs nem dados pessoais.
- **Não adicionar exclusão automática ainda:** falta executar a auditoria real de produção e confirmar o formato efetivo dos documentos. Se houver registros, a estratégia de remoção deve ser definida com base nos campos e IDs observados e coberta por testes de isolamento.


## Atualização de CI e auditoria — 05/12/2026 (commit c117d77f)

### Resultados confirmados no GitHub Actions

- Firestore Rules Tests — push e pull request: **75/75 testes aprovados**, zero falhas e zero ignorados.
- Account deletion backend tests — push e pull request: **75/75 testes da suíte raiz** e **15/15 testes de backend/integração**, zero falhas e zero ignorados.
- Os quatro workflows terminaram com sucesso no commit `c117d77fbb74c6bc78d71041d656bfe059ac7472`.

### Auditoria de amizades aprimorada

- A inspeção de `amigos` agora percorre campos aninhados, mapas e listas, além dos IDs dos documentos.
- O relatório continua exibindo apenas totais e nomes/caminhos de campos; não imprime UIDs nem valores pessoais.
- Foi adicionado teste de regressão para garantir a varredura de estruturas aninhadas.
- A alteração foi validada em ambas as execuções de regras e na bateria de exclusão.

### Estado atual e bloqueios

- PR #1 permanece aberta em modo Draft, base `feature/firebase-session`, head `security/firestore-hardening`.
- Nenhum merge, deploy de regras, migração APPLY ou publicação foi executado.
- A auditoria ampliada de produção ainda precisa ser executada com identidade Firebase de leitura. A varredura mais profunda de `amigos` torna esse inventário mais confiável, mas não altera dados.
- Permanecem pendentes: auditoria real das seis coleções, revisão do resultado, backup restaurável/rollback, ensaio funcional do aplicativo em navegador/tablet e decisão operacional sobre exclusão de conta no plano Spark.

**Conclusão:** as suítes automatizadas do commit atual estão verdes. Isso confirma as correções testadas em ambiente isolado, mas não libera a publicação nem substitui a auditoria e os testes reais de pré-produção.


## Proteção de privacidade no relatório de amizades — 05/12/2026

- A varredura de mapas e listas aninhadas foi mantida, mas as chaves internas de mapas agora são substituídas por `.*` no relatório agregado. Isso evita expor UIDs ou identificadores caso sejam usados como chaves de mapas.
- O script percorre os valores com `Object.values`, conta apenas caminhos genéricos e não imprime conteúdo de documentos.
- Foi acrescentado teste estático para impedir que as chaves dinâmicas voltem a ser concatenadas aos caminhos exibidos.
- Esta é uma proteção de privacidade do relatório; a auditoria permanece somente leitura.
