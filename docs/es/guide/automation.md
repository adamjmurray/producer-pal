---
title: Automatización de clips con IA en Ableton Live
description:
  Pide a Producer Pal que automatice volumen, panorama, envíos y parámetros de
  dispositivos en clips de Session y Arrangement. Qué puede hacer, qué no y cómo
  pedirlo.
sourceHash: "f484db9b33d4ef08"
---

# Automatización de clips {#clip-automation}

Producer Pal puede leer y escribir automatización en tus clips: **volumen**,
**panorama** y **envíos** del mezclador, y **parámetros de dispositivos**.
Pídelo con palabras sencillas, como "haz que el pad entre con un fundido durante
los primeros cuatro compases".

Necesita el [Remote Script](/guide/remote-script). Escribir automatización
también requiere Live 12.4 o posterior. En Live 12.3, leerla y borrarla sigue
funcionando.

## Clips de Session {#session-clips}

Un clip de Session guarda su propia automatización (envolventes de clip).
Producer Pal puede leerla, escribirla y borrarla, y viaja con el clip cuando lo
duplicas.

Al leerla, te avisa cuando las envolventes de un clip de audio sin warp no se
van a reproducir, y cuando un clip tiene envolventes que Producer Pal no puede
ver (modulación, Gain o MIDI CC).

## Clips de Arrangement {#arrangement-clips}

También puedes escribir automatización en clips de Arrangement. En la vista
Arrangement, la automatización pertenece a la _pista_, no al clip, así que
Producer Pal escribe el carril de automatización de la pista justo en el tramo
que ocupa el clip. De ahí se derivan algunas cosas:

- **No puede volver a leer los puntos ni borrarla.** La API de Live no muestra
  la automatización de Arrangement de una pista (Producer Pal sí sabe qué
  parámetros tienen carril). Para cambiarla, escríbela de nuevo: eso sobrescribe
  el carril en el tramo del clip. Cuando el clip termina, el carril vuelve a su
  valor anterior.
- **La automatización se queda en la pista.** Si mueves el clip, la
  automatización se queda donde estaba. Automatiza el arreglo al final, cuando
  los clips ya no se muevan.
- **El clip recibe un ID nuevo.** El clip en sí (notas, audio, ajustes) se
  conserva.
- **Desactiva antes Lock Envelopes.** Con **Options > Lock Envelopes** activado,
  Live deja la automatización donde está y lo que escribe Producer Pal no llega
  a la pista. Producer Pal lo avisa cuando puede detectarlo, pero no siempre
  puede: si parece que no pasa nada, revisa este ajuste. Lo mismo vale al copiar
  un clip de Session automatizado a la vista Arrangement.

Copiar un clip de Session automatizado a la vista Arrangement también escribe su
automatización en la pista, en el tramo de la copia. Para cada parámetro que el
clip automatiza, eso sustituye lo que había en el carril en ese tramo. Los
carriles de otros parámetros, y el carril fuera del tramo, se conservan. Una
copia más larga que el clip repite su automatización en bucle, igual que en la
reproducción.

### Automatización anulada {#overridden-automation}

Si mueves un parámetro a mano, o pides un valor nuevo para un parámetro que
tiene automatización en el Arrangement, Live ignora todo el carril hasta que
pulsas **Re-Enable Automation**. Producer Pal lo avisa cuando lo que escribe
provoca esto. Al escribir una envolvente nueva, se vuelve a activar la
automatización del parámetro automáticamente.

