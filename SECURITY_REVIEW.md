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
