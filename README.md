# Lava Truck – 3D-Fahrzeugmodell für Browser-Rennspiele (Three.js)

![Lava Truck](docs/preview.jpg)

Prozedurales Fahrzeugmodell, nachgebaut anhand einer Referenzcollage (Front-,
Seiten-, Heck-, Draufsicht, Detailaufnahmen, Bemaßung 5,60 × 2,30 m). Die
Bauteilpositionen und Lava-Risse sind von der Seitenansicht abgenommen. Kein
Backend, kein Build-Schritt; Three.js r169 kommt versionsgebunden über jsDelivr.

## Features

- **Modell:** keilförmiger Kopf mit V-Brauenplatte, Helm mit Visierband, Schnauze,
  Schlitzpupillen-Augen und Reißzähnen; Kuhfänger mit Glut hinter den Stäben;
  genieteter Kessel mit Lava-Rissen und über Rohre und Felsen fließenden
  Lavaströmen; zwei Messing-Schornsteine, vier Finnen; Fahrerhaus mit
  facettiertem Dach; Heck mit Feuerschale und Glutgrill; vier Stollenräder mit
  Glutfelgen
- **Spieltauglich:** ca. 25.000 Dreiecke in 21 Meshes, geteilte Radgeometrien,
  lenkbare Vorderachse mit geprüftem Freigang, reduzierte Variante mit ca. 15.000
  Dreiecken (`detail: 'low'`)
- **Effekte auf der GPU:** Feuer, Rauch und Funken mit je einem Draw Call, ohne
  CPU-Aufwand pro Partikel
- **Fertiges GLB** unter [`assets/lava-truck.glb`](assets/lava-truck.glb), dazu
  Export per Klick
- Demo mit Orbit-Kamera, Bloom, Wireframe, Rad-/Auto-Drehung und Statistik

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
| Lenken | Pfeiltasten `←` `→` |
| Auto-Drehung an/aus | Button |
| Kamera zurücksetzen | Button oder `R` |
| GLB exportieren | Button oder `E` |

## Debug-/Screenshot-Parameter (optional)

`?cam=x,y,z` (Kamera-Position), `?target=x,y,z` (Orbit-Ziel), `?ui=0` (Overlays
ausblenden), `?bloom=0` (ohne Nachbearbeitung), `?detail=low` (reduzierte Variante),
`?still=1` (Standbild bei fester Zeit; danach ist `window.__stillDone` gesetzt).

## Projektstruktur

```
lava-truck-demo/
├── index.html          # Einstiegspunkt, Import Map (Three.js r169 gepinnt)
├── css/style.css       # UI-Overlay
├── js/
│   ├── main.js         # Demo: Renderer, Licht, Bloom, Steuerung, Export
│   ├── truck.js        # Fahrzeugmodell (createLavaTruck)
│   ├── geometry.js     # Geometrie-Baukasten (Platten, Lofts, Nieten, Lava)
│   ├── textures.js     # Prozedurale Texturen (Stahl, Kessel, Auge)
│   └── effects.js      # GPU-Partikel (Feuer, Rauch, Funken)
├── assets/lava-truck.glb
└── docs/preview.jpg
```

Alle Pfade sind relativ, es gibt keine serverseitigen Abhängigkeiten.

## Das Fahrzeug als Asset in eigenen Projekten nutzen

### Variante A: Direkt im Code

Benötigt werden `truck.js`, `geometry.js`, `textures.js` und `effects.js`.

```js
import { createLavaTruck } from './js/truck.js';

const truck = createLavaTruck();              // Spielerfahrzeug
const rival = createLavaTruck({ detail: 'low', lights: false });  // Gegner
scene.add(truck, rival);

// In der Render-Schleife:
truck.userData.setSteer(steerAngle);          // Radiant, positiv = links
truck.userData.roll(speed, dt);               // m/s, positiv = vorwärts
truck.userData.update(dt, elapsedTime);       // Feuer, Rauch, Lava-Pulsieren
```

| Option | Standard | Beschreibung |
|---|---|---|
| `detail` | `'high'` | `'low'` lässt Nieten weg und reduziert Rundungen und Partikel |
| `effects` | `true` | Partikel (Feuer, Rauch, Funken) |
| `lights` | `true` | Vier Punktlichter für den Glutschein; bei vielen Fahrzeugen abschalten |

| `userData` | Beschreibung |
|---|---|
| `setSteer(rad)`, `roll(speed, dt)` | Lenken (begrenzt auf ±0,35 rad) und Abrollen |
| `update(dt, t)`, `setGlow(v)` | Effekte animieren, Glutstärke setzen (z. B. für Boost; Standard 1,25) |
| `wheels`, `steering` | Rad-Gruppen (`Wheel_FL/FR/RL/RR`, Achse lokal X) und lenkbare Vorderrad-Aufhängungen |
| `effects`, `materials`, `specs` | Effektgruppe, alle Modellmaterialien, Abmessungen für die Physik |
| `dispose()` | Gibt Geometrien, Materialien und Texturen frei |

Das Glühen wirkt am besten mit `UnrealBloomPass` und `NeutralToneMapping`
(siehe `js/main.js`), funktioniert aber auch ohne.

Achsen-Konvention: **+Z = Fahrtrichtung**, +Y = oben, +X = links. Der Ursprung liegt
am Boden in Fahrzeugmitte – das Modell kann direkt auf eine Fahrbahn (y = 0)
gesetzt werden.

### Variante B: Als GLB-Datei

`assets/lava-truck.glb` ist direkt verwendbar; ein Export aus der Demo (Button oder
`E`) erzeugt dieselbe Datei. Partikel und Lichter sind nicht enthalten. Zum Lenken
`Suspension_FL`/`Suspension_FR` um Y drehen, zum Rollen `Wheel_*` um X.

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

- **Farben/Materialien:** Block `materials` in `js/truck.js`; Lava-Farben in `LAVA`
  (`js/geometry.js`).
- **Proportionen:** Konstanten oben in `js/truck.js`, Bauteile in den Funktionen
  `buildHead()`, `buildPlow()`, `buildCab()` usw.
- **Three.js-Version:** in der Import Map in `index.html` gepinnt (`three@0.169.0`).

## Hinweis

Das Modell ist eine prozedurale Nachbildung der Referenzcollage. Wo sich deren
Ansichten widersprechen (etwa zwei oder vier Schornsteine, zwei oder drei
Dachfinnen), gilt die große Hauptansicht.
