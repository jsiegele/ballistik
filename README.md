# Ballistik – Web-App (PWA)

> [!WARNING]
> **Alle Angaben ohne Gewähr. Das Gewehr bringst du selbst mit.**
>
> **Haftungsausschluss: Benutzung auf eigene Gefahr.**
>
> - Alle Werte sind **Näherungen** eines Rechenmodells. Sie können falsch sein, auch durch Fehler im Programm oder falsche Eingaben.
> - **Vor jedem Einsatz am Schießstand prüfen**, mit der eigenen Waffe und Munition und auf den tatsächlichen Entfernungen.
> - Die App ersetzt weder Ausbildung noch Erfahrung. **Für jeden Schuss ist allein der Schütze verantwortlich**, auch für Kugelfang,
>   sicheres Ansprechen, waidgerechte Entfernung und die geltenden Gesetze.
> - Die Software wird kostenlos und **ohne jede Gewährleistung** bereitgestellt. Soweit gesetzlich zulässig, ist jede Haftung für Schäden
>   ausgeschlossen, die aus der Benutzung entstehen. Es gelten die Abschnitte 15 bis 17 der [GPL-3.0](LICENSE).

Ballistikrechner für Jagd und Schießen. Workflow angelehnt an Strelok (Profile → Schuss → Tabelle/Absehen),
Gestaltung, Code und Daten eigenständig. Läuft offline im Browser und lässt sich auf Android als App installieren.

## Bereiche

- **Schuss**: Klicks für Höhe und Seite mit Turmskala, Entfernung, Windrose zum Ziehen, Winkel und Schussrichtung per Kamera,
  Luftwerte von Hand oder per Knopfdruck vom Standort (Open-Meteo).
- **Flugbahn**: Diagramm (Bahn, Abdrift, Energie, Trefferquote), Reichweiten und GEE, Tabelle, Schusskarte als Bild, CSV.
- **Absehen**: vier generische Absehen, Haltepunkt, Vorhalt für bewegte Ziele, Entfernung schätzen.
- **Stand**: Trefferbild antippen → Klick-Korrektur und Streukreis, Abgleich von V0 oder BC, Pulvertemperatur, Schießbuch.
- **Profile**: Waffe, Munition, Optik; Munitionsliste mit Herstellerangaben (Quelle je Eintrag in `loads.js`).
  Waffenliste (`rifles.js`) mit Drall je Modell, sonst C.I.P.-Richtwert des Kalibers. Einzelne Profile exportieren und dazuladen.
- **Einrichten** in fünf Schritten; Einschuss, Visierhöhe und Klickwert sind dabei bewusst nicht vorausgefüllt.
- **Am Stand prüfen**: vergleicht Treffer hinter der Einschussentfernung mit der Rechnung. Die Bestätigung verfällt, sobald sich ballistische Werte ändern (`core/confirm.js`).
- **Sicherungs-Erinnerung**, wenn Profile seit der letzten Änderung nicht exportiert wurden.
- **Einfache Ansicht** (Einstellungen): nur Höhe, Entfernung (0 bis 1500 m) und Schusswinkel. Gerechnet wird ohne Wind und mit der Luft vom Einschießen aus dem Profil.
- **Rechenweg sichtbar**: Unter den Klicks steht, mit welchen Werten gerechnet wurde (Entfernung, Winkel, Wind, Luft, Einschuss, V0, BC, Klickwert). Der Luftdruck kommt vom Einschießen aus dem Profil, bis man das Wetter holt oder ihn selbst eingibt.
- **Profilauswahl** über die Kopfzeile: auswählen, OK. Langes Drücken auf ein Profil zeigt alle Werte.
- **Speichern**: Profiländerungen gelten erst nach „Speichern“. Das Geschossgewicht geht in Gramm oder Grain.
- **Ballistik-Dial** (nur Android, freiwillig): Profile per Bluetooth an den selbst gebauten Klick-Rechner schicken und seine Anzeige mitlesen, siehe unten.
- **Einstellungen**: Tag/Nacht/Rotlicht, m/s oder km/h, mm und m/s oder Zoll und fps, Sicherung als Datei.

