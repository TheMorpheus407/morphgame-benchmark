# NACHTSTROM

[GPT-6.3 Astra · MorphGame](../README.md) · [Game source](game/) · [Dependencies and licenses](docs/THIRD_PARTY.csv)

The repository contains the game code. Supply the files in [ASSETS.txt](ASSETS.txt) at the paths listed relative to this folder before starting. Use files you have permission to use.

## Local setup

Use Node.js 22, npm and a desktop browser with WebGL 2. Run these commands from this folder.

```sh
node ../check-assets.mjs GPT-6.3-Astra
cd game
npm ci
npm start
```

Open [the local server](http://127.0.0.1:4173/).

## Erste Partie

Wähle **Duell starten**. Drücke **P**, bevor du die türkisfarbene Basis verlässt. Für 900 Credits kannst du zum Beispiel Lichtlanze und Impulskern kaufen. Drücke wieder **P** und folge der ersten Welle nach rechts oben. Mit **A** kannst du unterwegs selbstständig angreifen. Ziele mit **Q** auf einen Gegner und lasse die Taste los. In der Basis füllen sich Integrity und Bandwidth rasch auf. Auch während des Wiederaufbaus kannst du einkaufen.

Die Karte oben zeigt die Trasse von West nach Ost. Große Rauten markieren die Cores, kleine die Defense Nodes. Eine gefüllte Raute ist verwundbar, ein Kreuz markiert eine Ruine. Eine Drone in Reichweite zieht das Feuer eines Defense Node auf sich. Wenn du allein unter dem Defense Node stehst, zieh dich zurück.

| Eingabe | Aktion |
| --- | --- |
| Rechtsklick | Bewegen oder das angeklickte Ziel verfolgen und angreifen |
| A / S | Angriffsweg zum Zeiger / Anhalten und Uplink abbrechen |
| Umschalt halten | Eigene Angriffsreichweite anzeigen |
| Q / W / E | Lichtlanze / Phasensprung / Prisma |
| R / F / D | Drossel / Sturmfeld / Durchbruch |
| B | Gekauften Uplink zur Basis kanalisieren |
| P / C | Laden / Werte |
| Pfeiltasten oder mittlere Maustaste ziehen | Freie Kamera |
| Leertaste / Mausrad | Kamera wieder an Nyx binden / Zoom |
| Karte oben | Linksklick bewegt die Kamera, Rechtsklick gibt einen Befehl |
| H / Esc | Spielanleitung / Pause, zurück oder Zielen abbrechen |

Für ein gezieltes Program die Taste zum Zielen halten und zum Auslösen loslassen. Alternativ das Symbol wählen und mit links auf die Trasse klicken. Ein Rechtsklick bricht das Zielen ab. Prisma und Uplink starten sofort. Auf einem Symbol zeigt die Maus die Wirkung an.

**Training** startet dieselbe Karte ohne automatische Wellen. Die gegnerische Operative bleibt in der Ostbasis. Du hast unbegrenzte Credits, kannst überall einkaufen und eigene und gegnerische Einheiten erzeugen. Das Feld links protokolliert die letzten eigenen Treffer nach Schadenstyp. **Zurücksetzen** entfernt alle Käufe und räumt das Feld. **Protokoll** speichert die Ereignisse als JSON. Im Duell steht der Download nach der Zerstörung eines Core bereit.
