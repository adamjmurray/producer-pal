---
description:
  Aktualisiere Producer Pal auf die neueste Version. Aktualisiere das
  Max-for-Live-Gerät und das Remote Script von Hand oder per KI und behebe
  Update-Probleme.
outline: [2, 3]
sourceHash: "4753a1f51862b4c1"
---

# Producer Pal aktualisieren {#upgrading-producer-pal}

Die neueste Version ist
v{{ $frontmatter.version }} ([was ist neu?](https://github.com/adamjmurray/producer-pal/releases/latest)).

Sieh nach, welche Version dein Gerät anzeigt, und wähle dann einen Abschnitt.

## Von Hand aktualisieren {#update-by-hand}

Nimm diesen Weg, wenn du 2.4 oder älter hast, die Chat-Oberfläche, eine Web-App,
die REST-API oder den Agent Skill nutzt oder der nächste Abschnitt nicht zu
deinem Setup passt. Deine KI kann ein Gerät mit 2.4 nicht aktualisieren, also
mach das von Hand. Es dauert ein paar Minuten.

1. Lade die neue
   [Producer_Pal.amxd](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.amxd)
   herunter.
2. Speichere sie über die alte
   Kopie. <!--@include: ../_partials/save-device.md-->

3. Live fragt, ob die alte Datei überschrieben werden soll. Klicke auf **OK**:

<img src="/img/upgrade-amxd-in-user-library.png" alt="Live fragt, ob die vorhandene Producer_Pal.amxd überschrieben werden soll" width="450"/>

4. Öffne dein Live-Set erneut und prüfe, ob das Gerät
   v{{ $frontmatter.version }} anzeigt.
5. Klicke auf dem Gerät auf **Finish installation…** (oder auf **Open Chat UI**
   und dann auf **Settings → Installation**). Klicke neben Control Surface
   remote script auf **Install** (oder **Update**). Wenn bei **Max for Live
   device** der Eintrag **Install the companion devices** erscheint, klicke auch
   darauf: Die Begleitgeräte (zum Beispiel die
   [Wrapper-Geräte für Plug-ins](/guide/plugins)) werden getrennt vom Remote
   Script installiert.
6. <!--@include: ../_partials/control-surface.md-->
   Wenn du das Remote Script schon eingerichtet hattest, merkt sich Live deine
   Auswahl unter Bedienoberfläche, und du musst nur neu starten.
7. **Nur Claude Desktop:** Geh zu Settings → Desktop app → Extensions, klicke
   bei Producer Pal auf das Menü `...` und wähle **Uninstall**. Öffne dann die
   neue
   [Producer_Pal.mcpb](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb)
   (siehe [Installation in Claude Desktop](./claude-desktop)).
8. Starte deine KI-App neu und beginne eine neue Unterhaltung.

Apps, die mit `npx -y producer-pal@latest` eingerichtet sind (Claude Code,
Codex, Antigravity CLI und andere), aktualisieren sich selbst, ebenso der
eingebaute Chat.

## Von deiner KI aktualisieren lassen {#let-your-ai-update-it}

Für 2.5 oder neuer, mit `npx producer-pal` oder der Claude-Desktop-Erweiterung
(nicht im Modus für kleine Modelle) und laufendem
[Remote Script](/guide/remote-script).

1. Aktualisiere die Verbindung. Claude Desktop: Deinstalliere die alte
   Erweiterung (Settings → Desktop app → Extensions, Menü `...`, **Uninstall**)
   und öffne die neue
   [Producer_Pal.mcpb](https://github.com/adamjmurray/producer-pal/releases/latest/download/Producer_Pal.mcpb).
   `npx -y producer-pal@latest`: Nichts zu tun. Starte dann deine KI-App neu und
   beginne eine neue Unterhaltung.
2. Bitte die KI, **Producer Pal und sein Remote Script zu aktualisieren**.
3. Starte Live neu. Deine Einstellung für die Bedienoberfläche bleibt erhalten.
   Die KI bittet dich vielleicht zwischendurch um einen Neustart. Mach ihn und
   lass sie dann weitermachen.

## Seltenere Fälle {#less-common-situations}

Die meisten können diesen Abschnitt überspringen. Jeder Teil ist nur wichtig,
wenn er dein Setup beschreibt.

### Gerät außerhalb der User Library gespeichert {#device-saved-outside-the-user-library}

Installiere es ab jetzt wie oben gezeigt im Ordner Max MIDI Effect. Manche
Funktionen suchen es dort, etwa wenn ein Coding-Agent Producer Pal zu einem
Live-Set hinzufügt, und es werden mehr. Deine bestehenden Sets nutzen weiter die
alte Kopie: Lösche in jedem das Producer-Pal-Gerät und füge es erneut aus dem
Ordner Max MIDI Effect hinzu.

### Mit „Collect All and Save“ gespeicherte Projekte {#projects-saved-with-collect-all-and-save}

Wenn **Files from User Library** auf **Yes** stand, hat das Projekt eine eigene
Kopie des Geräts, und das Update erreicht sie nicht. Lösche in jedem solchen
Projekt das Producer-Pal-Gerät und füge es erneut aus dem Ordner Max MIDI Effect
hinzu.

<img src="/img/collect-all-and-save.png" alt="Der Dialog Collect All and Save in Live mit Files from User Library auf Yes" width="450"/>

### Update von einer Version vor 2.1.0 {#upgrading-from-a-version-before-2-1-0}

Kopiere deinen Projektkontext (den Text im Tab Context des Geräts) an einen
sicheren Ort, bevor du das Gerät ersetzt, und füge ihn dann in das neue ein.
Seit 2.1.0 wird der Projektkontext in deinem Live-Projektordner gesichert und
von selbst übernommen
([eine Ausnahme](/support/known-issues#recent-project-context-can-be-lost-on-a-device-upgrade-pre-2-1-0-devices)).

### `npx producer-pal` ohne `@latest` verwenden {#using-npx-producer-pal-without-latest}

Ändere es zu `npx -y producer-pal@latest`, damit immer die aktuelle Version
geladen wird. Siehe
[`npx` führt eine alte Version aus](/support/troubleshooting#npx-is-running-an-old-version).

### Producer Pal aus eigenen Skripten aufrufen {#calling-producer-pal-from-your-own-scripts}

Über [MCP](/guide/npx-cli), die [REST-API](/guide/rest-api) oder einen
[Agent Skill](/guide/skills) können sich die Ein- und Ausgabeformate mit jedem
Release ein wenig ändern. Im [Migrationsleitfaden](/guide/migration) steht, was
sich seit deiner Version geändert hat.

## Wenn etwas nicht funktioniert {#if-something-s-not-working}

- Stell sicher, dass du die `.amxd`-Datei ersetzt und keine zweite Kopie
  hinzugefügt hast
- Versuch, das Producer-Pal-Gerät aus deinem Set zu löschen und es erneut aus
  dem Ordner Max MIDI Effect hinzuzufügen
- Claude Desktop: Stell sicher, dass du die alte Erweiterung zuerst
  deinstalliert hast
- Das Remote Script meldet, dass es veraltet ist: **Settings → Installation →
  Update**, dann Live neu starten
- **Finish installation…** erscheint nach dem Update des Remote Script immer
  noch: **Settings → Installation → Install the companion devices**
- Starte deine KI-App vollständig neu und beginne eine neue Unterhaltung

Weitere Hilfe findest du in der [Fehlerbehebung](/support/troubleshooting).

## Versionsverlauf {#version-history}

Den vollständigen
[Release-Verlauf](https://github.com/adamjmurray/producer-pal/releases) findest
du auf GitHub.
