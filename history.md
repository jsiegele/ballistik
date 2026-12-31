# Verlauf der Ballistik-App

Was wann geändert wurde, warum, und was noch offen ist. Bedienung und Technik stehen in `README.md`.

## Aktueller Stand (31.12.2026)

- Version **2.10.1** auf `main`.
- Open Source unter GPL-3.0.
- Web-App fürs iPhone: https://jsiegele.github.io/ballistik-app/ (öffentliches Repo `ballistik-app`, nur die fertigen Dateien).
- Releases mit APK: https://github.com/jsiegele/ballistik/releases
- 69 Tests bestehen. Die Bedienung ist nur im Browser geprüft, eine vollständige Prüfung am Handy steht aus.

## Versionen

### 2.10.1 (31.12.2026)
- Ballistik-Dial: Die Profilliste zeigt zuerst, was am Dial liegt, mit den abweichenden Werten (Dial → App), danach was es nur in der App gibt.
- Profile lassen sich einzeln übertragen oder nur am Dial löschen; in der App bleiben sie und können wieder übertragen werden. Anfangs ist nichts angehakt, nicht Angehaktes bleibt unverändert.
- Verbindung, Übertragen und Löschen am echten Handy mit dem echten Dial erprobt.

### 2.10.0 (31.12.2026)
- Neu (Android-App): Verbindung zum Ballistik-Dial, einem selbst gebauten Klick-Rechner. Profile per Bluetooth übertragen und seine Anzeige live mitlesen, mit Gegenprobe durch den Rechenkern der App.
- Bewusst kein laufender Abgleich von Entfernung, Winkel oder Luft: App und Dial bleiben unabhängig. Ohne Dial ändert sich nichts.
- Neue Berechtigungen für Bluetooth, abgefragt erst beim Verbinden. In der Web-App ist der Bereich ausgeblendet, weil Safari kein Bluetooth kann.
- Liveansicht am echten Handy erprobt. Das Übertragen ist gegen den echten Dial geprüft, aber vom Mac aus und noch nicht vom Handy.

### 2.9.3 (27.12.2026)
- Behoben (Android-App): Mit aktivem VPN, etwa Tailscale, blieb die Anzeige „Offline“ im Flugmodus aus, weil der Browser das VPN als Netz zählt. Die App fragt jetzt Android direkt nach WLAN und Mobilfunk (`NetworkStatusPlugin`). In der Web-App bleibt diese Lücke.
- Mit und ohne VPN im Android-Emulator geprüft (AVD `ballistik`, Android 15).

### 2.9.2 (27.12.2026)
- Anzeige „Offline“ neben dem Profil, wenn das Gerät kein Netz hat. Die Android-App braucht dafür ACCESS_NETWORK_STATE.
- Wetter: Findet die schnelle Ortung nichts, sucht die App noch einmal mit GPS.
- Hinweis zur Geschossstabilität ist zwischen Sg 1,0 und 1,3 kein roter Alarm mehr. Kalte, dichte Luft löst ihn auch bei brauchbaren Ladungen aus, die berechnete Höhe ändert er nicht.

### 2.9.1 (27.12.2026)
- Behoben: Nach dem Bearbeiten eines Felds sprang die Ansicht beim Schieben der Entfernung zu diesem Feld zurück. Der Regler nimmt am Handy den Fokus nicht an, deshalb verlässt die App das Feld jetzt selbst.
- Behoben: War das Entfernungsfeld aktiv, zeigte es beim Schieben weiter die alte Entfernung. Gerechnet wurde richtig.

### 2.9 (25.12.2026)
- Haftungsausschluss beim ersten Start, einmal mit „Verstanden“ zu bestätigen und in den Einstellungen nachlesbar. Auch ganz oben in der README.

### 2.8.1 (25.12.2026)
- Urheberangabe und Datenschutzhinweis in App und README.
- APKs 2.0 bis 2.7 aus den Releases entfernt, weil ihnen die Lizenztexte fehlten.

### 2.8 (25.12.2026)
- „Über diese App“ in den Einstellungen: Version, Quellcode, Quellen des Rechenkerns und alle Lizenztexte, auch offline.
- README mit Abschnitt „Quellen und Dank“. Das Repo ist jetzt öffentlich und Open Source unter GPL-3.0.

### Web-App fürs iPhone (25.12.2026)
- Über GitHub Pages veröffentlicht, auf den Home-Bildschirm installierbar und danach ohne Empfang nutzbar.
- Behoben: Bei schwachem Netz blieb die Web-App beim Start hängen. Sie startet jetzt immer vom Gerät, Updates gelten ab dem nächsten Start.
- Anzeige „Offline bereit“ in den Einstellungen, Teilen-Dialog beim Sichern und Exportieren am iPhone, eigenes Symbol.
- Die Android-APK enthält diese Änderungen seit 2.8.

### 2.7 (25.12.2026)
- Profilauswahl über die Kopfzeile: auswählen, OK. „Neues Profil hinzufügen“ legt eines an und öffnet es zum Bearbeiten.
- Langes Drücken (0,5 s) auf ein Profil zeigt alle Werte als Popup.

