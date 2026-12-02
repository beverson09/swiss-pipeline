"use client";

import type { ReactNode } from "react";
import { LogoSlot } from "@/components/logo-slot";
import { LoginScreen } from "@/components/login-screen";
import { SectionNav } from "@/components/section-nav";
import { useGate } from "@/components/use-gate";

export function GateFrame({
  hasLogo,
  kicker,
  current,
  children,
}: {
  hasLogo: boolean;
  kicker: string;
  current: "people" | "emails" | "summary" | "goals" | "pipeline";
  children: ReactNode;
}) {
  const session = useGate();
  if (session.state === "booting") {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#0B2545] text-white">
        <h1 className="text-2xl font-semibold">Waking up the pipeline</h1>
      </main>
    );
  }
  if (session.state === "misconfigured") return <main className="p-6 text-[#0B2545]">{session.message}</main>;
  if (session.state === "login") {
    return (
      <LoginScreen
        hasLogo={hasLogo}
        mode={session.mode}
        hint={session.hint}
        onSubmit={async (password) => {
          await fetch("/api/login", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ password }),
          });
          window.location.reload();
        }}
      />
    );
  }
  return (
    <div className="min-h-dvh bg-[#F4F0E6]">
      <header className="border-b-4 border-[#C9A227] bg-[#0B2545] text-white">
        <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <LogoSlot hasLogo={hasLogo} />
            <div>
              <p className="font-[family-name:var(--font-fraunces)] text-sm font-semibold tracking-[0.18em]">SWISS REALTY GROUP</p>
              <p className="text-xs tracking-[0.08em] text-[#E6C35C]">{kicker}</p>
            </div>
          </div>
          <SectionNav current={current} />
        </div>
      </header>
      <main className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-4">{children}</main>
    </div>
  );
}
