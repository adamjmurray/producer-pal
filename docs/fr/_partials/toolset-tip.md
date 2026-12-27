---
sourceHash: "fc4a5c148881ddcd"
---

`--tools` ne garde que ce que vous listez ; `--disable-tools` retire ce que vous
listez. Les deux acceptent des noms d'outils (`read-clip` ou `ppal-read-clip`)
et des noms de groupes : `core`, `session`, `actions`, `live-set`, `track`,
`scene`, `clip`, `device`, `advanced` et `read-only`. Lancez
`npx producer-pal@latest --list-tools` pour afficher les groupes ainsi que les
outils que le périphérique en cours d'exécution propose actuellement.

Retirer un outil retire aussi la partie des
[Producer Pal Skills](/features#skills) qui l'enseigne : vous ne payez plus ni
pour le schéma de l'outil _ni_ pour ses instructions dans chaque conversation.
`--tools read-only` réduit le texte des skills de plus de moitié.

Contrairement aux autres options, celle-ci s'applique à chaque client :
l'[interface de chat](/guide/chat-ui) et vos autres clients MCP gardent tous les
outils. `ppal-connect` est toujours gardé, car c'est par lui que l'IA se
connecte et reçoit les skills.

Une subtilité avec `--tools` : il garde ce que vous listez en retirant tout le
reste, et « tout le reste » correspond à la liste d'outils que connaît cette
copie de `npx producer-pal`. Un outil ajouté dans une version plus récente de
Producer Pal reste donc activé tant que vous ne faites pas la mise à jour.
`--disable-tools` nomme directement les outils, il peut donc retirer un outil
plus récent même depuis une copie plus ancienne ; seuls ses noms de _groupes_ se
limitent à ceux listés plus haut.
