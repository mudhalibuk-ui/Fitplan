import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export interface StudioStage {
  scene: THREE.Scene;
  floorMat: THREE.Group;
  standingPad: THREE.Mesh;
  contactShadow: THREE.Mesh;
  setFloorMode: (usesMat: boolean) => void;
  dispose: () => void;
}

export function detectSoftwareWebGL(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const name = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    return /swiftshader|llvmpipe|mesa/i.test(name);
  } catch {
    return false;
  }
}

function createRadialShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(15, 23, 42, 0.28)');
    grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.12)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createStudioStage(
  renderer: THREE.WebGLRenderer,
  enableShadows: boolean,
  enableEnvironment = true,
): StudioStage {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf3f6fa);
  scene.fog = new THREE.Fog(0xf3f6fa, 5.2, 11.5);

  // Studio environment reflections (safely guarded for mobile GPUs)
  let envTarget: THREE.WebGLRenderTarget | null = null;
  if (enableEnvironment) {
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envTarget.texture;
      scene.environmentIntensity = 0.65;
      pmrem.dispose();
    } catch {
      envTarget = null;
    }
  }

  // Three-point studio lighting + Hemisphere ambient gradient
  const hemi = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, envTarget ? 0.85 : 1.15);
  hemi.position.set(0, 8, 0);
  scene.add(hemi);

  // Warm main key light (front-right-top)
  const keyLight = new THREE.DirectionalLight(0xfff8ed, envTarget ? 1.55 : 1.85);
  keyLight.position.set(2.8, 4.6, 3.2);
  if (enableShadows) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 14;
    keyLight.shadow.camera.left = -2.2;
    keyLight.shadow.camera.right = 2.2;
    keyLight.shadow.camera.top = 2.4;
    keyLight.shadow.camera.bottom = -1.8;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
  }
  scene.add(keyLight);

  // Soft cool fill light (left)
  const fillLight = new THREE.DirectionalLight(0xdbeafe, envTarget ? 0.72 : 0.95);
  fillLight.position.set(-3.2, 2.5, 2.2);
  scene.add(fillLight);

  // Crisp studio rim light (back) to separate silhouette from bright backdrop
  const rimLight = new THREE.DirectionalLight(0xffffff, 0.9);
  rimLight.position.set(-1.2, 3.4, -3.5);
  scene.add(rimLight);

  // Seamless studio floor receiving soft shadows
  const floorGeo = new THREE.PlaneGeometry(24, 24);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMaterial = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.92,
    metalness: 0.0,
  });
  geometries.push(floorGeo);
  materials.push(floorMaterial);
  const floor = new THREE.Mesh(floorGeo, floorMaterial);
  floor.receiveShadow = true;
  scene.add(floor);

  // Subtle architectural studio ring on floor for depth cues
  const ringGeo = new THREE.RingGeometry(1.18, 1.21, 48);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xdbe3ee,
    transparent: true,
    opacity: 0.7,
  });
  geometries.push(ringGeo);
  materials.push(ringMat);
  const studioRing = new THREE.Mesh(ringGeo, ringMat);
  studioRing.position.y = 0.002;
  scene.add(studioRing);

  // Aqua-Teal Exercise Yoga Mat (for floor exercises)
  const floorMat = new THREE.Group();
  const matBodyGeo = new THREE.BoxGeometry(2.05, 0.016, 0.86);
  const matBodyMat = new THREE.MeshStandardMaterial({
    color: 0x2dd4bf,
    roughness: 0.84,
    metalness: 0.02,
  });
  geometries.push(matBodyGeo);
  materials.push(matBodyMat);
  const matMesh = new THREE.Mesh(matBodyGeo, matBodyMat);
  matMesh.position.y = 0.008;
  matMesh.receiveShadow = true;
  floorMat.add(matMesh);

  const matBorderGeo = new THREE.BoxGeometry(2.09, 0.012, 0.90);
  const matBorderMat = new THREE.MeshStandardMaterial({
    color: 0x0d9488,
    roughness: 0.88,
    metalness: 0.02,
  });
  geometries.push(matBorderGeo);
  materials.push(matBorderMat);
  const matBorder = new THREE.Mesh(matBorderGeo, matBorderMat);
  matBorder.position.y = 0.006;
  matBorder.receiveShadow = true;
  floorMat.add(matBorder);
  scene.add(floorMat);

  // Sleek subtle circular studio pad for standing exercises
  const padGeo = new THREE.CylinderGeometry(0.76, 0.78, 0.008, 40);
  const padMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.88,
    metalness: 0.02,
  });
  geometries.push(padGeo);
  materials.push(padMat);
  const standingPad = new THREE.Mesh(padGeo, padMat);
  standingPad.position.y = 0.004;
  standingPad.receiveShadow = true;
  scene.add(standingPad);

  // Soft baked radial contact shadow directly beneath athlete
  const shadowTex = createRadialShadowTexture();
  textures.push(shadowTex);
  const shadowGeo = new THREE.PlaneGeometry(1.5, 1.5);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.82,
  });
  geometries.push(shadowGeo);
  materials.push(shadowMat);
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.019;
  scene.add(contactShadow);

  const setFloorMode = (usesMat: boolean) => {
    floorMat.visible = usesMat;
    standingPad.visible = !usesMat;
    contactShadow.position.y = usesMat ? 0.0185 : 0.0095;
    contactShadow.scale.set(usesMat ? 1.35 : 0.92, 1, usesMat ? 0.72 : 0.92);
  };

  setFloorMode(false);

  const dispose = () => {
    if (envTarget) envTarget.dispose();
    for (let i = 0; i < geometries.length; i++) geometries[i].dispose();
    for (let i = 0; i < materials.length; i++) materials[i].dispose();
    for (let i = 0; i < textures.length; i++) textures[i].dispose();
  };

  return {
    scene,
    floorMat,
    standingPad,
    contactShadow,
    setFloorMode,
    dispose,
  };
}
