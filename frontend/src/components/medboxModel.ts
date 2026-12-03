import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
  formatCountdown,
  formatFingerprint,
  formatWeight,
  getBindingState,
  getPairingRemainingSeconds,
  getPairingState,
  getUnreadGuardianMessages,
  medicineCatalog,
  medicineKinds,
  slotIds,
  slotWeightGrams,
  summarizeActivePlan,
  type DemoState,
  type DeviceKey,
  type MedicineKind,
  type SlotId,
} from "../device/model";
import type { PickAction } from "./pointerGesture";

export const deviceKeys: readonly { key: DeviceKey; label: string }[] = [
  { key: "up", label: "上翻" },
  { key: "confirm", label: "确认" },
  { key: "down", label: "下翻" },
  { key: "back", label: "返回" },
];

function outline(width: number, height: number, radius: number, thumb = false) {
  const shape = new THREE.Shape();
  const x = width / 2,
    y = height / 2,
    r = radius;
  shape.moveTo(-x + r, -y);
  if (thumb) {
    shape.lineTo(-0.3, -y);
    shape.bezierCurveTo(-0.22, -y, -0.27, -y + 0.13, -0.16, -y + 0.13);
    shape.lineTo(0.16, -y + 0.13);
    shape.bezierCurveTo(0.27, -y + 0.13, 0.22, -y, 0.3, -y);
  }
  shape.lineTo(x - r, -y);
  shape.quadraticCurveTo(x, -y, x, -y + r);
  shape.lineTo(x, y - r);
  shape.quadraticCurveTo(x, y, x - r, y);
  shape.lineTo(-x + r, y);
  shape.quadraticCurveTo(-x, y, -x, y - r);
  shape.lineTo(-x, -y + r);
  shape.quadraticCurveTo(-x, -y, -x + r, -y);
  shape.closePath();
  return shape;
}

function extrude(
  shape: THREE.Shape,
  depth: number,
  bevel = 0.035,
  horizontal = true,
) {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 4,
    curveSegments: 18,
    steps: 1,
  });
  if (horizontal) geometry.rotateX(-Math.PI / 2);
  return geometry;
}

function ring(width: number, depth: number, inset: number, radius: number) {
  const shape = outline(width, depth, radius);
  shape.holes.push(
    new THREE.Path(
      outline(
        width - inset * 2,
        depth - inset * 2,
        Math.max(0.04, radius - inset),
      ).getPoints(30),
    ),
  );
  return shape;
}

function plasticGrain() {
  const size = 128,
    data = new Uint8Array(size * size * 4);
  let seed = 7821;
  for (let i = 0; i < size * size; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const value = 190 + (seed % 52);
    data.set([value, value, value, 255], i * 4);
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(7, 7);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function marking(text: string, width: number, height: number, key?: DeviceKey) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = key ? 360 : 512;
  const ctx = canvas.getContext("2d")!;
  const ink = key === "confirm" ? "#21483b" : "#4b443a";
  ctx.fillStyle = ctx.strokeStyle = ink;
  if (key) {
    ctx.lineWidth = 22;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    if (key === "up" || key === "down") {
      const sign = key === "up" ? 1 : -1;
      const cy = 128;
      ctx.moveTo(256, cy + sign * 62);
      ctx.lineTo(256, cy - sign * 62);
      ctx.moveTo(196, cy - sign * 4);
      ctx.lineTo(256, cy - sign * 62);
      ctx.lineTo(316, cy - sign * 4);
    } else if (key === "confirm") {
      ctx.moveTo(186, 134);
      ctx.lineTo(234, 180);
      ctx.lineTo(332, 78);
    } else {
      ctx.moveTo(324, 128);
      ctx.lineTo(188, 128);
      ctx.moveTo(246, 72);
      ctx.lineTo(188, 128);
      ctx.lineTo(246, 184);
    }
    ctx.stroke();
    if (text) {
      ctx.font = "600 88px 'Microsoft YaHei', 'PingFang SC', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, 256, 282);
    }
  } else {
    ctx.font = "400 380px Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 256, 272);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      toneMapped: false,
    }),
  );
  return mesh;
}

function surface(geometry: THREE.BufferGeometry, material: THREE.Material) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

function slopeFront(z: number, y: number) {
  return z > 1.4
    ? z - ((y - 0.3) / 1.47) * 0.62 * Math.min(1, (z - 1.4) / 1.6)
    : z;
}

function caseWall() {
  // Rounded vertical shoulders are lofted independently of the six well openings.
  const profiles = [
    [0.32, 8.6, 6.0, 0.55],
    [0.37, 8.68, 6.08, 0.57],
    [0.44, 8.74, 6.14, 0.59],
    [0.54, 8.76, 6.16, 0.6],
    [1.48, 8.76, 6.16, 0.6],
    [1.58, 8.73, 6.13, 0.59],
    [1.66, 8.67, 6.07, 0.57],
    [1.72, 8.61, 6.01, 0.55],
    [1.77, 8.58, 5.98, 0.54],
  ];
  const contours = profiles.map(([y, width, depth, radius]) =>
    outline(width, depth, radius)
      .getPoints(24)
      .map((point) => new THREE.Vector3(point.x, y, slopeFront(-point.y, y))),
  );
  const count = contours[0].length;
  const positions: number[] = [],
    uvs: number[] = [],
    indices: number[] = [];
  contours.forEach((contour) =>
    contour.forEach((point, col) => {
      positions.push(point.x, point.y, point.z);
      uvs.push(col / (count - 1), (point.y - 0.32) / 1.45);
    }),
  );
  for (let row = 0; row < contours.length - 1; row++)
    for (let col = 0; col < count - 1; col++) {
      const a = row * count + col,
        b = a + 1,
        c = a + count,
        d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function trayLabel(text: string, width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#4b443a";
  ctx.font = "600 72px 'Microsoft YaHei', 'PingFang SC', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 256, 76, 480);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      toneMapped: false,
    }),
  );
}

function createSurfaceHalo(
  width: number,
  depth: number,
  innerWidth: number,
  innerDepth: number,
  radius: number,
) {
  const canvas = document.createElement("canvas");
  const scale = 256;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(depth * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.strokeStyle = "rgba(255, 198, 118, 0.55)";
  ctx.lineWidth = 0.08 * scale;
  ctx.filter = "blur(10px)";
  ctx.beginPath();
  ctx.roundRect(
    ((width - innerWidth) / 2) * scale,
    ((depth - innerDepth) / 2) * scale,
    innerWidth * scale,
    innerDepth * scale,
    radius * scale,
  );
  ctx.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      toneMapped: false,
    }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.raycast = () => {};
  return halo;
}

const SLOT_PILL_LAYOUT: readonly { dx: number; dz: number; rotY: number }[] = [
  { dx: -0.46, dz: -0.32, rotY: 0.22 },
  { dx: 0.02, dz: -0.35, rotY: -0.45 },
  { dx: 0.48, dz: -0.28, rotY: 0.65 },
  { dx: -0.44, dz: 0.26, rotY: -0.3 },
  { dx: 0.04, dz: 0.3, rotY: 0.5 },
  { dx: 0.46, dz: 0.24, rotY: -0.55 },
];

const TRAY_PILL_LAYOUT: readonly { dx: number; dz: number; rotY: number }[] = [
  { dx: -0.42, dz: -0.26, rotY: 0.35 },
  { dx: 0.05, dz: -0.28, rotY: -0.4 },
  { dx: 0.46, dz: -0.22, rotY: 0.7 },
  { dx: -0.22, dz: 0.14, rotY: -0.55 },
  { dx: 0.28, dz: 0.16, rotY: 0.2 },
];

const PILL_HALF_HEIGHT: Record<MedicineKind, number> = {
  tablet: 0.065,
  capsule: 0.11,
  oval: 0.08,
  softgel: 0.115,
  triangle: 0.072,
  pinkTablet: 0.075,
};

function trayPosition(index: number): { x: number; z: number } {
  const col = Math.floor(index / 3);
  const row = index % 3;
  return {
    x: 6.15 + col * 2.43,
    z: (row - 1) * 1.98,
  };
}

function undersideMarking() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 384;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#7c715f";
  ctx.textAlign = "center";
  ctx.font = "600 76px sans-serif";
  ctx.fillText("SMART MEDBOX", 512, 128);
  ctx.font = "44px sans-serif";
  ctx.fillText("六仓仿真 · 概念结构", 512, 220);
  ctx.fillText("外观演示 · 非实物规格", 512, 296);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(3.1, 1.16),
    new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
    }),
  );
  label.rotation.x = Math.PI / 2;
  label.position.set(0, 0.078, 0);
  return label;
}

