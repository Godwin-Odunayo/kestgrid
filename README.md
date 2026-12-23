# KestGrid

Cross-platform live projection and broadcast software for churches, events, and presentations. Built with Tauri v2, Rust, and SQLite.

## Features
- **Dual-Screen Live Projection** — Separate operator control window and live projector output.
- **Fast Bible Navigation** — Typeable autocomplete combo-boxes (`Book` → `Chapter` → `Verse`).
- **Bible, Hymn & Song Library** — Local SQLite-backed storage (`KestGrid.db`) for offline reliability.
- **Visual Slide Editor & Live Controls** — Real-time slide editing and broadcast controls.

## Download (v1.0.0)
Download the installer for your operating system from the [Latest Release](https://github.com/Godwin-Odunayo/KestGrid/releases/latest):

| Platform | File | Notes |
| --- | --- | --- |
| **Windows** | `KestGrid_1.0.0_x64-setup.exe` / `.msi` | Includes offline WebView2 installer (no internet required) |
| **macOS (Apple Silicon)** | `KestGrid_1.0.0_aarch64.dmg` | For M1/M2/M3/M4 Macs |
| **macOS (Intel)** | `KestGrid_1.0.0_x64.dmg` | For Intel-based Macs |
| **Linux (Universal)** | `KestGrid_1.0.0_amd64.AppImage` | Make executable (`chmod +x`) and run |
| **Linux (Debian/Ubuntu)** | `KestGrid_1.0.0_amd64.deb` | Install via `sudo dpkg -i` |
| **Linux (Fedora/RHEL)** | `KestGrid-1.0.0-1.x86_64.rpm` | Install via `sudo dnf install` |

> **Windows users:** If Microsoft Defender SmartScreen appears on first launch, click **More info → Run anyway**.

## Development
```bash
npm install
npm run tauri dev
```

To build locally:
```bash
npm run tauri build
```