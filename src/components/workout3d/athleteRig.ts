import * as THREE from 'three';
import {
  buildSculptedHumanHeadGeometry,
  buildSkinnedLoftGeometry,
  createRealisticSneaker,
  createSculptedHandGroup,
  MUSCLE_ZONE_ORDER,
  type LoftRing,
} from './humanMeshBuilder';
import { createAthleteTextureSet } from './pbrTextures';
import type { AthleteGender, MuscleGroupKey } from './types';

export interface AthleteJoints {
  root: THREE.Group;
  pelvis: THREE.Object3D;
  spine: THREE.Object3D;
  chest: THREE.Object3D;
  neck: THREE.Object3D;
  head: THREE.Object3D;
  shoulderL: THREE.Object3D;
  elbowL: THREE.Object3D;
  wristL: THREE.Object3D;
  shoulderR: THREE.Object3D;
  elbowR: THREE.Object3D;
  wristR: THREE.Object3D;
  hipL: THREE.Object3D;
  kneeL: THREE.Object3D;
  ankleL: THREE.Object3D;
  hipR: THREE.Object3D;
  kneeR: THREE.Object3D;
  ankleR: THREE.Object3D;
}

export interface AthleteRig {
  joints: AthleteJoints;
  contactMarkers: THREE.Object3D[];
  dumbbells: THREE.Group[];
  setMuscleHighlightMode: (enabled: boolean, activeMuscles: MuscleGroupKey[]) => void;
  setDumbbellsVisible: (visible: boolean) => void;
  resetPose: () => void;
  dispose: () => void;
}

function createDumbbell(
  geometries: THREE.BufferGeometry[],
  metalMat: THREE.Material,
  rubberMat: THREE.Material,
): THREE.Group {
  const group = new THREE.Group();

  const handleGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.14, 14);
  handleGeo.rotateZ(Math.PI / 2);
  geometries.push(handleGeo);
  const handle = new THREE.Mesh(handleGeo, metalMat);
  handle.castShadow = true;
  group.add(handle);

  const plateGeo = new THREE.CylinderGeometry(0.050, 0.050, 0.034, 8);
  plateGeo.rotateZ(Math.PI / 2);
  geometries.push(plateGeo);

  const leftPlate = new THREE.Mesh(plateGeo, rubberMat);
  leftPlate.position.x = -0.070;
  leftPlate.castShadow = true;
  group.add(leftPlate);

  const rightPlate = new THREE.Mesh(plateGeo, rubberMat);
  rightPlate.position.x = 0.070;
  rightPlate.castShadow = true;
  group.add(rightPlate);

  return group;
}

/** Anatomical contour helpers for natural human cross-sections */
function gluteContour(theta: number): [number, number] {
  const sinT = Math.sin(theta);
  const cos2T = Math.cos(theta * 2);
  // Subtle rear twin glute fullness (-Z, sinT < 0) and flat athletic front (+Z)
  const backBoost = sinT < 0 ? 1.0 + 0.18 * (-sinT) * (0.65 - 0.35 * cos2T) : 0.92;
  return [1.0, backBoost];
}

function waistContour(theta: number): [number, number] {
  const sinT = Math.sin(theta);
  const absCos = Math.abs(Math.cos(theta));
  // Subtle spine groove in back (-Z) & flat athletic abdominal plane in front (+Z)
  const spineGroove = sinT < -0.7 ? 1.0 - 0.07 * (-sinT - 0.7) / 0.3 : 1.0;
  const frontFlat = sinT > 0.4 ? 0.96 : 1.0;
  return [1.0 + 0.03 * absCos, spineGroove * frontFlat];
}

function chestContour(isFemale: boolean) {
  return (theta: number): [number, number] => {
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    // Natural twin chest/pectoral fullness in front (+Z) + lat/back breadth in rear (-Z)
    let mz = 1.0;
    if (sinT > 0.25) {
      const twinPeak = Math.exp(-Math.pow((Math.abs(cosT) - 0.42) / 0.36, 2));
      mz += (isFemale ? 0.22 : 0.13) * twinPeak * sinT;
    } else if (sinT < -0.65) {
      // Subtle vertebral spinal furrow down upper back
      const centerBack = Math.exp(-Math.pow(cosT / 0.28, 2));
      mz -= 0.08 * centerBack * (-sinT);
    }
    return [1.0, mz];
  };
}

function limbMuscleContour(frontBulge: number, backBulge: number) {
  return (theta: number): [number, number] => {
    const sinT = Math.sin(theta);
    const mz = sinT > 0 ? 1.0 + frontBulge * sinT : 1.0 + backBulge * (-sinT);
    return [1.0, mz];
  };
}

