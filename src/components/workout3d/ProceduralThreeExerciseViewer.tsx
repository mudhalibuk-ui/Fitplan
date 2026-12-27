import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RotateCcw } from 'lucide-react';
import {
  evaluateExercisePose,
  getPresetMetaForPose,
} from './proceduralPoseEngine';
import type { AthleteGender, MuscleGroupKey } from './types';

interface ProceduralThreeExerciseViewerProps {
  poseKey: string;
  gender: AthleteGender;
  muscles?: MuscleGroupKey[];
  isPlaying: boolean;
  speedMultiplier?: number;
  title?: string;
  showResetButton?: boolean;
  className?: string;
  onWebGLError?: () => void;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(18, 61, 43, 0.32)');
    grad.addColorStop(0.55, 'rgba(18, 61, 43, 0.12)');
    grad.addColorStop(1, 'rgba(18, 61, 43, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function disposeHierarchy(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mats = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
        ? [mesh.material]
        : [];
    for (const m of mats) {
      const mAny = m as unknown as Record<string, unknown>;
      for (const k of ['map', 'roughnessMap', 'normalMap', 'emissiveMap']) {
        const tex = mAny[k];
        if (tex instanceof THREE.Texture) tex.dispose();
      }
      m.dispose();
    }
  });
}

function makeCapsuleMesh(
  radius: number,
  length: number,
  material: THREE.Material,
  yOffset: number,
): THREE.Mesh {
  const geo = new THREE.CapsuleGeometry(radius, Math.max(0.02, length), 10, 18);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.y = yOffset;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

interface BuiltTrainerRig {
  root: THREE.Group;
  pelvis: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  shoulderL: THREE.Group;
  elbowL: THREE.Group;
  shoulderR: THREE.Group;
  elbowR: THREE.Group;
  hipL: THREE.Group;
  kneeL: THREE.Group;
  ankleL: THREE.Group;
  hipR: THREE.Group;
  kneeR: THREE.Group;
  ankleR: THREE.Group;
  dumbbellL: THREE.Group;
  dumbbellR: THREE.Group;
  muscleMeshes: Array<{ mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; keys: MuscleGroupKey[] }>;
}

function buildTrainerRig(gender: AthleteGender, activeMuscles: Set<MuscleGroupKey>): BuiltTrainerRig {
  const isFemale = gender === 'dumar';
  const root = new THREE.Group();

  // Warm East African skin tone (matte natural finish)
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0x7c4e32,
    roughness: 0.72,
    metalness: 0.0,
  });

  // FitPlan Premium athletic apparel palette
  const topMat = new THREE.MeshStandardMaterial({
    color: isFemale ? 0x123d2b : 0x1c4f3a,
    roughness: 0.85,
    metalness: 0.02,
  });
  const hijabMat = new THREE.MeshStandardMaterial({
    color: 0x0e3324,
    roughness: 0.88,
    metalness: 0.0,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x222c28,
    roughness: 0.86,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x171412,
    roughness: 0.9,
    metalness: 0.0,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0xf4f7f5,
    roughness: 0.45,
    metalness: 0.05,
  });
  const shoeAccentMat = new THREE.MeshStandardMaterial({
    color: 0x16a36a,
    roughness: 0.35,
    metalness: 0.1,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.28,
    metalness: 0.82,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xe8b86d,
    roughness: 0.32,
    metalness: 0.65,
  });

  const muscleMeshes: BuiltTrainerRig['muscleMeshes'] = [];
  const makeHighlightMat = (keys: MuscleGroupKey[], baseColor: number): THREE.MeshStandardMaterial => {
    const mat = new THREE.MeshStandardMaterial({
      color: baseColor,
      roughness: 0.55,
      metalness: 0.05,
      transparent: true,
      opacity: 0.0,
    });
    const isActive = keys.some((k) => activeMuscles.has(k));
    if (isActive) {
      mat.color.setHex(0xef4444);
      mat.emissive.setHex(0xdc2626);
      mat.emissiveIntensity = 0.45;
      mat.opacity = 0.72;
    }
    return mat;
  };

  const registerMuscle = (
    mesh: THREE.Mesh,
    keys: MuscleGroupKey[],
    baseColor = 0xef4444,
  ) => {
    const mat = mesh.material as THREE.MeshStandardMaterial;
    const active = keys.some((k) => activeMuscles.has(k));
    mesh.visible = active;
    if (active) {
      mat.color.setHex(baseColor);
      mat.emissive.setHex(0xb91c1c);
      mat.emissiveIntensity = 0.45;
      mat.opacity = 0.7;
      muscleMeshes.push({ mesh, mat, keys });
    }
  };

  // --- PELVIS ---
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.96, 0);
  root.add(pelvis);

  const pelvisMesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(isFemale ? 0.135 : 0.125, isFemale ? 0.1 : 0.09, 10, 18),
    pantsMat,
  );
  pelvisMesh.rotation.z = Math.PI / 2;
  pelvisMesh.scale.set(0.82, 1.0, 0.78);
  pelvisMesh.castShadow = true;
  pelvis.add(pelvisMesh);

  // Gold athletic waistband accent
  const belt = new THREE.Mesh(
    new THREE.TorusGeometry(isFemale ? 0.132 : 0.126, 0.011, 8, 28),
    goldTrimMat,
  );
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.06;
  belt.scale.set(1.06, 0.82, 1.0);
  pelvis.add(belt);

  // Modest tunic skirt drape for female trainer
  if (isFemale) {
    const tunicSkirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.195, 0.28, 20, 1, false),
      topMat,
    );
    tunicSkirt.position.y = -0.05;
    tunicSkirt.scale.set(1.04, 1.0, 0.82);
    tunicSkirt.castShadow = true;
    pelvis.add(tunicSkirt);
  }

  // Glute highlight pads (rear)
  for (const side of [-1, 1]) {
    const glutePad = new THREE.Mesh(
      new THREE.SphereGeometry(0.088, 12, 12),
      makeHighlightMat(['glutes', 'legs'], 0xef4444),
    );
    glutePad.position.set(side * 0.072, -0.02, -0.082);
    glutePad.scale.set(0.95, 0.9, 0.55);
    registerMuscle(glutePad, ['glutes', 'legs']);
    pelvis.add(glutePad);
  }

  // --- SPINE / CORE ---
  const spine = new THREE.Group();
  spine.position.set(0, 0.08, 0);
  pelvis.add(spine);

  const abdomenMesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(isFemale ? 0.12 : 0.118, 0.16, 10, 18),
    topMat,
  );
  abdomenMesh.position.y = 0.13;
  abdomenMesh.scale.set(1.05, 1.0, 0.78);
  abdomenMesh.castShadow = true;
  spine.add(abdomenMesh);

  // Core highlight patch (front)
  const corePad = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.088, 0.12, 8, 16),
    makeHighlightMat(['core'], 0xef4444),
  );
  corePad.position.set(0, 0.125, 0.068);
  corePad.scale.set(1.0, 1.0, 0.48);
  registerMuscle(corePad, ['core']);
  spine.add(corePad);

  // Back highlight patch (rear)
  const backPad = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.105, 0.18, 8, 16),
    makeHighlightMat(['back'], 0xef4444),
  );
  backPad.position.set(0, 0.27, -0.082);
  backPad.scale.set(1.12, 1.0, 0.45);
  registerMuscle(backPad, ['back']);
  spine.add(backPad);

  // --- CHEST ---
  const chest = new THREE.Group();
  chest.position.set(0, 0.24, 0);
  spine.add(chest);

  const chestMesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(isFemale ? 0.13 : 0.142, 0.15, 12, 20),
    topMat,
  );
  chestMesh.rotation.z = Math.PI / 2;
  chestMesh.position.y = 0.12;
  chestMesh.scale.set(0.9, 1.05, 0.72);
  chestMesh.castShadow = true;
  chest.add(chestMesh);

  // Chest highlight pads (front)
  for (const side of [-1, 1]) {
    const pecPad = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 12, 12),
      makeHighlightMat(['chest'], 0xef4444),
    );
    pecPad.position.set(side * 0.068, 0.11, 0.082);
    pecPad.scale.set(1.05, 0.72, 0.45);
    registerMuscle(pecPad, ['chest']);
    chest.add(pecPad);
  }

  // --- NECK & HEAD ---
  const neck = new THREE.Group();
  neck.position.set(0, 0.23, 0);
  chest.add(neck);

  const neckMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.056, 0.11, 14),
    isFemale ? hijabMat : skinMat,
  );
  neckMesh.position.y = 0.045;
  neck.add(neckMesh);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.115, 22, 20),
    skinMat,
  );
  head.position.set(0, 0.16, 0.01);
  head.scale.set(0.9, 1.08, 0.96);
  head.castShadow = true;
  neck.add(head);

  // Subtle calm eyes facing forward (+Z)
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x161210, roughness: 0.3 });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), eyeMat);
    eye.position.set(side * 0.036, 0.175, 0.106);
    neck.add(eye);
  }

  if (isFemale) {
    // Modest sports hijab wrap covering head, neck & upper shoulders seamlessly
    const hijabCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.128, 22, 20),
      hijabMat,
    );
    hijabCrown.position.set(0, 0.165, -0.012);
    hijabCrown.scale.set(0.96, 1.08, 1.0);
    hijabCrown.castShadow = true;
    neck.add(hijabCrown);

    const hijabDrape = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, 0.145, 0.16, 18),
      hijabMat,
    );
    hijabDrape.position.set(0, 0.015, 0.005);
    hijabDrape.scale.set(1.08, 1.0, 0.85);
    hijabDrape.castShadow = true;
    neck.add(hijabDrape);
  } else {
    // Clean short athletic hair cap
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.118, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat,
    );
    hair.position.set(0, 0.175, -0.005);
    hair.scale.set(0.91, 1.06, 0.96);
    neck.add(hair);
  }

  // --- ARMS ---
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * (isFemale ? 0.18 : 0.2), 0.15, 0);
    chest.add(shoulder);

    const deltoid = new THREE.Mesh(
      new THREE.SphereGeometry(isFemale ? 0.058 : 0.066, 14, 14),
      topMat,
    );
    deltoid.castShadow = true;
    shoulder.add(deltoid);

    const shoulderPad = new THREE.Mesh(
      new THREE.SphereGeometry(isFemale ? 0.063 : 0.072, 12, 12),
      makeHighlightMat(['shoulders'], 0xef4444),
    );
    shoulderPad.scale.set(1.0, 0.92, 0.9);
    registerMuscle(shoulderPad, ['shoulders']);
    shoulder.add(shoulderPad);

    const upperArm = makeCapsuleMesh(isFemale ? 0.044 : 0.05, 0.21, topMat, -0.15);
    shoulder.add(upperArm);

    const armHighlight = new THREE.Mesh(
      new THREE.CapsuleGeometry(isFemale ? 0.048 : 0.055, 0.16, 8, 14),
      makeHighlightMat(['arms'], 0xef4444),
    );
    armHighlight.position.y = -0.15;
    registerMuscle(armHighlight, ['arms']);
    shoulder.add(armHighlight);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.29, 0);
    shoulder.add(elbow);

    const forearm = makeCapsuleMesh(
      isFemale ? 0.036 : 0.041,
      0.19,
      isFemale ? topMat : skinMat,
      -0.135,
    );
    elbow.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 12), skinMat);
    hand.position.set(0, -0.27, 0);
    hand.scale.set(0.85, 1.15, 0.65);
    elbow.add(hand);

    // Optional Dumbbell Prop
    const dumbbell = new THREE.Group();
    dumbbell.position.set(0, -0.28, 0.015);
    dumbbell.visible = false;
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.15, 10), metalMat);
    handle.rotation.z = Math.PI / 2;
    dumbbell.add(handle);
    for (const pSide of [-1, 1]) {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.032, 14), metalMat);
      plate.rotation.z = Math.PI / 2;
      plate.position.x = pSide * 0.075;
      dumbbell.add(plate);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.004, 6, 16), goldTrimMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.x = pSide * 0.092;
      dumbbell.add(ring);
    }
    elbow.add(dumbbell);

    return { shoulder, elbow, dumbbell };
  };

  const armL = buildArm(1);
  const armR = buildArm(-1);

  // --- LEGS ---
  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * (isFemale ? 0.098 : 0.095), -0.04, 0);
    pelvis.add(hip);

    const thigh = makeCapsuleMesh(isFemale ? 0.074 : 0.076, 0.3, pantsMat, -0.22);
    hip.add(thigh);

    // Front Quad Highlight
    const quadPad = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.068, 0.22, 8, 14),
      makeHighlightMat(['quads', 'legs'], 0xef4444),
    );
    quadPad.position.set(0, -0.22, 0.036);
    quadPad.scale.set(0.92, 1.0, 0.62);
    registerMuscle(quadPad, ['quads', 'legs']);
    hip.add(quadPad);

    const knee = new THREE.Group();
    knee.position.set(0, -0.43, 0);
    hip.add(knee);

    const calf = makeCapsuleMesh(0.054, 0.29, pantsMat, -0.21);
    knee.add(calf);

    const calfPad = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.052, 0.16, 8, 14),
      makeHighlightMat(['calves', 'legs'], 0xef4444),
    );
    calfPad.position.set(0, -0.18, -0.032);
    calfPad.scale.set(0.9, 1.0, 0.6);
    registerMuscle(calfPad, ['calves', 'legs']);
    knee.add(calfPad);

    const ankle = new THREE.Group();
    ankle.position.set(0, -0.43, 0);
    knee.add(ankle);

    // Crisp Athletic Sneaker (bottom sole at local y = -0.06)
    const shoeBody = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.068, 0.225), shoeMat);
    shoeBody.position.set(0, -0.02, 0.055);
    shoeBody.castShadow = true;
    ankle.add(shoeBody);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.018, 0.232), shoeAccentMat);
    sole.position.set(0, -0.052, 0.055);
    ankle.add(sole);

    return { hip, knee, ankle };
  };

  const legL = buildLeg(1);
  const legR = buildLeg(-1);

  return {
    root,
    pelvis,
    spine,
    chest,
    neck,
    shoulderL: armL.shoulder,
    elbowL: armL.elbow,
    shoulderR: armR.shoulder,
    elbowR: armR.elbow,
    hipL: legL.hip,
    kneeL: legL.knee,
    ankleL: legL.ankle,
    hipR: legR.hip,
    kneeR: legR.knee,
    ankleR: legR.ankle,
    dumbbellL: armL.dumbbell,
    dumbbellR: armR.dumbbell,
    muscleMeshes,
  };
}

