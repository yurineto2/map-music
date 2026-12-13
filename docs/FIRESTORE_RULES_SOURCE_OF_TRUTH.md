# Fonte oficial das regras do Firestore

## Arquivo de regras

`firestore.rules` é a única fonte canônica das regras usadas para:

- validação local no emulador;
- testes automatizados de segurança;
- implantação de regras pelo Firebase CLI.

O arquivo legado `firestore.rules.draft` é mantido temporariamente para rastreabilidade, mas não deve ser usado como fonte de publicação.

## Projetos Firebase

O arquivo `.firebaserc` mantém:

- projeto padrão: `demo-map-music-rules` (isolado para testes);
- alias explícito de produção: `production` → `map-music-eb8aa`.

**Não remova o projeto padrão de testes.** Isso reduz o risco de executar comandos de desenvolvimento acidentalmente contra produção.

## Validação local

Com dependências instaladas:

```bash
npm install
npm run emulators:exec
```

A configuração `firebase.emulator.json` carrega `firestore.rules`; os testes também leem esse mesmo arquivo. Assim, o conjunto testado é o mesmo arquivo selecionado por `firebase.json`.

## Publicação futura — requer autorização separada

A implantação de regras de produção, quando expressamente autorizada, deverá usar o alias explícito:

```bash
firebase deploy --only firestore:rules --project production
```

Este documento **não autoriza nem executa** a implantação. Antes de qualquer publicação, revisar o diff integral das regras, confirmar a identidade do projeto no Console Firebase, executar todos os testes no emulador e obter autorização específica para produção.

## Observação sobre salas

As regras de `salas/{codigo}` permitem a criação apenas por usuário autenticado que informe seu próprio UID como `hostUid`, código de quatro dígitos, campos dentro da lista permitida e `hostUltimoSinal` do tipo timestamp. O aplicativo usa a transformação de timestamp do servidor do Firestore. O teste automatizado cobre criação com `serverTimestamp()`, além de rejeitar tentativa de reivindicar sala de outro usuário.

As regras de cinco minutos restringem reconexão e renovação; TTL é uma política separada de limpeza física e não é configurada por este arquivo.
