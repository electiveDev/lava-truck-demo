# Lava Truck – 3D-Fahrzeugdemo (Three.js)

Interaktive, vollständig clientseitige 3D-Demo eines Lava-Trucks, nachgebaut anhand
einer Referenzcollage (Front-, Seiten-, Heck-, Draufsicht, 360°-Rotation und
Detailaufnahmen). Das Fahrzeug besteht aus echten 3D-Geometrien mit
PBR-Materialien (MeshStandardMaterial), prozedural generierten Texturen
(Lava-Risse, Metall, Glow-Sprites) und animierten Effekten (Feuer, Rauch, Glut).

Gebaut mit **Three.js r169** (versionsgebunden über jsDelivr import map),
`WebGLRenderer`, `PerspectiveCamera`, `OrbitControls`, `GLTFLoader`/`GLTFExporter`
und `RoomEnvironment` für realistische Reflexionen. Kein Backend, kein Build-Schritt –
läuft direkt auf GitHub Pages.

## Features

- Detailliertes Fahrzeugmodell nach Referenzcollage: kantiger Panzer-Kopf mit
  facettierter Kronen-Schale (Flat Shading), großen gelben Mandel-Augen mit
  Pupillenschlitz unter schweren Brauenplatten, Monster-Maul mit Reißzähnen
  (oben/unten) und glühendem Magma zwischen vertikalen Stäben, nietenbesetzter
  Kessel mit organischen Lava-Adern und Bändern, zwei Messing-Schornsteine mit
  Rauch, Messing-Finnen auf dem Rücken, kantiges Fahrerhaus mit Fenstern, Heck
  mit Feuer/Glut, Rückleuchten und leuchtendem Heck-Gitter, vier massive Räder
  mit Profilblöcken und glühenden Sternenfelgen
- Freie 360°-Ansicht: drehen, zoomen, verschieben (OrbitControls mit Damping)
- Neutrale Studio-Umgebung mit realistischen Schatten und Reflexionen
- Wireframe-Umschalter, Rad-Drehung, Auto-Rotation, Kamera-Reset
- Live-Anzeige von FPS, Dreieckszahl und Draw Calls
- **GLB-Export** des Fahrzeugs per Klick (für die Integration in eigene Projekte)
- Separate, animierbare Räder mit korrekten Drehpunkten und sprechenden Namen
  (`Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`)

## Schnellstart (lokal)

Es wird kein Build-System benötigt. Da ES-Module und Import Maps verwendet werden,
muss die Seite über einen **HTTP-Server** ausgeliefert werden (ein doppelter
Klick auf `index.html` funktioniert wegen CORS bei Modulen nicht).

Beliebige Variante – im Projektordner ausführen:

```bash
# Node.js (npx serve)
npx serve .

# oder Python
python -m http.server 8080

# oder PHP
php -S localhost:8080
```

Danach im Browser öffnen: `http://localhost:8080` (bzw. der angezeigte Port).
Alternativ reicht die Live-Server-Erweiterung von VS Code.

> Für den Betrieb wird eine Internetverbindung benötigt, da Three.js r169
> versionsgebunden von `cdn.jsdelivr.net` geladen wird.

## Steuerung

| Aktion | Maus / Taste |
|---|---|
| Drehen | Links ziehen |
| Zoomen | Scrollen |
| Verschieben | Rechts ziehen |
| Wireframe an/aus | Button oder `W` |
| Räder drehen an/aus | Button oder `Leertaste` |
| Auto-Drehung an/aus | Button |
| Kamera zurücksetzen | Button oder `R` |
| GLB exportieren | Button oder `E` |

## Debug-/Screenshot-Parameter (optional)

Für automatisierte Aufnahmen können URL-Parameter verwendet werden:
`?cam=x,y,z` (Kamera-Position), `?target=x,y,z` (Orbit-Ziel), `?ui=0`
(Overlays ausblenden), `?still=1` (rendert nur wenige Frames und stoppt –
für Headless-Screenshots).

## Projektstruktur

```
lava-truck-demo/
├── index.html                  # Einstiegspunkt, Import Map (Three.js r169 gepinnt)
├── css/
│   └── style.css               # UI-Overlay (HUD, Stats, Toolbar)
├── js/
│   ├── main.js                 # Renderer, Szene, Licht, OrbitControls, UI, Stats, Export
│   ├── truck.js                # Das komplette Fahrzeugmodell (createLavaTruck)
│   └── textures.js             # Prozedurale Canvas-Texturen (Lava, Metall, Glow, Rauch)
├── .github/
│   └── workflows/
│       └── deploy.yml          # GitHub-Actions-Workflow für Pages-Deployment
└── README.md
```

Alle Pfade sind relativ, es gibt keine serverseitigen Abhängigkeiten.

## Das Fahrzeug als Asset in eigenen Projekten nutzen

### Variante A: Direkt im Code (wie diese Demo)

