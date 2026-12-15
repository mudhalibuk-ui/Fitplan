import * as THREE from 'three';
import type { AthleteGender } from './types';

export interface AthleteTextureSet {
  skinMap: THREE.CanvasTexture;
  skinBump: THREE.CanvasTexture;
  faceMap: THREE.CanvasTexture;
  topMap: THREE.CanvasTexture;
  shortsMap: THREE.CanvasTexture;
  fabricBump: THREE.CanvasTexture;
  hairMap: THREE.CanvasTexture;
  hairBump: THREE.CanvasTexture;
  shoeMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

/** Deterministic PRNG so textures look crisp and consistent across reloads */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createSkinMaps(isFemale: boolean): {
  skinMap: THREE.CanvasTexture;
  skinBump: THREE.CanvasTexture;
} {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const rand = mulberry32(isFemale ? 1041 : 2083);

  // Warm natural skin base with subtle organic subsurface tonal variation
  if (ctx) {
    const baseHex = isFemale ? '#B87A56' : '#A96D4B';
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);

    // Soft mottled warm/cool skin tone variation (eliminates flat plastic look)
    for (let i = 0; i < 420; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 8 + rand() * 24;
      const warm = rand() > 0.45;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, warm ? 'rgba(195, 122, 82, 0.055)' : 'rgba(98, 56, 36, 0.045)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }

  // Fine skin micro-pore bump map
  if (bctx) {
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, size, size);
    const img = bctx.getImageData(0, 0, size, size);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = 122 + Math.floor(rand() * 14);
      d[i] = n;
      d[i + 1] = n;
      d[i + 2] = n;
      d[i + 3] = 255;
    }
    bctx.putImageData(img, 0, 0);
  }

  const skinMap = new THREE.CanvasTexture(c);
  skinMap.colorSpace = THREE.SRGBColorSpace;
  skinMap.wrapS = THREE.RepeatWrapping;
  skinMap.wrapT = THREE.RepeatWrapping;

  const skinBump = new THREE.CanvasTexture(bc);
  skinBump.wrapS = THREE.RepeatWrapping;
  skinBump.wrapT = THREE.RepeatWrapping;
  skinBump.repeat.set(3, 3);

  return { skinMap, skinBump };
}

/**
 * Generates a realistic 512x512 equirectangular human head/face texture
 * aligned with our sculpted head UV mapping:
 * - Front of face (+Z) is centered at u = 0.50
 * - Eyes sit around v = 0.51 (y = 250px from top)
 * - Nose tip around v = 0.42 (y = 296px)
 * - Lips around v = 0.32 (y = 348px)
 */
