---
title: "Ejemplos de uso: IA para Ableton Live"
description:
  Qué decirle a Producer Pal. Ejemplos de prompts para explorar tu Live Set,
  crear pistas, editar MIDI, hacer arreglos y trabajar con samples.
sourceHash: "4e00ee9a371d00e2"
---

# Ejemplos de uso {#usage-examples}

Producer Pal es un asistente para el Live Set en el que ya estás trabajando.
Puede escribir MIDI desde cero, pero eso es la parte más pequeña de lo que hace.
También lee tu Set, configura pistas y dispositivos, edita lo que ya hay,
organiza clips y encuentra samples.

Cosas que puedes decir, una vez que hayas
[instalado Producer Pal](/installation):

## Empieza aquí {#start-here}

### Conéctate a Ableton {#connect-to-ableton}

Empieza un chat así:

> conéctate a Ableton

Si Ableton Live o el dispositivo Max for Live Producer Pal no están en marcha,
la IA te lo dirá. Cuando estén en marcha, di "inténtalo de nuevo" o empieza una
conversación nueva.

### Descubre lo que puede hacer {#see-what-it-can-do}

Deja que la IA te lo cuente ella misma:

> ¿qué cosas puedes hacer con tus herramientas de Ableton Live?

### Explora tu Set {#look-around-your-set}

Aquí no se genera nada. Producer Pal solo lee:

> ¿qué hay en mi Live Set?

> ¿qué dispositivos hay en la pista de bajo y cómo están configurados?

> ¿qué clips hay en la escena 3?

### Deja que la IA configure Producer Pal {#let-the-ai-set-up-producer-pal}

Si te conectas con `npx producer-pal` o con la extensión de Claude Desktop, la
IA puede instalar el [Remote Script](/guide/remote-script) por ti:

> conéctate a Ableton y configura Producer Pal por mí

