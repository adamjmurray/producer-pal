---
title: Améliorer une traduction
description:
  Vous avez trouvé une erreur dans une page traduite de Producer Pal ?
  Corrigez-la dans votre navigateur web, ou signalez-la sans compte GitHub.
sourceHash: "9d3b81415daab29a"
---

# Améliorer une traduction {#improve-a-translation}

Les pages en allemand, espagnol, français, italien et japonais sont traduites
automatiquement. Si quelque chose sonne faux, corrigez-le. Chaque correction
aide, même d'un seul mot.

Vous ne voulez pas utiliser GitHub ? [Signalez-le-nous plutôt](#without-github).

## Modifier la page {#edit-the-page}

Il vous faut un navigateur web et un compte GitHub gratuit. Les boutons de
GitHub sont en anglais, donc leurs noms sont aussi en anglais ici.

1. En bas de la page traduite, cliquez sur **Modifier cette page**.
2. Connectez-vous à GitHub. La première fois, cliquez aussi sur **Fork this
   repository**, qui crée votre propre copie à modifier.
3. Corrigez le texte.
4. Cliquez sur **Commit changes...**, puis sur **Propose changes**.
5. Cliquez sur **Create pull request**. Le champ de description contient des
   questions destinées aux développeurs : ignorez-les, ou remplacez-les par une
   note. Puis cliquez de nouveau sur **Create pull request**.

Votre correction est maintenant une pull request : une suggestion que nous
pouvons relire et ajouter au site. Nous nous occupons de la mise en forme et des
vérifications.

Si vous ne trouvez pas la phrase dans le fichier, c'est que plusieurs pages la
partagent. [Dites-nous](#without-github) où vous l'avez vue.

## Trouver les fichiers {#find-the-files}

La page d'accueil et le README n'ont pas de lien de modification. Ouvrez leurs
fichiers ici, puis cliquez sur le crayon pour en modifier un. La page d'accueil
est `index.md` dans les pages du site.

- **Allemand** :
  [pages du site](https://github.com/adamjmurray/producer-pal/tree/dev/docs/de),
  [README](https://github.com/adamjmurray/producer-pal/blob/dev/readme/README.de.md),
  [glossaire](https://github.com/adamjmurray/producer-pal/blob/dev/docs/.vitepress/localization/de/glossary.md)
- **Espagnol** :
  [pages du site](https://github.com/adamjmurray/producer-pal/tree/dev/docs/es),
  [README](https://github.com/adamjmurray/producer-pal/blob/dev/readme/README.es.md),
  [glossaire](https://github.com/adamjmurray/producer-pal/blob/dev/docs/.vitepress/localization/es/glossary.md)
- **Français** :
  [pages du site](https://github.com/adamjmurray/producer-pal/tree/dev/docs/fr),
  [README](https://github.com/adamjmurray/producer-pal/blob/dev/readme/README.fr.md),
  [glossaire](https://github.com/adamjmurray/producer-pal/blob/dev/docs/.vitepress/localization/fr/glossary.md)
- **Italien** :
  [pages du site](https://github.com/adamjmurray/producer-pal/tree/dev/docs/it),
  [README](https://github.com/adamjmurray/producer-pal/blob/dev/readme/README.it.md),
  [glossaire](https://github.com/adamjmurray/producer-pal/blob/dev/docs/.vitepress/localization/it/glossary.md)
- **Japonais** :
  [pages du site](https://github.com/adamjmurray/producer-pal/tree/dev/docs/ja),
  [README](https://github.com/adamjmurray/producer-pal/blob/dev/readme/README.ja.md),
  [glossaire](https://github.com/adamjmurray/producer-pal/blob/dev/docs/.vitepress/localization/ja/glossary.md)

Le glossaire indique comment traduire les termes musicaux, les libellés de Live
et nos propres termes. Le fichier à modifier dépend de l'erreur :

- **Une phrase sonne mal** : modifiez la page.
- **Un mot est faux partout** : modifiez sa ligne dans le glossaire, ou
  ajoutez-en une. Ou corrigez une page et précisez dans la pull request que la
  correction s'applique partout.
- **Le style ne va pas**, par exemple la façon dont nous nous adressons au
  lecteur : dites-le dans la pull request.

## Avant de modifier {#before-you-edit}

- **Dites ce que dit l'anglais.** Si une traduction ajoute ou omet quelque
  chose, la prochaine mise à jour l'annule. Si l'anglais est faux,
  signalez-le-nous.
- **Ne modifiez que le texte.** Laissez tels quels la ligne `sourceHash`, le
  code, les cibles des liens, les balises HTML et le `{#...}` après un titre.
- **Utilisez les libellés de Live.** Nommez un menu ou un réglage tel que Live
  l'affiche dans votre langue.

## Sans GitHub {#without-github}

Envoyez-nous l'adresse de la page, le texte erroné et votre correction :

- [Discord](https://discord.gg/rmU3DSzgwH)
- [Formulaire de commentaires](https://forms.gle/YTrnUJQTBrrdwNiu5)
- [E-mail](mailto:adam@adammurray.link)
