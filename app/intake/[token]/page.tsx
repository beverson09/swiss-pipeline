import fs from "node:fs";
import path from "node:path";
import { Suspense } from "react";
import { IntakeScreen } from "@/components/intake-screen";

export default function IntakePage() {
  const hasLogo = fs.existsSync(path.join(process.cwd(), "public", "logo.svg"));
  return (
    <Suspense
      fallback={
        <main className="flex min-h-dvh items-center justify-center bg-[#0B2545] text-white">
          <p className="text-lg font-semibold">Opening the questionnaire…</p>
        </main>
      }
    >
      <IntakeScreen hasLogo={hasLogo} />
    </Suspense>
  );
}