export function ProceduralThreeExerciseViewer({
  poseKey,
  gender,
  muscles,
  isPlaying,
  speedMultiplier = 1,
  title = 'FitPlan 3D Trainer',
  showResetButton = true,
  className = 'w-full h-full',
  onWebGLError,
}: ProceduralThreeExerciseViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isPlayingRef = useRef(isPlaying);
  const speedRef = useRef(speedMultiplier);
  const poseKeyRef = useRef(poseKey);
  const onWebGLErrorRef = useRef(onWebGLError);
  const resetCameraRef = useRef<(() => void) | null>(null);

  isPlayingRef.current = isPlaying;
  speedRef.current = speedMultiplier;
  poseKeyRef.current = poseKey;
  onWebGLErrorRef.current = onWebGLError;

  const preset = getPresetMetaForPose(poseKey);
  const activeMusclesKey = (muscles && muscles.length > 0 ? muscles : preset.muscles)
    .map((m) => m.toLowerCase())
    .sort()
    .join(',');

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let frameId = 0;

    const width = Math.max(240, container.clientWidth || 380);
    const height = Math.max(200, container.clientHeight || 280);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      onWebGLErrorRef.current?.();
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xeef2f6);
    scene.fog = new THREE.Fog(0xeef2f6, 7.5, 16);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const meta = getPresetMetaForPose(poseKey);
    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 40);
    const defaultTarget = new THREE.Vector3(0, meta.cameraTargetY, 0);
    const defaultCamPos = new THREE.Vector3(
      Math.sin(meta.cameraAzimuthRad) * meta.cameraDistance,
      meta.cameraTargetY + 0.55,
      Math.cos(meta.cameraAzimuthRad) * meta.cameraDistance,
    );
    camera.position.copy(defaultCamPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(defaultTarget);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 1.9;
    controls.maxDistance = 6.0;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.update();

    resetCameraRef.current = () => {
      camera.position.copy(defaultCamPos);
      controls.target.copy(defaultTarget);
      controls.update();
    };

    // Soft studio 3-point lighting
    const hemi = new THREE.HemisphereLight(0xffffff, 0xcad6d0, 1.0);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff8ef, 1.75);
    keyLight.position.set(2.8, 5.2, 3.6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 14;
    const d = 2.2;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0004;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdcf5e7, 0.72);
    rimLight.position.set(-3.2, 2.8, -2.8);
    scene.add(rimLight);

    // Clean FitPlan Studio Floor + subtle concentric ring
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(7, 48),
      new THREE.MeshStandardMaterial({
        color: 0xe6ecea,
        roughness: 0.92,
        metalness: 0.0,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.002;
    floor.receiveShadow = true;
    scene.add(floor);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 0.99, 64),
      new THREE.MeshBasicMaterial({
        color: 0x16a36a,
        transparent: true,
        opacity: 0.25,
        side: THREE.DoubleSide,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.001;
    scene.add(ring);

    // Studio Exercise Mat (shown only for floor exercises)
    const mat = new THREE.Mesh(
      new THREE.BoxGeometry(0.86, 0.022, 1.92),
      new THREE.MeshStandardMaterial({
        color: 0x123d2b,
        roughness: 0.9,
        metalness: 0.0,
      }),
    );
    mat.position.set(0, 0.011, 0.08);
    mat.receiveShadow = true;
    mat.visible = false;
    scene.add(mat);

    const shadowTex = createContactShadowTexture();
    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 1.7),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.85,
      }),
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.003;
    scene.add(contactShadow);

    // Build Articulated 3D Trainer
    const activeSet = new Set(
      (activeMusclesKey ? activeMusclesKey.split(',') : meta.muscles) as MuscleGroupKey[],
    );
    const rig = buildTrainerRig(gender, activeSet);
    scene.add(rig.root);

    let phase = 0;
    const clock = new THREE.Clock();

    const applyPose = (t: number) => {
      const rp = evaluateExercisePose(poseKeyRef.current, t);
      mat.visible = rp.showMat;
      rig.dumbbellL.visible = rp.showDumbbells;
      rig.dumbbellR.visible = rp.showDumbbells;

      rig.pelvis.position.set(rp.pelvisX, rp.pelvisY, rp.pelvisZ);
      rig.pelvis.rotation.set(rp.pelvisRotX, rp.pelvisRotY, rp.pelvisRotZ);
      rig.spine.rotation.set(rp.spineRotX, rp.spineRotY, rp.spineRotZ);
      rig.chest.rotation.set(rp.chestRotX, rp.chestRotY, 0);
      rig.chest.scale.setScalar(rp.chestScale);
      rig.neck.rotation.set(rp.neckRotX, rp.neckRotY, 0);

      rig.shoulderL.rotation.set(rp.shoulderLX, rp.shoulderLY, rp.shoulderLZ);
      rig.elbowL.rotation.set(rp.elbowLX, 0, 0);
      rig.shoulderR.rotation.set(rp.shoulderRX, rp.shoulderRY, rp.shoulderRZ);
      rig.elbowR.rotation.set(rp.elbowRX, 0, 0);

      rig.hipL.rotation.set(rp.hipLX, 0, rp.hipLZ);
      rig.kneeL.rotation.set(rp.kneeLX, 0, 0);
      rig.ankleL.rotation.set(rp.ankleLX, 0, 0);

      rig.hipR.rotation.set(rp.hipRX, 0, rp.hipRZ);
      rig.kneeR.rotation.set(rp.kneeRX, 0, 0);
      rig.ankleR.rotation.set(rp.ankleRX, 0, 0);

      // Keep the lowest point of the body grounded flush on y = 0 (or top of mat)
      rig.root.position.y = 0;
      rig.root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(rig.root);
      const targetFloorY = rp.showMat ? 0.022 : 0;
      if (Number.isFinite(box.min.y)) {
        rig.root.position.y = targetFloorY - box.min.y;
      }

      // Pulse glowing red target muscle highlights subtly with contraction effort
      const pulse = 0.25 + rp.effort * 0.65;
      for (const item of rig.muscleMeshes) {
        item.mat.emissiveIntensity = pulse;
        item.mat.opacity = 0.42 + rp.effort * 0.42;
      }
    };

    // Draw initial moving frame immediately
    applyPose(0.18);

    const resizeObserver = new ResizeObserver((entries) => {
      if (disposed) return;
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(220, Math.floor(entry.contentRect.width));
      const h = Math.max(180, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const tick = () => {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.05);
      if (isPlayingRef.current) {
        const cycle = Math.max(1.2, getPresetMetaForPose(poseKeyRef.current).cycleSeconds);
        phase = (phase + (delta * Math.max(0.3, speedRef.current || 1)) / cycle) % 1;
      }
      applyPose(phase);
      controls.update();
      renderer.render(scene, camera);
      frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      resetCameraRef.current = null;
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      disposeHierarchy(scene);
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [poseKey, gender, activeMusclesKey]);

  return (
    <div className={`relative bg-[#EEF2F6] select-none cursor-grab active:cursor-grabbing ${className}`}>
      <div
        ref={containerRef}
        aria-label={`${title} — Live 3D moving demonstration`}
        className="w-full h-full"
      />
      {showResetButton && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            resetCameraRef.current?.();
          }}
          className="absolute bottom-2.5 left-2.5 min-h-[30px] px-2.5 rounded-lg bg-white/95 border border-[#D4DFD8] text-[10px] font-bold text-[#123D2B] inline-flex items-center gap-1 shadow-xs z-10"
          title="Kamarada dib u celi"
        >
          <RotateCcw className="w-3 h-3" />
          <span>360° Dib u eeg</span>
        </button>
      )}
    </div>
  );
}
