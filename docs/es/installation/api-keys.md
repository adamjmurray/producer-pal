---
description:
  Usa una clave de API de Gemini, OpenAI, Anthropic o Mistral con Ableton Live.
  Consigue una clave, añádela a la interfaz de chat integrada de Producer Pal y
  paga por lo que uses.
sourceHash: "7667bda5b27a19db"
---

# Claves de API {#api-keys}

Usa una clave directamente de una empresa de IA. Una clave de API es un código
parecido a una contraseña que permite a Producer Pal usar tu cuenta, y la
empresa te cobra por lo que uses (consulta
[Costes y resultados de la IA](/support#ai-costs-and-results)). ¿Quieres modelos
de todas las empresas en una sola cuenta? Mejor
[usa un router de IA](./ai-routers).

## Lo que necesitas {#what-you-need}

<!--@include: ../_partials/live-requirement.md-->

## 1. Instala el dispositivo Max for Live {#_1-install-the-max-for-live-device}

<!--@include: ../_partials/device-steps.md-->

## 2. Consigue una clave de API {#_2-get-an-api-key}

Elige una empresa:

### Gemini {#gemini}

El uso gratuito que ofrezca Google no te durará mucho en una sesión real. Para
un uso habitual, accede a Gemini a través de un [router de IA](./ai-routers) o
usa [Google Antigravity](./antigravity) con una suscripción de Google AI.

1. [Consigue una clave de API de Gemini](https://aistudio.google.com/apikey)
   (inicia sesión con tu cuenta de Google y haz clic en "Create API Key")
2. Ajustes para el paso 3:
   - Provider: **Google**
   - Model: `gemini-4-neon`

### OpenAI {#openai}

Necesitas una [cuenta de desarrollador de OpenAI](https://platform.openai.com)
con saldo cargado. Una suscripción de ChatGPT no cubre esto. Si prefieres un
precio mensual fijo, usa la [ChatGPT App](./chatgpt-app) o la
[aplicación web de ChatGPT](./chatgpt-web).

1. [Consigue una clave de API de OpenAI](https://platform.openai.com/api-keys)
2. Ajustes para el paso 3:
   - Provider: **OpenAI**
   - Model: p. ej., `gpt-6.2-sol`

### Anthropic {#anthropic}

Modelos Claude, directamente. Consulta
[Usar Claude con Producer Pal](./choose-claude) para conocer las otras formas de
usar Claude.

1. [Consigue una clave de API de Anthropic](https://console.anthropic.com/settings/keys)
2. Ajustes para el paso 3:
   - Provider: **Anthropic**
   - Model: p. ej., `claude-sonnet-5-6`

### Mistral {#mistral}

Modelos de IA hechos en Francia.

1. [Consigue una clave de API de Mistral](https://console.mistral.ai/home?workspace_dialog=apiKeys)
2. Ajustes para el paso 3:
   - Provider: **Mistral**
   - Model: p. ej., `mistral-5-flash`

### Otros servicios {#custom-providers}

Para usuarios avanzados: cualquier servicio que funcione como el de OpenAI.
Busca la dirección del servicio ("URL") en su documentación. Ajustes para el
paso 3:

- Provider: **Custom (OpenAI-compatible)**
- URL: la dirección del servicio, p. ej. `https://api.groq.com/openai/v1` para
  Groq
- Model: el nombre del modelo, p. ej. `llama-3.3-70b-versatile`

Un servidor de modelos en este ordenador (una URL que empiece por
`http://localhost` o `http://127.0.0.1`) también funciona, aunque bloquee las
conexiones desde páginas web. Producer Pal reenvía las solicitudes, pero solo
para una interfaz de chat abierta en este ordenador.

## 3. Conecta {#_3-connect}

<!--@include: ../_partials/chat-ui-connect.md-->

<!--@include: ../_partials/online-ai-notes.md-->

<!--@include: ../_partials/check-it-works.md-->

## Solución de problemas {#troubleshooting}

Si no funciona, consulta la
[Guía de solución de problemas](/support/troubleshooting).
