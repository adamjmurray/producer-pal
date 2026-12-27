---
description:
  "Steuere Ableton Live vom Handy oder einem anderen Computer aus: mit Remote
  Control von Producer Pal im Netzwerk oder per Web-Tunnel für Chat-Websites."
sourceHash: "e22f34e6f56df350"
---

# Remote-Zugriff {#remote-access}

Erreiche Producer Pal von woanders als dem Live-Computer: von einem anderen
Computer in deinem Netzwerk oder von einer Chat-Website (claude.ai, ChatGPT,
Mistral Vibe) über einen Web-Tunnel.

## Lokale Netzwerke {#local-networks}

Für Studios, Klassenräume oder Auftritte in einem lokalen Netzwerk brauchst du
keinen Tunnel. Standardmäßig kann sich nur der Live-Computer verbinden. Damit
sich auch Handys und andere Computer verbinden können, schalte **Remote
Control** im [Setup-Tab](/guide/device#setup-tab) des Geräts ein. Die
Einstellung wird für diesen Computer gespeichert, nicht in deinen Live-Sets. Sie
wirkt sofort, und offene Verbindungen brechen kurz ab. Du kannst sie auch in der
Chat-Oberfläche unter Settings → Installation → Remote Control einschalten. Das
geht in der Chat-Oberfläche, die auf dem Live-Computer unter `localhost`
geöffnet ist. Andere Handys und Computer in deinem Netzwerk, Web-Tunnel und
andere Websites können sie nicht einschalten.

::: warning Kein Passwort

Ist die Einstellung an, kann jeder im selben Netzwerk Ableton Live steuern.
Producer Pal hat kein Passwort, also schalte sie nur in einem Netzwerk ein, dem
du vertraust, und schalte sie wieder aus, wenn du fertig bist. Ein anderer Port
(Standard: 3350) macht es unwahrscheinlicher, dass jemand Producer Pal zufällig
findet, ist aber keine echte Zugriffskontrolle.

Ein verbundener Client kann außerdem
[Sample-Audio](/features/tools#sample-audio) einschalten und die Audiodateien
aus deinem Live-Set empfangen.

:::

**Update auf 2.6:** Andere Handys und Computer konnten sich vorher auch ohne
diese Einstellung verbinden. Jetzt geht das erst, wenn du sie einschaltest.

Passe das `:3350` in den Verbindungseinstellungen deiner KI an, wenn du den Port
im Max-for-Live-Gerät von Producer Pal änderst.

### Chatten vom Handy oder einem anderen Computer {#chat-from-a-phone-or-another-computer}

1. Schalte **Remote Control** im Setup-Tab des Geräts ein.
2. Verbinde das Handy oder den anderen Computer mit demselben WLAN wie den
   Live-Computer.
3. Finde die IP-Adresse des Live-Computers heraus. Auf dem Mac:
   Systemeinstellungen → WLAN → Details → TCP/IP. Unter Windows: Einstellungen →
   Netzwerk und Internet → WLAN → dein Netzwerk.
4. Öffne im Browser des Handys `http://<that address>:3350`, zum Beispiel
   `http://192.168.1.20:3350`.
5. Richte die KI in den Einstellungen des Chats ein. Jeder Browser hat seine
   eigenen Einstellungen, also füge deinen API-Schlüssel noch einmal ein.

Manches funktioniert nur auf dem Live-Computer: der Sprachmodus und das Ändern
der Einstellungen des Geräts selbst. In den Einstellungen der Chat-Oberfläche
auf einem anderen Gerät gelten **small model mode** und **notation** nur für
diesen Browser, und **Live API** und **Send sample audio to MCP clients** zeigen
ihre Einstellung an, lassen sich aber nur auf dem Live-Computer ändern.

[Lokale KI](./local-ai) auf dem Live-Computer funktioniert auch vom Handy aus:
Lass die URL von Unsloth, Ollama oder Bionic auf ihrem Standardwert
(`http://localhost:8888`, `http://localhost:11434` oder
`http://localhost:1234`), dann leitet Producer Pal den Chat an den Live-Computer
weiter. Eine eigene URL wird direkt vom Handy aus aufgerufen. Solange Remote
Control oder ein Web-Tunnel an ist, kann jeder, der Producer Pal erreicht, auf
diese Weise auch deine lokale KI nutzen und Modelle in Bionic / LM Studio laden
und entladen (aber nie herunterladen oder löschen).

### API-Schlüssel über unverschlüsseltes HTTP {#api-keys-over-plain-http}

Die Chat-Oberfläche speichert deinen API-Schlüssel verschlüsselt im Browser. Der
Schlüssel eines Online-Anbieters geht direkt von deinem Browser an den Anbieter,
nicht über einen Server von Producer Pal. (Der Sprachmodus, der nur auf dem
Live-Computer funktioniert, schickt den Schlüssel an Producer Pal auf diesem
Computer, um beim Anbieter ein kurzlebiges Token zu holen.)

Anders ist es bei einem Schlüssel für lokale KI auf dem Live-Computer, etwa dem
von Unsloth: Vom Handy oder einem anderen Computer aus geht er über Producer Pal
zum Modellserver, über dieselbe unverschlüsselte Verbindung, die weiter unten
beschrieben ist.

Durch die Verschlüsselung liegt dein Schlüssel nicht im Klartext im
Browserspeicher, sodass ihn ein beliebiges Programm, das deine Dateien nach
API-Schlüsseln durchsucht, nicht findet. Das ist besser, als Schlüssel in einer
reinen Textdatei aufzubewahren, wie es viele Tools tun. Gegen etwas, das gezielt
die Chat-Oberfläche angreift, hilft es nicht: Der Schlüssel zum Entschlüsseln
liegt im selben Browser, und jedes Skript, das in der Seite läuft, kann ihn
benutzen.

Auf einem Handy oder anderen Computer beginnt die Adresse mit `http://`, die
Verbindung zur Chat-Oberfläche ist also nicht verschlüsselt. Dein Schlüssel wird
weiterhin verschlüsselt gespeichert, aber jeder in diesem Netzwerk könnte die
Seite verändern. In einem vertrauenswürdigen Netzwerk zu Hause oder im Studio
ist das meist in Ordnung. Ein [Web-Tunnel](#web-tunnels) bietet eine
verschlüsselte Verbindung und ist der bessere Weg, die Chat-Oberfläche von einem
anderen Computer aus zu nutzen.

## Web-Chat {#web-chat}

Nutze Producer Pal von der Chat-Website eines Anbieters aus. Websites können
Live auf deinem Computer nicht erreichen, deshalb braucht jede zuerst einen
[Web-Tunnel](#web-tunnels).

<!--@include: ../_partials/web-chat-warning.md-->

| Web-App                            | Anbieter  | Kosten                             |
| ---------------------------------- | --------- | ---------------------------------- |
| [Claude](./claude-web)             | Anthropic | Claude-Konto (Abo empfohlen)       |
| [ChatGPT](./chatgpt-web)           | OpenAI    | Abo (für erweiterte Einstellungen) |
| [Mistral Vibe](./mistral-vibe-web) | Mistral   | Mistral-Konto                      |

Die KI ist dieselbe wie in den Desktop-Apps. Der Nachteil ist der Tunnel: mehr
Einrichtung, und jeder mit dem Link kann Live erreichen.

## Web-Tunnels {#web-tunnels}

Ein Tunnel gibt deinem Producer Pal eine öffentliche Webadresse. Ein Tunnel, der
auf dem Live-Computer läuft und auf `localhost` zeigt, funktioniert auch mit
ausgeschaltetem **Remote Control**. Einer, der in WSL2, Docker oder einer VM
läuft oder auf die Netzwerkadresse des Computers zeigt, braucht die Einstellung.

Die Chat-Oberfläche funktioniert über die unten genannten Tunnel. Mit deiner
eigenen Domain (ein benannter Cloudflare-Tunnel, eine eigene ngrok-Domain)
lassen sich claude.ai, ChatGPT oder Mistral Vibe verbinden, die Chat-Oberfläche
und die REST API aber noch nicht.

::: danger Sicherheitswarnung

Producer Pal hat keine Authentifizierung. Jeder mit deiner Tunnel-URL kann
Ableton Live steuern. Halte die URL geheim und teile sie nur mit Mitwirkenden,
denen du vertraust. Falls jemand sie entdeckt, starte deinen Tunnel neu, um eine
neue URL zu bekommen.

Ein verbundener Client kann außerdem
[Sample-Audio](/features/tools#sample-audio) einschalten und die Audiodateien
aus deinem Live-Set empfangen.

:::

### Cloudflare Quick Tunnels (empfohlen) {#cloudflare-quick-tunnels-recommended}

- Für den Einstieg brauchst du kein Konto
- Zufällige Domains, sodass du neu starten kannst, wenn eine bekannt wird
- Installieren: `brew install cloudflared` (macOS) oder
  [Installationsanleitung auf der Website ansehen](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/)
- Starten: `cloudflared tunnel --url http://localhost:3350`

### Pinggy {#pinggy}

- Unter macOS ist keine Installation nötig
- Starten: `ssh -R 80:localhost:3350 a.pinggy.io`
- Kostenlose Stufe auf 60 Minuten begrenzt,
  [mehr Infos auf der Website](https://pinggy.io/)

### ngrok {#ngrok}

::: warning Dauerhafte Domain

ngrok gibt allen kostenlosen Konten bei der Anmeldung eine einzige dauerhafte
Domain, die sich nicht ändern lässt, wenn sie bekannt wird. Deshalb wird ngrok
nur zahlenden ngrok-Kunden empfohlen.

:::

- Installieren: `brew install ngrok` (macOS) oder
  [Installationsanleitung auf der Website ansehen](https://ngrok.com)
- Starten: `ngrok http http://localhost:3350`
