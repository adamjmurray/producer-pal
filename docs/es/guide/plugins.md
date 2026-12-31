---
title: Control total de plug-ins en Ableton Live
description:
  Deja que Producer Pal lea, ajuste y automatice cada parámetro de un plug-in
  VST3, AU o VST2, sin mapear nada a mano. Qué necesita, qué funciona y sus
  límites.
sourceHash: "15913f2185ac16c7"
---

# Control total de plug-ins {#full-plug-in-control}

Live solo deja que Producer Pal acceda a los parámetros de plug-in que mapeas a
mano en el modo Configure (consulta
[Limitaciones](/features/limitations#vst-au-plug-in-internals-can-t-be-controlled-directly)).
Un plug-in añadido con **control total** no tiene ese límite: la IA puede leer,
ajustar y automatizar cada parámetro, sin mapeo.

Funciona cargando el plug-in dentro de un contenedor, un dispositivo Max for
Live propio que se instala con Producer Pal.

Pídelo cuando añadas un plug-in, por ejemplo "añade Serum 2 a la pista de bajo
con control total". La IA también lo usa por su cuenta cuando le pides que
ajuste o automatice los parámetros de un plug-in.

La contrapartida está en la automatización: un parámetro necesita una de las
ranuras del contenedor antes de poder automatizarse, y Live muestra los carriles
como "Slot 001" y así sucesivamente en lugar del nombre del parámetro. Consulta
[Automatización](#automation) más abajo.

## Qué necesitas {#what-you-need}

- El [Remote Script](/guide/remote-script)
- Live 12.4 o posterior
- Los dos dispositivos contenedores, **PPal Plug-in Effect** y **PPal Plug-in
  Instrument**. Se instalan con Producer Pal, en tu Librería de usuario. Si
  falta alguno, instálalo desde **Settings → Installation** en la interfaz de
  chat, o pide a la IA que instale Producer Pal. El navegador de Live puede
  tardar unos segundos en verlos.

## Qué funciona {#what-works}

- **Formatos:** instrumentos y efectos VST3, AU y VST2. Cuando un plug-in está
  instalado en varios formatos, Producer Pal usa VST3, luego AU y luego VST2.
  Pide un formato por su nombre para cargar ese en su lugar.
- **Cada parámetro**, leído y ajustado en las propias unidades del plug-in, por
  número o por el texto que muestra (`"1/16"`, `"-6 dB"`). Un valor que el
  plug-in nunca muestra, o uno en una unidad que no usa (`"500 ms"` en una
  frecuencia), se rechaza, indicando lo que sí muestra. Una unidad incorrecta
  puede
  [colarse](/support/known-issues#a-value-in-the-wrong-unit-can-be-set-without-a-warning)
  en ajustes que muestran números sin unidad o duraciones de nota. Cuando un
  plug-in da el mismo nombre a varios parámetros, Producer Pal numera los
  repetidos: "Attack", "Attack (2)".
- **Automatización:** la IA puede automatizar los parámetros del plug-in en los
  clips. Consulta [Automatización](#automation) más abajo.
- **Ventana del plug-in:** el contenedor tiene un botón **Open Plug-in** que
  abre la ventana propia del plug-in. Si cambias el nombre del dispositivo, el
  contenedor también muestra el nombre del plug-in junto al botón.
- **Guardado:** los ajustes del plug-in se guardan con tu Set, y una pista o un
  dispositivo duplicado los conserva.
- **Racks:** un plug-in con control total puede ir dentro de una cadena de un
  rack.
- **Latencia:** Live compensa la latencia del plug-in y la sigue cuando el
  plug-in la cambia.

## Límites {#limits}

- **Un plug-in que ya está en tu Set no se puede pasar a control total, ni al
  revés.** La API de Live no puede leer ni ajustar los ajustes de un plug-in
  cargado de forma normal, así que no se trasladarían. Para cambiarlo, guarda un
  preset en la ventana propia del plug-in, pide a la IA que añada el plug-in de
  la otra forma, carga el preset en el nuevo y borra el antiguo.
- **Un plug-in instalado mientras Live está abierto** puede aparecer en el
  navegador de Live antes de que la base de datos de plug-ins de Live lo tenga.
  Reinicia Live para añadir un nuevo plug-in VST3 o VST2 con control total.
- **Solo estéreo.** Live recibe las dos primeras salidas de un instrumento
  multisalida, y un efecto no recibe entrada de sidechain.
- **Solo lo que el plug-in expone.** Producer Pal accede a los parámetros que un
  plug-in ofrece al host. Todo lo demás, incluida la carga de los presets del
  plug-in, solo está en la ventana propia del plug-in.
- **No compatibles:** plug-ins AUv3, plug-ins shell VST2 (como WaveShell de
  Waves) y efectos MIDI AU.
- **Un plug-in que ignora su estado guardado** al abrir el Set se queda con ese
  estado conservado hasta que cambies el plug-in: tu cambio se guarda, encima
  del sonido guardado. Si suena mal, vuelve a abrir el Set antes de cambiar
  nada.
- **Deshacer** revierte todo el estado anterior del plug-in de una vez, no un
  parámetro cada vez.
- **Ajustar un valor recorre el parámetro.** Para ajustar un valor en las
  unidades del plug-in, Producer Pal mueve el parámetro por su rango durante un
  momento para encontrarlo, lo que puede oírse si está sonando audio a través
  del plug-in. Un parámetro que funciona como botón, como "Next Preset",
  reaccionaría a cada paso, así que
  [algunos están bloqueados](#blocked-parameters).
- **Compartir un Set:** la otra persona necesita Max for Live, el plug-in y el
  dispositivo contenedor. **Collect All and Save** de Live copia los
  contenedores que usa el Set en su carpeta de proyecto, siempre que su opción
  de Librería de usuario esté activada (la opción por defecto de Live). Esas
  copias impiden añadir nuevos plug-ins con control total en ese Set: consulta
  [Problemas conocidos](/support/known-issues#full-control-fails-after-collect-all-and-save).

## Parámetros bloqueados {#blocked-parameters}

Algunos plug-ins, como los de Arturia, tienen parámetros que actúan como
botones: preset siguiente, o añadir a favoritos. Ajustar uno lo pulsaría más de
100 veces, así que Producer Pal se niega a ajustar cualquier parámetro que lleve
"preset" en su nombre.

Puedes cambiar lo que se bloquea en `~/.producer-pal/settings.json`. Abre el
archivo en un editor de texto, o créalo si no existe, y conserva todo lo demás
que ya tenga:

```json
{
  "blockedPluginParams": ["preset", "randomize"]
}
```

- Un parámetro se bloquea cuando su nombre contiene cualquiera de estos textos,
  en mayúsculas o minúsculas.
- Tu lista sustituye a la integrada, así que mantén `"preset"` en ella salvo que
  quieras que se ajusten los parámetros de preset. Una lista vacía (`[]`) no
  bloquea nada.
- Para aplicar un cambio, haz clic en **Stop** y luego en **Start** en la
  pestaña **Setup** del dispositivo. Si una lista no se puede usar, se indica en
  la consola de Max.
- Necesita los dispositivos contenedores de Producer Pal 2.7.0 o posterior.
- La [automatización](#automation) escrita como valores simples de 0 a 1 sigue
  funcionando, porque no busca el valor. Los valores en las propias unidades del
  plug-in se bloquean.

## Automatización {#automation}

Pide a Producer Pal que automatice un parámetro por su nombre, por ejemplo "sube
el cutoff a lo largo del clip". Live solo puede automatizar sus propios
parámetros, así que el contenedor tiene 128 ranuras de automatización, y
Producer Pal asigna una a cada parámetro que automatizas. También puedes
[asignar una ranura tú mismo](#assign-a-slot-yourself-with-map). En ambos casos,
puedes editar su carril a mano.

- **Live muestra los nombres de las ranuras**, como "Slot 002", en el selector
  de automatización, las cabeceras de los carriles, el editor de envolventes del
  clip y en Push. Para dibujar automatización a mano, mira el panel del
  contenedor: sus potenciómetros muestran las ranuras de 16 en 16 (elige una
  página con las pestañas), cada uno etiquetado con el mismo nombre de ranura y
  el parámetro que controla.
- **Los potenciómetros del panel actúan como los del propio plug-in.** Un
  potenciómetro muestra el valor actual del parámetro, lo haya movido lo que
  sea, y girarlo cambia el parámetro y su ranura. Los potenciómetros de las
  ranuras sin asignar aparecen en gris.
- **Las 128 ranuras aparecen siempre** en el selector de automatización.
- **Los carriles muestran de 0 a 100%**, no las unidades del plug-in.
- **Pídelo en las unidades del plug-in**, por ejemplo "lleva el cutoff de 500 Hz
  a 2 kHz de forma gradual". Para encontrar dónde están esos valores, Producer
  Pal mueve el parámetro un instante y lo devuelve a su sitio, lo que puede
  oírse si el Set está sonando.
- **Las ranuras siguen a la ventana del plug-in.** Gira un potenciómetro o carga
  un preset allí y su ranura en Live también se mueve, en cuanto paras. Deshacer
  eso lleva dos pasos: el primero devuelve las ranuras y el plug-in a su estado,
  y el segundo puede parecer que no hace nada (restaura el estado guardado del
  plug-in). Una ranura con automatización conserva su automatización, y una
  edición hecha mientras Live reproduce no se copia a su ranura.
- **Mientras Live reproduce**, una edición en la ventana del plug-in a un
  parámetro automatizado puede no guardarse con el Set hasta que hagas otra
  edición con Live parado. Un cambio de programa mientras la automatización se
  está moviendo se guarda unos segundos después de parar, con
  [una excepción](/support/known-issues#a-preset-picked-right-after-automated-playback-may-not-be-saved).

Esta automatización sigue las mismas reglas que cualquier otra
[automatización de clip](/guide/automation). El contenedor debe estar en la
propia pista del clip.

### Asigna una ranura tú mismo con Map {#assign-a-slot-yourself-with-map}

1. Detén la reproducción y haz clic en **Open Plug-in** para abrir la ventana
   del plug-in.
2. Activa **Map** en el panel del contenedor.
3. Haz clic en un potenciómetro del panel. Un borde indica que está esperando un
   control.
4. Mueve un control en la ventana del plug-in. El potenciómetro toma ese
   parámetro.

El potenciómetro sigue esperando, así que si elegiste el control equivocado,
simplemente mueve otro. Cuando termines, haz clic en otro potenciómetro para
asignar la siguiente ranura, o desactiva **Map**. Cargar un preset mientras un
potenciómetro está esperando también puede cambiar su parámetro.

Para liberar una ranura, haz clic en su potenciómetro con **Map** activado y
luego haz clic en la **X** roja. Su automatización se queda en Live, pero no
hace nada hasta que vuelvas a asignar la ranura.

Un control que ya tiene una ranura no se vuelve a elegir. Los potenciómetros del
panel no se pueden girar mientras **Map** está activado.
