---
description:
  Conecta Claude Desktop a Ableton Live. Descarga e instala la extensión de
  Producer Pal, y Claude puede configurar el dispositivo Max for Live por ti.
sourceHash: "70d920027a569fc5"
---

# Instalación en Claude Desktop {#claude-desktop-installation}

La app Claude Desktop de Anthropic es una forma sencilla de usar Producer Pal
con una cuenta de Claude.

<!--@include: ../_partials/plan-usage-note.md-->

## Requisitos {#requirements}

<div class="download-band download-band-compact download-band-dual">
  <p class="download-subtitle">Descarga la extensión y sigue los pasos de abajo. Claude puede instalar el dispositivo por ti.</p>
  <div class="download-actions">
    <a class="download-btn download-btn-primary" href="https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb">
      <span class="download-btn-label">Extensión para Claude Desktop</span>
      <span class="download-btn-sub">Producer_Pal.mcpb: para Claude Desktop</span>
    </a>
    <a class="download-btn" href="https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd">
      <span class="download-btn-label">Dispositivo Max for Live (opcional)</span>
      <span class="download-btn-sub">Producer_Pal.amxd: para instalarlo tú mismo</span>
    </a>
  </div>
</div>

<!--@include: ../_partials/live-version.md-->

- [Claude Desktop](https://claude.ai/download) (requiere una cuenta de
  Anthropic)

## Pasos de instalación {#installation-steps}

<!--@include: ../_partials/setup-by-ai.md-->

### 1. Descarga la extensión para Claude Desktop {#_1-download-the-claude-desktop-extension}

Descarga la
[extensión de Producer Pal para Claude Desktop (`Producer_Pal.mcpb`)](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb)

### 2. Instala la extensión en Claude Desktop {#_2-install-the-extension-in-claude-desktop}

Ve a Claude Desktop → Settings → Desktop app, desplázate hasta **Extensions** y
haz clic en "Manage":

![Extensions en la configuración de Claude Desktop](/img/claude-desktop-extensions-setting.png)

Luego arrastra y suelta `Producer_Pal.mcpb` en la pantalla Extensions:

![Instalar en Claude Desktop](/img/install-in-claude.png)

### 3. Completa la instalación {#_3-complete-the-installation}

No olvides hacer clic en "Install" para completar la instalación en Claude
Desktop:

![Instalar en Claude Desktop, parte 2](/img/install-in-claude-2.png)

