import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

try {
  if (!existsSync(".git")) {
    process.exit(0);
  }

  execFileSync("git", ["rev-parse", "--is-inside-work-tree"], {
    stdio: "ignore",
  });
  execFileSync("git", ["config", "core.hooksPath", ".githooks"], {
    stdio: "ignore",
  });
  console.log("InventaVen: hooks de Git configurados en .githooks.");
} catch {
  // En instalaciones sin repositorio Git (por ejemplo Vercel) no hay nada que configurar.
}
