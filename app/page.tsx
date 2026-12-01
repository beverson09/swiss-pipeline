import fs from "node:fs";
import path from "node:path";
import { PipelineApp } from "@/components/pipeline-app";

export default function HomePage() {
  const hasLogo = fs.existsSync(path.join(process.cwd(), "public", "logo.svg"));
  return <PipelineApp hasLogo={hasLogo} />;
}
