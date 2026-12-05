# Map Music Pro — Plano de implementação de segurança

Branch: `security/firestore-hardening`

Status: preparação técnica; **não publicar regras nem mesclar esta branch ainda**.

## Objetivo

Fechar o acesso anônimo ao Firestore, autorizar cada operação pelo UID autenticado e pela função do usuário, preservar os documentos existentes e manter os fluxos atuais do aplicativo.

## Constatações confirmadas no código

1. O aplicativo usa Firebase Authentication REST. O wrapper `_ftFirestore` envia `Authorization: Bearer <Firebase ID Token>` nas operações autenticadas e permite explicitamente chamadas sem token quando recebe `auth === false`.
2. A sessão guarda o UID retornado pelo Firebase Auth. O fluxo de onboarding cria/usa um UID formal e grava o perfil em `usuarios/{uid}`; há também identificadores locais temporários com prefixo `u_` antes da formalização.
3. `usuarios` contém dados privados (incluindo e-mail e status) e campos usados em busca/perfil público (nome, nome de usuário, instrumento, profileId, foto, metadados da foto e link social). As buscas atuais consultam diretamente `usuarios`. Firestore Rules não filtram campos de um documento.
4. `salvarPerfilCompleto` grava dados fornecidos pelo cliente em `usuarios/{uid}`; a regra precisa exigir `request.auth.uid == uid` e impedir que o usuário altere campos administrativos, como `status`, ou acrescente privilégios.
5. A autorização administrativa no cliente verifica a Custom Claim `admin === true`. A regra do servidor deve usar `request.auth.token.admin == true`; o e-mail administrativo escrito no código não é prova suficiente de privilégio.
6. As solicitações são armazenadas em `solicitacoes/{deUid}_{paraUid}`, com `de`, `para`, nomes/instrumentos e `status`. Aceitação/recusa atualiza o status. As regras devem validar os participantes e as transições permitidas.
7. Notificações usam `notificacoes/{paraUid}_{id}`, com `para` e `lida`. O fluxo atual inclui envio administrativo e marcação como lida pelo destinatário; a criação deve ser limitada a admin ou a remetentes explicitamente autorizados.
8. Backups usam `backups/{uid}` e guardam músicas/eventos serializados. Estatísticas usam `estatisticas/{uid}`.
9. Presença usa `presenca/{uid}`; o cliente fornece UID e nome/instrumento/profileId. Escrita deve ser do próprio UID; leitura deve ser limitada ao necessário para presença.
10. Salas usam `salas/{codigo}`, com `hostUid`, `estado`, `viewers`, `onlineCount`, `ativa` e mensagens em `salas/{codigo}/mensagens`. O cliente atual atualiza o mapa inteiro de viewers; isso precisa ser ajustado para operações que não permitam alterar host/estado/participantes de terceiros.
11. `setlists_publicos` e `musicas_publicas` incluem `uid` nos novos documentos e são lidos sem autenticação pelo link compartilhado. O comportamento esperado é leitura pública por documento (get), sem listagem pública; escrita apenas pelo proprietário autenticado.
12. O consumo de `links_seguros` ainda não foi mapeado de ponta a ponta. Não definir permissão pública para esta coleção até confirmar leitura/atualização de token, expiração e uso único.
13. A auditoria somente leitura de produção confirmou `shows_voc` vazio e dois documentos em `letras_voc` sem proprietário inferível com segurança. O módulo Espaço Vocalista foi removido da interface atual; resta apenas um método leitor legado em `index.html`, sem rotina de gravação identificada. Os dois documentos históricos devem ser preservados e não migrados automaticamente.
14. `verificarNomeDisponivel` foi corrigido para usar consulta estrita: erros HTTP/rede são propagados ao método, que retorna `false` (indisponível) em vez de tratar a falha como nome livre. As demais consultas mantêm o comportamento anterior.
15. A exclusão de mensagens do chat global deve ser limitada ao autor ou admin. Criação deve conferir UID, campos permitidos e tamanho do texto.
16. A branch contém commits de correção parcial de autenticação em gravações de links, solicitações, salas e conteúdo público. Isso não substitui as regras do servidor.

## Estado da adaptação no código da branch

- Criada rotina `salvarPerfilPublico` com allowlist; não replica e-mail, status ou PIN.
- `salvarPerfilCompleto` mantém o documento privado e sincroniza o documento público somente para o próprio usuário autenticado; operações administrativas continuam privadas.
- Busca por nome, sugestões e busca por profileId agora consultam `perfis_publicos`.
- Perfil de terceiros e lista de amigos agora leem `perfis_publicos`; o próprio usuário/admin continua lendo `usuarios` para status e dados privados.
- Presença atualiza o documento público, não o documento privado.
- Link social foi separado em `perfis_links`; o cliente verifica solicitação aceita em qualquer direção antes de buscar o link.
- Criado `scripts/migrate-public-profiles.js`: usa Firebase Admin SDK com Application Default Credentials, executa dry-run por padrão, exige `--apply` para gravar, usa lotes abaixo do limite de 500 operações e nunca altera/apaga `usuarios`.
- Migração dos documentos antigos ainda não foi executada. Perfis antigos sem documento público não aparecerão em buscas até a migração Admin SDK.
- Banner público permanece dependente da existência dos campos no perfil antigo; o fluxo de upload/sincronização de banner ainda precisa de validação.

## Coleções e política-alvo

