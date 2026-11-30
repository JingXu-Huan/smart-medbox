import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { DemoState } from "../device/model";

function label(
  text: string,
  width: number,
  height: number,
  background: string,
) {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#342d24";
  ctx.font = "bold 64px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 384, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: texture }),
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

export function MedboxScene({ state }: { state: DemoState }) {
  const mount = useRef<HTMLDivElement>(null);
  const current = useRef(state);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    current.current = state;
  }, [state]);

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
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.setAttribute(
      "aria-label",
      "可拖动旋转的六仓药盒，文字操作区提供同等操作",
    );
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    camera.position.set(7, 9, 12);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.35, 0);
    controls.enablePan = false;
    controls.minDistance = 10;
    controls.maxDistance = 20;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.update();
    scene.add(new THREE.HemisphereLight(0xffffff, 0xb4ab95, 3));
    const sun = new THREE.DirectionalLight(0xfff3dd, 4);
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
    const cream = new THREE.MeshStandardMaterial({
      color: 0xe7d6bf,
      roughness: 0.6,
    });
    const lidMaterial = new THREE.MeshStandardMaterial({
      color: 0xf1e5d5,
      roughness: 0.65,
    });
    const base = new THREE.Mesh(
      new RoundedBoxGeometry(6.8, 0.9, 5.7, 5, 0.3),
      cream,
    );
    base.castShadow = true;
    base.receiveShadow = true;
    scene.add(base);
    const pivots: THREE.Group[] = [];
    const lamps: THREE.MeshStandardMaterial[] = [];
    for (let i = 0; i < 6; i++) {
      const x = ((i % 3) - 1) * 2.12;
      const z = Math.floor(i / 3) * 1.7 - 1.55;
      const well = new THREE.Mesh(
        new RoundedBoxGeometry(1.96, 0.12, 1.56, 3, 0.1),
        new THREE.MeshStandardMaterial({ color: 0xbda98e }),
      );
      well.position.set(x, 0.47, z);
      scene.add(well);
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.58, z - 0.76);
      const lid = new THREE.Mesh(
        new RoundedBoxGeometry(1.96, 0.12, 1.53, 4, 0.1),
        lidMaterial,
      );
      lid.position.z = 0.76;
      lid.castShadow = true;
      pivot.add(lid);
      const number = label(String(i + 1), 0.5, 0.3, "#f1e5d5");
      number.position.set(-0.6, 0.066, 0.3);
      pivot.add(number);
      scene.add(pivot);
      pivots.push(pivot);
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
    const screen = label("本地演示 · 请在右侧操作", 3.6, 0.85, "#ffe4b9");
    screen.position.set(-1.05, 0.46, 1.98);
    scene.add(screen);
    ["上翻", "确认", "下翻", "返回"].forEach((text, i) => {
      const key = label(text, 0.62, 0.4, "#eee1cd");
      key.position.set(
        1.43 + (i % 2) * 0.85,
        0.46,
        1.68 + Math.floor(i / 2) * 0.65,
      );
      scene.add(key);
    });
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.ShadowMaterial({ opacity: 0.13 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.47;
    floor.receiveShadow = true;
    scene.add(floor);
    const resize = () => {
      renderer.setSize(host.clientWidth, host.clientHeight);
      camera.aspect = host.clientWidth / host.clientHeight;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    const render = () => {
      const s = current.current;
      pivots.forEach((pivot, i) => {
        const target = s.open && i === s.selected - 1 ? -1.65 : 0;
        pivot.rotation.x = reduced.matches
          ? target
          : THREE.MathUtils.lerp(pivot.rotation.x, target, 0.14);
        lamps[i].emissiveIntensity = s.open && i === s.selected - 1 ? 3 : 0;
      });
      renderer.render(scene, camera);
      frame = requestAnimationFrame(render);
    };
    render();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const materials = Array.isArray(obj.material)
            ? obj.material
            : [obj.material];
          materials.forEach((material) => {
            const map = (material as THREE.MeshBasicMaterial).map;
            map?.dispose();
            material.dispose();
          });
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return (
    <div className="scene" ref={mount}>
      {failed && (
        <p className="fallback">
          当前浏览器无法显示三维模型，请使用文字操作区体验六仓交互。
        </p>
      )}
    </div>
  );
}
