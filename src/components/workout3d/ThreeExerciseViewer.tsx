import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { Loader2, RotateCcw } from 'lucide-react';
import type { MuscleGroupKey, TrainerModelType } from './types';

export interface ThreeExerciseViewerProps {
  assetUrl: string;
  format: 'glb' | 'gltf' | 'fbx';
  trainerType: TrainerModelType;
  animationClipName?: string;
  targetMuscleGroups?: MuscleGroupKey[];
  title: string;
  isPlaying: boolean;
  speedMultiplier: number;
  onLoadSuccess?: (clipNames: string[]) => void;
  onLoadError?: (message: string) => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererStr = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return true;
  }
}

function disposeObjectResources(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
      mesh.geometry.dispose();
    }
    const materials = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
        ? [mesh.material]
        : [];
    for (const mat of materials) {
      const matAny = mat as unknown as Record<string, unknown>;
      for (const prop of [
        'map',
        'normalMap',
        'roughnessMap',
        'metalnessMap',
        'emissiveMap',
        'aoMap',
        'bumpMap',
      ]) {
        const tex = matAny[prop];
        if (tex && tex instanceof THREE.Texture) {
          tex.dispose();
        }
      }
      if (typeof mat.dispose === 'function') {
        mat.dispose();
      }
    }
  });
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(15, 30, 46, 0.38)');
    grad.addColorStop(0.55, 'rgba(15, 30, 46, 0.14)');
    grad.addColorStop(1, 'rgba(15, 30, 46, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();

/**
 * Real Three.js WebGL viewer for GLB, GLTF, and FBX exercise models.
 * Handles lighting, RoomEnvironment, OrbitControls, AnimationMixer playback,
 * looping, pause/resume, playback speed, responsive resizing, and full disposal.
 */
export function ThreeExerciseViewer({
  assetUrl,
  format,
  trainerType,
  animationClipName,
  targetMuscleGroups = [],
  title,
  isPlaying,
  speedMultiplier,
  onLoadSuccess,
  onLoadError,
}: ThreeExerciseViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorText, setErrorText] = useState<string>('');
  const [availableClips, setAvailableClips] = useState<string[]>([]);

  // Keep reactive playback props in refs so React updates never tear down WebGL
  const isPlayingRef = useRef<boolean>(isPlaying);
  const speedRef = useRef<number>(speedMultiplier);
  const onLoadSuccessRef = useRef(onLoadSuccess);
  const onLoadErrorRef = useRef(onLoadError);
  const resetCameraFnRef = useRef<(() => void) | null>(null);
  const actionRef = useRef<THREE.AnimationAction | null>(null);
  const loadedRootRef = useRef<THREE.Object3D | null>(null);
  const muscleGroupsKey = targetMuscleGroups.map((m) => m.toLowerCase()).sort().join(',');

  isPlayingRef.current = isPlaying;
  speedRef.current = speedMultiplier;
  onLoadSuccessRef.current = onLoadSuccess;
  onLoadErrorRef.current = onLoadError;

  useEffect(() => {
    const action = actionRef.current;
    if (action) {
      action.paused = !isPlaying;
      action.timeScale = Math.max(0.25, Math.min(2.5, speedMultiplier || 1));
    }
  }, [isPlaying, speedMultiplier]);

  useEffect(() => {
    const root = loadedRootRef.current;
    if (!root) return;
    const muscleSet = new Set(muscleGroupsKey ? muscleGroupsKey.split(',') : []);
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const meshName = String(mesh.name || '').toLowerCase();
      const isClothingOverlayMesh =
        meshName.includes('overlay') || meshName.includes('muscle_highlight');
      if (!isClothingOverlayMesh) return;
      const matchesTarget =
        muscleSet.size > 0 && Array.from(muscleSet).some((key) => meshName.includes(key));
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        if (mat instanceof THREE.MeshStandardMaterial) {
          mat.emissive.setHex(matchesTarget ? 0xb91c1c : 0x000000);
          mat.emissiveIntensity = matchesTarget ? 0.55 : 0.0;
        }
      }
    });
  }, [muscleGroupsKey, status]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let frameId = 0;
    let isTimerHandle = false;
    let mixer: THREE.AnimationMixer | null = null;
    let loadedRoot: THREE.Object3D | null = null;

    setStatus('loading');
    setErrorText('');
    setAvailableClips([]);
    actionRef.current = null;

    const isSoftwareGl = detectSoftwareWebGL();
    const initialWidth = Math.max(240, container.clientWidth || 400);
    const initialHeight = Math.max(180, container.clientHeight || 295);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      const msg = 'WebGL lagama furi karo qalabkan (browser WebGL error).';
      setStatus('error');
      setErrorText(msg);
      onLoadErrorRef.current?.(msg);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initialWidth, initialHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xeef2f6);
    scene.fog = new THREE.Fog(0xeef2f6, 7, 18);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(36, initialWidth / initialHeight, 0.1, 50);
    const defaultCamPos = new THREE.Vector3(0, 1.35, 3.6);
    const defaultTarget = new THREE.Vector3(0, 0.9, 0);
    camera.position.copy(defaultCamPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(defaultTarget);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 1.4;
    controls.maxDistance = 7.5;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.update();

    resetCameraFnRef.current = () => {
      camera.position.copy(defaultCamPos);
      controls.target.copy(defaultTarget);
      controls.update();
    };

    // Balanced warm/cool 3-point studio lighting rig
    const hemiLight = new THREE.HemisphereLight(0xf1f5f9, 0xcbd5e1, 0.95);
    hemiLight.position.set(0, 10, 0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.85);
    keyLight.position.set(3.2, 5.2, 3.8);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 16;
      const d = 2.4;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe0f2fe, 0.7);
    rimLight.position.set(-3, 2.5, -3);
    scene.add(rimLight);

    // Subtle studio floor, contact shadow & grid (offset cleanly to avoid z-fighting)
    const floorGeo = new THREE.PlaneGeometry(18, 18);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xe6ecf2,
      roughness: 0.9,
      metalness: 0.0,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -0.01;
    floorMesh.receiveShadow = !isSoftwareGl;
    scene.add(floorMesh);

    const grid = new THREE.GridHelper(6, 12, 0xcbd5e1, 0xdbe3ec);
    grid.position.y = 0.0;
    const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
    for (const m of gridMats) {
      m.polygonOffset = true;
      m.polygonOffsetFactor = -1;
      m.polygonOffsetUnits = -1;
    }
    scene.add(grid);

    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(2.0, 2.0);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    });
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.002;
    scene.add(contactShadow);

    const muscleSet = new Set(targetMuscleGroups.map((m) => m.toLowerCase()));

    const attachLoadedModel = (root: THREE.Object3D, clips: THREE.AnimationClip[]) => {
      if (disposed) {
        disposeObjectResources(root);
        return;
      }

      // Normalize height (~1.72m human scale) and ground bottom-center at y = 0
      _box.setFromObject(root);
      _box.getSize(_size);
      const maxAxis = Math.max(_size.x, _size.y, _size.z, 0.001);
      const targetHeight = 1.72;
      const scaleFactor = format === 'fbx' && maxAxis > 20 ? targetHeight / maxAxis : targetHeight / Math.max(_size.y, 0.001);
      root.scale.setScalar(scaleFactor);

      root.updateMatrixWorld(true);
      _box.setFromObject(root);
      _box.getCenter(_center);
      root.position.x -= _center.x;
      root.position.z -= _center.z;
      root.position.y -= _box.min.y;

      // Enable shadows and subtle red highlight ONLY on explicitly named clothing overlay meshes
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        if (!isSoftwareGl) {
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        }
        const meshName = String(mesh.name || '').toLowerCase();
        const isClothingOverlayMesh =
          meshName.includes('overlay') || meshName.includes('muscle_highlight');
        if (isClothingOverlayMesh && muscleSet.size > 0) {
          const matchesTarget = Array.from(muscleSet).some((key) => meshName.includes(key));
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of mats) {
            if (mat instanceof THREE.MeshStandardMaterial) {
              mat.emissive.setHex(matchesTarget ? 0xb91c1c : 0x000000);
              mat.emissiveIntensity = matchesTarget ? 0.55 : 0.0;
            }
          }
        }
      });

      loadedRoot = root;
      loadedRootRef.current = root;
      scene.add(root);

      const clipNames = clips.map((c) => c.name || 'Unnamed');
      setAvailableClips(clipNames);

      if (clips.length > 0) {
        mixer = new THREE.AnimationMixer(root);
        let selectedClip: THREE.AnimationClip | undefined;
        if (animationClipName) {
          const targetLower = animationClipName.trim().toLowerCase();
          selectedClip = clips.find((c) => c.name.trim().toLowerCase() === targetLower);
        }
        if (!selectedClip) {
          selectedClip = clips[0];
        }
        const action = mixer.clipAction(selectedClip);
        action.setLoop(THREE.LoopRepeat, Infinity);
        action.timeScale = Math.max(0.25, Math.min(2.5, speedRef.current || 1));
        action.paused = !isPlayingRef.current;
        action.play();
        actionRef.current = action;
      }

      setStatus('ready');
      onLoadSuccessRef.current?.(clipNames);
    };

    const handleLoadFailure = (err: unknown) => {
      if (disposed) return;
      const rawMsg = err instanceof Error ? err.message : 'Faylka 3D lama soo dejin karin.';
      setStatus('error');
      setErrorText(rawMsg);
      onLoadErrorRef.current?.(rawMsg);
    };

    // Load real external asset using GLTFLoader or FBXLoader
    const manager = new THREE.LoadingManager();
    if (format === 'fbx') {
      const loader = new FBXLoader(manager);
      loader.load(
        assetUrl,
        (fbxGroup) => {
          attachLoadedModel(fbxGroup, fbxGroup.animations || []);
        },
        undefined,
        handleLoadFailure,
      );
    } else {
      const loader = new GLTFLoader(manager);
      loader.load(
        assetUrl,
        (gltf) => {
          attachLoadedModel(gltf.scene, gltf.animations || []);
        },
        undefined,
        handleLoadFailure,
      );
    }

    const resizeObserver = new ResizeObserver((entries) => {
      if (disposed) return;
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(240, Math.floor(entry.contentRect.width));
      const h = Math.max(180, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const clock = new THREE.Clock();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const syncState = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (syncState === gl.UNSIGNALED) {
            isTimerHandle = true;
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            isTimerHandle = true;
            frameId = window.setTimeout(cb, 80);
          }
        };
        isTimerHandle = true;
        frameId = window.setTimeout(poll, 5);
      } else {
        isTimerHandle = true;
        frameId = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.05);
      if (mixer && isPlayingRef.current) {
        mixer.update(delta);
      }
      controls.update();
      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        isTimerHandle = false;
        frameId = requestAnimationFrame(tick);
      }
    };

    isTimerHandle = false;
    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      resetCameraFnRef.current = null;
      actionRef.current = null;
      loadedRootRef.current = null;
      if (isTimerHandle) {
        window.clearTimeout(frameId);
      } else {
        cancelAnimationFrame(frameId);
      }
      resizeObserver.disconnect();
      controls.dispose();
      if (mixer && loadedRoot) {
        mixer.stopAllAction();
        mixer.uncacheRoot(loadedRoot);
      }
      if (loadedRoot) {
        disposeObjectResources(loadedRoot);
      }
      floorGeo.dispose();
      floorMat.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      shadowTex.dispose();
      grid.geometry.dispose();
      for (const m of gridMats) m.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [assetUrl, format, trainerType, animationClipName]);

  return (
    <div className="relative w-full h-full bg-[#EEF2F6]">
      <div
        ref={containerRef}
        className="w-full h-full"
        aria-label={`${title} — ${format.toUpperCase()} 3D viewer`}
      />

      {status === 'loading' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#EEF2F6] text-slate-700">
          <Loader2 className="w-6 h-6 animate-spin text-[#0D9488]" />
          <div className="text-xs font-bold">
            Waxaa la soo dejinayaa qaabka 3D ({format.toUpperCase()})...
          </div>
        </div>
      )}

      {status === 'error' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-5 text-center bg-slate-100 text-slate-700">
          <div className="text-xs font-extrabold text-red-700">
            Faylka 3D lama furi karin ({format.toUpperCase()})
          </div>
          <p className="text-[11px] text-slate-600 max-w-xs leading-relaxed">
            {errorText || 'Hubi in faylka 3D uu sax yahay oo heli karo.'}
          </p>
        </div>
      )}

      {status === 'ready' && (
        <div className="absolute bottom-2.5 left-2.5 flex items-center gap-2">
          <button
            type="button"
            onClick={(ev) => {
              ev.stopPropagation();
              resetCameraFnRef.current?.();
            }}
            className="min-h-[32px] px-2.5 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-[#13202E] hover:border-[#0D9488] flex items-center gap-1 shadow-xs"
            title="Kamarada dib u celi"
          >
            <RotateCcw className="w-3 h-3" />
            Dib u eeg
          </button>
          {availableClips.length > 0 && (
            <span className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-[10px] font-semibold text-slate-600">
              {format.toUpperCase()} · {availableClips.length} clip
            </span>
          )}
        </div>
      )}
    </div>
  );
}
