---
sourceHash: "09a2aefda83cdf70"
---

Le contexte **Auto** d'Unsloth adapte le modèle à la mémoire libre dont vous
disposez, ce qui convient à la plupart des configurations. Producer Pal a besoin
de 16k (16000) en mode petit modèle, ou de 48k ou plus sans ce mode sur un
ordinateur puissant. Si Auto donne moins (le compteur en haut à droite du chat
d'Unsloth l'indique, par exemple `1.6k / 13.1k`), cliquez sur l'engrenage
(**Load settings**) à côté du modèle dans le sélecteur de modèles :

<img src="/img/unsloth-model-load-settings.png" alt="Load settings d'un modèle dans le sélecteur de modèles d'Unsloth" width="450"/>

Réglez **Context** et cliquez sur **Load model**. Une valeur plus élevée qu'Auto
peut rendre le modèle beaucoup plus lent si votre ordinateur manque de mémoire :

<img src="/img/unsloth-16k-context.png" alt="Context réglé sur 16000 dans les réglages d'exécution d'Unsloth" width="400"/>
