import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import {
  createMedboxModel,
  createContactShadow,
  drawDeviceScreen,
  deviceKeys,
} from "./medboxModel";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  describeSlot,
  feedbackCues,
  formatWeight,
  medicineCatalog,
  medicineKinds,
  slotIds,
  type DemoAction,
  type DemoState,
  type DeviceKey,
  type MedicineKind,
  type SlotId,
} from "../device/model";
import { PointerGesture, type PickAction } from "./pointerGesture";
import { getMedboxFrameDistance } from "./cameraFrame";
import { MedboxAudio } from "./medboxAudio";

function keyboardAction(
  event: KeyboardEvent,
  state: DemoState,
): DemoAction | null {
  if (event.altKey || event.ctrlKey || event.metaKey) return null;
  if (/^[1-6]$/.test(event.key))
    return { type: "select", slot: Number(event.key) as SlotId };
  if (event.key === " ") return { type: "toggle", slot: state.selected };
  if (event.key === "Escape" && state.holding !== null) return { type: "drop" };
  const lower = event.key.toLowerCase();
  const trayKeys: Record<string, MedicineKind> = {
    q: "tablet",
    w: "capsule",
    e: "oval",
  };
  if (trayKeys[lower]) return { type: "pick", medicine: trayKeys[lower] };
  if (lower === "p" && state.holding !== null)
    return { type: "place", slot: state.selected };
  if (event.key === "Backspace") return { type: "take", slot: state.selected };
  const keys: Record<string, DeviceKey> = {
    ArrowUp: "up",
    ArrowDown: "down",
    Enter: "confirm",
    Escape: "back",
  };
  return keys[event.key] ? { type: "key", key: keys[event.key] } : null;
}

function resolvePick(
  picked: Exclude<PickAction, { type: "screen" }>,
  state: DemoState,
): DemoAction {
  switch (picked.type) {
    case "toggle":
      return { type: "toggle", slot: picked.slot };
    case "key":
      return { type: "key", key: picked.key };
    case "pick":
      return { type: "pick", medicine: picked.medicine };
    case "well":
      return state.holding !== null
        ? { type: "place", slot: picked.slot }
        : { type: "toggle", slot: picked.slot };
    case "pill":
      return state.holding !== null
        ? { type: "place", slot: picked.slot }
        : { type: "take", slot: picked.slot, index: picked.index };
  }
}