| Coleção | Política-alvo |
| --- | --- |
| `usuarios/{uid}` | leitura pelo dono/admin; criação pelo dono; atualização do próprio perfil apenas em campos de perfil permitidos; campos de status/admin reservados ao admin |
| `perfis_publicos/{uid}` | leitura pública somente dos campos públicos; escrita sincronizada pelo dono autenticado; sem e-mail, status, PIN ou dados de conta |
| `estatisticas/{uid}` | dono/admin |
| `presenca/{uid}` | leitura autenticada limitada à necessidade do recurso; escrita pelo próprio UID |
| `backups/{uid}` | dono/admin |
| `shows_voc/{id}`, `letras_voc/{id}` | proprietário/admin, após confirmar campo/ID de proprietário e filtros de consulta |
| `solicitacoes/{id}` | leitura pelos dois participantes; criação com remetente igual ao UID autenticado; destinatário pode aceitar/recusar; transições e exclusão validadas |
| `notificacoes/{id}` | leitura/atualização pelo destinatário; criação por admin ou remetente explicitamente autorizado |
| `chat_global/{id}` | leitura autenticada; criação com autor igual ao UID; exclusão pelo autor/admin; validação de campos e limites |
| `salas/{codigo}` | leitura pública somente se necessária ao fluxo de entrada por código; criação/encerramento pelo host; atualizações separadas por host e participante |
| `salas/{codigo}/mensagens/{id}` | leitura por participantes; criação por participante autenticado com UID de autor igual ao token; exclusão por autor/host/admin |
| `setlists_publicos/{slug}`, `musicas_publicas/{slug}` | get público; list bloqueado; create/update/delete pelo UID proprietário |
| `links_seguros/{token}` | pendente de auditoria do fluxo; sem acesso público amplo |

## Adaptações obrigatórias no aplicativo

### 1. Separar perfil privado e perfil público
- Manter `usuarios/{uid}` como perfil privado.
- Criar `perfis_publicos/{uid}` com allowlist de UID, nome, nomeLower, instrumento, profileId, foto e metadados de posicionamento de foto/banner.
- Manter links sociais em `perfis_links/{uid}`, coleção separada, consultada somente após confirmação de amizade aceita. Nunca copiar links sociais para a coleção pública.
- Nunca copiar `email`, `status`, PIN, dados de autenticação ou campos administrativos para coleções públicas.
- Alterar busca por nome, sugestões, busca por profileId, perfil de terceiros e montagem de lista de amigos para consultar `perfis_publicos`.
- Manter leitura do próprio `usuarios/{uid}` para status, e-mail e gestão da conta.

### 2. Migração sem perda
- Fazer export/backup integral antes da migração.
- Usar script temporário com Firebase Admin SDK em ambiente confiável (não no navegador) para ler os documentos antigos de `usuarios` e criar `perfis_publicos/{uid}` com allowlist e `perfis_links/{uid}` somente para links sociais já existentes.
- Não sobrescrever nem apagar `usuarios`, backups, músicas, eventos ou solicitações.
- Produzir relatório de contagem, erros e documentos sem UID válido.
- Só depois de validar a migração ativar regras privadas para `usuarios`.
- Não executar migração com credenciais administrativas dentro do HTML ou no dispositivo do usuário.
- Não apagar os campos antigos de `usuarios` durante a migração; manter cópia original até a validação e rollback.

### 3. Corrigir autoria e operações de sala
- Derivar o UID de autoria sempre de `_authSession.uid`, não confiar em UID recebido em argumentos do cliente.
- Nas operações de amizade, exigir UID autenticado igual a `deUid`; não permitir aceitar/recusar solicitações que não tenham `para == request.auth.uid`.
- Na sala, separar atualização de estado (host) de entrada/saída (participante). Usar atualização atômica/transaction ou endpoint confiável para evitar corrida e alteração do mapa inteiro de viewers por um cliente.
- Validar mensagens com autor igual ao UID autenticado, texto limitado e campos permitidos.
- Restringir notificações e exclusões de chat por autor/destinatário.

### 4. Corrigir fail-open e superfícies administrativas
- `verificarNomeDisponivel` agora falha de forma fechada quando a consulta ao Firestore falha; a indisponibilidade não libera o nome.
- Não usar e-mail fixo nem lógica do navegador para conceder admin. A Custom Claim deve ser atribuída exclusivamente por ambiente confiável com Admin SDK.
- Revisar as funções de alteração de status, remoção de usuário e link seguro; validar no servidor por Custom Claim.

## Ordem segura de implantação

1. Confirmar estrutura de `shows_voc`, `letras_voc`, `links_seguros`, `chat_global` e mensagens de sala.
2. Implementar a coleção `perfis_publicos` e atualizar todos os leitores/escritores no app.
3. Executar `node scripts/migrate-public-profiles.js` em ambiente confiável para simular; revisar contagens; depois, com backup confirmado, executar `node scripts/migrate-public-profiles.js --apply` e conferir as contagens nas coleções novas.
4. Ajustar operações de sala, amizade, notificação, chat e fail-closed.
5. Criar `firestore.rules` com regras específicas e negar acesso por padrão.
6. Testar no Firebase Emulator Suite: usuário A, usuário B, admin, não autenticado; testar operações permitidas e proibidas, queries e transições.
7. Fazer backup e janela de implantação; publicar regras e app em ordem coordenada, com plano de rollback.
8. Monitorar erros 401/403 e verificar fluxos de login, busca, amigos, chat, sala, backup, compartilhamento e administração.

## Bloqueios para declarar as regras definitivas

- Não há no repositório verificado `firebase.json`, `firestore.rules` ou configuração do Emulator Suite.
- O script de migração foi criado, mas não foi executado; requer `firebase-admin` e credenciais ADC no ambiente de execução.
- O formato dos documentos de `shows_voc` e `letras_voc` não foi confirmado.
- O fluxo de consumo de `links_seguros` não foi mapeado completamente.
- Ainda não existe migração de perfis para `perfis_publicos`.
- Não há evidência de testes executados no Firebase Emulator Suite nem acesso conectado ao projeto Firebase real nesta sessão.

**Conclusão:** não publicar uma regra final antes de resolver os bloqueios acima. Regras excessivamente abertas mantêm a vulnerabilidade; regras restritivas aplicadas antes da migração podem bloquear recursos e tornar dados antigos inacessíveis pela aplicação. A abordagem correta é migrar, testar e então aplicar regras específicas com negação por padrão.


## Auditoria aprofundada — solicitações, notificações e salas (04/12/2026)

