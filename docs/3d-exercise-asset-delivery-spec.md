# FitPlan — 3D Exercise Asset Delivery Specification

**Document Status:** `ACTIVE SPECIFICATION — NO PRODUCTION 3D FILES DELIVERED YET`
**Registry Status:** `EXTERNAL_3D_ASSET_REGISTRY` is intentionally empty (`{}`).
**Current Media State:** 24 pairs (48 files) of static 2-frame JPG placeholders in `/public/assets/exercises/` — **NOT** genuine 3D animations.

---

## 1. Viewer Capabilities & Supported Formats

The FitPlan real 3D viewer (`src/components/workout3d/ThreeExerciseViewer.tsx` wired through `src/components/workout3d/ExerciseMediaStage.tsx` and `src/components/Workout3DModal.tsx`) supports:

| Format | Loader / Element | Status in Codebase |
|---|---|---|
| `.glb` (glTF Binary — **preferred**) | Three.js `GLTFLoader` | Implemented & ready for validated assets |
| `.gltf` (glTF JSON + external bins/textures) | Three.js `GLTFLoader` | Implemented & ready for validated assets |
| `.fbx` (Autodesk FBX) | Three.js `FBXLoader` | Implemented & ready for validated assets |
| `.mp4` (H.264, silent, looping) | HTML5 `<video muted loop playsInline>` | Implemented as video fallback |
| `.webm` (VP9/VP8, silent, looping) | HTML5 `<video muted loop playsInline>` | Implemented as video fallback |
| `placeholder_2frame_jpg` | Existing 2-frame JPG switcher | Active fallback only (honestly labeled temporary) |

**Viewer Runtime Features:**
- WebGL renderer with ACES Filmic tone mapping, sRGB color space, `RoomEnvironment` PMREM reflections, 3-point warm/cool lighting, studio ground plane, contact shadow, and subtle `GridHelper`.
- Interactive `OrbitControls` with damping and camera reset control (`Dib u eeg`).
- Automatic `Box3` normalization (~1.72m human scale) and bottom-center grounding at `y = 0`.
- `AnimationMixer` playback with `LoopRepeat`, explicit `animationClipName` selection, pause/resume, and playback speed scaling (`0.6x`, `1.0x`, `1.5x`).
- `ResizeObserver` responsive resizing.
- Loading indicator, error state with automatic fallback to 2-frame JPG placeholder + retry button.
- Full GPU resource disposal (geometries, materials, textures, animation mixer, `envTarget`, controls, renderer, resize observer).

---

## 2. Mandatory Trainer Appearance & Modesty Standards

Every delivered asset **must** pass modesty and cultural compliance review before `validationStatus` may be changed to `'validated'`.

### 2.1 Male Trainer (`male_modest`)
- Modest athletic clothing covering torso and legs fully.
- Full-body sportswear (long-sleeve or modest athletic top + full-length athletic trousers).
- No bare chest, no revealing compression/tight anatomical display.
- **Muscle Highlighting:** Red overlay **ONLY ON THE CLOTHING** via named overlay meshes. No exposed skin anatomy or internal muscle meshes.

### 2.2 Female Trainer (`female_hijab_modest`)
- **Hijab** fully covering hair and neck throughout all motion frames (no clipping or exposure during bending, jumping, or floor exercises).
- **Loose long-sleeve top** covering arms and torso without tight body-contouring geometry.
- **Full-length trousers** covering legs completely through full range of motion (squat, lunge, bridge, cat-cow, etc.).
- **No tight or revealing clothing.**
- **Muscle Highlighting:** Red overlay **ONLY ON THE CLOTHING** via named overlay meshes. No exposed skin anatomy or internal muscle meshes.

### 2.3 Audio & Embedded Content Rules
- **Silent (`silent: true`)** — strip all audio tracks from MP4/WebM and omit audio nodes from 3D scenes.
- **No narration (`noNarration: true`)** — no voiceover.
- **No embedded text (`noEmbeddedText: true`)** — no burned-in labels, titles, or watermarks inside models or video frames.
- Anatomically plausible, controlled exercise mechanics suitable for instruction.

---

## 3. Rig, Skeleton & Clothing Overlay Technical Contract

### 3.1 Preferred Format & File Budgets
- **Preferred format:** Binary `.glb` with embedded PBR textures (Draco or Meshopt optional — if compression is used, loader decoder configuration must be added & verified before marking ready).
- **Target height:** ~1.72 m (`+Y` up, `+Z` forward, feet grounded at `y = 0`).
- **Recommended triangle count:** 15,000–45,000 tris per character model.
- **Textures:** `1024×1024` or `2048×2048` PBR (baseColor, roughness, normal) in sRGB/linear as appropriate.
- **Target file size:** ≤ 5 MB per self-contained `.glb` (or smaller if animations share a rig).
- **Frame rate:** 30 fps seamless loop (`start pose === end pose`).

