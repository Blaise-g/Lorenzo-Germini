"use client";

import { useSyncExternalStore } from "react";

/* False on the server and through hydration, true once React is driving the
   client — so the server markup stays the no-JS-safe variant and only then does
   a form's submit handler take over validation. `useSyncExternalStore` rather
   than a mount-effect `setState`: it costs the same one extra render, but
   expresses "read a value that lives outside React" instead of tripping
   `react-hooks/set-state-in-effect`. Hoisted to module scope because an inline
   subscribe re-subscribes on every render; there is nothing to subscribe to.
   Shared by the subscribe module and the contact form. */
const noopSubscribe = () => () => {};

export function useHydrated() {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}