```js
import { createLavaTruck } from './js/truck.js';

const truck = createLavaTruck();
scene.add(truck);

// In der Render-Schleife:
truck.userData.update(dt, elapsedTime);       // Feuer, Rauch, Lava-Pulsieren
truck.userData.wheels.forEach((w) => {        // Rad-Animation (Physik)
  w.rotation.x += speed * dt;                 // Drehpunkt = Radmitte, Achse = lokal X
});
```

Wichtige Schnittstellen von `createLavaTruck()` (Rückgabe: `THREE.Group`):

| Property | Beschreibung |
|---|---|
| `userData.wheels` | Array der 4 Rad-Gruppen (`Wheel_FL/FR/RL/RR`), `userData.isWheel = true`, `spinAxis: 'x'`, `radius` |
| `userData.effects` | Gruppe mit Dekor-Effekten (Feuer, Rauch, Glut, Glow-Sprites, Feuerlicht) |
| `userData.update(dt, t)` | Animiert Effekte; `dt` in Sekunden, `t` vergangene Zeit |
| `userData.materials` | Alle Materialien (für Wireframe, Farb-Anpassungen etc.) |
| `userData.specs` | Abmessungen: Länge 5,6 m, Breite 2,34 m, Höhe 3,2 m, Radradius 0,6 m, Radstand 3,1 m |

Achsen-Konvention: **+Z = Fahrtrichtung**, +Y = oben, +X = links. Ursprung liegt
am Boden zwischen den Achsen – das Modell kann direkt auf eine Fahrbahn (y = 0)
gesetzt werden.

### Variante B: Als GLB-Datei

1. Demo starten und auf **„GLB exportieren"** klicken (oder `E` drücken) –
   die Datei `lava-truck.glb` wird heruntergeladen. Dekor-Effekte (Partikel,
   Sprites) sind dabei bewusst ausgenommen; die emissiven Lava-Materialien
   bleiben erhalten.
2. Datei z. B. nach `assets/lava-truck.glb` legen und laden:

```js
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
loader.load('./assets/lava-truck.glb', (gltf) => {
  const truck = gltf.scene;
  scene.add(truck);

  // Räder über ihre Namen finden und animieren:
  const wheels = ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR']
    .map((name) => truck.getObjectByName(name));
});
```

## Deployment auf GitHub Pages

Das Repo ist vollständig statisch – zwei Wege:

### Variante A: GitHub Actions (empfohlen, Workflow liegt bei)

1. Projekt auf `https://github.com/electiveDev/lava-truck-demo` pushen
   (Branch `main`).
2. In den Repo-**Settings → Pages** unter „Build and deployment" als Source
   **„GitHub Actions"** auswählen.
3. Der enthaltene Workflow (`.github/workflows/deploy.yml`) deployt bei jedem
   Push auf `main` automatisch. Die Seite ist danach unter
   `https://electiveDev.github.io/lava-truck-demo/` erreichbar.

### Variante B: Deploy from Branch

1. Projekt auf `main` pushen.
2. **Settings → Pages → Source: „Deploy from a branch"**, Branch `main`,
   Ordner `/ (root)` – speichern. Fertig.

### Lokal pushen (Git erforderlich)

```bash
cd lava-truck-demo
git init
git add .
git commit -m "Lava Truck 3D-Demo (Three.js r169)"
git branch -M main
git remote add origin https://github.com/electiveDev/lava-truck-demo.git
git push -u origin main
```

## Anpassungen

- **Farben/Materialien:** zentral in `js/truck.js` im Block `mats` (Panzerstahl,
  Messing, Gummi, Emissive-Farben der Lava, Scheinwerfer, Felgen).
- **Lava-Intensität:** Basiswerte in `lavaMats` (gleiche Datei); das Pulsieren
  happens in `update()`.
- **Proportionen:** Konstanten oben in `js/truck.js` (`WHEEL_RADIUS`,
  `FRONT_AXLE_Z`, `REAR_AXLE_Z`, `TRACK_X`, `BOILER_*`).
- **Three.js-Version:** in `index.html` in der Import Map gepinnt
  (`three@0.169.0`). Beim Update auch die Addons-URL mit anheben.

## Performance-Hinweise

- Nieten, Profilblöcke, Speichen und Radmuttern sind pro Bauteil zu **einer
  einzigen Geometrie gemergt** (ein Draw Call statt hunderter Meshes).
- Texturen werden prozedural zur Laufzeit erzeugt – keine Bild-Downloads.
- Schatten wirft nur ein gerichtetes Licht (2048er Map); Partikel und
  additive Sprites casten keine Schatten.
- Die aktuelle Dreieckszahl und Draw Calls zeigt das Stats-Panel live an.

## Hinweis

Das Modell ist eine prozedurale, stilisierte Nachbildung der Referenzcollage
(Kitbash aus Three.js-Primitiven, Lathe-/Extrude-Geometrien und Canvas-Texturen) –
kein gescanntes Original-Asset. Es ist als hero Asset für Browser-Rennspiele
konzipiert und über den GLB-Export wiederverwendbar.
