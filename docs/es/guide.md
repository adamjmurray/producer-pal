---
title: Primeros pasos
description:
  Empieza con Producer Pal, el servidor MCP para Ableton para la producción
  musical con IA en Ableton Live. Guía rápida para instalar y conectar tu IA.
sourceHash: "fa607f9628874360"
---

# Primeros pasos {#getting-started}

Producer Pal es un servidor MCP para Ableton, una [API REST](/guide/rest-api) y
una [Agent Skill](/guide/skills) portátil. Tres formas de acceder al mismo
dispositivo Max for Live.

## Instalación {#installation}

Para ver las instrucciones de instalación detalladas para tu plataforma de IA,
consulta la [Guía de instalación](/installation).

Tres formas de conseguir una IA:

- **[Tu suscripción de IA](/installation#option-1-use-your-subscription)** - ¿Ya
  pagas Claude, ChatGPT, Gemini o Mistral? Usa su app de escritorio o su
  [agente de programación de línea de comandos](/installation#command-line). El
  uso cuenta para los límites de tu plan
- **[Claves de API de pago por uso](/installation#option-2-use-api-keys)** -
  Prueba casi cualquier modelo de IA en la interfaz de chat integrada, a través
  de un router de IA como OpenRouter o con tu propia clave de API
- **[Un modelo local](/installation#option-3-use-a-local-model)** - Gratis y sin
  conexión con Unsloth, Ollama o Bionic / LM Studio, en un ordenador potente

Para esto no necesitas IA:

- **[Agent Skill](/guide/skills)** - Copia una carpeta en Claude Code, Codex CLI
  o Antigravity CLI, sin configurar MCP
- **[API REST](/guide/rest-api)** - Controla Live con scripts mediante HTTP
  simple, sin IA

¿Ya tienes un cliente compatible con MCP? Conéctate con `npx producer-pal`
([configuración](/installation/other-mcp),
[referencia de la CLI](/guide/npx-cli))

## Inicio rápido {#quick-start}

Después de la instalación:

1. Abre Ableton Live con tu proyecto
2. Carga el dispositivo Producer Pal de Max for Live en una pista MIDI
   ([descargar la última versión](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd))
3. Instala el [Remote Script](/guide/remote-script): haz clic en **Finish
   installation…** en el dispositivo para abrir la pestaña Installation de la
   interfaz de chat, haz clic ahí en **Install**, reinicia Live y luego elige
   **Producer Pal** como **Superficie de control** en **Configuración → Link,
   Tempo & MIDI**. Se recomienda para todos. Añade automatización de clips,
   deshacer y rehacer, y carga de plug-ins.
4. Conéctate a Producer Pal en tu interfaz de IA
5. Di "conéctate a Ableton"
6. Prueba un comando sencillo:
   - "¿Qué hay en mi proyecto?"
   - "Crea una nueva pista MIDI llamada Bajo"
   - "Cambia el tempo a 108 BPM"

¿Usas la [Agent Skill](/guide/skills)? Su arranque se encarga de los pasos 4
y 5. ¿Usas la [API REST](/guide/rest-api) directamente? Nada se conecta por ti,
así que llama primero a `ppal-connect` cuando haya un modelo de por medio, ya
que es lo que devuelve las skills y el [contexto](/guide/context). Un script
simple puede llamar a las demás herramientas directamente.

## Interfaz de usuario {#user-interface}

- [Interfaz del dispositivo](/guide/device) - Las pestañas y los ajustes del
  dispositivo Max for Live
- [Interfaz de chat](/guide/chat-ui) - La interfaz de chat integrada que se abre
  en el navegador web
- [Contexto y memoria](/guide/context) - Enseña a la IA sobre tu proyecto y tus
  preferencias, y mira lo que recuerda de ti

## Próximos pasos {#next-steps}

- Consulta los [ejemplos de uso](/features/examples) para ver ejemplos
  detallados y consejos
- Explora la [lista de funciones](/features) para ver todo lo que Producer Pal
  puede hacer
- Reduce lo que cuesta cada conversación con
  [Optimizar coste y contexto](/guide/optimizing)
- Mira los [vídeos de demostración](/#demos) y los
  [tutoriales en vídeo](https://www.youtube.com/playlist?list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX)
- Mira lo que viene en la [hoja de ruta](/roadmap)

## ¿Necesitas ayuda? {#need-help}

- Visita la [página de soporte](/support) para obtener ayuda, informar de
  errores y más