export function createAthleteRig(gender: AthleteGender): AthleteRig {
  const isFemale = gender === 'dumar';
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const contactMarkers: THREE.Object3D[] = [];
  const textures = createAthleteTextureSet(gender);

  // Lifelike PBR Skin Material (soft subsurface-like sheen + micro-grain bump)
  const skinMat = new THREE.MeshPhysicalMaterial({
    map: textures.skinMap,
    bumpMap: textures.skinBump,
    bumpScale: 0.0018,
    roughness: 0.54,
    metalness: 0.0,
    sheen: 0.28,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0xffe0cc),
    clearcoat: 0.05,
    clearcoatRoughness: 0.72,
    envMapIntensity: 0.55,
  });

  // Realistic Sculpted Head Face Material
  const faceMat = new THREE.MeshPhysicalMaterial({
    map: textures.faceMap,
    bumpMap: textures.skinBump,
    bumpScale: 0.0015,
    roughness: 0.50,
    metalness: 0.0,
    sheen: 0.26,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0xffe2ce),
    clearcoat: 0.06,
    clearcoatRoughness: 0.68,
    envMapIntensity: 0.55,
  });

  // Dri-FIT Performance Top Fabric
  const topMat = new THREE.MeshPhysicalMaterial({
    map: textures.topMap,
    bumpMap: textures.fabricBump,
    bumpScale: 0.0032,
    roughness: 0.84,
    metalness: 0.0,
    sheen: 0.42,
    sheenRoughness: 0.78,
    sheenColor: new THREE.Color(isFemale ? 0x99f6e4 : 0x94a3b8),
    envMapIntensity: 0.35,
  });

  // Athletic Training Shorts / Leggings Fabric
  const shortsMat = new THREE.MeshPhysicalMaterial({
    map: textures.shortsMap,
    bumpMap: textures.fabricBump,
    bumpScale: 0.003,
    roughness: 0.86,
    metalness: 0.0,
    sheen: 0.35,
    sheenRoughness: 0.82,
    sheenColor: new THREE.Color(0x64748b),
    envMapIntensity: 0.32,
  });

  // Natural Hair Material (fine directional strands + soft natural sheen)
  const hairMat = new THREE.MeshPhysicalMaterial({
    map: textures.hairMap,
    bumpMap: textures.hairBump,
    bumpScale: 0.0045,
    roughness: 0.56,
    metalness: 0.04,
    sheen: 0.45,
    sheenRoughness: 0.52,
    sheenColor: new THREE.Color(0x4a454f),
    envMapIntensity: 0.65,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x14b8a6,
    roughness: 0.5,
    metalness: 0.06,
  });

  const shoeUpperMat = new THREE.MeshStandardMaterial({
    map: textures.shoeMap,
    bumpMap: textures.fabricBump,
    bumpScale: 0.0025,
    roughness: 0.76,
    metalness: 0.02,
  });

  const shoeSoleMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.44,
    metalness: 0.02,
  });

  const shoeRubberMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.78,
    metalness: 0.04,
  });

  const sockMat = new THREE.MeshStandardMaterial({
    color: 0xeef2f6,
    roughness: 0.88,
    metalness: 0.0,
  });

  const dumbbellMetalMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.24,
    metalness: 0.86,
  });

  const dumbbellRubberMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.72,
    metalness: 0.08,
  });

  // Muscle Highlight Mode materials (Murqaha tab)
  const muscleNeutralMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.46,
    metalness: 0.04,
    envMapIntensity: 0.5,
  });

  const muscleActiveMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xb91c1c,
    emissiveIntensity: 0.42,
    roughness: 0.34,
    metalness: 0.06,
    envMapIntensity: 0.65,
  });

  materials.push(
    skinMat,
    faceMat,
    topMat,
    shortsMat,
    hairMat,
    accentMat,
    shoeUpperMat,
    shoeSoleMat,
    shoeRubberMat,
    sockMat,
    dumbbellMetalMat,
    dumbbellRubberMat,
    muscleNeutralMat,
    muscleActiveMat,
  );

  // Realistic Human Proportions (~1.76m male / ~1.67m female)
  const shoulderHalfW = isFemale ? 0.172 : 0.204;
  const hipHalfW = isFemale ? 0.102 : 0.098;
  const thighLen = isFemale ? 0.41 : 0.43;
  const shinLen = isFemale ? 0.40 : 0.42;
  const upperArmLen = isFemale ? 0.28 : 0.30;
  const forearmLen = isFemale ? 0.25 : 0.27;
  const hipY = thighLen + shinLen + 0.072;

  // 17-Bone Anatomical Skeleton Hierarchy
  const root = new THREE.Group();

  const bPelvis = new THREE.Bone(); // 0
  bPelvis.position.set(0, hipY, 0);
  root.add(bPelvis);

  const bSpine = new THREE.Bone(); // 1
  bSpine.position.set(0, 0.11, 0);
  bPelvis.add(bSpine);

  const bChest = new THREE.Bone(); // 2
  bChest.position.set(0, 0.17, 0);
  bSpine.add(bChest);

  const bNeck = new THREE.Bone(); // 3
  bNeck.position.set(0, 0.25, 0.004);
  bChest.add(bNeck);

  const bHead = new THREE.Bone(); // 4
  bHead.position.set(0, 0.088, 0.006);
  bNeck.add(bHead);

  const bShoulderL = new THREE.Bone(); // 5
  bShoulderL.position.set(shoulderHalfW, 0.212, 0);
  bChest.add(bShoulderL);

  const bElbowL = new THREE.Bone(); // 6
  bElbowL.position.set(0, -upperArmLen, 0);
  bShoulderL.add(bElbowL);

  const bWristL = new THREE.Bone(); // 7
  bWristL.position.set(0, -forearmLen, 0);
  bElbowL.add(bWristL);

  const bShoulderR = new THREE.Bone(); // 8
  bShoulderR.position.set(-shoulderHalfW, 0.212, 0);
  bChest.add(bShoulderR);

  const bElbowR = new THREE.Bone(); // 9
  bElbowR.position.set(0, -upperArmLen, 0);
  bShoulderR.add(bElbowR);

  const bWristR = new THREE.Bone(); // 10
  bWristR.position.set(0, -forearmLen, 0);
  bElbowR.add(bWristR);

  const bHipL = new THREE.Bone(); // 11
  bHipL.position.set(hipHalfW, -0.025, 0);
  bPelvis.add(bHipL);

  const bKneeL = new THREE.Bone(); // 12
  bKneeL.position.set(0, -thighLen, 0);
  bHipL.add(bKneeL);

  const bAnkleL = new THREE.Bone(); // 13
  bAnkleL.position.set(0, -shinLen, 0);
  bKneeL.add(bAnkleL);

  const bHipR = new THREE.Bone(); // 14
  bHipR.position.set(-hipHalfW, -0.025, 0);
  bPelvis.add(bHipR);

  const bKneeR = new THREE.Bone(); // 15
  bKneeR.position.set(0, -thighLen, 0);
  bHipR.add(bKneeR);

  const bAnkleR = new THREE.Bone(); // 16
  bAnkleR.position.set(0, -shinLen, 0);
  bKneeR.add(bAnkleR);

  const bones = [
    bPelvis,    // 0
    bSpine,     // 1
    bChest,     // 2
    bNeck,      // 3
    bHead,      // 4
    bShoulderL, // 5
    bElbowL,    // 6
    bWristL,    // 7
    bShoulderR, // 8
    bElbowR,    // 9
    bWristR,    // 10
    bHipL,      // 11
    bKneeL,     // 12
    bAnkleL,    // 13
    bHipR,      // 14
    bKneeR,     // 15
    bAnkleR,    // 16
  ];

  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);

  // Material array indexed by MUSCLE_ZONE_ORDER for seamless multi-zone muscle highlighting
  const bodyMaterials: THREE.Material[] = MUSCLE_ZONE_ORDER.map(() => skinMat);

  // =========================================================================
  // 1. CONTINUOUS SCULPTED TORSO & NECK (Seamless SkinnedMesh)
  // =========================================================================
  const chestShape = chestContour(isFemale);
  const torsoRings: LoftRing[] = [
    { cx: 0, cy: hipY - 0.088, cz: -0.005, rx: isFemale ? 0.135 : 0.132, rz: 0.088, shapeFn: gluteContour, b0: 0, w0: 1.0, muscleZone: 'glutes' },
    { cx: 0, cy: hipY - 0.028, cz: -0.008, rx: isFemale ? 0.172 : 0.158, rz: isFemale ? 0.116 : 0.108, shapeFn: gluteContour, b0: 0, w0: 1.0, muscleZone: 'glutes' },
    { cx: 0, cy: hipY + 0.042, cz: -0.002, rx: isFemale ? 0.154 : 0.152, rz: 0.105, shapeFn: gluteContour, b0: 0, w0: 0.85, b1: 1, w1: 0.15, muscleZone: 'glutes' },
    { cx: 0, cy: hipY + 0.108, cz: 0.002, rx: isFemale ? 0.130 : 0.144, rz: isFemale ? 0.094 : 0.102, shapeFn: waistContour, b0: 0, w0: 0.35, b1: 1, w1: 0.65, muscleZone: 'core' },
    { cx: 0, cy: hipY + 0.175, cz: 0.004, rx: isFemale ? 0.126 : 0.146, rz: isFemale ? 0.095 : 0.105, shapeFn: waistContour, b0: 1, w0: 0.85, b1: 2, w1: 0.15, muscleZone: 'core' },
    { cx: 0, cy: hipY + 0.255, cz: 0.005, rx: isFemale ? 0.144 : 0.168, rz: isFemale ? 0.106 : 0.114, shapeFn: waistContour, b0: 1, w0: 0.30, b1: 2, w1: 0.70, muscleZone: 'core' },
    { cx: 0, cy: hipY + 0.345, cz: 0.006, rx: isFemale ? 0.162 : 0.190, rz: isFemale ? 0.118 : 0.122, shapeFn: chestShape, b0: 2, w0: 1.0, muscleZone: 'chest' },
    { cx: 0, cy: hipY + 0.432, cz: 0.004, rx: isFemale ? 0.168 : 0.200, rz: isFemale ? 0.112 : 0.120, shapeFn: chestShape, b0: 2, w0: 1.0, muscleZone: 'chest' },
    { cx: 0, cy: hipY + 0.492, cz: 0.002, rx: isFemale ? 0.138 : 0.162, rz: 0.088, b0: 2, w0: 0.85, b1: 3, w1: 0.15, muscleZone: 'shoulders' },
    { cx: 0, cy: hipY + 0.532, cz: 0.004, rx: isFemale ? 0.056 : 0.066, rz: isFemale ? 0.054 : 0.062, b0: 2, w0: 0.35, b1: 3, w1: 0.65, muscleZone: 'none' },
    { cx: 0, cy: hipY + 0.585, cz: 0.006, rx: isFemale ? 0.048 : 0.055, rz: isFemale ? 0.049 : 0.056, b0: 3, w0: 0.75, b1: 4, w1: 0.25, muscleZone: 'none' },
    { cx: 0, cy: hipY + 0.635, cz: 0.008, rx: isFemale ? 0.046 : 0.052, rz: isFemale ? 0.048 : 0.054, b0: 4, w0: 1.0, muscleZone: 'none' },
  ];

  const torsoGeo = buildSkinnedLoftGeometry(torsoRings, 32, true, true, true);
  geometries.push(torsoGeo);
  const torsoMesh = new THREE.SkinnedMesh(torsoGeo, bodyMaterials);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torsoMesh.frustumCulled = false;
  torsoMesh.bind(skeleton);
  root.add(torsoMesh);

  // =========================================================================
  // 2. CONTINUOUS SEAMLESS ARMS (Left & Right SkinnedMeshes)
  // =========================================================================
  const buildSkinnedArm = (side: 1 | -1) => {
    const shIdx = side === 1 ? 5 : 8;
    const elIdx = side === 1 ? 6 : 9;
    const wrIdx = side === 1 ? 7 : 10;
    const shY = hipY + 0.492;
    const elY = shY - upperArmLen;
    const wrY = elY - forearmLen;
    const cx = side * shoulderHalfW;
    const armScale = isFemale ? 0.86 : 1.0;

    const armRings: LoftRing[] = [
      // Anchored smoothly into shoulder cavity (zero gap at any shoulder angle!)
      { cx: cx - side * 0.036, cy: shY + 0.046, cz: 0, rx: 0.054 * armScale, rz: 0.056 * armScale, b0: 2, w0: 0.70, b1: shIdx, w1: 0.30, muscleZone: 'shoulders' },
      { cx: cx - side * 0.008, cy: shY + 0.012, cz: 0, rx: 0.062 * armScale, rz: 0.060 * armScale, b0: 2, w0: 0.30, b1: shIdx, w1: 0.70, muscleZone: 'shoulders' },
      { cx, cy: shY - 0.055, cz: 0, rx: 0.052 * armScale, rz: 0.055 * armScale, shapeFn: limbMuscleContour(0.08, 0.10), b0: shIdx, w0: 1.0, muscleZone: 'shoulders' },
      { cx, cy: shY - upperArmLen * 0.45, cz: 0, rx: 0.048 * armScale, rz: 0.054 * armScale, shapeFn: limbMuscleContour(0.14, 0.10), b0: shIdx, w0: 1.0, muscleZone: 'arms' },
      { cx, cy: shY - upperArmLen * 0.80, cz: 0, rx: 0.041 * armScale, rz: 0.044 * armScale, b0: shIdx, w0: 0.85, b1: elIdx, w1: 0.15, muscleZone: 'arms' },
      // Smooth continuous elbow joint (zero ball seam!)
      { cx, cy: elY, cz: -0.002, rx: 0.038 * armScale, rz: 0.041 * armScale, b0: shIdx, w0: 0.50, b1: elIdx, w1: 0.50, muscleZone: 'arms' },
      { cx, cy: elY - forearmLen * 0.22, cz: 0.003, rx: 0.042 * armScale, rz: 0.044 * armScale, shapeFn: limbMuscleContour(0.08, 0.05), b0: shIdx, w0: 0.15, b1: elIdx, w1: 0.85, muscleZone: 'arms' },
      { cx, cy: elY - forearmLen * 0.58, cz: 0.002, rx: 0.034 * armScale, rz: 0.036 * armScale, b0: elIdx, w0: 1.0, muscleZone: 'arms' },
      { cx, cy: wrY + 0.018, cz: 0.002, rx: 0.025 * armScale, rz: 0.031 * armScale, b0: elIdx, w0: 0.55, b1: wrIdx, w1: 0.45, muscleZone: 'arms' },
      { cx, cy: wrY - 0.015, cz: 0.003, rx: 0.021 * armScale, rz: 0.029 * armScale, b0: wrIdx, w0: 1.0, muscleZone: 'none' },
    ];

    const geo = buildSkinnedLoftGeometry(armRings, 22, false, true, true);
    geometries.push(geo);
    const mesh = new THREE.SkinnedMesh(geo, bodyMaterials);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.bind(skeleton);
    root.add(mesh);
    return armRings;
  };

  const armLRings = buildSkinnedArm(1);
  const armRRings = buildSkinnedArm(-1);

  // =========================================================================
  // 3. CONTINUOUS SEAMLESS LEGS (Left & Right SkinnedMeshes)
  // =========================================================================
  const buildSkinnedLeg = (side: 1 | -1) => {
    const hipIdx = side === 1 ? 11 : 14;
    const knIdx = side === 1 ? 12 : 15;
    const anIdx = side === 1 ? 13 : 16;
    const hY = hipY - 0.025;
    const kY = hY - thighLen;
    const aY = kY - shinLen;
    const cx = side * hipHalfW;
    const legScale = isFemale ? 0.94 : 1.0;

    const legRings: LoftRing[] = [
      // Embedded smoothly into pelvis/glute mass
      { cx: cx - side * 0.014, cy: hY + 0.055, cz: -0.006, rx: 0.088 * legScale, rz: 0.094 * legScale, b0: 0, w0: 0.72, b1: hipIdx, w1: 0.28, muscleZone: 'glutes' },
      { cx, cy: hY - 0.015, cz: -0.004, rx: 0.086 * legScale, rz: 0.094 * legScale, shapeFn: limbMuscleContour(0.08, 0.14), b0: 0, w0: 0.32, b1: hipIdx, w1: 0.68, muscleZone: 'quads' },
      { cx, cy: hY - thighLen * 0.34, cz: 0.004, rx: 0.080 * legScale, rz: 0.086 * legScale, shapeFn: limbMuscleContour(0.14, 0.10), b0: hipIdx, w0: 1.0, muscleZone: 'quads' },
      { cx, cy: hY - thighLen * 0.72, cz: 0.004, rx: 0.065 * legScale, rz: 0.069 * legScale, shapeFn: limbMuscleContour(0.09, 0.05), b0: hipIdx, w0: 0.85, b1: knIdx, w1: 0.15, muscleZone: 'quads' },
      // Smooth continuous knee joint with subtle patella contour
      { cx, cy: kY, cz: 0.006, rx: 0.054 * legScale, rz: 0.058 * legScale, shapeFn: limbMuscleContour(0.10, -0.04), b0: hipIdx, w0: 0.50, b1: knIdx, w1: 0.50, muscleZone: 'quads' },
      // Anatomical gastrocnemius calf contour
      { cx, cy: kY - shinLen * 0.26, cz: -0.006, rx: 0.058 * legScale, rz: 0.062 * legScale, shapeFn: limbMuscleContour(0.02, 0.18), b0: hipIdx, w0: 0.10, b1: knIdx, w1: 0.90, muscleZone: 'calves' },
      { cx, cy: kY - shinLen * 0.54, cz: -0.004, rx: 0.047 * legScale, rz: 0.050 * legScale, shapeFn: limbMuscleContour(0.0, 0.12), b0: knIdx, w0: 1.0, muscleZone: 'calves' },
      { cx, cy: aY + 0.032, cz: 0, rx: 0.036 * legScale, rz: 0.040 * legScale, b0: knIdx, w0: 0.65, b1: anIdx, w1: 0.35, muscleZone: 'calves' },
      { cx, cy: aY - 0.012, cz: 0.004, rx: 0.035 * legScale, rz: 0.042 * legScale, b0: anIdx, w0: 1.0, muscleZone: 'none' },
    ];

    const geo = buildSkinnedLoftGeometry(legRings, 24, false, true, true);
    geometries.push(geo);
    const mesh = new THREE.SkinnedMesh(geo, bodyMaterials);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.bind(skeleton);
    root.add(mesh);
    return legRings;
  };

  const legLRings = buildSkinnedLeg(1);
  const legRRings = buildSkinnedLeg(-1);

  // =========================================================================
  // 4. FITTED SKINNED SPORTSWEAR (Moves seamlessly with skeleton!)
  // =========================================================================
  const clothingMeshes: THREE.Object3D[] = [];
  const offsetRings = (rings: LoftRing[], dr: number): LoftRing[] =>
    rings.map((r) => ({ ...r, rx: r.rx + dr, rz: r.rz + dr, muscleZone: 'none' as const }));

  // Athletic Dri-FIT Top (from waist/hip up to collarbone)
  const topRings = offsetRings(torsoRings.slice(2, 9), 0.0065);
  const topGeo = buildSkinnedLoftGeometry(topRings, 32, false, false, false);
  geometries.push(topGeo);
  const topMesh = new THREE.SkinnedMesh(topGeo, topMat);
  topMesh.castShadow = true;
  topMesh.receiveShadow = true;
  topMesh.frustumCulled = false;
  topMesh.bind(skeleton);
  root.add(topMesh);
  clothingMeshes.push(topMesh);

  // Ribbed athletic neckline trim
  const collarGeo = new THREE.TorusGeometry(isFemale ? 0.072 : 0.080, 0.009, 10, 28);
  collarGeo.rotateX(Math.PI / 2 + 0.14);
  geometries.push(collarGeo);
  const collar = new THREE.Mesh(collarGeo, topMat);
  collar.position.set(0, 0.228, 0.008);
  bChest.add(collar);
  clothingMeshes.push(collar);

  // Fitted short T-shirt sleeves for male athlete
  if (!isFemale) {
    for (const armR of [armLRings, armRRings]) {
      const sleeveRings = offsetRings(armR.slice(0, 4), 0.007);
      const sleeveGeo = buildSkinnedLoftGeometry(sleeveRings, 22, false, false, false);
      geometries.push(sleeveGeo);
      const sleeveMesh = new THREE.SkinnedMesh(sleeveGeo, topMat);
      sleeveMesh.castShadow = true;
      sleeveMesh.frustumCulled = false;
      sleeveMesh.bind(skeleton);
      root.add(sleeveMesh);
      clothingMeshes.push(sleeveMesh);
    }
  }

  // Training Shorts (male) or Full Athletic Leggings (female)
  const pelvisClothRings = offsetRings(torsoRings.slice(0, 4), 0.0075);
  const pelvisClothGeo = buildSkinnedLoftGeometry(pelvisClothRings, 32, false, true, false);
  geometries.push(pelvisClothGeo);
  const pelvisCloth = new THREE.SkinnedMesh(pelvisClothGeo, shortsMat);
  pelvisCloth.castShadow = true;
  pelvisCloth.receiveShadow = true;
  pelvisCloth.frustumCulled = false;
  pelvisCloth.bind(skeleton);
  root.add(pelvisCloth);
  clothingMeshes.push(pelvisCloth);

  // Athletic waistband with subtle teal trim
  const waistBandGeo = new THREE.TorusGeometry(isFemale ? 0.138 : 0.146, 0.011, 10, 32);
  waistBandGeo.rotateX(Math.PI / 2);
  waistBandGeo.scale(1.04, 0.72, 1.0);
  geometries.push(waistBandGeo);
  const waistBand = new THREE.Mesh(waistBandGeo, accentMat);
  waistBand.position.set(0, 0.092, 0.002);
  bPelvis.add(waistBand);
  clothingMeshes.push(waistBand);

  const legClothEndIdx = isFemale ? 8 : 4; // Leggings go to ankle; shorts end above knee
  for (const legR of [legLRings, legRRings]) {
    const legClothRings = offsetRings(legR.slice(0, legClothEndIdx), isFemale ? 0.0055 : 0.0095);
    const legClothGeo = buildSkinnedLoftGeometry(legClothRings, 24, false, false, false);
    geometries.push(legClothGeo);
    const legCloth = new THREE.SkinnedMesh(legClothGeo, shortsMat);
    legCloth.castShadow = true;
    legCloth.receiveShadow = true;
    legCloth.frustumCulled = false;
    legCloth.bind(skeleton);
    root.add(legCloth);
    clothingMeshes.push(legCloth);
  }

  // =========================================================================
  // 5. SCULPTED LIFELIKE HUMAN HEAD, EARS & LAYERED HAIR
  // =========================================================================
  const headGeo = buildSculptedHumanHeadGeometry(isFemale);
  geometries.push(headGeo);
  const headMesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material> = new THREE.Mesh(headGeo, faceMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  bHead.add(headMesh);

  // Realistic anatomical ears
  const earGeo = new THREE.SphereGeometry(0.019, 12, 12);
  earGeo.scale(0.36, 1.28, 0.76);
  geometries.push(earGeo);
  const earL: THREE.Mesh<THREE.BufferGeometry, THREE.Material> = new THREE.Mesh(earGeo, skinMat);
  earL.position.set(isFemale ? 0.084 : 0.088, 0.104, -0.006);
  earL.rotation.y = -0.18;
  bHead.add(earL);

  const earR: THREE.Mesh<THREE.BufferGeometry, THREE.Material> = new THREE.Mesh(earGeo, skinMat);
  earR.position.set(isFemale ? -0.084 : -0.088, 0.104, -0.006);
  earR.rotation.y = 0.18;
  bHead.add(earR);

  // Sculpted 3D athletic hair crown (conforms closely to cranium, zero helmet look)
  const hairCrownGeo = new THREE.SphereGeometry(0.106, 28, 22, 0, Math.PI * 2, 0, Math.PI * 0.56);
  hairCrownGeo.scale(isFemale ? 0.87 : 0.90, 1.13, 1.07);
  geometries.push(hairCrownGeo);
  const hairCrown = new THREE.Mesh(hairCrownGeo, hairMat);
  hairCrown.position.set(0, 0.114, -0.006);
  hairCrown.rotation.x = -0.22;
  hairCrown.castShadow = true;
  bHead.add(hairCrown);

  if (isFemale) {
    // Sleek sculpted athletic ponytail & hair tie
    const tieGeo = new THREE.TorusGeometry(0.025, 0.007, 10, 20);
    geometries.push(tieGeo);
    const tie = new THREE.Mesh(tieGeo, accentMat);
    tie.position.set(0, 0.145, -0.105);
    tie.rotation.x = 0.35;
    bHead.add(tie);

    const ponyCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.145, -0.105),
      new THREE.Vector3(0, 0.125, -0.145),
      new THREE.Vector3(0, 0.065, -0.165),
      new THREE.Vector3(0, -0.005, -0.155),
    ]);
    const ponyGeo = new THREE.TubeGeometry(ponyCurve, 18, 0.026, 14, false);
    // Taper ponytail smoothly toward tip
    const pPos = ponyGeo.attributes.position;
    for (let i = 0; i < pPos.count; i++) {
      const py = pPos.getY(i);
      const t = THREE.MathUtils.clamp((0.145 - py) / 0.16, 0, 1);
      const factor = 1.0 - 0.52 * t * t;
      pPos.setX(i, pPos.getX(i) * factor);
    }
    ponyGeo.computeVertexNormals();
    geometries.push(ponyGeo);
    const pony = new THREE.Mesh(ponyGeo, hairMat);
    pony.castShadow = true;
    bHead.add(pony);
  } else {
    // Clean short athletic tapered fade crown volume
    const fadeTopGeo = new THREE.SphereGeometry(0.088, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.44);
    fadeTopGeo.scale(0.86, 0.65, 1.05);
    geometries.push(fadeTopGeo);
    const fadeTop = new THREE.Mesh(fadeTopGeo, hairMat);
    fadeTop.position.set(0, 0.178, 0.002);
    fadeTop.castShadow = true;
    bHead.add(fadeTop);
  }

  // =========================================================================
  // 6. SCULPTED HANDS, ATHLETIC SNEAKERS, DUMBBELLS & GROUNDING MARKERS
  // =========================================================================
  const handL = createSculptedHandGroup(1, isFemale, skinMat, geometries);
  bWristL.add(handL);
  const handR = createSculptedHandGroup(-1, isFemale, skinMat, geometries);
  bWristR.add(handR);

  const dumbbells: THREE.Group[] = [];
  for (const wBone of [bWristL, bWristR]) {
    const db = createDumbbell(geometries, dumbbellMetalMat, dumbbellRubberMat);
    db.position.set(0, -0.052, 0.016);
    db.visible = false;
    wBone.add(db);
    dumbbells.push(db);

    const handMarker = new THREE.Object3D();
    handMarker.position.set(0, -0.088, 0.01);
    wBone.add(handMarker);
    contactMarkers.push(handMarker);
  }

  // Athletic crew socks & sculpted sneakers
  const sockGeo = new THREE.CylinderGeometry(0.039, 0.037, 0.068, 18);
  geometries.push(sockGeo);

  for (const [side, anBone, knBone] of [
    [1 as const, bAnkleL, bKneeL],
    [-1 as const, bAnkleR, bKneeR],
  ] as const) {
    const sock = new THREE.Mesh(sockGeo, sockMat);
    sock.position.set(0, -shinLen + 0.030, 0);
    knBone.add(sock);
    clothingMeshes.push(sock);

    const sneaker = createRealisticSneaker(
      side,
      isFemale,
      shoeUpperMat,
      shoeSoleMat,
      shoeRubberMat,
      accentMat,
      geometries,
    );
    anBone.add(sneaker);

    const heelMarker = new THREE.Object3D();
    heelMarker.position.set(0, -0.072, -0.055);
    anBone.add(heelMarker);
    contactMarkers.push(heelMarker);

    const toeMarker = new THREE.Object3D();
    toeMarker.position.set(0, -0.072, 0.185);
    anBone.add(toeMarker);
    contactMarkers.push(toeMarker);

    const kneeMarker = new THREE.Object3D();
    kneeMarker.position.set(0, -0.032, 0.056);
    knBone.add(kneeMarker);
    contactMarkers.push(kneeMarker);
  }

  // Elbow & back grounding markers (for plank, glute bridge, dead bug)
  for (const elBone of [bElbowL, bElbowR]) {
    const elMarker = new THREE.Object3D();
    elMarker.position.set(0, -0.02, -0.042);
    elBone.add(elMarker);
    contactMarkers.push(elMarker);
  }

  const upperBackMarker = new THREE.Object3D();
  upperBackMarker.position.set(0, 0.14, -0.125);
  bChest.add(upperBackMarker);
  contactMarkers.push(upperBackMarker);

  const pelvisBackMarker = new THREE.Object3D();
  pelvisBackMarker.position.set(0, -0.02, -0.125);
  bPelvis.add(pelvisBackMarker);
  contactMarkers.push(pelvisBackMarker);

  const joints: AthleteJoints = {
    root,
    pelvis: bPelvis,
    spine: bSpine,
    chest: bChest,
    neck: bNeck,
    head: bHead,
    shoulderL: bShoulderL,
    elbowL: bElbowL,
    wristL: bWristL,
    shoulderR: bShoulderR,
    elbowR: bElbowR,
    wristR: bWristR,
    hipL: bHipL,
    kneeL: bKneeL,
    ankleL: bAnkleL,
    hipR: bHipR,
    kneeR: bKneeR,
    ankleR: bAnkleR,
  };

  const resetPose = () => {
    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    bPelvis.position.set(0, hipY, 0);
    bPelvis.rotation.set(0, 0, 0);
    bSpine.rotation.set(0, 0, 0);
    bChest.rotation.set(0, 0, 0);
    bNeck.rotation.set(0, 0, 0);
    bHead.rotation.set(0, 0, 0);

    bShoulderL.rotation.set(0, 0, 0.09);
    bElbowL.rotation.set(-0.08, 0, 0);
    bWristL.rotation.set(0, 0, 0);

    bShoulderR.rotation.set(0, 0, -0.09);
    bElbowR.rotation.set(-0.08, 0, 0);
    bWristR.rotation.set(0, 0, 0);

    bHipL.rotation.set(0, 0, 0.03);
    bKneeL.rotation.set(0.04, 0, 0);
    bAnkleL.rotation.set(0, 0, 0);

    bHipR.rotation.set(0, 0, -0.03);
    bKneeR.rotation.set(0.04, 0, 0);
    bAnkleR.rotation.set(0, 0, 0);
  };

  const setMuscleHighlightMode = (enabled: boolean, activeMuscles: MuscleGroupKey[]) => {
    const activeSet = new Set<MuscleGroupKey>(activeMuscles);
    if (activeSet.has('legs')) {
      activeSet.add('quads');
      activeSet.add('calves');
      activeSet.add('glutes');
    }

    // Hide outerwear cleanly in anatomical Murqaha view so every working muscle is visible
    for (let i = 0; i < clothingMeshes.length; i++) {
      clothingMeshes[i].visible = !enabled;
    }

    // Swap material slots on the continuous seamless SkinnedMesh body
    for (let i = 0; i < MUSCLE_ZONE_ORDER.length; i++) {
      const zone = MUSCLE_ZONE_ORDER[i];
      if (!enabled) {
        bodyMaterials[i] = skinMat;
      } else {
        const isTarget = zone !== 'none' && activeSet.has(zone);
        bodyMaterials[i] = isTarget ? muscleActiveMat : muscleNeutralMat;
      }
    }

    headMesh.material = enabled ? muscleNeutralMat : faceMat;
    earL.material = enabled ? muscleNeutralMat : skinMat;
    earR.material = enabled ? muscleNeutralMat : skinMat;
  };

  const setDumbbellsVisible = (visible: boolean) => {
    for (let i = 0; i < dumbbells.length; i++) {
      dumbbells[i].visible = visible;
    }
  };

  const dispose = () => {
    skeleton.dispose();
    textures.dispose();
    for (let i = 0; i < geometries.length; i++) geometries[i].dispose();
    for (let i = 0; i < materials.length; i++) materials[i].dispose();
  };

  resetPose();

  return {
    joints,
    contactMarkers,
    dumbbells,
    setMuscleHighlightMode,
    setDumbbellsVisible,
    resetPose,
    dispose,
  };
}
