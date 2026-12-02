import fs from "node:fs";
import path from "node:path";
import { EmailsScreen } from "@/components/emails-screen";

export default function EmailsPage() {
  const hasLogo = fs.existsSync(path.join(process.cwd(), "public", "logo.svg"));
  return <EmailsScreen hasLogo={hasLogo} />;
}
