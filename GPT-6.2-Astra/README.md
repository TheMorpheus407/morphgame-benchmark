# NULLLINIE

[GPT-6.2 Astra · MorphGame](../README.md) · [Game source](game/) · [Dependencies and licenses](docs/THIRD_PARTY.csv)

The repository contains the game code. Supply the files in [ASSETS.txt](ASSETS.txt) at the paths listed relative to this folder before starting. Use files you have permission to use.

## Local setup

Use Node.js 22, npm and a desktop browser with WebGL 2. Run these commands from this folder.

```sh
node ../check-assets.mjs GPT-6.2-Astra
cd game
npm ci
npm start
```

Open [the local server](http://127.0.0.1:4173/).

## Erster Einsatz

Du beginnst mit **520 Credits**. Öffne in der Basis das Arsenal mit **P**. Lichtspieß und Spulenverstärker kosten zusammen 480 Credits. Damit erhältst du einen gerichteten Tech-Schuss auf Q und einen kräftigeren Grundangriff.

Klicke mit der rechten Maustaste auf den Boden, um zu laufen, oder auf einen Gegner, um ihn zu verfolgen und anzugreifen. Lass deine Drones zuerst in die Reichweite des nächsten Defense Node vorrücken. Die Sektorkarte unten links zeigt beide Operatives und die Lage der Wellen. Die Anzeigen über der Uhr verfolgen den Zustand der Bauwerke.

Die eigene Basis regeneriert Integrity und Bandwidth. Hier und während der Rekonstruktion kannst du einkaufen. Ein freigeschalteter Uplink bringt dich schneller zurück. Schaden unterbricht Stufe I. Ab Stufe II hält die Verbindung Treffern stand.

## Steuerung

| Eingabe | Funktion |
| --- | --- |
| Rechte Maustaste | Laufen oder feindliches Ziel angreifen |
| Q / W / E | Lichtspieß / Phasenschritt / Gegenhaut |
| R / F / T | Fesseldraht / Sperrkreis / Nullbefehl |
| B | Uplink zur eigenen Basis |
| Linksklick auf ein Program | Zielwahl aktivieren, dann in die Arena klicken. Gegenhaut und Uplink wirken sofort. |
| Program-Taste | Sofort auf den Mauszeiger zielen. Gegenhaut und Uplink wirken auf den eigenen Operative. |
| P | Arsenal öffnen oder schließen |
| C | Alle Operative-Werte einblenden |
| Pfeiltasten oder mittlere Maustaste ziehen | Kamera verschieben |
| Linksklick auf die Sektorkarte | Kamera zur gewählten Position setzen |
| Leertaste | Kamera wieder an den Operative koppeln |
| Esc | Zielwahl abbrechen, Dialog schließen oder pausieren |

## Training und Protokoll

Das Trainingsareal wird in der Zentrale gestartet. Mit unbegrenzten Credits lassen sich alle 45 Stufen kaufen. Rufe eigene und feindliche Drones, prüfe die farbigen Schadenszahlen und setze die Ausrüstung für einen neuen Versuch zurück. Das Training führt ein eigenes Ereignisprotokoll.

**Protokoll** im Trainingsareal und **Protokoll laden** auf dem Duell-Endbildschirm speichern eine JSON-Datei. Sie enthält die Spielzeit, beide Kontenbewegungen, Aktivierungen und Ablehnungen, Schaden mit Quelle und Typ, Rekonstruktionen und gefallene Bauwerke. Die Lautstärken für Musik, Effekte und Stimme bleiben zwischen Einsätzen gespeichert.