export function MedboxScene({
  state,
  onAction,
  onScreenClick,
  soundOn = true,
  externalConfirm = false,
}: {
  state: DemoState;
  onAction: (action: DemoAction) => void;
  onScreenClick?: () => void;
  soundOn?: boolean;
  externalConfirm?: boolean;
}) {
  const mount = useRef<HTMLDivElement>(null);
  const audio = useRef<MedboxAudio | null>(null);
  // Play feedback inside the user gesture, then hand the action to the app.
  const act = (action: DemoAction) => {
    if (!(
      current.current.externalConfirm &&
      action.type === "key" &&
      action.key === "confirm"
    ))
      audio.current?.play(feedbackCues(current.current.state, action));
    current.current.onAction(action);
  };
  const openScreenConfig = () => {
    audio.current?.play(["key"]);
    current.current.onScreenClick?.();
  };
  const current = useRef({
    state,
    onAction,
    onScreenClick,
    act,
    openScreenConfig,
    externalConfirm,
  });
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    current.current = {
      state,
      onAction,
      onScreenClick,
      act,
      openScreenConfig,
      externalConfirm,
    };
  });
  useEffect(() => {
    const player = new MedboxAudio();
    audio.current = player;
    return () => {
      player.dispose();
      audio.current = null;
    };
  }, []);
  useEffect(() => {
    if (audio.current) audio.current.enabled = soundOn;
  }, [soundOn]);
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
    renderer.toneMappingExposure = 0.88;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const canvas = renderer.domElement;
    canvas.tabIndex = 0;
    canvas.setAttribute("role", "application");
    canvas.setAttribute(
      "aria-label",
      "六仓药盒与药物托盘：点击仓盖开合，点击托盘拾取药物放入药仓，点击盒上四个按键操作",
    );
    canvas.setAttribute(
      "aria-describedby",
      "scene-instructions scene-keyboard",
    );
    canvas.setAttribute(
      "aria-keyshortcuts",
      "1 2 3 4 5 6 Space ArrowUp ArrowDown Enter Escape q w e p Backspace",
    );
    host.appendChild(canvas);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    camera.position.set(4.8, 15.2, 18.6);
    const controls = new OrbitControls(camera, canvas);
    controls.target.set(0.95, 1.25, 0);
    controls.enablePan = false;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.update();
    const room = new RoomEnvironment();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const environment = pmrem.fromScene(room, 0.05);
    scene.environment = environment.texture;
    scene.environmentIntensity = 0.6;
    room.dispose();
    pmrem.dispose();
    scene.add(new THREE.HemisphereLight(0xfff8ed, 0xb8a487, 0.35));
    const sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
    sun.position.set(-6, 11, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.normalBias = 0.02;
    sun.shadow.bias = -0.0002;
    Object.assign(sun.shadow.camera, {
      left: -9,
      right: 11,
      top: 9,
      bottom: -9,
    });
    scene.add(sun);
    const model = createMedboxModel();
    const {
      root,
      pickRoots,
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
    } = model;
    const screenContext = screenCanvas.getContext("2d")!;
    scene.add(root);
    scene.add(createContactShadow());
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
      const picked = gesture.finish(event, pick(event));
      if (picked) {
        pressed = picked;
        pressedUntil = performance.now() + 150;
        if (picked.type === "screen") {
          current.current.openScreenConfig();
        } else {
          current.current.act(resolvePick(picked, current.current.state));
        }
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
      const action = keyboardAction(event, current.current.state);
      if (!action) return;
      event.preventDefault();
      if (event.repeat && !["ArrowUp", "ArrowDown"].includes(event.key)) return;
      pressed =
        action.type === "key" || action.type === "toggle" ? action : null;
      pressedUntil = performance.now() + 150;
      current.current.act(action);
    };
    canvas.addEventListener("pointerdown", pointerDown, true);
    canvas.addEventListener("pointermove", pointerMove, true);
    canvas.addEventListener("pointerup", pointerUp, true);
    canvas.addEventListener("pointercancel", pointerCancel, true);
    canvas.addEventListener("pointerleave", pointerLeave);
    canvas.addEventListener("keydown", keyDown);
    canvas.addEventListener("blur", blur);
    let framing = false,
      sized = false;
    const frameView = (zoomRatio?: number) => {
      if (framing) return;
      framing = true;
      const distance = camera.position.distanceTo(controls.target);
      const direction = camera.position
        .clone()
        .sub(controls.target)
        .normalize();
      const minimum = getMedboxFrameDistance(
        camera,
        controls.target,
        Math.max(1, host.clientWidth),
        Math.max(1, host.clientHeight),
      );
      controls.minDistance = minimum;
      controls.maxDistance = minimum * 2.5;
      camera.position
        .copy(controls.target)
        .addScaledVector(
          direction,
          THREE.MathUtils.clamp(
            zoomRatio === undefined ? distance : minimum * zoomRatio,
            minimum,
            controls.maxDistance,
          ),
        );
      controls.update();
      framing = false;
    };
    const cameraChanged = () => frameView();
    controls.addEventListener("change", cameraChanged);
    const resize = () => {
      const zoomRatio = sized
        ? camera.position.distanceTo(controls.target) / controls.minDistance
        : 1.08;
      const width = Math.max(1, host.clientWidth),
        height = Math.max(1, host.clientHeight);
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      frameView(zoomRatio);
      sized = true;
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let contextAvailable = true;
    let frame = 0,
      lastFrame = performance.now(),
      lastScreenState: DemoState | null = null,
      lastMinute = "";
    const render = (now: number) => {
      const elapsed = Math.min((now - lastFrame) / 1000, 1);
      lastFrame = now;
      const lidEase = 1 - Math.exp(-10.5 * elapsed);
      const keyEase = 1 - Math.exp(-30 * elapsed);
      const s = current.current.state;
      const minute = new Date().toLocaleTimeString("zh-CN", {
        hour: "2-digit",
        minute: "2-digit",
      });
      if (lastScreenState !== s || minute !== lastMinute) {
        if (lastScreenState !== s) syncSlotPills(s);
        drawDeviceScreen(screenContext, s, minute);
        screenTexture.needsUpdate = true;
        lastScreenState = s;
        lastMinute = minute;
      }
      slotIds.forEach((slot, i) => {
        const active = s.selected === slot;
        slotGlows[i].band.color.setHex(active ? 0xfff3dc : 0xd3c2a9);
        slotGlows[i].band.emissiveIntensity = active ? 1.65 : 0;
        slotGlows[i].halo.visible = active;
        const target = s.slots[slot].open ? -1.75 : 0;
        pivots[i].rotation.x = reduced.matches
          ? target
          : THREE.MathUtils.lerp(pivots[i].rotation.x, target, lidEase);
        lamps[i].emissiveIntensity = s.slots[slot].open ? 3.2 : 0;
        wellLights[i].intensity = s.slots[slot].open ? 1.2 : 0;
        lids[i].emissiveIntensity =
          (hover?.type === "toggle" && hover.slot === slot) || active
            ? 0.025
            : 0;
      });
      trays.forEach(({ medicine, material, band, halo }) => {
        const active = s.holding === medicine;
        band.color.setHex(active ? 0xfff3dc : 0xd3c2a9);
        band.emissiveIntensity = active ? 1.55 : 0;
        halo.visible = active;
        material.emissiveIntensity =
          active || (hover?.type === "pick" && hover.medicine === medicine)
            ? 0.03
            : 0;
      });
      if (
        s.holding !== null &&
        hover &&
        (hover.type === "well" || hover.type === "pill") &&
        s.slots[hover.slot].open &&
        (s.slots[hover.slot].pills.length === 0 ||
          s.slots[hover.slot].medicine === s.holding)
      ) {
        setHoverPreview(
          hover.slot,
          s.holding,
          s.slots[hover.slot].pills.length,
        );
      } else {
        setHoverPreview(null, null, 0);
      }
      if (pointers.size === 0 && now > pressedUntil) pressed = null;
      keys.forEach(({ key, group, material, restZ }) => {
        const target =
          restZ - (pressed?.type === "key" && pressed.key === key ? 0.035 : 0);
        group.position.z = reduced.matches
          ? target
          : THREE.MathUtils.lerp(group.position.z, target, keyEase);
        material.color.setHex(
          hover?.type === "key" && hover.key === key ? 0xeeddc7 : 0xe5d5bf,
        );
      });
      canvas.style.cursor = gesture.isDragging
        ? "grabbing"
        : hover
          ? "pointer"
          : "grab";
      const hovered = hover;
      canvas.title =
        hovered?.type === "key"
          ? (deviceKeys.find((item) => item.key === hovered.key)?.label ?? "")
          : hovered?.type === "screen"
            ? `点击设置 ${s.selected}号药仓装填药物`
            : hovered?.type === "toggle"
              ? `${hovered.slot}号药仓 · 点击开合`
              : hovered?.type === "pick"
                ? `${medicineCatalog[hovered.medicine].name}（${formatWeight(medicineCatalog[hovered.medicine].weightGrams)}）· ${s.holding === hovered.medicine ? "点击放回" : "点击拾取"}`
                : hovered?.type === "well" || hovered?.type === "pill"
                  ? s.holding !== null
                    ? `${hovered.slot}号药仓 · 点击放入${medicineCatalog[s.holding].name}`
                    : hovered.type === "pill"
                      ? `${hovered.slot}号药仓 · 点击取出药物`
                      : `${hovered.slot}号药仓 · 点击合盖`
                  : "拖动旋转 · 滚轮缩放";
      renderer.render(scene, camera);
      frame = requestAnimationFrame(render);
    };
    const contextLost = (event: Event) => {
      event.preventDefault();
      contextAvailable = false;
      cancelAnimationFrame(frame);
      frame = 0;
      canvas.hidden = true;
      setFailed(true);
    };
    canvas.addEventListener("webglcontextlost", contextLost);
    // Avoid a continuous software WebGL load while the user works below the preview.
    const visibility = new IntersectionObserver(
      ([entry]) => {
        if (!contextAvailable) return;
        if (!entry.isIntersecting || entry.intersectionRatio < 0.25) {
          cancelAnimationFrame(frame);
          frame = 0;
        } else if (!frame) {
          lastFrame = performance.now();
          frame = requestAnimationFrame(render);
        }
      },
      { threshold: [0, 0.25] },
    );
    visibility.observe(host);
    return () => {
      contextAvailable = false;
      cancelAnimationFrame(frame);
      visibility.disconnect();
      observer.disconnect();
      canvas.removeEventListener("pointerdown", pointerDown, true);
      canvas.removeEventListener("pointermove", pointerMove, true);
      canvas.removeEventListener("pointerup", pointerUp, true);
      canvas.removeEventListener("pointercancel", pointerCancel, true);
      canvas.removeEventListener("pointerleave", pointerLeave);
      canvas.removeEventListener("keydown", keyDown);
      canvas.removeEventListener("blur", blur);
      canvas.removeEventListener("webglcontextlost", contextLost);
      controls.removeEventListener("change", cameraChanged);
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
      const textures = new Set<THREE.Texture>();
      materials.forEach((material) => {
        for (const value of Object.values(material))
          if (value instanceof THREE.Texture) textures.add(value);
        material.dispose();
      });
      textures.forEach((texture) => texture.dispose());
      environment.dispose();
      sun.shadow.dispose();
      renderer.dispose();
      canvas.remove();
    };
  }, []);
  return (
    <div className="scene" ref={mount}>
      {failed && (
        <div className="fallback">
          <p>本地演示：三维视图暂不可用，可在此操作药仓。</p>
          <p role="status">
            {describeSlot(state)}。{state.notice}
          </p>
          <div
            className="fallback-slots"
            role="group"
            aria-label="替代药仓操作"
          >
            {slotIds.map((slot) => (
              <button key={slot} onClick={() => act({ type: "toggle", slot })}>
                {slot}号仓 · {state.slots[slot].open ? "合盖" : "开盖"}
              </button>
            ))}
          </div>
          <div className="fallback-keys" role="group" aria-label="替代按键操作">
            {deviceKeys.map(({ key, label: text }) => (
              <button key={key} onClick={() => act({ type: "key", key })}>
                {text}
              </button>
            ))}
          </div>
          <div
            className="fallback-trays"
            role="group"
            aria-label="替代药物托盘"
          >
            {medicineKinds.map((medicine) => {
              const info = medicineCatalog[medicine];
              return (
                <button
                  key={medicine}
                  onClick={() =>
                    act({ type: "place", slot: state.selected, medicine })
                  }
                >
                  放入{info.name}（{formatWeight(info.weightGrams)}）
                </button>
              );
            })}
            <button onClick={() => act({ type: "take", slot: state.selected })}>
              取出当前仓一粒药
            </button>
            <button onClick={openScreenConfig}>
              设置{state.selected}号仓装填药物
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
