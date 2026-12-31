---
title: Cómo funciona Producer Pal dentro de Ableton Live
description:
  Cómo Producer Pal ejecuta un servidor Node.js completo dentro de Ableton Live
  con Max for Live, unido a la Live API para controlar tu Live Set en tiempo
  real.
sourceHash: "95c30a6040a594ab"
---

# Cómo funciona Producer Pal dentro de Ableton Live {#how-producer-pal-runs-inside-ableton-live}

El nuevo **Extensions SDK** de Ableton no es la única forma moderna de ejecutar
JavaScript dentro de Live. Producer Pal lleva tiempo ejecutando un servidor
JavaScript completo dentro de Live, con control en tiempo real de tu Live Set,
mediante Max for Live. Por eso también puede hacer
[cosas que una extensión todavía no puede hacer](/how-it-works/why-not-an-extension).

## Dos motores, dos mitades del trabajo {#two-engines-two-halves-of-the-job}

Max for Live viene incluido con Live desde hace más de una década. Dentro hay
dos motores de JavaScript muy distintos, y cada uno tiene algo que le falta al
otro:

- **El motor de la Live API.** Es la parte que de verdad puede _tocar_ tu Live
  Set: iniciar y detener la reproducción, lanzar clips y escenas, leer y
  escribir casi cualquier propiedad de cualquier pista, clip o dispositivo, y
  referirse a cada objeto por un **ID estable** que lo sigue aunque muevas las
  cosas. Funciona en tiempo real y llega mucho más lejos que el Extensions SDK,
  aunque no todas las operaciones son posibles (consulta
  [Más que un envoltorio](/how-it-works/more-than-a-wrapper) para los casos
  límite). Lo que _no puede_ hacer es ejecutar un servidor moderno, instalar
  librerías ni hablar con una IA en internet.

- **Un entorno Node.js moderno.** Es **Node.js** completo funcionando dentro de
  Live: servidores web reales, todo el ecosistema de librerías de **npm**,
  acceso a la red, todo. Es el "JavaScript de verdad" que mucha gente cree que
  solo puede ofrecer una extensión. Lo que _no puede_ hacer por sí solo es
  acceder a tu Live Set; no tiene acceso directo a la Live API.

Ninguno basta por sí solo.

## El puente {#the-bridge}

El núcleo de Producer Pal es un **puente que hace que estos dos motores
funcionen como uno**, dentro de un único dispositivo Max for Live:

<!-- prettier-ignore -->
<div style="max-width: 560px; margin: 1.5rem auto;">
  <svg viewBox="0 0 600 400" width="100%" role="img" aria-labelledby="bridge-title bridge-desc" xmlns="http://www.w3.org/2000/svg" style="font-family: var(--vp-font-family-base);">
    <title id="bridge-title">Cómo Producer Pal conecta una IA a Ableton Live</title>
    <desc id="bridge-desc">Una IA se conecta mediante el Model Context Protocol al dispositivo Producer Pal, que contiene un servidor Node.js unido por un puente a la Live API, que controla tu Live Set de Ableton Live.</desc>
    <defs>
      <marker id="bd-arrow" markerWidth="9" markerHeight="9" refX="6" refY="3" orient="auto" markerUnits="strokeWidth">
        <path d="M0,0 L7,3 L0,6 Z" style="fill: var(--vp-c-text-2);" />
      </marker>
    </defs>
    <text x="300" y="24" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 15px; font-weight: 600;">IA: Claude, Gemini, ChatGPT, modelos locales…</text>
    <line x1="300" y1="36" x2="300" y2="92" style="stroke: var(--vp-c-text-2); stroke-width: 1.5;" marker-end="url(#bd-arrow)" />
    <text x="312" y="68" text-anchor="start" style="fill: var(--vp-c-text-2); font-size: 13px; font-style: italic;">Model Context Protocol</text>
    <rect x="40" y="100" width="520" height="180" rx="12" style="fill: var(--vp-c-bg-soft); stroke: var(--vp-c-brand-1); stroke-width: 2;" />
    <text x="300" y="128" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 15px; font-weight: 600;">Dispositivo Producer Pal</text>
    <rect x="72" y="152" width="156" height="92" rx="8" style="fill: var(--vp-c-bg); stroke: var(--vp-c-divider); stroke-width: 1.5;" />
    <text x="150" y="190" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 14px;">Servidor Node.js</text>
    <text x="150" y="212" text-anchor="middle" style="fill: var(--vp-c-text-2); font-size: 12px;">npm · red</text>
    <rect x="258" y="152" width="84" height="92" rx="8" style="fill: var(--vp-c-bg); stroke: var(--vp-c-divider); stroke-width: 1.5;" />
    <text x="300" y="203" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 14px;">puente</text>
    <rect x="372" y="152" width="156" height="92" rx="8" style="fill: var(--vp-c-bg); stroke: var(--vp-c-divider); stroke-width: 1.5;" />
    <text x="450" y="190" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 14px;">Live API</text>
    <text x="450" y="212" text-anchor="middle" style="fill: var(--vp-c-text-2); font-size: 12px;">control total</text>
    <text x="243" y="205" text-anchor="middle" style="fill: var(--vp-c-text-2); font-size: 20px;">⇄</text>
    <text x="357" y="205" text-anchor="middle" style="fill: var(--vp-c-text-2); font-size: 20px;">⇄</text>
    <line x1="300" y1="280" x2="300" y2="336" style="stroke: var(--vp-c-text-2); stroke-width: 1.5;" marker-end="url(#bd-arrow)" />
    <rect x="176" y="346" width="248" height="42" rx="8" style="fill: var(--vp-c-bg-soft); stroke: var(--vp-c-divider); stroke-width: 1.5;" />
    <text x="300" y="372" text-anchor="middle" style="fill: var(--vp-c-text-1); font-size: 15px; font-weight: 600;">Tu Live Set de Ableton</text>
  </svg>
</div>

La IA se conecta al servidor Node.js. Cuando pide, por ejemplo, _"añade una
línea de bajo de cuatro compases y reprodúcela"_, el servidor pasa ese trabajo
por el puente al motor de la Live API, que lo ejecuta en tu Live Set en tiempo
real y luego informa del resultado.

Conseguir que los dos motores se comuniquen de forma fiable es la parte
delicada, y por eso no se ve este enfoque a menudo. Para saber cómo mueve los
datos el puente (JSON enviado por cables de patch de Max, dividido en trozos
para sortear un límite de longitud), consulta
[El puente: JSON por cables de patch](/how-it-works/the-bridge).

## Un solo dispositivo para el núcleo {#one-device-for-the-core}

El núcleo vive en un único dispositivo Max for Live. Colócalo en una pista y
todo el puente se pone en marcha con él: servidor, acceso a la Live API y todo
lo demás. Sin procesos aparte que lanzar, sin malabares entre una extensión y un
dispositivo auxiliar.

A su lado va un pequeño complemento: el [Remote Script](/guide/remote-script),
una superficie de control de Live que hace lo que Max for Live no puede hacer
por sí solo, como la automatización de clips, cargar plug-ins y deshacer. El
botón **Finish installation…** del dispositivo abre la pestaña que lo instala.
Después reinicia Live y elige Producer Pal como Superficie de control.
