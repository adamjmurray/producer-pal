---
title: Migliora una traduzione
description:
  Hai trovato un errore in una pagina tradotta di Producer Pal? Correggilo nel
  tuo browser web, o segnalacelo senza un account GitHub.
sourceHash: "5f2b5f18d52d5016"
---

# Migliora una traduzione {#improve-a-translation}

Le pagine in tedesco, spagnolo, francese, italiano e giapponese sono tradotte
automaticamente. Se qualcosa non suona bene, correggilo. Ogni correzione aiuta,
anche di una sola parola.

Non vuoi usare GitHub? [Segnalacelo in altro modo](#without-github).

## Modifica la pagina {#edit-the-page}

Ti servono un browser web e un account GitHub gratuito. I pulsanti di GitHub
sono in inglese, quindi anche qui i loro nomi sono in inglese.

1. In fondo alla pagina tradotta, clicca su **Modifica questa pagina**.
2. Accedi a GitHub. La prima volta, clicca anche su **Fork this repository**,
   che crea una tua copia da modificare.
3. Correggi il testo.
4. Clicca su **Commit changes...**, poi su **Propose changes**.
5. Clicca su **Create pull request**. Il campo della descrizione contiene
   domande per gli sviluppatori: ignorale, o sostituiscile con una nota. Poi
   clicca di nuovo su **Create pull request**.

Ora la tua correzione è una pull request: un suggerimento che possiamo esaminare
e aggiungere al sito. Della formattazione e dei controlli ci occupiamo noi.

Se non trovi la frase nel file, vuol dire che è condivisa da più pagine.
[Dicci](#without-github) dove l'hai vista.

## Trova i file {#find-the-files}

La homepage e il README non hanno un link di modifica. Apri qui i loro file, e
clicca sulla matita per modificarne uno. La homepage è `index.md` tra le pagine
del sito.

- **Tedesco**:
  [pagine del sito](https://github.com/adamjmurray/producer-pal/tree/dev/docs/de),
  [README](https://github.com/adamjmurray/producer-pal/blob/dev/readme/README.de.md),
  [glossario](https://github.com/adamjmurray/producer-pal/blob/dev/docs/.vitepress/localization/de/glossary.md)
- **Spagnolo**:
  [pagine del sito](https://github.com/adamjmurray/producer-pal/tree/dev/docs/es),
  [README](https://github.com/adamjmurray/producer-pal/blob/dev/readme/README.es.md),
  [glossario](https://github.com/adamjmurray/producer-pal/blob/dev/docs/.vitepress/localization/es/glossary.md)
- **Francese**:
  [pagine del sito](https://github.com/adamjmurray/producer-pal/tree/dev/docs/fr),
  [README](https://github.com/adamjmurray/producer-pal/blob/dev/readme/README.fr.md),
  [glossario](https://github.com/adamjmurray/producer-pal/blob/dev/docs/.vitepress/localization/fr/glossary.md)
- **Italiano**:
  [pagine del sito](https://github.com/adamjmurray/producer-pal/tree/dev/docs/it),
  [README](https://github.com/adamjmurray/producer-pal/blob/dev/readme/README.it.md),
  [glossario](https://github.com/adamjmurray/producer-pal/blob/dev/docs/.vitepress/localization/it/glossary.md)
- **Giapponese**:
  [pagine del sito](https://github.com/adamjmurray/producer-pal/tree/dev/docs/ja),
  [README](https://github.com/adamjmurray/producer-pal/blob/dev/readme/README.ja.md),
  [glossario](https://github.com/adamjmurray/producer-pal/blob/dev/docs/.vitepress/localization/ja/glossary.md)

Il glossario indica come tradurre i termini musicali, le etichette di Live e i
nostri termini. Il file da modificare dipende dall'errore:

- **Una frase suona male**: modifica la pagina.
- **Una parola è sbagliata ovunque**: cambia la sua riga nel glossario, o
  aggiungine una. Oppure correggi una pagina e scrivi nella pull request che la
  correzione vale ovunque.
- **Lo stile è sbagliato**, ad esempio come ci rivolgiamo al lettore: scrivilo
  nella pull request.

## Prima di modificare {#before-you-edit}

- **Di' quello che dice l'inglese.** Se una traduzione aggiunge o toglie
  qualcosa, il prossimo aggiornamento lo annulla. Se è sbagliato l'inglese,
  diccelo.
- **Cambia solo il testo.** Lascia come sono la riga `sourceHash`, il codice, le
  destinazioni dei link, i tag HTML e il `{#...}` dopo un titolo.
- **Usa le etichette di Live.** Chiama un menu o un'impostazione come lo mostra
  Live nella tua lingua.

## Senza GitHub {#without-github}

Mandaci l'indirizzo della pagina, il testo sbagliato e la tua correzione:

- [Discord](https://discord.gg/rmU3DSzgwH)
- [Modulo di feedback](https://forms.gle/YTrnUJQTBrrdwNiu5)
- [Email](mailto:adam@adammurray.link)
