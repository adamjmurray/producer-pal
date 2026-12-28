---
title: ¿Por qué no una extensión de Ableton?
description:
  Por qué Producer Pal no es una extensión de Ableton. Qué puede y qué no puede
  hacer hoy el nuevo Extensions SDK, y qué tendría que cambiar.
sourceHash: "2dc8bb45aec7a8d0"
---

# ¿Por qué no una extensión de Ableton? {#why-not-an-ableton-extension}

El nuevo **Extensions SDK** de Ableton permite a los desarrolladores ampliar
Live con JavaScript, así que _"¿Habrá una extensión de Producer Pal?"_ es una
pregunta razonable, y me la hacen mucho. Lo he estudiado más de una vez y he
llegado a la conclusión de que _todavía no_. Aquí explico el razonamiento para
que puedas valorarlo tú mismo.

::: tip RESPUESTA CORTA

A día de hoy, el Extensions SDK no puede hacer varias cosas de las que depende
Producer Pal: no puede iniciar la reproducción ni lanzar clips y escenas, solo
ve una parte del Live Set y no puede saber de forma fiable qué clip es cuál
entre un paso y otro. Lo que _sí_ añade (renderizar e importar archivos) son
cosas que Producer Pal ya puede hacer de otra manera. Y lo que la gente más
suele esperar, "remuestrear mi sintetizador a audio", no lo puede hacer en
absoluto.

Producer Pal ya funciona dentro de Ableton a través de **Max for Live**, que hoy
se encarga de todo eso. Así que, por ahora, una extensión supondría _menos_
capacidades y _más_ cosas que instalar, no un paso adelante.

:::

## Qué es exactamente una "extensión" {#what-an-extension-even-is}

Una **extensión** de Ableton es un pequeño programa, escrito en JavaScript, que
Ableton Live ejecuta en segundo plano mientras está abierto. El Extensions SDK
le da a ese programa un conjunto seleccionado de comandos para trabajar con un
Live Set: crear una pista, renombrar un clip, leer un tempo, etc.

Se diseñó para un tipo concreto de tarea: **ediciones por lotes y procesamiento
offline que se lanzan desde los propios menús de Live**, como "renombrar todos
los clips según un patrón" o "eliminar los silencios de este archivo de audio".
La documentación de Ableton deja claro que las extensiones no están pensadas
para el control en tiempo real, y sus herramientas lo reflejan.

Producer Pal es un animal distinto. Un asistente de IA tiene que hacer lo que le
pidas, cuando se lo pidas, incluido darle a reproducir, lanzar una escena y
seguir la pista de decenas de clips a lo largo de una conversación larga. Ahí es
donde el modelo de extensiones, tal como está hoy, se queda sin margen.

## Lo que el SDK no puede hacer y Producer Pal necesita {#what-the-sdk-can-t-do-that-producer-pal-needs}

### No puede controlar la reproducción {#it-can-t-control-playback}

En el SDK no hay ningún comando para iniciar o detener la reproducción, ni para
lanzar un clip o una escena. Producer Pal no es solo un editor. Gran parte de lo
que lo hace útil es _"reprodúcelo"_, _"lanza el estribillo"_, _"haz un loop de
los compases 5-8"_. Todo eso requiere un control del transporte que el SDK no
ofrece actualmente.

### Solo ve una parte del Live Set {#it-can-only-see-part-of-the-live-set}

El SDK expone un conjunto de propiedades seleccionadas a mano. Producer Pal lee
bastantes más para hacer su trabajo: si una pista se puede armar, si es un
grupo, su estado de monitorización, qué clip está sonando, los compases y mucho
más. Y no hay ninguna "vía de escape" para leer o cambiar nada fuera de ese
conjunto, así que es difícil esquivar esas carencias.

### No puede saber de forma fiable qué clip es cuál {#it-can-t-reliably-keep-track-of-which-clip-is-which}

