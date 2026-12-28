---
description:
  Errores conocidos de Producer Pal para Ableton Live, con soluciones cuando las
  hay. Deshacer, búsqueda en la librería, ajustes de plug-ins y más.
sourceHash: "6fde6a7c23755b5f"
---

# Problemas conocidos {#known-issues}

Errores conocidos y detalles por pulir.

::: tip ¿Buscas lo que Producer Pal no puede hacer?

Las envolventes de clip que se pierden en algunos movimientos, el interior de
los plug-ins VST/AU, reconocer o generar audio y los mapas de afinación de
batería son **[Limitaciones](/features/limitations)**: límites del diseño y no
errores, así que no aparecen aquí.

:::

## Comportamiento de deshacer/rehacer {#undo-redo-behavior}

Con el [Remote Script](/guide/remote-script) instalado, cada llamada a una
herramienta de Producer Pal que cambia el Set es su propio paso de deshacer, así
que Cmd+Z / Ctrl+Z deshace una cada vez. Un mensaje a la IA puede hacer varias
llamadas a herramientas y, por tanto, requerir varios deshacer. La IA también
puede deshacer y rehacer por ti (la herramienta
[Manage](/features/tools#ppal-manage)). Para ello usa el propio historial de
Live, que también guarda tus cambios en Live, así que un deshacer puede revertir
algo que hiciste tú.

Algunas llamadas a herramientas son dos pasos de deshacer, porque Live no
combina los cambios:

- Convertir una pista o un pad de batería (en un Drum Rack, en su propia pista,
  o un Simpler troceado en un Drum Rack) en una llamada que también cambia otra
  cosa, como un nombre. Son dos pasos por cada cosa convertida.
- Cambiar un parámetro de un [plug-in alojado](/guide/plugins) que tiene una de
  las ranuras de automatización del contenedor.

Sin el Remote Script, Live agrupa todos los cambios de la Live API en un solo
paso de deshacer hasta que interactúas con la interfaz de Live (haces clic,
escribes, etc.). Así que si haces varias peticiones a Producer Pal sin hacer
clic en Live entre ellas, Cmd+Z / Ctrl+Z puede deshacerlo todo de una vez. Por
otro lado, las operaciones más pesadas pueden repartirse en varios pasos de
deshacer, así que quizá tengas que pulsar deshacer varias veces. Esto viene del
propio modelo de deshacer de Live tal como lo expone la Live API.

**Solución:** instala el Remote Script. Sin él, guarda tu Live Set antes de
cambios grandes y haz clic en algún lugar de la interfaz de Live entre
peticiones si quieres pasos de deshacer separados.

## El contexto reciente del proyecto puede perderse al actualizar el dispositivo (dispositivos anteriores a 2.1.0) {#recent-project-context-can-be-lost-on-a-device-upgrade-pre-2-1-0-devices}

Tu **contexto del proyecto** vive dentro del dispositivo Producer Pal, así que
viaja con tu Live Set. Un `.amxd` más nuevo empieza como un dispositivo nuevo y
vacío, así que antes una actualización lo perdía. La versión 2.1.0 lo soluciona
con una copia de seguridad: `Producer Pal Project Context.md`, guardada en la
carpeta de tu Live Project. Un solo archivo, compartido por todos los Sets que
contiene. Se restaura automáticamente la primera vez que la IA usa una
herramienta después de actualizar. Actualizar el dispositivo a través de la IA
(la herramienta [Manage](/features/tools#ppal-manage)) lo reemplaza en su sitio
y conserva el contexto.

**Si actualizas desde un dispositivo anterior a 2.1.0, no hay nada que
restaurar.** Esos dispositivos nunca escribían la copia de seguridad. Copia el
contexto del dispositivo antiguo antes de reemplazarlo.

La copia de seguridad se (re)escribe cada vez que el contexto cambia mediante
una llamada a una herramienta de Producer Pal, un chat o una edición en el
dispositivo o en la interfaz de chat. A partir de 2.1.0, una secuencia muy
concreta todavía puede dejar el contexto más reciente sin copia de seguridad:

1. Cambias el contexto del proyecto,
2. guardas el Set por **primera vez**, o usas **Save As** en una nueva carpeta
   de proyecto, y
3. más tarde reemplazas el dispositivo por una versión más nueva, sin ninguna
   actividad de Producer Pal entre medias.

La copia de seguridad vive en la carpeta del proyecto, y es ese primer guardado
el que crea la carpeta. Un dispositivo Max for Live no tiene una forma fiable de
saber cuándo se guarda el Live Set, así que Producer Pal solo puede escribir la
copia de seguridad mientras ya está haciendo algo: una llamada a una
herramienta, un chat o una edición del contexto. Si nada toca el contexto
después de ese primer guardado, todavía no se ha escrito ninguna copia de
seguridad ahí.

**Para ir sobre seguro:** después de guardar y antes de actualizar, usa Producer
Pal una vez. Cualquier chat, llamada a una herramienta o edición del contexto
escribe la copia de seguridad.

**Justo después de una actualización, el cuadro del contexto parece vacío.** La
restauración se ejecuta la primera vez que la IA usa una herramienta, así que
hasta que empiezas un chat todavía no hay nada en él. Empieza el chat y tus
notas vuelven. Si escribes en el cuadro vacío antes de eso, se conserva lo que
escribes, pero la copia de seguridad no se toca hasta la próxima vez que cargues
el dispositivo.

**Si el contexto desaparece después de una actualización:** cópialo del
dispositivo antiguo antes de quitarlo, o abre una de las copias de seguridad
automáticas del proyecto que hace Live (Live guarda varias).

## La búsqueda en la librería no encuentra plug-ins y samples nuevos {#library-search-misses-new-plug-ins-and-samples}

Live guarda las nuevas entradas de la librería, como un sample que acabas de
añadir, en un lugar que Producer Pal no puede leer hasta que cierras Live. Hasta
entonces, `ppal-library` no las encuentra, aunque el navegador de Live sí las
muestre. Pedir un plug-in por su nombre sigue cargándolo.

Los plug-ins son distintos cuando el [Remote Script](/guide/remote-script) está
en marcha: la lista de plug-ins viene del navegador de Live y está al día. Sin
el Remote Script, la lista de plug-ins tiene el mismo retraso que los samples.

**Solución:** cierra Live y vuelve a abrirlo. Volver a abrir un Set no basta.

## Algunos ajustes de plug-ins no se pueden fijar en sus propias unidades {#some-plug-in-settings-can-t-be-set-in-their-own-units}

Algunos plug-ins, como ValhallaFreqEcho, no le dicen a Live qué mostraría un
ajuste con otros valores. Para esos ajustes, Producer Pal no puede usar las
unidades propias del plug-in (Hz, ms, %), así que los fija en la escala interna
de Live, normalmente de 0 a 1. La IA ve lo que el plug-in muestra para el valor
actual ("250 ms", "Free"), pero no puede ir directamente a un valor: fija un
número, lee lo que muestra el plug-in y ajusta. Llegar a un valor exacto puede
requerir unos cuantos intentos.

**Solución:** añade el plug-in con [control total](/guide/plugins), que fija sus
parámetros en sus propias unidades.

## Un cambio hecho en la ventana de algunos plug-ins puede no guardarse {#a-change-made-in-some-plug-ins-own-window-may-not-be-saved}

Con Audio Modeling SWAM Violin 3, o con Baby Audio Crystalline, Super VHS o
Comeback Kid, añadidos con [control total](/guide/plugins), un cambio que hagas
en la propia ventana del plug-in puede faltar después de volver a abrir el Set o
de duplicar el dispositivo. Estos plug-ins tardan un momento en actualizar los
ajustes que guardan. Los cambios que hace Producer Pal sí se conservan.

**Solución:** después de tu cambio, pide a Producer Pal que fije cualquier
ajuste de ese plug-in. Eso guarda todos sus ajustes.

## Un valor en la unidad equivocada puede fijarse sin aviso {#a-value-in-the-wrong-unit-can-be-set-without-a-warning}

Con un plug-in añadido con [control total](/guide/plugins), un valor en una
unidad que el ajuste no muestra normalmente se rechaza. Aun así puede colarse
cuando el ajuste no muestra ninguna unidad que Producer Pal conozca: solo
números sin unidad, solo duraciones de nota (`1/16`), o una unidad menos común
como `bar`, `x` u `oct`. Producer Pal entonces se guía solo por el número. Por
ejemplo, `500 ms` en un rate que muestra `1/4` y `32 bar` se fija como 500 de lo
que use el ajuste, y acaba en su valor más alto.

En un ajuste que solo muestra números sin unidad, esto solo ocurre cuando el
número está dentro de su rango. Fuera del rango, el valor se rechaza.

A la IA se le dice el valor en el que acabó. Si el número estaba fuera del rango
del ajuste, normalmente también se le dice. Si no, como en el ejemplo, no se le
dice que el valor difiere de lo que pediste.

**Solución:** pide el valor tal como lo muestra el plug-in, por ejemplo `1/8`.

## Un preset elegido justo después de una reproducción automatizada puede no guardarse {#a-preset-picked-right-after-automated-playback-may-not-be-saved}

Esto afecta a un plug-in añadido con [control total](/guide/plugins) que tiene
parámetros automatizados. Si eliges un preset en la propia ventana del plug-in
durante la reproducción o en los pocos segundos después de pararla, Producer Pal
puede no detectar el cambio. Esto pasa sobre todo cuando el preset no mueve más
parámetros que los automatizados. El preset suena, pero al volver a abrir el Set
vuelve el anterior. Cargar un sample o una wavetable puede no detectarse de la
misma forma.

**Solución:** espera unos segundos después de parar antes de elegir el preset.
Si ya lo elegiste, gira cualquier mando en la ventana del plug-in después: eso
guarda los ajustes del plug-in, preset incluido.

## El control total falla después de Collect All and Save {#full-control-fails-after-collect-all-and-save}

Añadir un plug-in con [control total](/guide/plugins) puede fallar en un Set
guardado con **Collect All and Save** de Live, con un error que dice que el
nombre del contenedor "matches 2 devices". Con su opción de Librería de usuario
activada (la opción por defecto de Live), Collect All and Save copia los
dispositivos contenedores en la carpeta del proyecto, y el navegador de Live
muestra entonces cada contenedor dos veces con el mismo nombre. Los plug-ins que
ya están en el Set siguen funcionando. Hay una solución prevista.

**Solución:** en el diálogo de Collect All and Save, pon **Files from User
Library** en **No**. Así la carpeta del proyecto no contendrá los contenedores,
de modo que quien reciba el Set necesita tener Producer Pal instalado. En un Set
que ya tiene las copias, no las borres: los plug-ins que ya están en el Set las
usan.

## Mover un Set entre macOS y Windows no está probado con control total {#moving-a-set-between-macos-and-windows-is-untested-with-full-control}

Un Set con un plug-in VST3 añadido con [control total](/guide/plugins) no se ha
probado guardándolo en macOS y abriéndolo en Windows, ni al revés. Puede que el
plug-in no cargue o que pierda sus ajustes.

**Solución:** guarda una copia del Set antes de abrirlo en el otro sistema.

## Un plug-in de una carpeta personalizada puede volver a abrirse con sus valores por defecto {#a-plug-in-from-a-custom-folder-can-reopen-at-its-defaults}

Un plug-in añadido con [control total](/guide/plugins) puede volver con sus
ajustes por defecto cuando vuelves a abrir el Set. Esto ocurre cuando el VST3
del plug-in está en la carpeta de plug-ins personalizada de Live y también hay
instalado un VST2 del mismo plug-in, con el mismo nombre. Al volver a abrir, se
carga el VST2 en lugar del VST3, y no puede leer los ajustes del VST3. Un
plug-in que acabas de instalar o mover puede hacer lo mismo hasta que Live lo
detecta, lo que puede requerir reiniciar una o dos veces.

Tus ajustes siguen guardados en el Set hasta que cambies ese plug-in, y al
cambiarlo se sobrescriben.

**Solución:** deja el VST3 del plug-in en la carpeta de plug-ins estándar del
sistema.

## La memoria de Live crece en sesiones muy largas {#live-s-memory-grows-over-very-long-sessions}

Cada petición usa un poquito de la memoria de Live, que Live solo libera cuando
lo cierras. Con un uso normal nunca se llega a tener un problema. Hemos visto a
Live quedarse sin memoria y fallar una vez, después de dos días y medio de
pruebas automatizadas sin parar.

**Solución:** si dejas Live abierto durante días con un uso intensivo de
Producer Pal, ciérralo y vuelve a abrirlo de vez en cuando. Volver a abrir un
Set no basta.

## Claude Desktop guarda en caché las definiciones de las herramientas {#claude-desktop-caches-tool-definitions}

Si cambias un ajuste que reescribe las definiciones de las herramientas (**small
model mode**, la **[notación](/features/midi-notation)** o
**[Sample Audio](/features/tools#sample-audio)**) en el dispositivo Max for Live
mientras Claude Desktop está abierto, Claude Desktop seguirá usando las
definiciones que tenía en caché. Por ejemplo, si abres Claude Desktop con small
model mode activado y luego lo desactivas, Claude Desktop seguirá atascado en
small model mode; cambia la notación a Stark y seguirá escribiendo bar|beat.

**Solución:** cierra Claude Desktop por completo (no basta con cerrar la
ventana) y vuelve a abrirlo, o ve a Settings → Desktop app → Extensions →
Producer Pal → Configure y desactiva y vuelve a activar el interruptor
"Enabled".

## `npx` falla dentro del repositorio del código fuente {#npx-fails-inside-the-source-repository}

Esto solo afecta a quienes trabajan desde un clon del
[repositorio del código fuente](https://github.com/adamjmurray/producer-pal).
Una instalación normal no se ve afectada.

Si tu herramienta de IA ejecuta `npx -y producer-pal` con su directorio de
trabajo en el repositorio, `npx` encuentra el `package.json` local, que también
se llama `producer-pal` pero no tiene ningún comando que `npx` pueda ejecutar, y
se detiene ahí en lugar de descargar el paquete publicado. Sale enseguida con
`could not determine executable to run`, así que la IA informa de que el
servidor MCP cerró la conexión durante el arranque.

**Solución:** usa `producer-pal@latest` en tu configuración MCP. Una etiqueta de
versión hace que `npx` resuelva contra npm en lugar de coincidir con el
`package.json` local. Si no, ejecuta tu herramienta de IA desde una carpeta
fuera del repositorio, o apunta el directorio de trabajo del servidor MCP a otro
lugar. Cada herramienta lo configura de forma distinta, así que consulta la
documentación MCP de tu herramienta de IA.

---

Si encuentras otros problemas, revisa la
[lista de incidencias abiertas](https://github.com/adamjmurray/producer-pal/issues)
para ver si ya se ha informado. Si no,
[abre una nueva incidencia](https://github.com/adamjmurray/producer-pal/issues/new/choose).
