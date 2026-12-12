<div align="center">

<img src=".github/assets/banner.jpg" alt="AIDIY: real-time visual experiments made with AI" width="100%">

<br>
<br>

[简体中文](README.md) · **English**

<h3>Visual experiments that run live in your browser</h3>

A black hole, a pair of portals, liquid chrome, a screen you can break from the inside, a sheet of rice paper that paints a whole world, and a machine tower set off by a single marble.<br>
Every frame is computed on the GPU as you watch: no video, no baked textures, no server.

<br>

![Experiments](https://img.shields.io/badge/EXPERIMENTS-08-f4f5f7?style=for-the-badge&labelColor=0b0c10)
![WebGL2](https://img.shields.io/badge/WebGL2-0b0c10?style=for-the-badge&logo=webgl&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js_r187-0b0c10?style=for-the-badge&logo=threedotjs&logoColor=white)
![GLSL](https://img.shields.io/badge/GLSL-0b0c10?style=for-the-badge&logo=opengl&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-0b0c10?style=for-the-badge&logo=typescript&logoColor=3178C6)
![React](https://img.shields.io/badge/React_19-0b0c10?style=for-the-badge&logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite_8-0b0c10?style=for-the-badge&logo=vite&logoColor=white)
![Rapier](https://img.shields.io/badge/Rapier_Physics-0b0c10?style=for-the-badge)
![MediaPipe](https://img.shields.io/badge/MediaPipe-0b0c10?style=for-the-badge&logo=mediapipe&logoColor=white)
![Web Audio](https://img.shields.io/badge/Web_Audio-0b0c10?style=for-the-badge)

[Works](#works) &nbsp;·&nbsp; [Under the hood](#under-the-hood) &nbsp;·&nbsp; [Principles](#principles) &nbsp;·&nbsp; [Getting started](#getting-started) &nbsp;·&nbsp; [**▶ Try it live**](https://will1202.github.io/AIDIY/)

</div>

<br>

## Works

<table>
<tr>
<td width="50%" valign="top">
<a href="space/event-horizon"><img src=".github/assets/cover-event-horizon.jpg" alt="EVENT HORIZON"></a>
<sub>01 · SPACE</sub><br>
<b>EVENT HORIZON</b><br>
A black hole that devours the web page it lives on.<br>
<sub><a href="https://will1202.github.io/AIDIY/event-horizon/">▶ Try it live</a></sub>
</td>
<td width="50%" valign="top">
<a href="space/god-mode"><img src=".github/assets/cover-god-mode.jpg" alt="GOD MODE"></a>
<sub>02 · SPACE</sub><br>
<b>GOD MODE</b><br>
Create, collapse and detonate a 262,000-particle universe with your hands.<br>
<sub><a href="https://will1202.github.io/AIDIY/god-mode/">▶ Try it live</a></sub>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<a href="audio-visual/liquid-frequency"><img src=".github/assets/cover-liquid-frequency.jpg" alt="LIQUID FREQUENCY"></a>
<sub>03 · AUDIO-VISUAL</sub><br>
<b>LIQUID FREQUENCY</b><br>
A liquid chrome sculpture driven by music in real time.<br>
<sub><a href="https://will1202.github.io/AIDIY/liquid-frequency/">▶ Try it live</a></sub>
</td>
<td width="50%" valign="top">
<a href="games/portal-paradox"><img src=".github/assets/cover-portal-paradox.jpg" alt="PORTAL PARADOX"></a>
<sub>04 · GAMES</sub><br>
<b>PORTAL PARADOX</b><br>
Two truly connected portals, in a lab where gravity flips and time runs backwards.<br>
<sub><a href="https://will1202.github.io/AIDIY/portal-paradox/">▶ Try it live</a></sub>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<a href="mixed-reality/break-the-screen"><img src=".github/assets/cover-break-the-screen.jpg" alt="BREAK THE SCREEN"></a>
<sub>05 · MIXED REALITY</sub><br>
<b>BREAK THE SCREEN</b><br>
Your screen becomes a window. Reach in and shatter the glass from the inside.<br>
<sub><a href="https://will1202.github.io/AIDIY/break-the-screen/">▶ Try it live</a></sub>
</td>
<td width="50%" valign="top">
<a href="generative-art/inkverse"><img src=".github/assets/cover-inkverse.jpg" alt="INKVERSE"></a>
<sub>06 · GENERATIVE ART</sub><br>
<b>INKVERSE</b><br>
Paint mountains and rivers on rice paper, and the ink grows into a world you can walk into.<br>
<sub><a href="https://will1202.github.io/AIDIY/inkverse/">▶ Try it live</a></sub>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<a href="games/chain-reaction"><img src=".github/assets/cover-chain-reaction.jpg" alt="CHAIN REACTION"></a>
<sub>07 · GAMES</sub><br>
<b>CHAIN REACTION</b><br>
Drop one marble and a 30-metre machine wakes up, link by real physical link.<br>
<sub><a href="https://will1202.github.io/AIDIY/chain-reaction/">▶ Try it live</a></sub>
</td>
<td width="50%" valign="top">
<a href="games/the-last-train"><img src=".github/assets/cover-the-last-train.jpg" alt="THE LAST TRAIN"></a>
<sub>08 · GAMES · INTERACTIVE WORLDS</sub><br>
<b>THE LAST TRAIN</b><br>
Midnight, 00:00: a train with no terminus. A first-person exploration game across six worlds, with real puzzles and three endings.<br>
<sub><a href="https://will1202.github.io/AIDIY/the-last-train/">▶ Try it live</a></sub>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src=".github/assets/next.jpg" alt="Next experiment in progress">
<sub>09 · NEXT</sub><br>
<b>Next experiment</b><br>
In the lab.
</td>
<td width="50%" valign="top">
</td>
</tr>
</table>

<br>

### 01 — EVENT HORIZON

**What if a black hole could consume the internet?** &nbsp;<sub>[`space/event-horizon`](space/event-horizon) · [▶ Try it live](https://will1202.github.io/AIDIY/event-horizon/)</sub>

<img src=".github/assets/strip-event-horizon.jpg" alt="EVENT HORIZON storyboard" width="100%">

It opens as a polished deep-space observatory website. Press **DESTROY REALITY** and the page's real headings, cards and text are stretched by gravity, torn apart by tidal forces and spiral into the accretion disk. The camera then plunges through the event horizon, down a spacetime tunnel and into another universe. The whole sequence runs about 26 seconds and can be rebuilt and replayed endlessly.

- **The light is computed**: every pixel integrates a photon orbit in the Schwarzschild metric (RK4). The photon ring, gravitational lensing and the Doppler-bright side of the disk all come out of that integration.
- **The page really is torn apart**: DOM elements are first warped with CSS, then handed to WebGL in the same frame. The fragments keep accumulating tidal strain, split again, and burn into particles at the horizon.
- **The sound is synthesized live**: the drone, the tearing, the crossing and the new universe's chord are all generated with Web Audio, with no samples.

<sub><b>TECH</b>&nbsp; React 19 · custom multi-pass Three.js pipeline · GLSL · GSAP · html-to-image &nbsp;&nbsp;|&nbsp;&nbsp; <b>PLAY</b>&nbsp; mouse / keyboard, press <kbd>D</kbd> for the 30-second demo</sub>

<br>

### 02 — GOD MODE

**Control the universe with your hands.** &nbsp;<sub>[`space/god-mode`](space/god-mode) · [▶ Try it live](https://will1202.github.io/AIDIY/god-mode/)</sub>

<img src=".github/assets/strip-god-mode.jpg" alt="GOD MODE storyboard" width="100%">

A particle universe that lives entirely on the GPU. Use a mouse, a touch screen, or just gesture at your webcam: make a fist to spin the galaxy, pinch to collapse it into a black hole, open your palm to detonate it, and swipe to morph between galaxy, DNA, nebula, singularity and black hole. Leave it alone and it performs the birth and death of a universe by itself.

- **GPGPU particles**: positions and velocities for up to 262,144 particles are simulated in GPU textures and never touch the CPU per frame. All five forms are generated procedurally from per-particle seeds; no models are stored.
- **A film language**: every form has its own camera shot, with a Vertigo dolly-zoom during collapse, and cinemascope bars, an anamorphic flare and bullet time on detonation.
- **Gesture input**: MediaPipe hand tracking plus a hand-written gesture classifier (unit tested). Devices without WebGL2 fall back to a Canvas 2D version.

<sub><b>TECH</b>&nbsp; TypeScript · Three.js GPUComputationRenderer · GLSL · MediaPipe Tasks Vision · Vitest &nbsp;&nbsp;|&nbsp;&nbsp; <b>PLAY</b>&nbsp; mouse / touch / hand gestures, press <kbd>R</kbd> to replay from the big bang</sub>

<br>

### 03 — LIQUID FREQUENCY

**Make sound visible.** &nbsp;<sub>[`audio-visual/liquid-frequency`](audio-visual/liquid-frequency) · [▶ Try it live](https://will1202.github.io/AIDIY/liquid-frequency/)</sub>

<img src=".github/assets/strip-liquid-frequency.jpg" alt="LIQUID FREQUENCY storyboard" width="100%">

A liquid chrome sculpture played by music. Drop in a track: the bass swells the metal and fires shockwaves, the mids drive its flow and twist, and the highs make the surface shiver and fling off silver shards. The moment a drop is detected, the sculpture bursts into thousands of fragments, hangs in the air, then spirals back under gravity and regrows into a new form.

- **SDF ray marching**: the liquid metal is a distance field ray-marched per pixel, so droplets genuinely merge and split. The chrome reflects a procedural photo studio.
- **Custom audio analysis**: band energies, spectral-flux beat detection, BPM estimation and build-up / drop detection, all processed locally in the browser.
- **An original score**: a 30-second electronic track synthesized live in the browser, with the visuals locked to it beat for beat and no licensed material involved.

<sub><b>TECH</b>&nbsp; React 19 · React Three Fiber · Three.js · GLSL · postprocessing · Web Audio FFT &nbsp;&nbsp;|&nbsp;&nbsp; <b>PLAY</b>&nbsp; drop in music or watch the demo, <kbd>1</kbd>–<kbd>4</kbd> switch forms, <kbd>X</kbd> triggers the climax</sub>

<br>

### 04 — PORTAL PARADOX

**What if space was just an illusion?** &nbsp;<sub>[`games/portal-paradox`](games/portal-paradox) · [▶ Try it live](https://will1202.github.io/AIDIY/portal-paradox/)</sub>

<img src=".github/assets/strip-portal-paradox.jpg" alt="PORTAL PARADOX storyboard" width="100%">

Walk into a 120-metre brutalist concrete research hall in first person. The portal at its centre opens onto another world of islands floating beneath a nebula, a ringed giant planet and an inverted pyramid. What you see through it is a live view of the other side, and walking through takes you there. Face the two portals at each other and an infinite corridor unfolds.

- **Real portals**: every level of recursion is rendered live from its own virtual camera (off-axis sub-frustum plus clipping planes), not a texture or a scaled screenshot, up to 11 levels deep.
- **Conserved momentum**: position, orientation, velocity and angular velocity are all transformed through the portal, so anything you throw in flies out of the other side with its speed and spin intact.
- **Gravity flips and time rewind**: Rapier rigid-body physics. A 10-second ring buffer records the full state of every body, so a rewind can resume the simulation seamlessly from any moment.

<sub><b>TECH</b>&nbsp; React 19 · custom Three.js portal renderer · GLSL · Rapier physics · Vitest &nbsp;&nbsp;|&nbsp;&nbsp; <b>PLAY</b>&nbsp; <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move, <kbd>1</kbd> <kbd>2</kbd> place portals, <kbd>G</kbd> gravity, hold <kbd>R</kbd> to rewind, <kbd>C</kbd> demo</sub>

<br>

### 05 — BREAK THE SCREEN

**Reality has no boundaries.** &nbsp;<sub>[`mixed-reality/break-the-screen`](mixed-reality/break-the-screen) · [▶ Try it live](https://will1202.github.io/AIDIY/break-the-screen/)</sub>

<img src=".github/assets/strip-break-the-screen.jpg" alt="BREAK THE SCREEN storyboard" width="100%">

The screen becomes a window into a "dimensional lab". The webcam tracks your head and hands in real time: lean left and you see what was hidden on the right. Pinch to grab the energy core and pull it towards you; it presses against the glass, cracks spread like a spider's web, and the whole pane shatters as the lab pours out of the window. Clap, and everything flies back into place.

- **Head-coupled perspective**: an asymmetric frustum (off-axis projection) is computed from the true position of your eyes, with zero parallax at the screen plane and more the deeper things sit.
- **Glass that breaks**: Voronoi spider-web cracks grow step by step, and on impact every piece becomes a real convex-hull rigid body.
- **Tracking stays on your machine**: MediaPipe face and hand tracking runs in a Web Worker and the camera feed is never uploaded. Without a camera, everything works with a mouse.

<sub><b>TECH</b>&nbsp; React 19 · Three.js · GLSL · Rapier physics · MediaPipe Tasks Vision · Web Worker &nbsp;&nbsp;|&nbsp;&nbsp; <b>PLAY</b>&nbsp; hand gestures + head tracking, or mouse drag, press <kbd>D</kbd> for the 30-second demo</sub>

<br>

### 06 — INKVERSE

**Every stroke creates a world.** &nbsp;<sub>[`generative-art/inkverse`](generative-art/inkverse) · [▶ Try it live](https://will1202.github.io/AIDIY/inkverse/)</sub>

<img src=".github/assets/strip-inkverse.jpg" alt="INKVERSE storyboard" width="100%">

Pick up a brush and draw a ridge on rice paper: the ink bleeds, then the mountain really rises out of the sheet. Draw a river and water flows along your stroke; drop ink and a pine grows from it; draw a line between two banks and a walkable bridge is built. Press AWAKEN and the whole sheet swells into a 3D ink-wash world with sky, mist and distant ranges, and finally you can step in as a small swordsman and cross the bridge you painted.

- **Simulated ink**: speed, dwell time and remaining ink shape dry-brush streaks and pooled ink; wet ink wicks along the paper fibres on the GPU, leaves tide lines as it dries, and bleeds again in the rain.
- **Your strokes are the terrain**: ridges, river beds and bridge spans come from the actual drawn path. Paper and ground share one coordinate system, so going from sheet to landscape is one continuous scene, not a cut.
- **A painting you can walk in**: a procedural character walks the heightfield and the bridge decks; day, dusk, night, rain and wind all blend live, and every sound is synthesized.

<sub><b>TECH</b>&nbsp; React 19 · Three.js · GLSL ink simulation · procedural heightfields · NPR ink-wash rendering · Web Audio &nbsp;&nbsp;|&nbsp;&nbsp; <b>PLAY</b>&nbsp; draw with mouse or pen, <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> to walk, press <kbd>C</kbd> for the 30-second demo</sub>

### 07 — CHAIN REACTION

**One marble. A thousand consequences.** &nbsp;<sub>[`games/chain-reaction`](games/chain-reaction) · [▶ Try it live](https://will1202.github.io/AIDIY/chain-reaction/)</sub>

<img src=".github/assets/strip-chain-reaction.jpg" alt="CHAIN REACTION storyboard" width="100%">

A brass tower in eight zones. Press START and a steel marble rolls down a spiral and topples 26 ever-larger dominoes; the last one flips a lever onto a switch, a motor drives a four-stage gear train, a cam releases three marbles, a conveyor and a turntable deliver them into a pulley bucket; the rising counterweight unlatches a pendulum, the pendulum trips a spring launcher, the marble flies across the tower, rides a lift to the crown and wakes the Final Machine. Then open the builder and make your own.

- **Every link is real**: Rapier rigid bodies at a fixed 120 Hz; dominoes, levers, the pendulum and the spring plunger pass the chain on through contacts and joints, motors and sensors have explicit inputs. Nothing runs on a timeline, and when a link fails the HUD says which one and why.
- **Measured reliability**: the same scene gives identical stage timings headless in Node and in the browser; 17 automated tests plus headless trials with random assembly tolerance: 30 / 30 runs complete at ±3 mm.
- **Rewind and build**: 90 s of full state history, so fallen dominoes stand back up along their real paths; a builder with 22 parts, port snapping, undo / redo, and validated JSON save / import.

<sub><b>TECH</b>&nbsp; React 19 · Three.js · Rapier physics · kinematic gear trains · event-driven auto director · Web Audio &nbsp;&nbsp;|&nbsp;&nbsp; <b>PLAY</b>&nbsp; drag to look around, <kbd>Space</kbd> to play, <kbd>B</kbd> to rewind, <kbd>C</kbd> for cameras, WATCH CINEMATIC for the film</sub>

### 08 — THE LAST TRAIN

**Midnight, 00:00. A train with no terminus waits at the platform.** &nbsp;<sub>[`games/the-last-train`](games/the-last-train) · [▶ Try it live](https://will1202.github.io/AIDIY/the-last-train/)</sub>

<img src=".github/assets/strip-the-last-train.jpg" alt="THE LAST TRAIN storyboard" width="100%">

You wake on a rain-soaked platform holding a ticket with no destination. The train runs through six worlds: the midnight station, a sky city with a second city hanging upside down above it, a glass dome at the bottom of the sea, a desert where time has stopped mid-air, a museum whose rooms change when you look away, and the station that never was. Each world has its own rules and puzzles you really have to solve, and what you find and choose decides which of three endings you can reach.

- **Actually playable**: first-person movement and collision, gravity flips, bridge segments that rotate around their own axis, a searchlight and a sonar you can tune by ear, rewind / pause / resume time on objects, an anamorphic puzzle, a door that only appears when you are not looking, a shadow sculpture, a world behind the mirror. The full route through every world is walked automatically in Node with real collision.
- **Cinematic by default**: GPU rain and splashes, planar puddle reflections with ripples, volumetric lamp light, an opening shot of the train emerging from the storm; the sky city flips overhead as you arrive, and in the deep the carriage goes dark while a whale glides past the windows.
- **Generated, with CC0 scanned materials**: all sound (rain, wind, rails, horn, whale song, bells), the skies and most geometry are made at runtime; PBR textures for walls, floors, metal and wood, scanned prop models and HDR environment light come from Poly Haven (CC0) and are fetched at deploy time, so the repo stays small. IndexedDB saves survive a page refresh, and a Showcase mode replays unlocked key moments for recording.

<sub><b>Tech</b>&nbsp; React 19 · Three.js · custom capsule collision with gravity flips · branching dialogue state machine · IndexedDB saves · spatial Web Audio &nbsp;&nbsp;|&nbsp;&nbsp; <b>Controls</b>&nbsp; <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move, mouse look, <kbd>E</kbd> interact, <kbd>Tab</kbd> inventory, <kbd>C</kbd> cinema mode, <kbd>P</kbd> photo mode</sub>

<br>

## Under the hood

| Technique | How | Work |
|:--|:--|:--|
| General-relativistic ray tracing | Per-pixel RK4 integration of photon orbits in the Schwarzschild metric | EVENT HORIZON |
| DOM → GPU hand-off | Page elements switch from CSS transforms to WebGL fragments within a single frame | EVENT HORIZON |
| GPGPU particle simulation | Positions and velocities of 262k particles ping-ponged in GPU textures | GOD MODE |
| SDF ray marching | Metaball liquid metal that merges and splits, with procedural studio reflections | LIQUID FREQUENCY |
| Real-time audio analysis | FFT band energies, spectral-flux beats, BPM, drop detection | LIQUID FREQUENCY |
| Recursive portal rendering | One virtual camera per recursion level, off-axis sub-frustum plus clipping planes | PORTAL PARADOX |
| Physics state replay | Ring buffer of every rigid body and machine state; rewind resumes from any moment | PORTAL PARADOX · CHAIN REACTION |
| Rigid-body chain reaction | A 14-stage causal chain of contacts, joints, spring motors and sensors, with failure diagnosis | CHAIN REACTION |
| Kinematic gear trains | Meshes detected from geometry, ω₂ = −ω₁·N₁/N₂, tooth phases aligned automatically | CHAIN REACTION |
| Headless physics testing | The same simulation core runs in Node to measure success rates under random assembly tolerance | CHAIN REACTION |
| Off-axis projection | Asymmetric frustum from the viewer's head position turns the screen into a window | BREAK THE SCREEN |
| Voronoi fracture | Spider-web cracks generating convex-hull rigid-body glass shards | BREAK THE SCREEN |
| Hand and face tracking | MediaPipe landmarks plus a hand-written gesture classifier | GOD MODE · BREAK THE SCREEN |
| Ink physics | Brush stamps plus GPU wet-ink diffusion: fibre wicking, tide lines, deposition, re-wetting in rain | INKVERSE |
| Strokes into worlds | Stroke-driven heightfield: smooth union of ridges, carved river beds, analytic bridge-deck collision | INKVERSE |
| Ink-wash NPR | Texture-stroke and contour shading, inverse-depth outlines, atmospheric fading, layered mist | INKVERSE |
| Procedural sound | Every effect and score synthesized live with Web Audio, no samples | All works |

## Principles

<table>
<tr>
<td width="50%" valign="top">
<b>Real-time, not video</b><br>
Every image is computed by the GPU on the spot. Even the demo sequences are performed live by the engine, not pre-rendered.
</td>
<td width="50%" valign="top">
<b>Open a browser and it runs</b><br>
Pure front end. No backend, and no paid APIs.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<b>Your data stays local</b><br>
Camera frames and the music you load are processed only in your browser and never uploaded to a server.
</td>
<td width="50%" valign="top">
<b>Made for the camera</b><br>
Every work ships with an automatic demo and separate compositions for 16:9 landscape and 9:16 portrait, ready to screen-record.
</td>
</tr>
</table>

## Getting started

No install needed: every work runs live at <https://will1202.github.io/AIDIY/>

You need [Node.js](https://nodejs.org/) 20.19 or newer and a desktop browser with WebGL2 (Chrome or Edge recommended). A webcam is optional.

```bash
git clone https://github.com/Will1202/AIDIY.git
cd AIDIY/space/event-horizon
npm install
npm run dev
```

| Work | Folder | Local URL |
|:--|:--|:--|
| EVENT HORIZON | [`space/event-horizon`](space/event-horizon) | `http://localhost:5181` |
| GOD MODE | [`space/god-mode`](space/god-mode) | `http://localhost:5173` |
| LIQUID FREQUENCY | [`audio-visual/liquid-frequency`](audio-visual/liquid-frequency) | `http://localhost:5178` |
| PORTAL PARADOX | [`games/portal-paradox`](games/portal-paradox) | `http://localhost:5184` |
| BREAK THE SCREEN | [`mixed-reality/break-the-screen`](mixed-reality/break-the-screen) | `http://localhost:5187` |
| INKVERSE | [`generative-art/inkverse`](generative-art/inkverse) | `http://localhost:5190` |
| CHAIN REACTION | [`games/chain-reaction`](games/chain-reaction) | `http://localhost:5193` |
| THE LAST TRAIN | [`games/the-last-train`](games/the-last-train) | `http://localhost:5196` |

Each work's folder has a full README (in Chinese, except GOD MODE) covering how it works, every shortcut, recording tips and known limitations.

<br>

<div align="center">
<sub>Built with Three.js, GLSL and Web Audio · Made in collaboration with AI · © 2026 <a href="https://github.com/Will1202">Will1202</a></sub>
</div>
