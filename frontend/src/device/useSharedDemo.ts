import { useCallback, useEffect, useRef, useState } from "react";
import {
  demoReducer,
  initialState,
  type DemoAction,
  type DemoState,
} from "./model";

type DemoMessage = { type: "request" } | { type: "state"; state: DemoState };

/** Strip pairing/binding fields before BroadcastChannel demo sync so pairing payloads never leak across tabs. */
function stripPairingForBroadcast(state: DemoState): DemoState {
  const { pairing: _pairing, binding: _binding, ...rest } = state;
  return rest;
}

/** Only shares synthetic slot simulation state between simultaneously open, same-origin tabs. */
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
        channel.postMessage({
          type: "state",
          state: stripPairingForBroadcast(stateRef.current),
        } satisfies DemoMessage);
      } else if (event.data?.type === "state") {
        // Never allow another tab's BroadcastChannel payload to overwrite local pairing/binding state.
        const merged: DemoState = {
          ...event.data.state,
          binding: stateRef.current.binding,
          pairing: stateRef.current.pairing,
        };
        stateRef.current = merged;
        setState(merged);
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
    const isPairingAction =
      action.type === "requestPairingOpen" ||
      action.type === "activatePairing" ||
      action.type === "setPairingError" ||
      action.type === "expirePairing" ||
      action.type === "cancelPairing" ||
      action.type === "completePairing" ||
      action.type === "finishBindCelebration" ||
      action.type === "unbindDevice";
    if (!isPairingAction) {
      channelRef.current?.postMessage({
        type: "state",
        state: stripPairingForBroadcast(next),
      } satisfies DemoMessage);
    }
  }, []);
  return [state, dispatch, syncAvailable] as const;
}
