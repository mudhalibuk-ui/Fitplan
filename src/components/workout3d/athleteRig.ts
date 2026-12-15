import * as THREE from 'three';
import type { AthleteGender, MuscleGroupKey } from './types';

export interface AthleteJoints {
  root: THREE.Group;
  pelvis: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  shoulderL: THREE.Group;
  elbowL: THREE.Group;
  wristL: THREE.Group;
  shoulderR: THREE.Group;
  elbowR: THREE.Group;
  wristR: THREE.Group;
  hipL: THREE.Group;
  kneeL: THREE.Group;
  ankleL: THREE.Group;
  hipR: THREE.Group;
  kneeR: THREE.Group;
  ankleR: THREE.Group;
}

export interface AthleteRig {
  joints: AthleteJoints;
  /** World-space contact marker Object3Ds for guaranteed floor grounding */
  contactMarkers: THREE.Object3D[];
  /** Left & right dumbbells attached to hands */
  dumbbells: THREE.Group[];
  /** Switch between regular athletic look and anatomical 3D muscle highlight mode */
  setMuscleHighlightMode: (enabled: boolean, activeMuscles: MuscleGroupKey[]) => void;
  /** Toggle dumbbells visibility for resistance exercises */
  setDumbbellsVisible: (visible: boolean) => void;
  /** Reset all joint rotations and root transform before applying a pose */
  resetPose: () => void;
  /** Dispose all geometries and materials created by this rig */
  dispose: () => void;
}

interface TaggedMeshEntry {
  mesh: THREE.Mesh;
  baseMaterial: THREE.MeshStandardMaterial;
  muscleTags: MuscleGroupKey[];
}

/**
 * Helper to create a smooth anatomical LatheGeometry along the Y axis.
 * profilePoints: array of [radius, y] pairs from bottom to top.
 */
function createSculptedSegment(
  profilePoints: Array<[number, number]>,
  radialSegments = 24,
  scaleX = 1,
  scaleZ = 1,
): THREE.LatheGeometry {
  const pts = profilePoints.map(([r, y]) => new THREE.Vector2(Math.max(0.0005, r), y));
  const geo = new THREE.LatheGeometry(pts, radialSegments);
  if (scaleX !== 1 || scaleZ !== 1) {
    geo.scale(scaleX, 1, scaleZ);
  }
  geo.computeVertexNormals();
  return geo;
}

function createDumbbell(
  geometries: THREE.BufferGeometry[],
  metalMat: THREE.MeshStandardMaterial,
  rubberMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const group = new THREE.Group();

  const handleGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.14, 14);
  handleGeo.rotateZ(Math.PI / 2);
  geometries.push(handleGeo);
  const handle = new THREE.Mesh(handleGeo, metalMat);
  handle.castShadow = true;
  group.add(handle);

  const plateGeo = new THREE.CylinderGeometry(0.052, 0.052, 0.036, 8);
  plateGeo.rotateZ(Math.PI / 2);
  geometries.push(plateGeo);

  const leftPlate = new THREE.Mesh(plateGeo, rubberMat);
  leftPlate.position.x = -0.072;
  leftPlate.castShadow = true;
  group.add(leftPlate);

  const rightPlate = new THREE.Mesh(plateGeo, rubberMat);
  rightPlate.position.x = 0.072;
  rightPlate.castShadow = true;
  group.add(rightPlate);

  const collarGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.016, 12);
  collarGeo.rotateZ(Math.PI / 2);
  geometries.push(collarGeo);

  const collarL = new THREE.Mesh(collarGeo, metalMat);
  collarL.position.x = -0.048;
  group.add(collarL);

  const collarR = new THREE.Mesh(collarGeo, metalMat);
  collarR.position.x = 0.048;
  group.add(collarR);

  return group;
}

