---
description:
  Usa Mistral AI con Ableton Live tramite Producer Pal. Confronta l'interfaccia
  di chat integrata, l'app desktop Mistral Vibe, Mistral Vibe CLI e Mistral Vibe
  Web.
sourceHash: "66ffaab7ddfe3f2c"
---

# Usare Mistral con Producer Pal {#using-mistral-with-producer-pal}

I modelli di Mistral AI funzionano con Producer Pal tramite l'interfaccia di
chat integrata, l'app desktop Mistral Vibe, Mistral Vibe CLI o Mistral Vibe sul
web.

## Opzioni {#options}

| Opzione                                             | Ideale per                    | Compromessi                                                                               |
| --------------------------------------------------- | ----------------------------- | ----------------------------------------------------------------------------------------- |
| [Interfaccia di chat integrata](./api-keys#mistral) | La maggior parte degli utenti | Richiede una chiave API, integrazione nativa.                                             |
| [Mistral Vibe](./mistral-vibe)                      | Chi ama le app desktop        | Solo nella scheda Code. I server MCP si aggiungono modificando un file di configurazione. |
| [Mistral Vibe CLI](./mistral-vibe-cli)              | Sviluppatori                  | Agente da riga di comando open source, basato sul terminale.                              |
| [Mistral Vibe Web](./mistral-vibe-web)              | Solo browser web              | Sconsigliato: richiede un [tunnel web](./remote-access#web-tunnels) pubblico.             |

## Consiglio {#recommendation}

L'**interfaccia di chat integrata** con una chiave API di Mistral è la soluzione
più semplice. **Mistral Vibe** è adatto a chi ha un abbonamento Mistral e vuole
un'app desktop, mentre **Mistral Vibe CLI** è più indicato per gli sviluppatori
che preferiscono lavorare nel terminale. Anche **Mistral Vibe Web** funziona, ma
richiede un tunnel web, che rende Live raggiungibile da internet pubblico.
