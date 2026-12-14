# Carimbo de conta ativa no Firebase Spark

O carimbo é a custom claim `ativo` no token de login. Com ele, o app
reconhece a conta ativa sem ler o perfil no Firestore — a pessoa entra
mesmo com a cota diária do Firestore esgotada. Só o servidor/administrador
grava custom claims; o usuário não consegue falsificar.

O plano Spark não executa Cloud Functions, então o carimbo é aplicado
localmente pelo administrador com `scripts/carimbar-contas-ativas.js`,
usando Application Default Credentials (ADC), sem chave JSON e sem Blaze.
A função pronta para automatizar isso no futuro está em
`functions/carimbo-ativo.js` (só passa a valer se um dia as Functions forem
implantadas, o que exige Blaze — nada disso é necessário agora).

## Quando rodar

- Uma vez, para carimbar as contas que já estão ativas.
- De novo sempre que uma conta nova for ativada pela chave (ou bloqueada),
  para o carimbo acompanhar o status. Sem carimbo, a pessoa ainda entra
  normalmente quando há cota; o carimbo só faz falta no dia em que a cota
  acabar — e, mesmo sem carimbo, e-mail confirmado + cota esgotada dá a
  entrada provisória somente-local.

## Pré-requisitos

Os mesmos de `scripts/ACCOUNT_DELETION_SPARK.md`: Node.js, `npm install`
na raiz, Google Cloud CLI (`gcloud`) e a conta Google administradora com
`roles/datastore.user` e `roles/firebaseauth.admin` no projeto
`map-music-eb8aa`. Não baixe nem compartilhe chave JSON.

## 1. Prévia — não altera nada

Na pasta raiz do projeto:

```bat
node scripts/carimbar-contas-ativas.js --todas
```

Confira a lista: quem está `status=ativo` aparece com carimbo SIM; os
demais, NÃO.

## 2. Aplicar

```bat
node scripts/carimbar-contas-ativas.js --todas --apply --confirmar TODAS
```

Para uma conta só, troque `--todas` por `--email pessoa@exemplo.com` (e
`--confirmar pessoa@exemplo.com`) ou `--uid UID` (e `--confirmar UID`).

## 3. A pessoa entra de novo

O carimbo aparece no token novo: peça para sair e entrar de novo no app
(ou aguardar a renovação automática do token, até 1 hora). A partir daí o
login não depende mais da leitura do perfil.
