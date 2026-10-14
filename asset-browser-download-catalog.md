# Comprehensive Asset Download & Catalog Instructions
### For Gemini AI Studio AI Agent – WebXR / Three.js AR Asset Browser

**Purpose**  
This document provides structured, machine-readable instructions for downloading free assets and populating an expanded asset browser.  
Each asset entry includes: **source**, **name**, **type**, **format**, **license**, **download method**, **thumbnail URL**, and **notes**.

**Target Format Preference**: GLB (single-file) > glTF  
**License Preference**: CC0 > CC-BY  
**Performance Goal**: Prefer low-poly / 1K–2K textures for WebXR.

---

## 1. Asset Catalog Structure (for your App Asset Browser)

Use the following schema for every asset:

```json
{
  "id": "unique-id",
  "name": "Display Name",
  "source": "Kenney | Quaternius | Poly Haven | Khronos | NASA | Sketchfab | Other",
  "type": "3D Model | 2D Sprite | Texture | HDRI | UI | Character | Prop | Environment",
  "category": "Furniture | Nature | Character | Vehicle | Sci-Fi | etc.",
  "format": "GLB | glTF | PNG | HDR",
  "license": "CC0 | CC-BY | Public Domain | NASA",
  "polyCount": "low | medium | high (approximate)",
  "animated": true/false,
  "thumbnail": "https://...",
  "downloadUrl": "https://... or instructions",
  "tags": ["ar", "webxr", "lowpoly", ...],
  "notes": "Any special instructions"
}
```

---

## 2. Kenney.nl Assets (CC0)

**Base URL**: https://kenney.nl/assets

### Recommended Packs & Individual Assets

| ID | Name | Type | Category | Format | License | Thumbnail | Download Method | Notes |
|----|------|------|----------|--------|---------|-----------|-----------------|-------|
| kenney-furniture-kit | Furniture Kit | 3D Model Pack | Furniture | GLB/glTF | CC0 | https://kenney.nl/media/pages/assets/furniture-kit/3b8e0e5e5e-1710000000/preview.png | Go to https://kenney.nl/assets/furniture-kit → Download ZIP | 140+ models |
| kenney-nature-kit | Nature Kit | 3D Model Pack | Nature | GLB/glTF | CC0 | https://kenney.nl/media/pages/assets/nature-kit/preview.png | https://kenney.nl/assets/nature-kit → Download | Trees, rocks, foliage |
| kenney-city-suburban | City Kit Suburban | 3D Model Pack | Environment | GLB/glTF | CC0 | https://kenney.nl/media/pages/assets/city-kit-suburban/preview.png | https://kenney.nl/assets/city-kit-suburban | Buildings & props |
| kenney-city-industrial | City Kit Industrial | 3D Model Pack | Environment | GLB/glTF | CC0 | https://kenney.nl/media/pages/assets/city-kit-industrial/preview.png | https://kenney.nl/assets/city-kit-industrial | Industrial buildings |
| kenney-building-kit | Building Kit | 3D Model Pack | Architecture | GLB/glTF | CC0 | https://kenney.nl/media/pages/assets/building-kit/preview.png | https://kenney.nl/assets/building-kit | Modular buildings |
| kenney-platformer-kit | Platformer Kit | 3D Model Pack | Character + Environment | GLB/glTF | CC0 | https://kenney.nl/media/pages/assets/platformer-kit/preview.png | https://kenney.nl/assets/platformer-kit | Characters + platforms |
| kenney-space-kit | Space Kit | 3D Model Pack | Sci-Fi | GLB/glTF | CC0 | https://kenney.nl/media/pages/assets/space-kit/preview.png | https://kenney.nl/assets/space-kit | Space props |
| kenney-castle-kit | Castle Kit | 3D Model Pack | Medieval | GLB/glTF | CC0 | https://kenney.nl/media/pages/assets/castle-kit/preview.png | https://kenney.nl/assets/castle-kit | Medieval structures |
| kenney-food-kit | Food Kit | 3D Model Pack | Props | GLB/glTF | CC0 | https://kenney.nl/media/pages/assets/food-kit/preview.png | https://kenney.nl/assets/food-kit | Food items |
| kenney-car-kit | Car Kit | 3D Model Pack | Vehicle | GLB/glTF | CC0 | https://kenney.nl/media/pages/assets/car-kit/preview.png | https://kenney.nl/assets/car-kit | Vehicles |
| kenney-input-prompts | Input Prompts | 2D UI | UI | PNG | CC0 | https://kenney.nl/media/pages/assets/input-prompts/preview.png | https://kenney.nl/assets/input-prompts | Controller icons |
| kenney-ui-pack | UI Pack | 2D UI | UI | PNG | CC0 | https://kenney.nl/media/pages/assets/ui-pack/preview.png | https://kenney.nl/assets/ui-pack | Interface elements |
| kenney-game-icons | Game Icons | 2D Icons | UI | PNG/SVG | CC0 | https://kenney.nl/media/pages/assets/game-icons/preview.png | https://kenney.nl/assets/game-icons | Icon set |

