---
sourceHash: "cb5ee284034f4c86"
---

- **Réglez la longueur de contexte** dans les réglages du modèle. C'est la
  quantité d'informations que l'IA peut garder en tête à la fois. Plus elle est
  élevée, plus il faut de mémoire et plus c'est lent :
  - **Small model mode**, pour les ordinateurs anciens ou moins puissants :
    **16k (16000)**. La connexion utilise environ 6k avec le jeu d'outils
    restreint, ou 10k avec tous les outils, et chaque requête environ 3k à 5k de
    plus. Ouvrez un nouveau chat toutes les quelques requêtes. 12k est le
    minimum qui fonctionne.
  - **Sans le small model mode**, pour un ordinateur puissant : **48k ou plus**.
    La connexion seule utilise environ 31k.
- **Bionic / LM Studio : réglez Context Overflow sur Stop at Limit** si vous
  discutez dans l'interface de chat de Producer Pal. Par défaut, un contexte
  plein supprime discrètement le milieu de la conversation, parfois aussi votre
  dernière requête, et l'IA perd le fil ou recommence de zéro. Avec Stop at
  Limit, vous obtenez une erreur à la place : cliquez sur 🗜 à côté de l'erreur
  pour compacter la conversation et continuer, ou augmentez la longueur de
  contexte et réessayez. Ce réglage se fait pour chaque modèle :
  - **Bionic** : Settings &rarr; Library, survolez le modèle, cliquez sur son
    engrenage et regardez sous **Generation**.
  - **LM Studio** : Library, sélectionnez le modèle, puis l'onglet
    **Inference**.
- **Restez simple :** partez d'un Set Live vide et de matériel court, comme des
  clips MIDI de 4 mesures ou moins. Les petits modèles ont pour consigne de
  supprimer et de recommencer plutôt que de faire des modifications (à part de
  simples ajouts).
- **Quand ça tourne mal, revenez en arrière.** Supprimez les derniers messages
  ou modifiez votre dernier message et réessayez, au lieu d'essayer de corriger
  l'IA.
- **Fermez les applications dont vous n'avez pas besoin** pour que le modèle
  dispose davantage des ressources de votre ordinateur.
