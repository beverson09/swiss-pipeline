import fs from "node:fs";
import path from "node:path";
import { GoalsScreen } from "@/components/goals-screen";

export default function GoalsPage() {
  const hasLogo = fs.existsSync(path.join(process.cwd(), "public", "logo.svg"));
  return <GoalsScreen hasLogo={hasLogo} />;
}
