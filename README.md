# Counseling Room Renovation Studio

Interactive 2D/3D room planner and contractor electrical/floor plan generator for your office & counseling room renovation.

## Quick Start

1. Double-click **`start.bat`** (or run `node server.js` in this folder).
2. Open **`http://127.0.0.1:3456`** in your browser.

## What You Can Do

- **Explore 2-Zone Layouts (Stage 1: Design):** Switch between templates in the **1 Design** stage—focused purely on interior furniture, desk & counseling arrangements, zone partition, and finishes without electrical clutter. Click **+ Save Proposal** (or open **Proposals**) to collect layout options by person.
- **Technical Scope & Soundproofing (Stage 2: Engineer):** Switch to **2 Engineer** to access **Scope** (surface-specific wall soundproofing, ceiling acoustic clouds, acoustic door/window replacement), **Room** dimensions, **Elevations & Schedule**, and contractor handover tools.
- **Test Folding Wall Open vs. Closed:** Click **Folding Wall: Open/Closed** in the top bar to see how the room opens up in both 2D and 3D.
- **Design Outlets & Switches from Scratch (Stage 2: Engineer):** Go to the **Electrical** tab, use **Clear All Points** if starting completely fresh, pick an outlet, data port, switch, dimmer, sconce, ceiling light, or AC spur, and click any wall (or ceiling) in the 2D plan. Drag symbols along walls, edit exact height AFF (cm) and notes in **Inspector**, and view all 4 walls in **Elevations & Schedule**.
- **Furniture Ordering & Sizing Guide:** Open **Elevations & Schedule** to view recommended furniture dimensions (cm) and clearance notes tailored to the 3.22 m room width.
- **Print Contractor PDF:** Click **Print Contractor PDF** to print or save a clean 3-page A4 landscape pack (Page 1: Dimensioned Floor, Soundproofing & Electrical Plan; Page 2: 4 Wall Elevations, Electrical Schedule & Contractor Scope; Page 3: Furniture Ordering & Sizing Guide).
- **Save Changes:** Click **Save** to persist your edits directly to `room-config.json`.
- **Save & Share Version Snapshots:** Click **+ Snapshot** or open the **Versions** tab to save labeled layouts with your name and notes to `snapshots.json`, filter versions by author, load any snapshot (or open it as a new layout), and share via **Export JSON / Import & Merge JSON**.

## Site Measurement Note

Before demolition or partition fabrication, please verify the long-wall length on site: the stepped column wall segments sum to **8.61 m** (`0.21 + 4.65 + 0.40 + 3.35`), whereas the opposite straight wall sketch reads **8.35 m** (a 26 cm discrepancy).
