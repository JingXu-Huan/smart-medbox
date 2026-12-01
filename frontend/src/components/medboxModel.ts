import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
  formatWeight,
  medicineCatalog,
  medicineKinds,
  slotIds,
  slotWeightGrams,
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
    [0.38, 8.67, 6.07, 0.57],
    [0.48, 8.73, 6.13, 0.59],
    [0.62, 8.76, 6.16, 0.6],
    [1.38, 8.76, 6.16, 0.6],
    [1.52, 8.73, 6.13, 0.59],
    [1.64, 8.67, 6.07, 0.57],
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
};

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
  const bottom = surface(
    extrude(outline(8.6, 6.0, 0.55), 0.17, 0.09),
    shellMaterial,
  );
  bottom.position.y = 0.13;
  root.add(bottom);
  const seam = surface(
    extrude(outline(8.65, 6.05, 0.56), 0.025, 0.012),
    sealMaterial,
  );
  seam.position.y = 0.315;
  root.add(seam);
  for (const x of [-3.2, 3.2])
    for (const z of [-2.1, 2.1]) {
      const foot = surface(
        new THREE.CylinderGeometry(0.24, 0.27, 0.12, 24),
        new THREE.MeshStandardMaterial({ color: 0x635e53, roughness: 1 }),
      );
      foot.position.set(x, 0.06, z);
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
  const ghostTabletMaterial = tabletMaterial.clone();
  const ghostCapsuleWarm = capsuleWarmMaterial.clone();
  const ghostCapsuleCream = capsuleCreamMaterial.clone();
  const ghostOvalMaterial = ovalMaterial.clone();
  for (const mat of [
    ghostTabletMaterial,
    ghostCapsuleWarm,
    ghostCapsuleCream,
    ghostOvalMaterial,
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

  const panel = new THREE.Group();
  panel.position.set(0, 0.96, 2.86);
  panel.rotation.x = -0.4;
  root.add(panel);
  const bezelMaterial = new THREE.MeshStandardMaterial({
    color: 0xbca58a,
    roughness: 0.4,
    metalness: 0.22,
  });
  const bezel = surface(
    extrude(outline(4.2, 1.48, 0.25), 0.06, 0.035, false),
    bezelMaterial,
  );
  bezel.position.set(-1.3, 0, 0.01);
  panel.add(bezel);
  const screenInset = surface(
    extrude(outline(3.98, 1.27, 0.2), 0.025, 0.02, false),
    new THREE.MeshStandardMaterial({ color: 0x72614e, roughness: 0.48 }),
  );
  screenInset.position.set(-1.3, 0, 0.09);
  panel.add(screenInset);
  const screenCanvas = document.createElement("canvas");
  screenCanvas.width = 1536;
  screenCanvas.height = 512;
  const screenTexture = new THREE.CanvasTexture(screenCanvas);
  screenTexture.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(3.83, 1.18),
    new THREE.MeshBasicMaterial({
      map: screenTexture,
      transparent: true,
      toneMapped: false,
    }),
  );
  // Keep the display ahead of the inset's bevel, whose front reaches z = 0.135.
  screen.position.set(-1.3, 0, 0.15);
  screen.userData.action = { type: "screen" } satisfies PickAction;
  panel.add(screen);
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(3.81, 1.16),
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
  glass.position.set(-1.3, 0, 0.16);
  glass.raycast = () => {};
  panel.add(glass);

  const keys = deviceKeys.map(({ key, label }, i) => {
    const x = 1.62 + (i % 2) * 1.14,
      y = i < 2 ? 0.4 : -0.4;
    const socket = surface(
      extrude(outline(1.04, 0.74, 0.19), 0.032, 0.02, false),
      bezelMaterial,
    );
    socket.position.set(x, y, 0.035);
    panel.add(socket);
    const group = new THREE.Group();
    group.position.set(x, y, 0.09);
    group.userData.action = { type: "key", key } satisfies PickAction;
    const material = new THREE.MeshPhysicalMaterial({
      color: 0xe5d5bf,
      roughness: 0.48,
      bumpMap: grain,
      bumpScale: 0.004,
      clearcoat: 0.22,
    });
    const button = surface(
      extrude(outline(0.96, 0.66, 0.17), 0.082, 0.028, false),
      material,
    );
    const icon = marking(label, 0.82, 0.56, key);
    icon.position.z = 0.114;
    group.add(button, icon);
    panel.add(group);
    return { key, group, material, restZ: 0.09 };
  });

  // Subtle recessed acoustic slot grille placed cleanly on the left side flank.
  const speaker = new THREE.Group();
  speaker.position.set(-4.382, 1.02, 0.05);
  speaker.rotation.y = -Math.PI / 2;
  const speakerSlotMaterial = new THREE.MeshStandardMaterial({
    color: 0x5c5245,
    roughness: 0.9,
  });
  const speakerRecess = surface(
    extrude(outline(1.56, 0.42, 0.18), 0.008, 0.006, false),
    sealMaterial,
  );
  speakerRecess.receiveShadow = true;
  speakerRecess.castShadow = false;
  speaker.add(speakerRecess);
  const slotGeo = extrude(outline(0.055, 0.24, 0.026), 0.004, 0.002, false);
  for (let i = 0; i < 7; i++) {
    const slotMesh = new THREE.Mesh(slotGeo, speakerSlotMaterial);
    slotMesh.position.set(-0.54 + i * 0.18, 0, 0.011);
    speaker.add(slotMesh);
  }
  root.add(speaker);
  // Three medicine tray dishes positioned cleanly to the right of the medbox.
  const trayHaloTemplate = createSurfaceHalo(2.26, 1.78, 2.02, 1.55, 0.29);
  const trayBaseGeo = extrude(outline(2.15, 1.68, 0.32), 0.12, 0.03);
  const trayRimGeo = extrude(ring(2.15, 1.68, 0.12, 0.32), 0.13, 0.025);
  const trayBandGeo = extrude(ring(2.08, 1.61, 0.05, 0.29), 0.012, 0.004);
  const trayFloorGeo = extrude(outline(1.89, 1.42, 0.22), 0.03, 0.015);
  const trays = medicineKinds.map((medicine, i) => {
    const x = 6.15,
      z = (i - 1) * 1.98;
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

export function drawDeviceScreen(
  ctx: CanvasRenderingContext2D,
  state: DemoState,
  minute: string,
) {
  const w = 1536,
    h = 512;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 50);
  ctx.clip();
  const background = ctx.createLinearGradient(0, 0, 0, h);
  background.addColorStop(0, "#fff2dc");
  background.addColorStop(1, "#f3d3a8");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#302518";
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.font = "bold 172px Arial, sans-serif";
  ctx.fillText(minute, 68, 192);

  const slot = state.slots[state.selected];
  const weightText = formatWeight(slotWeightGrams(slot));

  // Top-right: local demo badge + live simulated compartment weight readout.
  ctx.fillStyle = "#64785c";
  ctx.font = "52px sans-serif";
  ctx.textAlign = "right";
  ctx.fillText("本地演示", 1468, 86);

  ctx.fillStyle = "#21483b";
  ctx.font = "bold 104px Arial, sans-serif";
  ctx.fillText(weightText, 1468, 200);
  const weightWidth = ctx.measureText(weightText).width;
  ctx.fillStyle = "#6d5842";
  ctx.font = "52px sans-serif";
  ctx.fillText(
    `称重 · ${slot.pills.length}粒`,
    1468 - weightWidth - 28,
    188,
    460,
  );

  const strip = ctx.createLinearGradient(0, 248, 0, 457);
  strip.addColorStop(0, "#ffd59f");
  strip.addColorStop(1, "#f6be86");
  ctx.fillStyle = strip;
  ctx.beginPath();
  ctx.roundRect(45, 242, 1446, 216, 48);
  ctx.fill();

  // Draw an icon matching the compartment's assigned medicine.
  ctx.save();
  ctx.translate(162, 350);
  if (slot.medicine === "tablet") {
    ctx.fillStyle = "#fffaf0";
    ctx.strokeStyle = "#b59a7b";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(0, 0, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-40, 0);
    ctx.lineTo(40, 0);
    ctx.stroke();
  } else if (slot.medicine === "oval") {
    ctx.rotate(-Math.PI / 6);
    ctx.fillStyle = "#6c8b6a";
    ctx.strokeStyle = "#4b6649";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(0, 0, 74, 44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (slot.medicine === "capsule") {
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = "#b5663b";
    ctx.beginPath();
    ctx.roundRect(-40, -78, 80, 156, 38);
    ctx.fill();
    ctx.fillStyle = "#f9f1e4";
    ctx.beginPath();
    ctx.roundRect(-40, 0, 80, 78, [0, 0, 38, 38]);
    ctx.fill();
    ctx.strokeStyle = "#d4a678";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-40, 0);
    ctx.lineTo(40, 0);
    ctx.stroke();
  } else {
    ctx.strokeStyle = "rgba(109, 88, 66, 0.45)";
    ctx.lineWidth = 7;
    ctx.setLineDash([14, 12]);
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  const medName = slot.medicine
    ? medicineCatalog[slot.medicine].name
    : "未装药";
  const headline = state.notice.startsWith("请先打开")
    ? "请先打开药仓"
    : `${state.selected}号仓 · ${medName}`;
  const stateLabel = slot.confirmed
    ? "已确认"
    : slot.open
      ? "已打开"
      : "已合盖";
  const subline = slot.medicine
    ? `${stateLabel} · ${slot.pills.length}粒`
    : `${stateLabel} · 点击右侧配药`;

  ctx.fillStyle = "#352519";
  ctx.font = "bold 92px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(headline, 268, 344, 980);

  ctx.fillStyle = "#6d4e34";
  ctx.font = "50px sans-serif";
  ctx.fillText(subline, 270, 418, 980);

  // Subtle pill badge hinting that clicking the N号仓 bar configures its medicines.
  ctx.fillStyle = "rgba(33, 72, 59, 0.14)";
  ctx.beginPath();
  ctx.roundRect(1284, 304, 178, 92, 46);
  ctx.fill();
  ctx.fillStyle = "#21483b";
  ctx.font = "bold 46px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("配药 ›", 1375, 367);

  ctx.fillStyle = "#6d5842";
  ctx.font = "36px sans-serif";
  ctx.fillText(state.notice, w / 2, 495, 1450);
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
    const shadow = new THREE.Mesh(trayShadowGeo, trayShadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(6.15, 0.005, (i - 1) * 1.98);
    group.add(shadow);
  }
  return group;
}
