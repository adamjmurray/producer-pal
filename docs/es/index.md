---
layout: home
title: "Producer Pal: Ableton MCP para producción musical con IA"
titleTemplate: false
description:
  El servidor MCP para Ableton y la API REST abiertos. Lleva cualquier IA a
  Ableton Live (Claude, Gemini, ChatGPT, Ollama) o programa Live sin ninguna IA.
  Gratis y de código abierto.

hero:
  name: Producer Pal™
  text: Controla Ableton Live con palabras
  tagline:
    El servidor MCP para Ableton y la API REST abiertos. Usa cualquier IA
    (Claude, Gemini, ChatGPT, Ollama) o programa Live sin ninguna IA. Gratis y
    de código abierto.
  image:
    src: /producer-pal-logo-animated.svg
    alt: Producer Pal
  actions:
    - theme: brand
      text: Instalar
      link: "#install"
    - theme: alt
      text: Guía de usuario
      link: /guide

features:
  - title: Solo di lo que quieres
    details: >
      Gestiona pistas, edita clips MIDI y de audio, ajusta instrumentos y
      efectos, y construye arreglos. Haz ediciones tediosas en segundos y
      explora ideas rápidamente.
    link: /features
    linkText: Ver todas las funciones

  - title: Usa tu propia IA, o ninguna
    details: >
      Usa IA en la nube (Claude, Gemini, ChatGPT), trabaja gratis y en privado
      con modelos locales (Unsloth, Ollama, Bionic) o prescinde por completo de
      la IA y programa Live con la API REST abierta. Sin ataduras.
    link: /installation
    linkText: Guía de configuración

  - title: Código abierto y gratis para siempre
    details: >
      Construido sobre conocimiento compartido, y compartido de vuelta con
      todos. Sin suscripciones, sin muros de pago, sin niveles premium. Con
      licencia MIT y desarrollado completamente en abierto.
    link: https://github.com/adamjmurray/producer-pal
    linkText: Ver en GitHub
sourceHash: "7337f288dd1b0105"
---

<div class="quick-install">
<h2 class="quick-install-title" id="install">Instala en un solo paso</h2>
<p class="quick-install-subtitle">Añade Producer Pal a tu app de IA, abre Ableton Live y di <strong>"conéctate a Ableton"</strong>. La IA se encarga del resto.</p>
<p class="quick-install-cost">Producer Pal es gratis. La IA no lo es, salvo que uses un modelo local: tu proveedor de IA cobra por el uso, incluidos los errores y los resultados que no conserves.</p>
<div class="quick-install-grid">
<div class="quick-install-card">
<h3 class="quick-install-name">Claude Code</h3>

```bash
claude mcp add producer-pal -- npx -y producer-pal@latest
```

<a class="quick-install-more" href="/installation/claude-code">Guía de Claude
Code</a>
</div>
<div class="quick-install-card">
<h3 class="quick-install-name">Codex CLI</h3>

```bash
codex mcp add producer-pal -- npx -y producer-pal@latest
```

<a class="quick-install-more" href="/installation/codex-cli">Guía de Codex
CLI</a>
</div>
<div class="quick-install-card">
<h3 class="quick-install-name">Claude Desktop</h3>
<a class="quick-install-download" href="https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb">
<span class="quick-install-download-label">Descargar la extensión</span>
<span class="quick-install-download-sub">Producer_Pal.mcpb</span>
</a>
<a class="quick-install-more" href="/installation/claude-desktop">Guía de Claude Desktop</a>
</div>
<div class="quick-install-card">
<h3 class="quick-install-name">Cualquier otra app MCP</h3>

```bash
npx -y producer-pal@latest
```

<a class="quick-install-more" href="/installation/other-mcp">Úsalo como comando
del servidor MCP</a>
</div>
</div>
<div class="quick-install-device">
<div class="quick-install-device-text">
<h3 class="quick-install-name">¿No tienes app de IA? Usa el chat integrado</h3>
<p>Descarga el dispositivo Max for Live y suéltalo en una pista MIDI. Funciona con claves de API y modelos locales.</p>
<p><a class="quick-install-more" href="/installation/chat-ui">Guía del chat integrado</a></p>
</div>
<a class="quick-install-download" href="https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd">
<span class="quick-install-download-label">Descargar el dispositivo</span>
<span class="quick-install-download-sub">Producer_Pal.amxd · v{{ $frontmatter.version }}</span>
</a>
</div>
<div class="quick-install-card quick-install-api">
<h3 class="quick-install-name">¿Nada de IA? Programa Live con la API REST</h3>
<p class="quick-install-api-text"><a href="https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd">Descarga el dispositivo</a> y suéltalo en una pista MIDI. Así, cualquier cosa capaz de hacer una petición HTTP puede leer y editar tu Live Set.</p>

```bash
curl -X POST http://localhost:3350/api/tools/ppal-read-live-set \
  -H 'Content-Type: application/json' -d '{}'
```