### 3.2 Red Clothing Muscle Overlay Mesh Naming
The viewer applies red emissive highlighting (`0xb91c1c`, intensity `0.55`) **exclusively** to meshes whose lowercase name contains `overlay` or `muscle_highlight` AND matches a target `MuscleGroupKey`:

| `MuscleGroupKey` | Example Clothing Overlay Mesh Name |
|---|---|
| `chest` | `clothing_overlay_chest` |
| `back` | `clothing_overlay_back` |
| `shoulders` | `clothing_overlay_shoulders` |
| `arms` | `clothing_overlay_arms` |
| `core` | `clothing_overlay_core` |
| `quads` | `clothing_overlay_quads` |
| `glutes` | `clothing_overlay_glutes` |
| `calves` | `clothing_overlay_calves` |
| `legs` | `clothing_overlay_legs` |

### 3.3 Shared Rig & Retargeting Compatibility Rules
- Male and female trainer rigs **may** share a standardized humanoid skeleton (e.g., Mixamo-compatible or custom named bone hierarchy) to allow retargeting the same 24 exercise animation clips onto both characters.
- **Do NOT assume compatibility without visual validation.** Each retargeted clip on `female_hijab_modest` must be inspected specifically for:
  - Hijab & neck coverage at extreme neck/shoulder angles.
  - Loose top & trouser cloth clipping/interpenetration.
  - Foot grounding / sliding on `y = 0`.
  - Joint twists on shoulders, elbows, hips, and knees.
- Record the verified skeleton/rig identifier in `rigStandard` (e.g., `"fitplan-humanoid-v1"`).

---

## 4. Complete 24-Exercise Asset Manifest (48 Slots)

Suggested production storage path: `/public/assets/3d/{trainerType}/{poseKey}.{ext}` (e.g., `/public/assets/3d/male_modest/squat.glb`).

| # | `poseKey` | Male Slot Path (`male_modest`) | Female Slot Path (`female_hijab_modest`) | Expected Clip Name | Default `targetMuscleGroups` | Registry Status |
|---|---|---|---|---|---|---|
| 1 | `pushup` | `/assets/3d/male_modest/pushup.glb` | `/assets/3d/female_hijab_modest/pushup.glb` | `pushup_loop` | `chest, shoulders, arms, core` | `missing` |
| 2 | `chestpress` | `/assets/3d/male_modest/chestpress.glb` | `/assets/3d/female_hijab_modest/chestpress.glb` | `chestpress_loop` | `chest, shoulders, arms` | `missing` |
| 3 | `shoulderpress` | `/assets/3d/male_modest/shoulderpress.glb` | `/assets/3d/female_hijab_modest/shoulderpress.glb` | `shoulderpress_loop` | `shoulders, arms, core` | `missing` |
| 4 | `dip` | `/assets/3d/male_modest/dip.glb` | `/assets/3d/female_hijab_modest/dip.glb` | `dip_loop` | `arms, chest, shoulders` | `missing` |
| 5 | `pulldown` | `/assets/3d/male_modest/pulldown.glb` | `/assets/3d/female_hijab_modest/pulldown.glb` | `pulldown_loop` | `back, arms` | `missing` |
| 6 | `row` | `/assets/3d/male_modest/row.glb` | `/assets/3d/female_hijab_modest/row.glb` | `row_loop` | `back, arms, shoulders` | `missing` |
| 7 | `curl` | `/assets/3d/male_modest/curl.glb` | `/assets/3d/female_hijab_modest/curl.glb` | `curl_loop` | `arms` | `missing` |
| 8 | `lateral` | `/assets/3d/male_modest/lateral.glb` | `/assets/3d/female_hijab_modest/lateral.glb` | `lateral_loop` | `shoulders` | `missing` |
| 9 | `squat` | `/assets/3d/male_modest/squat.glb` | `/assets/3d/female_hijab_modest/squat.glb` | `squat_loop` | `quads, glutes, legs, core` | `missing` |
| 10 | `legpress` | `/assets/3d/male_modest/legpress.glb` | `/assets/3d/female_hijab_modest/legpress.glb` | `legpress_loop` | `quads, glutes, legs` | `missing` |
| 11 | `lunge` | `/assets/3d/male_modest/lunge.glb` | `/assets/3d/female_hijab_modest/lunge.glb` | `lunge_loop` | `quads, glutes, legs, core` | `missing` |
| 12 | `hinge` | `/assets/3d/male_modest/hinge.glb` | `/assets/3d/female_hijab_modest/hinge.glb` | `hinge_loop` | `glutes, back, legs` | `missing` |
| 13 | `calfraise` | `/assets/3d/male_modest/calfraise.glb` | `/assets/3d/female_hijab_modest/calfraise.glb` | `calfraise_loop` | `calves, legs` | `missing` |
| 14 | `plank` | `/assets/3d/male_modest/plank.glb` | `/assets/3d/female_hijab_modest/plank.glb` | `plank_loop` | `core, shoulders` | `missing` |
| 15 | `bridge` | `/assets/3d/male_modest/bridge.glb` | `/assets/3d/female_hijab_modest/bridge.glb` | `bridge_loop` | `glutes, back, core` | `missing` |
| 16 | `birddog` | `/assets/3d/male_modest/birddog.glb` | `/assets/3d/female_hijab_modest/birddog.glb` | `birddog_loop` | `core, back, glutes` | `missing` |
| 17 | `deadbug` | `/assets/3d/male_modest/deadbug.glb` | `/assets/3d/female_hijab_modest/deadbug.glb` | `deadbug_loop` | `core` | `missing` |
| 18 | `sidelying` | `/assets/3d/male_modest/sidelying.glb` | `/assets/3d/female_hijab_modest/sidelying.glb` | `sidelying_loop` | `glutes, legs` | `missing` |
| 19 | `bike` | `/assets/3d/male_modest/bike.glb` | `/assets/3d/female_hijab_modest/bike.glb` | `bike_loop` | `quads, calves, legs` | `missing` |
| 20 | `walk` | `/assets/3d/male_modest/walk.glb` | `/assets/3d/female_hijab_modest/walk.glb` | `walk_loop` | `legs, calves` | `missing` |
| 21 | `stretch` | `/assets/3d/male_modest/stretch.glb` | `/assets/3d/female_hijab_modest/stretch.glb` | `stretch_loop` | `back, legs, shoulders` | `missing` |
| 22 | `breathing` | `/assets/3d/male_modest/breathing.glb` | `/assets/3d/female_hijab_modest/breathing.glb` | `breathing_loop` | `core` | `missing` |
| 23 | `catcow` | `/assets/3d/male_modest/catcow.glb` | `/assets/3d/female_hijab_modest/catcow.glb` | `catcow_loop` | `back, core` | `missing` |
| 24 | `twist` | `/assets/3d/male_modest/twist.glb` | `/assets/3d/female_hijab_modest/twist.glb` | `twist_loop` | `core, back` | `missing` |