### Solicitações de amizade — riscos confirmados
- `enviarSolicitacao(deUid, ...)` usa o UID recebido como remetente, sem compará-lo com `_authSession.uid`, e grava em `solicitacoes/{deUid}_{paraUid}`.
- `aceitarSolicitacao(solId)` e `recusarSolicitacao(solId)` alteram o status usando apenas o ID recebido; a função não confirma que o documento pertence ao destinatário autenticado.
- `removerAmigo(meuUid, amigoUid)` aceita os dois UIDs como argumentos e tenta excluir as solicitações nos dois sentidos e documentos da coleção `amigos`.
- O listener de solicitações consulta `para == uid`; a listagem de amigos consulta solicitações aceitas nos dois sentidos. As regras precisarão permitir essas queries sem permitir leitura de solicitações de terceiros.
- Correção necessária: derivar remetente/destinatário atual do token, validar UID e ID composto, impedir auto-solicitação, impedir sobrescrever solicitação existente sem transição válida e validar no servidor a transição pendente → aceito/recusado somente pelo destinatário.

### Notificações — riscos confirmados
- `enviarNotifParaUsuario(paraUid, dados)` aceita destinatário e conteúdo arbitrários e não valida remetente/admin no próprio método.
- O mesmo método é usado tanto para convites de sala (usuário para usuário) quanto para mensagens administrativas individuais e em massa.
- O listener filtra por `para == uid`; ao receber uma notificação, o cliente atualiza `lida: true` no documento `notificacoes/{uid}_{id}`.
- Correção necessária: separar explicitamente envio de convite por usuário e envio administrativo; derivar `de` do UID autenticado; restringir tipo/campos/tamanho; exigir claim admin para mensagens administrativas; permitir ao destinatário somente atualizar `lida` e campos estritamente necessários. A chave do documento e o campo `para` devem corresponder ao destinatário.

### Salas — riscos confirmados
- A sala guarda estado do host e presença de viewers no mesmo documento `salas/{codigo}`.
- `entrarSalaFb` e `sairSalaFb` leem o mapa completo `viewers`, alteram localmente e regravam o mapa inteiro e `onlineCount`. Há risco de corrida e um participante pode sobrescrever a presença de outros.
- O host publica estado, aviso, lista `online` e outros campos por chamadas genéricas a `_set('salas/' + codigo, ...)`; esse helper genérico também é exposto em `window._fb`.
- Mensagens da sala são gravadas em subcoleção e incluem eventos de join/leave; o formato de autoria precisa ser validado antes de definir as regras.
- Reconexão do host chama `criarSalaFb` mesmo quando a sala já existe, podendo sobrescrever campos/estado da sala via merge. A lógica atual não impede no cliente a tentativa de reativar código de sala que pertence a outro host; o servidor precisa impor `hostUid == request.auth.uid`.
- Correção necessária: separar estado exclusivo do host de presença individual. A presença deve ser representada por documentos individuais em subcoleção (por exemplo, `salas/{codigo}/participantes/{uid}`) escritos apenas pelo próprio UID. O contador deve ser calculado a partir dos participantes ou mantido por serviço confiável; não confiar em `onlineCount` enviado pelo cliente. Mensagens precisam ter UID de autoria obrigatório e campos/tamanho limitados. Não usar transação simulada por leitura + gravação do mapa inteiro.

### Outros fluxos confirmados nesta passada
- `shows_voc` e `letras_voc` usam IDs que começam com `uid + '_'`; listagem faz leitura de coleção e filtra no navegador. Com regras Firestore seguras, essa leitura ampla não é compatível. Será necessário trocar por consulta filtrada por campo de proprietário (e garantir que os documentos tenham esse campo) ou migrar os documentos sem perda.
- `links_seguros`: criação usa token aleatório de 20 caracteres gerado com `Math.random`, grava hash reversível por Base64 de `codigo:prefixo`, validade e `usado:false`. O consumo ainda não foi localizado integralmente; portanto, não liberar leitura nem atualização pública desta coleção. O token deve ser gerado com fonte criptograficamente segura e o consumo deve validar expiração/uso único no servidor.
- Convites de sala também criam notificação com código de sala; não permitir que qualquer usuário envie notificações arbitrárias ou finja origem administrativa.

### Correções preventivas já aplicadas no cliente (branch de segurança)
- Solicitação nova agora exige que `deUid` seja igual a `_authSession.uid`, rejeita auto-solicitação e valida o UID do destinatário.
- Aceitar/recusar agora lê o documento e exige `para == _authSession.uid` e `status == 'pendente'`; o ID também precisa terminar com o UID autenticado.
- Remover amizade agora exige que o UID informado como usuário atual seja o UID da sessão e valida o UID do amigo.
- Envio de notificação deixou de aceitar espalhamento arbitrário de dados. O método aceita apenas convites de sala ou mensagens administrativas; remetente do convite é derivado da sessão, e mensagens administrativas exigem Custom Claim admin.
- O payload de notificação agora é montado por allowlist, com limites de tamanho para título, descrição, código, nome e ícone.
- Verificação estática pós-alteração: 11 verificações de contrato e compatibilidade de chamadas passaram. Isso não substitui testes de runtime nem regras Firestore; um cliente modificado pode contornar validações JavaScript, portanto a autorização final deve permanecer nas regras do servidor.

### Estado desta auditoria
- Inspeção estática do código na branch `security/firestore-hardening`; não houve execução do app, teste de runtime, teste no Emulator Suite, migração ou acesso ao Firebase real.
- Nenhuma regra foi publicada e a branch original permanece intocada.
- A próxima implementação deve adaptar os contratos do cliente antes de escrever regras finais. Em particular, a presença individual de sala e as consultas de `shows_voc`/`letras_voc` exigem mudanças coordenadas no código e migração compatível com documentos antigos.


### Refatoração de presença das salas — aplicada no cliente
- A presença deixou de ser gravada no mapa compartilhado `salas/{codigo}.viewers`. Cada viewer grava/apaga somente `salas/{codigo}/participantes/{uid}`, e o método confere que o UID informado corresponde à sessão autenticada.
- O documento principal da sala permanece reservado ao host para estado musical, avisos e encerramento. Criação/reconexão, broadcast e encerramento agora verificam `hostUid == _authSession.uid` antes da gravação.
- Os listeners reconstroem o mapa de viewers a partir da subcoleção `participantes`; o contador é derivado da quantidade de documentos de participantes mais o host, não de um número enviado por um viewer.
- Removido o antigo envio de eventos de presença pela subcoleção `mensagens`; entrada/saída agora é detectada pela diferença entre os documentos de participantes. Dados históricos de `mensagens` não foram apagados.
- A consulta de participantes falha de forma fechada: se a leitura da subcoleção falhar, o cliente não trata a lista como vazia e não exibe um contador inventado.
- Verificação estática após a refatoração: 10 verificações estruturais passaram (uso de subcoleção, UID da sessão, escrita/exclusão do próprio documento, remoção de gravação do mapa completo, autorização do host e remoção das gravações genéricas da UI).
- Requisito de regras: adicionar política para `salas/{codigo}/participantes/{uid}`: leitura apenas para usuários autenticados autorizados a visualizar a sala; criação/atualização/exclusão somente pelo próprio UID, com validação de campos/tamanho e sala ativa. A escrita do documento principal deve ficar restrita ao host. Não publicar regras até concluir e testar essa política.



