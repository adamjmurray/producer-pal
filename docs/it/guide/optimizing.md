---
title: Ottimizzare costi e contesto
description:
  Riduci quanto costa Producer Pal per conversazione. Restringi il set di tool,
  sfoltisci le skill, scegli notazione e formato di risposta più economici e
  tieni piccoli i risultati dei tool.
head:
  - - meta
    - name: keywords
      content:
        token Producer Pal, ridurre l'uso di token, costo Ableton MCP, set di
        tool, small model mode, finestra di contesto, produzione musicale con
        l'AI più economica
sourceHash: "ac294ed71c9261f5"
---

# Ottimizzare costi e contesto {#optimizing-cost-context}

Ogni conversazione con Producer Pal parte con un costo fisso: gli schemi dei
tool che il tuo client può chiamare, più le [skill](/features#skills) che
insegnano all'AI come usarli. Con tutto attivo sono circa **127.000 caratteri,
circa 31.800 token** prima ancora che tu scriva una parola.

Puoi ridurli di più della metà senza rinunciare a niente di quello che usi
davvero. Ne vale la pena se usi un
[modello piccolo o locale](/installation/choose-local) con una finestra di
contesto ridotta, se paghi a token, o se usi solo una parte di Producer Pal.

## Cosa stai pagando {#what-you-re-paying-for}

| Inviato all'inizio di ogni conversazione | Caratteri | Token   |
| ---------------------------------------- | --------- | ------- |
| Schemi dei tool (i 22 tool predefiniti)  | ~56.000   | ~13.900 |
| [Skill](/features#skills)                | ~71.000   | ~17.900 |
| **Totale**                               | ~127.000  | ~31.800 |

In più: il tuo [contesto e la tua memoria](/guide/context), per quanto ne hai
scritto. Poi, per ogni messaggio, il tuo prompt, la risposta dell'AI e il
risultato di ogni chiamata ai tool che fa.

Tutte le cifre di questa pagina sono in **caratteri**, con i **token** accanto
dove serve, convertiti con la solita stima approssimativa di 4 caratteri per
token. I caratteri sono ciò che Producer Pal può contare davvero; i token
dipendono dal tokenizer del modello. Tutte le misure usano la notazione
predefinita `bar|beat`, le skill standard e il Remote Script attivo (fa parte
dell'installazione standard), e il tuo client impacchetta gli schemi a modo suo,
quindi prendile come stime indicative.

## Restringi il set di tool {#narrow-the-toolset}

È il guadagno singolo più grande, perché escludere un tool elimina **sia** il
suo schema **sia** la parte delle skill che lo insegna. Disattiva i tool di
scrittura e se ne vanno con loro la guida alle trasformazioni, la guida alla
scrittura dell'arrangiamento e la guida alla costruzione dei dispositivi.

Schemi più skill, misurati rispetto al set di tool predefinito:

| Set di tool       | Tool | Caratteri | Token   | Risparmio |
| ----------------- | ---- | --------- | ------- | --------- |
| Predefinito       | 22   | ~127.000  | ~31.800 | 0%        |
| `core,clip,track` | 9    | ~78.000   | ~19.500 | 39%       |
| `read-only`       | 8    | ~44.000   | ~11.000 | 65%       |

Queste due righe differiscono di un solo tool ma fanno risparmiare quantità
molto diverse: `read-only` vince perché eliminare tutti i tool di scrittura si
porta via l'intera metà delle skill dedicata alla scrittura.

Dove impostarlo dipende dal client. Vedi
[Scegliere un set di tool](/features#toolset) per l'elenco completo, oppure vai
direttamente alla [scheda Tools dell'interfaccia di chat](/guide/chat-ui#tools),
al [flag `--tools`](/guide/npx-cli#toolset) o
all'[header per singola richiesta](/guide/rest-api#per-request-toolset) dell'API
REST.

Il set di tool è distinto per ciascun client, quindi restringere quello del tuo
agente di programmazione non tocca l'interfaccia di chat.

## Sfoltisci le skill che non ti servono {#trim-skills-you-don-t-need}

Per le aree in cui vuoi tenere il tool ma non le istruzioni: per esempio usi le
trasformazioni, ma mai quelle generative. Ogni frammento ha una casella
**Include** nella scheda Skills dell'interfaccia di chat, e la guida ha una
tabella di cosa disattivare per ogni cosa che non fai mai.

[Sfoltire le skill →](/guide/customizing-skills#trimming-skills-you-don-t-need)

## Small model mode {#small-model-mode}

La [small model mode](/features#small-model-mode) riduce entrambe le metà: le
skill passano a un insieme molto più breve e i parametri avanzati spariscono
dagli schemi dei tool.

| Tutti i tool attivi    | Standard | Small model mode |
| ---------------------- | -------- | ---------------- |
| Schemi (caratteri)     | ~56.000  | ~28.000          |
| Skill (caratteri)      | ~71.000  | ~5.000           |
| **Totale (caratteri)** | ~127.000 | **~33.000**      |
| **Totale (token)**     | ~31.800  | **~8.300**       |

È un taglio del 74%, la riduzione singola più grande disponibile, e si somma a
un set di tool ristretto: `read-only` in small model mode arriva a ~11.600
caratteri (~2.900 token), il 91% in meno.

Però non è solo una leva sui costi. Esiste per rendere utilizzabili i
[modelli locali](/installation/choose-local), quindi sacrifica delle capacità: i
parametri avanzati non ci sono più e la memoria è disattivata. Usala quando il
modello ne ha bisogno, non solo per risparmiare token.

L'impostazione del dispositivo vale per l'interfaccia di chat e per tutti i
client connessi insieme. Un client REST o MCP può invece attivarla
[solo per le proprie richieste](/guide/rest-api#per-request-small-model-mode).

## Notazione {#notation}

La [guida alla notazione](/features/midi-notation) è l'unica parte delle skill
che cambia con la notazione, e le tre differiscono parecchio:

| Notazione   | Guida alla notazione (caratteri) | Tutte le skill (caratteri) | Tutte le skill (token) |
| ----------- | -------------------------------- | -------------------------- | ---------------------- |
| `bar\|beat` | ~8.700                           | ~71.000                    | ~17.900                |
| `stark`     | ~3.800                           | ~67.000                    | ~16.600                |
| `midi-json` | ~1.100                           | ~64.000                    | ~16.000                |

`midi-json` richiede un ottavo delle istruzioni di `bar|beat`. È un array JSON
di oggetti nota, quindi c'è poco da insegnare, e niente in più per scrivere le
note. Tutto il resto delle skill è indipendente dalla notazione, quindi quel
divario _è_ l'intera differenza tra i due totali.

Comunque, scegli in base all'adattamento più che alla dimensione: la guida è una
piccola fetta dei ~127.000 caratteri con cui parte una conversazione, e la
notazione decide quanto bene il tuo modello scrive davvero musica. `midi-json`
per gli agenti di programmazione, `stark` per i modelli piccoli, `bar|beat` per
la conversazione.

In [small model mode](#small-model-mode) l'ordine cambia (la guida di base di
`stark` è di ~3.100 caratteri contro i ~1.900 di `bar|beat`), quindi la
raccomandazione abituale di `stark` per i modelli locali riguarda
l'affidabilità, non la dimensione.

## Tieni compatte le risposte {#keep-responses-compact}

I risultati dei tool sono un costo per ogni messaggio, e si accumulano in una
sessione lunga.

- **Formato di risposta.** `compact` è un formato testuale ottimizzato per i
  token ed è il predefinito ovunque tranne nell'API REST, che usa `json` come
  predefinito: più facile da analizzare per gli script, ma più grande. Tieni
  `compact` per le conversazioni normali. Vedi
  [`--format`](/guide/npx-cli#flags) e
  l'[opzione di formato](/guide/rest-api#response-format-format-json-default)
  dell'API REST.
- **Leggi solo quello che ti serve.** I tool di lettura accettano una lista
  `include`. Leggere una traccia senza `notes` o `devices` è enormemente più
  piccolo di `include: ["*"]`. Chiedi una traccia o una clip specifica invece
  dell'intero Live Set quando sai dove stai andando.

## Tieni d'occhio contesto e memoria {#watch-your-context-and-memory}

[Il contesto del progetto, il contesto globale e la memoria](/guide/context)
vengono inviati a ogni conversazione, quindi sono un costo fisso come le skill.
L'editor del contesto mostra il numero di caratteri e di token di ciascuno, il
che aiuta quando un contesto globale scritto mesi fa è cresciuto senza che te ne
accorgessi. Limitali a ciò che cambia il comportamento dell'AI.

## Come misurare {#how-to-measure}

- **[Scheda Skills](/guide/context#skills) → Preview** nell'interfaccia di chat
  compone il documento esatto delle skill per qualsiasi notazione e dimensione
  di modello, con le tue modifiche e il tuo set di tool applicati, e ne indica
  la dimensione in caratteri e in token stimati. Una ★ segna la combinazione
  usata dalle tue impostazioni attuali.
- **Show message token usage** nelle [Preferences](/guide/chat-ui#preferences)
  mostra i token di input, di output e di ragionamento sotto ogni risposta. Vedi
  [Uso dei token](/guide/chat-ui#token-usage).
- **`npx producer-pal@latest --list-tools`** conferma quali tool riceve davvero
  un client. Vedi [il riferimento della CLI](/guide/npx-cli#list-tools).
