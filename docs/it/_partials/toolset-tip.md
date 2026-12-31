---
sourceHash: "ec4531967d60db40"
---

`--tools` mantiene solo quello che elenchi; `--disable-tools` toglie quello che
elenchi. Entrambi accettano nomi di tool (`read-clip` o `ppal-read-clip`) e nomi
di gruppo: `core`, `session`, `actions`, `live-set`, `track`, `scene`, `clip`,
`device`, `advanced` e `read-only`. Esegui
`npx producer-pal@latest --list-tools` per stampare i gruppi e i tool che il
dispositivo in esecuzione offre al momento.

Escludere un tool toglie anche la parte delle
[skill di Producer Pal](/features#skills) che lo insegna, così smetti di pagare
per lo schema del tool _e_ per le sue istruzioni in ogni conversazione.
`--tools read-only` riduce il testo delle skill di oltre la metà.

Entrambi i flag valgono solo per questo client:
l'[interfaccia di chat](/guide/chat-ui) e gli altri tuoi client MCP mantengono
il proprio set di tool. `ppal-connect` viene sempre mantenuto, perché è il modo
in cui l'AI si connette e riceve le skill.

Un dettaglio su `--tools`: mantiene quello che elenchi escludendo tutto il
resto, e "tutto il resto" è l'elenco dei tool che conosce questa copia di
`npx producer-pal`, quindi un tool aggiunto in una versione più recente di
Producer Pal resta attivo finché non aggiorni. `--disable-tools` nomina i tool
direttamente, quindi può escludere un tool più recente anche da una copia più
vecchia; solo i suoi nomi di _gruppo_ sono limitati a quelli elencati sopra.
