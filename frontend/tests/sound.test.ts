import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { SoundFeedback } from "../src/services/sound.ts";

class FakeOscillator {
  type = "sine";
  frequency = { value: 0 };
  onended: (() => void) | null = null;
  disconnected = false;
  stops: (number | undefined)[] = [];
  connect() {}
  disconnect() {
    this.disconnected = true;
  }
  start() {}
  stop(time?: number) {
    this.stops.push(time);
  }
}

class FakeGain {
  disconnected = false;
  gain = {
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
  };
  connect() {}
  disconnect() {
    this.disconnected = true;
  }
}

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  state = "running";
  currentTime = 0;
  destination = {};
  oscillators: FakeOscillator[] = [];
  gains: FakeGain[] = [];
  resume = async () => {
    this.state = "running";
  };
  constructor() {
    FakeAudioContext.instances.push(this);
  }
  createOscillator() {
    const oscillator = new FakeOscillator();
    this.oscillators.push(oscillator);
    return oscillator;
  }
  createGain() {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  }
  async close() {
    this.state = "closed";
  }
}

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
const players: SoundFeedback[] = [];
function setup(audioContext: unknown = FakeAudioContext) {
  FakeAudioContext.instances = [];
  Object.defineProperty(globalThis, "window", {
    value: { AudioContext: audioContext },
    configurable: true,
  });
  const sound = new SoundFeedback();
  players.push(sound);
  return sound;
}

afterEach(() => {
  players.splice(0).forEach((player) => player.dispose());
  if (originalWindow)
    Object.defineProperty(globalThis, "window", originalWindow);
  else Reflect.deleteProperty(globalThis, "window");
});

test("audio is lazy and unsupported browsers do not throw", async () => {
  const sound = setup();
  Reflect.deleteProperty(window, "AudioContext");
  assert.equal(FakeAudioContext.instances.length, 0);
  assert.equal(await sound.play("select"), "unavailable");
  assert.equal(FakeAudioContext.instances.length, 0);
});

test("rapid actions replace sounding and scheduled notes; ended nodes disconnect", async () => {
  const sound = setup();
  assert.equal(FakeAudioContext.instances.length, 0);
  assert.equal(await sound.play("confirm"), "played");
  const context = FakeAudioContext.instances[0];
  const confirmation = [...context.oscillators];
  assert.equal(confirmation.length, 3);
  await sound.play("select");
  assert.equal(FakeAudioContext.instances.length, 1);
  for (const oscillator of confirmation) {
    assert.equal(oscillator.stops.at(-1), undefined);
    assert.equal(oscillator.disconnected, true);
  }
  const last = context.oscillators.at(-1)!;
  last.onended!();
  assert.equal(last.disconnected, true);
  assert.equal(
    context.gains.every((gain) => gain.disconnected),
    true,
  );
});

test("muting during a pending resume prevents delayed playback", async () => {
  const sound = setup();
  await sound.play("select");
  const context = FakeAudioContext.instances[0];
  context.state = "suspended";
  let finishResume!: () => void;
  context.resume = () =>
    new Promise<void>((resolve) => {
      finishResume = () => {
        context.state = "running";
        resolve();
      };
    });
  const pending = sound.play("open");
  sound.stop();
  finishResume();
  assert.equal(await pending, "skipped");
  assert.equal(context.oscillators.length, 1);
});

test("an old failed resume cannot stop a newer action", async () => {
  const sound = setup();
  await sound.play("select");
  const context = FakeAudioContext.instances[0];
  context.state = "suspended";
  let rejectResume!: (error: Error) => void;
  context.resume = () =>
    new Promise<void>((_, reject) => {
      rejectResume = reject;
    });
  const old = sound.play("open");
  context.state = "running";
  await sound.play("close");
  const latest = context.oscillators.at(-1)!;
  rejectResume(new Error("Playback blocked"));
  assert.equal(await old, "skipped");
  assert.equal(latest.disconnected, false);
});

test("playback rejection is contained and can be retried", async () => {
  const sound = setup();
  await sound.play("select");
  const context = FakeAudioContext.instances[0];
  context.state = "suspended";
  context.resume = async () => {
    throw new Error("Playback blocked");
  };
  assert.equal(await sound.play("open"), "unavailable");
  context.state = "running";
  assert.equal(await sound.play("open"), "played");
});

test("unmount disposes active nodes and invalidates pending playback", async () => {
  const sound = setup();
  await sound.play("confirm");
  const context = FakeAudioContext.instances[0];
  context.state = "suspended";
  let finishResume!: () => void;
  context.resume = () =>
    new Promise<void>((resolve) => {
      finishResume = resolve;
    });
  const pending = sound.play("open");
  sound.dispose();
  finishResume();
  assert.equal(await pending, "skipped");
  assert.equal(await sound.play("select"), "skipped");
  assert.equal(context.state, "closed");
  assert.equal(context.oscillators.length, 3);
  assert.equal(
    context.oscillators.every((node) => node.disconnected),
    true,
  );
  assert.equal(
    context.gains.every((node) => node.disconnected),
    true,
  );
});
