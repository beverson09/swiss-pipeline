"use client";

import { useEffect, useState } from "react";

export type GateSession =
  | { state: "booting" }
  | { state: "misconfigured"; message: string }
  | { state: "login"; mode: "demo" | "live"; hint?: string }
  | { state: "ready"; mode: "demo" | "live" };

export function useGate(): GateSession {
  const [session, setSession] = useState<GateSession>({ state: "booting" });
  useEffect(() => {
    let cancelled = false;
    fetch("/api/session", { credentials: "same-origin" })
      .then((response) => response.json())
      .then((payload: { state?: string; mode?: "demo" | "live"; hint?: string; message?: string }) => {
        if (cancelled) return;
        if (payload.state === "misconfigured") {
          setSession({ state: "misconfigured", message: payload.message ?? "The pipeline is not configured." });
          return;
        }
        if (payload.state === "ready" && payload.mode) {
          setSession({ state: "ready", mode: payload.mode });
          return;
        }
        setSession({ state: "login", mode: payload.mode ?? "demo", hint: payload.hint });
      })
      .catch(() => {
        if (!cancelled) {
          setSession({
            state: "misconfigured",
            message: "The app did not answer. If this host was asleep, wait a moment and reload.",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return session;
}