Más detalles:
[La automatización de Arrangement sustituye el carril en el tramo del clip](/features/limitations#arrangement-automation-replaces-the-lane-over-the-clip)
y
[Algunos movimientos eliminan las envolventes de clip](/features/limitations#some-moves-drop-clip-envelopes).

## Plug-ins con control total {#hosted-plug-ins}

Los parámetros de un plug-in añadido con [control total](/guide/plugins) también
se pueden automatizar. Live los muestra con nombres de ranura genéricos, como
"Slot 002". Consulta
[Control total de plug-ins: automatización](/guide/plugins#automation).

## Expresión por nota (MPE) {#mpe}

Producer Pal puede hacer bend, presión o slide en una sola nota de un acorde
mientras las demás se quedan igual. Lo hace con **PPal MPE Adapter**, un efecto
MIDI Max for Live que tiene sus propios parámetros Bend, Pressure y Slide para
cada altura. Las curvas son automatización de clip normal sobre esos parámetros.

Además del Remote Script y Live 12.4, necesitas:

- **Un instrumento compatible con MPE**, como Wavetable, en la misma pista y
  después del adaptador. La IA puede añadir el adaptador por ti.
- **El adaptador en tu Librería de usuario.** Se instala con Producer Pal. Si
  falta, instálalo desde **Settings → Installation** en la interfaz de chat, o
  pide a la IA que instale Producer Pal.
- **Un rango de bend que coincida.** El **Bend Range** del adaptador (de 1 a 48
  semitonos, 48 por defecto) debe ser igual al rango de bend por nota del
  instrumento, o los bends caerán en la altura equivocada.

Algunas cosas que conviene saber:

- **Una curva pertenece a una altura, no a una nota.** Da forma a todas las
  notas de esa altura en el clip mientras dura. Si transpones las notas, las
  curvas se quedan en las alturas anteriores.
- **Está pensado para sumarse al MPE que ya tienen las notas**, grabado desde un
  controlador o dibujado en Live. Producer Pal no puede ver ni editar ese MPE, y
  [algunas ediciones de notas lo eliminan](/features/limitations#replacing-a-note-removes-its-mpe).
  Las curvas del adaptador no se guardan en las notas, así que las ediciones de
  notas no las tocan.
- **Copiar el clip a otra pista elimina las curvas**, como con cualquier
  automatización de dispositivo. Duplicar la pista entera las conserva.
- **La sincronización no tiene precisión de muestra.** Los valores se actualizan
  cada 10 ms.

## Prueba a pedir {#try-asking}

- "Lee la automatización del clip de la pista 2, escena 1."
- "Haz un fundido de entrada del volumen del clip del pad durante los primeros
  cuatro compases."
- "Sube la frecuencia del Auto Filter en el clip del bajo a lo largo de los ocho
  compases."
- "Mueve el panorama del clip del hi-hat despacio de izquierda a derecha."
- "Añade un crescendo en el envío 1 en el último compás del clip de voz."
- "Borra la automatización de volumen de ese clip de Session."
- "Haz un bend de dos semitonos hacia arriba solo en la nota más aguda de ese
  acorde durante el primer compás."
- "Añade un aumento lento de presión al E3 del clip del pad."

## Cómo se escribe {#how-it-s-written}

Para los curiosos: la IA escribe cada línea de automatización como un parámetro
más una lista de puntos, con las mismas posiciones `bar|beat` que las notas. Los
puntos se unen con:

| Unión | Significado                                                                                        |
| ----- | -------------------------------------------------------------------------------------------------- |
| `/`   | rampa recta hasta el siguiente punto                                                               |
| `_`   | mantiene el valor y salta en el siguiente punto                                                    |
| `~N`  | rampa curva, `N` de -1 a 1: por encima de la línea recta si es positivo, por debajo si es negativo |

Por ejemplo, `1|1 0 / 3|1 0.8 _ 4|1 0.2 ~0.5 5|1 1` sube de 0 a 0.8 en dos
compases, lo mantiene hasta el compás 4, salta a 0.2 y luego sube en curva hasta
1 en el compás 5.

- **Un valor sin más es bruto**, normalmente de 0 a 1, no en las unidades que
  muestra Live (un filtro en Hz, un porcentaje). Un volumen de mezclador de 0.85
  equivale a 0 dB. El panorama va de -1 (todo a la izquierda) a 1 (todo a la
  derecha).
- **Un valor entre paréntesis es lo que muestra Live**:
  `1|1 (-12 dB) / 3|1 (0 dB)`, `(2 kHz)`, o una opción por su nombre, como
  `(High-pass)`. Una rampa entre dos de ellos sigue siendo una línea recta en
  valores brutos, así que puede no verse recta en las unidades de Live.
- **La rueda de modulación, el pitch bend y otros MIDI CC** se automatizan con
  el efecto MIDI CC Control de Live, colocado antes del instrumento. Sus valores
  usan el rango MIDI (de 0 a 127; pitch bend de -64 a 64), no de 0 a 1.
- **Cada línea sustituye la envolvente completa de ese parámetro.** En un clip
  de Session, una línea vacía la borra.
- **En un clip de Arrangement**, el compás 1 es donde empieza el clip. Los
  puntos recorren el clip una sola vez, aunque esté en bucle.
- **Los clips de audio de Session deben tener warp.** Un clip de audio sin warp
  no puede reproducir envolventes, así que no se permite escribirlas hasta que
  actives el warp. Los clips de Arrangement no lo necesitan, porque su
  automatización está en la pista.

Los ajustes de las herramientas son `include: ["envelopes"]` en
[Read Clip](/features/tools#ppal-read-clip) y `envelopes` en
[Update Clip](/features/tools#ppal-update-clip). La lectura de envolventes solo
funciona en clips de Session.