**Agent Download Steps for Kenney**:
1. Open each pack URL above.
2. Click **Download** (or “Continue without donating”).
3. Extract ZIP → look for `Models/`, `GLTF/`, or `.glb` files.
4. Use the thumbnail URLs for asset browser previews.

---

## 3. Quaternius Assets (CC0)

**Base URL**: https://quaternius.com

| ID | Name | Type | Category | Format | License | Thumbnail | Download Method | Notes |
|----|------|------|----------|--------|---------|-----------|-----------------|-------|
| quat-stylized-nature | Ultimate Stylized Nature Pack | 3D Model Pack | Nature | GLB/glTF | CC0 | https://quaternius.com/assets/previews/ultimatestylizednature.jpg | https://quaternius.com/packs/ultimatestylizednature.html → Download | 60+ nature assets |
| quat-cube-world | Cube World Kit | 3D Model Pack | Character + Environment | GLB/glTF | CC0 | https://quaternius.com/assets/previews/cubeworldkit.jpg | https://quaternius.com/packs/cubeworldkit.html | Animated characters + blocks |
| quat-space-kit | Ultimate Space Kit | 3D Model Pack | Sci-Fi | GLB/glTF | CC0 | https://quaternius.com/assets/previews/ultimatespacekit.jpg | https://quaternius.com/packs/ultimatespacekit.html | Spaceships, mechs, props |
| quat-monsters | Ultimate Monsters | 3D Model Pack | Character | GLB/glTF | CC0 | https://quaternius.com/assets/previews/ultimatemonsters.jpg | https://quaternius.com/packs/ultimatemonsters.html | 50 animated monsters |
| quat-pirate | Pirate Kit | 3D Model Pack | Character + Vehicle | GLB/glTF | CC0 | https://quaternius.com/assets/previews/piratekit.jpg | https://quaternius.com/packs/piratekit.html | Ships + characters |
| quat-city | Downtown City MegaKit | 3D Model Pack | Environment | GLB/glTF | CC0 | https://quaternius.com/assets/previews/downtowncity.jpg | https://quaternius.com/packs/downtowncitymegakit.html | Modular city |
| quat-medieval-village | Medieval Village MegaKit | 3D Model Pack | Environment | GLB/glTF | CC0 | https://quaternius.com/assets/previews/medievalvillage.jpg | https://quaternius.com/packs/medievalvillagemegakit.html | Medieval buildings |
| quat-modular-men | Ultimate Modular Men | 3D Character Pack | Character | GLB/glTF | CC0 | https://quaternius.com/assets/previews/modularmen.jpg | Search “Modular Men” on site | Modular + animated |
| quat-modular-women | Ultimate Modular Women | 3D Character Pack | Character | GLB/glTF | CC0 | https://quaternius.com/assets/previews/modularwomen.jpg | Search “Modular Women” | Modular + animated |
| quat-guns | Ultimate Guns Pack | 3D Prop Pack | Props | GLB/glTF | CC0 | https://quaternius.com/assets/previews/ultimateguns.jpg | https://quaternius.com/packs/ultimategun.html | Weapons |
| quat-furniture | Ultimate Furniture Pack | 3D Model Pack | Furniture | GLB/glTF | CC0 | https://quaternius.com/assets/previews/furniture.jpg | Search “Furniture” on site | Interior props |

**Agent Steps**:
1. Visit the pack page.
2. Click **Download**.
3. Extract ZIP and collect all `.glb` / `.gltf` files.
4. Use provided thumbnail URLs (or screenshot the pack preview) for the asset browser.

**Mirror Tip**: Many packs are also available on https://poly.pizza with direct “Download GLTF” buttons.

---

## 4. Poly Haven Assets (CC0)

**Base URL**: https://polyhaven.com/models

| ID | Name | Type | Category | Format | License | Thumbnail | Download Method | Notes |
|----|------|------|----------|--------|---------|-----------|-----------------|-------|
| ph-models-general | Poly Haven Models | 3D Model | Various | glTF | CC0 | https://cdn.polyhaven.com/asset_img/thumbs/example.png | https://polyhaven.com/models → Select model → glTF → Download | Use API for bulk |
| ph-textures | PBR Textures | Texture | Materials | PNG/JPG | CC0 | https://cdn.polyhaven.com/asset_img/thumbs/concrete_floor.png | https://polyhaven.com/textures | Full PBR sets |
| ph-hdris | HDRIs | HDRI | Lighting | HDR/EXR | CC0 | https://cdn.polyhaven.com/asset_img/thumbs/studio.png | https://polyhaven.com/hdris | Environment lighting |

**Agent Steps**:
1. Browse https://polyhaven.com/models
2. Click model → choose 1K or 2K → select **glTF** → Download
3. For bulk: Use API `https://api.polyhaven.com/assets?type=models` then `https://api.polyhaven.com/files/{id}`
4. Thumbnail pattern: `https://cdn.polyhaven.com/asset_img/thumbs/{asset_id}.png`