function createSpeakerGrille(shellMaterial: THREE.Material) {
  const grille = new THREE.Group();
  grille.name = "speaker-grille";
  const shape = outline(1.07, 1.03, 0.17);
  // Actual capsule openings with thickness, rather than dark dots and raised rings.
  [0.4, 0.64, 0.78, 0.64, 0.4].forEach((height, index) => {
    const points = outline(0.065, height, 0.0325)
      .getPoints(18)
      .map((point) => new THREE.Vector2(point.x + (index - 2) * 0.16, point.y));
    shape.holes.push(new THREE.Path(points));
  });
  const face = surface(extrude(shape, 0.035, 0.007, false), shellMaterial);
  face.name = "speaker-face";
  face.position.z = 0.027;
  const backing = surface(
    extrude(outline(1.04, 1, 0.16), 0.008, 0.003, false),
    new THREE.MeshStandardMaterial({ color: 0x4d473e, roughness: 1 }),
  );
  backing.name = "speaker-backing";
  backing.position.z = -0.012;
  grille.add(backing, face);
  return grille;
}

export function createMedboxModel() {
  const root = new THREE.Group();
  const grain = plasticGrain();
  const shellMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xdccbb4,
    roughness: 0.55,
    metalness: 0,
    bumpMap: grain,
    bumpScale: 0.009,
    clearcoat: 0.12,
    clearcoatRoughness: 0.65,
  });
  const trayMaterial = new THREE.MeshStandardMaterial({
    color: 0xd5c1a7,
    roughness: 0.75,
  });
  const sealMaterial = new THREE.MeshStandardMaterial({
    color: 0xbda98f,
    roughness: 0.9,
  });
  const hingeMaterial = new THREE.MeshStandardMaterial({
    color: 0xcbb79b,
    roughness: 0.48,
    metalness: 0.12,
  });
  const centers = slotIds.map((slot) => ({
    slot,
    x: (((slot - 1) % 3) - 1) * 2.55,
    z: Math.floor((slot - 1) / 3) * 2.18 - 1.7,
  }));

  const shellShape = outline(8.5, 5.9, 0.5);
  for (const { x, z } of centers) {
    const hole = outline(2.32, 1.96, 0.25);
    const points = hole
      .getPoints(48)
      .map((point) => new THREE.Vector2(point.x + x, point.y - z));
    shellShape.holes.push(new THREE.Path(points));
  }
  const shellGeometry = extrude(shellShape, 0.08, 0.04);
  const positions = shellGeometry.getAttribute("position");
  for (let i = 0; i < positions.count; i++) {
    const y = positions.getY(i) + 1.69;
    positions.setXYZ(i, positions.getX(i), y, slopeFront(positions.getZ(i), y));
  }
  shellGeometry.computeVertexNormals();
  const shell = surface(shellGeometry, shellMaterial);
  root.add(shell, surface(caseWall(), shellMaterial));
  const bottomShape = outline(8.6, 6.0, 0.55);
  bottomShape.holes.push(
    new THREE.Path(outline(5.2, 3.55, 0.24).getPoints(30)),
  );
  const screwCenters = [-3.73, 3.73].flatMap((x) =>
    [-2.47, 2.47].map((z) => ({ x, z })),
  );
  for (const { x, z } of screwCenters) {
    const bore = new THREE.Path();
    bore.absarc(x, -z, 0.115, 0, Math.PI * 2);
    bottomShape.holes.push(bore);
  }
  const bottom = surface(extrude(bottomShape, 0.25, 0.025), shellMaterial);
  bottom.name = "bottom-shell";
  bottom.position.y = 0.065;
  root.add(bottom);
  const serviceSeal = surface(
    extrude(outline(5.25, 3.6, 0.25), 0.035, 0.012),
    sealMaterial,
  );
  serviceSeal.position.y = 0.11;
  const serviceCover = surface(
    extrude(outline(5.1, 3.45, 0.22), 0.065, 0.012),
    shellMaterial,
  );
  serviceCover.name = "underside-service-cover";
  serviceCover.position.y = 0.095;
  root.add(serviceSeal, serviceCover, undersideMarking());
  const screwMaterial = new THREE.MeshStandardMaterial({
    color: 0x857c6d,
    roughness: 0.55,
    metalness: 0.55,
  });
  for (const { x, z } of screwCenters) {
    const screw = new THREE.Group();
    screw.name = "underside-screw";
    screw.position.set(x, 0.105, z);
    const head = surface(
      new THREE.CylinderGeometry(0.085, 0.085, 0.035, 24),
      screwMaterial,
    );
    const slot = surface(
      new RoundedBoxGeometry(0.105, 0.003, 0.018, 2, 0.006),
      sealMaterial,
    );
    slot.position.y = -0.019;
    screw.add(head, slot);
    root.add(screw);
  }
  const seam = surface(
    extrude(outline(8.65, 6.05, 0.56), 0.025, 0.012),
    sealMaterial,
  );
  seam.position.y = 0.315;
  root.add(seam);
  for (const x of [-3.2, 3.2])
    for (const z of [-2.1, 2.1]) {
      const foot = surface(
        new THREE.CylinderGeometry(0.26, 0.28, 0.14, 32),
        new THREE.MeshStandardMaterial({ color: 0x635e53, roughness: 1 }),
      );
      foot.name = "rubber-foot";
      foot.position.set(x, 0.02, z);
      root.add(foot);
    }

  const pivots: THREE.Group[] = [],
    lids: THREE.MeshPhysicalMaterial[] = [];
  const lamps: THREE.MeshStandardMaterial[] = [],
    wellLights: THREE.PointLight[] = [];
  const slotGlows: {
    band: THREE.MeshStandardMaterial;
    halo: THREE.Mesh;
  }[] = [];
  const pillGroups: THREE.Group[] = [];
  const haloTemplate = createSurfaceHalo(2.74, 2.38, 2.44, 2.08, 0.29);

  const tabletMaterial = new THREE.MeshStandardMaterial({
    color: 0xf9f4e9,
    roughness: 0.72,
  });
  const capsuleWarmMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xb5663b,
    roughness: 0.34,
    clearcoat: 0.35,
  });
  const capsuleCreamMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xf6ede0,
    roughness: 0.38,
    clearcoat: 0.32,
  });
  const ovalMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x7e9b7c,
    roughness: 0.36,
    clearcoat: 0.35,
  });
  const softgelMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xd99b2c,
    roughness: 0.16,
    metalness: 0,
    clearcoat: 0.9,
    clearcoatRoughness: 0.14,
    transparent: true,
    opacity: 0.88,
  });
  const triangleMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x6f8fa6,
    roughness: 0.46,
    clearcoat: 0.25,
  });
  const pinkTabletMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xd98c84,
    roughness: 0.28,
    clearcoat: 0.6,
  });
  const ghostTabletMaterial = tabletMaterial.clone();
  const ghostCapsuleWarm = capsuleWarmMaterial.clone();
  const ghostCapsuleCream = capsuleCreamMaterial.clone();
  const ghostOvalMaterial = ovalMaterial.clone();
  const ghostSoftgelMaterial = softgelMaterial.clone();
  const ghostTriangleMaterial = triangleMaterial.clone();
  const ghostPinkTabletMaterial = pinkTabletMaterial.clone();
  for (const mat of [
    ghostTabletMaterial,
    ghostCapsuleWarm,
    ghostCapsuleCream,
    ghostOvalMaterial,
    ghostSoftgelMaterial,
    ghostTriangleMaterial,
    ghostPinkTabletMaterial,
  ]) {
    mat.transparent = true;
    mat.opacity = 0.55;
    mat.depthWrite = false;
  }

  const tabletGeometry = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, -0.065),
      new THREE.Vector2(0.16, -0.065),
      new THREE.Vector2(0.2, -0.035),
      new THREE.Vector2(0.2, 0.035),
      new THREE.Vector2(0.16, 0.065),
      new THREE.Vector2(0, 0.065),
    ],
    32,
  );
  const capsuleHalfPoints: THREE.Vector2[] = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.11, 0),
    new THREE.Vector2(0.11, 0.14),
  ];
  for (let step = 1; step <= 8; step++) {
    const angle = (step / 8) * (Math.PI / 2);
    capsuleHalfPoints.push(
      new THREE.Vector2(Math.cos(angle) * 0.11, 0.14 + Math.sin(angle) * 0.11),
    );
  }
  const capsuleHalfGeometry = new THREE.LatheGeometry(capsuleHalfPoints, 24);
  const ovalGeometry = new THREE.SphereGeometry(0.18, 24, 16);
  ovalGeometry.scale(1.32, 0.45, 0.82);

  const softgelGeometry = new THREE.SphereGeometry(0.16, 24, 18);
  softgelGeometry.scale(1.48, 0.72, 0.86);

  // Rounded diamond / shield sustained-release tablet for distinct silhouette.
  const diamondShape = new THREE.Shape();
  diamondShape.moveTo(0, 0.22);
  diamondShape.quadraticCurveTo(0.2, 0.08, 0.19, 0);
  diamondShape.quadraticCurveTo(0.2, -0.08, 0, -0.22);
  diamondShape.quadraticCurveTo(-0.2, -0.08, -0.19, 0);
  diamondShape.quadraticCurveTo(-0.2, 0.08, 0, 0.22);
  const triangleGeometry = extrude(diamondShape, 0.08, 0.032);
  triangleGeometry.translate(0, -0.04, 0);

  const pinkTabletGeometry = new THREE.SphereGeometry(0.17, 24, 16);
  pinkTabletGeometry.scale(1.0, 0.44, 1.0);

  const createPillObject = (kind: MedicineKind, ghost = false) => {
    const group = new THREE.Group();
    if (kind === "tablet") {
      const mesh = surface(
        tabletGeometry,
        ghost ? ghostTabletMaterial : tabletMaterial,
      );
      if (ghost) mesh.castShadow = mesh.receiveShadow = false;
      group.add(mesh);
    } else if (kind === "capsule") {
      const top = surface(
        capsuleHalfGeometry,
        ghost ? ghostCapsuleWarm : capsuleWarmMaterial,
      );
      const bottom = surface(
        capsuleHalfGeometry,
        ghost ? ghostCapsuleCream : capsuleCreamMaterial,
      );
      bottom.rotation.x = Math.PI;
      if (ghost) {
        top.castShadow = top.receiveShadow = false;
        bottom.castShadow = bottom.receiveShadow = false;
      }
      const inner = new THREE.Group();
      inner.rotation.z = Math.PI / 2;
      inner.add(top, bottom);
      group.add(inner);
    } else if (kind === "softgel") {
      const mesh = surface(
        softgelGeometry,
        ghost ? ghostSoftgelMaterial : softgelMaterial,
      );
      if (ghost) mesh.castShadow = mesh.receiveShadow = false;
      group.add(mesh);
    } else if (kind === "triangle") {
      const mesh = surface(
        triangleGeometry,
        ghost ? ghostTriangleMaterial : triangleMaterial,
      );
      if (ghost) mesh.castShadow = mesh.receiveShadow = false;
      group.add(mesh);
    } else if (kind === "pinkTablet") {
      const mesh = surface(
        pinkTabletGeometry,
        ghost ? ghostPinkTabletMaterial : pinkTabletMaterial,
      );
      if (ghost) mesh.castShadow = mesh.receiveShadow = false;
      group.add(mesh);
    } else {
      const mesh = surface(
        ovalGeometry,
        ghost ? ghostOvalMaterial : ovalMaterial,
      );
      if (ghost) mesh.castShadow = mesh.receiveShadow = false;
      group.add(mesh);
    }
    if (ghost) {
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) obj.raycast = () => {};
      });
    }
    return group;
  };

  for (const { slot, x, z } of centers) {
    const lidAction: PickAction = { type: "toggle", slot };
    const cup = new THREE.Group();
    cup.userData.action = { type: "well", slot } satisfies PickAction;
    const liner = surface(
      extrude(ring(2.3, 1.96, 0.07, 0.23), 0.92, 0.025),
      trayMaterial,
    );
    liner.position.set(x, 0.7, z);
    cup.add(liner);
    const floor = surface(
      extrude(outline(2.18, 1.84, 0.25), 0.11, 0.07),
      trayMaterial,
    );
    floor.position.set(x, 0.81, z);
    cup.add(floor);
    const seal = surface(
      extrude(ring(2.41, 2.07, 0.055, 0.26), 0.035, 0.015),
      sealMaterial,
    );
    seal.position.set(x, 1.71, z);
    cup.add(seal);
    root.add(cup);
    const pillGroup = new THREE.Group();
    pillGroup.position.set(x, 0, z);
    root.add(pillGroup);
    pillGroups.push(pillGroup);

    // Physical LED light-guide strip embedded flush into the shell deck (y = 1.81) around the compartment rim.
    const bandGeometry = extrude(ring(2.49, 2.13, 0.048, 0.3), 0.014, 0.005);
    const bandPositions = bandGeometry.getAttribute("position");
    for (let i = 0; i < bandPositions.count; i++) {
      const bx = bandPositions.getX(i) + x;
      const by = bandPositions.getY(i) + 1.801;
      const bz = bandPositions.getZ(i) + z;
      bandPositions.setXYZ(i, bx, by, slopeFront(bz, by));
    }
    bandGeometry.computeVertexNormals();
    const bandMaterial = new THREE.MeshStandardMaterial({
      color: 0xd3c2a9,
      roughness: 0.34,
      metalness: 0,
      emissive: 0xffbd63,
      emissiveIntensity: 0,
    });
    const bandMesh = new THREE.Mesh(bandGeometry, bandMaterial);
    bandMesh.receiveShadow = true;
    bandMesh.raycast = () => {};
    root.add(bandMesh);

    const halo = haloTemplate.clone();
    halo.position.set(x, 1.812, z);
    halo.visible = false;
    halo.raycast = () => {};
    root.add(halo);
    slotGlows.push({ band: bandMaterial, halo });

    const pivot = new THREE.Group();
    pivot.position.set(x, 1.8, z - 0.91);
    pivot.userData.action = lidAction;
    const material = new THREE.MeshPhysicalMaterial({
      color: 0xe5d7c3,
      roughness: 0.48,
      metalness: 0,
      bumpMap: grain,
      bumpScale: 0.006,
      clearcoat: 0.16,
      clearcoatRoughness: 0.6,
      emissive: 0x6d6046,
      emissiveIntensity: 0,
    });
    const lid = surface(
      extrude(outline(2.31, 1.95, 0.25, true), 0.08, 0.03),
      material,
    );
    lid.position.set(0, 0.012, 0.91);
    pivot.add(lid);
    const inside = surface(
      extrude(outline(2.16, 1.8, 0.21), 0.05, 0.025),
      shellMaterial,
    );
    inside.position.set(0, -0.075, 0.91);
    pivot.add(inside);
    const number = marking(String(slot), 0.38, 0.38);
    number.rotation.x = -Math.PI / 2;
    number.position.set(-0.75, 0.132, 0.35);
    pivot.add(number);
    const insideNumber = marking(String(slot), 0.42, 0.42);
    insideNumber.rotation.x = Math.PI / 2;
    insideNumber.position.set(0, -0.103, 1.41);
    pivot.add(insideNumber);
    for (const offset of [-0.74, 0.74]) {
      const hinge = surface(
        new THREE.CylinderGeometry(0.095, 0.095, 0.34, 24),
        hingeMaterial,
      );
      hinge.rotation.z = Math.PI / 2;
      hinge.position.set(x + offset, 1.795, z - 0.91);
      root.add(hinge);
      const tab = surface(
        new RoundedBoxGeometry(0.25, 0.12, 0.22, 3, 0.042),
        hingeMaterial,
      );
      tab.position.set(offset, 0.01, 0.12);
      pivot.add(tab);
    }
    root.add(pivot);
    pivots.push(pivot);
    lids.push(material);
    const lamp = new THREE.MeshStandardMaterial({
      color: 0xf1dfbd,
      emissive: 0xffd79a,
      emissiveIntensity: 0,
    });
    const bar = surface(
      new RoundedBoxGeometry(1.1, 0.045, 0.065, 3, 0.02),
      lamp,
    );
    bar.position.set(x, 1.78, z + 0.84);
    root.add(bar);
    lamps.push(lamp);
    const light = new THREE.PointLight(0xffd9aa, 0, 2.5, 2);
    light.position.set(x, 1.45, z + 0.55);
    root.add(light);
    wellLights.push(light);
  }

  const panelY = 1.01;
  const panel = new THREE.Group();
  panel.position.set(0, panelY, slopeFront(3.08, panelY));
  panel.rotation.x = -Math.atan2(0.62, 1.47);
  root.add(panel);
  const bezelMaterial = new THREE.MeshStandardMaterial({
    color: 0xbca58a,
    roughness: 0.4,
    metalness: 0.22,
  });
  const bezel = surface(
    extrude(outline(4.04, 1.28, 0.22), 0.055, 0.022, false),
    bezelMaterial,
  );
  bezel.position.set(-1.35, 0, -0.03);
  panel.add(bezel);
  const screenInset = surface(
    extrude(outline(3.84, 1.1, 0.18), 0.02, 0.012, false),
    new THREE.MeshStandardMaterial({ color: 0x72614e, roughness: 0.48 }),
  );
  screenInset.position.set(-1.35, 0, 0.025);
  panel.add(screenInset);
  const screenCanvas = document.createElement("canvas");
  screenCanvas.width = SCREEN_WIDTH;
  screenCanvas.height = SCREEN_HEIGHT;
  const screenTexture = new THREE.CanvasTexture(screenCanvas);
  screenTexture.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(3.68, 1.02),
    new THREE.MeshBasicMaterial({
      map: screenTexture,
      transparent: true,
      toneMapped: false,
    }),
  );
  // Keep the display ahead of the inset's bevel, whose front reaches z = 0.057.
  screen.position.set(-1.35, 0, 0.062);
  screen.userData.action = { type: "screen" } satisfies PickAction;
  panel.add(screen);
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(3.66, 1.0),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.12,
      metalness: 0,
      clearcoat: 1,
      transparent: true,
      opacity: 0.055,
      depthWrite: false,
    }),
  );
  glass.position.set(-1.35, 0, 0.068);
  glass.raycast = () => {};
  panel.add(glass);

  const keys = deviceKeys.map(({ key, label }, i) => {
    const x = 1.45 + (i % 2) * 1.1,
      y = i < 2 ? 0.3 : -0.3;
    const socket = surface(
      extrude(outline(0.98, 0.54, 0.14), 0.04, 0.012, false),
      bezelMaterial,
    );
    socket.position.set(x, y, -0.026);
    panel.add(socket);
    const group = new THREE.Group();
    group.position.set(x, y, 0.008);
    group.userData.action = { type: "key", key } satisfies PickAction;
    const material = new THREE.MeshPhysicalMaterial({
      color: 0xe5d5bf,
      roughness: 0.48,
      bumpMap: grain,
      bumpScale: 0.004,
      clearcoat: 0.22,
    });
    const button = surface(
      extrude(outline(0.88, 0.46, 0.12), 0.055, 0.018, false),
      material,
    );
    const icon = marking(label, 0.62, 0.42, key);
    icon.position.z = 0.075;
    group.add(button, icon);
    panel.add(group);
    return { key, group, material, restZ: 0.008 };
  });

  // The grille has real openings and retains the current left-side position.
  const speaker = createSpeakerGrille(shellMaterial);
  speaker.position.set(-4.382, 1.02, 0.05);
  speaker.rotation.y = -Math.PI / 2;
  root.add(speaker);
  // Six medicine tray dishes arranged in a 2×3 rack to the right of the medbox.
  const trayHaloTemplate = createSurfaceHalo(2.26, 1.78, 2.02, 1.55, 0.29);
  const trayBaseGeo = extrude(outline(2.15, 1.68, 0.32), 0.12, 0.03);
  const trayRimGeo = extrude(ring(2.15, 1.68, 0.12, 0.32), 0.13, 0.025);
  const trayBandGeo = extrude(ring(2.08, 1.61, 0.05, 0.29), 0.012, 0.004);
  const trayFloorGeo = extrude(outline(1.89, 1.42, 0.22), 0.03, 0.015);
  const trays = medicineKinds.map((medicine, i) => {
    const { x, z } = trayPosition(i);
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.userData.action = { type: "pick", medicine } satisfies PickAction;
    const material = new THREE.MeshPhysicalMaterial({
      color: 0xe3d5c0,
      roughness: 0.52,
      metalness: 0,
      bumpMap: grain,
      bumpScale: 0.006,
      clearcoat: 0.12,
      clearcoatRoughness: 0.65,
      emissive: 0x6d6046,
      emissiveIntensity: 0,
    });
    const base = surface(trayBaseGeo, material);
    base.position.y = 0.03;
    const rim = surface(trayRimGeo, material);
    rim.position.y = 0.15;
    const innerFloor = surface(trayFloorGeo, trayMaterial);
    innerFloor.position.y = 0.15;
    const bandMaterial = new THREE.MeshStandardMaterial({
      color: 0xd3c2a9,
      roughness: 0.34,
      metalness: 0,
      emissive: 0xffbd63,
      emissiveIntensity: 0,
    });
    const band = new THREE.Mesh(trayBandGeo, bandMaterial);
    band.position.y = 0.297;
    band.receiveShadow = true;
    band.raycast = () => {};
    group.add(base, rim, innerFloor, band);
    const label = trayLabel(medicineCatalog[medicine].shortLabel, 1.48, 0.42);
    label.rotation.x = -Math.PI / 2;
    label.position.set(0, 0.197, 0.52);
    group.add(label);
    const halfHeight = PILL_HALF_HEIGHT[medicine];
    for (const spot of TRAY_PILL_LAYOUT) {
      const pill = createPillObject(medicine);
      pill.position.set(spot.dx, 0.195 + halfHeight, spot.dz - 0.04);
      pill.rotation.y = spot.rotY;
      group.add(pill);
    }
    root.add(group);
    const halo = trayHaloTemplate.clone();
    halo.position.set(x, 0.306, z);
    halo.visible = false;
    halo.raycast = () => {};
    root.add(halo);
    return { medicine, group, material, band: bandMaterial, halo };
  });

  // Translucent ghost preview shown when hovering an open compartment while holding a pill.
  const hoverPreview = new THREE.Group();
  hoverPreview.visible = false;
  const previewMeshes: Record<MedicineKind, THREE.Group> = {
    tablet: createPillObject("tablet", true),
    capsule: createPillObject("capsule", true),
    oval: createPillObject("oval", true),
    softgel: createPillObject("softgel", true),
    triangle: createPillObject("triangle", true),
    pinkTablet: createPillObject("pinkTablet", true),
  };
  for (const kind of medicineKinds) {
    previewMeshes[kind].visible = false;
    hoverPreview.add(previewMeshes[kind]);
  }
  root.add(hoverPreview);

  const slotCenterMap = new Map<SlotId, { x: number; z: number }>(
    centers.map(({ slot, x, z }) => [slot, { x, z }]),
  );

  const syncSlotPills = (state: DemoState) => {
    slotIds.forEach((slot, i) => {
      const group = pillGroups[i];
      group.clear();
      state.slots[slot].pills.forEach((kind, index) => {
        const spot = SLOT_PILL_LAYOUT[index % SLOT_PILL_LAYOUT.length];
        const pill = createPillObject(kind);
        pill.position.set(spot.dx, 0.995 + PILL_HALF_HEIGHT[kind], spot.dz);
        pill.rotation.y = spot.rotY;
        pill.userData.action = {
          type: "pill",
          slot,
          index,
        } satisfies PickAction;
        group.add(pill);
      });
    });
  };

  const setHoverPreview = (
    slot: SlotId | null,
    medicine: MedicineKind | null,
    pillCount: number,
  ) => {
    if (!slot || !medicine || pillCount >= SLOT_PILL_LAYOUT.length) {
      hoverPreview.visible = false;
      return;
    }
    const center = slotCenterMap.get(slot);
    if (!center) {
      hoverPreview.visible = false;
      return;
    }
    const spot = SLOT_PILL_LAYOUT[pillCount];
    hoverPreview.position.set(
      center.x + spot.dx,
      1.08 + PILL_HALF_HEIGHT[medicine],
      center.z + spot.dz,
    );
    hoverPreview.rotation.y = spot.rotY;
    for (const kind of medicineKinds) {
      previewMeshes[kind].visible = kind === medicine;
    }
    hoverPreview.visible = true;
  };

  return {
    root,
    pickRoots: [root],
    pivots,
    lids,
    lamps,
    wellLights,
    slotGlows,
    keys,
    trays,
    syncSlotPills,
    setHoverPreview,
    screenCanvas,
    screenTexture,
  };
}

