import * as THREE from 'three';
import type { ModelType } from '../lib/types.ts';

export type RoomEnvironmentType = 'gallery' | 'console' | 'plaster';
export type LightingMood = 'morning' | 'overcast' | 'evening';

const FINISH_PALETTES: Record<string, { primary: string; secondary: string; accent: string }> = {
  'Ash Ivory': { primary: '#CBC8BF', secondary: '#E5E3DC', accent: '#6B675E' },
  'Charcoal Slate': { primary: '#45484D', secondary: '#5F6368', accent: '#27292C' },
  'Raw Limestone': { primary: '#D8D2C5', secondary: '#EBE6DA', accent: '#8F887A' },
  'Smoked Oak': { primary: '#3A3027', secondary: '#E1D9C9', accent: '#B49356' },
  'Natural White Oak': { primary: '#9A7C59', secondary: '#ECE6DA', accent: '#C5A66B' },
  'Ebonized Ash': { primary: '#222120', secondary: '#DFDBD2', accent: '#9D8350' },
  'Indigo & Flax': { primary: '#2B3E54', secondary: '#DFD9CC', accent: '#1E2C3C' },
  'Chalk & Graphite': { primary: '#4A4C50', secondary: '#E8E6E1', accent: '#2D2E31' },
  'Slate Moss': { primary: '#3D5048', secondary: '#DCDAD0', accent: '#283630' },
  'Smoked Indigo': { primary: '#4E6278', secondary: '#9BB0C7', accent: '#2B3A4A' },
  'Clear Mineral': { primary: '#C6D2DC', secondary: '#E7EEF3', accent: '#8FA3B3' },
  'Storm Gray': { primary: '#5E666E', secondary: '#9FA6AD', accent: '#363B40' },
  'Oiled Black Walnut': { primary: '#493122', secondary: '#6A4A35', accent: '#2B1C13' },
  'Ebonized Walnut': { primary: '#25211F', secondary: '#3E3936', accent: '#161413' },
  'Raw Cherry': { primary: '#8A5236', secondary: '#AD6E4D', accent: '#5A321F' },
  'Basalt Charcoal': { primary: '#323539', secondary: '#484D52', accent: '#B89D68' },
  'Chalk Porcelain': { primary: '#E2E0DA', secondary: '#F2F0EC', accent: '#9F8859' },
  Sandstone: { primary: '#B8A893', secondary: '#CFC1AE', accent: '#6B5E4E' },
};

export function resolveFinishColors(finishName: string): {
  primary: string;
  secondary: string;
  accent: string;
} {
  return (
    FINISH_PALETTES[finishName] || {
      primary: '#9E9B93',
      secondary: '#DFDCD5',
      accent: '#3B3D40',
    }
  );
}

function createCanvasTexture(
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  maxAnisotropy: number,
  size = 512,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

function createSpeckledTexture(hex: string, maxAnisotropy: number): THREE.CanvasTexture {
  return createCanvasTexture(
    (ctx, w, h) => {
      ctx.fillStyle = hex;
      ctx.fillRect(0, 0, w, h);
      // Soft mineral wash bands
      for (let i = 0; i < 14; i++) {
        const y = (i / 14) * h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)';
        ctx.fillRect(0, y, w, h / 22);
      }
      // Subtle iron speckles
      let seed = 1337;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      for (let i = 0; i < 1600; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const r = 0.6 + rand() * 1.9;
        ctx.fillStyle = rand() > 0.25 ? 'rgba(38, 34, 30, 0.32)' : 'rgba(255, 252, 246, 0.22)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    maxAnisotropy,
    512,
    2,
    1,
  );
}

function createWoodGrainTexture(baseHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  return createCanvasTexture(
    (ctx, w, h) => {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, w, h);
      let seed = 4242;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      for (let i = 0; i < 140; i++) {
        const y = (i / 140) * h;
        ctx.strokeStyle =
          rand() > 0.4 ? 'rgba(18,12,8,0.18)' : 'rgba(255,235,210,0.08)';
        ctx.lineWidth = 1 + rand() * 2.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        for (let x = 0; x <= w; x += 32) {
          const wave = Math.sin(x * 0.015 + i * 0.2) * (2 + rand() * 2.5);
          ctx.lineTo(x, y + wave);
        }
        ctx.stroke();
      }
    },
    maxAnisotropy,
    512,
    2,
    2,
  );
}

function createHerringboneTexture(
  primaryHex: string,
  stripeHex: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  return createCanvasTexture(
    (ctx, w, h) => {
      ctx.fillStyle = primaryHex;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.10)';
      ctx.lineWidth = 2;
      const step = 12;
      for (let y = -h; y < h * 2; y += step) {
        for (let x = 0; x < w; x += step * 2) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + step, y + step);
          ctx.lineTo(x + step * 2, y);
          ctx.stroke();
        }
      }
      // Woven flax accent stripes
      ctx.fillStyle = stripeHex;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(0, h * 0.16, w, 18);
      ctx.fillRect(0, h * 0.22, w, 10);
      ctx.fillRect(0, h * 0.72, w, 18);
      ctx.fillRect(0, h * 0.78, w, 10);
      ctx.globalAlpha = 1;
    },
    maxAnisotropy,
    512,
    1,
    1,
  );
}

