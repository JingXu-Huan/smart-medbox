import { useCallback, useEffect, useRef, useState } from "react";
import { demoReducer, initialState, type DemoAction, type DemoState } from "./model";

type DemoMessage = { type: "request" } | { type: "state"; state: DemoState };

/** Only shares synthetic simulation state between simultaneously open, same-origin tabs. */
export function useSharedDemo() {
  const [state, setState] = useState(initialState);
  const [syncAvailable, setSyncAvailable] = useState(false);
  const stateRef = useRef(state);
  const channelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    let channel: BroadcastChannel;
    try {
      channel = new BroadcastChannel("smart-medbox-local-demo-v1");
    } catch {
      return;
    }
    channelRef.current = channel;
    setSyncAvailable(true);
    channel.onmessage = (event: MessageEvent<DemoMessage>) => {
      if (event.data?.type === "request") {
        channel.postMessage({ type: "state", state: stateRef.current } satisfies DemoMessage);
      } else if (event.data?.type === "state") {
        stateRef.current = event.data.state;
        setState(event.data.state);
      }
    };
    channel.postMessage({ type: "request" } satisfies DemoMessage);
    return () => {
      channelRef.current = null;
      channel.close();
    };
  }, []);

  const dispatch = useCallback((action: DemoAction) => {
    const next = demoReducer(stateRef.current, action);
    stateRef.current = next;
    setState(next);
    channelRef.current?.postMessage({ type: "state", state: next } satisfies DemoMessage);
  }, []);
  return [state, dispatch, syncAvailable] as const;
}
