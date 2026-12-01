import { useEffect, useRef, useState } from "react";
import { SoundFeedback, type SoundCue } from "../services/sound";

const preferenceKey = "smart-medbox:sound-enabled";

export function useSoundFeedback() {
  const [enabled, setEnabled] = useState(() => {
    try {
      return localStorage.getItem(preferenceKey) !== "false";
    } catch {
      return true;
    }
  });
  const [unavailable, setUnavailable] = useState(false);
  const player = useRef<SoundFeedback | null>(null);

  useEffect(() => {
    const stopWhenHidden = () => {
      if (document.hidden) player.current?.stop();
    };
    document.addEventListener("visibilitychange", stopWhenHidden);
    return () => {
      document.removeEventListener("visibilitychange", stopWhenHidden);
      player.current?.dispose();
      player.current = null;
    };
  }, []);

  const playCue = (cue: SoundCue) => {
    const sound = (player.current ??= new SoundFeedback());
    void sound.play(cue).then((result) => {
      if (player.current === sound && result !== "skipped")
        setUnavailable(result === "unavailable");
    });
  };

  return {
    enabled,
    unavailable,
    play: (cue: SoundCue) => {
      if (enabled) playCue(cue);
    },
    toggle: () => {
      const next = !enabled;
      setEnabled(next);
      try {
        localStorage.setItem(preferenceKey, String(next));
      } catch {
        // Storage restrictions must not prevent muting in this session.
      }
      if (next) playCue("select");
      else player.current?.stop();
    },
  };
}
