---
description:
  Ein Konto für Claude, Gemini, GPT und mehr in Ableton Live. Richte OpenRouter
  oder Vercel AI Gateway in der integrierten Chat-Oberfläche von Producer Pal
  ein.
sourceHash: "bfbec91e79a0df81"
---

# KI-Router {#ai-routers}

Mit einem Konto bekommst du KI-Modelle von allen großen Firmen: Claude, Gemini,
GPT und mehr. Lade etwas Guthaben auf und wechsle dann das Modell, wann immer du
willst. Du weißt nicht, welchen Router du nehmen sollst? Nimm OpenRouter.

Der Router berechnet, was du nutzt (siehe
[KI-Kosten und Ergebnisse](/support#ai-costs-and-results)). Viele Router bieten
auch kostenlose Modelle an, aber deren Rate-Limits sind knapp: Rechne mit langen
Wartezeiten zwischen den Antworten, wodurch Producer Pal langsam zu benutzen
ist.

## Was du brauchst {#what-you-need}

<!--@include: ../_partials/live-requirement.md-->

## 1. Max-for-Live-Gerät installieren {#_1-install-the-max-for-live-device}

<!--@include: ../_partials/device-steps.md-->

## 2. API-Schlüssel holen {#_2-get-an-api-key}

Ein API-Schlüssel ist ein passwortähnlicher Code, mit dem Producer Pal dein
Konto nutzen kann. Wähle einen Router:

### OpenRouter {#openrouter}

Ein KI-Router mit Hunderten von Modellen von allen großen KI-Firmen.

1. [Erstelle ein OpenRouter-Konto](https://openrouter.ai) und
   [lade Guthaben auf](https://openrouter.ai/settings/credits).
2. [Hol dir einen OpenRouter-API-Schlüssel](https://openrouter.ai/settings/keys)
3. Einstellungen für Schritt 3:
   - Provider: **OpenRouter**
   - Model: z. B. `anthropic/claude-sonnet-5.5`, `google/gemini-4-neon`

### Vercel AI Gateway {#vercel-ai-gateway}

Der KI-Router von Vercel: Hunderte von Modellen von allen großen KI-Firmen, zu
den Preisen der jeweiligen Firma.

1. [Erstelle ein Vercel-Konto](https://vercel.com/signup).
2. [Füge eine Zahlungsmethode hinzu](https://vercel.com/d?to=%2F%5Bteam%5D%2F%7E%2Fai%3Fmodal%3Dadd-credit-card).
   Das Gateway beantwortet keine Anfrage, solange keine Karte hinterlegt ist.
3. Öffne
   [Create API Key](https://vercel.com/d?to=%2F%5Bteam%5D%2F%7E%2Fai-gateway%2Fapi-keys%3FshowCreateKeyModal%3Dtrue&title=AI+Gateway+API+Keys),
   gib einen Namen ein und klicke auf **Create API Key**. Kopiere den Schlüssel
   sofort: Vercel zeigt ihn nicht noch einmal an.
4. Einstellungen für Schritt 3:
   - Provider: **Vercel AI Gateway**
   - Model: z. B. `anthropic/claude-sonnet-5.5`, `google/gemini-4-neon`

## 3. Verbinden {#_3-connect}

<!--@include: ../_partials/chat-ui-connect.md-->

<!--@include: ../_partials/online-ai-notes.md-->

<!--@include: ../_partials/check-it-works.md-->

## Fehlerbehebung {#troubleshooting}

Wenn es nicht funktioniert, sieh im
[Leitfaden zur Fehlerbehebung](/support/troubleshooting) nach.
