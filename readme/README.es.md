<h1 align="center"><a href="https://producer-pal.org/es/"><sub><img src="../assets/image/producer-pal-logo-animated.svg" height="40"/></sub> Producer Pal™</a></h1>

<!-- languages -->
<p align="center"><a href="../README.md">English</a> · <a href="./README.de.md">Deutsch</a> · <b>Español</b> · <a href="./README.fr.md">Français</a> · <a href="./README.it.md">Italiano</a> · <a href="./README.ja.md">日本語</a></p>
<!-- /languages -->

**Controla Ableton Live con palabras**

Producer Pal es un **servidor MCP para Ableton** que lleva la **IA a Ableton
Live**: funciona con Claude, Gemini, ChatGPT, Ollama y más. También es una **API
REST abierta para Ableton Live**: la IA es opcional, así que scripts, agentes de
programación y tus propias herramientas pueden leer y editar un Live Set con
HTTP sin más.

<p align="center"><b>📖 <a href="https://producer-pal.org/es/">producer-pal.org</a></b></p>

<a href="https://producer-pal.org/es/"><img src="../assets/image/screenshot.png" alt="Captura de pantalla de Producer Pal" width="1000"></a>

## Instalación en un paso

Añade Producer Pal a tu app de IA, abre Ableton Live y di **"conéctate a
Ableton"**. La IA se encarga del resto.

### Claude Desktop

Descarga
[Producer_Pal.mcpb](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb)

### App de escritorio de ChatGPT

Descarga
[producer-pal-codex.zip](https://producer-pal.org/downloads/producer-pal-codex.zip)
y
[súbelo en el modo Codex](https://producer-pal.org/es/installation/chatgpt-app)

### Claude Code

```bash
claude mcp add producer-pal -- npx -y producer-pal@latest
```

### Codex CLI

```bash
codex mcp add producer-pal -- npx -y producer-pal@latest
```

### Cualquier otra app MCP

Usa esto como comando del servidor MCP:

```bash
npx -y producer-pal@latest
```

### ¿No tienes app de IA?

Descarga
[Producer_Pal.amxd](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd)
y suéltalo en una pista MIDI. Tiene un chat integrado que funciona con claves de
API y modelos locales.

### ¿Sin IA en absoluto?

Descarga
[Producer_Pal.amxd](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd)
y suéltalo en una pista MIDI. Así, cualquier cosa que pueda hacer una petición
HTTP puede leer y editar tu Live Set con la
[API REST](https://producer-pal.org/guide/rest-api):

```bash
curl -X POST http://localhost:3350/api/tools/ppal-read-live-set \
  -H 'Content-Type: application/json' -d '{}'
```

### Requisitos

Necesita [Ableton Live 12.3+](https://www.ableton.com/live/) con
[Max for Live](https://www.ableton.com/live/max-for-live/). Se recomienda Live
12.4 o posterior: algunas funciones no funcionan en 12.3. Los comandos necesitan
[Node.js 20+](https://nodejs.org/en/download); ChatGPT y Codex necesitan 22+.

Producer Pal es gratis. La IA no lo es, a menos que uses un modelo local: tu
proveedor de IA cobra por el uso, incluidos los errores y los resultados que no
conservas. Los resultados varían según el modelo y la tarea, y no están
garantizados. Consulta
[Costes y resultados de la IA](https://producer-pal.org/es/support#ai-costs-and-results).

**→ [Guía de instalación](https://producer-pal.org/es/installation)** para
Antigravity, Mistral Vibe y todas las demás opciones

## Demos

- [Ableton Live Project Management with Producer Pal](https://www.youtube.com/watch?v=_pB3qESiIhw)
- [Producer Pal Walk-through with Claude Desktop](https://www.youtube.com/watch?v=IB19LqTZQDU&list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX&t=202s)

## Visión

Producer Pal existe para ayudar a la gente a hacer música, no para que la IA
haga la música por ella. Funciona con cualquier proveedor de IA, en la nube o
local, o sin IA en absoluto, y es de código abierto.

**→ [Lee la Visión completa](https://producer-pal.org/es/vision)**

## Recursos

- [Documentación](https://producer-pal.org/es/)
- [API REST](https://producer-pal.org/guide/rest-api) y
  [Ampliar Producer Pal](https://producer-pal.org/extending)
- [Videotutoriales](https://www.youtube.com/playlist?list=PLFqWfbwGKmqenUb1DUFZ5ECYU6klUWNtX)
- [Últimas versiones](https://github.com/adamjmurray/producer-pal/releases)
- [Comunidad de Discord](https://discord.gg/rmU3DSzgwH)
- [Comentarios y soporte](https://forms.gle/YTrnUJQTBrrdwNiu5)
- [Discusiones](https://github.com/adamjmurray/producer-pal/discussions)
- [Issues](https://github.com/adamjmurray/producer-pal/issues)

## Contribuir

¡Dale una estrella ⭐️ al repositorio para ayudar a otros a descubrir Producer
Pal!

¿Quieres contribuir? Consulta [CONTRIBUTING.md](../CONTRIBUTING.md). Cómo
compilar desde el código fuente y otros detalles técnicos están en
[DEVELOPERS.md](../DEVELOPERS.md).

Las páginas en alemán, español, francés, italiano y japonés están traducidas
automáticamente. Si alguna suena mal, consulta
[Mejorar una traducción](https://producer-pal.org/es/support/translations).

### Colaboradores

Creado por Adam Murray ([@adamjmurray](https://github.com/adamjmurray)).

Gracias a todas las personas que han contribuido a Producer Pal:

- Jeferson Araujo ([@jepharaujo](https://github.com/jepharaujo))
- Diego ([@DailyDisco](https://github.com/DailyDisco))
- [@egemenkaraokhiroba](https://github.com/egemenkaraokhiroba)
- Ilan Gitter ([@gitteri](https://github.com/gitteri))
- Eike Haß ([@eike-hass](https://github.com/eike-hass))
- Taylor Haun ([@taylorhaun](https://github.com/taylorhaun))
- Guido Macchi (colaborador externo)
- Roman ([@romanr](https://github.com/romanr))
- Bart Saunders ([@Trabz2020](https://github.com/Trabz2020))
- Serhii ([@joyshmitz](https://github.com/joyshmitz))
- [@sytham](https://github.com/sytham)
- Thomas Winckell ([@thomaswinckell](https://github.com/thomaswinckell))
- Dominik Zeman
  ([@dominikzeman56-cloud](https://github.com/dominikzeman56-cloud))

## Código abierto

Producer Pal es software de código abierto con [licencia MIT](../LICENSE). Esto
significa:

- Es gratis (sin suscripciones, muros de pago ni funciones "premium")
- El código fuente es público y el desarrollo se hace en GitHub
- Puedes hacer un fork, modificarlo y redistribuirlo, también en proyectos
  comerciales, siempre que mantengas el aviso de licencia
- El nombre Producer Pal es una marca, así que un fork necesita su propio nombre
  (consulta [TRADEMARK.md](../TRADEMARK.md))

<!-- sourceHash: 3b9b4b3eadcd8194 -->
