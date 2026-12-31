---
description:
  Conecta cualquier cliente MCP a Ableton Live con Producer Pal. Usa npx
  producer-pal, HTTP local o un túnel web. Incluye un ejemplo con Cline.
sourceHash: "fa7e7c0ec9adf38e"
---

# Otros clientes MCP {#other-mcp-clients}

Producer Pal funciona con cualquier LLM compatible con el Model Context Protocol
(MCP).

Usa `npx producer-pal` para conectarte al servidor MCP de Producer Pal. Sus
opciones y variables de entorno aparecen en la
[referencia de `npx producer-pal`](/guide/npx-cli).

## Requisitos {#requirements}

<!--@include: ../_partials/live-requirement.md-->

- IA compatible con [MCP](https://modelcontextprotocol.io)
- [Node.js 20+](https://nodejs.org/en/download): solo hace falta si te conectas
  con `npx producer-pal` (opción A, más abajo); no es necesario para las
  opciones B o C

## Pasos de instalación {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Configura tu IA {#_1-configure-your-ai}

Configura tu IA para que se conecte a Producer Pal con uno de los
[métodos de conexión](#connection-methods) que tienes más abajo.

### 2. Empieza a usar Producer Pal {#_2-start-using-producer-pal}

Con Live abierto, empieza una conversación con "conéctate a Ableton".

<!--@include: ../_partials/setup-by-ai-finish.md-->

<!--@include: ../_partials/check-it-works.md-->

## Métodos de conexión {#connection-methods}

### Opción A: MCP local por stdio con npx (recomendada) {#option-a-local-mcp-via-stdio-with-npx-recommended}

Permite iniciar las cosas en cualquier orden y se reconecta automáticamente.
Configura el MCP de tu LLM para que use:

```bash
npx -y producer-pal@latest
```

Esta opción requiere [Node.js 20+](https://nodejs.org/en/download).

::: details ¿Usas un modelo pequeño o local?

Añade la opción `--small-model-mode` para activar el
[Small Model Mode](./bionic#_4-tune-it-for-your-model-recommended), que
simplifica la interfaz de herramientas para LLM más pequeños. Solo se aplica a
este cliente y no cambia el dispositivo:

```json
{
  "command": "npx",
  "args": ["-y", "producer-pal@latest", "--small-model-mode"]
}
```

:::

::: details ¿Solo necesitas algunas herramientas?

Añade `--tools` para quedarte solo con las herramientas que quieras, o
`--disable-tools` para quitar las que no:

```json
{
  "command": "npx",
  "args": ["-y", "producer-pal@latest", "--tools", "core,clip,track"]
}
```

<!--@include: ../_partials/toolset-tip.md-->

:::

::: details Avanzado: activar la Direct Live API

Añade la opción `--live-api` para activar la herramienta opcional
[Direct Live API](/features/tools#ppal-live-api) (`ppal-live-api`) solo para
este cliente. No cambia la pestaña **Setup** del dispositivo ni otros clientes:

```json
{
  "command": "npx",
  "args": ["-y", "producer-pal@latest", "--live-api"]
}
```

No se recomienda como opción por defecto: las herramientas especializadas están
ajustadas para dar resultados fiables, mientras que la Live API en bruto es de
bajo nivel y fácil de usar mal. Úsala para un control personalizado,
integraciones o depuración directamente sobre el
[Live Object Model](https://docs.cycling74.com/apiref/lom/) cuando las
herramientas estándar no basten. La opción solo _activa_ la herramienta; nunca
desactiva un ajuste que hayas activado en el dispositivo.

:::

::: details Avanzado: dejar que la IA escuche tus samples

Si tu aplicación pasa audio MCP a un modelo que puede escuchar, añade
`--sample-audio`. Así la IA puede pedir el archivo de origen de un clip de
audio. Consulta [Sample audio](/features/tools#sample-audio) para ver los
límites.

:::

### Opción B: MCP local por HTTP {#option-b-local-mcp-via-http}

Requiere que el dispositivo ya esté funcionando en Live (instálalo tú mismo,
mira más arriba) y no se reconecta automáticamente. Usa la URL:

```
http://localhost:3350/mcp
```

A veces las conexiones HTTP necesitan un ajuste adicional. Por ejemplo,
[Cline](https://cline.bot/) requiere configurar `"type": "streamableHttp"` junto
con la `url` (mira el ejemplo más abajo).

Puede que tengas que reiniciar tu aplicación de IA o recargar los servidores MCP
si olvidaste abrir primero Ableton Live con Producer Pal Max.

### Opción C: MCP remoto por un túnel HTTP {#option-c-remote-mcp-via-http-tunnel}

Requiere que el dispositivo ya esté funcionando en Live (instálalo tú mismo,
mira más arriba) y no se reconecta automáticamente. Para LLM alojados en la nube
o acceso remoto:

1. Configura un [túnel web](./remote-access#web-tunnels) (por ejemplo,
   Cloudflare o Pinggy)
2. Configura tu LLM con la URL pública + `/mcp`

## Ejemplo: configurar Cline {#example-configuring-cline}

[Cline](https://cline.bot/) es un plug-in de IA para IDE que se puede configurar
para usar Producer Pal en su archivo de configuración `cline_mcp_settings.json`:

```json
{
  "mcpServers": {
    "producer-pal": {
      "command": "npx",
      "args": ["-y", "producer-pal@latest"]
    },
    // OR use HTTP:
    "producer-pal-http": {
      "type": "streamableHttp",
      "url": "http://localhost:3350/mcp"
    }
  }
}
```

Una vez configurado Producer Pal, empieza un chat nuevo con las herramientas de
Producer Pal activadas, di "conéctate a Ableton" o "conéctate a Ableton con tus
herramientas de Producer Pal" y permite que se usen las herramientas:

![Usando Producer Pal con Cline](/img/cline-success.png)

## Solución de problemas {#troubleshooting}

Si no funciona, consulta la
[guía de solución de problemas](/support/troubleshooting).
