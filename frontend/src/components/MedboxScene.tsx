import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  describeSlot,
  slotIds,
  type DemoAction,
  type DemoState,
  type DeviceKey,
  type SlotId,
} from "../device/model";
import { PointerGesture, type PickAction } from "./pointerGesture";

const deviceKeys: readonly { key: DeviceKey; label: string }[] = [
  { key: "up", label: "上翻" },
  { key: "confirm", label: "确认" },
  { key: "down", label: "下翻" },
  { key: "back", label: "返回" },
];

function label(
  text: string,
  width: number,
  height: number,
  background: string,
) {
  const canvas = document.createElement("canvas");
  canvas.width = 384;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#342d24";
  ctx.font = `bold ${text.length === 1 ? 244 : 176}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 192, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: texture }),
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

function keyboardAction(
  event: KeyboardEvent,
  selected: SlotId,
): DemoAction | null {
  if (event.altKey || event.ctrlKey || event.metaKey) return null;
  if (/^[1-6]$/.test(event.key))
    return { type: "select", slot: Number(event.key) as SlotId };
  if (event.key === " ") return { type: "toggle", slot: selected };
  const keys: Record<string, DeviceKey> = {
    ArrowUp: "up",
    ArrowDown: "down",
    Enter: "confirm",
    Escape: "back",
  };
  return keys[event.key] ? { type: "key", key: keys[event.key] } : null;
}

export function MedboxScene({
  state,
  onAction,
}: {
  state: DemoState;
  onAction: (action: DemoAction) => void;
}) {
  const mount = useRef<HTMLDivElement>(null);
  const current = useRef({ state, onAction });
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    current.current = { state, onAction };
  }, [state, onAction]);
  useEffect(() => {
    const host = mount.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0xf0e8da, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const canvas = renderer.domElement;
    canvas.tabIndex = 0;
    canvas.setAttribute("role", "application");
    canvas.setAttribute(
      "aria-label",
      "六仓药盒：点击仓盖开合，点击盒上四个按键操作",
    );
    canvas.setAttribute(
      "aria-describedby",
      "scene-instructions scene-keyboard",
    );
    canvas.setAttribute(
      "aria-keyshortcuts",
      "1 2 3 4 5 6 Space ArrowUp ArrowDown Enter Escape",
    );
    host.appendChild(canvas);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    camera.position.set(4, 8.5, 11);
    const controls = new OrbitControls(camera, canvas);
    controls.target.set(0, 0.65, 0);
    controls.enablePan = false;
    controls.minDistance = 9;
    controls.maxDistance = 20;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.update();
    scene.add(new THREE.HemisphereLight(0xffffff, 0xb4ab95, 2));
    const sun = new THREE.DirectionalLight(0xfff3dd, 2.6);
    sun.position.set(-4, 10, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, {
      left: -7,
      right: 7,
      top: 7,
      bottom: -7,
    });
    scene.add(sun);
    const base = new THREE.Mesh(
      new RoundedBoxGeometry(6.8, 0.9, 5.7, 5, 0.3),
      new THREE.MeshStandardMaterial({ color: 0xe7d6bf, roughness: 0.6 }),
    );
    base.castShadow = true;
    base.receiveShadow = true;
    scene.add(base);
    const pickRoots: THREE.Object3D[] = [base];
    const pivots: THREE.Group[] = [],
      lids: THREE.MeshStandardMaterial[] = [],
      lamps: THREE.MeshStandardMaterial[] = [];
    for (const slot of slotIds) {
      const i = slot - 1,
        x = ((i % 3) - 1) * 2.12,
        z = Math.floor(i / 3) * 1.7 - 1.55;
      const action: PickAction = { type: "toggle", slot };
      const well = new THREE.Mesh(
        new RoundedBoxGeometry(1.96, 0.12, 1.56, 3, 0.1),
        new THREE.MeshStandardMaterial({ color: 0xbda98e }),
      );
      well.position.set(x, 0.47, z);
      well.userData.action = action;
      scene.add(well);
      pickRoots.push(well);
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.58, z - 0.76);
      pivot.userData.action = action;
      const material = new THREE.MeshStandardMaterial({
        color: 0xf1e5d5,
        roughness: 0.65,
        emissive: 0x254635,
      });
      const lid = new THREE.Mesh(
        new RoundedBoxGeometry(1.96, 0.12, 1.53, 4, 0.1),
        material,
      );
      lid.position.z = 0.76;
      lid.castShadow = true;
      pivot.add(lid);
      const number = label(String(slot), 0.6, 0.45, "#f1e5d5");
      number.position.set(-0.55, 0.066, 0.38);
      pivot.add(number);
      const insideNumber = label(String(slot), 0.6, 0.45, "#f1e5d5");
      insideNumber.position.set(0, -0.066, 1.18);
      insideNumber.rotation.x = Math.PI / 2;
      pivot.add(insideNumber);
      scene.add(pivot);
      pickRoots.push(pivot);
      pivots.push(pivot);
      lids.push(material);
      const lamp = new THREE.MeshStandardMaterial({
        color: 0xe9d8bc,
        emissive: 0xffcf84,
        emissiveIntensity: 0,
      });
      const lightBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.8, 0.04, 0.07),
        lamp,
      );
      lightBar.position.set(x, 0.54, z + 0.66);
      scene.add(lightBar);
      lamps.push(lamp);
    }
    const screenCanvas = document.createElement("canvas");
    screenCanvas.width = 1024;
    screenCanvas.height = 384;
    const screenContext = screenCanvas.getContext("2d")!;
    const screenTexture = new THREE.CanvasTexture(screenCanvas);
    screenTexture.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 1.15),
      new THREE.MeshBasicMaterial({ map: screenTexture }),
    );
    screen.rotation.x = -Math.PI / 2;
    screen.position.set(-1.1, 0.46, 1.98);
    scene.add(screen);
    pickRoots.push(screen);
    const keys = deviceKeys.map(({ key, label: text }, i) => {
      const group = new THREE.Group();
      group.position.set(
        1.35 + (i % 2) * 0.96,
        0.52,
        1.61 + Math.floor(i / 2) * 0.81,
      );
      group.userData.action = { type: "key", key } satisfies PickAction;
      const material = new THREE.MeshStandardMaterial({
        color: 0xeee1cd,
        roughness: 0.7,
      });
      const button = new THREE.Mesh(
        new RoundedBoxGeometry(0.82, 0.14, 0.68, 3, 0.08),
        material,
      );
      button.castShadow = true;
      const textMesh = label(text, 0.7, 0.44, "#eee1cd");
      textMesh.position.y = 0.076;
      group.add(button, textMesh);
      scene.add(group);
      pickRoots.push(group);
      return { key, group, material };
    });
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.ShadowMaterial({ opacity: 0.13 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.47;
    floor.receiveShadow = true;
    scene.add(floor);
    const raycaster = new THREE.Raycaster(),
      pointer = new THREE.Vector2();
    const pick = (event: PointerEvent): PickAction | null => {
      const rect = canvas.getBoundingClientRect();
      pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        (-(event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      // Stop at the first visible surface; do not activate through the body or a lid.
      let object: THREE.Object3D | null =
        raycaster.intersectObjects(pickRoots, true)[0]?.object ?? null;
      while (object) {
        if (object.userData.action) return object.userData.action as PickAction;
        object = object.parent;
      }
      return null;
    };
    const gesture = new PointerGesture(),
      pointers = new Set<number>();
    let hover: PickAction | null = null,
      pressed: PickAction | null = null,
      pressedUntil = 0;
    const pointerDown = (event: PointerEvent) => {
      pointers.add(event.pointerId);
      if (pointers.size !== 1 || !event.isPrimary || event.button !== 0) {
        gesture.cancel();
        pressed = null;
        return;
      }
      canvas.focus({ preventScroll: true });
      pressed = pick(event);
      gesture.begin(event, pressed);
    };
    const pointerMove = (event: PointerEvent) => {
      gesture.move(event);
      hover = pointers.size > 1 ? null : pick(event);
      if (gesture.isDragging) pressed = null;
    };
    const pointerUp = (event: PointerEvent) => {
      pointers.delete(event.pointerId);
      const action = gesture.finish(event, pick(event));
      if (action) {
        pressed = action;
        pressedUntil = performance.now() + 150;
        current.current.onAction(action);
      } else pressed = null;
    };
    const pointerCancel = (event: PointerEvent) => {
      pointers.delete(event.pointerId);
      gesture.cancel();
      pressed = null;
      hover = null;
    };
    const pointerLeave = () => {
      hover = null;
    };
    const blur = () => {
      pointers.clear();
      gesture.cancel();
      pressed = null;
      hover = null;
    };
    const keyDown = (event: KeyboardEvent) => {
      const action = keyboardAction(event, current.current.state.selected);
      if (!action) return;
      event.preventDefault();
      if (event.repeat && !["ArrowUp", "ArrowDown"].includes(event.key)) return;
      pressed = action.type === "select" ? null : action;
      pressedUntil = performance.now() + 150;
      current.current.onAction(action);
    };
    canvas.addEventListener("pointerdown", pointerDown, true);
    canvas.addEventListener("pointermove", pointerMove, true);
    canvas.addEventListener("pointerup", pointerUp, true);
    canvas.addEventListener("pointercancel", pointerCancel, true);
    canvas.addEventListener("pointerleave", pointerLeave);
    canvas.addEventListener("keydown", keyDown);
    canvas.addEventListener("blur", blur);
    const resize = () => {
      const width = Math.max(1, host.clientWidth),
        height = Math.max(1, host.clientHeight);
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      const direction = camera.position
        .clone()
        .sub(controls.target)
        .normalize();
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(
        camera.quaternion,
      );
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
      const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      let distance = 0;
      // Include raised lids in the bounds, and fit both landscape and portrait views.
      for (const x of [-3.6, 3.6])
        for (const y of [-0.5, 2.4])
          for (const z of [-3, 3]) {
            const offset = new THREE.Vector3(x, y, z).sub(controls.target);
            distance = Math.max(
              distance,
              offset.dot(direction) +
                Math.abs(offset.dot(right)) / (tangent * camera.aspect),
              offset.dot(direction) + Math.abs(offset.dot(up)) / tangent,
            );
          }
      camera.position
        .copy(controls.target)
        .addScaledVector(direction, distance * 1.04);
      controls.minDistance = distance * 0.65;
      controls.maxDistance = distance * 2;
      controls.update();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0,
      lastScreenState: DemoState | null = null,
      lastMinute = "";
    const render = () => {
      const s = current.current.state;
      const minute = new Date().toLocaleTimeString("zh-CN", {
        hour: "2-digit",
        minute: "2-digit",
      });
      if (lastScreenState !== s || minute !== lastMinute) {
        screenContext.fillStyle = "#ffe4b9";
        screenContext.fillRect(0, 0, 1024, 384);
        screenContext.fillStyle = "#342d24";
        screenContext.textAlign = "left";
        screenContext.font = "bold 64px sans-serif";
        screenContext.fillText(minute, 40, 80);
        screenContext.textAlign = "right";
        screenContext.font = "36px sans-serif";
        screenContext.fillText("本地演示", 980, 75);
        screenContext.textAlign = "center";
        screenContext.font = "bold 83px sans-serif";
        const slot = s.slots[s.selected];
        screenContext.fillText(
          `${s.selected}号仓 · ${slot.confirmed ? "已确认" : slot.open ? "已打开" : "已合盖"}`,
          512,
          210,
        );
        screenContext.font = "36px sans-serif";
        screenContext.fillText(s.notice, 512, 325, 950);
        screenTexture.needsUpdate = true;
        lastScreenState = s;
        lastMinute = minute;
      }
      slotIds.forEach((slot, i) => {
        const target = s.slots[slot].open ? -1.65 : 0;
        pivots[i].rotation.x = reduced.matches
          ? target
          : THREE.MathUtils.lerp(pivots[i].rotation.x, target, 0.16);
        lamps[i].emissiveIntensity = s.slots[slot].open ? 2.5 : 0;
        lids[i].emissiveIntensity =
          (hover?.type === "toggle" && hover.slot === slot) ||
          s.selected === slot
            ? 0.15
            : 0;
      });
      if (pointers.size === 0 && performance.now() > pressedUntil)
        pressed = null;
      keys.forEach(({ key, group, material }) => {
        const target =
          pressed?.type === "key" && pressed.key === key ? 0.48 : 0.52;
        group.position.y = reduced.matches
          ? target
          : THREE.MathUtils.lerp(group.position.y, target, 0.4);
        material.color.setHex(
          hover?.type === "key" && hover.key === key ? 0xd4d9c9 : 0xeee1cd,
        );
      });
      canvas.style.cursor = gesture.isDragging
        ? "grabbing"
        : hover
          ? "pointer"
          : "grab";
      renderer.render(scene, camera);
      frame = requestAnimationFrame(render);
    };
    const contextLost = (event: Event) => {
      event.preventDefault();
      cancelAnimationFrame(frame);
      canvas.hidden = true;
      setFailed(true);
    };
    canvas.addEventListener("webglcontextlost", contextLost);
    render();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", pointerDown, true);
      canvas.removeEventListener("pointermove", pointerMove, true);
      canvas.removeEventListener("pointerup", pointerUp, true);
      canvas.removeEventListener("pointercancel", pointerCancel, true);
      canvas.removeEventListener("pointerleave", pointerLeave);
      canvas.removeEventListener("keydown", keyDown);
      canvas.removeEventListener("blur", blur);
      canvas.removeEventListener("webglcontextlost", contextLost);
      controls.dispose();
      const geometries = new Set<THREE.BufferGeometry>(),
        materials = new Set<THREE.Material>();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          geometries.add(obj.geometry);
          (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach(
            (material) => materials.add(material),
          );
        }
      });
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => {
        (material as THREE.MeshBasicMaterial).map?.dispose();
        material.dispose();
      });
      sun.shadow.dispose();
      renderer.dispose();
      canvas.remove();
    };
  }, []);
  return (
    <div className="scene" ref={mount}>
      {failed && (
        <div className="fallback">
          <p>三维视图暂不可用，可在此操作药仓。</p>
          <p role="status">
            {describeSlot(state)}。{state.notice}
          </p>
          <div
            className="fallback-slots"
            role="group"
            aria-label="替代药仓操作"
          >
            {slotIds.map((slot) => (
              <button
                key={slot}
                onClick={() => onAction({ type: "toggle", slot })}
              >
                {slot}号仓 · {state.slots[slot].open ? "合盖" : "开盖"}
              </button>
            ))}
          </div>
          <div className="fallback-keys" role="group" aria-label="替代按键操作">
            {deviceKeys.map(({ key, label: text }) => (
              <button key={key} onClick={() => onAction({ type: "key", key })}>
                {text}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