/** Device screen texture size; matches the 3.68 × 1.02 display plane so text is not stretched. */
export const SCREEN_WIDTH = 1848;
export const SCREEN_HEIGHT = 512;

const UI_FONT = "'Microsoft YaHei', 'PingFang SC', sans-serif";
const NUM_FONT = "'Segoe UI', Arial, sans-serif";

const screenPalette = {
  ink: "#302518",
  muted: "#7a6550",
  faint: "rgba(109, 88, 66, 0.18)",
  accent: "#21483b",
  accentSoft: "rgba(33, 72, 59, 0.12)",
  amber: "#c47a2c",
  danger: "#a84c2b",
  dangerSoft: "rgba(168, 76, 43, 0.14)",
  card: "rgba(255, 250, 240, 0.72)",
  paper: "#fffaf0",
};

function drawMedicineIcon(
  ctx: CanvasRenderingContext2D,
  kind: MedicineKind | null,
  x: number,
  y: number,
  size: number,
  onDark = false,
) {
  const s = size / 52;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  if (kind === "tablet") {
    ctx.fillStyle = "#fffaf0";
    ctx.strokeStyle = "#b59a7b";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-30, 0);
    ctx.lineTo(30, 0);
    ctx.stroke();
  } else if (kind === "oval") {
    ctx.rotate(-Math.PI / 6);
    ctx.fillStyle = "#6c8b6a";
    ctx.strokeStyle = "#4b6649";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 56, 33, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (kind === "capsule") {
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = "#b5663b";
    ctx.beginPath();
    ctx.roundRect(-30, -60, 60, 120, 30);
    ctx.fill();
    ctx.fillStyle = "#f9f1e4";
    ctx.beginPath();
    ctx.roundRect(-30, 0, 60, 60, [0, 0, 30, 30]);
    ctx.fill();
    ctx.strokeStyle = "#d4a678";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-30, 0);
    ctx.lineTo(30, 0);
    ctx.stroke();
  } else if (kind === "softgel") {
    ctx.rotate(-Math.PI / 5);
    ctx.fillStyle = "#d99b2c";
    ctx.strokeStyle = "#9c6712";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 56, 36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(255, 248, 224, 0.55)";
    ctx.beginPath();
    ctx.ellipse(-14, -12, 20, 8, -0.15, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === "triangle") {
    ctx.fillStyle = "#6f8fa6";
    ctx.strokeStyle = "#486478";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, -52);
    ctx.quadraticCurveTo(50, -10, 48, 0);
    ctx.quadraticCurveTo(50, 10, 0, 52);
    ctx.quadraticCurveTo(-50, 10, -48, 0);
    ctx.quadraticCurveTo(-50, -10, 0, -52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (kind === "pinkTablet") {
    ctx.fillStyle = "#d98c84";
    ctx.strokeStyle = "#a65c55";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(255, 245, 242, 0.45)";
    ctx.beginPath();
    ctx.arc(-13, -13, 12, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = onDark
      ? "rgba(255, 250, 240, 0.6)"
      : "rgba(109, 88, 66, 0.45)";
    ctx.lineWidth = 6;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function slotStatus(slot: DemoState["slots"][SlotId]) {
  if (slot.open) return { label: "已打开", color: screenPalette.amber };
  if (slot.confirmed) return { label: "已确认", color: screenPalette.accent };
  return { label: "已合盖", color: screenPalette.muted };
}

function chip(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fill: string,
  color: string,
  font = `bold 28px ${UI_FONT}`,
) {
  ctx.font = font;
  const width = ctx.measureText(text).width + 32;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y - 22, width, 44, 22);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + 16, y + 1);
  return width;
}

/**
 * Device screen layout (1848 × 512):
 *   status bar  │ clock · date                         sync · plan version
 *   body        │ slot menu (6 rows) │ selected slot detail │ today's plan
 *   footer      │ notice                                  key hints
 */
export function drawDeviceScreen(
  ctx: CanvasRenderingContext2D,
  state: DemoState,
  minute: string,
  nowMs = Date.now(),
) {
  const w = SCREEN_WIDTH,
    h = SCREEN_HEIGHT,
    pad = 28;
  const p = screenPalette;
  const binding = getBindingState(state);
  const pairing = getPairingState(state);
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 40);
  ctx.clip();
  const background = ctx.createLinearGradient(0, 0, 0, h);
  background.addColorStop(0, "#fff4e2");
  background.addColorStop(1, "#f4dab4");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, w, h);

  // ── Status bar ──────────────────────────────────────────────
  const barH = 68;
  ctx.fillStyle = "#3a2e22";
  ctx.fillRect(0, 0, w, barH);
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = p.paper;
  ctx.font = `bold 40px ${NUM_FONT}`;
  ctx.fillText(minute, pad + 8, barH / 2 + 2);
  const clockW = ctx.measureText(minute).width;
  const now = new Date(nowMs);
  const weekday = "日一二三四五六"[now.getDay()];
  ctx.fillStyle = "rgba(255, 244, 226, 0.7)";
  ctx.font = `28px ${UI_FONT}`;
  ctx.fillText(
    `${now.getMonth() + 1}月${now.getDate()}日 周${weekday}`,
    pad + 8 + clockW + 22,
    barH / 2 + 2,
  );

  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(255, 244, 226, 0.88)";
  ctx.font = `bold 28px ${UI_FONT}`;
  const hasFault =
    (state.activeFaults?.length ?? 0) > 0 || state.clockTrusted === false;
  const centerTitle =
    pairing.phase === "BIND_CELEBRATING"
      ? "智能药盒 · 绑定成功"
      : pairing.phase === "PAIRING_ACTIVE"
        ? pairing.isRebind
          ? "智能药盒 · 重新配对中"
          : "智能药盒 · 等待扫码配对"
        : pairing.phase === "PAIRING_EXPIRED"
          ? "智能药盒 · 配对码已过期"
          : pairing.phase === "CONFIRM_OPEN"
            ? pairing.isRebind
              ? "智能药盒 · 重新配对确认"
              : "智能药盒 · 开启配对确认"
            : binding.status === "UNBOUND"
              ? "智能药盒 · 未绑定"
              : hasFault
                ? "智能药盒 · 设备异常"
                : state.localPaused
                  ? "智能药盒 · 本地暂停"
                  : state.activeReminder
                    ? `用药提醒 · ${state.activeReminder.slot}号仓`
                    : "智能药盒";
  ctx.fillText(centerTitle, w / 2, barH / 2 + 2);

  const unreadMessages = getUnreadGuardianMessages(state);
  const wsStatus = state.connectionStatus ?? "disconnected";
  const isConnected = wsStatus === "connected";
  const isConnecting =
    wsStatus === "connecting" || wsStatus === "reconnecting";
  const syncText =
    binding.status === "UNBOUND"
      ? "未绑定"
      : isConnected
        ? "WS 在线"
        : isConnecting
          ? "WS 重连中"
          : state.activePlan?.source === "backend"
            ? "离线缓存"
            : "本地演示";
  const batteryText = `${state.batteryPercent ?? 92}%`;

  let statusRightX = w - pad - 8;
  ctx.textAlign = "right";
  ctx.font = `26px ${UI_FONT}`;
  ctx.fillStyle = "rgba(255, 244, 226, 0.78)";
  ctx.fillText(batteryText, statusRightX, barH / 2 + 2);
  statusRightX -= ctx.measureText(batteryText).width + 24;

  ctx.font = `26px ${UI_FONT}`;
  ctx.fillStyle = "rgba(255, 244, 226, 0.9)";
  ctx.fillText(syncText, statusRightX, barH / 2 + 2);
  const syncW = ctx.measureText(syncText).width;
  ctx.fillStyle =
    binding.status === "UNBOUND"
      ? "#f0b46a"
      : hasFault
        ? "#ef8d73"
        : isConnected
          ? "#8fd19e"
          : "#f0b46a";
  ctx.beginPath();
  ctx.arc(statusRightX - syncW - 16, barH / 2 + 1, 8, 0, Math.PI * 2);
  ctx.fill();
  statusRightX -= syncW + 44;

  if (binding.status === "BOUND" && unreadMessages.length > 0) {
    const msgBadge = `留言 ${unreadMessages.length}`;
    ctx.font = `bold 24px ${UI_FONT}`;
    const bw = ctx.measureText(msgBadge).width + 26;
    ctx.fillStyle = "#d97b38";
    ctx.beginPath();
    ctx.roundRect(statusRightX - bw, barH / 2 - 18, bw, 36, 18);
    ctx.fill();
    ctx.fillStyle = p.paper;
    ctx.textAlign = "center";
    ctx.fillText(msgBadge, statusRightX - bw / 2, barH / 2 + 1);
  }

  // ── Body ────────────────────────────────────────────────────
  const bodyTop = barH + 18,
    bodyBottom = 432;
  const bodyH = bodyBottom - bodyTop;
  const showSpecialBody =
    pairing.phase !== "IDLE" || binding.status === "UNBOUND";

  if (showSpecialBody) {
    const cardW = w - pad * 2;
    const fpDisplay = formatFingerprint(
      pairing.fingerprint ?? binding.deviceFingerprint,
    );

    if (pairing.phase === "BIND_CELEBRATING") {
      ctx.fillStyle = p.card;
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(pad, bodyTop, cardW, bodyH, 26);
      ctx.fill();
      ctx.stroke();

      chip(
        ctx,
        "✓ 配对已生效",
        pad + 36,
        bodyTop + 56,
        p.accent,
        p.paper,
        `bold 28px ${UI_FONT}`,
      );
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = p.accent;
      ctx.font = `bold 64px ${UI_FONT}`;
      ctx.fillText("绑定成功 · 正在上线", pad + 36, bodyTop + 156);

      ctx.fillStyle = p.ink;
      ctx.font = `30px ${UI_FONT}`;
      const ownerLine = binding.patientDisplayName
        ? `当前用药人：${binding.patientDisplayName} · 绑定纪元 #${binding.bindingEpoch ?? 1}`
        : `绑定纪元 #${binding.bindingEpoch ?? 1} · 即将切换至常规用药界面`;
      ctx.fillText(ownerLine, pad + 36, bodyTop + 232, cardW - 440);

      ctx.fillStyle = p.muted;
      ctx.font = `26px ${UI_FONT}`;
      ctx.fillText(
        `设备 ID：${binding.deviceId} · 型号 ${binding.deviceModel} · 特征码 ${fpDisplay}`,
        pad + 36,
        bodyTop + 286,
        cardW - 440,
      );

      // Right celebration status pill
      const pillW = 340,
        pillH = 128;
      const pillX = pad + cardW - pillW - 36;
      const pillY = bodyTop + (bodyH - pillH) / 2;
      ctx.fillStyle = p.accentSoft;
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, 22);
      ctx.fill();
      ctx.textAlign = "center";
      ctx.fillStyle = p.accent;
      ctx.font = `bold 34px ${UI_FONT}`;
      ctx.fillText("六仓暖白齐亮", pillX + pillW / 2, pillY + 46);
      ctx.font = `26px ${UI_FONT}`;
      ctx.fillText("已领票 · 准备建连", pillX + pillW / 2, pillY + 90);
    } else if (pairing.phase === "CONFIRM_OPEN") {
      const accentColor = pairing.isRebind ? p.danger : p.accent;
      const softFill = pairing.isRebind ? p.dangerSoft : p.accentSoft;
      ctx.fillStyle = p.card;
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(pad, bodyTop, cardW, bodyH, 26);
      ctx.fill();
      ctx.stroke();

      chip(
        ctx,
        pairing.isRebind ? "重新配对警示" : "首次扫码配对",
        pad + 36,
        bodyTop + 54,
        accentColor,
        p.paper,
        `bold 28px ${UI_FONT}`,
      );
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = p.ink;
      ctx.font = `bold 52px ${UI_FONT}`;
      ctx.fillText(
        pairing.isRebind
          ? "重新配对将允许管理端换绑当前药盒"
          : "开启 180 秒动态特征二维码？",
        pad + 36,
        bodyTop + 146,
        1180,
      );
      ctx.fillStyle = p.muted;
      ctx.font = `28px ${UI_FONT}`;
      ctx.fillText(
        `设备 ID：${binding.deviceId} · 型号 ${binding.deviceModel} · 特征码 ${fpDisplay}`,
        pad + 36,
        bodyTop + 216,
        1180,
      );
      ctx.fillStyle = accentColor;
      ctx.font = `bold 28px ${UI_FONT}`;
      ctx.fillText(
        pairing.isRebind
          ? "请确认现场操作：换绑后将立即撤销旧授权会话并开启新纪元"
          : "开启后请使用已登录管理端扫描画布上方二维码并核对特征码",
        pad + 36,
        bodyTop + 276,
        1180,
      );

      const boxW = 420,
        boxX = pad + cardW - boxW - 36;
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.roundRect(boxX, bodyTop + 62, boxW, 92, 20);
      ctx.fill();
      ctx.textAlign = "center";
      ctx.fillStyle = p.paper;
      ctx.font = `bold 34px ${UI_FONT}`;
      ctx.fillText("✓ 再按「确认」开启", boxX + boxW / 2, bodyTop + 108);

      ctx.fillStyle = softFill;
      ctx.beginPath();
      ctx.roundRect(boxX, bodyTop + 184, boxW, 84, 20);
      ctx.fill();
      ctx.fillStyle = accentColor;
      ctx.font = `bold 30px ${UI_FONT}`;
      ctx.fillText("← 按「返回」取消", boxX + boxW / 2, bodyTop + 226);
    } else if (pairing.phase === "PAIRING_ACTIVE") {
      const leftW = 1060;
      const rightX = pad + leftW + 24;
      const rightW = cardW - leftW - 24;
      const remaining = getPairingRemainingSeconds(pairing, nowMs);
      const urgentCountdown = remaining <= 30;

      // Left card: fingerprint + short code + device identity
      ctx.fillStyle = p.card;
      ctx.strokeStyle = pairing.isRebind ? p.danger : p.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(pad, bodyTop, leftW, bodyH, 24);
      ctx.fill();
      ctx.stroke();

      const tagW = chip(
        ctx,
        "等待管理端扫码核对",
        pad + 32,
        bodyTop + 48,
        p.accent,
        p.paper,
        `bold 26px ${UI_FONT}`,
      );
      if (pairing.isRebind) {
        chip(
          ctx,
          "允许换绑",
          pad + 32 + tagW + 14,
          bodyTop + 48,
          p.danger,
          p.paper,
          `bold 26px ${UI_FONT}`,
        );
      }

      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = p.muted;
      ctx.font = `26px ${UI_FONT}`;
      ctx.fillText("肉眼核对特征码", pad + 34, bodyTop + 112);

      ctx.fillStyle = p.accent;
      ctx.font = `bold 94px ${NUM_FONT}`;
      ctx.fillText(fpDisplay, pad + 32, bodyTop + 196);

      ctx.fillStyle = p.ink;
      ctx.font = `bold 28px ${UI_FONT}`;
      ctx.fillText(
        `短口令：${pairing.shortCode ?? "----"}   ·   设备：${binding.deviceId} (${binding.deviceModel})`,
        pad + 34,
        bodyTop + 286,
        leftW - 68,
      );

      // Right card: countdown + instruction
      ctx.fillStyle = p.card;
      ctx.strokeStyle = urgentCountdown ? p.danger : p.faint;
      ctx.lineWidth = urgentCountdown ? 3 : 2;
      ctx.beginPath();
      ctx.roundRect(rightX, bodyTop, rightW, bodyH, 24);
      ctx.fill();
      ctx.stroke();

      chip(
        ctx,
        "二维码倒计时",
        rightX + 32,
        bodyTop + 48,
        urgentCountdown ? p.dangerSoft : p.accentSoft,
        urgentCountdown ? p.danger : p.accent,
        `bold 26px ${UI_FONT}`,
      );
      ctx.textAlign = "left";
      ctx.fillStyle = urgentCountdown ? p.danger : p.accent;
      ctx.font = `bold 96px ${NUM_FONT}`;
      ctx.fillText(formatCountdown(remaining), rightX + 32, bodyTop + 172);

      ctx.fillStyle = p.muted;
      ctx.font = `26px ${UI_FONT}`;
      ctx.fillText(
        "请在画布上方扫描二维码，核对特征码后确认",
        rightX + 32,
        bodyTop + 266,
        rightW - 64,
      );
      ctx.fillText(
        "按盒端「← 返回」可随时作废本次配对码",
        rightX + 32,
        bodyTop + 306,
        rightW - 64,
      );
    } else if (pairing.phase === "PAIRING_EXPIRED") {
      ctx.fillStyle = p.card;
      ctx.strokeStyle = p.danger;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(pad, bodyTop, cardW, bodyH, 26);
      ctx.fill();
      ctx.stroke();

      chip(
        ctx,
        "180 秒已超时",
        pad + 36,
        bodyTop + 56,
        p.danger,
        p.paper,
        `bold 28px ${UI_FONT}`,
      );
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = p.danger;
      ctx.font = `bold 56px ${UI_FONT}`;
      ctx.fillText("配对二维码已自动失效", pad + 36, bodyTop + 156);
      ctx.fillStyle = p.ink;
      ctx.font = `30px ${UI_FONT}`;
      ctx.fillText(
        "按盒端「✓ 确认」键或点击彩屏立即刷新新的 180 秒配对码，按「← 返回」退出",
        pad + 36,
        bodyTop + 244,
        cardW - 72,
      );
    } else {
      // UNBOUND + IDLE
      ctx.fillStyle = p.card;
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(pad, bodyTop, cardW, bodyH, 26);
      ctx.fill();
      ctx.stroke();

      chip(
        ctx,
        "设备尚未绑定",
        pad + 36,
        bodyTop + 56,
        p.amber,
        p.paper,
        `bold 28px ${UI_FONT}`,
      );
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = p.ink;
      ctx.font = `bold 54px ${UI_FONT}`;
      ctx.fillText("请使用管理端扫码绑定药盒", pad + 36, bodyTop + 152, 1100);
      ctx.fillStyle = p.muted;
      ctx.font = `28px ${UI_FONT}`;
      ctx.fillText(
        `设备 ID：${binding.deviceId} · 型号 ${binding.deviceModel} · 6 仓 · 特征码 ${fpDisplay}`,
        pad + 36,
        bodyTop + 226,
        1120,
      );
      ctx.fillText(
        "仅支持现场确认后开启 180 秒动态二维码，管理端须先登录后扫码核对",
        pad + 36,
        bodyTop + 280,
        1120,
      );

      const ctaW = 480,
        ctaH = 128;
      const ctaX = pad + cardW - ctaW - 36;
      const ctaY = bodyTop + (bodyH - ctaH) / 2;
      ctx.fillStyle = p.accent;
      ctx.beginPath();
      ctx.roundRect(ctaX, ctaY, ctaW, ctaH, 24);
      ctx.fill();
      ctx.textAlign = "center";
      ctx.fillStyle = p.paper;
      ctx.font = `bold 36px ${UI_FONT}`;
      ctx.fillText("✓ 按确认键开启配对", ctaX + ctaW / 2, ctaY + 46);
      ctx.fillStyle = "rgba(255, 250, 240, 0.85)";
      ctx.font = `26px ${UI_FONT}`;
      ctx.fillText("或直接点击本彩屏进入", ctaX + ctaW / 2, ctaY + 90);
    }
  } else {
    // Left: slot menu, driven by the ▲/▼ keys.
    const menuX = pad,
      menuW = 440;
    const rowH = bodyH / slotIds.length;
    slotIds.forEach((id, i) => {
      const slot = state.slots[id];
      const y = bodyTop + i * rowH;
      const cy = y + rowH / 2;
      const active = id === state.selected;
      const reminding = state.activeReminder?.slot === id;
      if (active) {
        ctx.fillStyle = reminding ? p.amber : p.accent;
        ctx.beginPath();
        ctx.roundRect(menuX, y + 3, menuW, rowH - 6, 14);
        ctx.fill();
      } else if (reminding) {
        ctx.fillStyle = "rgba(182, 90, 42, 0.16)";
        ctx.beginPath();
        ctx.roundRect(menuX, y + 3, menuW, rowH - 6, 14);
        ctx.fill();
      } else if (i > 0) {
        ctx.fillStyle = p.faint;
        ctx.fillRect(menuX + 16, y, menuW - 32, 2);
      }
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";
      ctx.font = `bold 30px ${NUM_FONT}`;
      ctx.fillStyle = active ? p.paper : reminding ? p.amber : p.ink;
      ctx.fillText(String(id), menuX + 34, cy + 1);
      drawMedicineIcon(ctx, slot.medicine, menuX + 88, cy, 17, active);
      ctx.textAlign = "left";
      ctx.font = `${active ? "bold " : ""}30px ${UI_FONT}`;
      ctx.fillStyle = active ? p.paper : slot.medicine ? p.ink : p.muted;
      const name = slot.medicine
        ? medicineCatalog[slot.medicine].shortLabel.split(" ")[0]
        : "空仓";
      ctx.fillText(name, menuX + 122, cy + 1, 170);
      ctx.textAlign = "right";
      ctx.font = `28px ${UI_FONT}`;
      ctx.fillStyle = active ? "rgba(255, 250, 240, 0.85)" : p.muted;
      ctx.fillText(`${slot.pills.length}粒`, menuX + menuW - 52, cy + 1);
      const status = slotStatus(slot);
      ctx.fillStyle = reminding
        ? active
          ? p.paper
          : p.amber
        : slot.open || slot.confirmed
          ? active
            ? p.paper
            : status.color
          : active
            ? "rgba(255, 250, 240, 0.35)"
            : "rgba(109, 88, 66, 0.25)";
      ctx.beginPath();
      ctx.arc(menuX + menuW - 26, cy, 8, 0, Math.PI * 2);
      ctx.fill();
    });

    // Center: detail card for the selected slot.
    const cardX = menuX + menuW + 20,
      cardW = 760;
    ctx.fillStyle = p.card;
    ctx.strokeStyle =
      state.activeReminder?.slot === state.selected ? p.amber : p.faint;
    ctx.lineWidth = state.activeReminder?.slot === state.selected ? 3 : 2;
    ctx.beginPath();
    ctx.roundRect(cardX, bodyTop, cardW, bodyH, 24);
    ctx.fill();
    ctx.stroke();

    const slot = state.slots[state.selected];
    const isRemindingSelected = state.activeReminder?.slot === state.selected;
    const status = isRemindingSelected
      ? { label: "用药提醒", color: p.amber }
      : slotStatus(slot);
    const info = slot.medicine ? medicineCatalog[slot.medicine] : null;

    ctx.textBaseline = "middle";
    const chipY = bodyTop + 44;
    const slotChipW = chip(
      ctx,
      `${state.selected}号仓`,
      cardX + 28,
      chipY,
      isRemindingSelected ? p.amber : p.accent,
      p.paper,
    );
    chip(
      ctx,
      status.label,
      cardX + 28 + slotChipW + 12,
      chipY,
      isRemindingSelected || slot.open || slot.confirmed
        ? `${status.color}22`
        : p.faint,
      status.color,
    );

    // "配药 ›" affordance: the whole screen opens the slot configuration panel.
    ctx.font = `bold 28px ${UI_FONT}`;
    const cfgText = "配药 ›";
    const cfgW = ctx.measureText(cfgText).width + 36;
    ctx.fillStyle = p.accentSoft;
    ctx.beginPath();
    ctx.roundRect(cardX + cardW - 28 - cfgW, chipY - 24, cfgW, 48, 24);
    ctx.fill();
    ctx.fillStyle = p.accent;
    ctx.textAlign = "center";
    ctx.fillText(cfgText, cardX + cardW - 28 - cfgW / 2, chipY + 1);

    drawMedicineIcon(ctx, slot.medicine, cardX + 92, bodyTop + 150, 48);
    ctx.textAlign = "left";
    ctx.fillStyle = info ? p.ink : p.muted;
    ctx.font = `bold 54px ${UI_FONT}`;
    ctx.fillText(info ? info.name : "未装药", cardX + 172, bodyTop + 132, 540);
    ctx.fillStyle = isRemindingSelected ? p.amber : p.muted;
    ctx.font = `${isRemindingSelected ? "bold " : ""}26px ${UI_FONT}`;
    const latestUnread = unreadMessages[0];
    const subline = isRemindingSelected
      ? "请取出计划剂量后，按盒端「确认」键完成服药"
      : latestUnread
        ? `留言(${latestUnread.senderName})：${latestUnread.textContent ?? "语音留言"}`
        : info
          ? `单粒 ${formatWeight(info.weightGrams)} · 每仓最多 6 粒`
          : "点击屏幕或从右侧托盘取药放入";
    ctx.fillText(subline, cardX + 174, bodyTop + 184, 540);

    // Stat cells: count / weight.
    const statTop = bodyTop + 228,
      statH = bodyH - 228 - 20;
    const stats = [
      { label: "数量", value: String(slot.pills.length), unit: "粒" },
      {
        label: "称重",
        value: slotWeightGrams(slot).toFixed(1),
        unit: "g",
      },
    ];
    const statW = (cardW - 56 - 16) / stats.length;
    stats.forEach((stat, i) => {
      const x = cardX + 28 + i * (statW + 16);
      ctx.fillStyle = "rgba(244, 214, 172, 0.55)";
      ctx.beginPath();
      ctx.roundRect(x, statTop, statW, statH, 16);
      ctx.fill();
      ctx.textAlign = "left";
      ctx.fillStyle = p.muted;
      ctx.font = `26px ${UI_FONT}`;
      ctx.fillText(stat.label, x + 22, statTop + statH / 2 + 1);
      ctx.textAlign = "right";
      ctx.font = `26px ${UI_FONT}`;
      const unitW = ctx.measureText(stat.unit).width;
      ctx.fillText(stat.unit, x + statW - 22, statTop + statH / 2 + 4);
      ctx.fillStyle = p.ink;
      ctx.font = `bold 44px ${NUM_FONT}`;
      ctx.fillText(
        stat.value,
        x + statW - 30 - unitW,
        statTop + statH / 2 + 2,
      );
    });

    // Right: today's medication plan.
    const planX = cardX + cardW + 20,
      planW = w - pad - planX;
    const plan = state.activePlan;
    const planView = summarizeActivePlan(plan);
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = p.ink;
    ctx.font = `bold 30px ${UI_FONT}`;
    ctx.fillText("用药计划", planX + 8, bodyTop + 26);
    ctx.font = `bold 24px ${UI_FONT}`;
    chip(
      ctx,
      planView.badge,
      planX + planW - ctx.measureText(planView.badge).width - 32,
      bodyTop + 26,
      planView.active ? p.accentSoft : p.faint,
      planView.active ? p.accent : p.muted,
      `bold 24px ${UI_FONT}`,
    );

    const listTop = bodyTop + 64;
    if (!plan || plan.status === "PAUSED" || plan.tasks.length === 0) {
      ctx.textAlign = "center";
      ctx.fillStyle = p.muted;
      ctx.font = `28px ${UI_FONT}`;
      ctx.fillText(
        planView.summary,
        planX + planW / 2,
        (listTop + bodyBottom) / 2,
        planW - 32,
      );
    } else {
      const maxRows = 4;
      const taskRowH = (bodyBottom - listTop) / maxRows;
      const overflow = plan.tasks.length > maxRows;
      const shown = plan.tasks.slice(0, overflow ? maxRows - 1 : maxRows);
      const taskStateView = (taskState?: string) => {
        switch (taskState) {
          case "REMINDING":
            return { text: "提醒中", color: p.amber };
          case "TAKEN":
          case "TAKEN_LATE":
            return { text: "✓ 已服", color: p.accent };
          case "PARTIAL":
            return { text: "待复核", color: p.amber };
          case "MISSED":
            return { text: "漏药", color: p.danger };
          case "SKIPPED":
            return { text: "已跳过", color: p.muted };
          default:
            return { text: "", color: p.muted };
        }
      };
      shown.forEach((task, i) => {
        const y = listTop + i * taskRowH;
        const cy = y + taskRowH / 2;
        const mine = task.slot === state.selected;
        const isRemindingTask = state.activeReminder?.taskId === task.taskId;
        ctx.fillStyle = isRemindingTask
          ? "rgba(182, 90, 42, 0.16)"
          : mine
            ? "rgba(33, 72, 59, 0.1)"
            : "rgba(255, 250, 240, 0.55)";
        ctx.beginPath();
        ctx.roundRect(planX, y + 4, planW, taskRowH - 8, 14);
        ctx.fill();
        if (mine || isRemindingTask) {
          ctx.fillStyle = isRemindingTask ? p.amber : p.accent;
          ctx.beginPath();
          ctx.roundRect(planX, y + 4, 8, taskRowH - 8, [14, 0, 0, 14]);
          ctx.fill();
        }
        ctx.textAlign = "left";
        ctx.fillStyle = isRemindingTask ? p.amber : mine ? p.accent : p.ink;
        ctx.font = `bold 32px ${NUM_FONT}`;
        ctx.fillText(task.timeLabel, planX + 24, cy + 1);
        ctx.font = `26px ${UI_FONT}`;
        ctx.fillStyle = p.ink;
        ctx.fillText(
          `${task.slot}仓 ×${task.quantity}${task.unit}`,
          planX + 132,
          cy + 1,
        );
        const badge = taskStateView(task.state);
        if (badge.text) {
          ctx.textAlign = "right";
          ctx.font = `bold 24px ${UI_FONT}`;
          ctx.fillStyle = badge.color;
          ctx.fillText(badge.text, planX + planW - 20, cy + 1);
        }
      });
      if (overflow) {
        ctx.textAlign = "center";
        ctx.fillStyle = p.muted;
        ctx.font = `26px ${UI_FONT}`;
        ctx.fillText(
          `还有 ${plan.tasks.length - shown.length} 项…`,
          planX + planW / 2,
          listTop + (maxRows - 0.5) * taskRowH,
        );
      }
    }
  }

  // ── Footer: notice + key hints ──────────────────────────────
  const footTop = 446;
  ctx.fillStyle = p.faint;
  ctx.fillRect(pad, footTop, w - pad * 2, 2);
  const footY = (footTop + h) / 2 + 2;
  const warn =
    state.notice.startsWith("请先") ||
    state.notice.startsWith("疑似漏药") ||
    state.notice.includes("拒绝") ||
    state.notice.includes("故障") ||
    state.notice.includes("过期") ||
    state.notice.includes("换绑");
  ctx.textAlign = "left";
  ctx.fillStyle = warn ? p.danger : p.ink;
  ctx.font = `${warn ? "bold " : ""}28px ${UI_FONT}`;
  ctx.fillText(state.notice, pad + 8, footY, 1160);

  const hints: [string, string][] =
    pairing.phase === "CONFIRM_OPEN"
      ? [
          ["✓", "确认开启"],
          ["←", "取消"],
        ]
      : pairing.phase === "PAIRING_ACTIVE"
        ? [["←", "退出配对"]]
        : pairing.phase === "PAIRING_EXPIRED"
          ? [
              ["✓", "刷新新码"],
              ["←", "退出"],
            ]
          : pairing.phase === "BIND_CELEBRATING"
            ? [["✓", "绑定成功"]]
            : binding.status === "UNBOUND"
              ? [["✓", "开启配对"]]
              : [
                  ["▲▼", "选仓"],
                  ["✓", "确认"],
                  ["←", "返回"],
                ];
  let hx = w - pad - 8;
  ctx.textAlign = "right";
  for (let i = hints.length - 1; i >= 0; i--) {
    const [glyph, label] = hints[i];
    ctx.font = `26px ${UI_FONT}`;
    ctx.fillStyle = p.muted;
    ctx.fillText(label, hx, footY);
    hx -= ctx.measureText(label).width + 10;
    ctx.font = `bold 24px ${UI_FONT}`;
    const gw = ctx.measureText(glyph).width + 18;
    ctx.fillStyle = "rgba(58, 46, 34, 0.12)";
    ctx.beginPath();
    ctx.roundRect(hx - gw, footY - 18, gw, 36, 8);
    ctx.fill();
    ctx.fillStyle = p.ink;
    ctx.textAlign = "center";
    ctx.fillText(glyph, hx - gw / 2, footY + 1);
    ctx.textAlign = "right";
    hx -= gw + 30;
  }
  ctx.restore();
}

export function createContactShadow() {
  const group = new THREE.Group();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  ctx.filter = "blur(23px)";
  ctx.fillStyle = "rgba(65,48,28,0.25)";
  ctx.beginPath();
  ctx.roundRect(80, 94, 352, 324, 54);
  ctx.fill();
  const texture = new THREE.CanvasTexture(canvas);
  const boxShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(11.4, 8.8),
    new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  boxShadow.rotation.x = -Math.PI / 2;
  boxShadow.position.y = 0.005;
  group.add(boxShadow);

  const trayShadowGeo = new THREE.PlaneGeometry(2.95, 2.35);
  const trayShadowMat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
    toneMapped: false,
  });
  for (let i = 0; i < medicineKinds.length; i++) {
    const { x, z } = trayPosition(i);
    const shadow = new THREE.Mesh(trayShadowGeo, trayShadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(x, 0.005, z);
    group.add(shadow);
  }
  return {
    group,
    setOpacity(opacity: number) {
      boxShadow.material.opacity = opacity;
      trayShadowMat.opacity = 0.75 * opacity;
    },
  };
}
