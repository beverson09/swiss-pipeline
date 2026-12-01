import fs from "node:fs";
import path from "node:path";
import { SummaryScreen } from "@/components/summary-screen";

export default function SummaryPage() {
  const hasLogo = fs.existsSync(path.join(process.cwd(), "public", "logo.svg"));
  return <SummaryScreen hasLogo={hasLogo} />;
}
