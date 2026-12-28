---
description:
  Formas de usar Google Gemini con Ableton Live y Producer Pal. Compara la
  interfaz de chat integrada, Google Antigravity y Antigravity CLI, con consejos
  sobre modelos.
sourceHash: "fb8f8ccfaf45651f"
---

# Usar Gemini con Producer Pal {#using-gemini-with-producer-pal}

Los modelos Gemini de Google se integran bien con Producer Pal a través de
varias opciones.

## Opciones {#options}

| Opción                                          | Ideal para                     | Pros y contras                                                                      |
| ----------------------------------------------- | ------------------------------ | ----------------------------------------------------------------------------------- |
| [Interfaz de chat integrada](./api-keys#gemini) | Una primera prueba rápida      | Configuración sencilla. El uso habitual requiere facturación o un router de IA.     |
| [Google Antigravity](./antigravity)             | Fans de las apps de escritorio | La app de agentes de Google. Los servidores MCP se añaden editando un archivo JSON. |
| [Antigravity CLI](./antigravity-cli)            | Desarrolladores                | Funciona en la terminal. Una suscripción a Google AI aumenta los límites de la CLI. |

Antigravity CLI también puede usar la [Agent Skill](/guide/skills) portátil en
lugar de MCP.

## Recomendación {#recommendation}

**La interfaz de chat integrada con Gemini** es la forma más rápida de probarlo.
Consigue una [clave de API](https://aistudio.google.com/apikey) para empezar. El
uso gratuito que ofrezca Google no durará mucho en una sesión real, así que para
el uso habitual accede a Gemini a través de un
[router de IA](./ai-routers#openrouter).

## Notas sobre los modelos {#model-notes}

- Se recomienda Gemini 4 Neon
- Para el uso habitual:
  - [OpenRouter](./ai-routers#openrouter) con Gemini: la opción de pago más
    sencilla
  - [Google Antigravity](./antigravity) o [Antigravity CLI](./antigravity-cli)
    con una suscripción a Google AI: límites más altos sin configurar la
    facturación de la API