### Bloqueios adicionais confirmados
- A função `_verificarLinkSeguro()` é chamada no carregamento quando existe `_lseg_token`, mas não há definição dela no `index.html` da branch. A busca no código disponível também não localizou uma implementação. Portanto, o fluxo de consumo do link seguro está incompleto/indisponível neste artefato; não criar regra pública para `links_seguros` até decidir se o recurso será implementado por serviço confiável ou removido com validação funcional.
- `listarSetlistsShow(uid)` e `listarLetrasVocalista(uid)` fazem GET de toda a coleção e filtram por prefixo do ID no navegador. Isso não é compatível com regras que impeçam listagem de dados de terceiros. A migração precisa adicionar um campo de proprietário validado (por exemplo `ownerUid`) e os leitores devem consultar somente documentos desse proprietário; documentos antigos devem ser migrados sem exclusão.
- Após a refatoração de presença, os documentos de `salas/{codigo}/mensagens` deixam de ser usados pelo cliente para eventos de entrada/saída. A coleção não foi apagada. As regras futuras podem negar novas gravações nessa subcoleção até que exista um uso validado, preservando os documentos históricos.



### Consultas de setlists e letras — adaptadas para proprietário
- `listarSetlistsShow(uid)` e `listarLetrasVocalista(uid)` deixaram de baixar a coleção inteira e filtrar IDs no navegador.
- Agora exigem que o UID informado seja o UID da sessão autenticada e consultam `ownerUid == uid` via `runQuery`; também conferem o prefixo legado do ID antes de retornar o documento.
- O script `migrate-public-profiles.js` foi ampliado para adicionar `ownerUid` em documentos existentes de `shows_voc` e `letras_voc`, identificando o proprietário pelo prefixo do ID e cruzando com UIDs reais de `usuarios`. Se o campo já existir, ele só é aceito quando UID e prefixo do documento concordam.
- A migração continua em dry-run por padrão, usa lotes de até 450 gravações, preserva os documentos originais e não altera a coleção `usuarios`.
- Não foi localizado, no `index.html`, nenhum ponto de gravação ou chamada desses dois métodos além das próprias definições. Antes de publicar, confirmar se existem consumidores externos/versões antigas do app que ainda dependem do GET amplo.
- Até executar e conferir a migração, os documentos antigos sem `ownerUid` não serão retornados pelas novas consultas. Não aplicar regras restritivas antes dessa etapa.



### Propriedade de backups, estatísticas, presença e listeners privados
- Escrita/leitura de `backups/{uid}` agora exige que o UID informado seja o da sessão autenticada; gravações também validam que músicas/eventos sejam arrays.
- Escrita/leitura de `estatisticas/{uid}` agora exige o UID da sessão.
- `marcarOnline` e `marcarOffline` só atualizam a presença do próprio usuário autenticado; nomes/instrumentos são limitados no cliente.
- `ouvirSolicitacoes`, `ouvirNotificacoes` e `listarAmigos` recusam UID diferente do usuário autenticado.
- `amigosOnline` exige sessão, filtra UIDs válidos, remove o próprio UID e limita a consulta a 50 documentos. A regra do servidor ainda deve exigir amizade aceita para leitura de presença de terceiros.
- Verificações estáticas de contrato dessas 11 operações passaram. A proteção definitiva continua dependendo de regras Firestore, porque o código cliente não é uma fronteira de segurança.



### Chat global — autoria e exclusão
- A criação de mensagem agora passa por método dedicado que deriva `uid` da sessão, monta payload controlado e rejeita texto vazio ou acima de 1.000 caracteres.
- A exclusão agora lê a mensagem e só permite ao autor ou a administrador removê-la; a interface deixou de chamar o helper genérico `_delete` diretamente.
- Dados de avatar foram preservados sem truncamento para não quebrar imagens existentes; o limite de tamanho do documento deve ser definido nas regras após verificar os tamanhos reais usados pelo app.
- Verificações estáticas confirmaram que a UI usa os métodos dedicados e que o envio não chama mais `_add` diretamente. As regras do servidor ainda devem exigir usuário autenticado, UID do autor igual ao token, campos permitidos, limite de texto e exclusão por autor/admin.



### Compartilhamentos públicos, links sociais e recibos de notificação
- Criação de setlists e músicas públicas saiu do uso genérico de `_set` e passou para métodos dedicados. Eles exigem sessão, UID do documento igual ao UID autenticado, slug de 8–32 caracteres alfanuméricos minúsculos, arrays limitados e campos/tamanhos normalizados.
- Os slugs agora usam `crypto.getRandomValues` quando disponível, mantendo fallback para ambientes sem Web Crypto.
- As rotas de leitura pública validam o slug antes de construir o caminho Firestore. Conteúdo compartilhado renderizado em HTML (títulos, nomes, tags e BPM/posição) é escapado ou convertido para número para reduzir risco de XSS armazenado.
- A marcação de notificação como lida agora usa método dedicado que confere sessão, destinatário e documento antes de atualizar o campo.
- Links sociais de amigos aceitos só são retornados se forem URLs HTTPS válidas, sem credenciais embutidas. A consulta de amizade aceita continua obrigatória.
- Verificação estática: criação de links públicos autenticada, validação de slug em escrita/leitura, recibo de notificação limitado ao destinatário, validação HTTPS de link social e escape de conteúdo público.
- Regras do Firestore ainda precisam reforçar: leitura individual pública apenas para os documentos de compartilhamento; negar listagem; criação/atualização só pelo proprietário autenticado; impedir alteração de `uid`; validar estrutura, tamanhos e campos permitidos.