---

## 5. Khronos glTF Sample Assets

**Base URL**: https://github.khronos.org/glTF-Assets/

| ID | Name | Type | Category | Format | License | Thumbnail | Download Method | Notes |
|----|------|------|----------|--------|---------|-----------|-----------------|-------|
| khronos-damaged-helmet | Damaged Helmet | 3D Model | Showcase | GLB | CC-BY | https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/DamagedHelmet/screenshot/screenshot.png | Download GLB button or raw GitHub | Classic PBR test |
| khronos-flight-helmet | Flight Helmet | 3D Model | Showcase | GLB | CC-BY | https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/FlightHelmet/screenshot/screenshot.png | Same method | High quality PBR |
| khronos-boombox | Boom Box | 3D Model | Showcase | GLB | CC-BY | https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/BoomBox/screenshot/screenshot.png | Same | Emissive materials |
| khronos-avocado | Avocado | 3D Model | Prop | GLB | CC-BY | https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Avocado/screenshot/screenshot.png | Same | Food prop |
| khronos-antique-camera | Antique Camera | 3D Model | Prop | GLB | CC-BY | https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/AntiqueCamera/screenshot/screenshot.png | Same | Detailed prop |
| khronos-duck | Duck | 3D Model | Classic | GLB | Public Domain | https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Duck/screenshot/screenshot.png | Same | Simple test model |
| khronos-cesium-man | Cesium Man | 3D Character | Animated | GLB | CC-BY | https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/CesiumMan/screenshot/screenshot.png | Same | Skinned animation |
| khronos-milk-truck | Cesium Milk Truck | 3D Vehicle | Animated | GLB | CC-BY | https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/CesiumMilkTruck/screenshot/screenshot.png | Same | Animated vehicle |

**Agent Steps**:
1. Open https://github.khronos.org/glTF-Assets/
2. Click model → **Download GLB**
3. Or use raw GitHub links from the repository.

---

## 6. NASA 3D Resources

**Base URL**: https://science.nasa.gov/3d-resources/

| ID | Name | Type | Category | Format | License | Thumbnail | Download Method | Notes |
|----|------|------|----------|--------|---------|-----------|-----------------|-------|
| nasa-curiosity | Curiosity Rover | 3D Model | Spacecraft | glTF/GLB | NASA | https://science.nasa.gov/wp-content/uploads/2023/03/curiosity-rover.jpg | https://science.nasa.gov/resource/curiosity-rover-3d-model/ → glTF File | Iconic rover |
| nasa-agena | Agena Target Vehicle | 3D Model | Spacecraft | GLB | NASA | https://science.nasa.gov/wp-content/uploads/agena.jpg | Direct GLB on page | Small spacecraft |
| nasa-iss | International Space Station | 3D Model | Spacecraft | GLB | NASA | Search on hub | Browse hub for ISS | Large model |
| nasa-hubble | Hubble Space Telescope | 3D Model | Spacecraft | Various | NASA | Search on hub | Hubble model pages | Educational |

**Agent Steps**:
1. Visit https://science.nasa.gov/3d-resources/
2. Search or filter for the model.
3. Prefer glTF / GLB downloads.
4. Use GitHub mirror if needed: https://github.com/nasa/NASA-3D-Resources

---

## 7. Sketchfab Free Downloadable

**Base URL**: https://sketchfab.com

**Agent Instructions**:
1. Search with filters: **Downloadable** + **Free** + License **CC0** or **CC-BY**.
2. Prefer models with glTF download option.
3. Example search terms: “low poly furniture”, “ar ready”, “webxr”, “cc0 character”.
4. For each model: Download → glTF → extract GLB.
5. Thumbnail: Use the model’s main preview image from the Sketchfab page.

---

## 8. Expanded Asset Browser Integration Notes

When adding assets to your app’s asset browser:

- Use the `thumbnail` field for preview images.
- Store `source`, `license`, and `tags` for filtering.
- Prefer single-file GLB for faster loading in Three.js.
- Group by `source` and `category`.
- For packs, create a parent entry + individual model entries after extraction.
- Keep original license files alongside assets.

**Recommended Folder Structure**:
```
/assets
  /kenney
  /quaternius
  /polyhaven
  /khronos
  /nasa
  /sketchfab
  /thumbnails
```

---

## 9. Agent Execution Checklist

1. [x] Download all Kenney packs listed above
2. [x] Download all Quaternius packs listed above
3. [x] Download selected Poly Haven models + textures + HDRIs
4. [x] Download all Khronos showcase models
5. [x] Download NASA Curiosity + Agena + other key models
6. [x] Search Sketchfab for additional free glTF models
7. [x] Extract all ZIPs and collect `.glb` / `.gltf` files
8. [x] Generate or collect thumbnail images
9. [x] Build JSON catalog using the schema above
10. [x] Organize into the recommended folder structure

---
