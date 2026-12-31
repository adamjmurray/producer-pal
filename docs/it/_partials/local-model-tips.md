---
sourceHash: "fb488b4dc1e13230"
---

- **Imposta la lunghezza del contesto** nelle impostazioni del modello. È quanto
  l'AI riesce a tenere a mente in una volta. Un valore più alto richiede più
  memoria e va più lento:
  - **Con Small model mode**, per computer più vecchi o meno potenti: **16k
    (16000)**. La connessione usa circa 6k con il set di tool ridotto, o 10k con
    tutti i tool, e ogni richiesta circa 3k-5k in più. Avvia una nuova chat ogni
    poche richieste. 12k è il minimo che funziona.
  - **Senza Small model mode**, per un computer potente: **48k o più**. La sola
    connessione usa circa 31k.
- **Bionic / LM Studio: imposta Context Overflow su Stop at Limit** se chatti
  nell'interfaccia di chat di Producer Pal. Di default, quando il contesto è
  pieno viene scartata in silenzio la parte centrale della conversazione, a
  volte anche la tua ultima richiesta, e l'AI perde il filo o ricomincia da
  capo. Con Stop at Limit ricevi invece un errore: clicca su 🗜 accanto
  all'errore per compattare la conversazione e continuare, oppure aumenta la
  lunghezza del contesto e riprova. Si imposta per ogni modello:
  - **Bionic**: Settings &rarr; Library, passa il puntatore sul modello, clicca
    sul suo ingranaggio e guarda sotto **Generation**.
  - **LM Studio**: Library, seleziona il modello, poi la scheda **Inference**.
- **Resta sul semplice:** parti da un Live Set vuoto e da materiale breve, come
  clip MIDI di 4 battute o meno. Ai modelli piccoli viene detto di cancellare e
  ricominciare invece di fare modifiche (a parte semplici aggiunte).
- **Quando qualcosa va storto, torna indietro.** Elimina gli ultimi messaggi o
  modifica il tuo ultimo messaggio e riprova, invece di cercare di correggere
  l'AI.
- **Chiudi le app che non ti servono** così il modello ha a disposizione più
  risorse del computer.
