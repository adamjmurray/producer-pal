---
description:
  "Come usare Google Gemini con Ableton Live e Producer Pal: interfaccia di chat
  integrata, Google Antigravity e Antigravity CLI a confronto, con consigli sui
  modelli."
sourceHash: "4cd8f22dcd8a3795"
---

# Usare Gemini con Producer Pal {#using-gemini-with-producer-pal}

I modelli Gemini di Google si integrano bene con Producer Pal in diversi modi.

## Opzioni {#options}

| Opzione                                            | Ideale per                    | Compromessi                                                                      |
| -------------------------------------------------- | ----------------------------- | -------------------------------------------------------------------------------- |
| [Interfaccia di chat integrata](./api-keys#gemini) | Una prima prova veloce        | Configurazione facile. Per l'uso regolare serve la fatturazione o un router AI.  |
| [Google Antigravity](./antigravity)                | Chi preferisce le app desktop | L'app per agenti di Google. I server MCP si aggiungono modificando un file JSON. |
| [Antigravity CLI](./antigravity-cli)               | Sviluppatori                  | Da terminale. Un abbonamento Google AI aumenta i limiti della CLI.               |

Antigravity CLI può usare anche l'[Agent Skill](/guide/skills) portabile al
posto di MCP.

## Consiglio {#recommendation}

**L'interfaccia di chat integrata con Gemini** è il modo più rapido per
provarlo. Per iniziare, ottieni una
[chiave API](https://aistudio.google.com/apikey). L'eventuale uso gratuito
offerto da Google non dura a lungo in una vera sessione, quindi per l'uso
regolare accedi a Gemini tramite un [router AI](./ai-routers#openrouter).

## Note sui modelli {#model-notes}

- Gemini 4 Neon consigliato
- Per l'uso regolare:
  - [OpenRouter](./ai-routers#openrouter) con Gemini - l'opzione a pagamento più
    semplice
  - [Google Antigravity](./antigravity) o [Antigravity CLI](./antigravity-cli)
    con un abbonamento Google AI - limiti più alti senza configurare la
    fatturazione delle API
