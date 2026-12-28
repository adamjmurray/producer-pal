---
description:
  Controla Ableton Live desde un móvil u otro ordenador. Activa el Remote
  Control de Producer Pal para tu red, o usa un túnel web para webs de chat.
sourceHash: "ff852ab146eb2c38"
---

# Acceso remoto {#remote-access}

Accede a Producer Pal desde otro sitio que no sea el ordenador de Live: otro
ordenador de tu red, o una web de chat (claude.ai, ChatGPT, Mistral Vibe) a
través de un túnel web.

## Redes locales {#local-networks}

Para estudios, aulas o actuaciones en una red local, no necesitas un túnel. Por
defecto, solo el ordenador de Live puede conectarse. Para dejar entrar a móviles
y otros ordenadores, activa **Remote Control** en la
[pestaña Setup](/guide/device#setup-tab) del dispositivo. Se guarda para este
ordenador, no en tus Live Sets. Se aplica al instante, y las conexiones abiertas
se cortan un momento. También puedes activarlo en la interfaz de chat, en
Settings → Installation → Remote Control. Eso funciona desde la interfaz de chat
abierta en `localhost` en el ordenador de Live. Los demás móviles y ordenadores
de tu red, los túneles web y otras webs no pueden activarlo.

::: warning Sin contraseña

Con el ajuste activado, cualquiera en la misma red puede controlar Ableton Live.
Producer Pal no tiene contraseña, así que actívalo solo en una red de confianza
y desactívalo cuando termines. Cambiar el puerto (por defecto: 3350) hace menos
probable que alguien lo descubra por casualidad, pero no es un control de acceso
real.

Un cliente conectado también puede activar el
[audio de samples](/features/tools#sample-audio) y recibir los archivos de audio
que usa tu Live Set.

:::

**Si actualizas a la 2.6:** antes, otros móviles y ordenadores podían conectarse
sin este ajuste. Ahora no pueden hasta que lo actives.

Actualiza el `:3350` en la configuración de conexión de tu IA si cambias el
puerto en el dispositivo Max for Live de Producer Pal.

### Chatea desde un móvil u otro ordenador {#chat-from-a-phone-or-another-computer}

1. Activa **Remote Control** en la pestaña Setup del dispositivo.
2. Conecta el móvil u otro ordenador a la misma red Wi-Fi que el ordenador de
   Live.
3. Busca la dirección IP del ordenador de Live. En un Mac: Ajustes del Sistema →
   Wi-Fi → Detalles → TCP/IP. En Windows: Configuración → Red e Internet → Wi-Fi
   → tu red.
4. En el navegador del móvil, abre `http://<that address>:3350`, por ejemplo
   `http://192.168.1.20:3350`.
5. Configura la IA en los ajustes del chat. Cada navegador guarda sus propios
   ajustes, así que vuelve a pegar tu clave de API.

Algunas cosas solo funcionan en el ordenador de Live: el modo de voz y cambiar
los ajustes del propio dispositivo. En los ajustes de la interfaz de chat en
otro dispositivo, **small model mode** y **notation** se aplican solo a ese
navegador, y **Live API** y **Send sample audio to MCP clients** muestran su
valor pero solo se pueden cambiar en el ordenador de Live.

La [IA local](./local-ai) que se ejecuta en el ordenador de Live también
funciona desde un móvil: deja la URL de Unsloth, Ollama o Bionic con su valor
por defecto (`http://localhost:8888`, `http://localhost:11434` o
`http://localhost:1234`), y Producer Pal pasa el chat al ordenador de Live. Una
URL personalizada se llama directamente desde el móvil. Mientras Remote Control
o un túnel web estén activos, cualquiera que pueda acceder a Producer Pal
también puede usar tu IA local de esta forma, y cargar y descargar modelos de
Bionic / LM Studio de la memoria (nunca bajarlos ni borrarlos).

### Claves de API por HTTP sin cifrar {#api-keys-over-plain-http}

La interfaz de chat guarda tu clave de API en el navegador, cifrada. La clave de
un proveedor en línea va directamente de tu navegador al proveedor, sin pasar
por un servidor de Producer Pal. (El modo de voz, que solo funciona en el
ordenador de Live, envía la clave a Producer Pal en ese ordenador para obtener
un token de corta duración del proveedor.)

La clave de una IA local en el ordenador de Live, como la de Unsloth, es
distinta: desde un móvil u otro ordenador pasa por Producer Pal para llegar al
servidor del modelo, por la misma conexión sin cifrar que se describe más abajo.

El cifrado mantiene tu clave fuera del almacenamiento del navegador en texto
plano, así que un programa cualquiera que busque claves de API en tus archivos
no la encontrará. Es una mejora frente a guardar las claves en un archivo de
texto plano, como hacen muchas herramientas. No detiene algo que ataque a
propósito la interfaz de chat: la clave de descifrado está en el mismo
navegador, y cualquier script que se ejecute en la página puede usarla.

En un móvil u otro ordenador, la dirección empieza por `http://`, así que la
conexión con la interfaz de chat no está cifrada. Tu clave sigue guardada
cifrada, pero cualquiera en esa red podría alterar la página. En una red de
confianza de casa o del estudio, normalmente no pasa nada. Un
[túnel web](#web-tunnels) da una conexión cifrada y es la mejor forma de usar la
interfaz de chat desde otro ordenador.

## Chat web {#web-chat}

Usa Producer Pal desde la web de chat de un proveedor. Las webs no pueden llegar
a Live en tu ordenador, así que cada una necesita primero un
[túnel web](#web-tunnels).

<!--@include: ../_partials/web-chat-warning.md-->

| Aplicación web                     | Proveedor | Precio                                           |
| ---------------------------------- | --------- | ------------------------------------------------ |
| [Claude](./claude-web)             | Anthropic | Cuenta de Claude (se recomienda una suscripción) |
| [ChatGPT](./chatgpt-web)           | OpenAI    | Suscripción (para la configuración avanzada)     |
| [Mistral Vibe](./mistral-vibe-web) | Mistral   | Cuenta de Mistral                                |

La IA es la misma que en las apps de escritorio. El precio a pagar es el túnel:
más configuración, y cualquiera con el enlace puede acceder a Live.

## Túneles web {#web-tunnels}

Un túnel le da a tu Producer Pal una dirección web pública. Un túnel que se
ejecuta en el ordenador de Live y apunta a `localhost` funciona con **Remote
Control** desactivado. Uno que se ejecuta en WSL2, Docker o una máquina virtual,
o que apunta a la dirección de red del ordenador, necesita el ajuste activado.

La interfaz de chat funciona a través de los túneles de abajo. Con tu propio
dominio (un túnel de Cloudflare con nombre, un dominio personalizado de ngrok),
conectar claude.ai, ChatGPT o Mistral Vibe funciona, pero la interfaz de chat y
la API REST todavía no.

::: danger Advertencia de seguridad

Producer Pal no tiene autenticación. Cualquiera con la URL de tu túnel puede
controlar Ableton Live. Mantén la URL en secreto y compártela solo con
colaboradores de confianza. Si alguien la descubre, reinicia el túnel para
obtener una URL nueva.

Un cliente conectado también puede activar el
[audio de samples](/features/tools#sample-audio) y recibir los archivos de audio
que usa tu Live Set.

:::

### Cloudflare Quick Tunnels (recomendado) {#cloudflare-quick-tunnels-recommended}

- No hace falta cuenta para empezar
- Dominios aleatorios, así que puedes reiniciar si uno se filtra
- Instalación: `brew install cloudflared` (macOS) o
  [consulta las instrucciones de instalación en la web](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/)
- Ejecución: `cloudflared tunnel --url http://localhost:3350`

### Pinggy {#pinggy}

- No requiere instalación en macOS
- Ejecución: `ssh -R 80:localhost:3350 a.pinggy.io`
- El plan gratuito está limitado a 60 minutos,
  [consulta la web para más información](https://pinggy.io/)

### ngrok {#ngrok}

::: warning Dominio persistente

ngrok da un único dominio persistente a todas las cuentas gratuitas al
registrarse, y si se filtra, no se puede cambiar. Por eso, solo se recomienda
para clientes de pago de ngrok.

:::

- Instalación: `brew install ngrok` (macOS) o
  [consulta las instrucciones de instalación en la web](https://ngrok.com)
- Ejecución: `ngrok http http://localhost:3350`
