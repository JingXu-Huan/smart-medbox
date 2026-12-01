import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { slotIds, type DemoState, type DeviceKey } from "../device/model";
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
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = ctx.strokeStyle = "#4b443a";
  if (key) {
    ctx.lineWidth = 24;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    if (key === "up" || key === "down") {
      const sign = key === "up" ? 1 : -1;
      ctx.moveTo(256, 256 + sign * 100);
      ctx.lineTo(256, 256 - sign * 100);
      ctx.moveTo(166, 256 - sign * 10);
      ctx.lineTo(256, 256 - sign * 100);
      ctx.lineTo(346, 256 - sign * 10);
    } else if (key === "confirm") {
      ctx.moveTo(145, 262);
      ctx.lineTo(221, 335);
      ctx.lineTo(374, 170);
    } else {
      ctx.moveTo(370, 256);
      ctx.lineTo(150, 256);
      ctx.moveTo(245, 160);
      ctx.lineTo(150, 256);
      ctx.lineTo(245, 352);
    }
    ctx.stroke();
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

function createSlotGlow() {
  const group = new THREE.Group();
  const canvas = document.createElement("canvas");
  const scale = 256,
    width = 2.95,
    depth = 2.6;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(depth * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.strokeStyle = "rgba(255, 204, 132, 0.7)";
  ctx.lineWidth = 0.065 * scale;
  ctx.filter = "blur(11px)";
  ctx.beginPath();
  ctx.roundRect(
    ((width - 2.51) / 2) * scale,
    ((depth - 2.15) / 2) * scale,
    2.51 * scale,
    2.15 * scale,
    0.32 * scale,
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
      toneMapped: false,
    }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.002;
  const band = new THREE.Mesh(
    extrude(ring(2.53, 2.17, 0.025, 0.33), 0.01, 0.005),
    new THREE.MeshBasicMaterial({
      color: 0xffefd2,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  group.add(halo, band);
  return group;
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
  grille.position.set(3.17, 0, 0.015);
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
    const hole = outline(2.36, 2.02, 0.25);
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
  const slotGlows: THREE.Group[] = [];
  const glowTemplate = createSlotGlow();
  const pillMaterial = new THREE.MeshStandardMaterial({
    color: 0xf9f4e9,
    roughness: 0.72,
  });
  const pillGeometry = new THREE.LatheGeometry(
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

  for (const { slot, x, z } of centers) {
    const action: PickAction = { type: "toggle", slot };
    const cup = new THREE.Group();
    cup.userData.action = action;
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
    for (const offset of [-0.29, 0.29]) {
      const pill = surface(pillGeometry, pillMaterial);
      pill.position.set(x + offset, 1.06, z - 0.32);
      cup.add(pill);
    }
    root.add(cup);
    const glow = glowTemplate.clone();
    glow.position.set(x, 1.94, z);
    glow.visible = false;
    // Decorative light must not intercept picking through its transparent center.
    glow.traverse((object) => {
      if (object instanceof THREE.Mesh) object.raycast = () => {};
    });
    root.add(glow);
    slotGlows.push(glow);
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.8, z - 0.94);
    pivot.userData.action = action;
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
      extrude(outline(2.39, 2.05, 0.28, true), 0.085, 0.035),
      material,
    );
    lid.position.set(0, 0.015, 0.94);
    pivot.add(lid);
    const inside = surface(
      extrude(outline(2.21, 1.85, 0.23), 0.05, 0.025),
      shellMaterial,
    );
    inside.position.set(0, -0.075, 0.94);
    pivot.add(inside);
    const number = marking(String(slot), 0.38, 0.38);
    number.rotation.x = -Math.PI / 2;
    number.position.set(-0.78, 0.14, 0.36);
    pivot.add(number);
    const insideNumber = marking(String(slot), 0.42, 0.42);
    insideNumber.rotation.x = Math.PI / 2;
    insideNumber.position.set(0, -0.103, 1.46);
    pivot.add(insideNumber);
    for (const offset of [-0.79, 0.79]) {
      const hinge = surface(
        new THREE.CylinderGeometry(0.105, 0.105, 0.36, 24),
        hingeMaterial,
      );
      hinge.rotation.z = Math.PI / 2;
      hinge.position.set(x + offset, 1.8, z - 0.94);
      root.add(hinge);
      const tab = surface(
        new RoundedBoxGeometry(0.26, 0.13, 0.24, 3, 0.045),
        hingeMaterial,
      );
      tab.position.set(offset, 0.01, 0.13);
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
  bezel.position.set(-1.65, 0, 0.01);
  panel.add(bezel);
  const screenInset = surface(
    extrude(outline(3.98, 1.27, 0.2), 0.025, 0.02, false),
    new THREE.MeshStandardMaterial({ color: 0x72614e, roughness: 0.48 }),
  );
  screenInset.position.set(-1.65, 0, 0.09);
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
  screen.position.set(-1.65, 0, 0.15);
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
  glass.position.set(-1.65, 0, 0.16);
  panel.add(glass);

  const keys = deviceKeys.map(({ key }, i) => {
    const x = 1.05 + (i % 2) * 0.91,
      y = i < 2 ? 0.36 : -0.36;
    const socket = surface(
      extrude(outline(0.83, 0.71, 0.17), 0.03, 0.018, false),
      bezelMaterial,
    );
    socket.position.set(x, y, 0.035);
    panel.add(socket);
    const group = new THREE.Group();
    group.position.set(x, y, 0.09);
    group.userData.action = { type: "key", key } satisfies PickAction;
    const material = new THREE.MeshPhysicalMaterial({
      color: 0xe5d5bf,
      roughness: 0.5,
      bumpMap: grain,
      bumpScale: 0.004,
      clearcoat: 0.18,
    });
    const button = surface(
      extrude(outline(0.76, 0.64, 0.16), 0.075, 0.025, false),
      material,
    );
    const icon = marking("", 0.39, 0.39, key);
    icon.position.z = 0.105;
    group.add(button, icon);
    panel.add(group);
    return { key, group, material, restZ: 0.09 };
  });
  panel.add(createSpeakerGrille(shellMaterial));
  return {
    root,
    pickRoots: [root],
    pivots,
    lids,
    lamps,
    wellLights,
    slotGlows,
    keys,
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
  ctx.font = "bold 190px Arial, sans-serif";
  ctx.fillText(minute, 70, 202);
  ctx.fillStyle = "#64785c";
  ctx.font = "76px sans-serif";
  ctx.textAlign = "right";
  ctx.fillText("本地演示", 1460, 172);
  const strip = ctx.createLinearGradient(0, 248, 0, 457);
  strip.addColorStop(0, "#ffd59f");
  strip.addColorStop(1, "#f6be86");
  ctx.fillStyle = strip;
  ctx.beginPath();
  ctx.roundRect(45, 242, 1446, 216, 48);
  ctx.fill();
  ctx.save();
  ctx.translate(170, 347);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = "#b5663b";
  ctx.beginPath();
  ctx.roundRect(-42, -83, 84, 166, 40);
  ctx.fill();
  ctx.strokeStyle = "#f3c18d";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(-43, 0);
  ctx.lineTo(43, 0);
  ctx.stroke();
  ctx.restore();
  const slot = state.slots[state.selected];
  const message = state.notice.startsWith("请先打开")
    ? "请先打开药仓"
    : slot.confirmed
      ? `${state.selected}号仓 已确认`
      : slot.open
        ? `请取药 · ${state.selected}号仓`
        : `${state.selected}号仓 已合盖`;
  ctx.fillStyle = "#352519";
  ctx.font = "bold 137px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(message, 863, 405, 1175);
  ctx.fillStyle = "#6d5842";
  ctx.font = "36px sans-serif";
  ctx.fillText(state.notice, w / 2, 495, 1450);
  ctx.restore();
}

export function createContactShadow() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  ctx.filter = "blur(23px)";
  ctx.fillStyle = "rgba(65,48,28,0.25)";
  ctx.beginPath();
  ctx.roundRect(80, 94, 352, 324, 54);
  ctx.fill();
  const texture = new THREE.CanvasTexture(canvas);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(11.4, 8.8),
    new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.005;
  return mesh;
}