function createFaceMap(isFemale: boolean): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const [c, ctx] = makeCanvas(w, h);
  const rand = mulberry32(isFemale ? 7711 : 8821);

  if (ctx) {
    // Base warm skin gradient (slightly richer on forehead/cheeks, softer at neck)
    const skinGrad = ctx.createLinearGradient(0, 0, 0, h);
    skinGrad.addColorStop(0, isFemale ? '#AE714E' : '#9E6343');
    skinGrad.addColorStop(0.55, isFemale ? '#BA7D58' : '#AB6F4D');
    skinGrad.addColorStop(1, isFemale ? '#A86C4A' : '#995E3E');
    ctx.fillStyle = skinGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle organic skin mottling
    for (let i = 0; i < 600; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const r = 6 + rand() * 20;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, rand() > 0.5 ? 'rgba(210, 140, 102, 0.045)' : 'rgba(80, 44, 28, 0.04)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    const cx = w * 0.5;

    // Soft natural cheekbone warmth / blush (aligned to zygomatic arches)
    for (const side of [-1, 1]) {
      const chX = cx + side * 34;
      const chY = 272;
      const chG = ctx.createRadialGradient(chX, chY, 3, chX, chY, 24);
      chG.addColorStop(0, isFemale ? 'rgba(186, 92, 74, 0.22)' : 'rgba(165, 86, 62, 0.14)');
      chG.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = chG;
      ctx.fillRect(chX - 26, chY - 26, 52, 52);
    }

    // Subtle orbital eye socket shading (aligned to exact sculpted eye sockets: cx +/- 21.5, y=249)
    for (const side of [-1, 1]) {
      const ex = cx + side * 21.5;
      const ey = 249;
      const orbG = ctx.createRadialGradient(ex, ey, 2, ex, ey, 17);
      orbG.addColorStop(0, 'rgba(66, 36, 22, 0.20)');
      orbG.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = orbG;
      ctx.fillRect(ex - 20, ey - 20, 40, 40);
    }

    // Subtle nose bridge highlight & under-nose shadow
    const noseHl = ctx.createLinearGradient(cx, 244, cx, 286);
    noseHl.addColorStop(0, 'rgba(235, 180, 145, 0.16)');
    noseHl.addColorStop(1, 'rgba(235, 180, 145, 0.05)');
    ctx.fillStyle = noseHl;
    ctx.beginPath();
    ctx.ellipse(cx, 266, 4.5, 19, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft nostrils shadow (aligned to sculpted nose tip at y=287)
    ctx.fillStyle = 'rgba(52, 26, 16, 0.40)';
    ctx.beginPath();
    ctx.ellipse(cx - 5.2, 287, 3.0, 1.8, 0.2, 0, Math.PI * 2);
    ctx.ellipse(cx + 5.2, 287, 3.0, 1.8, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Realistic Human Eyes (properly proportioned to exact UV eye sockets)
    for (const side of [-1, 1]) {
      const ex = cx + side * 21.5;
      const ey = 249;

      // Upper eyelid crease
      ctx.strokeStyle = 'rgba(62, 32, 20, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ex - 10.5, ey - 3.5);
      ctx.quadraticCurveTo(ex, ey - 9.0, ex + 10.5, ey - 3.5);
      ctx.stroke();

      // Natural warm off-white sclera
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(ex - 10, ey);
      ctx.quadraticCurveTo(ex, ey - 6.2, ex + 10, ey);
      ctx.quadraticCurveTo(ex, ey + 5.0, ex - 10, ey);
      ctx.closePath();
      ctx.fillStyle = '#E5DCD4';
      ctx.fill();
      ctx.clip();

      // Soft upper-lid shadow across top of eye
      const eyeShade = ctx.createLinearGradient(ex, ey - 6, ex, ey + 3);
      eyeShade.addColorStop(0, 'rgba(40, 22, 16, 0.40)');
      eyeShade.addColorStop(0.55, 'rgba(40, 22, 16, 0.0)');
      ctx.fillStyle = eyeShade;
      ctx.fillRect(ex - 12, ey - 7, 24, 12);

      // Rich dark brown iris
      const irisGrad = ctx.createRadialGradient(ex, ey, 1.0, ex, ey, 4.8);
      irisGrad.addColorStop(0, '#1A0F0A');
      irisGrad.addColorStop(0.65, '#3A2116');
      irisGrad.addColorStop(1, '#1A0E09');
      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.arc(ex, ey - 0.3, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Pupil
      ctx.fillStyle = '#0B0706';
      ctx.beginPath();
      ctx.arc(ex, ey - 0.3, 2.1, 0, Math.PI * 2);
      ctx.fill();

      // Natural studio catchlight
      ctx.fillStyle = 'rgba(255, 250, 244, 0.85)';
      ctx.beginPath();
      ctx.arc(ex + 1.5, ey - 1.5, 0.95, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Upper & lower natural lash line
      ctx.strokeStyle = '#18110E';
      ctx.lineWidth = isFemale ? 2.1 : 1.7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - 10, ey + 0.3);
      ctx.quadraticCurveTo(ex, ey - 6.2, ex + 10, ey + 0.3);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(48, 28, 20, 0.42)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(ex - 8.5, ey + 0.6);
      ctx.quadraticCurveTo(ex, ey + 4.8, ex + 8.5, ey + 0.6);
      ctx.stroke();

      // Natural sculpted eyebrows
      ctx.strokeStyle = '#1B1412';
      ctx.lineWidth = isFemale ? 2.4 : 3.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - side * 10.5, ey - 11.0);
      ctx.quadraticCurveTo(ex + side * 1.5, ey - (isFemale ? 15.2 : 13.8), ex + side * 12.5, ey - 9.8);
      ctx.stroke();
    }

    // Realistic Natural Lips (aligned directly over sculpted lips at y=313)
    const mouthY = 313;
    ctx.fillStyle = isFemale ? '#8F4E45' : '#7C483C';
    ctx.beginPath();
    ctx.moveTo(cx - 15.5, mouthY + 0.6);
    ctx.quadraticCurveTo(cx - 6, mouthY - 5.2, cx, mouthY - 2.6);
    ctx.quadraticCurveTo(cx + 6, mouthY - 5.2, cx + 15.5, mouthY + 0.6);
    ctx.quadraticCurveTo(cx, mouthY + 2.0, cx - 15.5, mouthY + 0.6);
    ctx.fill();

    ctx.fillStyle = isFemale ? '#9E594E' : '#8A5245';
    ctx.beginPath();
    ctx.moveTo(cx - 14.5, mouthY + 0.6);
    ctx.quadraticCurveTo(cx, mouthY + 9.2, cx + 14.5, mouthY + 0.6);
    ctx.quadraticCurveTo(cx, mouthY + 2.0, cx - 14.5, mouthY + 0.6);
    ctx.fill();

    ctx.strokeStyle = 'rgba(44, 20, 15, 0.65)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(cx - 15.5, mouthY + 0.6);
    ctx.quadraticCurveTo(cx, mouthY + 2.2, cx + 15.5, mouthY + 0.6);
    ctx.stroke();

    ctx.fillStyle = 'rgba(235, 185, 165, 0.22)';
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + 4.4, 6.0, 1.7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Clean closely-trimmed athletic beard / fade stubble for male athlete
    if (!isFemale) {
      const beardG = ctx.createRadialGradient(cx, 332, 10, cx, 326, 52);
      beardG.addColorStop(0, 'rgba(22, 17, 15, 0.30)');
      beardG.addColorStop(0.65, 'rgba(22, 17, 15, 0.18)');
      beardG.addColorStop(1, 'rgba(22, 17, 15, 0.0)');
      ctx.fillStyle = beardG;
      ctx.beginPath();
      ctx.ellipse(cx, 330, 50, 34, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(20, 15, 13, 0.32)';
      for (let i = 0; i < 450; i++) {
        const ang = (rand() - 0.5) * Math.PI * 0.92;
        const dist = 12 + rand() * 38;
        const sx = cx + Math.sin(ang) * dist * 1.15;
        const sy = 307 + Math.cos(ang) * dist * 0.72;
        if (Math.abs(sx - cx) < 16 && sy > 304 && sy < 323) continue;
        ctx.fillRect(sx, sy, 1.1, 1.1);
      }
    }

    // Natural hairline fade across top & back of scalp
    const hairLine = ctx.createLinearGradient(0, 0, 0, 192);
    hairLine.addColorStop(0, '#141316');
    hairLine.addColorStop(0.60, '#1A181C');
    hairLine.addColorStop(0.84, 'rgba(24, 21, 24, 0.62)');
    hairLine.addColorStop(1, 'rgba(24, 21, 24, 0.0)');
    ctx.fillStyle = hairLine;
    ctx.fillRect(0, 0, w, 192);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAthleticFabricMaps(
  baseColor: string,
  heatherColor: string,
  accentHex: string,
  seed: number,
): { colorMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const rand = mulberry32(seed);

  if (ctx) {
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, size, size);

    // Performance Dri-FIT micro-heather horizontal knit weave
    for (let y = 0; y < size; y += 2) {
      for (let x = 0; x < size; x += 4) {
        if (rand() > 0.55) {
          ctx.fillStyle = heatherColor;
          ctx.globalAlpha = 0.16 + rand() * 0.14;
          ctx.fillRect(x, y, 3, 1.5);
        }
      }
    }
    ctx.globalAlpha = 1.0;

    // Subtle athletic side seam stitch line
    ctx.strokeStyle = accentHex;
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(size * 0.25, 0);
    ctx.lineTo(size * 0.25, size);
    ctx.moveTo(size * 0.75, 0);
    ctx.lineTo(size * 0.75, size);
    ctx.stroke();
    ctx.globalAlpha = 1.0;
  }

  if (bctx) {
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 2) {
      bctx.fillStyle = y % 4 === 0 ? '#969696' : '#6e6e6e';
      bctx.fillRect(0, y, size, 1);
    }
    for (let x = 0; x < size; x += 3) {
      bctx.fillStyle = 'rgba(255,255,255,0.08)';
      bctx.fillRect(x, 0, 1, size);
    }
  }

  const colorMap = new THREE.CanvasTexture(c);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.repeat.set(2, 2);

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 4);

  return { colorMap, bumpMap };
}

function createHairMaps(): { hairMap: THREE.CanvasTexture; hairBump: THREE.CanvasTexture } {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const rand = mulberry32(4419);

  if (ctx && bctx) {
    ctx.fillStyle = '#151418';
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#707070';
    bctx.fillRect(0, 0, size, size);

    // Fine directional hair strands
    for (let i = 0; i < 900; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const len = 18 + rand() * 36;
      const shade = Math.floor(24 + rand() * 34);
      ctx.strokeStyle = `rgb(${shade}, ${shade - 2}, ${shade + 2})`;
      ctx.lineWidth = 0.8 + rand() * 1.1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 3, y + len);
      ctx.stroke();

      const bShade = Math.floor(95 + rand() * 90);
      bctx.strokeStyle = `rgb(${bShade},${bShade},${bShade})`;
      bctx.lineWidth = 1;
      bctx.beginPath();
      bctx.moveTo(x, y);
      bctx.lineTo(x + (rand() - 0.5) * 3, y + len);
      bctx.stroke();
    }
  }

  const hairMap = new THREE.CanvasTexture(c);
  hairMap.colorSpace = THREE.SRGBColorSpace;
  hairMap.wrapS = THREE.RepeatWrapping;
  hairMap.wrapT = THREE.RepeatWrapping;

  const hairBump = new THREE.CanvasTexture(bc);
  hairBump.wrapS = THREE.RepeatWrapping;
  hairBump.wrapT = THREE.RepeatWrapping;

  return { hairMap, hairBump };
}

function createShoeTexture(): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  if (ctx) {
    ctx.fillStyle = '#253142';
    ctx.fillRect(0, 0, size, size);
    // Breathable mesh knit dots
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let y = 4; y < size; y += 8) {
      for (let x = 4; x < size; x += 8) {
        ctx.fillRect(x, y, 3, 2);
      }
    }
    // Crisp athletic teal accent stripe
    ctx.fillStyle = '#14B8A6';
    ctx.fillRect(0, size * 0.72, size, 12);
    // Crisscross laces motif
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 4;
    for (let i = 0; i < 4; i++) {
      const y = 36 + i * 24;
      ctx.beginPath();
      ctx.moveTo(96, y);
      ctx.lineTo(160, y + 14);
      ctx.moveTo(160, y);
      ctx.lineTo(96, y + 14);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createAthleteTextureSet(gender: AthleteGender): AthleteTextureSet {
  const isFemale = gender === 'dumar';
  const { skinMap, skinBump } = createSkinMaps(isFemale);
  const faceMap = createFaceMap(isFemale);
  const topFab = createAthleticFabricMaps(
    isFemale ? '#0F6B64' : '#263445',
    isFemale ? '#34D399' : '#64748B',
    '#14B8A6',
    isFemale ? 3101 : 3202,
  );
  const shortsFab = createAthleticFabricMaps(
    '#1A2330',
    '#475569',
    '#14B8A6',
    5103,
  );
  const { hairMap, hairBump } = createHairMaps();
  const shoeMap = createShoeTexture();

  // Share topFab bump & dispose shortsFab bump cleanly
  shortsFab.bumpMap.dispose();

  const dispose = () => {
    skinMap.dispose();
    skinBump.dispose();
    faceMap.dispose();
    topFab.colorMap.dispose();
    topFab.bumpMap.dispose();
    shortsFab.colorMap.dispose();
    hairMap.dispose();
    hairBump.dispose();
    shoeMap.dispose();
  };

  return {
    skinMap,
    skinBump,
    faceMap,
    topMap: topFab.colorMap,
    shortsMap: shortsFab.colorMap,
    fabricBump: topFab.bumpMap,
    hairMap,
    hairBump,
    shoeMap,
    dispose,
  };
}
