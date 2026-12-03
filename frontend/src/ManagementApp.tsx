import { useState } from "react";
import { Management } from "./components/Management";
import { useSharedDemo } from "./device/useSharedDemo";

export function ManagementApp() {
  const [state, dispatch, syncAvailable] = useSharedDemo();
  const [linked, setLinked] = useState(false);
  return <Management state={state} onAction={dispatch} syncAvailable={syncAvailable} linked={linked} onLinkChange={setLinked} />;
}