**Sobre el aviso de seguridad:** Anthropic muestra este aviso en todas las
extensiones como medida de seguridad general. Producer Pal es de código abierto
y puedes revisar todo el código en
[GitHub](https://github.com/adamjmurray/producer-pal) antes de instalarlo.

Otras formas de conexión no muestran este aviso, pero no son más seguras, ya que
Producer Pal ejecuta el mismo software en Live en todos los casos. Además, esta
extensión añade comodidades: puede responder cuando Live no está abierto,
instalar por ti el [Remote Script](/guide/remote-script) y el dispositivo Max
for Live, y añadir el dispositivo a un Live Set que no lo tenga.

### 4. Comprueba la instalación {#_4-verify-installation}

Producer Pal aparece ahora en la pantalla Extensions:

![Producer Pal instalado en Claude Desktop](/img/claude-desktop-extension-installed.png)

En un chat, deberías ver Producer Pal en el menú "+" dentro de "Plugins"
(asegúrate de que esté activado al empezar una conversación):

![Producer Pal en el menú Plugins de Claude](/img/tools-in-claude.png)

### 5. Empieza a usar Producer Pal {#_5-start-using-producer-pal}

Con Live abierto, empieza una conversación con "conéctate a Ableton". Permite
las herramientas de Producer Pal cuando Claude intente usarlas:

![Permitir las herramientas de Producer Pal](/img/producer-pal-permission.png)

::: tip Sáltate las solicitudes de permiso

En lugar de aprobar las herramientas una a una, puedes:

- Ir a Settings → Desktop app → Extensions, hacer clic en "Configure" junto a
  Producer Pal y poner **Tool permissions** en "Always allow":

  ![Permisos de herramientas de Producer Pal](/img/claude-desktop-tool-permissions.png)

- O cambiar el chat al modo **Auto**. Claude deja de preguntar por la mayoría de
  las herramientas (como las de solo lectura), pero puede seguir preguntando por
  algunas.

:::

<!--@include: ../_partials/setup-by-ai-finish.md-->

![Empezar una conversación con Producer Pal](/img/screenshot.png)

<!--@include: ../_partials/check-it-works.md-->

## Configuración avanzada {#advanced-settings}

La extensión ofrece algunos ajustes opcionales en la parte superior de su
pantalla "Configure" (**Claude Desktop → Settings → Desktop app → Extensions →
Producer Pal → Configure**). La mayoría de la gente nunca necesita tocarlos: se
recomiendan los valores por defecto.

![Ajustes de la extensión de Producer Pal](/img/claude-desktop-extension-settings.png)

- **Ableton device URL**: dónde encontrar el dispositivo Max for Live (por
  defecto `http://127.0.0.1:3350`). Cámbialo solo si has cambiado el puerto del
  dispositivo o te conectas a través de la red.
- **MIDI notation**: cómo lee y escribe Producer Pal las notas de los clips. Hay
  tres valores válidos: `barbeat` (recomendado para Claude Sonnet, Opus y
  Fable), `stark` (combina bien con **Small model mode**) o `midi-json` (combina
  bien con **JSON output**). Déjalo en blanco, o escribe cualquier otra cosa,
  para seguir el ajuste actual del dispositivo (`barbeat` por defecto).
- **Small model mode**: simplifica las herramientas y las instrucciones para
  modelos más pequeños. Puede mejorar los resultados con **Claude Haiku**; no se
  recomienda en otros casos, ya que Claude Sonnet, Opus y Fable manejan el
  conjunto completo de herramientas. Actívalo solo cuando el dispositivo ya esté
  en tu Live Set: oculta la herramienta que configura Producer Pal.
- **Direct Live API**: activa la herramienta avanzada
  [`ppal-live-api`](/features/tools#ppal-live-api) para acceder directamente al
  [Live Object Model](https://docs.cycling74.com/apiref/lom/). Una vía de escape
  para control personalizado y depuración cuando las herramientas estándar no
  bastan; no se recomienda como opción por defecto.
- **JSON output**: devuelve los resultados de las herramientas en JSON en lugar
  del formato compacto por defecto. No se recomienda para el uso normal (aumenta
  el uso de tokens), pero es útil cuando quieres que Claude ejecute código sobre
  los resultados.
- **Tools** / **Disable tools**: limitan el
  [conjunto de herramientas](/features#toolset) que ve Claude Desktop. Nombres
  de herramientas separados por comas (`read-clip` o `ppal-read-clip`) y/o
  grupos: `core`, `session`, `actions`, `live-set`, `track`, `scene`, `clip`,
  `device`, `advanced`, `read-only`. Al quitar una herramienta también se quitan
  las [skills](/features#skills) que enseñan a usarla, así que todas las
  conversaciones ocupan menos. `ppal-connect` siempre se mantiene.

::: info Estos ajustes son propios de la extensión

Se aplican a Claude Desktop y a nada más: la [interfaz de chat](/guide/chat-ui)
y cualquier otro cliente MCP conectado mantienen sus propios ajustes.

Eso vale en ambos sentidos para las tres casillas: **Small model mode**,
**Direct Live API** y **JSON output** están desactivadas aquí a menos que las
actives aquí. Activarlas en la pestaña Setup del dispositivo no cambia lo que ve
Claude Desktop. **MIDI notation**, **Tools** y **Disable tools** son diferentes:
si dejas uno en blanco, la extensión sigue al dispositivo.

:::

## Solución de problemas {#troubleshooting}

Si no funciona, consulta la
[guía de solución de problemas](/support/troubleshooting).
