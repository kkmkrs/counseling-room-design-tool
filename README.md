# Counseling Room Renovation Studio

Interactive 2D/3D room planner and contractor electrical/floor plan generator for your office & counseling room renovation.

## Quick Start (Local)

1. Double-click **`start.bat`** (or run `node server.js` in this folder).
2. Open **`http://127.0.0.1:3456`** in your browser.

## Sharing Online via a URL

This project is pure static HTML/CSS/ES modules (`index.html`, `styles.css`, `room-config.json`, `snapshots.json`, `src/`), so it can be hosted directly on any static host or Node server:

- **Static URL (GitHub Pages / Vercel / Netlify / Cloudflare Pages):**
  1. Push the repository to GitHub and enable **GitHub Pages** (`Settings -> Pages -> Deploy from a branch: main / (root)`).
  2. Share the generated `https://<user>.github.io/<repo>/` URL with collaborators or your contractor.
  3. Changes made on the static URL save locally in each visitor's browser, and anyone can share a layout instantly using **Share Link** in the top bar (or **Copy Link** on any saved proposal) — it generates a self-contained `#share=...` URL that opens that exact layout in any browser or device, no account required. You can also use **+ Save Proposal -> Export JSON** (or **Export Config**) to merge changes back into the repo.
- **Live Shared Server:** Run `HOST=0.0.0.0 PORT=3456 node server.js` on a Node host or tunnel so saves write directly to `room-config.json` and `snapshots.json`.

## What You Can Do

- **Explore 2-Zone Layouts (Stage 1: Design):** Switch between templates in the **1 Design** stage—focused purely on interior furniture, desk & counseling arrangements, zone partition, and finishes without electrical clutter. Click **+ Save Proposal** (or open **Proposals**) to collect layout options by person.
- **Technical Scope & Soundproofing (Stage 2: Engineer):** Switch to **2 Engineer** to access **Scope** (surface-specific wall soundproofing, ceiling acoustic clouds, acoustic door/window replacement), **Room** dimensions, **Elevations & Schedule**, and contractor handover tools.
- **Test Folding Wall Open vs. Closed:** Click **Folding Wall: Open/Closed** in the top bar to see how the room opens up in both 2D and 3D.
- **Design Outlets & Switches from Scratch (Stage 2: Engineer):** Go to the **Electrical** tab, use **Clear All Points** if starting completely fresh, pick an outlet, data port, switch, dimmer, sconce, ceiling light, AC spur, or intercom, and click any wall (or ceiling) in the 2D plan. Drag symbols along walls, edit exact height AFF (cm), switch links, and notes in **Inspector**, and view all walls (including interior partition walls) in **Elevations & Schedule**.
- **Furniture Ordering & Sizing Guide:** Open **Elevations & Schedule** to view recommended furniture dimensions (cm) and clearance notes tailored to the room width.
- **Print Contractor PDF:** Click **Print Contractor PDF** to print or save a clean 3-page A4 landscape pack (Page 1: Dimensioned Floor, Soundproofing & Electrical Plan; Page 2: Wall Elevations, Electrical Schedule & Contractor Scope; Page 3: Furniture Ordering & Sizing Guide).
- **Save & Share Version Snapshots:** Click **+ Save Proposal** / **+ Snapshot** or open the **Proposals / Versions** tab to save labeled layouts with your name and notes to `snapshots.json`, filter versions by author, load any snapshot (or open it as a new layout), and share via **Export JSON / Import & Merge JSON**.

## Keyboard Shortcuts

- **`Ctrl+Z` / `Ctrl+Y`** (or `Ctrl+Shift+Z`): Undo / Redo
- **`Ctrl+S`**: Save changes
- **`R`**: Rotate selected furniture +45°
- **`Delete` / `Backspace`**: Delete selected item
- **`Escape`**: Cancel electrical placement or clear selection

## Project Structure

- `index.html`, `styles.css` — App shell, dark/light themes, and 3-page print stylesheet
- `src/main.js`, `src/ui.js`, `src/state.js` — Entry point, UI controls, Undo/Redo history, and local/online persistence
- `src/geometry.js`, `src/constants.js`, `src/utils.js` — Shared room geometry, clamping, catalogs, and SVG helpers
- `src/plan2d.js`, `src/elevations.js`, `src/layouts.js`, `src/snapshots.js` — 2D floor plan, wall elevations/print pack, modular presets, and snapshot manager
- `src/viewer3d/` — Modular Three.js 3D walkthrough viewer (`index.js`, `room.js`, `furniture.js`, `textures.js`)
- `room-config.json`, `snapshots.json` — Room layouts and saved proposals
- `server.js`, `start.bat` — Optional local Node server for direct file persistence

## Site Measurement Note

Before demolition or partition fabrication, please verify the long-wall length on site: the stepped column wall segments sum to **8.61 m** (`0.21 + 4.65 + 0.40 + 3.35`), whereas the opposite straight wall sketch reads **8.35 m** (a 26 cm discrepancy).