function createContactShadow(radius: number): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
    grad.addColorStop(0, 'rgba(18, 20, 22, 0.44)');
    grad.addColorStop(0.55, 'rgba(18, 20, 22, 0.16)');
    grad.addColorStop(1, 'rgba(18, 20, 22, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2.5, radius * 2.5), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.004;
  mesh.name = 'contact-shadow';
  return mesh;
}

export function buildCraftModel(
  modelType: ModelType,
  finishName: string,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): THREE.Group {
  const group = new THREE.Group();
  group.name = `craft-${modelType}`;
  const colors = resolveFinishColors(finishName);

  const enableShadows = (mesh: THREE.Object3D) => {
    mesh.traverse((child) => {
      if ((child as THREE.Mesh).isMesh && child.name !== 'contact-shadow') {
        child.castShadow = !isSoftwareGl;
        child.receiveShadow = !isSoftwareGl;
      }
    });
  };

  if (modelType === 'vase') {
    const tex = createSpeckledTexture(colors.primary, maxAnisotropy);
    const ceramicMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.82,
      metalness: 0.02,
    });
    const rawFootMat = new THREE.MeshStandardMaterial({
      color: colors.accent,
      roughness: 0.94,
      metalness: 0.0,
    });
    const innerMat = new THREE.MeshStandardMaterial({
      color: 0x262523,
      roughness: 0.9,
      side: THREE.DoubleSide,
    });

    // Main amphora body via LatheGeometry
    const profile = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.145, 0.0),
      new THREE.Vector2(0.16, 0.03),
      new THREE.Vector2(0.22, 0.24),
      new THREE.Vector2(0.26, 0.48),
      new THREE.Vector2(0.23, 0.62),
      new THREE.Vector2(0.13, 0.72),
      new THREE.Vector2(0.115, 0.85),
      new THREE.Vector2(0.155, 0.92),
      new THREE.Vector2(0.142, 0.94),
      new THREE.Vector2(0.105, 0.88),
    ];
    const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 40), ceramicMat);
    group.add(body);

    // Raw unglazed foot ring
    const foot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.152, 0.142, 0.04, 32),
      rawFootMat,
    );
    foot.position.y = 0.02;
    group.add(foot);

    // Recessed neck interior
    const inner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.095, 0.12, 24, 1, true),
      innerMat,
    );
    inner.position.y = 0.88;
    group.add(inner);

    // Twin sculptural ear handles
    [-1, 1].forEach((side) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.115, 0.84, 0),
        new THREE.Vector3(side * 0.27, 0.84, 0),
        new THREE.Vector3(side * 0.30, 0.68, 0),
        new THREE.Vector3(side * 0.225, 0.56, 0),
      ]);
      const handleGeo = new THREE.TubeGeometry(curve, 24, 0.026, 12, false);
      const handle = new THREE.Mesh(handleGeo, ceramicMat);
      handle.scale.set(1, 1, 1.35);
      group.add(handle);
    });

    // Subtle shoulder groove collar
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.125, 0.008, 12, 32),
      rawFootMat,
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.72;
    group.add(collar);

    group.add(createContactShadow(0.28));
  } else if (modelType === 'lamp') {
    const woodTex = createWoodGrainTexture(colors.primary, maxAnisotropy);
    const woodMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.58,
      metalness: 0.04,
    });
    const brassMat = new THREE.MeshPhysicalMaterial({
      color: colors.accent,
      metalness: 0.92,
      roughness: 0.22,
      clearcoat: 0.2,
    });
    const shadeTex = createSpeckledTexture(colors.secondary, maxAnisotropy);
    const shadeMat = new THREE.MeshStandardMaterial({
      map: shadeTex,
      roughness: 0.88,
      metalness: 0.0,
      emissive: new THREE.Color(0xffe1b3),
      emissiveIntensity: 0.18,
      side: THREE.DoubleSide,
    });

    // Turned smoked oak base
    const baseProfile = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.16, 0.0),
      new THREE.Vector2(0.168, 0.03),
      new THREE.Vector2(0.18, 0.14),
      new THREE.Vector2(0.162, 0.28),
      new THREE.Vector2(0.11, 0.39),
      new THREE.Vector2(0.128, 0.44),
      new THREE.Vector2(0.142, 0.46),
      new THREE.Vector2(0.142, 0.48),
      new THREE.Vector2(0.001, 0.48),
    ];
    const base = new THREE.Mesh(new THREE.LatheGeometry(baseProfile, 40), woodMat);
    group.add(base);

    // Machined brushed brass collar
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.108, 0.095, 36),
      brassMat,
    );
    collar.position.y = 0.525;
    group.add(collar);

    // Stem
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.22, 16),
      brassMat,
    );
    stem.position.y = 0.66;
    group.add(stem);

    // Drum linen shade
    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.30, 0.315, 0.44, 48, 1, true),
      shadeMat,
    );
    shade.position.y = 0.80;
    shade.name = 'lamp-shade';
    group.add(shade);

    // Brass top & bottom shade rings
    const ringBottom = new THREE.Mesh(new THREE.TorusGeometry(0.314, 0.006, 8, 48), brassMat);
    ringBottom.rotation.x = Math.PI / 2;
    ringBottom.position.y = 0.58;
    group.add(ringBottom);

    const ringTop = new THREE.Mesh(new THREE.TorusGeometry(0.299, 0.006, 8, 48), brassMat);
    ringTop.rotation.x = Math.PI / 2;
    ringTop.position.y = 1.02;
    group.add(ringTop);

    // Warm glowing interior bulb
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 20, 16),
      new THREE.MeshBasicMaterial({ color: 0xfff0d4 }),
    );
    bulb.position.y = 0.74;
    group.add(bulb);

    group.add(createContactShadow(0.32));
  } else if (modelType === 'throw') {
    const tex = createHerringboneTexture(colors.primary, colors.secondary, maxAnisotropy);
    const fabricMat = new THREE.MeshPhysicalMaterial({
      map: tex,
      roughness: 0.92,
      metalness: 0.0,
      sheen: 0.45,
      sheenRoughness: 0.7,
      sheenColor: new THREE.Color(0xffffff),
    });
    const fringeMat = new THREE.MeshStandardMaterial({
      color: colors.secondary,
      roughness: 0.95,
    });

    // Three softly stacked folded layers sitting on plinth
    const layers = [
      { w: 0.82, d: 0.58, h: 0.085, y: 0.042, rx: 0, ry: 0.02 },
      { w: 0.79, d: 0.56, h: 0.082, y: 0.125, rx: 0, ry: -0.04 },
      { w: 0.75, d: 0.54, h: 0.075, y: 0.20, rx: 0.02, ry: 0.05 },
    ];
    layers.forEach((l) => {
      const shape = new THREE.Shape();
      const hw = l.w / 2;
      const hh = l.h / 2;
      const r = hh * 0.85;
      shape.moveTo(-hw + r, -hh);
      shape.lineTo(hw - r, -hh);
      shape.quadraticCurveTo(hw, -hh, hw, 0);
      shape.quadraticCurveTo(hw, hh, hw - r, hh);
      shape.lineTo(-hw + r, hh);
      shape.quadraticCurveTo(-hw, hh, -hw, 0);
      shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: l.d,
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.012,
        bevelSegments: 4,
      });
      geo.center();
      const mesh = new THREE.Mesh(geo, fabricMat);
      mesh.position.set(0, l.y, 0);
      mesh.rotation.set(l.rx, l.ry, 0);
      group.add(mesh);
    });

    // Draped fringe tassels via InstancedMesh
    const tasselGeo = new THREE.CylinderGeometry(0.005, 0.004, 0.14, 6);
    const tasselCount = 24;
    const tassels = new THREE.InstancedMesh(tasselGeo, fringeMat, tasselCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < tasselCount; i++) {
      const x = -0.34 + (i / (tasselCount - 1)) * 0.68;
      dummy.position.set(x, 0.035, 0.34);
      dummy.rotation.set(Math.PI / 2 - 0.15, (i % 3 - 1) * 0.08, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      tassels.setMatrixAt(i, dummy.matrix);
    }
    tassels.instanceMatrix.needsUpdate = true;
    tassels.computeBoundingSphere();
    group.add(tassels);

    group.add(createContactShadow(0.46));
  } else if (modelType === 'carafe') {
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: colors.primary,
      metalness: 0.05,
      roughness: 0.08,
      transmission: isSoftwareGl ? 0 : 0.85,
      transparent: true,
      opacity: isSoftwareGl ? 0.62 : 0.94,
      ior: 1.5,
      thickness: 0.35,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const waterMat = new THREE.MeshStandardMaterial({
      color: colors.secondary,
      transparent: true,
      opacity: 0.38,
      roughness: 0.12,
      metalness: 0.1,
    });

    const carafeProfile = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.14, 0.0),
      new THREE.Vector2(0.16, 0.05),
      new THREE.Vector2(0.165, 0.36),
      new THREE.Vector2(0.135, 0.46),
      new THREE.Vector2(0.085, 0.54),
      new THREE.Vector2(0.085, 0.72),
      new THREE.Vector2(0.098, 0.75),
    ];
    const carafeGeo = new THREE.LatheGeometry(carafeProfile, 36);
    const pos = carafeGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = pos.getY(i);
      const r = Math.hypot(x, z);
      if (r > 0.02 && y > 0.04) {
        const theta = Math.atan2(z, x);
        const flute = 1 + Math.sin(theta * 20) * 0.025;
        pos.setX(i, x * flute);
        pos.setZ(i, z * flute);
      }
    }
    carafeGeo.computeVertexNormals();

    const carafe = new THREE.Mesh(carafeGeo, glassMat);
    carafe.position.set(-0.14, 0, 0);
    carafe.renderOrder = 2;
    group.add(carafe);

    const water = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.135, 0.30, 28), waterMat);
    water.position.set(-0.14, 0.17, 0);
    water.renderOrder = 1;
    group.add(water);

    // Two matching fluted tumblers
    const tumblerPositions = [
      [0.20, 0.05],
      [0.44, -0.06],
    ];
    tumblerPositions.forEach(([tx, tz]) => {
      const tGeo = new THREE.CylinderGeometry(0.082, 0.074, 0.22, 24, 1, false);
      const tMesh = new THREE.Mesh(tGeo, glassMat);
      tMesh.position.set(tx, 0.11, tz);
      tMesh.renderOrder = 2;
      group.add(tMesh);

      const tWater = new THREE.Mesh(
        new THREE.CylinderGeometry(0.072, 0.068, 0.02, 20),
        waterMat,
      );
      tWater.position.set(tx, 0.02, tz);
      group.add(tWater);
    });

    group.add(createContactShadow(0.38));
  } else if (modelType === 'bowl') {
    const woodTex = createWoodGrainTexture(colors.primary, maxAnisotropy);
    const walnutMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.44,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    const innerMat = new THREE.MeshStandardMaterial({
      color: colors.accent,
      roughness: 0.62,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });

    const outerProfile = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.14, 0.0),
      new THREE.Vector2(0.24, 0.05),
      new THREE.Vector2(0.35, 0.15),
      new THREE.Vector2(0.41, 0.27),
      new THREE.Vector2(0.385, 0.285),
      new THREE.Vector2(0.32, 0.16),
      new THREE.Vector2(0.21, 0.075),
      new THREE.Vector2(0.001, 0.065),
    ];
    const geo = new THREE.LatheGeometry(outerProfile, 64);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      if (r > 0.15 && y > 0.04) {
        const theta = Math.atan2(z, x);
        const wave = Math.sin(theta * 12) * 0.018 * (y / 0.28);
        pos.setY(i, y + wave);
        const flare = 1 + Math.sin(theta * 12) * 0.032 * (y / 0.28);
        pos.setX(i, x * flare);
        pos.setZ(i, z * flare);
      }
    }
    geo.computeVertexNormals();

    const bowl = new THREE.Mesh(geo, walnutMat);
    group.add(bowl);

    // Subtle carved foot ring
    const foot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.14, 0.025, 36),
      innerMat,
    );
    foot.position.y = 0.012;
    group.add(foot);

    group.add(createContactShadow(0.40));
  } else {
    // Slip-cast basalt arch sculpture
    const clayTex = createSpeckledTexture(colors.primary, maxAnisotropy);
    const clayMat = new THREE.MeshStandardMaterial({
      map: clayTex,
      roughness: 0.90,
      metalness: 0.02,
    });
    const brassMat = new THREE.MeshPhysicalMaterial({
      color: colors.accent,
      metalness: 0.9,
      roughness: 0.28,
    });

    const archShape = new THREE.Shape();
    archShape.moveTo(-0.28, 0);
    archShape.lineTo(-0.28, 0.42);
    archShape.absarc(0, 0.42, 0.28, Math.PI, 0, true);
    archShape.lineTo(0.28, 0);
    archShape.lineTo(0.13, 0);
    archShape.lineTo(0.13, 0.40);
    archShape.absarc(0, 0.40, 0.13, 0, Math.PI, false);
    archShape.lineTo(-0.13, 0);
    archShape.closePath();

    const archGeo = new THREE.ExtrudeGeometry(archShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 4,
    });
    archGeo.translate(0, 0.025, -0.07);
    const archMesh = new THREE.Mesh(archGeo, clayMat);
    group.add(archMesh);

    // Corked base pads
    [-0.20, 0.20].forEach((px) => {
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.026, 0.14),
        new THREE.MeshStandardMaterial({ color: 0x6f614d, roughness: 0.95 }),
      );
      pad.position.set(px, 0.013, 0);
      group.add(pad);
    });

    // Small maker's brass inlay plate
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.022, 0.006), brassMat);
    plate.position.set(0.205, 0.12, 0.082);
    group.add(plate);

    group.add(createContactShadow(0.32));
  }

  enableShadows(group);
  return group;
}

