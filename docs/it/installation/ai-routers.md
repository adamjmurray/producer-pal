---
description:
  "Usa Claude, Gemini, GPT e altri in Ableton Live con un solo account.
  Configura OpenRouter o Vercel AI Gateway nell'interfaccia di chat integrata di
  Producer Pal."
sourceHash: "c118654a97032914"
---

# Router AI {#ai-routers}

Con un solo account hai i modelli AI di tutte le grandi aziende: Claude, Gemini,
GPT e altri. Aggiungi un po' di credito, poi cambia modello quando vuoi. Non sai
quale router scegliere? Usa OpenRouter.

Il router ti fa pagare quello che usi (vedi
[Costi e risultati dell'AI](/support#ai-costs-and-results)). Molti router
offrono anche modelli gratuiti, ma i loro limiti di utilizzo sono stretti:
aspettati lunghe attese tra una risposta e l'altra, il che rende Producer Pal
lento da usare.

## Cosa ti serve {#what-you-need}

<!--@include: ../_partials/live-requirement.md-->

## 1. Installa il dispositivo Max for Live {#_1-install-the-max-for-live-device}

<!--@include: ../_partials/device-steps.md-->

## 2. Ottieni una chiave API {#_2-get-an-api-key}

Una chiave API è un codice simile a una password che permette a Producer Pal di
usare il tuo account. Scegli un router:

### OpenRouter {#openrouter}

Un router AI con centinaia di modelli di tutte le grandi aziende di AI.

1. [Crea un account OpenRouter](https://openrouter.ai) e
   [aggiungi credito](https://openrouter.ai/settings/credits).
2. [Ottieni una chiave API OpenRouter](https://openrouter.ai/settings/keys)
3. Impostazioni da usare al passo 3:
   - Provider: **OpenRouter**
   - Model: ad esempio `anthropic/claude-sonnet-5.6`, `google/gemini-4-neon`

### Vercel AI Gateway {#vercel-ai-gateway}

Il router AI di Vercel: centinaia di modelli di tutte le grandi aziende di AI,
ai prezzi di ciascuna azienda.

1. [Crea un account Vercel](https://vercel.com/signup).
2. [Aggiungi un metodo di pagamento](https://vercel.com/d?to=%2F%5Bteam%5D%2F%7E%2Fai%3Fmodal%3Dadd-credit-card).
   Il gateway non risponde a nessuna richiesta finché non hai registrato una
   carta.
3. Apri
   [Create API Key](https://vercel.com/d?to=%2F%5Bteam%5D%2F%7E%2Fai-gateway%2Fapi-keys%3FshowCreateKeyModal%3Dtrue&title=AI+Gateway+API+Keys),
   inserisci un nome e clicca su **Create API Key**. Copia subito la chiave:
   Vercel non te la mostrerà più.
4. Impostazioni da usare al passo 3:
   - Provider: **Vercel AI Gateway**
   - Model: ad esempio `anthropic/claude-sonnet-5.6`, `google/gemini-4-neon`

## 3. Connettiti {#_3-connect}

<!--@include: ../_partials/chat-ui-connect.md-->

<!--@include: ../_partials/online-ai-notes.md-->

<!--@include: ../_partials/check-it-works.md-->

## Risoluzione dei problemi {#troubleshooting}

Se non funziona, consulta la
[Guida alla risoluzione dei problemi](/support/troubleshooting).
