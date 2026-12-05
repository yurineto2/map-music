# Exclusão administrativa de contas no Firebase Spark

O plano Spark não executa Cloud Functions. Para não deixar a exclusão apontando para endpoints inexistentes, esta rotina permite que um administrador autorizado processe a exclusão localmente, no computador, usando Firebase Admin SDK e Application Default Credentials (ADC). Não cria chave JSON e não exige upgrade para Blaze.

## Pré-requisitos

- Node.js instalado.
- Dependências do repositório instaladas com `npm install` na raiz.
- Google Cloud CLI (`gcloud`) instalado.
- A conta Google usada no login deve ter, no projeto `map-music-eb8aa`, permissões de leitura/gravação/exclusão no Firestore e administração de usuários do Firebase Authentication. Conceda somente a uma pessoa administradora autorizada:
  - `roles/datastore.user`
  - `roles/firebaseauth.admin`

Essas permissões são elevadas. Não as conceda a usuários comuns.

## Autenticação sem chave JSON

No terminal do Windows:

```bat
gcloud auth login
gcloud config set project map-music-eb8aa
gcloud auth application-default login
gcloud auth application-default set-quota-project map-music-eb8aa
```

Use a conta Google que já recebeu as permissões acima. Não baixe nem compartilhe chave JSON.

## 1. Prévia — não altera dados

Na pasta raiz do projeto:

```bat
node scripts/process-account-deletion.js --uid UID_DO_USUARIO
```

A prévia consulta até 300 documentos por etapa (limite de página da rotina), não é uma contagem global quando houver mais de 300 registros. Ela serve para inspecionar uma amostra inicial; a execução percorre as páginas seguintes. Confirme cuidadosamente o UID e os resultados. O script preserva:
- contas e IDs reservados (`admin`, `admin_local`, `local`);
- contas com Custom Claim `admin=true`;
- documentos antigos de `letras_voc` sem `ownerUid` identificável;
- salas de outros anfitriões e os demais participantes dessas salas.

## 2. Backup obrigatório

Antes de qualquer exclusão, faça e verifique um backup apropriado dos dados que serão removidos. Não marque a confirmação se o backup não foi realmente criado e verificado.

## 3. Aplicação — irreversível

Somente depois da revisão da prévia e do backup verificado:

```bat
node scripts/process-account-deletion.js --uid UID_DO_USUARIO --apply --confirm-uid UID_DO_USUARIO --backup-confirmed
```

O UID precisa aparecer duas vezes e ser idêntico. O script não executa exclusão sem os três elementos: `--apply`, `--confirm-uid` e `--backup-confirmed`.

A rotina processa os estágios de forma paginada e retomável. Se a execução parar, rode novamente o mesmo comando de aplicação para continuar o job `manual_UID`. Não inicie duas execuções simultâneas para o mesmo UID.

## Limitações no Spark

- A exclusão administrativa não é instantânea dentro do aplicativo; um administrador precisa executar a rotina local.
- A rotina não é um serviço agendado nem fica rodando em segundo plano.
- A exclusão da própria conta pelo botão do aplicativo não deve ser apresentada como funcional enquanto depender de Cloud Functions. O fluxo deve informar ao usuário como solicitar a exclusão ao administrador.
- Nenhuma regra do Firestore é aberta para permitir que um cliente comum exclua dados de terceiros.

**Importante:** a prévia é somente leitura. A aplicação altera dados reais e remove a conta do Firebase Authentication. Não execute a etapa 3 sem autorização específica para aquele UID e backup verificado.
