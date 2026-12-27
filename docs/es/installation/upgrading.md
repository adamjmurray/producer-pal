---
description:
  Actualiza Producer Pal a la última versión. Actualiza el dispositivo Max for
  Live y el Remote Script a mano o deja que lo haga tu IA, y resuelve problemas.
outline: [2, 3]
sourceHash: "b354eecb4875783a"
---

# Actualizar Producer Pal {#upgrading-producer-pal}

La última versión es
v{{ $frontmatter.version }} ([¿qué hay de nuevo?](https://github.com/adamjmurray/producer-pal/releases/latest)).

Mira la versión que muestra tu dispositivo y elige una sección.

## Actualizar a mano {#update-by-hand}

Usa esta sección si tienes la 2.4 o anterior, si usas la interfaz de chat, una
app web, la REST API o la skill de agente, o si la siguiente sección no encaja
con tu configuración. Tu IA no puede actualizar un dispositivo 2.4, así que
hazlo a mano. Tarda unos minutos.

1. Descarga el nuevo
   [Producer_Pal.amxd](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd).
2. Guárdalo encima de la copia
   antigua. <!--@include: ../_partials/save-device.md-->

3. Live pregunta si quieres sobrescribir el antiguo. Haz clic en **OK**:

<img src="/img/upgrade-amxd-in-user-library.png" alt="Live preguntando si sobrescribir el Producer_Pal.amxd existente" width="450"/>

4. Vuelve a abrir tu Live Set y comprueba que el dispositivo muestra
   v{{ $frontmatter.version }}.
5. En el dispositivo, haz clic en **Finish installation…** (o en **Open Chat
   UI** y luego **Settings → Installation**). Haz clic en **Install** (o
   **Update**) junto a Control Surface remote script. Si **Max for Live device**
   muestra **Install the companion devices**, haz clic ahí también: los
   dispositivos complementarios (como los
   [dispositivos envoltorio de plug-ins](/guide/plugins)) se instalan por
   separado del Remote Script.
6. <!--@include: ../_partials/control-surface.md-->
   Si ya habías configurado el Remote Script, Live recuerda tu elección de
   Superficie de control, así que solo hace falta reiniciar.
7. **Solo Claude Desktop:** ve a Settings → Desktop app → Extensions, haz clic
   en el menú `...` de Producer Pal y elige **Uninstall**. Después abre el nuevo
   [Producer_Pal.mcpb](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb)
   (consulta [la instalación en Claude Desktop](./claude-desktop)).
8. Reinicia tu app de IA y empieza una conversación nueva.

Las apps configuradas con `npx -y producer-pal@latest` (Claude Code, Codex,
Antigravity CLI y otras) se actualizan solas, igual que el chat integrado.

## Deja que tu IA lo actualice {#let-your-ai-update-it}

Para la 2.5 o posterior, usando `npx producer-pal` o la extensión de Claude
Desktop (sin el modo de modelo pequeño), con el
[Remote Script](/guide/remote-script) en marcha.

1. Actualiza la conexión. Claude Desktop: desinstala la extensión antigua
   (Settings → Desktop app → Extensions, menú `...`, **Uninstall**) y abre el
   nuevo
   [Producer_Pal.mcpb](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb).
   `npx -y producer-pal@latest`: no tienes que hacer nada. Después reinicia tu
   app de IA y empieza una conversación nueva.
2. Pide a la IA que **actualice Producer Pal y su Remote Script**.
3. Reinicia Live. Tu ajuste de Superficie de control se conserva. Puede que la
   IA te pida reiniciar a mitad del proceso; hazlo y deja que continúe.

## Situaciones menos comunes {#less-common-situations}

La mayoría puede saltarse esta sección. Cada parte solo importa si describe tu
configuración.

### Dispositivo guardado fuera de la Librería de usuario {#device-saved-outside-the-user-library}

A partir de ahora, instálalo en la carpeta Max MIDI Effect como se muestra
arriba. Algunas funciones lo buscan ahí, como un agente de programación que
añade Producer Pal a un Live Set, y habrá más. Tus Sets existentes siguen usando
la copia antigua: en cada uno, borra el dispositivo Producer Pal y vuelve a
añadirlo desde la carpeta Max MIDI Effect.

### Proyectos guardados con "Collect All and Save" {#projects-saved-with-collect-all-and-save}

Si **Files from User Library** estaba en **Yes**, el proyecto guarda su propia
copia del dispositivo, así que la actualización no le llega. En cada uno de esos
proyectos, borra el dispositivo Producer Pal y vuelve a añadirlo desde la
carpeta Max MIDI Effect.

<img src="/img/collect-all-and-save.png" alt="El diálogo Collect All and Save de Live con Files from User Library en Yes" width="450"/>

### Actualizar desde una versión anterior a la 2.1.0 {#upgrading-from-a-version-before-2-1-0}

Copia el contexto de tu proyecto (el texto de la pestaña Context del
dispositivo) en un lugar seguro antes de sustituir el dispositivo, y luego
pégalo en el nuevo. Desde la 2.1.0, el contexto del proyecto se guarda como
copia de seguridad en la carpeta de tu Live Project y se conserva solo
([con una excepción](/support/known-issues#recent-project-context-can-be-lost-on-a-device-upgrade-pre-2-1-0-devices)).

### Usar `npx producer-pal` sin `@latest` {#using-npx-producer-pal-without-latest}

Cámbialo a `npx -y producer-pal@latest` para que siempre descargue la versión
actual. Consulta
[`npx` ejecuta una versión antigua](/support/troubleshooting#npx-is-running-an-old-version).

### Llamar a Producer Pal desde tus propios scripts {#calling-producer-pal-from-your-own-scripts}

Por [MCP](/guide/npx-cli), la [REST API](/guide/rest-api) o una
[skill de agente](/guide/skills), los formatos de entrada y salida pueden
cambiar un poco en cada versión. Consulta la
[Guía de migración](/guide/migration) para ver qué ha cambiado desde tu versión.

## Si algo no funciona {#if-something-s-not-working}

- Asegúrate de que has sustituido el archivo `.amxd` y no has añadido una
  segunda copia
- Prueba a borrar el dispositivo Producer Pal de tu Set y volver a añadirlo
  desde la carpeta Max MIDI Effect
- Claude Desktop: asegúrate de haber desinstalado antes la extensión antigua
- El Remote Script dice que está desactualizado: **Settings → Installation →
  Update** y luego reinicia Live
- **Finish installation…** sigue apareciendo después de actualizar el Remote
  Script: **Settings → Installation → Install the companion devices**
- Reinicia tu app de IA por completo y empieza una conversación nueva

Consulta la [Guía de solución de problemas](/support/troubleshooting) para más
ayuda.

## Historial de versiones {#version-history}

Consulta el
[historial de versiones](https://github.com/adamjmurray/producer-pal/releases)
completo en GitHub.