function createSneaker(
  side: 1 | -1,
  geometries: THREE.BufferGeometry[],
  upperMat: THREE.MeshStandardMaterial,
  soleMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const shoe = new THREE.Group();

  // Cushioned midsole
  const soleGeo = new THREE.BoxGeometry(0.092, 0.03, 0.245);
  geometries.push(soleGeo);
  const sole = new THREE.Mesh(soleGeo, soleMat);
  sole.position.set(0, -0.055, 0.052);
  sole.castShadow = true;
  sole.receiveShadow = true;
  shoe.add(sole);

  // Rounded toe bumper
  const toeSoleGeo = new THREE.CylinderGeometry(0.045, 0.046, 0.03, 16);
  geometries.push(toeSoleGeo);
  const toeSole = new THREE.Mesh(toeSoleGeo, soleMat);
  toeSole.position.set(0, -0.055, 0.168);
  toeSole.castShadow = true;
  shoe.add(toeSole);

  // Knit upper foot body
  const upperGeo = new THREE.CapsuleGeometry(0.043, 0.135, 8, 16);
  upperGeo.rotateX(Math.PI / 2);
  upperGeo.scale(1.0, 0.78, 1.0);
  geometries.push(upperGeo);
  const upper = new THREE.Mesh(upperGeo, upperMat);
  upper.position.set(0, -0.026, 0.068);
  upper.castShadow = true;
  shoe.add(upper);

  // Heel collar & teal accent stabilizer
  const heelGeo = new THREE.CylinderGeometry(0.044, 0.046, 0.05, 16);
  geometries.push(heelGeo);
  const heel = new THREE.Mesh(heelGeo, upperMat);
  heel.position.set(0, -0.02, -0.022);
  heel.castShadow = true;
  shoe.add(heel);

  const stripeGeo = new THREE.BoxGeometry(0.095, 0.012, 0.075);
  geometries.push(stripeGeo);
  const stripe = new THREE.Mesh(stripeGeo, accentMat);
  stripe.position.set(side * 0.001, -0.035, 0.01);
  shoe.add(stripe);

  return shoe;
}

