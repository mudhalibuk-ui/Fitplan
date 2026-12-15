import * as THREE from 'three';
import type { MuscleGroupKey } from './types';

export interface LoftRing {
  /** Center position in root rest-pose coordinates */
  cx: number;
  cy: number;
  cz: number;
  /** Half-width (X) and half-depth (Z) */
  rx: number;
  rz: number;
  /** Optional anatomical contour modulation fn(angleRad) -> [dxMul, dzMul] */
  shapeFn?: (theta: number) => [number, number];
  /** Up to 2 bone indices and weights summing to 1.0 */
  b0: number;
  w0: number;
  b1?: number;
  w1?: number;
  /** Muscle zone tag for the strip starting at this ring */
  muscleZone: MuscleGroupKey | 'none';
}

export const MUSCLE_ZONE_ORDER: Array<MuscleGroupKey | 'none'> = [
  'none',
  'glutes',
  'core',
  'chest',
  'back',
  'shoulders',
  'arms',
  'quads',
  'calves',
];

export function zoneToMaterialIndex(zone: MuscleGroupKey | 'none'): number {
  const idx = MUSCLE_ZONE_ORDER.indexOf(zone);
  return idx >= 0 ? idx : 0;
}

/**
 * Builds a continuous, smoothly weighted SkinnedMesh BufferGeometry from an ordered
 * stack of anatomical cross-section rings. Assigns material groups by anatomical muscle zone
 * (with automatic front/back split on chest vs back!) so the single seamless body mesh can
 * illuminate exact active muscles without any mannequin seams!
 */