Cuando Producer Pal le dice a la IA "este es el clip #42", la IA puede volver a
referirse a ese mismo clip muchos pasos después, cuando ya has arrastrado clips,
añadido pistas o reorganizado tu set. Producer Pal se apoya en que Live le da a
cada objeto una **etiqueta de nombre estable** que lo acompaña vaya donde vaya.

El Extensions SDK funciona de otra forma. Sus referencias se parecen más a
**números de butaca en un teatro que se reasignan cada vez que alguien se
levanta**: en cuanto un clip o una pista se mueve, su referencia cambia, y la
antigua puede apuntar ahora a otra cosa. Para un comando de menú rápido y
puntual no es ningún problema. Para una IA que mantiene un mapa mental de todo
tu proyecto a lo largo de una conversación, se convierte en una fuente constante
de confusiones del tipo "espera, ¿a qué clip te referías?".

### No puede explorar tus carpetas de samples {#it-can-t-browse-your-sample-folders}

Una extensión _sí_ puede importar un archivo concreto desde cualquier ruta, ya
que el host lo hace por ella y copia el archivo en el proyecto. Lo que no puede
hacer es **encontrar** archivos por su cuenta: su código está limitado a su
almacenamiento privado y a una carpeta temporal, sin forma de listar ni recorrer
tus Documentos, tu librería de samples ni ningún otro sitio (y Ableton ha dicho
que el modelo de permisos actual se endurecerá hasta convertirse en un sandbox
más estricto). Ni siquiera hay un selector de archivos nativo, así que para
elegir un archivo tendrías que construir uno tú mismo en un webview. Por tanto,
la IA no podría explorar tu librería y elegir el loop adecuado; como mucho,
tendrías que indicarle archivos concretos a mano. Producer Pal, en cambio, busca
en tu librería de Live, incluidas las carpetas que añadas a Places en el
navegador de Live, y usa los archivos donde están en lugar de copiarlos.

## Lo que el SDK _sí_ puede hacer y Max for Live no, y cómo lo valoro {#what-the-sdk-can-do-that-max-for-live-can-t-and-how-i-weigh-it}

Para ser justos, el SDK añade algunas cosas que un dispositivo Max for Live
normal no puede hacer. Así es como valoro cada una:

| El SDK añade…                                   | Cómo lo valoro                                                                                                                                                                       |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Importar un archivo al proyecto**             | Producer Pal ya puede crear clips a partir de cualquier archivo de audio del disco. "Copiarlo a la carpeta del proyecto" es una comodidad, no una capacidad nueva.                   |
| **Renderizar una región de audio a un archivo** | Producer Pal ya tiene el archivo de sample de cualquier clip de audio. Lo único extra es exportar un rango de tiempo arbitrario, algo útil de vez en cuando pero rara vez necesario. |
| **Diálogos y menús emergentes nativos**         | Están pensados para una persona que va haciendo clic por la interfaz de Live. Producer Pal se maneja conversando, así que no encajan del todo.                                       |
| **Deshacer agrupado**                           | El [Remote Script](/guide/remote-script) de Producer Pal ya convierte cada petición en un solo paso de deshacer, así que no es una capacidad nueva.                                  |

### Lo que la gente más espera, y que el SDK aún no puede hacer {#the-thing-people-most-hope-for-and-the-sdk-can-t-do-it-yet}

La capacidad que _sí_ sería realmente emocionante es **convertir un instrumento
MIDI en audio**: remuestrear un sintetizador, congelar un drum rack, exportar
una parte a un sample.