## Aufbau

| Datei | Zweck |
|---|---|
| `core/ballistics.js` | Rechenkern: 3DOF-Punktmasse, RK4, G1/G7, Stabilität, Drallabweichung, aerodynamischer Sprung, Coriolis, Abgleich, GEE |
| `core/hit-probability.js` | Trefferwahrscheinlichkeit aus Streuung und Unsicherheiten |
| `core/target.js` | Auswertung des Trefferbilds |
| `core/drag-tables.js` | Standard-Widerstandstabellen G1/G7 (US Army BRL, gemeinfreie Messdaten) |
| `store.js` | Zustand, Speicherung (localStorage), Übernahme alter Stände |
| `ui.js` | Zahlenformat, Einheiten, Bindung der Eingabefelder (`data-bind`) |
| `views/` | je Bereich eine Datei, dazu Diagramm und Schusskarte |
| `weather.js`, `share.js`, `angle-camera.js` | Wetterabruf, Teilen/Download, Kamera-Messung |
| `dial-link.js`, `core/dial.js` | Bluetooth-Verbindung und Datenformat des Ballistik-Dial |
| `loads.js` | Munitionsliste |
| `sw.js`, `manifest.webmanifest` | Offline-Betrieb und Installation |
| `test/`, `tools/make_reference.py` | Unit-Tests und Erzeugung der Referenzwerte (py_ballisticcalc) |

Im Browser keine Abhängigkeiten und kein Build-Schritt. Die APK nutzt Capacitor mit den Plugins Share, Filesystem und Bluetooth LE.

## Starten

```sh
python3 -m http.server 8765      # dann http://localhost:8765
npm test                         # Rechenkern-Tests (Node ≥ 20)
```

## Web-App (iPhone, offline)

https://jsiegele.github.io/ballistik-app/ in Safari öffnen, dann Teilen → „Zum Home-Bildschirm“. Danach nur noch über das Symbol
starten, denn Safari und das Symbol speichern getrennt. Ob alles am Gerät liegt, steht in den Einstellungen („Offline bereit“).

Veröffentlichen: `CACHE` in `sw.js` hochzählen (sonst kommt das Update nicht an), dann `npm run publish:web`. Das Skript legt den Inhalt
von `dist/` in das öffentliche Repo `jsiegele/ballistik-app` (GitHub Pages).

Über `http://<LAN-IP>` läuft die App, aber nicht offline/installierbar.
Die Winkelmessung per Kamera braucht ebenfalls HTTPS (Kamera + Lagesensor). Zum Testen im WLAN ohne Hosting:
in Chrome auf Android `chrome://flags/#unsafely-treat-insecure-origin-as-secure` öffnen,
`http://<Mac-IP>:8765` eintragen, aktivieren, Chrome neu starten.

## Android-App (APK, offline)

Capacitor 8 packt die Web-Dateien in eine native App (`android/`); alles liegt lokal in der APK, kein Netz nötig.
Voraussetzungen (per Homebrew): `openjdk@21`, `android-commandlinetools`, SDK in `~/Library/Android/sdk`
(platform-tools, platforms;android-36, build-tools;36.0.0).

