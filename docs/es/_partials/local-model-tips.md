---
sourceHash: "cbfd734ae54d0023"
---

- **Configura la longitud de contexto** en los ajustes del modelo. Es la
  cantidad de información que la IA puede tener presente a la vez. Cuanto más
  alta, más memoria necesita y más lento funciona:
  - **Modo de modelo pequeño**, para ordenadores antiguos o menos potentes:
    **16k (16000)**. Conectarse usa unos 6k con el conjunto de herramientas
    reducido, o 10k con todas las herramientas, y cada petición unos 3k a 5k
    más. Empieza un chat nuevo cada pocas peticiones. 12k es el mínimo con el
    que funciona.
  - **Sin el modo de modelo pequeño**, para un ordenador potente: **48k o más**.
    Solo conectarse ya usa unos 31k.
- **Bionic / LM Studio: pon Context Overflow en Stop at Limit** si chateas en la
  interfaz de chat de Producer Pal. Por defecto, cuando el contexto se llena, se
  descarta sin avisar la parte central de la conversación, a veces también tu
  última petición, y la IA se pierde o vuelve a empezar. Con Stop at Limit
  obtienes un error en su lugar: haz clic en 🗜 junto al error para compactar la
  conversación y seguir, o aumenta la longitud de contexto y vuelve a
  intentarlo. Se configura para cada modelo:
  - **Bionic**: Settings &rarr; Library, pasa el cursor sobre el modelo, haz
    clic en su engranaje y busca en **Generation**.
  - **LM Studio**: Library, selecciona el modelo y luego la pestaña
    **Inference**.
- **Mantenlo simple:** empieza con un Live Set vacío y material corto, como
  clips MIDI de 4 compases o menos. A los modelos pequeños se les indica que
  borren y empiecen de nuevo en lugar de hacer ediciones (salvo adiciones
  sencillas).
- **Cuando algo salga mal, retrocede.** Borra los últimos mensajes o edita tu
  último mensaje y vuelve a intentarlo, en lugar de intentar corregir a la IA.
- **Cierra las aplicaciones que no necesites** para que el modelo disponga de
  más recursos de tu ordenador.
