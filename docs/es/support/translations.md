---
title: Mejorar una traducción
description:
  ¿Encontraste un error en una página traducida de Producer Pal? Corrígelo en tu
  navegador web o avísanos sin una cuenta de GitHub.
sourceHash: "72f02378cfdf7099"
---

# Mejorar una traducción {#improve-a-translation}

Las páginas en alemán, español, francés, italiano y japonés están traducidas
automáticamente. Si algo suena mal, corrígelo, por favor. Cada corrección ayuda,
aunque sea una sola palabra.

¿No quieres usar GitHub? [Avísanos](#without-github).

## Editar la página {#edit-the-page}

Necesitas un navegador web y una cuenta gratuita de GitHub. Los botones de
GitHub están en inglés, así que aquí sus nombres también están en inglés.

1. Al final de la página traducida, haz clic en **Editar esta página**.
2. Inicia sesión en GitHub. La primera vez, haz clic también en **Fork this
   repository**, que crea tu propia copia para editar.
3. Corrige el texto.
4. Haz clic en **Commit changes...** y luego en **Propose changes**.
5. Haz clic en **Create pull request**. El cuadro de descripción viene relleno
   con preguntas para desarrolladores: ignóralas o sustitúyelas por una nota.
   Luego vuelve a hacer clic en **Create pull request**.

Tu corrección ya es un pull request: una sugerencia que podemos revisar y añadir
al sitio. Nosotros nos encargamos del formato y de las comprobaciones.

Si no encuentras la frase en el archivo, es que varias páginas la comparten.
[Dinos](#without-github) dónde la viste.

## Encontrar los archivos {#find-the-files}

La página de inicio y el README no tienen enlace de edición. Abre sus archivos
aquí y haz clic en el lápiz para editar uno. La página de inicio es `index.md`
en las páginas del sitio.

- **Alemán**:
  [páginas del sitio](https://github.com/adamjmurray/producer-pal/tree/dev/docs/de),
  [README](https://github.com/adamjmurray/producer-pal/blob/dev/readme/README.de.md),
  [glosario](https://github.com/adamjmurray/producer-pal/blob/dev/docs/.vitepress/localization/de/glossary.md)
- **Español**:
  [páginas del sitio](https://github.com/adamjmurray/producer-pal/tree/dev/docs/es),
  [README](https://github.com/adamjmurray/producer-pal/blob/dev/readme/README.es.md),
  [glosario](https://github.com/adamjmurray/producer-pal/blob/dev/docs/.vitepress/localization/es/glossary.md)
- **Francés**:
  [páginas del sitio](https://github.com/adamjmurray/producer-pal/tree/dev/docs/fr),
  [README](https://github.com/adamjmurray/producer-pal/blob/dev/readme/README.fr.md),
  [glosario](https://github.com/adamjmurray/producer-pal/blob/dev/docs/.vitepress/localization/fr/glossary.md)
- **Italiano**:
  [páginas del sitio](https://github.com/adamjmurray/producer-pal/tree/dev/docs/it),
  [README](https://github.com/adamjmurray/producer-pal/blob/dev/readme/README.it.md),
  [glosario](https://github.com/adamjmurray/producer-pal/blob/dev/docs/.vitepress/localization/it/glossary.md)
- **Japonés**:
  [páginas del sitio](https://github.com/adamjmurray/producer-pal/tree/dev/docs/ja),
  [README](https://github.com/adamjmurray/producer-pal/blob/dev/readme/README.ja.md),
  [glosario](https://github.com/adamjmurray/producer-pal/blob/dev/docs/.vitepress/localization/ja/glossary.md)

El glosario indica cómo traducir los términos musicales, las etiquetas de Live y
nuestros propios términos. El archivo que hay que editar depende del error:

- **Una frase suena mal**: edita la página.
- **Una palabra está mal en todas partes**: cambia su fila en el glosario o
  añade una. O corrige una página y di en el pull request que se aplica en todas
  partes.
- **El estilo está mal**, por ejemplo cómo nos dirigimos al lector: dilo en el
  pull request.

## Antes de editar {#before-you-edit}

- **Di lo que dice el inglés.** Si una traducción añade algo o lo omite, la
  próxima actualización lo revierte. Si el inglés está mal, avísanos.
- **Cambia solo el texto.** Deja como están la línea `sourceHash`, el código,
  los destinos de los enlaces, las etiquetas HTML y el `{#...}` que va después
  de un encabezado.
- **Usa las etiquetas propias de Live.** Nombra un menú o un ajuste como lo
  muestra Live en tu idioma.

## Sin GitHub {#without-github}

Envíanos la dirección de la página, el texto que está mal y tu corrección:

- [Discord](https://discord.gg/rmU3DSzgwH)
- [Formulario de comentarios](https://forms.gle/YTrnUJQTBrrdwNiu5)
- [Correo electrónico](mailto:adam@adammurray.link)
