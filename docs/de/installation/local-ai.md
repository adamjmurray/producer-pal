---
description:
  Richte Unsloth, Ollama oder Bionic / LM Studio für lokale KI in der
  Chat-Oberfläche von Producer Pal ein. Kostenlos, privat und offline mit
  Ableton Live.
outline: [2, 3]
sourceHash: "0e7893ce0bd67a93"
---

# Lokale KI für Ableton Live {#local-ai}

Lass die KI auf deinem eigenen Computer laufen und chatte im eingebauten
Chatfenster von Producer Pal: kostenlos, privat und offline, aber weniger schlau
als Online-KI. Drei Apps können sie ausführen: [Unsloth](#unsloth) (empfohlen),
[Ollama](#ollama) oder [Bionic / LM Studio](#bionic-lm-studio).
[Andere lokale Server](#other-local-servers) funktionieren auch.

<!--@include: ../_partials/local-ai-warning.md-->

## Was du brauchst {#what-you-need}

<!--@include: ../_partials/live-requirement.md-->

## 1. Das Max-for-Live-Gerät installieren {#_1-install-the-max-for-live-device}

<!--@include: ../_partials/device-steps.md-->

## 2. Eine App für lokale KI einrichten {#_2-set-up-a-local-ai-app}

Wähle eine aus.

### Unsloth (empfohlen) {#unsloth}

Hast du das Gerät noch nicht installiert? Erledige zuerst
[Schritt 1](#_1-install-the-max-for-live-device).

Lieber das Chatfenster von Unsloth selbst? Siehe
[Unsloth als Desktop-App](./unsloth).

1. Lade [Unsloth Desktop](https://unsloth.ai/docs/desktop) herunter und
   installiere es (kostenlos).
2. Lade unter **Model hub** ein Modell herunter, das Tools unterstützt. Wenn
   dein Computer es schafft, funktionieren Qwen 3.8 Flash Next, Qwen 4 und
   Inkling 2 Mini am besten. Kleinere Versionen von Qwen, Gemma oder Mistral
   funktionieren auch. Wähle die Größe, die Unsloth für deinen Computer
   vorschlägt.
3. Lade das Modell: Wähle es in der Modellauswahl im Chatfeld von Unsloth. (Oder
   schalte unter Settings &rarr; **API & Deploy** die Option **Model
   auto-switch** ein, damit das Modell, das du in Producer Pal wählst, von
   selbst geladen wird.)

<!--@include: ../_partials/unsloth-context.md-->

4. Erstelle einen API-Schlüssel, denn Unsloth lehnt Anfragen ohne einen ab.
   Klicke unten links auf deinen Avatar, dann auf **Settings** &rarr; **API &
   Deploy**. Gib einen **Token name** wie `Producer Pal` ein und klicke auf
   **Create token**:

   <img src="/img/unsloth-api-tokens.png" alt="Ein Zugriffstoken in Unsloth erstellen" width="650"/>

   Wähle **Inference only**: Producer Pal chattet nur und listet Modelle auf.
   Kopiere den Schlüssel sofort. Unsloth zeigt ihn nur einmal an:

   <img src="/img/unsloth-api-token.png" alt="Ein neues Zugriffstoken mit Inference only in Unsloth, nur einmal angezeigt" width="650"/>

5. Einstellungen für Schritt 4:
   - Provider: **Unsloth (local)**
   - Unsloth API Key: der Schlüssel, den du kopiert hast
   - URL: lass `http://localhost:8888` stehen
   - Model: Wähle das Modell, das du geladen hast (es ist mit „loaded“ markiert)

<img src="/img/producer-pal-chat-settings-connection-unsloth.png" alt="Unsloth-Einstellungen" width="500"/>

### Ollama {#ollama}

Hast du das Gerät noch nicht installiert? Erledige zuerst
[Schritt 1](#_1-install-the-max-for-live-device).

1. Lade [Ollama](https://ollama.com/download) herunter und installiere es.
2. Lade ein Modell herunter, das andere Apps steuern kann (Ollama nennt das
   „tools“), etwa `qwen3.8`, `inkling-2-mini`, `gemma4`, `muse-glimmer` oder
   `mistral-small3.2`. Öffne das Terminal (Mac) oder die Eingabeaufforderung
   (Windows), tippe Folgendes ein und drücke Enter:

   ```
   ollama pull qwen3.8
   ```

   Setze einen anderen Namen ein, um ein anderes Modell zu bekommen. Wenn dein
   Computer es schafft, ist eine größere Version eines Modells schlauer. Stöbere
   in weiteren
   [Modellen, die Tools unterstützen](https://ollama.com/search?c=tools).

3. Öffne die Einstellungen der Ollama-App und setze **Context length** auf **16k
   oder höher**. Die Anweisungen von Producer Pal passen nicht in den
   Standardwert, und ohne sie kann die KI Producer Pal nicht nutzen. (Du nutzt
   Ollama ohne die App? Setze stattdessen `OLLAMA_CONTEXT_LENGTH=16384`.)
4. Einstellungen für Schritt 4:
   - Provider: **Ollama (local)**
   - URL: lass `http://localhost:11434` stehen (um Ollama auf einem anderen
     Computer laufen zu lassen, siehe
     [das Benutzerhandbuch](/guide/chat-ui#local-ai-settings-ollama-bionic))
   - Model: Wähle das Modell, das du heruntergeladen hast, etwa `qwen3.8`

<img src="/img/producer-pal-chat-settings-connection-ollama.png" alt="Ollama-Einstellungen" width="500"/>

### Bionic / LM Studio {#bionic-lm-studio}

Hast du das Gerät noch nicht installiert? Erledige zuerst
[Schritt 1](#_1-install-the-max-for-live-device).

Das hier gilt für Bionic. Die ältere App LM Studio funktioniert auch: Ihre Menüs
sind anders, aber die Einstellungen sind dieselben. Lieber das Chatfenster von
Bionic selbst? Siehe [Bionic / LM Studio als Desktop-App](./bionic).

1. Installiere [Bionic](https://lmstudio.ai/bionic) (kostenlos, kein Konto
   nötig).
2. Lade unter Settings &rarr; Explore ein Modell herunter, etwa eine aktuelle
   Version von Qwen, Inkling, Gemma, Mistral oder Nemotron. Es muss Tools
   unterstützen: Unter Settings &rarr; Library markiert ein Hammersymbol die
   Modelle, die das tun:

   <img src="/img/bionic-tool-icon.png" alt="Das Hammersymbol markiert ein Modell, das Tools unterstützt" width="400"/>

3. Geh zu Settings &rarr; Local Model API und schalte **Local API server** ein
   (dort sollte dann „Running“ stehen) sowie **CORS** (damit dein Browser mit
   Bionic sprechen kann). Kopiere dabei gleich die **Base URL** (standardmäßig
   `http://localhost:1234/v1`):

   ![Die Einstellungen unter Local Model API in Bionic](/img/bionic-server-settings.png)

4. Schalte **Just-in-time model loading** ein oder lade ein Modell, indem du
   zuerst kurz in Bionic damit chattest. Setze seine **Kontextlänge auf 16k
   (16000) oder höher**. Geladene Modelle stehen unter Settings &rarr; Loaded
   Instances:

   ![Eine geladene Modellinstanz in Bionic](/img/bionic-loaded-instances.png)

5. Einstellungen für Schritt 4:
   - Provider: **Bionic / LM Studio (local)**
   - URL: die Base URL, die du kopiert hast
   - Model: Wähle ein Modell, das Tools unterstützt, etwa `qwen/qwen3.8-27b`,
     `thinkingmachines/inkling-2-mini`, `google/gemma-4-e4b`,
     `mistralai/devstral-small-2-2512` oder `zai-org/glm-4.7-flash`

### Andere lokale Server {#other-local-servers}

Jede andere App, die Modelle mit einer OpenAI-kompatiblen API ausführt,
funktioniert auch: Nutze den Provider **Custom (OpenAI-compatible)** mit der URL
und dem Modellnamen der App. Siehe
[Andere Dienste](./api-keys#custom-providers).

## 3. Small Model Mode einschalten (empfohlen) {#_3-turn-on-small-model-mode-recommended}

<!--@include: ../_partials/small-model-mode.md-->

## 4. Verbinden {#_4-connect}

<!--@include: ../_partials/chat-ui-connect.md-->

<!--@include: ../_partials/check-it-works.md-->

## Tipps {#tips}

<!--@include: ../_partials/local-model-tips.md-->

## Fehlerbehebung {#troubleshooting}

- **Wirrer Text wie `<|tool_call_start|>...`, oder die KI sagt, sie könne sich
  nicht mit Ableton verbinden:** Das Modell kann keine Tools nutzen. Wähle ein
  anderes: in Ollama aus der [Tools-Liste](https://ollama.com/search?c=tools),
  in Bionic eines mit dem Hammersymbol.
- **Der Chat meldet, das Modell sei nicht geladen (Bionic):** Lade es zuerst in
  Bionic oder schalte unter Settings &rarr; Local Model API **Just-in-time model
  loading** ein.
- **Der Chat meldet, das Modell sei nicht geladen (Unsloth):** Lade das Modell
  zuerst in Unsloth oder schalte unter Settings &rarr; **API & Deploy** **Model
  auto-switch** ein.
- **Test Connection meldet „Invalid API key“ für Unsloth:** Erstelle in Unsloth
  unter **Settings** &rarr; **API & Deploy** einen neuen Schlüssel und füge ihn
  erneut ein. Ein Schlüssel, den du widerrufen hast, funktioniert nicht mehr.
- **Ollama meldet, das Modell sei nicht installiert, obwohl du es
  heruntergeladen hast:** Gib den vollen Namen ein, einschließlich des Teils
  nach dem Doppelpunkt (etwa `muse-glimmer:30b-mlx`). Tippe `ollama list` im
  Terminal, um die genauen Namen zu sehen.
- **Der Server von Bionic verhält sich seltsam:** Schalte unter Settings &rarr;
  Local Model API **Verbose logs** ein und lies dann **Server logs** auf
  derselben Seite.
- **Die erste Antwort ist langsam:** Das ist normal. Spätere Antworten im selben
  Chat sind meist viel schneller.

Für alles andere siehe den
[Leitfaden zur Fehlerbehebung](/support/troubleshooting).