### 2.6 (25.12.2026)
- Behoben: Beim Ziehen des Entfernungsreglers sprang der Bildschirm um bis zu 263 Pixel. Ursache war das ausgeblendete Ergebnis aus 2.5.
- Der Knopf „Berechnen“ ist wieder weg, die Klicks ändern sich sofort mit.
- Unter den Klicks stehen alle Werte, mit denen gerechnet wurde.
- Beide Ansichten nehmen den Luftdruck vom Einschießen aus dem Profil. In der vollen Ansicht gelten stattdessen Wetter, eigener Wert oder Seehöhe, wenn man sie wählt.

### 2.5 (25.12.2026)
- Profiländerungen gelten erst nach „Speichern“, mit „Verwerfen“ und Nachfrage vor dem Verlassen.
- Knopf „Berechnen“ eingeführt (in 2.6 wieder entfernt).
- Geschossgewicht in Gramm oder Grain. Verwechslungen wie 178 g statt 178 Grain meldet die App.
- Einfache Ansicht auf Höhe, Entfernung (0 bis 1500 m) und Schusswinkel reduziert.
- Vier Fälle aus Strelok Pro als feste Tests.

### 2.4 (25.12.2026)
- Geführtes Einrichten in fünf Schritten, Prüfung am Stand, Erinnerung an die Sicherung.
- Davor: Rechenkern mit weiteren Fällen gegen py_ballisticcalc abgesichert, auch mit Coriolis.

### 2.3 (25.12.2026)
- Schusswinkel und Klicks in der einfachen Ansicht.

### 2.2 (25.12.2026)
- Einfache Ansicht eingeführt.

### 2.1 (25.12.2026)
- Waffenliste mit Dralllängen. Behoben: Jedes Profil aus der Munitionsliste bekam 279 mm Drall.
- Export und Import einzelner Profile.
- Regler und Windrose lassen sich nur noch am Griff verstellen, nicht durch versehentliches Berühren.

### 2.0 (25.12.2026)
- Oberfläche komplett neu, deutlich mehr Funktionen.

### 1.0 (18.10.2026)
- Erste Web-App und Android-App mit eigenem Rechenkern.

## Rückmeldungen aus der Praxis

Aus dem jagdlichen Einsatz:

- Die App wird erst ab etwa 300 m relevant.
- Es zählt vor allem die Höhe, nicht die Seite. Deshalb fehlen Seite, Wind und Luft in der einfachen Ansicht. In der vollen bleiben sie.
- Eine persönliche Höchstentfernung wird nicht gebraucht.

## Vergleich mit Strelok Pro

Einschuss 200 m, Visierhöhe 5 cm, 15 °C, 850 hPa, ohne Wind:

| Fall | Strelok Pro | Diese App |
|---|---|---|
| .300 Win Mag, 437 m, −3° | 29 Klicks, 64 cm | 29 Klicks, 64,3 cm |
| .300 Win Mag, 500 m, 16° | 36 Klicks, 91 cm | 36 Klicks, 91,1 cm |
| .338 Lapua Mag, 500 m, 16° | 29 Klicks, 106 cm | 29 Klicks, 105,9 cm |
| .300 RUM, 500 m, 16° | 23 Klicks, 83 cm | 23 Klicks, 83,6 cm |

Die Übereinstimmung zeigt nur, dass beide gleich rechnen. Ein Kontrollschießen ersetzt sie nicht.

Der Luftdruck macht viel aus: Bei der .338 ergeben 1013 statt 850 hPa auf 500 m 31 statt 29 Klicks. Bei der .300 Win Mag sind es auf 1000 m rund 88 cm.

## Entscheidungen

- **Kein „Berechnen“-Knopf:** ausprobiert und verworfen. Die Werte unter den Klicks zeigen besser, was gerechnet wurde.
- **Nichts über dem Entfernungsregler darf beim Ziehen seine Höhe ändern.** Warnungen stehen deshalb unter der Entfernung.
- **Luftdruck aus dem Profil:** Er ist nur richtig, wenn der Wert beim Einschießen stimmt. Neue Profile stehen auf 1013 hPa. Für weite Schüsse in anderer Höhenlage das Wetter holen.
- **Neues Profil:** ist sofort aktiv und enthält Startwerte einer .308, also zuerst die eigenen Werte eintragen.

## Offen

- [ ] Offenlegung (Name und Wohnort) für die Web-App klären.
- [ ] Vor einem kommerziellen Produkt: Open-Meteo klären, der kostenlose Zugang gilt nur für nichtkommerzielle Nutzung.
- [x] Am Handy bestätigt (27.12.2026): Regler, langes Drücken, Winkel per Kamera, Wetter am Standort, Profile nach dem Update, Start ohne Empfang.
- [ ] Am Handy noch prüfen: Kompass, Sichern und Exportieren.
- [ ] Profile am Stand bestätigen, am besten auf 300 m oder weiter.
- [ ] Beim .338-Vergleichsfall den BC 0,775 mit der Packung vergleichen, er wirkt hoch. Die Geschosslänge ist geschätzt.
- [ ] Eigenen Signaturschlüssel anlegen und sichern. Die APK ist mit dem Debug-Schlüssel des Macs signiert. Geht er verloren, sind Updates nur noch nach Neuinstallation möglich.
- [ ] Am iPhone prüfen: Installation, Start im Flugmodus, Regler, langes Drücken, Sichern. Bisher nur in Chrome am Mac getestet.
- [ ] Himmelsrichtung über den Kompass geht am iPhone noch nicht, der Schusswinkel ist vorbereitet.