**Totals:** 24 pose keys × 2 trainer types = **48 slots**. Ready: **0**. Pending external assets: **48**.

---

## 5. Required Metadata Schema (`EXTERNAL_3D_ASSET_REGISTRY`)

Every entry added to `EXTERNAL_3D_ASSET_REGISTRY` in `src/components/workout3d/types.ts` is checked by `validateExternalAssetEntry()`. It will remain rejected (falling back to the 2-frame JPG placeholder) unless **all** requirements pass:

```ts
'squat:female_hijab_modest': {
  poseKey: 'squat',
  trainerType: 'female_hijab_modest',
  mediaType: 'glb', // 'glb' | 'gltf' | 'fbx' | 'video_mp4' | 'video_webm'
  url: '/assets/3d/female_hijab_modest/squat.glb', // non-image file
  animationClipName: 'squat_loop', // required for GLB/GLTF/FBX
  posterUrl: '/assets/exercises/squat.jpg',
  assetVersion: '1.0.0',
  targetMuscleGroups: ['quads', 'glutes', 'legs', 'core'],
  validationStatus: 'validated', // must be exactly 'validated'
  clothingRedHighlightVerified: true, // required for GLB/GLTF/FBX
  rigStandard: 'fitplan-humanoid-v1',
  license: {
    source: 'Studio Name / Contract Reference',
    licenseType: 'Commercial Exclusive / Work-for-Hire',
    ownerOrCreator: 'Legal Owner Name',
    commercialUseAllowed: true, // must be true
    attributionRequired: false,
    verifiedDate: 'YYYY-MM-DD',
  },
}
```

---

## 6. Pre-Approval Validation Checklist (Before Marking `validated`)

- [ ] Asset file loads cleanly via `GLTFLoader` or `FBXLoader` in FitPlan's `ThreeExerciseViewer` (desktop + mobile browsers).
- [ ] Correct scale (~1.72m) and grounded feet (`y = 0`) with zero floor clipping or floating.
- [ ] `animationClipName` exists and loops seamlessly without popping.
- [ ] Pause/resume and speed controls (`0.6x`, `1.0x`, `1.5x`) respond immediately.
- [ ] Modesty verified across 360° camera rotation (male full sportswear; female hijab covering hair & neck, loose long-sleeve top, full-length trousers).
- [ ] Red muscle highlight appears **only on clothing overlay meshes** (zero exposed skin/anatomy).
- [ ] Silent, no narration, no embedded text/watermarks.
- [ ] Signed commercial license/ownership metadata recorded.
- [ ] Exercise biomechanics reviewed by a qualified fitness/physiotherapy professional (status: `PENDING_REVIEW`).
