---
description:
  Usa Mistral AI con Ableton Live a través de Producer Pal. Compara la interfaz
  de chat integrada, la app de escritorio Mistral Vibe, Mistral Vibe CLI y
  Mistral Vibe Web.
sourceHash: "0a8c2c9f31836088"
---

# Usar Mistral con Producer Pal {#using-mistral-with-producer-pal}

Los modelos de Mistral AI funcionan con Producer Pal a través de la interfaz de
chat integrada, la app de escritorio Mistral Vibe, Mistral Vibe CLI o Mistral
Vibe en la web.

## Opciones {#options}

| Opción                                           | Ideal para                     | Ventajas y desventajas                                                                   |
| ------------------------------------------------ | ------------------------------ | ---------------------------------------------------------------------------------------- |
| [Interfaz de chat integrada](./api-keys#mistral) | La mayoría de usuarios         | Requiere clave de API, integración nativa.                                               |
| [Mistral Vibe](./mistral-vibe)                   | Fans de las apps de escritorio | Solo la pestaña Code. Los servidores MCP se añaden editando un archivo de configuración. |
| [Mistral Vibe CLI](./mistral-vibe-cli)           | Desarrolladores                | Agente de línea de comandos de código abierto que funciona en el terminal.               |
| [Mistral Vibe Web](./mistral-vibe-web)           | Solo navegador                 | No recomendado: necesita un [túnel web](./remote-access#web-tunnels) público.            |

## Recomendación {#recommendation}

La **interfaz de chat integrada** con una clave de API de Mistral es lo más
fácil. **Mistral Vibe** es ideal para quien tenga una suscripción a Mistral y
quiera una app de escritorio, y **Mistral Vibe CLI** es mejor para
desarrolladores que prefieren trabajar en el terminal. **Mistral Vibe Web**
también funciona, pero necesita un túnel web, lo que expone Live en internet.
