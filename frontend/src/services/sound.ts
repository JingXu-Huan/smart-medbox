export type SoundCue = "select" | "open" | "close" | "confirm" | "back";

// Short, quiet cues synthesized locally; no audio downloads or background sound.
const notes: Record<SoundCue, readonly (readonly [number, number, number])[]> =
  {
    select: [[660, 0, 0.07]],
    open: [
      [440, 0, 0.09],
      [660, 0.08, 0.12],
    ],
    close: [
      [520, 0, 0.08],
      [350, 0.07, 0.1],
    ],
    confirm: [
      [523.25, 0, 0.1],
      [659.25, 0.09, 0.1],
      [783.99, 0.18, 0.15],
    ],
    back: [[392, 0, 0.09]],
  };

export class SoundFeedback {
  private context: AudioContext | null = null;
  private voices = new Map<OscillatorNode, GainNode>();
  private request = 0;
  private disposed = false;

  // Call only from a user action, so browsers can unlock Web Audio.
  async play(cue: SoundCue): Promise<"played" | "unavailable" | "skipped"> {
    if (this.disposed) return "skipped";
    this.stop();
    const request = this.request;
    try {
      const AudioContextClass =
        window.AudioContext ??
        (window as Window & { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioContextClass) return "unavailable";
      this.context ??= new AudioContextClass();
      const context = this.context;
      if (context.state !== "running") await context.resume();
      // Muting, rapid actions or unmounting can invalidate an in-flight resume.
      if (this.disposed || request !== this.request) return "skipped";
      if (context.state !== "running") return "unavailable";
      const now = context.currentTime;
      for (const [frequency, delay, duration] of notes[cue]) {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        this.voices.set(oscillator, gain);
        oscillator.type = "sine";
        oscillator.frequency.value = frequency;
        const start = now + delay;
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(0.07, start + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
        gain.gain.linearRampToValueAtTime(0, start + duration + 0.01);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.onended = () => {
          oscillator.disconnect();
          gain.disconnect();
          this.voices.delete(oscillator);
        };
        oscillator.start(start);
        oscillator.stop(start + duration + 0.02);
      }
      return "played";
    } catch {
      if (this.disposed || request !== this.request) return "skipped";
      this.stop();
      return "unavailable";
    }
  }

  stop() {
    this.request++;
    for (const [oscillator, gain] of this.voices) {
      oscillator.onended = null;
      try {
        oscillator.stop();
      } catch {
        // A browser may already have ended the oscillator.
      }
      oscillator.disconnect();
      gain.disconnect();
    }
    this.voices.clear();
  }

  dispose() {
    this.disposed = true;
    this.stop();
    void this.context?.close().catch(() => {});
    this.context = null;
  }
}