### Link seguro administrativo — ainda bloqueado
- A UI captura `?lseg=` e chama `_verificarLinkSeguro()`, mas a função não existe no arquivo atual. A criação administrativa grava `links_seguros/{token}`, mas não há consumidor funcional encontrado.
- Não foi alterado o fluxo nem criada regra para essa coleção. Antes de reativar/publicar o recurso, é necessário especificar a operação pretendida e implementá-la em serviço confiável com consumo único, expiração e validação no servidor. A verificação local de Custom Claim serve apenas para UX; as regras precisam exigir a claim assinada no token.



### Perfil privado — allowlist de gravação do próprio usuário
- `salvarPerfil` e o caminho de autoedição de `salvarPerfilCompleto` deixaram de espalhar `...dados` diretamente em `usuarios/{uid}`.
- O cliente agora copia somente campos de perfil conhecidos. Campos administrativos e de estado de conta não são aceitos pelo método básico; no método completo, `status` só aparece no payload quando explicitamente enviado no fluxo de criação/recuperação, e a regra do servidor deverá impedir que o próprio usuário altere o status existente ou crie conta já ativa.
- Links sociais continuam fora de `usuarios`, na coleção `perfis_links`.
- O ramo administrativo mantém o payload administrativo porque depende de Custom Claim; regras Firestore devem validar a claim assinada e limitar campos permitidos para cada ação.
- Ponto que exige tratamento na regra e teste de regressão: o fluxo legado de migração de conta em torno de `salvarPerfilCompleto` envia `status: 'ativo'`. Não permitir que esse payload conceda acesso; a migração deverá passar por aprovação administrativa ou por procedimento confiável antes de publicar as regras.
- Verificações estáticas do allowlist: 9/9 passaram. Nenhum teste de runtime foi executado.



### Administração — distinção entre UX e autorização
- A checagem `_sessionEhAdmin()` decodifica claims do ID token no navegador e pode ser adulterada por alguém que controle o armazenamento local. Portanto, ela serve somente para exibir/ocultar controles e evitar operações acidentais.
- A autorização efetiva precisa ocorrer no Firestore com `request.auth.token.admin == true`, que valida o token assinado recebido pelo serviço. Nenhuma regra administrativa deve confiar em UID, e-mail, PIN, localStorage ou no resultado do método cliente.
- Comentários no código foram corrigidos para deixar essa fronteira explícita. A claim `admin` deve ser concedida/revogada por ambiente confiável, nunca pelo próprio app.



### Auditoria de autorização administrativa — concluída no cliente
- O acesso ao painel chama `_adminAutorizado()`, que consulta `sessaoEhAdmin()`; esta lê a Custom Claim `admin === true` do Firebase ID Token atual. O e-mail fixo do administrador não concede, sozinho, privilégio.
- As operações de listar usuários, alterar status/acesso, remover usuários e criar link seguro também verificam a claim no cliente. Isso é somente uma barreira de interface: um cliente modificado pode ignorar essas verificações. As regras Firestore precisam exigir `request.auth.token.admin == true` para toda alteração administrativa, sem exceções baseadas em e-mail, UID local ou PIN.
- Não foi encontrada no `index.html` rotina que atribua Custom Claims. A atribuição de `admin` deve ocorrer fora do cliente, em ambiente confiável com Firebase Admin SDK. Não inserir chave de serviço no app.
- `garantirPerfilAdmin` exige simultaneamente UID da sessão, e-mail administrativo esperado e claim assinada `admin`; portanto, o e-mail sozinho não cria o perfil administrativo.
- **Correção aplicada nesta etapa:** o fluxo de migração de conta não envia mais `status: 'ativo'`; envia `pendente`. O método de gravação de perfil do próprio usuário não aceita mais `status` como campo editável e só define `pendente` quando o documento ainda não existe. Atualizações de perfil existentes preservam o status atual. A ativação/bloqueio deve ser exclusivamente administrativa e validada no servidor.
- O perfil administrativo criado por `garantirPerfilAdmin` continua recebendo status ativo, mas somente após a checagem da claim admin. As regras devem permitir esse caso apenas para admin.
- Verificações estáticas: a allowlist do próprio usuário não contém status; a criação inicial usa pendente; a migração de conta não concede ativo; o painel e as rotinas administrativas consultam a claim. Nenhum teste de runtime foi executado.

### Política obrigatória para status de conta
- Na criação por usuário comum: aceitar apenas `status == 'pendente'` (ou atribuir esse valor no servidor, se o cadastro for migrado para função confiável).
- Em atualização por usuário comum: impedir qualquer alteração de `status`, `statusEm` e `acessoExpiraEm`.
- Em operações administrativas: exigir `request.auth.token.admin == true` e limitar campos alteráveis à ação correspondente.
- Não confiar em `status` salvo no LocalStorage/sessionStorage nem em valores padrão do front-end como prova de ativação.

### Link seguro — decisão de segurança
- A criação ainda gera token com `Math.random` e grava `codigoHash` usando Base64, que é codificação reversível e não hash criptográfico. Como o consumidor `_verificarLinkSeguro()` não existe no arquivo, o fluxo não pode ser considerado seguro nem funcional.
- Não criar permissões públicas para `links_seguros` e não utilizar o link gerado para conceder acesso até implementar um endpoint/Cloud Function confiável com token criptograficamente aleatório, hash SHA-256 armazenado, expiração e consumo atômico de uso único.
- A interface administrativa de geração permanece um bloqueio funcional conhecido; não removê-la sem decisão explícita, para evitar perda silenciosa de recurso.



- **Ajuste complementar:** o método `salvarPerfil`, usado também na sincronização automática ao carregar o Firebase, agora consulta primeiro `usuarios/{uid}`; se não existir, cria o documento com `status: 'pendente'`. Se já existir, não altera status. Assim, os dois caminhos de gravação de perfil do próprio usuário seguem a mesma política de ativação pendente.



