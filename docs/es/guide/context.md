---
title: Contexto y memoria
description:
  Enseña a Producer Pal cómo es tu proyecto y cuáles son tus gustos. Cómo
  funcionan el contexto de proyecto, el contexto global y la memoria, y cómo
  editarlos.
sourceHash: "e3e9ecb16155bbda"
---

# Contexto y memoria {#context-memory}

Producer Pal recuerda cosas sobre tu música y sobre ti en tres capas, cada una
disponible en todas las conversaciones:

| Capa                     | Responde a                        | Dónde se guarda                                                   |
| ------------------------ | --------------------------------- | ----------------------------------------------------------------- |
| **Contexto de proyecto** | ¿Qué es _este_ Live Set?          | En el dispositivo Max for Live de este proyecto; viaja con el Set |
| **Contexto global**      | ¿Qué quieres siempre?             | En tu ordenador, en `~/.producer-pal/context.md`                  |
| **Memoria**              | ¿Qué ha aprendido la IA sobre ti? | En tu ordenador, un archivo por dato en `~/.producer-pal/memory/` |

`~` es tu carpeta de inicio, así que `~/.producer-pal` es:

- **macOS**: `/Users/you/.producer-pal`
- **Windows**: `C:\Users\you\.producer-pal`

Esa carpeta contiene los archivos de todas las capas, así que puedes abrirla
para editarlos o hacer copias de seguridad directamente.

