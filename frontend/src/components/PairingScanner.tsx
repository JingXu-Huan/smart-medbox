import { useEffect, useRef, useState, type ClipboardEvent } from "react";
import jsQR from "jsqr";

function decode(canvas: HTMLCanvasElement): string | undefined {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context || !canvas.width || !canvas.height) return undefined;
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(pixels.data, pixels.width, pixels.height)?.data;
}

function size(width: number, height: number): [number, number] {
  const scale = Math.min(1, 1600 / Math.max(width, height));
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
}

function Camera({ onRead }: { onRead: (value: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [message, setMessage] = useState("正在打开摄像头…");
  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | undefined;
    let timer: number | undefined;
    const canvas = document.createElement("canvas");
    const stopStream = () => {
      stream?.getTracks().forEach((track) => track.stop());
      stream = undefined;
      if (video.current) video.current.srcObject = null;
    };
    const fail = () => {
      stopStream();
      if (!stopped) setMessage("无法使用摄像头，请检查浏览器权限，或上传图片、手动输入。");
    };
    async function start() {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setMessage("当前地址不能使用摄像头，可上传图片或粘贴配对内容。");
        return;
      }
      try {
        const opened = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } }, audio: false,
        });
        if (stopped) { opened.getTracks().forEach((track) => track.stop()); return; }
        stream = opened;
        if (!video.current) { stopStream(); return; }
        video.current.srcObject = stream;
        await video.current.play();
        if (stopped) return;
        setMessage("将药盒二维码放入画面中。");
        const scan = () => {
          if (stopped || !video.current) return;
          try {
            const frame = video.current;
            if (frame.videoWidth && frame.videoHeight) {
              [canvas.width, canvas.height] = size(frame.videoWidth, frame.videoHeight);
              const context = canvas.getContext("2d", { willReadFrequently: true });
              if (!context) throw new Error("无法读取摄像头画面");
              context.drawImage(frame, 0, 0, canvas.width, canvas.height);
              const value = decode(canvas);
              if (value) { stopStream(); onRead(value); return; }
            }
            timer = window.setTimeout(scan, 200);
          } catch { fail(); }
        };
        scan();
      } catch {
        fail();
      }
    }
    void start();
    return () => {
      stopped = true;
      if (timer !== undefined) window.clearTimeout(timer);
      stopStream();
    };
  }, [onRead]);
  return <div className="pair-camera"><video ref={video} muted playsInline aria-label="二维码扫描画面" /><p role="status">{message}</p></div>;
}

export function PairingScanner({ onRead }: { onRead: (value: string) => void }) {
  const [camera, setCamera] = useState(false);
  const [message, setMessage] = useState("");
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const readRef = useRef(onRead);
  readRef.current = onRead;
  const cameraRead = useRef((value: string) => {
    if (!mounted.current) return;
    setCamera(false);
    if (!value.startsWith("medbox://bind?")) {
      setMessage("这不是有效的智能药盒配对二维码。");
      return;
    }
    setMessage("已识别配对二维码，请继续预检。");
    readRef.current(value);
  }).current;

  const readImage = (file: File) => {
    if (!file.type.startsWith("image/")) { setMessage("请选择二维码图片。"); return; }
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        [canvas.width, canvas.height] = size(image.naturalWidth, image.naturalHeight);
        canvas.getContext("2d", { willReadFrequently: true })?.drawImage(image, 0, 0, canvas.width, canvas.height);
        const value = decode(canvas);
        if (value) cameraRead(value);
        else setMessage("图片中没有识别到二维码，请换一张清晰图片。");
      } catch {
        setMessage("无法读取图片，请尝试手动输入。");
      } finally { URL.revokeObjectURL(url); }
    };
    image.onerror = () => { URL.revokeObjectURL(url); setMessage("无法读取图片，请重新选择。"); };
    image.src = url;
  };

  const pasteImage = (event: ClipboardEvent<HTMLDivElement>) => {
    const image = Array.from(event.clipboardData.files).find((file) => file.type.startsWith("image/"));
    if (image) { event.preventDefault(); readImage(image); }
  };

  return <div className="pair-scanner" tabIndex={0} aria-label="二维码识别区域，可粘贴截图" onPaste={pasteImage}>
    <div className="pair-actions">
      <button type="button" className="pair-secondary" onClick={() => setCamera((open) => !open)}>{camera ? "关闭摄像头" : "摄像头扫码"}</button>
      <label className="pair-file">上传二维码图片<input type="file" accept="image/*" onChange={(event) => {
        const file = event.target.files?.[0];
        if (file) readImage(file);
        event.target.value = "";
      }} /></label>
    </div>
    {camera && <Camera onRead={cameraRead} />}
    <p className="pair-hint">也可选中此区域后粘贴二维码截图；局域网 HTTP 地址通常无法启用摄像头。</p>
    {message && <p role="status">{message}</p>}
  </div>;
}
