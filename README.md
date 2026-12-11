# Residence — scroll-driven 3D tour

**Live:** https://spectertechnologies9-automation.github.io/real-estate/

A real-time 3D walkthrough driven by the scroll wheel: tower (hover a floor, click to pick it) → zoom to that floor →
white cut → dollhouse view of the residence with the ceiling lifted → down into every room → specifications.
Everything is open source / CC0 (Three.js, React Three Fiber, GSAP, Lenis, Blender, Poly Haven).
Vite + React + React Three Fiber + GSAP ScrollTrigger + Lenis. Lighting is baked in Blender Cycles.

## Run

```powershell
npm install
npm run dev        # http://localhost:5174 (via the launch config) or the port Vite prints
npm run build      # production build in dist/
```

URL switches (dev and prod):

| Param | Effect |
|---|---|
| `?q=low` / `?q=medium` / `?q=high` | force a quality tier (default: detected from the GPU) |
| `?nobake` | ignore the light bake, use live lighting only |

## Where things live

| Path | What |
|---|---|
| `src/data/floorplan.ts` | **single source of truth**: walls, openings, rooms, all dimensions (estimated, flagged TBC) |
| `src/three/cameraPath.ts` | camera keyframes (plan pixels) and scroll pacing |
| `src/three/Apartment.tsx` | walls / openings / floors / ceilings / stair generated from the plan |
| `src/three/Furniture.tsx` | built-in joinery + placement of the scanned models |
| `src/three/Building.tsx` | building shell, gallery decks, lift core, site |
| `src/three/materials.ts` | photo-scanned PBR materials, metre-based UV projection |
| `src/three/BakedInterior.tsx` | loads the Cycles lightmap and swaps it in for the live interior |
| `tools/bake_lightmap.py` | the Blender bake script |
| `public/assets/` | web-ready textures, HDRI sky, models, bake output |
| `assets-src/` | full-resolution downloads and bake inputs (not shipped, git-ignored) |

## Re-baking the lighting (after any geometry change)

1. Start the dev server and open `http://localhost:5174/?shot&nobake`.
2. In the browser console run `await __exportBake()` — writes `assets-src/bake/scene_for_bake.glb`.
3. Bake (≈5–10 min on an RTX 3050 at full quality):

   ```powershell
   & "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b --factory-startup -P tools/bake_lightmap.py -- assets-src/bake/scene_for_bake.glb public/assets/bake 2048 256
   ```

   Use `1024 128` for a ~1 minute preview bake.
4. Pack for web hosting: `node tools/pack_assets.mjs` — encodes `.hdr` as sqrt-encoded `.png` (much smaller).
   Add `--artifact` to also wrap `.glb` as base64 `.glb.json` for hosts that refuse `.glb` (claude.ai artifacts).
5. Reload the site. Brightness of the bake is `intensity` on `<BakedInterior />` (`src/three/Scene.tsx`).

## Publishing

`npm run build` → upload everything in `dist/` (all paths are relative, so any static host or sub-folder works).
Every push to `main` deploys to GitHub Pages via `.github/workflows/deploy.yml`.

What gets baked is decided by `src/three/bakeRule.ts` (meshes tagged `bake__` and ≥ 0.6 m); smaller pieces stay live-lit.

Unwrap: Smart UV Project on the welded mesh (seams only at real corners). `$env:BAKE_UV='lightmap'` switches to
Lightmap Pack (fuller atlas, but visible diagonal seams on large faces).

## Asset pipeline

- Textures: `node tools/prep_textures.mjs` — WebP, colour 1024 px, normal/roughness 512 px (≈2.5 MB total).
- Models: `gltf-transform optimize … --compress meshopt --texture-compress webp` (≈4.5 MB total).
- Loading: the page reveals once the sky and textures are in; models and the light bake stream in while the
  visitor is on the opening screen, and the camera waits at the front door until they are ready.

## Performance notes

- Render-on-demand: the GPU idles whenever the camera is still.
- Quality tier from the GPU name (`src/state.ts`); laptop RTX 3050 → *medium* (no SSAO, 1.1× resolution).
- Adaptive resolution measures only frames rendered while moving (`src/three/AdaptiveResolution.tsx`).
- Sun shadows are rendered once (re-rendered only while the front door swings).
- All materials compile and all textures upload behind the loading screen.

## Assets & licences

All third-party assets are from [Poly Haven](https://polyhaven.com) under **CC0** (public domain, commercial use OK, no attribution required).
The full list with source URLs is in `public/assets/CREDITS-polyhaven-cc0.json`.

No stock photography or footage of other buildings is used: the building and interior are modelled from the supplied floor plan.

## Known limits / to confirm with the client

- The plan has **no dimension strings**; scale is derived from bed symbols (16 px / ft). Every size shown on the site is marked *est.*
- Apartment-building framing, level, gallery access, winter-garden use and the Juliet balcony are visualisation assumptions.
- Upper level of the duplex stair is not on the plan and is not modelled.
- Photo-scanned trees are 66–215 MB each, so the site uses planted beds instead.