```sh
export JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home ANDROID_HOME=$HOME/Library/Android/sdk
npm install
npm run build:apk     # → android/app/build/outputs/apk/debug/app-debug.apk
~/Library/Android/sdk/platform-tools/adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

Nach Änderungen an den Web-Dateien einfach `npm run build:apk` erneut. Die Kamera-Berechtigung steht in
`android/app/src/main/AndroidManifest.xml`. Die App-Icons in `android/app/src/main/res/mipmap-*` stammen aus `icon-512.png`.

Die APKs unter [Releases](https://github.com/jsiegele/ballistik/releases) (ab 2.8, älteren fehlten die Lizenztexte) sind Testversionen: mit einem Debug-Schlüssel signiert und
noch nicht auf einem echten Handy geprüft. Nicht ohne eigenes Kontrollschießen verwenden.

## Ballistik-Dial

Der [Ballistik-Dial](https://github.com/jsiegele/ballistik-dial) ist ein eigenes Projekt: ein Klick-Rechner mit Touch-Ring auf dem Board Waveshare ESP32-S3-Touch-AMOLED-1.43.
Er rechnet mit demselben Kern wie die App, beschränkt auf die Höhe ohne Wind. App und Dial laufen unabhängig voneinander.

Unter Einstellungen → „Mit dem Dial verbinden“, vorher am Dial im Menü „Handy“ auf „an“ stellen und die Verbindung dort bestätigen:

- **Profile übertragen**: Die Liste stellt App und Dial gegenüber und zeigt bei Abweichungen beide Werte. Angehakte Profile lassen sich übertragen oder am Dial löschen, alles andere bleibt unverändert. Am Dial haben acht Profile Platz, eines muss bleiben. Löschen am Dial ändert nichts in der App. Er schickt sie zurück, und die App vergleicht jeden Wert.
- **Liveansicht**: zeigt die Anzeige des Dial und rechnet sie nach. Weicht das Ergebnis ab, warnt die App.

Nur in der Android-App: Safari kann kein Bluetooth. Die Bluetooth-Erlaubnis fragt die App erst beim Verbinden ab.

## Winkelmessung per Kamera

Button „Kamera“ beim Schusswinkel: Rückkamera mit Fadenkreuz, Winkel kommt aus dem Lagesensor
(`deviceorientation`, β/γ → Neigung der Kamera-Achse, hoch- und querformat-unabhängig, leicht geglättet).
Fadenkreuz aufs Ziel, „Übernehmen“ setzt den gerundeten Winkel und, falls ein Kompass vorhanden ist, die (magnetische) Schussrichtung.

## Genauigkeit

Am 25.12.2026 mit 210 Fällen (1412 Punkte, alle Patronen der Munitionsliste) verglichen, zwölf davon sind fest in den Tests.
Abweichung zu py_ballisticcalc 3.1.1 bis 1000 m: ≤ 0,5 % bzw. ≤ 0,03 mrad (Höhe, Seite, Geschwindigkeit).
Bewusste Unterschiede (in den Tests dokumentiert), die ersten beiden nur bei Schusswinkel:
- Visierhöhe rechtwinklig zur Visierlinie statt senkrecht (≈ 0,04 mrad bei 25° auf 100 m).
- Seitenwinkel bezogen auf Schräg- statt Horizontalentfernung.

- Aerodynamischer Sprung bei Seitenwind (Litz-Näherung), den py_ballisticcalc dort nicht rechnet.

Coriolis wird gerechnet, sobald Breitengrad und Schussrichtung bekannt sind. Trefferwahrscheinlichkeit: Fehler linearisiert und
normalverteilt; ±-Angaben gelten als 95-%-Bereich. Fehlende Geschosslängen der Munitionsliste sind aus Masse und Kaliber geschätzt.

Vereinfachungen: konstanter Wind über die ganze Bahn, Windage-Nullung ignoriert Drallabweichung
auf Einschussentfernung. Werte sind Näherungen und müssen am Schießstand verifiziert werden.

## Jagd-Funktionen (Ideen aus py-ballisticcalc, eigene Umsetzung)

- **Treffbereich / GEE** (Tabelle): für eine Zielzone (Standard 8 cm = ±4 cm) bis wohin man ohne Korrektur trifft,
  mit aktuellem Einschuss und mit günstigster Einschießentfernung (Scheitel = obere Zonengrenze). Flache Bahn, kein Wind.
- **Absehen in der 2. Bildebene** (Profil → Optik): Haltepunkt in Strichen für die eingestellte Vergrößerung,
  Strichwert = Nennwert × Teilungs-Vergrößerung / eingestellte Vergrößerung. Klicks am Turm sind davon unabhängig.
- **Pulvertemperatur** getrennt von der Lufttemperatur (Atmosphäre, leer = Lufttemperatur) und
  **Sensitivität aus zwei V0-Messungen** (Abgleich).
- **Mindestenergie** (Profil → Jagd): Energie darunter wird im Schuss-Bildschirm und in der Tabelle rot markiert.
  Den gesetzlichen Wert für Wildart und Land/Bundesland selbst eintragen.

## Konventionen

- Windrichtung: Uhr (12 = von vorn, 3 = von rechts) oder Grad (0 = von vorn, 90 = von rechts).
- Schusswinkel: positiv bergauf, negativ bergab. Entfernung = Schrägentfernung (Entfernungsmesser-Wert).
- Korrekturen positiv = nach oben / rechts verstellen. Haltepunkt im Absehen = Punkt, der ins Ziel gelegt wird.
- Luftdruck = Stationsdruck (nicht QNH); alternativ Höhe ü. NN (ICAO-Standardatmosphäre).
- Pulvertemperatur = Lufttemperatur, solange nichts eingetragen ist.

## Quellen und Dank

Der Rechenkern ist selbst geschrieben, baut aber auf der Arbeit anderer auf:

- [py_ballisticcalc](https://github.com/o-murphy/py-ballisticcalc) (LGPL-3.0): Referenzwerte für die Tests und Ideen für die Jagd-Funktionen. Kein Code übernommen, nicht Teil der App.
- Bryan Litz, *Applied Ballistics*: Näherungen für Drallabweichung und aerodynamischen Sprung.
- Don Miller: Formel für die Geschossstabilität.
- US Army Ballistic Research Laboratory (BRL): Widerstandstabellen G1 und G7.
- [Open-Meteo](https://open-meteo.com/): Wetterdaten, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Der kostenlose Zugang gilt nur für nichtkommerzielle Nutzung.
- [Capacitor](https://capacitorjs.com/) und [Bluetooth LE für Capacitor](https://github.com/capacitor-community/bluetooth-le) (MIT), AndroidX, Kotlin und Apache Cordova (Apache-2.0) in der Android-App.
- [Barlow](https://github.com/jpt/barlow) (SIL Open Font License).

Munitions- und Waffendaten stammen von den Herstellern und der C.I.P., die Quelle steht bei jedem Eintrag in `loads.js` und `rifles.js`.
Die Genannten haben mit dieser App nichts zu tun und haben sie nicht geprüft. Alle Lizenztexte: `licenses.txt`, in der App unter Einstellungen.

## Datenschutz

Profile, Schießbuch und Einstellungen bleiben am Gerät, es gibt kein Konto, keine Werbung und keine Auswertung. Nur „Wetter am Standort
holen“ sendet den auf etwa 1 km gerundeten Standort an Open-Meteo, dabei ist auch die IP-Adresse sichtbar. Beim Laden und Aktualisieren
der Web-App sieht GitHub (Pages) die IP-Adresse.

## Lizenz

Copyright (C) 2026 Johann Siegele

Open Source unter der GNU General Public License 3.0 (`LICENSE`): nutzen, ändern und weitergeben ist erlaubt, wer weitergibt,
muss den Quelltext unter derselben Lizenz mitliefern. Ohne Gewährleistung. Die Schrift Barlow steht unter der SIL Open Font
License (`fonts/OFL.txt`).

Der Rechenkern ist eine eigene Implementierung (kein portierter LGPL-Code); py_ballisticcalc (LGPL-3.0) wird nur
außerhalb der App zur Erzeugung der Testreferenz verwendet.
