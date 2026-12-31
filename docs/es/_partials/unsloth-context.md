---
sourceHash: "e3222623ae70a55d"
---

El contexto **Auto** de Unsloth ajusta el modelo a la memoria que tienes libre,
lo cual es adecuado para la mayoría de configuraciones. Producer Pal necesita
16k (16000) en el modo de modelo pequeño, o 48k o más sin él en un ordenador
potente. Si Auto da menos (lo indica el medidor de la parte superior derecha del
chat de Unsloth, por ejemplo `1.6k / 13.1k`), haz clic en el engranaje (**Load
settings**) junto al modelo en el selector de modelos:

<img src="/img/unsloth-model-load-settings.png" alt="Load settings de un modelo en el selector de modelos de Unsloth" width="450"/>

Ajusta **Context** y haz clic en **Load model**. Ponerlo por encima de Auto
puede hacer que el modelo sea mucho más lento si tu ordenador se queda corto de
memoria:

<img src="/img/unsloth-16k-context.png" alt="Context ajustado a 16000 en la configuración de ejecución de Unsloth" width="400"/>