### Rascunho inicial de regras Firestore — NÃO PUBLICAR
- Foi criado `firestore.rules.draft` somente na branch `security/firestore-hardening`. O arquivo cobre as coleções identificadas e termina com negação padrão para caminhos não mapeados.
- Políticas previstas: dados privados por proprietário; administração somente por `request.auth.token.admin`; solicitações/notificações por participante; links sociais apenas para amizade aceita; presença de amigos; host controla documento da sala e cada viewer controla apenas o próprio documento; links públicos permitem leitura individual, mas não listagem; coleções antigas sem uso e links seguros ficam bloqueados.
- Foram incluídos limites de campos e tamanhos para payloads comuns. Ainda é necessário confrontar o rascunho com dados reais e todos os fluxos do app.
- O arquivo é deliberadamente chamado `.draft`, não está configurado como arquivo ativo e não foi publicado. Não copiar para o Firebase Console antes de executar testes no Emulator Suite e resolver os bloqueios listados.
- O fluxo administrativo de links seguros foi desativado na interface porque não existe implementação de resgate/verificação. O app agora informa indisponibilidade em vez de apresentar um link que não funcionaria.
- Validação do código cliente: 19/19 verificações estáticas passaram antes dos últimos ajustes de comentários e links. Não são testes de runtime.
- GitHub Actions não retornou workflows para o commit consultado. O status Vercel retornou falha por limite de builds do plano (`build-rate-limit`), não por relatório de erro de compilação. Portanto, o build não está validado.



### Limpeza de campos privados legados durante a migração
- O script de migração agora remove, por FieldValue.delete() e somente no destino `perfis_publicos`, campos antigos que não podem permanecer públicos: e-mail, status, PIN/senha, tokens, papel administrativo, expiração de acesso e link social.
- O link social continua sendo copiado separadamente para `perfis_links`; os documentos de `usuarios` permanecem somente leitura durante a migração e não são alterados.
- A limpeza só ocorre com `--apply`; o padrão dry-run continua sem gravações. É necessário revisar o resumo do dry-run antes de executar em ambiente confiável.

### Revisão adicional das regras — endurecimento de propriedade e compartilhamentos
- Nas coleções `shows_voc` e `letras_voc`, a criação exige `ownerUid` igual ao UID autenticado; a atualização também exige que o proprietário atual seja o usuário autenticado e impede a troca de `ownerUid`. Isso fecha a possibilidade de um usuário assumir um documento de outra pessoa alterando o campo de proprietário.
- As atualizações de `setlists_publicos` e `musicas_publicas` agora repetem as validações de tipo e tamanho usadas na criação, preservam o UID do proprietário e mantêm allowlist de campos.
- Verificações estáticas do texto das regras confirmaram as duas políticas de proprietário, validações de atualização e negação padrão. Essas verificações não compilam nem executam as regras.
- O arquivo continua sendo `firestore.rules.draft`; não foi renomeado para `firestore.rules`, não foi publicado e ainda depende de testes no Firebase Emulator Suite e de validação completa de compatibilidade.

### Firebase Emulator Suite — primeira bateria de testes executada
- Criados `firebase.json` e `.firebaserc` apontando exclusivamente para o projeto fictício `demo-map-music-rules`; o emulador carrega `firestore.rules.draft`, sem usar credenciais nem acessar o projeto de produção.
- Adicionado conjunto inicial de 11 testes de regras para leitura privada, criação pendente, imutabilidade do status, perfis públicos, links sociais, compartilhamentos públicos, propriedade de `shows_voc`, presença em salas, autoria do chat e Custom Claim administrativa.
- Pipeline GitHub Actions executou a Firebase Emulator Suite com sucesso no commit `fb6c9bbdd4b05941a39346bd5424b50cb6c66fa1`: **11 testes passaram, 0 falharam**.
- A primeira execução do workflow falhou antes dos testes porque a ação de Node tentou usar cache npm sem arquivo de lock. A configuração foi corrigida removendo esse cache; a execução seguinte concluiu com sucesso.
- O resultado valida apenas os 11 cenários cobertos e a sintaxe das regras carregadas pelo emulador. Ainda não é uma auditoria exaustiva de todos os fluxos do aplicativo, nem valida migração, dados reais, build de produção ou regras publicadas.
- O emulador foi encerrado após os testes. Nenhum dado real foi lido ou alterado; nenhuma regra foi publicada.

### Segunda bateria ampliada — 23 cenários
- A suíte foi ampliada de 11 para 23 testes, cobrindo também solicitações de amizade, decisão pelo destinatário, notificações, marcação de leitura, backups privados, estatísticas, presença com amizade aceita, controle de sala pelo anfitrião, letras vocais, músicas públicas e bloqueio das coleções legadas.
- GitHub Actions executou o emulador isolado no commit `25fd67395bcd7cb9d36bc9614fc7cb48d8130059`: **23 testes passaram, 0 falharam**.
- Após essa execução, a função `admin()` foi ajustada para tratar explicitamente a ausência da Custom Claim com valor padrão falso. A nova versão está no commit `7f0c93b15280eee1de72066f0667c70a2c8f5a89`; a execução correspondente do workflow está em andamento e precisa concluir antes de considerar a versão mais recente validada.
- Os testes exercitam regras no emulador com dados fictícios. Não comprovam compatibilidade integral com todos os fluxos do cliente nem com dados de produção.

### Auditoria de compatibilidade — cliente REST Firestore x regras

