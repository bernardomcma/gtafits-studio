<div align="center">

# GTA Fits Studio

**Import [gtafits.com](https://gtafits.com) outfits straight into your GTA VI PC wardrobe slots — powered by [Save Garage](https://savegarage.dev).**

Paste a `gtafits.com` outfit link, inspect every mapped garment, export **SG2** share codes or `.sgoutfit.json` files, and write outfits safely into **Lucia** or **Jason** save slots with automatic backups.

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)
[![Platform: Windows x64](https://img.shields.io/badge/Platform-Windows%20x64-0078D6?logo=windows&logoColor=white)](#prerequisites)
[![Powered by Save Garage](https://img.shields.io/badge/Engine-Save%20Garage-ff4d94)](https://savegarage.dev)
[![React + TypeScript](https://img.shields.io/badge/Frontend-React%2019%20%2B%20TypeScript-61DAFB?logo=react&logoColor=black)](#tech-stack)
[![Python 3](https://img.shields.io/badge/Backend-Python%203-3776AB?logo=python&logoColor=white)](#tech-stack)

<br />

<img src="docs/media/hero-workspace.png" alt="GTA Fits Studio main workspace showing an imported gtafits.com outfit for Lucia alongside her 10-slot wardrobe grid" width="100%" />

</div>

---

## Why GTA Fits Studio?

Finding great **GTA 6 outfits** on **gtafits.com** is easy — rebuilding them piece by piece inside the in-game wardrobe is slow. **GTA Fits Studio** bridges **gtafits.com** and **Save Garage** in a local dark-mode desktop app built specifically for **GTA VI PC** players using **larp-more-better**, **Tequila**, or **Vodka**:

- Paste any `gtafits.com/outfit/<id>` URL (or just the numeric outfit ID).
- Automatically match each piece against Save Garage's garment catalogue and your current save's unlocked wardrobe.
- Pick any free or existing **Lucia** or **Jason** wardrobe slot (1–10) and apply the outfit in one click — **with an automatic backup before every write**.
- Generate portable **SG2 outfit share codes** and `.sgoutfit.json` exports even without touching a save file.

---

## Features

| Feature | What it does |
| :--- | :--- |
| **One-click `gtafits.com` importer** | Parses public SSR outfit metadata (`application/ld+json`) and item tables from `gtafits.com/outfit/<id>` — title, creator, likes, tags, character, preview photo, and exact 8-char game hashes for every piece. |
| **Couple / Duo fit support (`Lucia + Jason`)** | Automatically detects dual-character fits, splits items cleanly between **Lucia** and **Jason** with zero cross-character leaks, and lets you switch instantly (`0ms`) to apply each partner's outfit to its own slot. |
| **Exact game hash matching** | Resolves garments using the 8-hex-char IDs embedded in `gtafits.com` artwork URLs (`renders-v2` / `icons-v1`) with name fallback — eliminating name mismatches (e.g. `Straight Pressed Crease Pants` ↔ `Loose Linen Pants`). |
| **12 Official GTA VI Languages (UI + Piece Names)** | Full multi-language support (`en`, `pt-BR`, `es`, `fr`, `de`, `it`, `pl`, `ru`, `ja`, `ko`, `zh-CN`, `zh-TW`) — translates the UI, fetches localized `gtafits.com/<lang>/` outfit listings, and resolves **6,765 official in-game garment & barber names** via Save Garage's `garmentnames_i18n` so players can easily spot pieces in-game. |
| **Smart Save Garage mapping** | Separates **Wardrobe Pieces** (with style/state selectors and ownership status), **Hair & Barber** options (hairstyles, colors, beards, beard colors, eyebrows, eyelashes), and **In-Game Only** items (tattoos, makeup, cosmetics, unsupported piercings). |
| **Lucia & Jason 10-slot wardrobe grid** | Displays all 10 visible in-game saved outfit slots per character, filters out hidden slots, lets you inspect pieces inside each slot, copy a slot's SG2 code, or safely clear a slot. |
| **SG2 & `.sgoutfit.json` export** | Generates and copies live **Save Garage `SG2`** share codes or downloads `.sgoutfit.json` files for sharing with friends or importing inside Save Garage. |
| **Automatic backups & restore** | Creates a timestamped backup before every outfit write or slot clear, with one-click restore inside the **Automatic Backups** drawer. |
| **Portable save discovery** | Automatically finds **GTA VI PC** saves across **larp-more-better**, **Tequila**, and **Vodka**, or lets you add any custom save directory via the `+` button in the header or `GTAFITS_SAVES_DIRS`. |
| **Safe local architecture** | Runs strictly on `127.0.0.1` using your local Save Garage installation — no bundled game files, no encryption keys in the repo, and zero cloud uploads. |

---

## Screenshots

### Main Workspace — Fit Inspector & Wardrobe Slots
Preview an imported outfit, toggle individual garments or barber options, check ownership against your active save, copy the generated **SG2** share code, and apply directly to any **Lucia** or **Jason** slot.

![GTA Fits Studio Main Workspace](docs/media/hero-workspace.png)

### Couple / Duo Fits (`Lucia + Jason`)
Dual-character outfits from `gtafits.com` are automatically detected and split cleanly using exact 8-char game hashes — toggle instantly between **Lucia** and **Jason** with separate per-character slot selection, Barber support (hairstyles, colors, beards, brows, lashes), and dedicated Tattoo badges.

![GTA Fits Studio Couple Fit Support](docs/media/couple-fit.png)

### Automatic Backups Drawer
Every write or slot clear creates a reversible snapshot with character, slot number, save version, size, and timestamp — restore in one click whenever you need.

![GTA Fits Studio Automatic Backups Drawer](docs/media/backups-drawer.png)

---

## How It Works

```mermaid
flowchart LR
    A["gtafits.com outfit URL"] --> B["Local Python Server<br/>(SSR JSON-LD Parser)"]
    B --> C["Save Garage Engine<br/>(Catalogue & Barber Mapper)"]
    C --> D["React UI<br/>(Preview + SG2 + Slot Grid)"]
    D --> E["Preflight Validation<br/>& Auto Backup"]
    E --> F["GTA VI PC Save<br/>(ASAV + Header Re-signed)"]
```

1. **Fetch:** The local backend retrieves the outfit page's structured JSON-LD data from `gtafits.com` and proxies `cdn.gtafits.com` preview artwork in memory with strict origin validation.
2. **Map:** Each garment name is resolved through your locally installed **Save Garage** engine (`itemcatalog`, `garmentnames`, `barber`, `outfiteditor`) and checked against your save's unlocked items.
3. **Validate:** Every selected piece is individually validated before writing so incompatible cosmetics or facial piercings are clearly flagged instead of corrupting the outfit.
4. **Backup & Write:** Before modifying `0` (`ASAV`), GTA Fits Studio snapshots the save folder into `backups/`, writes the updated outfit, and regenerates `1` (`Save Game Header`, 296 bytes) so the game loads cleanly.

---

## Prerequisites

- **Windows 10 / 11 (x64)**
- **[Save Garage](https://savegarage.dev)** installed locally with its bundled Python & engine (and your own save encryption keys configured in Save Garage)
- **Node.js 18+** (only required to build the React frontend)
- A **GTA VI PC** save folder from **larp-more-better**, **Tequila**, or **Vodka** (or any compatible `SARC*` / `v*` save folder)

> **Note:** GTA Fits Studio does **not** bundle Save Garage, Python, encryption keys (`keys.json`), or any game files. It dynamically reuses your local Save Garage installation at runtime.

---

## Quick Start

### 1. Clone the repository

```powershell
git clone https://github.com/bernardomcma/gtafits-studio.git
cd gtafits-studio
```

### 2. Build the frontend

```powershell
cd frontend
npm install
npm run build
cd ..
```

### 3. Launch GTA Fits Studio

Double-click **`GTA Fits Studio.vbs`** (windowless launcher) or **`GTA Fits Studio.cmd`**.

It automatically:
- Locates Save Garage's bundled Python (or falls back to `python` on `PATH`)
- Starts the local backend on `http://127.0.0.1:18420`
- Opens the studio in Microsoft Edge app mode (or your default browser)

### 4. Import your first outfit

1. Close the game before writing to a save.
2. Select your active save in the header (or click **`+`** next to the dropdown to add a custom save folder, e.g. `C:\Games\larp-more-better\data\7952987A\saves`).
3. Paste a link like `https://gtafits.com/outfit/2847745239` (or just `2847745239`) and click **Fetch Fit**.
4. Review the mapped **Wardrobe Pieces** and optional **Hair & Barber** items.
5. Select a **Lucia** or **Jason** slot (1–10) and click **Apply to Slot X**.

---

## Configuration & Environment Variables

GTA Fits Studio works out of the box with default Save Garage locations, and supports optional overrides if your setup lives somewhere custom:

| Variable | Purpose | Default discovery |
| :--- | :--- | :--- |
| `SAVE_GARAGE_ENGINE` | Path to Save Garage's `engine` folder | `%LOCALAPPDATA%\Programs\Save Garage\app\engine` or `%ProgramFiles%\Save Garage\app\engine` |
| `SAVE_GARAGE_KEYS` | Path to your `keys.json` file | Auto-detected from Save Garage |
| `GTAFITS_SAVES_DIRS` | Semicolon-separated list of save directories to scan | Sibling runner folders + `%LOCALAPPDATA%` / `%APPDATA%` runner dirs + UI custom folders |

Custom folders added through the **`+`** button in the UI are saved locally in `data/config.json` (gitignored).

---

## Safety Guarantees

- **Full header re-signing:** Always regenerates and verifies both `ASAV` (`0`) and `Save Game Header` (`1`, 296 bytes) via Save Garage's `xboxsave` module so saves never fail to load.
- **Automatic backups:** Every outfit import or slot clear copies the original save version into `backups/` before writing a single byte.
- **Active-process protection:** Detects running game processes (including `larp`, `tequila`, and `vodka`) and blocks writes until the game is closed.
- **Worn-slot safeguard:** Refuses to overwrite the outfit slot your character is currently wearing.
- **Per-item validation:** Validates each garment individually through `outfiteditor.check`, cleanly skipping unsupported cosmetics/makeup and facial piercings instead of failing the whole import.
- **Local-only image proxy:** Backend binds strictly to `127.0.0.1` and only proxies HTTPS images hosted on `cdn.gtafits.com`.

---

## Tech Stack

- **Frontend:** React 19, TypeScript 5.9, Vite 7, Tailwind CSS v4, Lucide Icons
- **Backend:** Python 3 standard library (`http.server`, `urllib`, `json`), `psutil`
- **Engine Integration:** Dynamic runtime import of [Save Garage](https://savegarage.dev) (`xboxsave`, `outfiteditor`, `outfitshare`, `barber`, `itemcatalog`, `garmentnames`, `equip`)

---

## Project Structure

```text
gtafits-studio/
├── backend/
│   ├── fit_parser.py       # gtafits.com SSR parser & Save Garage garment mapper
│   ├── save_service.py     # Save discovery, validation, backup/restore & SG2 export
│   └── server.py           # Local HTTP API & cdn.gtafits.com image proxy
├── frontend/
│   ├── src/
│   │   ├── components/     # Header, FitUrlBar, FitInspector, WardrobeSlots, BackupsDrawer, Toasts
│   │   ├── api.ts          # Typed REST client
│   │   ├── types.ts        # Shared TypeScript interfaces
│   │   └── App.tsx         # Studio state & layout
│   ├── index.html
│   └── package.json
├── docs/media/             # README screenshots
├── GTA Fits Studio.cmd     # Portable Windows launcher
├── GTA Fits Studio.vbs     # Silent windowless launcher wrapper
├── .gitignore
└── LICENSE                 # GNU GPL v3.0
```

---

## Credits & Attribution

- **[Save Garage](https://savegarage.dev)** by **NotHGM** — save decryption/re-signing, garment catalogue, SG2 outfit share format, and outfit editor engine.
- **[gtafits.com](https://gtafits.com)** — community GTA VI outfit gallery and creator showcase.
- Sample outfits featured in screenshots: [`@notrllysage's fit`](https://gtafits.com/outfit/2847745239) and [`u/KidFrankie3's fit 1`](https://gtafits.com/outfit/1706315415) on gtafits.com.

---

## Disclaimer & License

- **GTA Fits Studio** is an independent, fan-made open-source tool and is **not affiliated with, endorsed by, or sponsored by Rockstar Games, Take-Two Interactive, gtafits.com, or Save Garage**.
- This repository contains **no copyrighted game assets, save files, or encryption keys**.
- Licensed under the **GNU General Public License v3.0 (GPL-3.0)** — see [LICENSE](LICENSE) for details.