export function createAthleteRig(gender: AthleteGender): AthleteRig {
  const isFemale = gender === 'dumar';
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const taggedMeshes: TaggedMeshEntry[] = [];
  const contactMarkers: THREE.Object3D[] = [];

  // Realistic PBR Materials
  const skinMat = new THREE.MeshStandardMaterial({
    color: isFemale ? 0xc48660 : 0xbd7e58,
    roughness: 0.56,
    metalness: 0.02,
    envMapIntensity: 0.55,
  });

  const topMat = new THREE.MeshStandardMaterial({
    color: isFemale ? 0x0f766e : 0x2b3b4e,
    roughness: 0.82,
    metalness: 0.02,
    envMapIntensity: 0.4,
  });

  const shortsMat = new THREE.MeshStandardMaterial({
    color: 0x1a2433,
    roughness: 0.85,
    metalness: 0.02,
    envMapIntensity: 0.35,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x14b8a6,
    roughness: 0.55,
    metalness: 0.05,
  });

  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x17171c,
    roughness: 0.68,
    metalness: 0.04,
  });

  const shoeUpperMat = new THREE.MeshStandardMaterial({
    color: 0x2a3647,
    roughness: 0.78,
    metalness: 0.02,
  });

  const shoeSoleMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.46,
    metalness: 0.02,
  });

  const dumbbellMetalMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.25,
    metalness: 0.85,
  });

  const dumbbellRubberMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.72,
    metalness: 0.08,
  });

  // Materials used when 'Murqaha' (Muscle Focus) tab is active
  const muscleNeutralMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.48,
    metalness: 0.04,
    envMapIntensity: 0.5,
  });

  const muscleActiveMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xb91c1c,
    emissiveIntensity: 0.38,
    roughness: 0.36,
    metalness: 0.06,
    envMapIntensity: 0.65,
  });

  materials.push(
    skinMat,
    topMat,
    shortsMat,
    accentMat,
    hairMat,
    shoeUpperMat,
    shoeSoleMat,
    dumbbellMetalMat,
    dumbbellRubberMat,
    muscleNeutralMat,
    muscleActiveMat,
  );

  const registerMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.MeshStandardMaterial,
    muscleTags: MuscleGroupKey[],
  ): THREE.Mesh => {
    geometries.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    taggedMeshes.push({ mesh, baseMaterial: mat, muscleTags });
    return mesh;
  };

  // Anthropometric dimensions (total height ~1.76m male / ~1.67m female)
  const shoulderHalfW = isFemale ? 0.175 : 0.21;
  const hipHalfW = isFemale ? 0.108 : 0.102;
  const thighLen = isFemale ? 0.41 : 0.43;
  const shinLen = isFemale ? 0.40 : 0.42;
  const upperArmLen = isFemale ? 0.28 : 0.30;
  const forearmLen = isFemale ? 0.25 : 0.27;
  const hipY = thighLen + shinLen + 0.07;

  // Joint Hierarchy
  const root = new THREE.Group();
  const pelvis = new THREE.Group();
  pelvis.position.set(0, hipY, 0);
  root.add(pelvis);

  // Pelvis / Glutes sculpted segment
  const pelvisGeo = createSculptedSegment(
    [
      [0.01, -0.075],
      [isFemale ? 0.135 : 0.128, -0.055],
      [isFemale ? 0.165 : 0.152, -0.005],
      [isFemale ? 0.152 : 0.146, 0.055],
      [isFemale ? 0.132 : 0.138, 0.105],
      [0.01, 0.11],
    ],
    26,
    1.12,
    0.78,
  );
  const pelvisMesh = registerMesh(pelvisGeo, shortsMat, ['glutes', 'core']);
  pelvis.add(pelvisMesh);

  // Subtle sculpted glutes rear volume
  const gluteGeo = new THREE.SphereGeometry(isFemale ? 0.088 : 0.078, 18, 16);
  gluteGeo.scale(1.0, 0.96, 0.85);
  geometries.push(gluteGeo);
  const gluteL = new THREE.Mesh(gluteGeo, shortsMat);
  gluteL.position.set(0.068, -0.018, -0.058);
  gluteL.castShadow = true;
  taggedMeshes.push({ mesh: gluteL, baseMaterial: shortsMat, muscleTags: ['glutes'] });
  pelvis.add(gluteL);

  const gluteR = new THREE.Mesh(gluteGeo, shortsMat);
  gluteR.position.set(-0.068, -0.018, -0.058);
  gluteR.castShadow = true;
  taggedMeshes.push({ mesh: gluteR, baseMaterial: shortsMat, muscleTags: ['glutes'] });
  pelvis.add(gluteR);

  // Waistband accent ring
  const bandGeo = new THREE.TorusGeometry(isFemale ? 0.134 : 0.14, 0.011, 10, 28);
  bandGeo.rotateX(Math.PI / 2);
  bandGeo.scale(1.1, 0.76, 1);
  geometries.push(bandGeo);
  const waistband = new THREE.Mesh(bandGeo, accentMat);
  waistband.position.y = 0.095;
  pelvis.add(waistband);

  // Spine & Lower Torso (Core / Abs)
  const spine = new THREE.Group();
  spine.position.set(0, 0.095, 0);
  pelvis.add(spine);

  const abdomenGeo = createSculptedSegment(
    [
      [0.01, -0.01],
      [isFemale ? 0.128 : 0.138, 0.01],
      [isFemale ? 0.118 : 0.136, 0.085],
      [isFemale ? 0.136 : 0.156, 0.17],
      [0.01, 0.185],
    ],
    26,
    1.1,
    0.76,
  );
  const abdomenMesh = registerMesh(abdomenGeo, topMat, ['core', 'back']);
  spine.add(abdomenMesh);

  // Upper Torso / Chest / Lats
  const chest = new THREE.Group();
  chest.position.set(0, 0.16, 0);
  spine.add(chest);

  const chestGeo = createSculptedSegment(
    [
      [0.01, -0.02],
      [isFemale ? 0.136 : 0.155, 0.01],
      [isFemale ? 0.155 : 0.182, 0.105],
      [isFemale ? 0.162 : 0.194, 0.19],
      [isFemale ? 0.142 : 0.168, 0.245],
      [0.068, 0.28],
      [0.01, 0.285],
    ],
    28,
    1.12,
    0.72,
  );
  const chestMesh = registerMesh(chestGeo, topMat, ['chest', 'back']);
  chest.add(chestMesh);

  // Sculpted front chest definition (pec/bust contour)
  const pecGeo = new THREE.SphereGeometry(isFemale ? 0.072 : 0.076, 18, 14);
  pecGeo.scale(1.18, 0.88, 0.65);
  geometries.push(pecGeo);
  const pecL = new THREE.Mesh(pecGeo, topMat);
  pecL.position.set(isFemale ? 0.062 : 0.072, 0.155, 0.088);
  pecL.castShadow = true;
  taggedMeshes.push({ mesh: pecL, baseMaterial: topMat, muscleTags: ['chest'] });
  chest.add(pecL);

  const pecR = new THREE.Mesh(pecGeo, topMat);
  pecR.position.set(isFemale ? -0.062 : -0.072, 0.155, 0.088);
  pecR.castShadow = true;
  taggedMeshes.push({ mesh: pecR, baseMaterial: topMat, muscleTags: ['chest'] });
  chest.add(pecR);

  // Upper back scapulae/lat contour
  const backGeo = new THREE.SphereGeometry(isFemale ? 0.075 : 0.088, 16, 14);
  backGeo.scale(1.22, 1.15, 0.55);
  geometries.push(backGeo);
  const backL = new THREE.Mesh(backGeo, topMat);
  backL.position.set(0.068, 0.155, -0.078);
  taggedMeshes.push({ mesh: backL, baseMaterial: topMat, muscleTags: ['back'] });
  chest.add(backL);

  const backR = new THREE.Mesh(backGeo, topMat);
  backR.position.set(-0.068, 0.155, -0.078);
  taggedMeshes.push({ mesh: backR, baseMaterial: topMat, muscleTags: ['back'] });
  chest.add(backR);

  // Back contact marker (for supine poses like glute bridge & dead bug)
  const upperBackMarker = new THREE.Object3D();
  upperBackMarker.position.set(0, 0.16, -0.13);
  chest.add(upperBackMarker);
  contactMarkers.push(upperBackMarker);

  const pelvisBackMarker = new THREE.Object3D();
  pelvisBackMarker.position.set(0, -0.02, -0.125);
  pelvis.add(pelvisBackMarker);
  contactMarkers.push(pelvisBackMarker);

  // Neck & Head
  const neck = new THREE.Group();
  neck.position.set(0, 0.275, 0.005);
  chest.add(neck);

  const neckGeo = new THREE.CylinderGeometry(0.048, 0.056, 0.095, 18);
  const neckMesh = registerMesh(neckGeo, skinMat, []);
  neckMesh.position.y = 0.038;
  neck.add(neckMesh);

  const head = new THREE.Group();
  head.position.set(0, 0.095, 0.008);
  neck.add(head);

  // Sculpted head cranium + jaw
  const headGeo = createSculptedSegment(
    [
      [0.005, -0.015],
      [0.052, 0.005],
      [0.074, 0.045],
      [0.086, 0.10],
      [0.088, 0.155],
      [0.074, 0.20],
      [0.042, 0.222],
      [0.004, 0.228],
    ],
    24,
    0.94,
    1.08,
  );
  const headMesh = registerMesh(headGeo, skinMat, []);
  head.add(headMesh);

  // Subtle nose bridge & ears so camera orientation is instantly readable
  const noseGeo = new THREE.ConeGeometry(0.014, 0.036, 10);
  noseGeo.rotateX(Math.PI / 2.2);
  geometries.push(noseGeo);
  const nose = new THREE.Mesh(noseGeo, skinMat);
  nose.position.set(0, 0.095, 0.095);
  head.add(nose);

  const earGeo = new THREE.SphereGeometry(0.018, 10, 10);
  earGeo.scale(0.45, 1.15, 0.72);
  geometries.push(earGeo);
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.position.set(0.082, 0.105, -0.005);
  head.add(earL);
  const earR = new THREE.Mesh(earGeo, skinMat);
  earR.position.set(-0.082, 0.105, -0.005);
  head.add(earR);

  // Sculpted athletic hair
  const hairCapGeo = new THREE.SphereGeometry(0.091, 22, 18, 0, Math.PI * 2, 0, Math.PI * 0.62);
  hairCapGeo.scale(0.95, 1.08, 1.1);
  geometries.push(hairCapGeo);
  const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
  hairCap.position.set(0, 0.128, -0.008);
  hairCap.rotation.x = -0.22;
  hairCap.castShadow = true;
  head.add(hairCap);

  if (isFemale) {
    // Sleek athletic ponytail bun
    const bunGeo = new THREE.SphereGeometry(0.048, 16, 14);
    geometries.push(bunGeo);
    const bun = new THREE.Mesh(bunGeo, hairMat);
    bun.position.set(0, 0.152, -0.108);
    bun.castShadow = true;
    head.add(bun);

    const bandTieGeo = new THREE.TorusGeometry(0.032, 0.008, 8, 18);
    geometries.push(bandTieGeo);
    const bandTie = new THREE.Mesh(bandTieGeo, accentMat);
    bandTie.position.set(0, 0.145, -0.086);
    bandTie.rotation.x = 0.25;
    head.add(bandTie);
  }

  // Helper to build Left / Right Arm
  const dumbbells: THREE.Group[] = [];
  const buildArm = (side: 1 | -1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * shoulderHalfW, 0.228, 0.0);
    chest.add(shoulder);

    // Deltoid shoulder cap
    const deltGeo = new THREE.SphereGeometry(isFemale ? 0.056 : 0.065, 18, 16);
    deltGeo.scale(0.95, 1.06, 0.96);
    const delt = registerMesh(deltGeo, isFemale ? skinMat : topMat, ['shoulders']);
    delt.position.set(0, -0.008, 0);
    shoulder.add(delt);

    // Sculpted upper arm (biceps + triceps)
    const upperArmGeo = createSculptedSegment(
      [
        [0.01, -upperArmLen - 0.015],
        [isFemale ? 0.036 : 0.042, -upperArmLen],
        [isFemale ? 0.042 : 0.050, -upperArmLen * 0.55],
        [isFemale ? 0.045 : 0.055, -upperArmLen * 0.28],
        [isFemale ? 0.044 : 0.052, -0.01],
        [0.01, 0.01],
      ],
      20,
      0.95,
      1.04,
    );
    const upperArm = registerMesh(upperArmGeo, skinMat, ['arms']);
    shoulder.add(upperArm);

    // Short sleeve cap for male T-shirt
    if (!isFemale) {
      const sleeveGeo = new THREE.CylinderGeometry(0.057, 0.052, 0.115, 18);
      const sleeve = registerMesh(sleeveGeo, topMat, ['shoulders']);
      sleeve.position.y = -0.055;
      shoulder.add(sleeve);
    }

    // Elbow joint
    const elbow = new THREE.Group();
    elbow.position.set(0, -upperArmLen, 0);
    shoulder.add(elbow);

    const elbowCapGeo = new THREE.SphereGeometry(isFemale ? 0.035 : 0.041, 14, 12);
    const elbowCap = registerMesh(elbowCapGeo, skinMat, ['arms']);
    elbow.add(elbowCap);

    // Elbow ground marker (for forearm plank!)
    const elbowFloorMarker = new THREE.Object3D();
    elbowFloorMarker.position.set(0, -0.02, -0.04);
    elbow.add(elbowFloorMarker);
    contactMarkers.push(elbowFloorMarker);

    // Sculpted forearm
    const forearmGeo = createSculptedSegment(
      [
        [0.01, -forearmLen - 0.01],
        [isFemale ? 0.024 : 0.028, -forearmLen],
        [isFemale ? 0.032 : 0.038, -forearmLen * 0.45],
        [isFemale ? 0.037 : 0.044, -forearmLen * 0.18],
        [isFemale ? 0.034 : 0.040, 0.0],
      ],
      18,
      0.94,
      1.04,
    );
    const forearm = registerMesh(forearmGeo, skinMat, ['arms']);
    elbow.add(forearm);

    // Wrist & Hand
    const wrist = new THREE.Group();
    wrist.position.set(0, -forearmLen, 0);
    elbow.add(wrist);

    const handGeo = new THREE.CapsuleGeometry(isFemale ? 0.023 : 0.027, 0.048, 8, 12);
    handGeo.scale(0.65, 1.0, 1.15);
    const hand = registerMesh(handGeo, skinMat, ['arms']);
    hand.position.set(0, -0.042, 0.008);
    wrist.add(hand);

    // Hand contact marker (for push-ups & bird-dog)
    const handMarker = new THREE.Object3D();
    handMarker.position.set(0, -0.075, 0.01);
    wrist.add(handMarker);
    contactMarkers.push(handMarker);

    // Attach sleek studio dumbbell (hidden unless resistance exercise)
    const db = createDumbbell(geometries, dumbbellMetalMat, dumbbellRubberMat);
    db.position.set(0, -0.048, 0.018);
    db.visible = false;
    wrist.add(db);
    dumbbells.push(db);

    return { shoulder, elbow, wrist };
  };

  const armL = buildArm(1);
  const armR = buildArm(-1);

  // Helper to build Left / Right Leg
  const buildLeg = (side: 1 | -1) => {
    const hip = new THREE.Group();
    hip.position.set(side * hipHalfW, -0.03, 0);
    pelvis.add(hip);

    // Upper thigh (quads + hamstrings)
    const thighGeo = createSculptedSegment(
      [
        [0.01, -thighLen - 0.015],
        [isFemale ? 0.056 : 0.060, -thighLen],
        [isFemale ? 0.070 : 0.076, -thighLen * 0.52],
        [isFemale ? 0.082 : 0.086, -thighLen * 0.22],
        [isFemale ? 0.084 : 0.085, 0.0],
        [0.01, 0.02],
      ],
      22,
      0.98,
      1.06,
    );
    const thighMat = isFemale ? shortsMat : skinMat;
    const thigh = registerMesh(thighGeo, thighMat, ['quads', 'legs']);
    hip.add(thigh);

    // Athletic shorts leg sleeve for male
    if (!isFemale) {
      const shortLegGeo = createSculptedSegment(
        [
          [0.080, -thighLen * 0.62],
          [0.086, -thighLen * 0.3],
          [0.090, 0.0],
        ],
        20,
        1.01,
        1.08,
      );
      const shortLeg = registerMesh(shortLegGeo, shortsMat, ['quads', 'glutes', 'legs']);
      hip.add(shortLeg);

      // Teal side trim stripe on shorts
      const trimGeo = new THREE.BoxGeometry(0.012, thighLen * 0.56, 0.018);
      geometries.push(trimGeo);
      const trim = new THREE.Mesh(trimGeo, accentMat);
      trim.position.set(side * 0.088, -thighLen * 0.31, 0);
      hip.add(trim);
    }

    // Knee joint
    const knee = new THREE.Group();
    knee.position.set(0, -thighLen, 0);
    hip.add(knee);

    const kneeCapGeo = new THREE.SphereGeometry(isFemale ? 0.054 : 0.058, 16, 14);
    const kneeCap = registerMesh(kneeCapGeo, isFemale ? shortsMat : skinMat, ['quads', 'legs']);
    knee.add(kneeCap);

    // Knee ground marker (for bird-dog / lunges)
    const kneeMarker = new THREE.Object3D();
    kneeMarker.position.set(0, -0.03, 0.055);
    knee.add(kneeMarker);
    contactMarkers.push(kneeMarker);

    // Sculpted Shin & Calf
    const shinGeo = createSculptedSegment(
      [
        [0.01, -shinLen - 0.01],
        [isFemale ? 0.035 : 0.039, -shinLen],
        [isFemale ? 0.044 : 0.048, -shinLen * 0.62],
        [isFemale ? 0.056 : 0.062, -shinLen * 0.30],
        [isFemale ? 0.052 : 0.056, -0.02],
        [0.01, 0.01],
      ],
      20,
      0.96,
      1.06,
    );
    const shinMat = isFemale ? shortsMat : skinMat;
    const shin = registerMesh(shinGeo, shinMat, ['calves', 'legs']);
    knee.add(shin);

    // Athletic sock cuff
    const sockGeo = new THREE.CylinderGeometry(0.042, 0.040, 0.065, 16);
    geometries.push(sockGeo);
    const sock = new THREE.Mesh(sockGeo, shoeSoleMat);
    sock.position.y = -shinLen + 0.025;
    knee.add(sock);

    // Ankle & Sneaker
    const ankle = new THREE.Group();
    ankle.position.set(0, -shinLen, 0);
    knee.add(ankle);

    const sneaker = createSneaker(side, geometries, shoeUpperMat, shoeSoleMat, accentMat);
    ankle.add(sneaker);

    // Heel and Toe ground markers (ensures flat soles sit perfectly at y=0)
    const heelMarker = new THREE.Object3D();
    heelMarker.position.set(0, -0.070, -0.065);
    ankle.add(heelMarker);
    contactMarkers.push(heelMarker);

    const toeMarker = new THREE.Object3D();
    toeMarker.position.set(0, -0.070, 0.195);
    ankle.add(toeMarker);
    contactMarkers.push(toeMarker);

    return { hip, knee, ankle };
  };

  const legL = buildLeg(1);
  const legR = buildLeg(-1);

  const joints: AthleteJoints = {
    root,
    pelvis,
    spine,
    chest,
    neck,
    head,
    shoulderL: armL.shoulder,
    elbowL: armL.elbow,
    wristL: armL.wrist,
    shoulderR: armR.shoulder,
    elbowR: armR.elbow,
    wristR: armR.wrist,
    hipL: legL.hip,
    kneeL: legL.knee,
    ankleL: legL.ankle,
    hipR: legR.hip,
    kneeR: legR.knee,
    ankleR: legR.ankle,
  };

  const resetPose = () => {
    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    pelvis.position.set(0, hipY, 0);
    pelvis.rotation.set(0, 0, 0);
    spine.rotation.set(0, 0, 0);
    chest.rotation.set(0, 0, 0);
    neck.rotation.set(0, 0, 0);
    head.rotation.set(0, 0, 0);

    joints.shoulderL.rotation.set(0, 0, 0.08);
    joints.elbowL.rotation.set(-0.08, 0, 0);
    joints.wristL.rotation.set(0, 0, 0);

    joints.shoulderR.rotation.set(0, 0, -0.08);
    joints.elbowR.rotation.set(-0.08, 0, 0);
    joints.wristR.rotation.set(0, 0, 0);

    joints.hipL.rotation.set(0, 0, 0.03);
    joints.kneeL.rotation.set(0.04, 0, 0);
    joints.ankleL.rotation.set(0, 0, 0);

    joints.hipR.rotation.set(0, 0, -0.03);
    joints.kneeR.rotation.set(0.04, 0, 0);
    joints.ankleR.rotation.set(0, 0, 0);
  };

  const setMuscleHighlightMode = (enabled: boolean, activeMuscles: MuscleGroupKey[]) => {
    const activeSet = new Set<MuscleGroupKey>(activeMuscles);
    if (activeSet.has('legs')) {
      activeSet.add('quads');
      activeSet.add('calves');
      activeSet.add('glutes');
    }
    for (let i = 0; i < taggedMeshes.length; i++) {
      const entry = taggedMeshes[i];
      if (!enabled) {
        entry.mesh.material = entry.baseMaterial;
      } else {
        const isTarget = entry.muscleTags.some((tag) => activeSet.has(tag));
        entry.mesh.material = isTarget ? muscleActiveMat : muscleNeutralMat;
      }
    }
  };

  const setDumbbellsVisible = (visible: boolean) => {
    for (let i = 0; i < dumbbells.length; i++) {
      dumbbells[i].visible = visible;
    }
  };

  const dispose = () => {
    for (let i = 0; i < geometries.length; i++) {
      geometries[i].dispose();
    }
    for (let i = 0; i < materials.length; i++) {
      materials[i].dispose();
    }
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
