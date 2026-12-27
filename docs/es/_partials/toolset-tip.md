---
sourceHash: "7ba18e0c3820f357"
---

`--tools` conserva solo lo que indicas; `--disable-tools` quita lo que indicas.
Ambos aceptan nombres de herramientas (`read-clip` o `ppal-read-clip`) y nombres
de grupos: `core`, `session`, `actions`, `live-set`, `track`, `scene`, `clip`,
`device`, `advanced` y `read-only`. Ejecuta
`npx producer-pal@latest --list-tools` para mostrar los grupos y las
herramientas que ofrece en este momento el dispositivo en ejecución.

Al retirar una herramienta también se quita la parte de las
[Producer Pal Skills](/features#skills) que la explica, así que dejas de pagar
por el esquema de la herramienta _y_ por sus instrucciones en cada conversación.
`--tools read-only` reduce el texto de las skills a menos de la mitad.

A diferencia de las otras opciones, esta se aplica a cada cliente: la
[interfaz de chat](/guide/chat-ui) y tus otros clientes MCP conservan todas las
herramientas. `ppal-connect` se conserva siempre, porque es la forma en que la
IA se conecta y recibe las skills.

Un detalle de `--tools`: conserva lo que indicas retirando todo lo demás, y
"todo lo demás" es la lista de herramientas que conoce esta copia de
`npx producer-pal`, así que una herramienta añadida en una versión más nueva de
Producer Pal sigue activada hasta que actualices. `--disable-tools` nombra las
herramientas directamente, así que puede retirar una herramienta más nueva
incluso desde una copia más antigua; solo sus nombres de _grupo_ se limitan a
los de arriba.