Ahora mismo el SDK no puede. Su único comando de renderizado funciona solo en
**pistas de audio**, y solo captura el sonido _antes_ de los efectos de la
pista. No hay forma de renderizar un instrumento MIDI, ni de congelar, aplanar o
exportar. (Lo comprobé directamente en el código del SDK.) Así que el motivo más
convincente para recurrir a una extensión todavía no existe. Un agente de
programación ya puede hacerlo desde fuera de Live, con las
[skills de audio complementarias](/guide/skills#companion-skills).

## "¿Pero no podría Producer Pal usar las dos cosas?" {#but-couldn-t-producer-pal-use-both}

En teoría, sí. Podrías ejecutar una extensión _y_ mantener un dispositivo Max
for Live para todo lo que la extensión no puede hacer. Miré cómo lo habían
planteado otras personas que crean herramientas de IA para Live. Se toparon con
los mismos muros y, para conseguir hacer algo de verdad, cada una acaba
añadiendo un **dispositivo Max for Live** junto a la extensión, leyendo el
archivo del proyecto guardado de forma offline o, simplemente, prescindiendo de
ello. Por sí sola, la extensión hace de mensajera; el trabajo de verdad lo hace
un dispositivo Max for Live (o nadie).

Puedes verlo también en su código, no tienes por qué fiarte solo de mi palabra.
El código fuente de un proyecto indica que el transporte _"no está soportado por
[la] Ableton Extension API… todavía no hay API de transporte/vista"_, y devuelve
valores vacíos para la reproducción y el compás. Otro describe sus referencias a
objetos como _"efímeras… así que el agente nunca las conserva de un turno a
otro"_, que es el mismo problema de la renumeración de butacas en sus propias
palabras. Un par de ellos incluso empezaron con un puente de Max for Live y
renunciaron a capacidades al pasarse al SDK.

Producer Pal **ya es ese dispositivo Max for Live**, y Max for Live ya hace lo
que la extensión no puede: reproducción, el Live Set completo, referencias
estables, tus carpetas de samples. Añadir una extensión encima no desbloquearía
nada nuevo; solo sería una segunda cosa que instalar, con la pieza más limitada
en primer plano.
([¿Te pica la curiosidad? Aquí tienes el capó abierto. →](/how-it-works/running-inside-live))

## "¿No llegaría una extensión a más gente?" {#wouldn-t-an-extension-reach-more-people}

Es el motivo más tentador para querer una: seguro que una extensión, sin
necesidad de Max for Live, permitiría a _todo el mundo_ con Live usar Producer
Pal, ¿no? Yo supuse lo mismo, hasta que lo comprobé. Según
[las propias FAQ de Ableton](https://www.ableton.com/live/extensions/), las
extensiones requieren **Live Suite** y "no están disponibles en Live Standard,
Intro ni Lite".

Es el mismo público que ya puede usar Max for Live, o incluso _menor_: Max for
Live viene con Suite, pero también se puede añadir a **Live Standard** como
complemento de pago, así que el Producer Pal actual, en teoría, puede llegar a
algunas personas a las que una extensión no llegaría.

## Qué me haría cambiar de opinión {#what-would-change-my-mind}

El SDK está mejorando rápido, y me alegra de verdad que exista. Construiría
sobre él con gusto el día que pueda:

1. **Renderizar un instrumento MIDI a audio** (remuestrear / congelar /
   exportar), la pieza que haría que un complemento de audio mereciera la pena.
2. **Mantener referencias estables a los objetos** que sobrevivan a mover y
   reorganizar un set, que es lo que necesita una IA para razonar sobre un
   proyecto entero.

Hasta que llegue al menos una de las dos, una extensión te daría menos de lo que
Producer Pal ya ofrece, así que todavía no es un paso que quiera dar. Lo sigo de
cerca y actualizaré esta página cuando las cosas cambien.

## ¿Has encontrado algo que se me haya escapado? {#found-something-i-missed}

Es perfectamente posible: el SDK es nuevo y avanza rápido, y me encantaría estar
equivocado. Si has visto una capacidad que he pasado por alto, me encantaría
conocerla.
[La página de Extensions de Ableton](https://www.ableton.com/live/extensions/)
es una referencia estupenda a la que remitir, y puedes abrir una
[GitHub Discussion](https://github.com/adamjmurray/producer-pal/discussions) o
saludar en [Discord](https://discord.gg/rmU3DSzgwH). Leo todos los mensajes, y
cambio de opinión cuando cambian los hechos.