Te pregunta antes de añadir el dispositivo a tu Live Set, y tendrás que
reiniciar Live y elegir **Producer Pal** como Superficie de control. Consulta
[Remote Script](/guide/remote-script#install-by-asking-the-ai).

## Configura el contexto del proyecto {#set-up-project-context}

Es lo que más rendimiento te da, y lo más fácil de saltarse. Producer Pal
recuerda cosas en [tres capas](/guide/context): **contexto del proyecto** (qué
es este Set), **contexto global** (lo que siempre quieres) y **memoria** (lo que
la IA ha aprendido sobre ti). Los dos contextos se envían en cada conversación,
junto con un índice de las memorias, que la IA lee completas cuando son
relevantes. Así la IA empieza conociendo tu proyecto en lugar de preguntar.

Puedes escribirlos a mano en el
[editor de contexto](/guide/context#the-context-editor), o simplemente decírselo
a la IA:

> guarda esto en el contexto del proyecto: este tema es un neurofunk a 140 bpm
> en fa menor. "Reese" es la pista principal de bajo y su patch nunca debe
> redispararse a mitad de frase. Mantén la intro despejada.

> añade al contexto del proyecto: el arreglo es intro (1-16), drop (17-48),
> breakdown (49-64)

El contexto del proyecto viaja con el Live Set. Se guarda en el dispositivo, así
que sigue ahí cuando vuelvas a abrir el proyecto mañana.

Para lo que vale para todo lo que haces, usa el contexto global:

> recuerda de forma global: trabajo en loops de 4 compases, odio los hi-hats con
> cuantización estricta y nunca quiero que toques mi cadena master

Luego, en una conversación nueva, días después:

> ¿qué sabes de este proyecto?

::: tip Proyecto vs. global

"El bombo se queda en four-on-the-floor en este tema" es contexto del proyecto.
"Siempre trabajo en la menor" es global. Si también lo querrías en tu próximo
Set, es global.

:::

La IA también escribe entradas de [memoria](/guide/context#memory) por su cuenta
a medida que capta tus preferencias, y puedes pedírselo:

> recuerda que me gustan las cajas con un clap superpuesto unos 10 ms más tarde

## Crea pistas y dispositivos {#build-tracks-and-devices}

Monta una cadena de señal conversando:

> crea una pista MIDI llamada "Lead de sintetizador"

> añádele un instrumento Wavetable

> pon el corte del filtro en 800 Hz y añade un Echo después

> silencia esa pista y ponle color morado

Producer Pal conoce los dispositivos nativos de Live, incluidos los
[controles específicos de cada dispositivo](/features/tools#ppal-update-device)
para Drift, Wavetable, Simpler, Meld, Compressor, EQ Eight, Hybrid Reverb, Roar
y Spectral Resonator.

## Trabaja con samples {#work-with-samples}

Explora y usa audio de tu librería:

> muéstrame los samples de batería disponibles

> búscame un loop de rhodes

> crea un clip de audio con ese sample de bombo en la pista Batería

> súbele el tono 5 semitonos y ponlo en loop

## Edita lo que ya tienes {#edit-what-you-already-have}

La mayor parte del trabajo no es generar una parte. Es arreglar la que ya está.
Todo esto actúa sobre MIDI existente, usando
[transformaciones](/features/midi-notation#transforms):

**Groove y timing:**

> añade swing a los hi-hats cerrados

> es un poco demasiado, baja la cantidad de swing

> cuantiza los hi-hats a la cuadrícula de semicorcheas, pero no toques el bombo

**Dinámica:**

> añade un crescendo a los hi-hats en los dos últimos tiempos del último compás

> aleatoriza un poco las velocidades de la caja

> aplica un LFO de velocidad a los hi-hats

**Articulación:**

> reduce a la mitad la duración de todas las notas

> aplica legato a la melodía

Funcionan en cualquier clip MIDI (batería, melodías, acordes) y pueden afectar a
notas según su altura o un rango de tiempo.

## Automatiza {#automate}

Necesita el [Remote Script](/guide/remote-script). Escribir automatización
requiere Live 12.4 o posterior. Más en
[Automatización de clips](/guide/automation).

> haz un fade in del volumen del clip de pad durante los cuatro primeros
> compases

> haz un barrido ascendente de la frecuencia del Auto Filter en el clip de bajo
> a lo largo de los ocho compases

> lee la automatización del clip de la pista 2, escena 1

## Deshacer y rehacer {#undo-and-redo}

Necesita el [Remote Script](/guide/remote-script). Casi cada petición es un solo
paso de deshacer en Live
([algunas son dos](/support/known-issues#undo-redo-behavior)):

> deshaz eso

> deshaz las tres últimas cosas que hiciste

> pensándolo bien, rehazlo

El historial de Live incluye tus propias ediciones, así que deshacer puede
revertir algo que hiciste tú.

## Convierte audio en MIDI {#turn-audio-into-midi}

Necesita el [Remote Script](/guide/remote-script). Live detecta las notas y las
pone en una pista MIDI nueva:

> convierte el loop de batería a MIDI

> convierte el clip de voz en una melodía en una pista MIDI nueva

> convierte el sample de acordes de la pista 3 en armonía

## Haz arreglos {#arrange}

Construye la estructura del tema en la vista Arrangement:

> copia el loop de batería de la vista Session al arreglo en el compás 17 y
> repítelo hasta el compás 48

> duplica ese clip en el compás 13

> divide el clip en el compás 9

> añade un locator llamado "drop" en el compás 17

Producer Pal funciona tanto en la vista Session como en la vista Arrangement.
Usa Session para improvisar y probar ideas, y luego pasa a Arrangement para la
estructura del tema, o empieza directamente en Arrangement si lo prefieres.

## Genera partes {#generate-parts}

Cuando sí quieras que la IA escriba MIDI, sé específico. Cuanto mejor describas
lo que quieres, mejor será el resultado:

> en la pista de acordes, genera una progresión de 4 acordes en redondas

> genera una línea de bajo que acompañe esa progresión de acordes

> me gusta, haz algunas variaciones

> es bastante repetitivo, ¿puedes añadir algunos fills de batería en los últimos
> tiempos?

Configura una escala y una tonalidad en tu Live Set y Producer Pal las respeta
al generar acordes, bajos y melodías, o simplemente dile qué escala usar.

### Desarrollo melódico {#melodic-development}

Crea variaciones a partir de una idea simple con transposición dentro de la
escala:

> amplía la melodía de 2 compases a una de 8 compases copiando los compases,
> para que cada repetición se pueda editar por separado

> en los compases 3 y 4, sube las notas un grado de la escala. En el 5 y el 6,
> súbelas tres grados, y sube la última repetición cuatro grados

Así se construye una melodía que sube por la escala a lo largo de las
repeticiones, una forma habitual de crear tensión y arco en una frase.

### Superponer varios patrones en un instrumento {#layering-multiple-patterns-on-one-instrument}

Puedes enrutar varias pistas MIDI al mismo instrumento, para patrones complejos
o polirrítmicos:

- **Batería en capas**: crea un patrón de bombo, di "superpón otra pista a la
  batería", añade ahí las cajas y luego otra capa para los hi-hats. Lanza
  distintas combinaciones de clips para arreglos dinámicos.
- **Polirritmos**: crea un patrón de 3 compases, superpón otra pista y pide un
  clip de 4 compases en la nueva pista. Los dos se desfasan entre sí y vuelven a
  coincidir cada 12 compases.

## Trabaja en un Set completo {#work-in-a-full-set}

En un Set que ya tiene mucho contenido, di dónde van las partes nuevas y qué no
hay que tocar.

### Remezcla a partir de stems {#remix-around-stems}

Primero pon los stems del tema en sus propias pistas de audio:

> crea una nueva versión del estribillo alrededor del stem de voz. pon batería y
> bajo nuevos debajo, en pistas nuevas

La IA puede copiar secciones de los stems a otros lugares, transponerlas y
escribir MIDI alrededor de ellas. Producer Pal no separa un tema en stems ni
detecta la tonalidad o el tempo a partir del audio, así que importa tú los stems
y dale ambos datos, o configúralos en tu Set.

### Añade una parte dentro de un grupo {#add-a-part-inside-a-group}

> añade una pista MIDI nueva para un sub bajo dentro de mi grupo de bajo

La pista nueva se inserta antes de una pista que ya está en el grupo, así que no
puede ser la última del grupo. Producer Pal
[no puede mover pistas existentes a un grupo](/features/limitations#tracks-can-t-be-grouped-or-ungrouped).

### Prueba dos versiones en paralelo {#try-two-versions-side-by-side}

> haz una copia de mi pista de voz sin sus clips, pon en ella una versión
> troceada y silencia la copia

La original conserva la voz completa. La copia conserva los dispositivos de la
pista, y la copia de una pista agrupada se queda en el grupo. Cambia entre ellas
con los botones de activar/desactivar de las pistas.

### Crea una transición en un locator {#build-a-transition-at-a-locator}

Añade un locator donde deba empezar la transición y luego usa su nombre:

> a partir del locator llamado "transición", crea una transición de 8 compases
> hacia la siguiente sección en pistas nuevas, usando fragmentos de la voz

El nombre de un locator sirve en lugar de un número de compás. Di cuánto quieres
que dure, o puede que salga más larga de lo que esperabas. En un Set con cambios
de compás,
[las posiciones del arreglo son incorrectas](/features/limitations#time-signature-changes-aren-t-visible).

### Reparte el trabajo entre agentes {#split-the-work-between-agents}

> necesitamos una segunda versión de este tema. dale la batería, la música y las
> voces a un agente distinto cada una, cada uno en sus propias pistas

Esto requiere una app de IA que pueda ejecutar varios agentes a la vez, como un
agente de programación, o los [Subagents](/features#subagents) experimentales de
la interfaz de chat. Producer Pal aplica sus cambios de uno en uno, así que un
cambio grande hace esperar a los demás. Añadir una pista desplaza las posiciones
de las pistas que van después, así que haz que se creen las pistas nuevas antes
de repartir el trabajo.

## Consejos {#tips}

**Haz siempre copias de seguridad y guarda a menudo.** No dejes a la IA suelta
en un tema serio que te importe sin haber guardado antes una copia de seguridad.
Producer Pal puede sobrescribir y borrar cosas. Si avanzas bien, guárdalo antes
de perderlo.

**Mantén pequeña la ventana de contexto.** Empieza conversaciones nuevas cuando
un chat se alargue (basta con decir "conéctate a Ableton" otra vez), y guarda lo
que valga la pena en el [contexto del proyecto o la memoria](/guide/context)
para que una conversación nueva empiece informada en lugar de tener que
explicarlo todo de nuevo.

**Usa el razonamiento con moderación.** Para tareas especialmente complejas, el
"extended thinking" o un "high reasoning effort" pueden ayudar, aunque suele ser
excesivo y consume los límites de uso más rápido.

Para la referencia completa de funciones, consulta la
[página de funciones](/features), y para las limitaciones conocidas, consulta
[Limitaciones](/features/limitations).