El contexto de proyecto y el global los escribes tú a mano. La memoria es el
cuaderno propio de la IA: anota datos mientras trabajas, y tú puedes editarlos.
La IA puede editar las tres con la
[herramienta Context](/features/tools#ppal-context).

Las tres llegan a todos los clientes (la [interfaz de chat](/guide/chat-ui)
integrada, clientes MCP externos como Claude Desktop y la
[API REST](/guide/rest-api)) porque viajan junto con el resultado de
`ppal-connect`, sin importar qué vía lo llamó.

## El editor de contexto {#the-context-editor}

El editor tiene una pestaña por capa, más dos pestañas para personalizar las
instrucciones que recibe la IA. Ábrelo desde:

- El botón **Context** en la cabecera de la [interfaz de chat](/guide/chat-ui)
- El botón **Open Editor** en la [pestaña Context](/guide/device#context-tab)
  del dispositivo
- El enlace **Edit Context** junto a la herramienta Context en los ajustes de
  Tools de la interfaz de chat

Todas las pestañas comparten la misma interfaz: los cambios se **guardan
automáticamente** mientras escribes (la cabecera muestra "Saved"), un indicador
de tamaño da el número de caracteres y el coste aproximado en tokens, y los
botones de importar (⬆) / exportar (⬇) leen y escriben archivos markdown.
También puedes arrastrar un archivo `.md` al editor. La IA y el editor se
mantienen sincronizados: si la IA escribe mientras tienes una pestaña abierta,
aparece un aviso que ofrece recargar.

## Project {#project}

<img src="/img/producer-pal-context-project.png" alt="Pestaña Project" width="700"/>

Notas sobre el Live Set en el que estás trabajando: su género y tempo, cómo está
organizado el arreglo, qué hace cada pista y las reglas que quieres que se
sigan.

El contexto de proyecto se guarda en el dispositivo Producer Pal de este
proyecto, así que viaja con el Live Set. También se copia en un archivo de la
carpeta de tu Live Project, así que sobrevive si borras o actualizas el
dispositivo. Es el mismo texto que la
[pestaña Context](/guide/device#context-tab) del dispositivo; el dispositivo lo
muestra en un cuadro pequeño, y el editor le da espacio.

Esa copia es un archivo `Producer Pal Project Context.md` (un solo archivo,
compartido por todos los Sets de la carpeta), que se restaura la primera vez que
la IA usa una herramienta en un dispositivo nuevo. Es una copia de seguridad, no
la fuente principal: normalmente nunca lo tocas, y puedes borrarlo sin problema.
(A diferencia de las dos capas siguientes, este es el único archivo de contexto
que vive con tu proyecto en lugar de en `~/.producer-pal`.) Consulta
[cuándo una actualización aún puede perderlo](/support/known-issues#recent-project-context-can-be-lost-on-a-device-upgrade-pre-2-1-0-devices).

Que trate del proyecto, no de ti. "El bombo siempre a negras" va aquí; "Siempre
trabajo en la menor" va en Global.

## Global {#global}

<img src="/img/producer-pal-context-global.png" alt="Pestaña Global" width="700"/>

Notas que se aplican a todo lo que haces: los géneros y tempos en los que
trabajas, tus hábitos de producción, las convenciones que quieres que la IA
respete y las cosas que nunca quieres que haga.

El contexto global se guarda en tu ordenador, así que te acompaña de un proyecto
a otro y un Live Set nuevo empieza con tus preferencias ya aplicadas.

::: tip La IA no puede sustituir ninguna de las dos capas solo con su propia edición

Cuando la IA edita el contexto Project o Global, reescribe el documento entero,
así que un modelo que enviara solo su dato nuevo sustituiría todo lo demás por
él. Producer Pal descarta una escritura que no conserva nada de lo que ya hay y
le pide a la IA que vuelva a enviar el contenido existente junto con lo que
añade. Es una red de seguridad contra la sustitución completa, no una
comprobación de fusión: una escritura que conserva parte de tus notas y elimina
el resto se aplica igualmente. Vaciar una capa a propósito sigue funcionando,
desde el editor o pidiéndole a la IA que la borre.

:::

## Instructions {#instructions}

<img src="/img/producer-pal-context-instructions.png" alt="Pestaña Instructions" width="700"/>

El system prompt de la interfaz de chat integrada. Viene con uno predeterminado
(visible en el editor, con su tamaño) que le dice a la IA que actúe como
asistente de composición musical y que use sus herramientas en lugar de
preguntarte detalles que podría consultar.

Empieza a escribir para hacerlo tuyo: la primera edición convierte el
predeterminado en tu propia copia editable, y el botón de la papelera lo
restablece al predeterminado. Solo la interfaz de chat integrada lo usa. Las
apps externas como Claude Desktop o Claude Code traen su propio system prompt.

::: warning Esto sustituye, no añade

Las instrucciones personalizadas sustituyen por completo a las predeterminadas.
Si quieres que la IA siga comportándose como el asistente de Producer Pal, edita
las predeterminadas en lugar de borrarlas y empezar de cero. Para _añadir_ una
preferencia, usa el contexto global. Para eso está.

:::

## Skills {#skills}

<img src="/img/producer-pal-context-skills.png" alt="Pestaña Skills" width="700"/>

Las **Producer Pal Skills** son las instrucciones que recibe la IA al
conectarse: cómo escribir notas, editar clips, construir instrumentos y buscar
en tu librería. La pestaña Skills te permite sustituir cualquier fragmento de
ellas por tu propia versión, o dejar uno fuera por completo. El desplegable
elige un fragmento y muestra cada uno por su nombre de archivo, el mismo nombre
que usa una línea `@include`, y el archivo en el que se guarda tu versión; el
título del fragmento y una explicación de una línea aparecen al lado. Cada uno
se abre mostrando el texto predeterminado de Producer Pal, y al escribir en él
lo conviertes en tu propia versión. La casilla **Include** junto al desplegable
quita ese fragmento de lo que recibe la IA, y conserva tu versión para cuando lo
vuelvas a activar.

Los fragmentos personalizados se marcan con ✎ en el desplegable, con ✕ si están
desactivados y con ⚠ si el original cambió en una versión más reciente de
Producer Pal después de que lo personalizaras (tu versión se sigue aplicando; la
marca solo te dice que ahora está desactualizada). ⚠ también marca un fragmento
cuyo archivo no se puede leer (ábrelo para ver por qué), y una versión
personalizada antigua que repite texto que Producer Pal ahora envía en un
fragmento aparte, de modo que la IA lo lee dos veces (ábrelo para ver cómo
arreglarlo).

Una vez que has personalizado un fragmento, **Show default** pone el original
junto a tu versión para que veas qué cambiaste:

<img src="/img/producer-pal-context-skills-customized.png" alt="Un fragmento de skills personalizado" width="700"/>

- **Your override** (izquierda) es editable y se guarda automáticamente
- **Default** (derecha) es el original, con **Copy** para copiar su texto y
  **Hide** para volver a una sola columna
- El botón de la papelera junto a "Your override" restablece el fragmento y
  borra tu versión

El botón del ojo al final de la fila de controles muestra lo que la IA recibe de
verdad: el documento completo montado para una notación y un tamaño de modelo
concretos, con tus versiones aplicadas. El fragmento de librería personalizado
de arriba aparece aquí en su sitio, justo donde se incluye:

<img src="/img/producer-pal-context-skills-preview.png" alt="Vista previa de Skills" width="700"/>

La insignia ★ marca la combinación que usan tus ajustes actuales, y el indicador
de tamaño explica por qué conviene recortar: todo lo que hay aquí se envía en
cada conversación. **Enabled tools only** deja fuera las secciones que no usaría
ninguna herramienta que tengas activada, que es lo que recibe una conversación
nueva; desmárcala para leer una sección cuyas herramientas están desactivadas
ahora. El botón `< >` vuelve a la edición.

Consulta [Personalizar Skills](/guide/customizing-skills) para ver cómo encajan
los fragmentos y cómo quitar áreas enteras que nunca usas.

## Memory {#memory}

<img src="/img/producer-pal-context-memory.png" alt="Pestaña Memory" width="700"/>

La memoria es el cuaderno propio de la IA sobre ti, que se conserva entre
proyectos. Mientras que el contexto global es un bloque de texto que escribes
tú, la memoria es una lista de pequeños datos que la IA escribe a medida que los
aprende ("nunca quieres los hats cuantizados a rajatabla"), guardados en un
archivo por dato.

Cada entrada tiene tres partes:

- **Name**: un identificador corto, y el nombre del archivo en
  `~/.producer-pal/memory/`
- **Description**: un recordatorio de una línea
- **Memory**: el dato en sí

A la IA solo se le envían los **nombres y descripciones** en cada conversación,
como índice. Lee una entrada completa solo cuando la descripción sugiere que es
relevante. Eso es lo que mantiene barata una memoria que crece: cien datos
cuestan cien líneas, no cien textos completos.

::: tip Escribe descripciones que sirvan de gancho, no títulos

La descripción es lo _único_ que la IA ve siempre, así que tiene que decir
cuándo importa ese recuerdo. "No le gustan los hi-hats cuantizados de forma
rígida; quiere swing" merece una consulta. "Cosas de hi-hats" no.

:::

Usa **New memory** para añadir una entrada tú mismo, haz clic en una para
editarla y usa el botón de la papelera para borrarla. Cambiar el nombre de una
entrada cambia el nombre de su archivo.

::: details La memoria en Small model mode

[Small model mode](/features#small-model-mode) desactiva la memoria: el índice
no se envía, y la IA solo puede leer y escribir el contexto de proyecto y el
global. Los modelos más pequeños funcionan mejor con menos piezas en movimiento,
y el paso de cargar la memoria bajo demanda es uno que suelen saltarse.

:::

## Qué ve la IA al conectarse {#what-ai-sees-when-it-connects}

Al conectarse, las tres capas se adjuntan al resultado en orden: tu contexto de
proyecto, luego tu contexto global y luego el índice de memoria. Las Skills y
las capas de contexto se envían todas al principio (igual que tus instrucciones
de sistema personalizadas, en la interfaz de chat integrada), así que si una
conversación empieza antes de que hagas un cambio, inicia una **conversación
nueva** para que el cambio surta efecto.

Para que la IA no lea una capa, vacíala. Para que la IA no _escriba_ en ninguna
de ellas, desactiva la herramienta Context (la casilla **Context** en los
[ajustes de Tools](/guide/chat-ui#tools) de la interfaz de chat; otros clientes
MCP tienen su propia forma de desactivar una herramienta).
