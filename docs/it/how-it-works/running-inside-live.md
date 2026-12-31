---
title: Come funziona Producer Pal dentro Ableton Live
description:
  Come Producer Pal esegue un server Node.js completo in Ableton Live con Max
  for Live, collegato alla Live API per controllare il tuo Live Set in tempo
  reale.
sourceHash: "b1f80242b3c335f0"
---

# Come funziona Producer Pal dentro Ableton Live {#how-producer-pal-runs-inside-ableton-live}

Il nuovo **Extensions SDK** di Ableton non è l'unico modo moderno per eseguire
JavaScript dentro Live. Producer Pal esegue già un server JavaScript completo
dentro Live, con controllo in tempo reale del tuo Live Set, tramite Max for
Live. È anche per questo che può fare
[cose che un'estensione non può ancora fare](/how-it-works/why-not-an-extension).

## Due motori, due metà del lavoro {#two-engines-two-halves-of-the-job}

Max for Live è incluso in Live da più di dieci anni. Al suo interno ci sono due
motori JavaScript molto diversi, e ognuno ha qualcosa che manca all'altro:

- **Il motore della Live API.** È la parte che può davvero _toccare_ il tuo Live
  Set: avviare e fermare la riproduzione, lanciare clip e scene, leggere e
  scrivere quasi ogni proprietà di qualsiasi traccia, clip o dispositivo, e
  riferirsi a ogni oggetto con un **ID stabile** che lo segue anche quando
  sposti le cose. Funziona in tempo reale ed è molto più profondo
  dell'Extensions SDK, anche se non tutte le operazioni sono possibili (vedi
  [Più di un wrapper](/how-it-works/more-than-a-wrapper) per i casi limite).
  Quello che _non_ può fare è eseguire un server moderno, installare librerie o
  parlare con un'AI su internet.

- **Un runtime Node.js moderno.** È **Node.js** completo che gira dentro Live:
  veri server web, l'intero ecosistema di librerie **npm**, accesso alla rete,
  tutto quanto. È il "vero JavaScript" che molti pensano possa offrire solo
  un'estensione. Quello che _non_ può fare, da solo, è arrivare al tuo Live Set:
  non ha accesso diretto alla Live API.

Nessuno dei due basta da solo.

## Il ponte {#the-bridge}

Il cuore di Producer Pal è un **ponte che fa funzionare questi due motori come
uno solo**, dentro un unico dispositivo Max for Live:

<!-- prettier-ignore -->
<div style="max-width: 560px; margin: 1.5rem auto;">
  <svg viewBox="0 0 600 400" width="100%" role="img" aria-labelledby="bridge-title bridge-desc" xmlns="http://www.w3.org/2000/svg" style="font-family: var(--vp-font-family-base);">
    <title id="bridge-title">Come Producer Pal collega un'AI ad Ableton Live</title>
    <desc id="bridge-desc">Un'AI si collega tramite il Model Context Protocol al dispositivo Producer Pal, che contiene un server Node.js collegato alla Live API, che controlla il tuo Live Set di Ableton Live.</desc>
    <defs>
      <marker id="bd-arrow" markerWidth="9" markerHeight="9" refX="6" refY="3" orient="auto" markerUnits="strokeWidth">
        <path d="M0,0 L7,3 L0,6 Z" style="fill: var(--vp-c-text-2);" />
      </marker>
    </defs>
    <text x="300" y="24" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 15px; font-weight: 600;">AI: Claude, Gemini, ChatGPT, modelli locali…</text>
    <line x1="300" y1="36" x2="300" y2="92" style="stroke: var(--vp-c-text-2); stroke-width: 1.5;" marker-end="url(#bd-arrow)" />
    <text x="312" y="68" text-anchor="start" style="fill: var(--vp-c-text-2); font-size: 13px; font-style: italic;">Model Context Protocol</text>
    <rect x="40" y="100" width="520" height="180" rx="12" style="fill: var(--vp-c-bg-soft); stroke: var(--vp-c-brand-1); stroke-width: 2;" />
    <text x="300" y="128" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 15px; font-weight: 600;">dispositivo Producer Pal</text>
    <rect x="72" y="152" width="156" height="92" rx="8" style="fill: var(--vp-c-bg); stroke: var(--vp-c-divider); stroke-width: 1.5;" />
    <text x="150" y="190" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 14px;">server Node.js</text>
    <text x="150" y="212" text-anchor="middle" style="fill: var(--vp-c-text-2); font-size: 12px;">npm · rete</text>
    <rect x="258" y="152" width="84" height="92" rx="8" style="fill: var(--vp-c-bg); stroke: var(--vp-c-divider); stroke-width: 1.5;" />
    <text x="300" y="203" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 14px;">ponte</text>
    <rect x="372" y="152" width="156" height="92" rx="8" style="fill: var(--vp-c-bg); stroke: var(--vp-c-divider); stroke-width: 1.5;" />
    <text x="450" y="190" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 14px;">Live API</text>
    <text x="450" y="212" text-anchor="middle" style="fill: var(--vp-c-text-2); font-size: 12px;">controllo completo</text>
    <text x="243" y="205" text-anchor="middle" style="fill: var(--vp-c-text-2); font-size: 20px;">⇄</text>
    <text x="357" y="205" text-anchor="middle" style="fill: var(--vp-c-text-2); font-size: 20px;">⇄</text>
    <line x1="300" y1="280" x2="300" y2="336" style="stroke: var(--vp-c-text-2); stroke-width: 1.5;" marker-end="url(#bd-arrow)" />
    <rect x="176" y="346" width="248" height="42" rx="8" style="fill: var(--vp-c-bg-soft); stroke: var(--vp-c-divider); stroke-width: 1.5;" />
    <text x="300" y="372" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 15px; font-weight: 600;">Il tuo Live Set di Ableton</text>
  </svg>
</div>

L'AI si collega al server Node.js. Quando chiede, per esempio, _"aggiungi una
linea di basso di quattro battute e riproducila"_, il server passa il lavoro
attraverso il ponte al motore della Live API, che lo esegue nel tuo Live Set in
tempo reale e poi riferisce il risultato.

Far comunicare i due motori in modo affidabile è la parte delicata, ed è per
questo che questo approccio si vede di rado. Per sapere come il ponte sposta
davvero i dati (JSON inviato sui cavi di patch di Max, diviso in blocchi per
superare un limite di lunghezza), vedi
[Il ponte: JSON sui cavi di patch](/how-it-works/the-bridge).

## Un solo dispositivo per il nucleo {#one-device-for-the-core}

Il nucleo vive in un unico dispositivo Max for Live. Trascinalo su una traccia e
con lui parte tutto il ponte: server, accesso alla Live API e il resto. Nessun
processo separato da avviare, nessuna estensione da gestire insieme a un
dispositivo di supporto.

Accanto c'è una piccola aggiunta: il [Remote Script](/guide/remote-script), una
superficie di controllo di Live che fa ciò che Max for Live da solo non può
fare, come l'automazione delle clip, il caricamento dei plug-in e
l'annullamento. Il pulsante **Finish installation…** del dispositivo apre la
scheda che lo installa. Poi riavvia Live e scegli Producer Pal come Superficie
di Controllo.
