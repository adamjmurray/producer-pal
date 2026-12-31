---
sourceHash: "4c83995045850c30"
---

`--format json` renvoie du JSON standard au lieu de la forme compacte optimisée
pour les tokens, et `midi-json` représente les notes sous forme d'un tableau
JSON que l'agent peut générer et lire directement.

Pour une **conversation normale de création musicale**, gardez les valeurs par
défaut (sortie compacte, notation bar|beat) : elles utilisent moins de tokens et
l'agent les lit sans problème.

Ces deux options s'appliquent uniquement à ce client. L'onglet Setup du
périphérique, l'interface de chat et tous les autres clients connectés gardent
leurs propres réglages.
