# Mind the Gap

An unofficial Amsterdam tram driving game. Pick a line, drive from the cab through dusk streets, watch for cyclists and red signals, and stop within **2 metres** of each station marker before opening the doors.

**[Play Mind the Gap online →](https://marcfield23.github.io/mind-the-gap/)**

![Cab view approaching a stop in Amsterdam](src/photos/overtoom-cab.png)

## Features

- **7 Amsterdam tram routes** — Lines 1, 2, 5, 7, 17, 19, and 24 with stylized scenery zones, canal bridges, rain showers, and landmarks like the Rijksmuseum.
- **2 m stopping challenge** — Line up inside the track band, come to a full stop, wait for passengers to tap out and in, and stay on schedule.
- **Street encounters** — Ring the horn for cyclists and bakfietsen on the tracks, brake early for Pip the postcard photographer, and watch red signals and 25 km/h zones.
- **Practice mode** — Open the route **Map** to jump straight to any stop's approach.
- **Three-stop speed run** — Race the clock along *Jan Pieter Heijestraat → 1e Constantijn Huygensstraat → Leidseplein* (personal best saved locally in your browser).
- **Multiplayer race (2–4 drivers)** — Join multiplayer, click **Join race**, and once 2+ drivers join a 10-second countdown starts (or launch immediately when all joined drivers click **Start race**). Fixed **+5 s** overshoot penalty and a **3:00** automatic race close.
- **Accessible modes** — Toggle **Beginner** for live driving cues and **XXL** for larger HUD controls and cues, plus full-screen cab mode and reduced-motion support.

## Controls

| Action | Keyboard | Touch / Mouse |
| --- | --- | --- |
| Power (accelerate) | Hold `↑` or `W` | Hold **Power** |
| Brake | Hold `↓` or `S` | Hold **Brake** |
| Coast | `N` (or release Power/Brake) | Tap **Coast** |
| Open / Close doors | `Space` | Tap **Doors** |
| Sound horn | `H` or `B` | Tap **Horn** |
| Pause / Resume | `P` or `Esc` | Tap **Pause** |

## Run locally

Requires **Node.js 22+**:

```sh
npm ci
npm run dev
```

Other scripts:

```sh
npm run typecheck   # Run TypeScript strict type-checking
npm run build       # Build static site into dist/
npm run preview     # Preview the production build locally
```

## Deploy to GitHub Pages

This repository includes a GitHub Actions workflow ([`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)) that automatically type-checks, builds, and deploys `dist/` to GitHub Pages on every push to `main`.

Live deployment: **[https://marcfield23.github.io/mind-the-gap/](https://marcfield23.github.io/mind-the-gap/)**

## Credits & Disclaimer

- **Audio:** Dutch stop announcements use Piper's `nl_NL` Pim voice; its [model card](https://huggingface.co/rhasspy/piper-voices/blob/main/nl/nl_NL/pim/medium/MODEL_CARD) identifies the training dataset as CC0.
- **Network references:** Stop names and links reference GVB and the City of Amsterdam; distances, schedules, signals, and driving physics are adapted for play, not for travel or training. This game is unofficial and not affiliated with GVB.
- **License:** Released under the [MIT License](LICENSE).
