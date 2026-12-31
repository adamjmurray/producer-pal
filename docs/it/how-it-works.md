---
title: Come funziona
description:
  Come Producer Pal esegue un server Node.js e controlla Ableton Live tramite la
  Live API dentro un solo dispositivo Max for Live, e cosa aggiunge alla Live
  API.
sourceHash: "e20c58ef99300016"
---

# Come funziona {#how-it-works}

Dall'esterno, Producer Pal è un dispositivo che trascini su una traccia. Sotto,
esegue insieme un **server Node.js completo** e il **controllo in tempo reale di
Ableton Live**, dentro quell'unico dispositivo Max for Live.

- **[Dentro Ableton Live](/how-it-works/running-inside-live)**: il quadro
  generale. Un runtime Node.js moderno e l'API completa di Live, fusi in un solo
  dispositivo, e perché un assistente musicale AI ha bisogno di entrambi.

- **[Il ponte: JSON sui cavi di patch](/how-it-works/the-bridge)**: come il
  server Node.js e il motore della Live API comunicano tra loro, compreso lo
  schema di suddivisione in blocchi per i messaggi troppo grandi e il modo in
  cui gli avvisi vengono raccolti sulla via del ritorno.

- **[Più di un wrapper della Live API](/how-it-works/more-than-a-wrapper)**: le
  rifiniture che danno all'AI un'interfaccia utilizzabile e gli espedienti che
  aggiungono funzioni che la Live API non offre affatto, compresa una proprietà
  che Live non ha mai documentato.

- **[Perché non un'estensione di Ableton?](/how-it-works/why-not-an-extension)**:
  il confronto con l'Extensions SDK di Ableton, e cosa Producer Pal sa fare oggi
  che un'estensione non può fare.
