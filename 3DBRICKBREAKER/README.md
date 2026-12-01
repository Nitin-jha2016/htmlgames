# 🎮 CYBERBREAK 3D

> **Professional 3D Cyberpunk Brick Breaker with Interactive Leaderboard, Procedural Audio, and Dynamic VFX**

![CyberBreak 3D Banner](https://img.shields.io/badge/Three.js-WebGL%203D-00f0ff?style=for-the-badge)
![Web Audio](https://img.shields.io/badge/Web%20Audio-Procedural%20Synth-ff0077?style=for-the-badge)
![Leaderboard](https://img.shields.io/badge/Leaderboard-Local%20%2B%20API-00ff88?style=for-the-badge)

---

## 🌟 Overview

**CyberBreak 3D** is a production-grade 3D arcade breakout game built with **Three.js**, pure WebGL hardware acceleration, dynamic lighting, high-performance particle systems, and an integrated **Hall of Fame Leaderboard**.

It requires **zero external assets** to load audio — all sound effects and driving synthwave music are synthesized dynamically in real-time using the **HTML5 Web Audio API**.

---

## 🚀 Key Features

### 1. 🌆 High-End 3D Visuals & Camera
- **Dynamic 3D Arena**: Reflective cyber grid floor, glowing neon bounding walls, dynamic point lights trailing balls and paddle.
- **Dynamic Camera Modes**:
  - **Isometric Arcade**: Fluid follow-tilt matching paddle velocity and impact impulses.
  - **Action Cam**: Low-angle high-octane 3rd-person perspective right behind the paddle.
  - **Retro Top-Down**: Pure bird's-eye view for classic arcade precision.
- **Camera Screen Shake**: Responsive feedback on explosions, heavy armored brick impacts, and loss of life.

### 2. 🧱 Interactive Brick Mechanics
- **Normal Bricks (1-hit)**: Cyan, Magenta, Gold, and Neon Green with specular highlights.
- **Reinforced Armored Bricks (2-3 hits)**: Titanium alloy finish with visible damage feedback and metallic clangs.
- **Explosive (TNT) Bricks**: Red hazard warning blocks that detonate a 3.5-unit shockwave radius, triggering recursive chain reactions!
- **Power-Up Bricks**: Translucent crystal bricks with glowing orbs that drop 3D power-up capsules.
- **Obsidian Unbreakable Bricks**: Indestructible pillars that spark on impact.

### 3. ⚡ 8 3D Power-Ups
| Icon | Power-Up | Duration | Effect |
| :---: | :--- | :---: | :--- |
| 💥 | **Multi-Ball** | Instant | Triples all currently active balls on screen! |
| ⚡ | **Laser Cannons** | 12s | Mounts twin blaster cannons on the paddle; press Space or Click to shoot laser beams! |
| 📏 | **Wide Paddle** | 14s | Increases paddle width by 45% for superior defense. |
| 🔥 | **Fireball** | 10s | Ignites the ball with plasma, boring straight through bricks without deflecting! |
| 🛡️ | **Safety Barrier** | 25s | Generates an energy floor across the danger zone that saves a lost ball once. |
| ⏳ | **Slow Motion** | 12s | Decreases ball velocity by 35% for surgical control. |
| 🧲 | **Magnet Paddle** | 14s | Catches the ball on contact, allowing strategic re-aiming and relaunching. |
| ❤️ | **Extra Shield** | Instant | Grants +1 life (max 5). |

### 4. 🏆 Comprehensive Hall of Fame Leaderboard
- **3-Tier Leaderboard**:
  - **Global Top 15**: Arcade legends + your personal record runs.
  - **My Runs**: Filter to your personal play history.
  - **Today's Best**: High scores achieved today.
- **Detailed Player Metrics**:
  - Score, Level reached, Max combo streak, Bricks shattered, Time survived, and Achievement Badges (👑 Legend, ⚡ Master, 🔥 Elite, 💎 Pro, ⭐ Veteran).
- **Persistent Storage**: Automatic `localStorage` caching + optional REST API synchronization with `server.py`.
- **Data Portability**: Built-in **Export JSON** and **Import JSON** features to back up or share your high scores.

### 5. 🎵 Procedural Web Audio Engine
- **Zero Missing Assets**: Synthesized entirely via code using Web Audio oscillators, noise buffers, and biquad filters.
- **Pitch-Scaling Bounce**: Audio pitch rises with every consecutive combo hit!
- **Procedural Synthwave Beat**: Multi-track sequencer with kick drums, hi-hats, basslines, and arpeggios.
- Full volume and mute controls for SFX and Music independently.

---

## 🕹️ Controls

| Action | Primary Input | Secondary Input |
| :--- | :--- | :--- |
| **Move Paddle** | Mouse Movement | Left / Right Arrow or `A` / `D` |
| **Launch Ball / Fire Lasers** | Left Mouse Click | `Spacebar` |
| **Cycle Camera Angle** | Press `C` | HUD Camera Icon |
| **Toggle Audio Mute** | Press `M` | HUD Speaker Icon |
| **Pause / Resume** | Press `P` or `Escape` | HUD Pause Icon |

---

## ⚡ Quick Start

### Option 1: Run with Local Server (Recommended for Leaderboard API)
Run the bundled lightweight Python server:
```bash
python3 server.py
```
Then open:
👉 **[http://localhost:8000](http://localhost:8000)**

### Option 2: Open Directly in Any Browser
Simply double-click `index.html` or open it with your favorite browser:
- Full offline capabilities
- High scores persist in `localStorage`

---

## 📂 Project Structure

```
testgame/
├── index.html           # Main game markup, HUD, and modal dialogs
├── server.py            # Local Python HTTP server + Leaderboard REST API
├── README.md            # Complete game documentation
├── css/
│   └── style.css        # Cyberpunk UI, glassmorphism, responsive styles
└── js/
    ├── audio.js         # Procedural Web Audio API sound synthesizer
    ├── leaderboard.js   # Leaderboard manager, stats & persistence
    ├── levels.js        # 5 handcrafted 3D level definitions & themes
    ├── particles.js     # 3D brick shatter, shockwaves & spark engine
    ├── powerups.js      # 3D floating pickups, active buffs & lasers
    ├── game.js          # Three.js 3D world, physics & collision engine
    └── main.js          # App state machine, HUD updater & input mapper
```