- Inspecionado o wrapper REST do aplicativo: as operações autenticadas obtêm o Firebase ID Token, enviam Authorization: Bearer e renovam a sessão após resposta 401. As regras do Firestore continuam sendo a autoridade real; a leitura de Custom Claims no cliente é usada somente para a interface.
- Conferidos os formatos reais de solicitações de amizade, notificações, compartilhamentos públicos, chat global, presença e salas. Os campos e caminhos usados nesses fluxos correspondem às regras atuais; a notificação administrativa com origem admin_global é normalizada no cliente para origem admin antes da gravação.
- O aplicativo grava estatísticas com uid, totalMusicas, totalEventos, bpmMedio e ultimaMusica. As regras passaram a validar esses campos e seus tipos. Para preservar documentos antigos, atualizações só podem alterar os campos de estatística conhecidos, mas campos legados já existentes podem permanecer sem alteração.
- A compatibilidade de estatísticas foi coberta por teste específico: leitura privada, atualização permitida dos campos usados pelo app, bloqueio de campos injetados e preservação de um campo legado. A execução mais recente do Firebase Emulator Suite no commit 2cd1ad46ecb321a4b9baf498be6bac492948231a concluiu com 23 testes aprovados, 0 falhas.
- As coleções shows_voc e letras_voc são consultadas pelo cliente com filtro ownerUid igual ao UID autenticado. Não foram encontrados, no código atual analisado, fluxos de gravação nessas duas coleções. Documentos históricos sem ownerUid não aparecerão nessas consultas; antes de qualquer migração, será necessário confirmar o formato real desses documentos e a origem confiável do proprietário. As regras não foram afrouxadas.
- A coleção amigos aparece somente em tentativas de limpeza de documentos duplicados; a relação funcional é derivada de solicitacoes. As regras mantêm amigos bloqueada. links_seguros também permanece bloqueada porque o cliente atual não tem consumidor funcional validado.
- Esta auditoria é estática sobre o código da branch e os testes de regras no emulador. Ela não consulta documentos reais de produção, não comprova que dados históricos estejam migrados e não substitui teste integrado da interface com uma conta de teste.
- Nenhuma leitura ou gravação foi feita no Firestore de produção; nenhuma regra foi publicada e nenhuma migração foi executada.

## Auditoria de migração — validação e bloqueios (04/12/2026)

- A validação estática do script identificou e corrigiu a ordem de inicialização: `migration-helpers` agora é carregado antes de `validateApplyGate` ser chamado. Isso evita erro de referência na inicialização do script.
- `migration-helpers.js` valida tipos, comprimentos e intervalos de campos públicos; normaliza links sociais para HTTPS e rejeita URLs com credenciais.
- Os testes de integração contínua no emulador isolado passaram: **38 testes, 0 falhas** na execução concluída antes desta última correção. Uma nova execução será necessária para validar os commits mais recentes.
- **APPLY está temporariamente bloqueado mesmo com os parâmetros e a variável de ambiente corretos.** Motivo: o script ainda grava em lotes durante a leitura e uma falha posterior pode deixar gravação parcial. O bloqueio só deve ser removido depois de implementar leitura/preflight integral, plano de operações validado, verificação de consistência e estratégia de recuperação/rollback.
- Nenhuma migração foi executada. Nenhum documento de produção foi lido nesta sessão, escrito, alterado ou apagado. Nenhum backup foi criado ou verificado.
- O relatório de inconsistências reais depende de uma simulação somente leitura executada em ambiente com credenciais autorizadas; os testes atuais validam funções auxiliares e regras no emulador, não a qualidade dos documentos reais.


### Pré-auditoria de migração — relatório agregado (04/12/2026)

- Implementado agregador de pré-auditoria que conta perfis examinados, elegíveis e inválidos; links válidos/inválidos; IDs públicos duplicados; nomes de usuário duplicados; e categorias de validação que falharam.
- O relatório agregado não imprime nomes, UIDs, links nem outros dados pessoais. Ele permite identificar a quantidade e a classe de inconsistências sem expor valores sensíveis nos logs.
- O script imprime esse resumo durante DRY-RUN depois de ler a coleção de usuários. A leitura real ainda não foi executada nesta sessão por ausência de credenciais ADC autorizadas.
- A identificação de duplicidades é diagnóstica: não escolhe automaticamente qual documento deve prevalecer. Casos duplicados precisam de decisão manual antes de qualquer migração.
- APPLY permanece bloqueado. A implementação do relatório não é autorização para gravar e não resolve, por si só, o risco de falha parcial.


### Auditoria conservadora de propriedade — shows_voc e letras_voc (04/12/2026)

- O DRY-RUN agora classifica cada documento sem gravar: proprietário explícito válido, proprietário legado inferido por prefixo UID_ único ou documento que exige revisão.
- Proprietário explícito só é aceito quando o UID existe na coleção de usuários examinada e o ID do documento começa exatamente com `ownerUid + '_'`.
- IDs legados só são associados quando existe uma única correspondência de UID. Prefixos ambíguos, UID inexistente, campo ownerUid malformado, divergência entre UID e ID do documento e IDs legados sem formato reconhecível são contabilizados em categorias separadas.
- O relatório apresenta somente totais e categorias; não imprime UIDs, IDs de documentos nem conteúdo pessoal. Nenhum proprietário é inferido por aproximação e nenhum documento é corrigido nesta etapa.
- Foram adicionados testes unitários para os caminhos explícito, inferido, ambíguo, sem correspondência, malformado e para o relatório agregado. A validação CI desta alteração está pendente.
- Esta etapa apenas implementa a lógica de auditoria. Nenhuma simulação com credenciais ADC foi executada contra o Firestore real; nenhum documento de produção foi lido ou escrito nesta sessão. APPLY continua bloqueado.

### Auditoria real estritamente somente leitura — ferramenta preparada (04/12/2026)

- Criado `scripts/audit-firestore-readonly.js`, separado do script de migração. A ferramenta só contém consultas paginadas `.get()` às coleções `usuarios`, `shows_voc` e `letras_voc`; não possui operações de criação, gravação, atualização, lote ou exclusão.
- A execução exige `--project map-music-eb8aa`, recusa divergência nas variáveis de projeto e interrompe se `FIRESTORE_EMULATOR_HOST` estiver definido, evitando confundir a auditoria real com o emulador.
- O relatório contém apenas totais e categorias agregadas, sem nomes, UIDs, links ou IDs de documentos.
- Adicionada dependência direta `firebase-admin` e comando `npm run audit:firestore:readonly`.
- Foram adicionados três testes estáticos de proteção da ferramenta: ausência de chamadas de gravação/exclusão, exigência do projeto correto e consulta exclusiva às três coleções previstas.
- GitHub Actions executou a versão atual no commit `274ac121d277ae0166fd7338fbd4b133afe6fb7c`: **48 testes passaram, 0 falharam** (24 testes de regras Firestore, 21 testes de helpers de migração e 3 testes estáticos da ferramenta).
- A ferramenta está preparada, mas a auditoria dos documentos reais ainda não foi executada. Para isso, será necessária uma identidade autorizada com permissão somente leitura no projeto, preferencialmente uma conta de serviço dedicada com `roles/datastore.viewer`. Não compartilhar chaves ou tokens no chat.
- Nenhuma leitura de dados reais, gravação, alteração de regras, migração ou publicação ocorreu nesta etapa. O APPLY do script de migração continua bloqueado.
## Revisão adicional de segurança — 04/12/2026

