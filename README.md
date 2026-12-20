# Codex Chat für Windows

Mehrsprachige, unabhängige Browseroberfläche für die OpenAI Codex CLI. Mit Live-Antworten, Chatverlauf, Modellwahl, Kontingentanzeige und optionalem lokalem Diktat. **Der Chat verwendet die OpenAI-Modelle der Codex CLI.** Melde dich in der CLI mit deinem eigenen ChatGPT-Konto mit Codex-Zugang an. Modelle, Chats und Kontingente stammen aus dieser Anmeldung. Für den Textchat musst du kein lokales KI-Modell herunterladen.

Whisper ist ausschließlich für das optionale Mikrofon zuständig. Es wandelt Sprache auf deinem PC in einen bearbeitbaren Text um. Die Antwort erzeugt Codex.

## Installation

1. Unter Windows 10 oder 11 (x64) [Python 3.13](https://www.python.org/downloads/windows/) mit der Option **Add Python to PATH** installieren.
2. Die [Codex CLI](https://developers.openai.com/codex/cli/) für Windows installieren. Im Terminal `codex` starten und die Anmeldung mit ChatGPT wählen. In einem neuen Terminal prüfen, dass `python --version` und `codex --version` funktionieren.
3. Unter **Releases → Latest → Assets** die Datei **Codex-Chat-Setup.exe** herunterladen und starten. Das Setup ist nicht digital signiert. Windows kann eine Warnung zum unbekannten Herausgeber anzeigen.
4. Das Setup installiert für das aktuelle Windows-Konto in `%LOCALAPPDATA%\Programs\Codex Chat` und erstellt automatisch ein Symbol auf dem Desktop und im Startmenü. Die Installation benötigt keine Administratorrechte. Bei einem bereits vorhandenen gleichnamigen Desktop-Symbol erhält der neue Link den Zusatz „(installiert)“.
5. **Codex Chat** doppelklicken. Beim ersten Start werden Python-Pakete in einer eigenen Umgebung installiert. Das kann einige Minuten dauern.
6. Optional im Startmenü **Codex Chat → Spracheingabe installieren** wählen. Das lädt [Whisper Small](https://huggingface.co/Systran/faster-whisper-small) von Hugging Face herunter (ca. 486 MB) und prüft die SHA-256-Werte.

Für Updates alle Chat-Tabs schließen und das neue Setup ausführen. Zum Entfernen **Einstellungen → Apps → Installierte Apps → Codex Chat** verwenden. Die Codex CLI, ihre Anmeldung und die dort gespeicherten Chats bleiben erhalten. Eigene Projekte außerhalb des Installationsordners speichern.

### Alternative ohne Setup

Das ZIP vollständig in einen beschreibbaren Ordner entpacken und **start.bat** ausführen. Optional **install-voice.bat** für das Diktat starten. Für eine Desktop-Verknüpfung per Rechtsklick auf **start.bat** eine Verknüpfung erstellen. Das ZIP enthält zusätzlich Tests und den Quelltext des Installers.

**Datenschutz und Zugriff.** Die Oberfläche ist an 127.0.0.1 gebunden. Wer lokal auf den laufenden Server zugreifen kann, kann die angemeldete CLI nutzen. Den Port nicht freigeben oder weiterleiten. Nachrichten und Projektkontext werden über die eigene Codex CLI verarbeitet. Abhängig vom Konto können Kosten oder Kontingentverbrauch entstehen.

## Start und Ende

Doppelklick auf **Codex Chat** auf dem Desktop oder auf **start.bat**. Die Oberfläche öffnet sich unter http://127.0.0.1:8765 im Standardbrowser. Beim Start öffnet die Batchdatei den Browser einmal. Weitere Starts derselben Instanz werden ignoriert. Nach dem Schließen des letzten Chat-Tabs beendet sich der Server nach einer kurzen Wartezeit für ein mögliches Neuladen. Alternativ im Konsolenfenster Strg+C drücken.

Vorausgesetzt sind Python 3.11 oder neuer und eine eingerichtete, angemeldete Codex CLI im PATH. Getestet mit Python 3.13 und Codex 0.179.0. Beim ersten Start richtet die Batchdatei bei Bedarf die lokale .venv ein. Für den Paketdownload und die Codex-Dienste ist Internet erforderlich. Die Weboberfläche einschließlich Markdown und Highlighting wird lokal ausgeliefert.

## Sprache und Zeitangaben

Unter **Einstellungen > Anzeige** schaltet **Sprache / Language** die Oberfläche und die Diktatsprache gemeinsam um. Verfügbar sind Deutsch, Englisch, Spanisch, Französisch, brasilianisches Portugiesisch, vereinfachtes Chinesisch, Japanisch, Hindi, Indonesisch und Russisch. Die Auswahl bleibt in diesem Browser gespeichert. Nachrichten und Projektinhalte werden nicht übersetzt. Die Auswahl sendet keine Anfrage an Codex.

Die deutschen Originaltexte dienen als Schlüssel und Rückfallwert. Pro weiterer Sprache gibt es eine Datei unter `static/i18n/`. Für neue Sprachen die Einträge von `en.js` übernehmen, die Werte übersetzen, den Sprachcode in `static/locale.js` registrieren und die Whisper-Unterstützung in `voice.py` prüfen.

Neben den Nachrichten steht die lokale Zeit. Wenn Codex keine einzelne Zeit gespeichert hat, markiert **≈** den Beginn oder das Ende des Auftrags. Bei Live-Text ohne gespeicherte Zeit wird die Empfangszeit angezeigt. Der Tooltip nennt die Quelle und Zeitzone.

## Schritte anzeigen

Der Chat fordert mit `summary: auto` die verfügbaren Zusammenfassungen von Codex an. Ob ein Modell eine Zusammenfassung liefert, kann je nach Aufgabe variieren. Während eines gemeldeten Denkschritts laufen ein bis drei Punkte. Ohne übermittelten Text bleibt ein kurzer Hinweis ohne Aufklappfunktion. Die einzeilige Terminalvorschau zeigt den Anfang des Befehls und den Exit-Code. Aufklappen zeigt den gesamten gelieferten Befehl und die Ausgabe.

## Rückfragen

Bei einer strukturierten Rückfrage eine Option auswählen oder selbst schreiben. Erst **Antwort senden** übermittelt die Eingaben. Esc sendet nichts. **Aufgabe stoppen** unterbricht den Turn. Bei nicht blockierenden Fragen kann Codex weiterarbeiten. Schließt die CLI eine Frage vorzeitig, können nicht geheime Antworten als Entwurf übernommen werden. Antworten auf normale Textfragen lassen sich auch während eines laufenden Turns über das Eingabefeld senden.

Die App aktiviert die experimentelle CLI-Funktion `default_mode_request_user_input` nur für ihren eigenen Prozess. Die lokalen Codex-Einstellungen bleiben unverändert.

## Lange Nachrichten und angeheftete Chats

Eigene Nachrichten zeigen zunächst bis zu sieben Zeilen. Auf die Fläche oder **Mehr anzeigen** klicken, um den vollständigen Text zu sehen. Kopieren, Bearbeiten und Senden verwenden den ganzen Text. Über **••• → Anheften** erscheinen wichtige Chats mit einem Stern oben in ihrer Projektgruppe. Der Browser speichert dafür nur die Chat-IDs. Beide Funktionen arbeiten lokal.

## Einstellungen

Das Zahnrad oben rechts öffnet die Anzeigeoptionen, Textvorlagen und den Link zum neuesten Release. Die optionale Kontextanzeige schätzt die Auslastung aus dem letzten Tokenbericht der CLI und der Kontextgröße. Sie misst nicht das verbleibende Kontingent. Vorlagen bleiben im lokalen Browserspeicher. Keine Geheimnisse darin ablegen. Einfügen überträgt den Text nur in den Entwurf. Die Punkte bei „Codex arbeitet“ laufen bis zum Abschluss oder Abbruch des Auftrags.

## Bedienung

- Für einen neuen Chat einen absoluten Projektpfad eingeben oder einen bekannten Ordner auswählen. Codex lädt die Projektanweisungen. Die Modellauswahl zeigt alle sichtbaren Einträge von model/list der angemeldeten CLI, einschließlich älterer Modelle. Die Reasoning-Stufen stammen aus derselben Antwort.
- Enter sendet, Umschalt+Enter fügt einen Zeilenumbruch ein. Stopp unterbricht einen laufenden Turn. Details zu Befehlen, Diffs und den von Codex bereitgestellten Denkschritten lassen sich aufklappen. Nachrichten und Codeblöcke sind einzeln kopierbar.
- Die Seitenleiste gruppiert Chats nach Projekt. Die Suche prüft Titel, Vorschau und Pfad. Über ••• lassen sich Chats umbenennen, duplizieren und archivieren. Zum Fortsetzen archivierter Chats zuerst im Archiv wiederherstellen.
- **Bearbeiten** übernimmt den Text in den Eingabebereich. Senden erzeugt per thread/fork einen Zweig bis einschließlich des vorherigen Turns. Bei der ersten Nachricht beginnt ein neuer Chat im selben Ordner. Anhänge werden nicht übernommen. Originalverlauf und vorhandene Dateiänderungen bleiben erhalten.
- Der Header zeigt den freien Anteil beider Kontingente mit lokaler Reset-Zeit und Countdown in Tagen, Stunden, Minuten und Sekunden. Der Pfeil rechts oben lädt beide Kontingente, die aktuelle Chatliste sowie Modelle und Thinking-Stufen neu. Der Haken mit Uhrzeit bestätigt den Erfolg. Beim Öffnen lädt die Oberfläche dieselben Daten. Nach Abschluss oder Abbruch eines Turns lädt sie Kontingente und Chatliste erneut. Kontingentmeldungen von Codex werden sofort angezeigt. Der Countdown läuft lokal im Sekundentakt.

## Lokales Diktat

Mikrofon rechts neben der Modellauswahl anklicken oder Alt+M drücken und beim ersten Mal den Mikrofonzugriff erlauben. Das rote Quadrat oder erneut Alt+M beendet das Diktat. Esc verwirft es. Nach maximal drei Minuten endet die Aufnahme automatisch. Der Text erscheint an der Cursorposition oder ersetzt die markierte Passage. Du entscheidest, wann du sendest.

Whisper Small verarbeitet das Diktat in der ausgewählten Sprache auf der CPU. Beim ersten Diktat dauert das Laden einige Sekunden. Das Modell liegt unter speech-model/ (Systran/faster-whisper-small). Die Oberfläche verarbeitet Mikrofonaufnahmen im Arbeitsspeicher auf diesem Rechner. Erst beim Senden geht der Nachrichtentext an Codex. Für die Aufnahme eignet sich ein aktueller Chrome oder Edge.

**Gesamte Antwort kopieren** erscheint einmal pro Antwort und kopiert alle Modelltexte seit der zugehörigen Nutzernachricht in Reihenfolge, einschließlich Zwischenberichten, Tabellen und Code. Der Schalter **Schritte anzeigen** rechts neben dem Thinking-Modus blendet zusätzlich die von Codex gelieferten Denkschritte, Befehle, Ausgaben und Dateiänderungen ein und nimmt sie auch bei zugeklappten Details in die Kopie auf. Die eigene Nachricht bleibt außen vor. Die Auswahl wird lokal gespeichert. Codeblöcke lassen sich weiterhin separat kopieren.

## Berechtigungen und Technik

Das Backend startet pro Tab einen eigenen codex app-server über stdio. Es liest oder bearbeitet keine internen Codex-Dateien. Die CLI übernimmt die bestehende Konfiguration. Bei Vollzugriff und ausgeschalteten Rückfragen können Befehle ohne Bestätigung Dateien auch außerhalb des Projektordners verändern. Nur vertrauenswürdige Projekte öffnen. Freigabeanfragen der CLI erscheinen als Dialog. Zum Beenden schließt das Backend stdin. Ein Windows-Jobobjekt sichert die Prozessbereinigung ab.

Das Protokollschema lässt sich bei Bedarf mit `codex app-server generate-json-schema --out .\schemas` erzeugen. Lokal eingebunden sind markdown-it 14.1.1 und highlight.js 11.11.1. Die Lizenztexte liegen im Projektordner.

## Prüfungen in PowerShell

Im entpackten Quellcode nach dem ersten Start ausführen. Der Browser-Test nutzt Port 18765 und eine simulierte deutsche Stimme (Microsoft Hedda Desktop).

```powershell
.\.venv\Scripts\python -m compileall -q .
.\.venv\Scripts\python -m pytest -q
```

Der Live-Test ruft ausschließlich Initialisierung, Modelle, Thread-Liste und Kontingent ab. Der optionale Browser-Test benötigt Google Chrome und Playwright und das installierte Sprachmodell.

```powershell
.\.venv\Scripts\python -m pip install playwright
.\.venv\Scripts\python browser_check.py
.\.venv\Scripts\python launch_check.py
```

Der Browser-Test startet start.bat ohne automatische Browseröffnung und prüft die Anzeige in Chrome. Schreibaktionen werden über einen simulierten WebSocket getestet.