export function buildRoomStage(
  roomType: RoomEnvironmentType,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): THREE.Group {
  const stage = new THREE.Group();
  stage.name = 'room-stage';

  if (roomType === 'gallery') {
    const plasterMat = new THREE.MeshStandardMaterial({
      color: 0xe6e4de,
      roughness: 0.92,
      metalness: 0.0,
    });
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xcfcfca,
      roughness: 0.72,
      metalness: 0.04,
    });
    const plinthTex = createSpeckledTexture('#E0DBD0', maxAnisotropy);
    const plinthMat = new THREE.MeshStandardMaterial({
      map: plinthTex,
      roughness: 0.85,
      metalness: 0.02,
    });

    // Wide floor below plinth
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.58;
    floor.receiveShadow = !isSoftwareGl;
    stage.add(floor);

    // Back wall
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(18, 7), plasterMat);
    wall.position.set(0, 2.9, -2.4);
    wall.receiveShadow = !isSoftwareGl;
    stage.add(wall);

    // Baseboard
    const baseboard = new THREE.Mesh(new THREE.BoxGeometry(18, 0.12, 0.06), new THREE.MeshStandardMaterial({ color: 0xd8d6d0, roughness: 0.85 }));
    baseboard.position.set(0, -0.52, -2.38);
    stage.add(baseboard);

    // Travertine gallery plinth top flush at y = 0
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.58, 1.35), plinthMat);
    plinth.position.set(0, -0.29, 0);
    plinth.castShadow = !isSoftwareGl;
    plinth.receiveShadow = !isSoftwareGl;
    stage.add(plinth);
  } else if (roomType === 'console') {
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xdfe2e4, roughness: 0.9 });
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xb7ab98, roughness: 0.78 });
    const woodTex = createWoodGrainTexture('#6B5540', maxAnisotropy);
    const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.62 });

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.82;
    floor.receiveShadow = !isSoftwareGl;
    stage.add(floor);

    const wall = new THREE.Mesh(new THREE.PlaneGeometry(18, 7), wallMat);
    wall.position.set(0, 2.68, -1.6);
    stage.add(wall);

    // Console tabletop flush at y = 0
    const top = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 1.05), woodMat);
    top.position.set(0, -0.04, 0);
    top.castShadow = !isSoftwareGl;
    top.receiveShadow = !isSoftwareGl;
    stage.add(top);

    [-1.25, 1.25].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.74, 0.85), woodMat);
      leg.position.set(lx, -0.45, 0);
      leg.castShadow = !isSoftwareGl;
      stage.add(leg);
    });
  } else {
    // Minimalist plaster shelf backdrop
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xd8d3ca, roughness: 0.94 });
    const shelfMat = new THREE.MeshStandardMaterial({ color: 0xefede8, roughness: 0.82 });

    const wall = new THREE.Mesh(new THREE.PlaneGeometry(18, 10), wallMat);
    wall.position.set(0, 2.2, -1.0);
    wall.receiveShadow = !isSoftwareGl;
    stage.add(wall);

    const shelf = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 1.1), shelfMat);
    shelf.position.set(0, -0.07, -0.45);
    shelf.castShadow = !isSoftwareGl;
    shelf.receiveShadow = !isSoftwareGl;
    stage.add(shelf);
  }

  return stage;
}

export function disposeObject3D(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) std.map.dispose();
        m.dispose();
      });
    }
  });
}