export function buildSkinnedLoftGeometry(
  rings: LoftRing[],
  radialSegments = 28,
  splitFrontBackChest = false,
  capStart = false,
  capEnd = false,
): THREE.BufferGeometry {
  const ringVerts = radialSegments + 1;
  const numRings = rings.length;
  const totalVerts = numRings * ringVerts + (capStart ? 1 : 0) + (capEnd ? 1 : 0);

  const positions = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const skinIndices = new Uint16Array(totalVerts * 4);
  const skinWeights = new Float32Array(totalVerts * 4);

  for (let r = 0; r < numRings; r++) {
    const ring = rings[r];
    const vCoord = r / Math.max(1, numRings - 1);
    const b0 = ring.b0;
    const w0 = ring.w0;
    const b1 = ring.b1 ?? ring.b0;
    const w1 = ring.w1 ?? 1 - w0;
    const wSum = w0 + w1 || 1;

    for (let s = 0; s <= radialSegments; s++) {
      const uCoord = s / radialSegments;
      // theta = 0 at +X, PI/2 at +Z (front), PI at -X, 3PI/2 at -Z (back)
      const theta = uCoord * Math.PI * 2;
      let cosT = Math.cos(theta);
      let sinT = Math.sin(theta);

      if (ring.shapeFn) {
        const [mx, mz] = ring.shapeFn(theta);
        cosT *= mx;
        sinT *= mz;
      }

      const vi = r * ringVerts + s;
      positions[vi * 3] = ring.cx + cosT * ring.rx;
      positions[vi * 3 + 1] = ring.cy;
      positions[vi * 3 + 2] = ring.cz + sinT * ring.rz;

      uvs[vi * 2] = uCoord;
      uvs[vi * 2 + 1] = vCoord;

      skinIndices[vi * 4] = b0;
      skinIndices[vi * 4 + 1] = b1;
      skinIndices[vi * 4 + 2] = 0;
      skinIndices[vi * 4 + 3] = 0;

      skinWeights[vi * 4] = w0 / wSum;
      skinWeights[vi * 4 + 1] = w1 / wSum;
      skinWeights[vi * 4 + 2] = 0;
      skinWeights[vi * 4 + 3] = 0;
    }
  }

  let capStartIdx = -1;
  let capEndIdx = -1;
  let nextVert = numRings * ringVerts;

  if (capStart) {
    capStartIdx = nextVert++;
    const r0 = rings[0];
    positions[capStartIdx * 3] = r0.cx;
    positions[capStartIdx * 3 + 1] = r0.cy;
    positions[capStartIdx * 3 + 2] = r0.cz;
    uvs[capStartIdx * 2] = 0.5;
    uvs[capStartIdx * 2 + 1] = 0;
    skinIndices[capStartIdx * 4] = r0.b0;
    skinWeights[capStartIdx * 4] = 1;
  }

  if (capEnd) {
    capEndIdx = nextVert++;
    const rN = rings[numRings - 1];
    positions[capEndIdx * 3] = rN.cx;
    positions[capEndIdx * 3 + 1] = rN.cy;
    positions[capEndIdx * 3 + 2] = rN.cz;
    uvs[capEndIdx * 2] = 0.5;
    uvs[capEndIdx * 2 + 1] = 1;
    skinIndices[capEndIdx * 4] = rN.b0;
    skinWeights[capEndIdx * 4] = 1;
  }

  // Bucket triangles by material index so we produce clean minimal draw groups
  const buckets: number[][] = MUSCLE_ZONE_ORDER.map(() => []);

  const cyAsc = rings[numRings - 1].cy >= rings[0].cy;

  for (let r = 0; r < numRings - 1; r++) {
    const baseZone = rings[r].muscleZone;
    for (let s = 0; s < radialSegments; s++) {
      const a = r * ringVerts + s;
      const b = r * ringVerts + s + 1;
      const c = (r + 1) * ringVerts + s;
      const d = (r + 1) * ringVerts + s + 1;

      let zone: MuscleGroupKey | 'none' = baseZone;
      if (splitFrontBackChest && (baseZone === 'chest' || baseZone === 'core')) {
        const midTheta = ((s + 0.5) / radialSegments) * Math.PI * 2;
        const sinMid = Math.sin(midTheta);
        if (sinMid < -0.1) {
          zone = 'back';
        }
      }

      const mIdx = zoneToMaterialIndex(zone);
      if (cyAsc) {
        // Outward winding when ring Y increases (torso: pelvis -> neck)
        buckets[mIdx].push(a, c, b, b, c, d);
      } else {
        // Outward winding when ring Y decreases (arms/legs: hip -> ankle)
        buckets[mIdx].push(a, b, c, b, d, c);
      }
    }
  }

  if (capStart && capStartIdx >= 0) {
    const mIdx = zoneToMaterialIndex(rings[0].muscleZone);
    for (let s = 0; s < radialSegments; s++) {
      const a = s;
      const b = s + 1;
      if (cyAsc) {
        buckets[mIdx].push(capStartIdx, a, b);
      } else {
        buckets[mIdx].push(capStartIdx, b, a);
      }
    }
  }

  if (capEnd && capEndIdx >= 0) {
    const mIdx = zoneToMaterialIndex(rings[numRings - 1].muscleZone);
    const base = (numRings - 1) * ringVerts;
    for (let s = 0; s < radialSegments; s++) {
      const a = base + s;
      const b = base + s + 1;
      if (cyAsc) {
        buckets[mIdx].push(capEndIdx, b, a);
      } else {
        buckets[mIdx].push(capEndIdx, a, b);
      }
    }
  }

  const allIndices: number[] = [];
  const geo = new THREE.BufferGeometry();
  for (let mIdx = 0; mIdx < buckets.length; mIdx++) {
    const list = buckets[mIdx];
    if (list.length === 0) continue;
    const start = allIndices.length;
    for (let i = 0; i < list.length; i++) allIndices.push(list[i]);
    geo.addGroup(start, list.length, mIdx);
  }

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(allIndices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a realistically sculpted anatomical human head geometry from a high-res sphere
 * with genuine facial planes: brow ridge, recessed orbital sockets, cheekbones, sculpted
 * nasal bridge & tip, philtrum, lips, chin eminence, and tapered jawline.
 * Oriented so the face looks toward +Z and matches createFaceMap() UVs exactly!
 */
export function buildSculptedHumanHeadGeometry(isFemale: boolean): THREE.BufferGeometry {
  const segW = 48;
  const segH = 36;
  // Rotate sphere so u=0.5 faces directly +Z (default SphereGeometry has u=0.25 at +Z)
  const geo = new THREE.SphereGeometry(0.102, segW, segH);
  geo.rotateY(-Math.PI / 2);

  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);

    // Normalize unit direction before sculpting
    const len = v.length() || 1;
    const nx = v.x / len;
    const ny = v.y / len;
    const nz = v.z / len;

    // Cranial proportions: slightly narrower temples, elongated face height, fuller occiput
    let sx = isFemale ? 0.84 : 0.88;
    let sy = 1.14;
    let sz = 1.04;

    // Taper lower half smoothly into realistic human jawline & chin
    if (ny < -0.1) {
      const jawT = Math.min(1, (-ny - 0.1) / 0.85);
      sx *= 1.0 - jawT * (isFemale ? 0.34 : 0.25);
      // Slight chin forward projection
      if (nz > 0.25) {
        sz += jawT * 0.08 * nz;
      }
      // Subtle under-jaw tuck at back
      if (nz < -0.1) {
        sz *= 1.0 - jawT * 0.26;
      }
    }

    // Back of cranium (occiput) organic roundness
    if (nz < -0.2 && ny > -0.15) {
      sz += 0.06 * (-nz);
    }

    let x = nx * 0.102 * sx;
    let y = ny * 0.102 * sy;
    let z = nz * 0.102 * sz;

    // Front facial feature sculpting (nz > 0.35)
    if (nz > 0.35) {
      const frontMask = Math.min(1, (nz - 0.35) / 0.45);
      const ax = Math.abs(nx);

      // 1. Subtle brow ridge (ny ~ 0.14..0.28)
      const browGauss = Math.exp(-Math.pow((ny - 0.20) / 0.10, 2)) * Math.exp(-Math.pow(ax / 0.48, 2));
      z += 0.0055 * (isFemale ? 0.65 : 1.0) * browGauss * frontMask;

      // 2. Recessed eye sockets (left & right around ax ~ 0.26, ny ~ 0.04)
      const eyeSocket =
        Math.exp(-Math.pow((ax - 0.25) / 0.13, 2)) *
        Math.exp(-Math.pow((ny - 0.04) / 0.11, 2));
      z -= 0.0095 * eyeSocket * frontMask;

      // 3. Sculpted cheekbones (zygomatic arches: ax ~ 0.42, ny ~ -0.10)
      const cheek =
        Math.exp(-Math.pow((ax - 0.42) / 0.18, 2)) *
        Math.exp(-Math.pow((ny + 0.10) / 0.15, 2));
      z += 0.0055 * cheek * frontMask;
      x += Math.sign(nx) * 0.003 * cheek * frontMask;

      // 4. Sculpted realistic nose (bridge from ny=0.10 down to tip at ny=-0.16)
      const noseWidth = 0.095 + Math.max(0, -ny) * 0.14;
      const noseLateral = Math.exp(-Math.pow(ax / noseWidth, 2));
      const noseVert =
        ny < 0.16 && ny > -0.24
          ? Math.exp(-Math.pow((ny + 0.11) / 0.14, 2))
          : 0;
      z += 0.0175 * (isFemale ? 0.86 : 1.0) * noseLateral * noseVert * frontMask;

      // 5. Sculpted upper & lower lips (ny ~ -0.34..-0.44, ax < 0.24)
      const lipWidth = Math.exp(-Math.pow(ax / 0.20, 2));
      const upperLip = Math.exp(-Math.pow((ny + 0.34) / 0.048, 2));
      const lowerLip = Math.exp(-Math.pow((ny + 0.43) / 0.052, 2));
      const mouthIndent = Math.exp(-Math.pow((ny + 0.385) / 0.022, 2));
      z += (0.0072 * upperLip + 0.0068 * lowerLip - 0.0045 * mouthIndent) * lipWidth * frontMask;

      // 6. Chin eminence (ny ~ -0.64)
      const chin =
        Math.exp(-Math.pow(ax / 0.22, 2)) *
        Math.exp(-Math.pow((ny + 0.62) / 0.14, 2));
      z += 0.0075 * chin * frontMask;
    }

    // Shift center upward so head pivot sits naturally at top of neck (y = 0)
    pos.setXYZ(i, x, y + 0.108, z);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a realistic sculpted human hand (palm + thumb + 4 softly tapered fingers)
 * instead of a rounded capsule stub.
 */
export function createSculptedHandGroup(
  side: 1 | -1,
  isFemale: boolean,
  skinMat: THREE.Material,
  geometries: THREE.BufferGeometry[],
): THREE.Group {
  const hand = new THREE.Group();
  const s = isFemale ? 0.88 : 1.0;

  // Sculpted palm
  const palmGeo = new THREE.BoxGeometry(0.026 * s, 0.072 * s, 0.064 * s, 2, 2, 2);
  // Softly round palm vertices
  const pPos = palmGeo.attributes.position;
  for (let i = 0; i < pPos.count; i++) {
    const px = pPos.getX(i);
    const py = pPos.getY(i);
    const pz = pPos.getZ(i);
    const edgeFactor = Math.abs(py) > 0.025 * s ? 0.86 : 1.0;
    pPos.setXYZ(i, px * edgeFactor, py, pz * edgeFactor);
  }
  palmGeo.computeVertexNormals();
  geometries.push(palmGeo);
  const palm = new THREE.Mesh(palmGeo, skinMat);
  palm.position.set(0, -0.038 * s, 0.004);
  palm.castShadow = true;
  hand.add(palm);

  // 4 fingers slightly curled in natural athletic relaxed grip
  const fingerLens = [0.056, 0.063, 0.059, 0.048];
  const fingerZs = [0.022, 0.008, -0.007, -0.021];
  for (let f = 0; f < 4; f++) {
    const fGeo = new THREE.CapsuleGeometry(0.0068 * s, fingerLens[f] * s * 0.55, 4, 8);
    geometries.push(fGeo);
    const finger = new THREE.Mesh(fGeo, skinMat);
    finger.position.set(
      -side * 0.004 * s,
      -0.076 * s - fingerLens[f] * s * 0.34,
      fingerZs[f] * s,
    );
    finger.rotation.z = -side * 0.14;
    finger.castShadow = true;
    hand.add(finger);
  }

  // Natural opposable thumb
  const thumbGeo = new THREE.CapsuleGeometry(0.0082 * s, 0.032 * s, 4, 8);
  geometries.push(thumbGeo);
  const thumb = new THREE.Mesh(thumbGeo, skinMat);
  thumb.position.set(-side * 0.011 * s, -0.044 * s, 0.034 * s);
  thumb.rotation.set(0.45, 0, -side * 0.35);
  thumb.castShadow = true;
  hand.add(thumb);

  return hand;
}

/**
 * Builds a sleek, modern sculpted athletic training sneaker (contoured EVA midsole,
 * breathable knit upper, curved toe box, padded collar, rubber outsole).
 */
export function createRealisticSneaker(
  side: 1 | -1,
  isFemale: boolean,
  upperMat: THREE.Material,
  soleMat: THREE.Material,
  rubberOutsoleMat: THREE.Material,
  accentMat: THREE.Material,
  geometries: THREE.BufferGeometry[],
): THREE.Group {
  const shoe = new THREE.Group();
  const s = isFemale ? 0.91 : 1.0;

  // Sculpted knit upper (organic forefoot-to-heel profile)
  const upperGeo = new THREE.CapsuleGeometry(0.043 * s, 0.145 * s, 10, 18);
  upperGeo.rotateX(Math.PI / 2);
  upperGeo.scale(1.02, 0.74, 1.04);
  geometries.push(upperGeo);
  const upper = new THREE.Mesh(upperGeo, upperMat);
  upper.position.set(0, -0.028 * s, 0.062 * s);
  upper.castShadow = true;
  upper.receiveShadow = true;
  shoe.add(upper);

  // Padded ankle collar & heel counter
  const collarGeo = new THREE.CylinderGeometry(0.042 * s, 0.047 * s, 0.056 * s, 18);
  geometries.push(collarGeo);
  const collar = new THREE.Mesh(collarGeo, upperMat);
  collar.position.set(0, -0.016 * s, -0.018 * s);
  collar.castShadow = true;
  shoe.add(collar);

  // Contoured athletic white foam midsole (rounded capsule, zero sharp box corners!)
  const midGeo = new THREE.CapsuleGeometry(0.048 * s, 0.165 * s, 8, 18);
  midGeo.rotateX(Math.PI / 2);
  midGeo.scale(1.02, 0.42, 1.04);
  geometries.push(midGeo);
  const midsole = new THREE.Mesh(midGeo, soleMat);
  midsole.position.set(0, -0.054 * s, 0.062 * s);
  midsole.castShadow = true;
  midsole.receiveShadow = true;
  shoe.add(midsole);

  // Dark grippy rubber outsole tread strip
  const treadGeo = new THREE.CapsuleGeometry(0.047 * s, 0.162 * s, 6, 16);
  treadGeo.rotateX(Math.PI / 2);
  treadGeo.scale(1.0, 0.16, 1.02);
  geometries.push(treadGeo);
  const outsole = new THREE.Mesh(treadGeo, rubberOutsoleMat);
  outsole.position.set(0, -0.068 * s, 0.062 * s);
  shoe.add(outsole);

  // Sleek heel stabilizer accent arc
  const heelClipGeo = new THREE.TorusGeometry(0.045 * s, 0.006 * s, 8, 18, Math.PI);
  heelClipGeo.rotateX(Math.PI / 2);
  heelClipGeo.rotateZ(Math.PI);
  geometries.push(heelClipGeo);
  const heelClip = new THREE.Mesh(heelClipGeo, accentMat);
  heelClip.position.set(side * 0.001, -0.040 * s, -0.015 * s);
  shoe.add(heelClip);

  return shoe;
}
