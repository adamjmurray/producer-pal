---
sourceHash: "8358366940b81c86"
---

`--format json` devuelve JSON estándar en lugar de la forma compacta optimizada
para tokens, y `midi-json` representa las notas como un array JSON que el agente
puede generar y leer directamente.

Para una **conversación normal de producción musical**, mantén los valores
predeterminados (salida compacta, notación bar|beat): usan menos tokens y el
agente los lee sin problema.

Ambos se aplican solo a este cliente. La pestaña Setup del dispositivo, la
interfaz de chat y cualquier otro cliente conectado mantienen su propia
configuración.
