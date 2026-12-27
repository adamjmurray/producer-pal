---
description:
  Usa los modelos GPT de OpenAI con Ableton Live y Producer Pal. Compara ChatGPT
  App, Codex CLI, claves de API en la interfaz de chat integrada y ChatGPT Web.
sourceHash: "8b0aa36a2b3c5f0a"
---

# Usar OpenAI con Producer Pal {#using-openai-with-producer-pal}

Los modelos de OpenAI funcionan con Producer Pal de varias formas. Para un uso
habitual se recomienda una suscripción a ChatGPT Plus o créditos de API.

## Opciones {#options}

| Opción                                          | Ideal para              | Inconvenientes                                                                |
| ----------------------------------------------- | ----------------------- | ----------------------------------------------------------------------------- |
| [ChatGPT App](./chatgpt-app)                    | La mayoría de usuarios  | Configuración sencilla.                                                       |
| [Codex CLI](./codex-cli)                        | Desarrolladores         | Funciona en la terminal, bueno para scripts.                                  |
| [Interfaz de chat integrada](./api-keys#openai) | Acceso directo a la API | Requiere clave de API, pago por uso.                                          |
| [ChatGPT Web](./chatgpt-web)                    | Solo navegador          | No recomendado: necesita un [túnel web](./remote-access#web-tunnels) público. |

Codex CLI también puede usar la [Agent Skill](/guide/skills) portátil en lugar
de MCP.

## Recomendación {#recommendation}

**[ChatGPT App](./chatgpt-app)** (antes la app Codex) para la configuración más
sencilla. **[Interfaz de chat integrada](./api-keys#openai)** si prefieres pagar
la API por uso.

## Notas sobre los modelos {#model-notes}

- GPT-6.1 Terra, recomendado por defecto
- También disponibles: GPT-6.2 Sol, GPT-6.3 Astra, GPT-6 Luna
