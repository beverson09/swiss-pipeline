import fs from "node:fs";
import path from "node:path";
import { PeopleScreen } from "@/components/people-screen";

export default function PeoplePage() {
  const hasLogo = fs.existsSync(path.join(process.cwd(), "public", "logo.svg"));
  return <PeopleScreen hasLogo={hasLogo} />;
}
