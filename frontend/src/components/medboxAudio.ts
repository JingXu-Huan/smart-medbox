import type { FeedbackCue } from "../device/model";

type ContextConstructor = typeof AudioContext;

/**
 * 以 Web Audio 合成药盒提示音，不依赖音频文件。
 * AudioContext 在首次播放（用户手势内）时才创建，以符合浏览器自动播放策略。
 */
export class MedboxAudio {
  enabled = true;
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private disposed = false;

  play(cues: readonly FeedbackCue[]) {
    if (!this.enabled || this.disposed || cues.length === 0) return;
    const context = this.ensureContext();
    if (!context) return;
    if (context.state === "suspended") void context.resume();
    let at = context.currentTime + 0.005;
    for (const cue of cues) at += this.schedule(cue, at);
  }

  dispose() {
    this.disposed = true;
    void this.context?.close();
    this.context = null;
    this.master = null;
    this.noise = null;
  }

  private ensureContext() {
    if (this.context) return this.context;
    const Ctor: ContextConstructor | undefined =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: ContextConstructor })
        .webkitAudioContext;
    if (!Ctor) return null;
    try {
      const context = new Ctor({ latencyHint: "interactive" });
      const master = context.createGain();
      master.gain.value = 0.55;
      master.connect(context.destination);
      const length = Math.floor(context.sampleRate * 0.25);
      const noise = context.createBuffer(1, length, context.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
      this.context = context;
      this.master = master;
      this.noise = noise;
      return context;
    } catch {
      return null;
    }
  }

  /** 安排单个提示音，返回其后续提示音应等待的秒数。 */
  private schedule(cue: FeedbackCue, at: number) {
    switch (cue) {
      case "key":
        // 实体按键的短促“咔哒”。
        this.burst(at, 0.012, 3200, "bandpass", 0.5, 2.5);
        this.tone(at, 0.04, 1900, 1500, "sine", 0.12);
        return 0.03;
      case "lidOpen":
        // 卡扣脱开，随后铰链轻转的上扬音。
        this.burst(at, 0.018, 1400, "bandpass", 0.55, 1.8);
        this.tone(at + 0.02, 0.16, 260, 420, "triangle", 0.16);
        return 0.12;
      case "lidClose":
        // 仓盖落下的低沉闷响与卡扣合上声。
        this.tone(at, 0.12, 170, 70, "sine", 0.4);
        this.burst(at + 0.05, 0.02, 900, "lowpass", 0.5, 0.8);
        this.burst(at + 0.07, 0.01, 2600, "bandpass", 0.25, 3);
        return 0.12;
      case "confirm":
        // 两声上行提示，表示演示确认完成。
        this.tone(at, 0.16, 880, 880, "sine", 0.22);
        this.tone(at + 0.12, 0.26, 1318.5, 1318.5, "sine", 0.22);
        return 0.38;
      case "reject":
        // 两声低音，提示当前操作无效（需先开仓或仓已满）。
        this.tone(at, 0.09, 330, 320, "triangle", 0.22);
        this.tone(at + 0.13, 0.09, 330, 300, "triangle", 0.22);
        return 0.24;
      case "pick":
        // 从托盘拾取或放回药物的轻脆触碰声。
        this.burst(at, 0.01, 2600, "bandpass", 0.35, 2.2);
        this.tone(at, 0.055, 680, 860, "sine", 0.14);
        return 0.05;
      case "place":
        // 药粒落入塑料药仓底部的轻弹声（主落点 + 一次轻回弹）。
        this.burst(at, 0.012, 1800, "bandpass", 0.45, 2.0);
        this.tone(at, 0.045, 520, 380, "triangle", 0.2);
        this.burst(at + 0.048, 0.008, 2200, "bandpass", 0.24, 2.4);
        this.tone(at + 0.048, 0.032, 620, 480, "triangle", 0.11);
        return 0.09;
      case "take":
        // 从药仓取出药粒的轻柔上扬提示音。
        this.burst(at, 0.01, 2100, "bandpass", 0.28, 1.8);
        this.tone(at + 0.008, 0.07, 500, 740, "sine", 0.16);
        return 0.07;
      case "remind":
        // 温和的三连音用药提醒提示音。
        this.tone(at, 0.14, 784, 784, "sine", 0.2);
        this.tone(at + 0.16, 0.14, 987.77, 987.77, "sine", 0.2);
        this.tone(at + 0.32, 0.24, 1174.66, 1174.66, "sine", 0.22);
        return 0.56;
      case "message":
        // 柔和双音提示，表示收到监护人留言。
        this.tone(at, 0.12, 659.25, 659.25, "triangle", 0.16);
        this.tone(at + 0.13, 0.2, 880, 880, "triangle", 0.18);
        return 0.34;
    }
  }

  private tone(
    at: number,
    duration: number,
    from: number,
    to: number,
    type: OscillatorType,
    peak: number,
  ) {
    const context = this.context!;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    if (to !== from)
      osc.frequency.exponentialRampToValueAtTime(to, at + duration);
    this.envelope(gain, at, duration, peak);
    osc.connect(gain).connect(this.master!);
    osc.start(at);
    osc.stop(at + duration + 0.02);
  }

  private burst(
    at: number,
    duration: number,
    frequency: number,
    type: BiquadFilterType,
    peak: number,
    q: number,
  ) {
    const context = this.context!;
    const source = context.createBufferSource();
    source.buffer = this.noise;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = context.createGain();
    this.envelope(gain, at, duration, peak);
    source.connect(filter).connect(gain).connect(this.master!);
    source.start(at, Math.random() * 0.2);
    source.stop(at + duration + 0.02);
  }

  private envelope(gain: GainNode, at: number, duration: number, peak: number) {
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
  }
}
