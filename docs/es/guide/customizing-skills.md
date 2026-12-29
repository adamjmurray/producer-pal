---
title: Personalizar las skills
description:
  Sobrescribe o recorta las skills de Producer Pal, las instrucciones que
  enseñan a la IA a hacer música en Ableton Live. Ahorra tokens o adáptalas a tu
  flujo.
sourceHash: "8bc3b919b6b90d6e"
---

# Personalizar las skills {#customizing-skills}

Las **Producer Pal Skills** son las instrucciones que recibe la IA al
conectarse: cómo escribir notas, editar clips, construir instrumentos, buscar en
tu librería y trabajar con Ableton Live. Se envían a los clientes MCP externos
(como Claude Desktop) en el resultado de `ppal-connect` y la
[interfaz de chat](/guide/chat-ui) integrada las usa en cada conversación.

::: warning No es lo mismo que la Agent Skill

Aquí hay dos cosas distintas que se llaman "skills". Las **Producer Pal
Skills**, el tema de esta página, son instrucciones que se envían al modelo
después de conectarse. La [**Agent Skill**](/guide/skills) es un paquete de
integración que enseña a un agente de programación a conectarse en primer lugar.
Personalizar las skills de abajo cambia lo que se enseña a todos los clientes,
incluidos los agentes que usan la Agent Skill.

:::

Puedes sobrescribir cualquier parte de ellas, y como cada parte de las skills
cuesta tokens en cada conversación, recorta las partes que nunca usas. Recortar
es una de varias palancas; [Optimizar](/guide/optimizing) las cubre todas y dice
cuál compensa más.

## Cómo se ensamblan las skills {#how-skills-are-assembled}

Las skills se componen de **fragmentos** con nombre. El documento **Full skills
(standard)** no es más que una lista de directivas `@include`, una por sección,
en orden de lectura:

```
@include "./transforms-core.md"

@include "./library.md"

@include "./devices.md"
```

Cada fragmento se puede sobrescribir por separado o desactivar por completo.
Cuando sobrescribes uno, tu versión sustituye a la integrada; cada fragmento que
_no_ sobrescribes sigue las versiones integradas de Producer Pal a medida que
mejoran de una versión a otra.

Los fragmentos se dividen según lo que realmente estás haciendo, así que puedes
quitar un área entera que nunca usas:

