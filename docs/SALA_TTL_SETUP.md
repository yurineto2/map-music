# Sala: políticas de TTL de cinco minutos

O código usa carimbos de data/hora gerados pelo próprio Firestore:

- Documento `salas/{codigo}`: campo `hostUltimoSinal`.
- Documento `salas/{codigo}/participantes/{uid}`: campo `ultimoSinal`.

As regras do Firestore bloqueiam a entrada e a renovação após cinco minutos. O anfitrião mantém permissão para ler e apagar a própria sala vencida, permitindo a limpeza explícita. Para a limpeza física automática quando ninguém voltar ao aplicativo, habilitar duas políticas TTL no banco `(default)` do projeto `map-music-eb8aa`:

1. Grupo de coleções: `salas`; campo de timestamp: `hostUltimoSinal`; deslocamento de expiração: **5 minutos**.
2. Grupo de coleções: `participantes`; campo de timestamp: `ultimoSinal`; deslocamento de expiração: **5 minutos**.

Caminho no Console Google Cloud: Firestore > banco `(default)` > Time-to-live > Create Policy.

## Limitação importante

TTL não apaga documentos exatamente no instante em que vencem. A documentação do Firestore informa que a exclusão normalmente ocorre em até 24 horas após a expiração. As regras já impedem a reconexão depois dos cinco minutos; TTL é a limpeza física de retaguarda.

Quando o anfitrião encerra voluntariamente a sala, o aplicativo apaga imediatamente, em sequência, os documentos de `mensagens`, `participantes` e a sala. Se o aparelho desligar e ninguém voltar, TTL remove os documentos da sala e das presenças de forma assíncrona. A exclusão do documento pai não apaga subcoleções automaticamente; por isso cada presença tem sua própria política TTL.

A subcoleção legada `mensagens` não recebe novas gravações pelo cliente atual. Se houver documentos históricos nela, a limpeza explícita do anfitrião os remove. Para garantir remoção recursiva desses registros históricos mesmo quando o anfitrião nunca voltar, será necessário um processo backend agendado; isso não está incluído nesta alteração de cliente.