- Corrigido o comportamento fail-open na verificação de disponibilidade de nome de usuário. `_query` agora aceita modo estrito; nesse modo, respostas HTTP não exitosas e exceções de rede são propagadas. `verificarNomeDisponivel` usa esse modo e retorna indisponível em caso de erro.
- Restringida a leitura da subcoleção `salas/{codigo}/participantes`: somente o anfitrião ou um usuário que já possua documento de participação na sala pode consultar os participantes. A entrada continua permitindo que o usuário autenticado crie primeiro seu próprio documento; depois disso, a consulta da lista fica autorizada.
- Adicionado teste de regras cobrindo anfitrião, participante registrado e usuário autenticado externo.
- Adicionado teste automatizado de análise sintática de todos os scripts JavaScript inline do `index.html`, executado pelo Node.js sem executar o aplicativo no navegador.
- O workflow GitHub Actions executou o Firebase Emulator Suite em projeto isolado e concluiu com **50 testes aprovados, 0 falhas** (run 47453597969). A suíte inclui análise sintática de todos os scripts JavaScript inline de `index.html`, além dos testes de regras e migração. Isso valida a sintaxe e os contratos automatizados; não é validação de produção nem teste manual de todos os fluxos da interface.
- A busca no `index.html` atual confirmou que o Espaço Vocalista foi removido do roteamento da interface. O método `listarLetrasVocalista` permanece como resíduo de compatibilidade e consulta `ownerUid`; não foi localizada rotina atual de gravação para `letras_voc`. Nenhum dado legado foi alterado.
- A auditoria de produção permanece somente leitura. Os dois documentos `letras_voc` com proprietário não resolvido, o documento de `usuarios` com ID reservado/inválido e quaisquer dados existentes permanecem intactos.
- `firestore.rules.draft` continua sendo rascunho. Não foi publicado no Firebase de produção. A migração APPLY continua bloqueada até existir pré-validação, backup verificado, plano de rollback e autorização específica.
## Revisão complementar de salas — 04/12/2026

- Corrigido o controle de acesso de `salas/{codigo}`: anfitrião, amigo com amizade aceita do anfitrião ou participante já registrado.
- Entrada na subcoleção `participantes` exige amizade aceita com o anfitrião e sala ativa; tentativa de entrar apenas conhecendo o código de quatro dígitos é negada.
- Notificação `convite_sala` só pode ser criada por anfitrião de sala ativa e enviada a amigo com amizade aceita.
- Removido um segundo bloco duplicado `match /salas/{codigo}` que reabria leitura a qualquer usuário autenticado. Confirmada ausência de caminhos `match` duplicados.
- Testes do emulador: **51 aprovados, 0 falhas** no GitHub Actions run 47454499257.
- O acesso de não-amigos via compartilhamento externo de código deixa de funcionar por segurança; é necessário aceitar amizade antes de entrar. O fluxo de convite interno a amigos é preservado.
- Nada foi implantado em produção. Permanecem pendentes testes funcionais em navegador/tablet, backup/rollback e revisão final de compatibilidade antes da publicação.


## Etapa complementar — exclusão completa e segura de contas (05/12/2026)

### Implementado na branch isolada

1. Cloud Functions v2 com runtime Node.js 22 e região `southamerica-east1`.
2. Callable `deleteMyAccount`: UID obtido do token verificado e autenticação recente obrigatória (até cinco minutos).
3. Callable `adminDeleteAccount`: exige Custom Claim `admin === true`; rejeita autoexclusão por este fluxo e protege contas administrativas.
4. Serviço paginado e retomável, com Firebase Authentication excluído somente após a limpeza de dados.
5. Job de recuperação agendado para tentar continuar exclusões interrompidas.
6. Cliente atualizado para solicitar a exclusão pelo backend, sem excluir perfil/backup diretamente e sem recriar presença após a exclusão.
7. Testes unitários e teste integrado com Firestore/Auth Emulator.

### Política aplicada para salas

- Se a conta excluída for anfitriã, a sala e todas as subcoleções são removidas recursivamente.
- Se a conta participar de sala de outro anfitrião, somente o documento de participação dessa conta é removido.
- Salas e participantes de terceiros permanecem intactos.

### Dados preservados

- Documentos de `letras_voc` sem `ownerUid` identificável não são selecionados.
- Identificadores reservados `admin`, `admin_local` e `local` são bloqueados no serviço.
- O serviço não executa limpeza de arquivos externos/Storage sem inventário confirmado.

### Validação já executada

- 10 testes unitários do serviço aprovados.
- 1 teste integrado aprovado em emuladores, incluindo remoção da sala do anfitrião, preservação da sala de terceiro, remoção somente da participação do UID-alvo e preservação de letra legada ambígua.
- 51 testes da suíte de regras Firestore aprovados em execução independente.
- Nenhum teste foi executado contra Firestore/Auth de produção.

### Próximos passos antes de liberar

1. Testar o protocolo callable ponta a ponta com Firebase Auth Emulator e Functions Emulator, incluindo usuário sem claim admin, admin válido e token com autenticação antiga.
2. Revisar e testar todos os pontos de interface que chamam exclusão administrativa, incluindo mensagens de sucesso/erro.
3. Confirmar a existência ou inexistência de arquivos Storage pertencentes a usuários e definir a política correspondente.
4. Validar execução, permissões e retomada do job agendado em pré-produção.
5. Definir retenção dos documentos de job e limites operacionais para grandes contas.
6. Confirmar APIs, plano de faturamento e permissões IAM exigidos pelo deploy.
7. Solicitar autorização específica antes de implantar qualquer função ou realizar exclusão em produção.

**Não executar deploy nesta etapa.** A exclusão não deve ser habilitada no aplicativo publicado até que o backend esteja implantado e os testes callable/UI estejam concluídos.
