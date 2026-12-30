import {
  ArrowLeft,
  Camera,
  ChevronDown,
  ChevronUp,
  Download,
  Move,
  RotateCcw,
  Ruler,
  Upload,
} from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  buildCraftModel,
  buildRoomStage,
  disposeObject3D,
  resolveFinishColors,
  type LightingMood,
  type RoomEnvironmentType,
} from '../three/craftModels.ts';
import { formatCurrency, type AppRoute, type Product } from '../lib/types.ts';

interface ARStudioViewProps {
  products: Product[];
  initialProductId?: string;
  onNavigate: (next: AppRoute) => void;
  onAddToCart: (product: Product, finish: string) => void;
}

type BackdropMode = RoomEnvironmentType | 'camera' | 'photo';

const MOOD_PRESETS: Record<
  LightingMood,
  { keyColor: number; keyIntensity: number; hemiSky: number; hemiGround: number; hemiIntensity: number; exposure: number; bg: number }
> = {
  morning: {
    keyColor: 0xfff6e5,
    keyIntensity: 2.1,
    hemiSky: 0xdce7f5,
    hemiGround: 0xa69b8d,
    hemiIntensity: 0.9,
    exposure: 1.08,
    bg: 0xeae8e2,
  },
  overcast: {
    keyColor: 0xf4f6fa,
    keyIntensity: 1.6,
    hemiSky: 0xe3e8ef,
    hemiGround: 0xb0b2b5,
    hemiIntensity: 1.15,
    exposure: 1.0,
    bg: 0xe4e6e8,
  },
  evening: {
    keyColor: 0xffd29a,
    keyIntensity: 1.4,
    hemiSky: 0x6f82a3,
    hemiGround: 0x453b32,
    hemiIntensity: 0.6,
    exposure: 0.96,
    bg: 0x3b3d42,
  },
};

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function ARStudioView({
  products,
  initialProductId,
  onNavigate,
  onAddToCart,
}: ARStudioViewProps) {
  const activeCatalog = useMemo(
    () => products.filter((p) => p.status !== 'archived'),
    [products],
  );
  const [selectedId, setSelectedId] = useState(
    initialProductId && activeCatalog.some((p) => p.id === initialProductId)
      ? initialProductId
      : activeCatalog[0]?.id || '',
  );
  const product = useMemo(
    () => activeCatalog.find((p) => p.id === selectedId) || activeCatalog[0],
    [activeCatalog, selectedId],
  );

  const [selectedFinish, setSelectedFinish] = useState(
    product?.finishes[0] || 'Ash Ivory',
  );
  const [backdropMode, setBackdropMode] = useState<BackdropMode>('gallery');
  const [mood, setMood] = useState<LightingMood>('morning');
  const [scale, setScale] = useState(1.0);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [showDimensions, setShowDimensions] = useState(false);
  const [moveMode, setMoveMode] = useState(false);
  const [dockExpanded, setDockExpanded] = useState(true);
  const [cameraError, setCameraError] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const stateRef = useRef({
    modelType: product?.modelType || 'vase',
    finish: selectedFinish,
    backdropMode,
    mood,
    scale,
    rotationDeg,
    showDimensions,
    moveMode,
  });

  const sceneApiRef = useRef<{
    rebuildModel: () => void;
    rebuildRoom: () => void;
    applyMood: () => void;
    applyTransform: () => void;
    resetView: () => void;
    captureSnapshot: () => void;
  } | null>(null);

  useEffect(() => {
    if (product && !product.finishes.includes(selectedFinish)) {
      setSelectedFinish(product.finishes[0] || 'Standard');
    }
  }, [product, selectedFinish]);

  useEffect(() => {
    const prev = stateRef.current;
    const modelChanged =
      prev.modelType !== (product?.modelType || 'vase') ||
      prev.finish !== selectedFinish;
    const roomChanged = prev.backdropMode !== backdropMode;
    const moodChanged = prev.mood !== mood;

    stateRef.current = {
      modelType: product?.modelType || 'vase',
      finish: selectedFinish,
      backdropMode,
      mood,
      scale,
      rotationDeg,
      showDimensions,
      moveMode,
    };

    const api = sceneApiRef.current;
    if (!api) return;
    if (modelChanged) api.rebuildModel();
    if (roomChanged) api.rebuildRoom();
    if (moodChanged) api.applyMood();
    api.applyTransform();
  }, [product, selectedFinish, backdropMode, mood, scale, rotationDeg, showDimensions, moveMode]);

  // Keyboard shortcut H to toggle dock
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') {
        setDockExpanded((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Stop webcam stream on mode switch or unmount
  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    return () => {
      stopCamera();
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    };
  }, [photoUrl]);

  const enableCameraAR = async () => {
    setCameraError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Camera access is not available in this browser. Try Upload Room Photo instead.');
      return;
    }
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setBackdropMode('camera');
    } catch {
      setCameraError('Camera permission was declined. Use Gallery, Console, or Upload Photo to visualize.');
    }
  };

  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopCamera();
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    const nextUrl = URL.createObjectURL(file);
    setPhotoUrl(nextUrl);
    setCameraError('');
    setBackdropMode('photo');
  };

  // Mount Three.js Scene ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 560);
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    const onContextRestored = () => requestRender();
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      38,
      (container.clientWidth || 800) / Math.max(1, container.clientHeight || 560),
      0.1,
      50,
    );
    camera.position.set(1.5, 1.15, 2.35);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.36, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 0.9;
    controls.maxDistance = 5.5;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;

    // 3-point warm/cool lighting rig
    const keyLight = new THREE.DirectionalLight(0xfff6e5, 2.1);
    keyLight.position.set(2.8, 4.2, 2.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.left = -2.5;
    keyLight.shadow.camera.right = 2.5;
    keyLight.shadow.camera.top = 2.5;
    keyLight.shadow.camera.bottom = -2.5;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 14;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight(0xdce7f5, 0xa69b8d, 0.9);
    scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(0xeef3ff, 0.85);
    rimLight.position.set(-2.5, 2.4, -2.5);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Object anchor group
    const anchor = new THREE.Group();
    scene.add(anchor);

    let currentModel: THREE.Group | null = null;
    let currentRoom: THREE.Group | null = null;
    let dimHelper: THREE.BoxHelper | null = null;

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        controls.update();
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (renderDirty && !disposed) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    controls.addEventListener('change', requestRender);

    const rebuildModel = () => {
      if (currentModel) {
        anchor.remove(currentModel);
        disposeObject3D(currentModel);
      }
      if (dimHelper) {
        scene.remove(dimHelper);
        dimHelper.dispose();
        dimHelper = null;
      }
      currentModel = buildCraftModel(
        stateRef.current.modelType,
        stateRef.current.finish,
        maxAniso,
        isSoftwareGl,
      );
      anchor.add(currentModel);
      applyTransform();
      requestRender();
    };

    const rebuildRoom = () => {
      if (currentRoom) {
        scene.remove(currentRoom);
        disposeObject3D(currentRoom);
        currentRoom = null;
      }
      const mode = stateRef.current.backdropMode;
      if (mode === 'camera' || mode === 'photo') {
        scene.background = null;
        scene.fog = null;
        renderer.setClearColor(0x000000, 0);
      } else {
        currentRoom = buildRoomStage(mode, maxAniso, isSoftwareGl);
        scene.add(currentRoom);
        applyMood();
      }
      requestRender();
    };

    const applyMood = () => {
      const preset = MOOD_PRESETS[stateRef.current.mood];
      keyLight.color.setHex(preset.keyColor);
      keyLight.intensity = preset.keyIntensity;
      hemiLight.color.setHex(preset.hemiSky);
      hemiLight.groundColor.setHex(preset.hemiGround);
      hemiLight.intensity = preset.hemiIntensity;
      renderer.toneMappingExposure = preset.exposure;
      if (stateRef.current.backdropMode !== 'camera' && stateRef.current.backdropMode !== 'photo') {
        scene.background = new THREE.Color(preset.bg);
        scene.fog = new THREE.Fog(preset.bg, 7.5, 18);
      }
      requestRender();
    };

    const applyTransform = () => {
      anchor.scale.setScalar(stateRef.current.scale);
      anchor.rotation.y = THREE.MathUtils.degToRad(stateRef.current.rotationDeg);
      if (currentModel) {
        if (stateRef.current.showDimensions) {
          if (!dimHelper) {
            dimHelper = new THREE.BoxHelper(anchor, 0x1f3044);
            scene.add(dimHelper);
          } else {
            dimHelper.setFromObject(anchor);
            dimHelper.visible = true;
          }
        } else if (dimHelper) {
          dimHelper.visible = false;
        }
      }
      controls.enabled = !stateRef.current.moveMode;
      requestRender();
    };

    const resetView = () => {
      anchor.position.set(0, 0, 0);
      camera.position.set(1.5, 1.15, 2.35);
      controls.target.set(0, 0.36, 0);
      controls.update();
      requestRender();
    };

    const captureSnapshot = () => {
      renderer.render(scene, camera);
      const dataUrl = renderer.domElement.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `karigari-${stateRef.current.modelType}.png`;
      link.href = dataUrl;
      link.click();
    };

    // Drag-to-reposition on horizontal plane when Move mode is active
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hitPoint = new THREE.Vector3();
    let dragging = false;

    const onPointerDown = (e: PointerEvent) => {
      if (!stateRef.current.moveMode) return;
      dragging = true;
      updateAnchorFromPointer(e);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging || !stateRef.current.moveMode) return;
      updateAnchorFromPointer(e);
    };
    const onPointerUp = () => {
      dragging = false;
    };
    const updateAnchorFromPointer = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
        anchor.position.x = THREE.MathUtils.clamp(hitPoint.x, -1.1, 1.1);
        anchor.position.z = THREE.MathUtils.clamp(hitPoint.z, -0.5, 0.5);
        if (dimHelper && dimHelper.visible) dimHelper.setFromObject(anchor);
        requestRender();
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    sceneApiRef.current = {
      rebuildModel,
      rebuildRoom,
      applyMood,
      applyTransform,
      resetView,
      captureSnapshot,
    };

    rebuildRoom();
    rebuildModel();
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    const onResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 800;
      const h = Math.max(1, container.clientHeight || 560);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      if (currentModel) disposeObject3D(currentModel);
      if (currentRoom) disposeObject3D(currentRoom);
      if (dimHelper) dimHelper.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneApiRef.current = null;
    };
  }, []);

  if (!product) {
    return null;
  }

  const scaledW = Math.round(product.widthCm * scale);
  const scaledD = Math.round(product.depthCm * scale);
  const scaledH = Math.round(product.heightCm * scale);

  return (
    <main className="relative w-full h-[calc(100vh-74px)] min-h-[560px] overflow-hidden bg-[#ECE5D8]">
      {/* Live Camera AR Video Backdrop */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
          backdropMode === 'camera' ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Uploaded Room Photo AR Backdrop */}
      {backdropMode === 'photo' && photoUrl && (
        <img
          src={photoUrl}
          alt="Uploaded room backdrop"
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}

      {/* Isolated Three.js Canvas Mount */}
      <div
        ref={mountRef}
        className={`absolute inset-0 w-full h-full ${
          moveMode ? 'cursor-move' : 'cursor-grab active:cursor-grabbing'
        }`}
      />

      {webglUnavailable && (
        <div className="absolute inset-0 flex items-center justify-center bg-canvas p-8 text-center">
          <div className="max-w-sm">
            <h1 className="font-display text-3xl text-ink mb-2">
              3D preview unavailable
            </h1>
            <p className="text-sm text-ink-muted">
              WebGL is disabled in this browser. View the product photography and
              dimensions on the product detail page.
            </p>
          </div>
        </div>
      )}

      {/* Minimal Top-Left Spec Overlay (solid surface, zero backdrop-blur over WebGL) */}
      <div className="absolute top-4 left-4 z-10 bg-surface/95 border border-hairline px-4 py-3 max-w-xs">
        <button
          type="button"
          onClick={() => onNavigate({ view: 'product', productId: product.id })}
          className="inline-flex items-center gap-1.5 text-xs text-ink-muted hover:text-ink cursor-pointer mb-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Product Details</span>
        </button>
        <h1 className="font-display text-2xl leading-tight font-medium text-ink">
          {product.name}
        </h1>
        <p className="text-xs text-ink-muted font-mono tabular-nums mt-1">
          {scaledW} &times; {scaledD} &times; {scaledH} cm &middot;{' '}
          {formatCurrency(product.price)}
        </p>
        {cameraError && (
          <p className="text-xs text-danger mt-2">{cameraError}</p>
        )}
      </div>

      {/* Minimal Top-Right Primary Action */}
      <div className="absolute top-4 right-4 z-10 flex items-center gap-2">
        <button
          type="button"
          onClick={() => sceneApiRef.current?.captureSnapshot()}
          aria-label="Download AR snapshot"
          className="p-2.5 bg-surface/95 border border-hairline text-ink hover:border-ink transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onAddToCart(product, selectedFinish)}
          disabled={product.stock <= 0}
          className="px-4 py-2.5 bg-accent text-white text-xs font-medium hover:bg-accent-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
        >
          {product.stock <= 0 ? 'Sold Out' : 'Add to Bag'}
        </button>
      </div>

      {/* Hidden photo upload input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handlePhotoUpload}
        className="hidden"
      />

      {/* Unified Collapsible Bottom Control Dock */}
      <div
        className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(960px,94vw)] transition-transform duration-300 ease-out"
        style={{
          transform: dockExpanded
            ? 'translate(-50%, 0)'
            : 'translate(-50%, calc(100% - 34px))',
        }}
      >
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setDockExpanded((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-surface/95 border border-b-0 border-hairline text-xs font-medium text-ink hover:bg-mineral cursor-pointer"
          >
            {dockExpanded ? (
              <>
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Hide Controls</span>
              </>
            ) : (
              <>
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Show Controls</span>
              </>
            )}
          </button>
        </div>

        <div className="bg-surface/95 border border-hairline px-5 py-4 space-y-3">
          {/* Row 1: Piece selector, Backdrop mode, Camera/Upload */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <label htmlFor="ar-product" className="text-xs text-ink-muted shrink-0">
                Piece
              </label>
              <select
                id="ar-product"
                value={selectedId}
                onChange={(e) => {
                  const next = activeCatalog.find((p) => p.id === e.target.value);
                  setSelectedId(e.target.value);
                  if (next) setSelectedFinish(next.finishes[0] || 'Standard');
                }}
                className="px-2.5 py-1.5 bg-canvas border border-hairline text-xs text-ink max-w-[200px] truncate"
              >
                {activeCatalog.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1 overflow-x-auto">
              {(
                [
                  { id: 'gallery', label: 'Gallery' },
                  { id: 'console', label: 'Console' },
                  { id: 'plaster', label: 'Shelf' },
                ] as const
              ).map((room) => (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => {
                    stopCamera();
                    setCameraError('');
                    setBackdropMode(room.id);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    backdropMode === room.id
                      ? 'bg-accent text-white border-accent'
                      : 'bg-canvas text-ink-muted border-hairline hover:text-ink'
                  }`}
                >
                  {room.label}
                </button>
              ))}

              <button
                type="button"
                onClick={() => {
                  enableCameraAR().catch(() => {});
                }}
                className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  backdropMode === 'camera'
                    ? 'bg-accent text-white border-accent'
                    : 'bg-canvas text-ink-muted border-hairline hover:text-ink'
                }`}
              >
                <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                <span>AR Camera</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  backdropMode === 'photo'
                    ? 'bg-accent text-white border-accent'
                    : 'bg-canvas text-ink-muted border-hairline hover:text-ink'
                }`}
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Room Photo</span>
              </button>
            </div>
          </div>

          {/* Row 2: Finishes, Lighting, Scale, Rotate, Move/Bounds */}
          <div className="pt-3 border-t border-hairline flex flex-wrap items-center justify-between gap-4">
            {/* Finish swatches */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-ink-muted">Finish</span>
              <div className="flex items-center gap-1.5">
                {product.finishes.map((finish) => {
                  const swatch = resolveFinishColors(finish);
                  const active = selectedFinish === finish;
                  return (
                    <button
                      key={finish}
                      type="button"
                      title={finish}
                      aria-label={`Select finish ${finish}`}
                      onClick={() => setSelectedFinish(finish)}
                      className={`w-6 h-6 border cursor-pointer transition-transform ${
                        active
                          ? 'border-accent ring-1 ring-accent scale-110'
                          : 'border-hairline hover:scale-105'
                      }`}
                      style={{ backgroundColor: swatch.primary }}
                    />
                  );
                })}
              </div>
            </div>

            {/* Lighting Mood */}
            <div className="flex items-center gap-1">
              {(['morning', 'overcast', 'evening'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMood(m)}
                  className={`px-2.5 py-1 text-xs capitalize border cursor-pointer whitespace-nowrap ${
                    mood === m
                      ? 'bg-ink text-white border-ink'
                      : 'bg-canvas text-ink-muted border-hairline hover:text-ink'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            {/* Scale & Rotation */}
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 text-xs text-ink-muted whitespace-nowrap">
                <span>Scale</span>
                <input
                  type="range"
                  min={0.7}
                  max={1.4}
                  step={0.05}
                  value={scale}
                  onChange={(e) => setScale(Number(e.target.value))}
                  className="w-20 accent-[#9C7A3C]"
                />
                <span className="font-mono tabular-nums text-ink w-8">
                  {scale.toFixed(1)}x
                </span>
              </label>

              <label className="flex items-center gap-2 text-xs text-ink-muted whitespace-nowrap">
                <span>Turn</span>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={5}
                  value={rotationDeg}
                  onChange={(e) => setRotationDeg(Number(e.target.value))}
                  className="w-20 accent-[#9C7A3C]"
                />
              </label>
            </div>

            {/* Interaction Toggles */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMoveMode((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border cursor-pointer whitespace-nowrap ${
                  moveMode
                    ? 'bg-accent text-white border-accent'
                    : 'bg-canvas text-ink-muted border-hairline hover:text-ink'
                }`}
              >
                <Move className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{moveMode ? 'Moving' : 'Place'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowDimensions((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border cursor-pointer whitespace-nowrap ${
                  showDimensions
                    ? 'bg-accent text-white border-accent'
                    : 'bg-canvas text-ink-muted border-hairline hover:text-ink'
                }`}
              >
                <Ruler className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Bounds</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setScale(1);
                  setRotationDeg(0);
                  setMoveMode(false);
                  sceneApiRef.current?.resetView();
                }}
                aria-label="Reset camera and placement"
                className="p-1.5 bg-canvas border border-hairline text-ink-muted hover:text-ink cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
