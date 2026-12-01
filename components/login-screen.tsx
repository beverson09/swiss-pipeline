"use client";

import { FormEvent, useState } from "react";
import { LogoSlot } from "@/components/logo-slot";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function LoginScreen({
  hasLogo,
  mode,
  hint,
  error,
  pending = false,
  onSubmit,
}: {
  hasLogo: boolean;
  mode: "demo" | "live";
  hint?: string;
  error?: string;
  pending?: boolean;
  onSubmit: (password: string) => void;
}) {
  const [password, setPassword] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    onSubmit(password);
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#F4F0E6] px-4 py-10">
      <form
        onSubmit={submit}
        className="w-full max-w-md overflow-hidden rounded-3xl border border-[#0B2545]/10 bg-white shadow-xl"
      >
        <div className="flex items-center gap-3 border-b-4 border-[#C9A227] bg-[#0B2545] px-5 py-4 text-white">
          <LogoSlot hasLogo={hasLogo} />
          <div>
            <p className="font-[family-name:var(--font-fraunces)] text-sm font-semibold tracking-[0.18em]">
              SWISS REALTY GROUP
            </p>
            <p className="text-xs tracking-[0.08em] text-[#E6C35C]">PIPELINE · COLUMBUS</p>
          </div>
        </div>
        <div className="flex flex-col gap-4 px-5 py-6">
          <div>
            <h1 className="text-2xl font-semibold text-[#0B2545]">Open the pipeline</h1>
            <p className="mt-1 text-sm leading-6 text-[#0B2545]/70">
              Buyers, sellers, and property-management referrals for investor deals. One shared password keeps the
              board off the public internet.
            </p>
          </div>
          {mode === "demo" ? (
            <p className="rounded-xl bg-[#FFF8E8] px-3 py-2 text-sm text-[#0B2545]">
              Sample mode is on. The names are examples, and nothing here is a real client.
              {hint ? (
                <>
                  {" "}
                  Password: <span className="font-semibold">{hint}</span>
                </>
              ) : null}
            </p>
          ) : (
            <p className="rounded-xl bg-[#F4F0E6] px-3 py-2 text-sm text-[#0B2545]/80">
              This board reads the live Notion pipeline.
            </p>
          )}
          <label className="flex flex-col gap-1.5 text-sm font-medium text-[#0B2545]" htmlFor="password">
            Password
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          {error ? (
            <p className="text-sm text-[#C2413B]" role="alert">
              {error}
            </p>
          ) : null}
          <Button type="submit" variant="gold" size="lg" disabled={pending}>
            {pending ? "Checking…" : "Open pipeline"}
          </Button>
        </div>
      </form>
    </main>
  );
}
