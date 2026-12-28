---
description:
  Usa Claude, Gemini, GPT y más en Ableton Live con una sola cuenta. Configura
  OpenRouter o Vercel AI Gateway en la interfaz de chat integrada de Producer
  Pal.
sourceHash: "421e61340ddbf2f8"
---

# Routers de IA {#ai-routers}

Con una sola cuenta tienes modelos de IA de todas las grandes empresas: Claude,
Gemini, GPT y más. Añade algo de saldo y cambia de modelo cuando quieras. ¿No
sabes qué router elegir? Usa OpenRouter.

El router cobra por lo que usas (consulta
[Costes y resultados de la IA](/support#ai-costs-and-results)). Muchos routers
también ofrecen modelos gratuitos, pero sus límites de uso son estrictos: espera
largas pausas entre respuestas, lo que hace que Producer Pal vaya lento.

## Lo que necesitas {#what-you-need}

<!--@include: ../_partials/live-requirement.md-->

## 1. Instala el dispositivo Max for Live {#_1-install-the-max-for-live-device}

<!--@include: ../_partials/device-steps.md-->

## 2. Consigue una clave de API {#_2-get-an-api-key}

Una clave de API es un código, parecido a una contraseña, que permite a Producer
Pal usar tu cuenta. Elige un router:

### OpenRouter {#openrouter}

Un router de IA con cientos de modelos de todas las grandes empresas de IA.

1. [Crea una cuenta de OpenRouter](https://openrouter.ai) y
   [añade créditos](https://openrouter.ai/settings/credits).
2. [Consigue una clave de API de OpenRouter](https://openrouter.ai/settings/keys)
3. Ajustes para el paso 3:
   - Provider: **OpenRouter**
   - Model: p. ej., `anthropic/claude-sonnet-5.5`, `google/gemini-4-neon`

### Vercel AI Gateway {#vercel-ai-gateway}

El router de IA de Vercel: cientos de modelos de todas las grandes empresas de
IA, a los precios de cada empresa.

1. [Crea una cuenta de Vercel](https://vercel.com/signup).
2. [Añade un método de pago](https://vercel.com/d?to=%2F%5Bteam%5D%2F%7E%2Fai%3Fmodal%3Dadd-credit-card).
   El gateway no responde a ninguna petición hasta que haya una tarjeta
   registrada.
3. Abre
   [Create API Key](https://vercel.com/d?to=%2F%5Bteam%5D%2F%7E%2Fai-gateway%2Fapi-keys%3FshowCreateKeyModal%3Dtrue&title=AI+Gateway+API+Keys),
   escribe un nombre y haz clic en **Create API Key**. Copia la clave en ese
   momento: Vercel no volverá a mostrarla.
4. Ajustes para el paso 3:
   - Provider: **Vercel AI Gateway**
   - Model: p. ej., `anthropic/claude-sonnet-5.5`, `google/gemini-4-neon`

## 3. Conéctate {#_3-connect}

<!--@include: ../_partials/chat-ui-connect.md-->

<!--@include: ../_partials/online-ai-notes.md-->

<!--@include: ../_partials/check-it-works.md-->

## Solución de problemas {#troubleshooting}

Si no funciona, consulta la
[guía de solución de problemas](/support/troubleshooting).
