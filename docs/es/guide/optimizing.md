---
title: Optimizar el coste y el contexto
description:
  Reduce lo que cuesta cada conversación con Producer Pal. Limita las
  herramientas, recorta las skills, elige una notación y un formato de respuesta
  más baratos y mantén pequeños los resultados.
head:
  - - meta
    - name: keywords
      content:
        tokens de Producer Pal, reducir el uso de tokens, coste de Ableton MCP,
        conjunto de herramientas, modo de modelo pequeño, ventana de contexto,
        producción musical con IA más barata
sourceHash: "9d7a7a321ef1804b"
---

# Optimizar el coste y el contexto {#optimizing-cost-context}

Cada conversación con Producer Pal empieza con un coste fijo: los esquemas de
las herramientas que tu cliente puede llamar, más las [skills](/features#skills)
que enseñan a la IA a usarlas. Con todo activado son unos **127.000 caracteres,
unos 31.800 tokens**, antes de que escribas una sola palabra.

Puedes reducirlo a menos de la mitad sin renunciar a nada que de verdad uses.
Merece la pena si usas un [modelo pequeño o local](/installation/choose-local)
con una ventana de contexto ajustada, si pagas por token o si solo usas una
parte de Producer Pal.

## Qué estás pagando {#what-you-re-paying-for}

| Se envía al inicio de cada conversación           | Caracteres | Tokens  |
| ------------------------------------------------- | ---------- | ------- |
| Esquemas de herramientas (las 22 predeterminadas) | ~56.000    | ~13.900 |
| [Skills](/features#skills)                        | ~71.000    | ~17.900 |
| **Total**                                         | ~127.000   | ~31.800 |

Además de eso: tu [contexto y memoria](/guide/context), según cuánto hayas
escrito. Y luego, en cada mensaje, tu prompt, la respuesta de la IA y el
resultado de cada llamada a herramientas que haga.

Todas las cifras de esta página están en **caracteres**, con los **tokens** al
lado cuando ayuda, convertidos con la estimación aproximada habitual de 4
caracteres por token. Los caracteres son lo que Producer Pal puede contar de
verdad; los tokens dependen del tokenizador del modelo. Todas las mediciones
usan la notación `bar|beat` predeterminada, las skills estándar y el Remote
Script respondiendo (forma parte de la instalación estándar), y tu cliente
envuelve los esquemas a su manera, así que tómalas como aproximadas.

## Limita el conjunto de herramientas {#narrow-the-toolset}

Es la mayor mejora por sí sola, porque al retirar una herramienta desaparecen
**tanto** su esquema como la parte de las skills que la enseña. Desactiva las
herramientas de escritura y con ellas se van la guía de transformaciones, la
guía de escritura en la vista Arrangement y la guía de creación de dispositivos.

Esquemas más skills, comparados con el conjunto de herramientas predeterminado:

| Conjunto de herramientas | Herramientas | Caracteres | Tokens  | Ahorro |
| ------------------------ | ------------ | ---------- | ------- | ------ |
| Predeterminado           | 22           | ~127.000   | ~31.800 | 0%     |
| `core,clip,track`        | 9            | ~78.000    | ~19.500 | 39%    |
| `read-only`              | 8            | ~44.000    | ~11.000 | 65%    |

Esas dos filas se diferencian en una sola herramienta y ahorran cantidades muy
distintas: `read-only` gana porque, al quitar todas las herramientas de
escritura, se va con ellas toda la mitad de las skills dedicada a escribir.

Dónde se configura depende del cliente. Consulta
[Elegir un conjunto de herramientas](/features#toolset) para ver la lista
completa, o ve directamente a la
[pestaña Tools de la interfaz de chat](/guide/chat-ui#tools), al
[flag `--tools`](/guide/npx-cli#toolset) o a la
[cabecera por petición](/guide/rest-api#per-request-toolset) de la API REST.

El conjunto de herramientas es por cliente, así que limitar el de tu agente de
programación no afecta a la interfaz de chat.

## Recorta las skills que no necesitas {#trim-skills-you-don-t-need}

Para las áreas en las que quieres conservar la herramienta pero no las
instrucciones: por ejemplo, usas transformaciones, pero nunca las generativas.
Cada fragmento tiene una casilla **Include** en la pestaña Skills de la interfaz
de chat, y la guía tiene una tabla con lo que puedes desactivar según lo que
nunca haces.

[Recortar skills →](/guide/customizing-skills#trimming-skills-you-don-t-need)

## Modo de modelo pequeño {#small-model-mode}

El [modo de modelo pequeño](/features#small-model-mode) recorta las dos mitades:
las skills pasan a un conjunto mucho más corto y los parámetros avanzados
desaparecen de los esquemas de las herramientas.

| Todas las herramientas activadas | Estándar | Modo de modelo pequeño |
| -------------------------------- | -------- | ---------------------- |
| Esquemas (caracteres)            | ~56.000  | ~28.000                |
| Skills (caracteres)              | ~71.000  | ~5.000                 |
| **Total (caracteres)**           | ~127.000 | **~33.000**            |
| **Total (tokens)**               | ~31.800  | **~8.300**             |

Es un 74% menos, la mayor reducción posible por sí sola, y se suma a un conjunto
de herramientas limitado: `read-only` en modo de modelo pequeño se queda en
~11.600 caracteres (~2.900 tokens), un 91% menos.

Pero no es solo una forma de ahorrar. Existe para que los
[modelos locales](/installation/choose-local) sean viables, así que sacrifica
capacidad: los parámetros avanzados desaparecen y la memoria se desactiva. Úsalo
cuando el modelo lo necesite, no solo para ahorrar tokens.

El ajuste del dispositivo se aplica a la vez a la interfaz de chat y a todos los
clientes conectados. Un cliente REST o MCP puede activarlo
[solo para sus propias peticiones](/guide/rest-api#per-request-small-model-mode)
en su lugar.

## Notación {#notation}

La [guía de notación](/features/midi-notation) es la única parte de las skills
que cambia con la notación, y las tres difieren mucho:

| Notación    | Guía de notación (caracteres) | Todas las skills (caracteres) | Todas las skills (tokens) |
| ----------- | ----------------------------- | ----------------------------- | ------------------------- |
| `bar\|beat` | ~8.700                        | ~71.000                       | ~17.900                   |
| `stark`     | ~3.800                        | ~67.000                       | ~16.600                   |
| `midi-json` | ~1.100                        | ~64.000                       | ~16.000                   |

`midi-json` necesita una octava parte de las instrucciones que necesita
`bar|beat`. Es un array JSON de objetos de nota, así que hay poco que enseñar, y
nada adicional para escribir notas. Todo lo demás en las skills es independiente
de la notación, así que esa diferencia _es_ toda la diferencia entre los dos
totales.

Aun así, elige por adecuación y no por tamaño: la guía es una pequeña parte de
los ~127.000 caracteres con los que empieza una conversación, y la notación
decide lo bien que tu modelo escribe música de verdad. `midi-json` para agentes
de programación, `stark` para modelos pequeños, `bar|beat` para conversar.

En el [modo de modelo pequeño](#small-model-mode) el orden cambia (la guía
básica de `stark` ocupa ~3.100 caracteres frente a ~1.900 de la de `bar|beat`),
así que la recomendación habitual de `stark` para modelos locales tiene que ver
con la fiabilidad, no con el tamaño.

## Mantén las respuestas compactas {#keep-responses-compact}

Los resultados de las herramientas son un coste por mensaje, y se acumulan a lo
largo de una sesión larga.

- **Formato de respuesta.** `compact` es un literal optimizado para tokens y es
  el predeterminado en todas partes salvo en la API REST, que usa `json` por
  defecto: más fácil de analizar para los scripts, pero más grande. Usa
  `compact` en las conversaciones normales. Consulta
  [`--format`](/guide/npx-cli#flags) y la
  [opción de formato](/guide/rest-api#response-format-format-json-default) de la
  API REST.
- **Lee solo lo que necesitas.** Las herramientas de lectura aceptan una lista
  `include`. Leer una pista sin `notes` ni `devices` es muchísimo más pequeño
  que `include: ["*"]`. Pide una pista o un clip concretos en lugar del Live Set
  entero cuando sepas adónde vas.

## Vigila tu contexto y tu memoria {#watch-your-context-and-memory}

El [contexto del proyecto, el contexto global y la memoria](/guide/context) se
envían en cada conversación, así que son un coste fijo, como las skills. El
editor de contexto muestra el número de caracteres y de tokens de cada uno, lo
que ayuda cuando un contexto global que escribiste hace meses ha crecido sin que
te dieras cuenta. Limítalos a lo que cambia el comportamiento de la IA.

## Cómo medirlo {#how-to-measure}

- **[Pestaña Skills](/guide/context#skills) → Preview** en la interfaz de chat
  monta el documento exacto de skills para cualquier notación y tamaño de
  modelo, con tus personalizaciones y tu conjunto de herramientas aplicados, y
  muestra su tamaño en caracteres y en tokens estimados. Una ★ marca la
  combinación que usan tus ajustes actuales.
- **Show message token usage** en [Preferences](/guide/chat-ui#preferences)
  muestra los tokens de entrada, de salida y de razonamiento debajo de cada
  respuesta. Consulta [Uso de tokens](/guide/chat-ui#token-usage).
- **`npx producer-pal@latest --list-tools`** confirma qué herramientas recibe
  realmente un cliente. Consulta
  [la referencia de la CLI](/guide/npx-cli#list-tools).
