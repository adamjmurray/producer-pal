---
description:
  Usa una chiave API Gemini, OpenAI, Anthropic o Mistral con Ableton Live.
  Ottienila, aggiungila all'interfaccia di chat integrata di Producer Pal e paga
  ciò che usi.
sourceHash: "804af0f1afc83ded"
---

# Chiavi API {#api-keys}

Usa una chiave che arriva direttamente da un provider di AI. Una chiave API è un
codice simile a una password che permette a Producer Pal di usare il tuo
account, e il provider ti fa pagare ciò che usi (vedi
[Costi e risultati dell'AI](/support#ai-costs-and-results)). Vuoi i modelli di
tutti i provider in un solo account? [Usa invece un router AI](./ai-routers).

## Cosa ti serve {#what-you-need}

<!--@include: ../_partials/live-requirement.md-->

## 1. Installa il dispositivo Max for Live {#_1-install-the-max-for-live-device}

<!--@include: ../_partials/device-steps.md-->

## 2. Ottieni una chiave API {#_2-get-an-api-key}

Scegli un provider:

### Gemini {#gemini}

L'eventuale uso gratuito offerto da Google non dura a lungo in una vera
sessione. Per un uso regolare, accedi a Gemini tramite un
[router AI](./ai-routers), oppure usa [Google Antigravity](./antigravity) con un
abbonamento a Google AI.

1. [Ottieni una chiave API Gemini](https://aistudio.google.com/apikey) (accedi
   con il tuo account Google, poi clicca su "Create API Key")
2. Impostazioni da usare al passo 3:
   - Provider: **Google**
   - Model: `gemini-4-neon`

### OpenAI {#openai}

Ti serve un [account sviluppatore OpenAI](https://platform.openai.com) con del
credito caricato. Un abbonamento a ChatGPT non lo copre. Per un prezzo mensile
fisso, usa invece la [app ChatGPT](./chatgpt-app) o la
[app web di ChatGPT](./chatgpt-web).

1. [Ottieni una chiave API OpenAI](https://platform.openai.com/api-keys)
2. Impostazioni da usare al passo 3:
   - Provider: **OpenAI**
   - Model: ad es. `gpt-6.2-sol`

### Anthropic {#anthropic}

I modelli Claude, direttamente. Vedi
[Usare Claude con Producer Pal](./choose-claude) per gli altri modi di usare
Claude.

1. [Ottieni una chiave API Anthropic](https://console.anthropic.com/settings/keys)
2. Impostazioni da usare al passo 3:
   - Provider: **Anthropic**
   - Model: ad es. `claude-sonnet-5-6`

### Mistral {#mistral}

Modelli di AI fatti in Francia.

1. [Ottieni una chiave API Mistral](https://console.mistral.ai/home?workspace_dialog=apiKeys)
2. Impostazioni da usare al passo 3:
   - Provider: **Mistral**
   - Model: ad es. `mistral-5-flash`

### Altri servizi {#custom-providers}

Per utenti esperti: qualsiasi servizio che funziona come quello di OpenAI. Trova
l'indirizzo del servizio ("URL") nella sua documentazione. Impostazioni da usare
al passo 3:

- Provider: **Custom (OpenAI-compatible)**
- URL: l'indirizzo del servizio, ad es. `https://api.groq.com/openai/v1` per
  Groq
- Model: il nome del modello, ad es. `llama-3.3-70b-versatile`

Funziona anche un server di modelli su questo computer (un URL che inizia con
`http://localhost` o `http://127.0.0.1`), anche se impedisce alle pagine web di
connettersi. Producer Pal inoltra le richieste, ma solo per un'interfaccia di
chat aperta su questo computer.

## 3. Connettiti {#_3-connect}

<!--@include: ../_partials/chat-ui-connect.md-->

<!--@include: ../_partials/online-ai-notes.md-->

<!--@include: ../_partials/check-it-works.md-->

## Risoluzione dei problemi {#troubleshooting}

Se non funziona, consulta la
[guida alla risoluzione dei problemi](/support/troubleshooting).