<a class="quick-install-more" href="/guide/rest-api">Guía de la API REST</a>
</div>
<p class="quick-install-footnote">Requiere Ableton Live 12.3+ con Max for Live. Los comandos requieren Node.js 20+. ChatGPT, Antigravity, Mistral Vibe y todas las demás opciones están en la <a href="/installation">Guía de instalación</a>.</p>
<p class="quick-install-footnote">Los resultados varían según el modelo y la tarea, y no están garantizados. Consulta <a href="/support#ai-costs-and-results">Costes y resultados de la IA</a>.</p>
</div>

## Demos {#demos}

<div class="demo-grid">
  <div>
    <p class="demo-video-label">Ableton Live Project Management with Producer Pal</p>
    <div class="demo-video">
      <iframe
        src="https://www.youtube.com/embed/_pB3qESiIhw?si=6vrojGs5YENHtHDS"
        title="Ableton Live Project Management with Producer Pal"
        frameborder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; compute-pressure"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen>
      </iframe>
    </div>
  </div>
  <div>
    <p class="demo-video-label">Claude Desktop vs Ableton Live in 2026</p>
    <div class="demo-video">
      <iframe
        src="https://www.youtube.com/embed/_p6Qll5Mqcs"
        title="Claude Desktop vs Ableton Live in 2026"
        frameborder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; compute-pressure"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen>
      </iframe>
    </div>
  </div>
  <div>
    <p class="demo-video-label">Transforming MIDI with AI in Ableton via Producer Pal</p>
    <div class="demo-video">
      <iframe
        src="https://www.youtube.com/embed/2T_w5Roe6jY"
        title="Transforming MIDI with AI in Ableton via Producer Pal"
        frameborder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; compute-pressure"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen>
      </iframe>
    </div>
  </div>
  <div>
    <p class="demo-video-label">Talking to Ableton Live with AI (via OpenAI Realtime 2)</p>
    <div class="demo-video">
      <iframe
        src="https://www.youtube.com/embed/iz2dyftiSFU"
        title="Talking to Ableton Live with AI (via OpenAI Realtime 2)"
        frameborder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; compute-pressure"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen>
      </iframe>
    </div>
  </div>
</div>

**Más videos útiles:**

- [How to setup Producer Pal with Gemini](https://www.youtube.com/watch?v=A_NXOtnR57M&list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX)
  ([guía escrita](/installation/api-keys#gemini)). _Nota: el uso gratuito que se
  muestra aquí ahora es muy limitado._
- [How to setup Producer Pal with Gemini CLI](https://www.youtube.com/watch?v=jd3wTdDqd4Y&list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX)
  (para usuarios de la línea de comandos). _Nota: Gemini CLI ahora es
  [Antigravity CLI](/installation/antigravity-cli), y el uso gratuito que se
  muestra aquí ahora es muy limitado._

## Acerca de Producer Pal {#about-producer-pal}

Producer Pal es un servidor **Ableton MCP** (Model Context Protocol) empaquetado
como dispositivo Max for Live, y una forma de usar **IA para Ableton Live** sin
salir de Live. Conecta un asistente de IA, di lo que quieres en lenguaje natural
y hará ediciones reales en tu Live Set: crear pistas, escribir clips MIDI y de
audio, ajustar instrumentos y efectos, construir arreglos.

Funciona con cualquier IA compatible con MCP: Claude, Gemini, ChatGPT, Mistral y
modelos locales vía Unsloth, Ollama o Bionic / LM Studio. La IA es opcional. El
mismo dispositivo expone una [API REST](/guide/rest-api) abierta, así que
cualquier cosa capaz de hacer una petición HTTP (scripts, agentes de
programación, tus propias herramientas) puede leer y editar un Live Set sin
ninguna IA de por medio. También hay una [skill de agente](/guide/skills)
portátil para Claude Code, Codex CLI, Antigravity CLI y cualquier entorno
compatible con SKILL.md.

Va más allá de lo que puede hacer un solo dispositivo Max for Live. Un
[Remote Script](/guide/remote-script) de Python (una superficie de control de
Live) añade automatización de clips, deshacer y la carga de plug-ins y presets.
Pequeños dispositivos complementarios dan
[control total de plug-ins de terceros](/guide/plugins), añaden
[expresión por nota (MPE)](/guide/automation#mpe) y escuchan una pista para
medir su nivel, su imagen estéreo y su espectro y darte consejos de mezcla.

Producer Pal es gratis, de código abierto (MIT) y se desarrolla en abierto. Se
actualiza con regularidad para admitir las nuevas funciones de Ableton Live.

## Soporte {#support}

Únete a la [comunidad de Discord](https://discord.gg/rmU3DSzgwH) para hacer
preguntas, compartir consejos y conectar con otros usuarios. Para informar de
errores, solución de problemas y más, visita la [página de soporte](/support).