| Fragmento                                        | Qué enseña                                                                                                                                                             |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `standard`                                       | El documento de skills estándar: la lista de líneas `@include` de abajo                                                                                                |
| `basic`                                          | El documento mucho más corto que se usa en el modo de modelo pequeño                                                                                                   |
| `time-and-values`                                | Tiempos, valores de nota, posiciones bar\|beat, duración de los clips y nombres de altura (C3=60)                                                                      |
| `transforms-core`                                | Seleccionar notas y asignarles valores                                                                                                                                 |
| `transforms-editing`                             | Editar un clip que ya tiene notas: cómo se fusiona `notes`, `preTransforms`, `quantizeGrid` (solo update-clip)                                                         |
| `transforms-expressions`                         | Variables de transformación, funciones matemáticas, swing y cuantización                                                                                               |
| `transforms-generative`                          | ratchet/repeat/split/merge, y las formas de onda que modulan un valor a lo largo de un clip                                                                            |
| `transforms-basic`                               | Fusionar en un clip y borrar notas con `preTransforms`; toda la guía de transformaciones en el modo de modelo pequeño                                                  |
| `library`                                        | Usar los resultados de búsqueda de la librería: comprobar una coincidencia de etiqueta contra la carpeta del archivo y cargar un resultado en un clip o un Simpler     |
| `devices`                                        | Rutas de dispositivos, límites de VST/AU y plug-ins añadidos con [control total](/guide/plugins)                                                                       |
| `plugins-and-max-devices`                        | Cargar plug-ins VST/AU, dispositivos Max for Live y presets; solo se envía mientras el [Remote Script](/guide/remote-script) de Producer Pal está en marcha            |
| `devices-write`                                  | Cómo se ajustan los valores de los parámetros al escribirlos, construir instrumentos Simpler y Drum Rack, cargar samples y llegar a los MIDI CC a través de CC Control |
| `specialized-devices`                            | Los controles extra que exponen ciertos dispositivos nativos (Drift, Wavetable, EQ Eight…)                                                                             |
| `clip-listening`                                 | Cuándo escuchar un clip y cuándo medirlo con el PPal Listener o con código; solo se envía mientras [sample audio](/features/tools#sample-audio) está activado          |
| `mix-listening`                                  | Medir pistas con el PPal Listener para dar consejos de mezcla; solo se envía mientras el [Remote Script](/guide/remote-script) de Producer Pal está en marcha          |
| `arrangement`                                    | Qué significa una posición en el Arrangement: compás de la canción frente a compás del clip                                                                            |
| `arrangement-write`                              | Mover y dividir clips en la línea de tiempo del Arrangement, y las take lanes                                                                                          |
| `arrangement-basic`                              | Qué es una take lane y cómo la nombra una ruta, en el modo de modelo pequeño                                                                                           |
| `automation`                                     | Leer envolventes de automatización de clips; solo se envía mientras el [Remote Script](/guide/remote-script) de Producer Pal está en marcha                            |
| `automation-write`                               | Escribir envolventes de automatización de clips y convertir clips de audio a una pista nueva, con la misma condición del Remote Script                                 |
| `object-paths` / `object-paths-basic`            | Referirse a pistas y escenas por ruta: `t0`, `s0`, `rt0`, `mt`, las formas con `+` que crean, y cómo un número que dices se corresponde con una                        |
| `working-with-live`                              | Hábitos de Session frente a Arrangement, reproducción y consejos generales para hacer música                                                                           |
| `context-standard` / `context-basic`             | [Contexto y memoria](/guide/context): las capas de proyecto, global y memoria                                                                                          |
| `history`                                        | Deshacer y rehacer con la herramienta Manage: qué es un paso, y decir qué se deshace y preguntar antes si puede que hayas editado tú                                   |
| `getting-help`                                   | Qué decirte cuando una petición está fuera del alcance de Producer Pal                                                                                                 |
| `getting-help-basic`                             | Los límites de audio que vale la pena decir en voz alta, en el modo de modelo pequeño                                                                                  |
| `barbeat-standard` / `barbeat-basic`             | La guía de la notación de notas bar\|beat (notación predeterminada)                                                                                                    |
| `barbeat-standard-write` / `barbeat-basic-write` | La sintaxis de bar\|beat que solo se usa para _escribir_ notas: repeticiones, corchetes, copia de compases, ejemplos                                                   |
| `stark-standard` / `stark-basic`                 | La guía de la notación de notas stark                                                                                                                                  |
| `stark-standard-write` / `stark-basic-write`     | Símbolos de acorde de stark (`Am`, `G7`, `Ebm7`), solo de entrada, ya que al leer se devuelven las notas literales                                                     |
| `midi-json`                                      | La guía de la notación de notas midi-json                                                                                                                              |

::: warning Los nombres de los fragmentos cambiaron en 2.1.0

Los fragmentos `core-*` (`core-transforms`, `core-devices`,
`core-context-standard`, …) se volvieron a dividir en la lista de arriba, y
`midi-json-standard` / `midi-json-basic` se unieron en un solo `midi-json`. Si
personalizaste alguno de ellos, su archivo en `~/.producer-pal/skills/` ya no se
usa. Producer Pal lo avisa en la vista **Preview** de Skills y en la ventana de
Max. Copia tus cambios al fragmento nuevo que ahora cubra ese material y borra
el archivo antiguo.

Las guías de notación también se dividieron en dos: los fragmentos `-write` de
arriba salieron de `barbeat-standard`, `barbeat-basic`, `stark-standard` y
`stark-basic`. Una versión propia de uno de ellos se sigue cargando, pero lleva
una copia del material de escritura que ahora se distribuye aparte, así que el
modelo lo lee dos veces. Producer Pal lo señala en el propio fragmento en el
editor de Skills, y también en la vista **Preview**. Borra las secciones
duplicadas de tu versión, o sobrescribe también su fragmento `-write`.

:::

## Editar fragmentos {#editing-fragments}

**En la interfaz de chat:** abre el [editor de contexto](/guide/context) (el
botón **Context** de la cabecera) y cambia a la pestaña **Skills**. Elige un
fragmento del desplegable. Aparecen por nombre de archivo (`devices.md`), el
nombre que usa su línea `@include`, con el título y la explicación del fragmento
al lado. Se abre mostrando el valor predeterminado de Producer Pal, y al
escribir en él lo conviertes en tu propia versión, que se guarda automáticamente
sobre la marcha. El botón de la papelera restablece un fragmento y borra tu
versión. La casilla **Include** junto al desplegable saca un fragmento de las
skills por completo. En el desplegable, ✕ marca un fragmento desactivado, ✎ uno
personalizado y ⚠ uno cuya versión integrada ha cambiado desde que lo
personalizaste. **Preview** muestra las skills completas ensambladas tal como
las recibirá la IA. Consulta [Contexto y memoria](/guide/context#skills) para
ver capturas de pantalla.

**En el disco:** las versiones propias son archivos Markdown normales en
`~/.producer-pal/skills/`, con el nombre del fragmento (`devices.md`,
`standard.md`, …). Que exista el archivo es lo que sobrescribe el fragmento;
borra el archivo para restablecerlo. Un fragmento se desactiva con una línea
`enabled: false` en el frontmatter de ese archivo, así que un fragmento
desactivado sin versión propia es un archivo que contiene solo:

```
---
enabled: false
---
```

Edítalos con cualquier editor. La interfaz de chat y los clientes MCP externos
recogen los cambios en la siguiente conversación.

### La directiva `@include` {#the-include-directive}

En el documento **Full skills**, una línea como:

```
@include "./devices.md"
```

se sustituye por ese fragmento (tu versión si existe, si no la integrada).
Algunas reglas:

- `{notation}` en un nombre se sustituye por la notación activa; por ejemplo,
  `@include "./{notation}-standard.md"` se resuelve como `barbeat-standard.md`
  por defecto.
- **Los includes no se anidan.** Solo el documento Full skills puede incluir
  fragmentos; un `@include` dentro de un fragmento se omite con un aviso. Eso es
  lo que mantiene honesto el "borra esta línea, ahorra estos tokens": una línea
  es siempre exactamente un fragmento.
- Un include que nombra un fragmento que no existe se resuelve como nada, con un
  aviso para que una errata (o un fragmento renombrado en una actualización) no
  acorte tus skills sin que te enteres.
- Puedes incluir tus propios archivos: pon `my-style.md` en
  `~/.producer-pal/skills/` y añade `@include "./my-style.md"` al documento Full
  skills.
- Las subcarpetas funcionan: un archivo en
  `~/.producer-pal/skills/drums/backbeat.md` se incluye como
  `@include "./drums/backbeat.md"`.
- Los nombres se limitan a la carpeta de skills, así que una referencia no puede
  salir de ella con `..`, `~` o una `/` al principio.

## Recortar las skills que no necesitas {#trimming-skills-you-don-t-need}

::: tip Desactivar una herramienta ya recorta sus skills

Los fragmentos se dividen según las herramientas, así que al desactivar una
herramienta se quita automáticamente el fragmento que la enseña, la desactives
donde la desactives: la pestaña Tools de la
[interfaz de chat](/guide/chat-ui#tools) (por preset y por subagente), o la
lista de herramientas con la que está configurado un cliente MCP externo.
Desactiva la búsqueda en la librería y la guía de la librería desaparece de las
skills de esa conversación. La dirección también cuenta: una conversación que
puede leer clips pero no crearlos ni actualizarlos conserva el formato de notas
bar\|beat y quita la sintaxis que solo se usa para escribir notas. Recurre al
recorte manual de abajo para las áreas que quieras quitar sin dejar de usar la
herramienta.

:::

Si nunca usas un área entera de Producer Pal, quita sus instrucciones: elige ese
fragmento en la pestaña Skills y desmarca **Include**. Todo lo que conservas
sigue las versiones integradas, y desactivar un fragmento conserva cualquier
versión propia que hayas escrito para él, así que si vuelves a marcar la
casilla, vuelve.

| Si nunca…                                                     | Desactiva                                                                                                                                                               |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Usas ratchets, ecos o modulación con formas de onda           | `transforms-generative`                                                                                                                                                 |
| Editas, borras o eliminas notas que ya están en un clip       | `transforms-editing`                                                                                                                                                    |
| Usas swing, cuantización o matemáticas sobre valores de nota  | `transforms-expressions` **y** `transforms-generative`                                                                                                                  |
| Usas transformaciones para editar notas o parámetros de audio | `transforms-core` **y** los demás fragmentos `transforms-`; el área va junta                                                                                            |
| Buscas en la librería de Live con la IA                       | `library`                                                                                                                                                               |
| Editas Drift, Wavetable, EQ Eight… con la IA                  | `specialized-devices`                                                                                                                                                   |
| Construyes instrumentos Simpler o Drum Rack con la IA         | `devices-write`                                                                                                                                                         |
| Tocas dispositivos con la IA en absoluto                      | `devices`, `devices-write`, `plugins-and-max-devices` **y** `specialized-devices`                                                                                       |
| Dejas que la IA mueva clips o grabe tomas en el Arrangement   | `arrangement-write`                                                                                                                                                     |
| Trabajas en la vista Arrangement con la IA                    | `arrangement` **y** `arrangement-write`                                                                                                                                 |
| Usas el contexto de proyecto o global ni la memoria           | `context-standard`                                                                                                                                                      |
| Pides notas MIDI nuevas, pero quieres que se sigan leyendo    | la mitad de escritura de tu notación y modo (p. ej. `barbeat-standard-write`, `stark-basic-write`); midi-json no tiene, ya que es el mismo formato en ambas direcciones |
| Escribes ni editas notas MIDI en absoluto                     | la guía de tu notación, con su mitad de escritura (p. ej. `barbeat-standard` **y** `barbeat-standard-write`)                                                            |

Los mismos recortes a mano: sobrescribe el fragmento **Full skills (standard)**
y borra la línea `@include` de un fragmento. Ese es el camino cuando además
quieres reordenar secciones o añadir las tuyas, y es la única forma de recortar
los propios documentos Full skills. No tienen casilla **Include**, ya que
desactivar uno dejaría a la IA sin ninguna skill.

::: warning Algunos fragmentos necesitan otro

Algunos fragmentos enseñan un vocabulario cuya sintaxis está en otro sitio. Las
demás guías de transformaciones se basan en `transforms-core`; conservar
`transforms-generative` sin él deja a la IA conociendo `ratchet()` y las formas
de onda pero no la forma de una transformación, lo cual es peor que quitarlas
todas. `devices-write`, `plugins-and-max-devices` y `specialized-devices` están
dentro de `devices` del mismo modo, y lo mismo pasa con `arrangement-write`
dentro de `arrangement` y `automation-write` dentro de `automation`. La mitad de
escritura de cada notación también está dentro de su propia guía:
`barbeat-standard-write` dentro de `barbeat-standard`, `stark-basic-write`
dentro de `stark-basic`, etc. Por eso las filas de arriba van de la más
específica a la más general y dicen qué fragmentos van juntos.

`time-and-values` es el más amplio de todos: define las unidades en las que
cuenta todo lo demás, además de la convención de octavas (C3 = MIDI 60). La guía
de bar|beat, `transforms-core`, `devices` y `working-with-live` se apoyan en él,
así que es mejor dejarlo activado.

Si quitas un fragmento que otro necesita, Producer Pal lo dice: la vista
**Preview** de Skills muestra un aviso, y también la ventana de Max.

:::

::: tip Comprueba el resultado

Después de editar, usa la vista **Preview** de la pestaña Skills para ver el
documento ensamblado, y empieza una conversación nueva para que el cambio surta
efecto. La vista previa muestra por defecto **Enabled tools only**, la vista
filtrada que recibe un chat; desmárcala para ver el documento completo, que es
lo que recibe un cliente MCP externo con todas las herramientas activadas.

:::

::: warning Lo que congela sobrescribir el documento Full skills

Sobrescribir `standard` congela _la propia lista_ en tu copia: si una versión
futura añade un fragmento nuevo, tu documento no lo incluirá hasta que lo
restablezcas o vuelvas a personalizarlo. Los fragmentos que sigues incluyendo
con `@include` no se ven afectados; siguen resolviéndose a las últimas versiones
integradas. Para cambiar lo que _dice_ una sección, sobrescribe ese fragmento en
lugar del documento Full skills.

:::

::: details Modo de modelo pequeño

El modo de modelo pequeño usa el documento `basic`, que ya está muy recortado:
incluye la guía de notación y su mitad de escritura, `object-paths-basic`,
`transforms-basic`, `arrangement-basic`, el fragmento de contexto y
`getting-help-basic`, y escribe directamente una lista corta de reglas
generales. Para personalizarlo, sobrescribe `basic` (o los fragmentos `*-basic`
de notación, rutas de objetos, transformaciones, arrangement, contexto y
getting-help) de la misma forma.

:::
