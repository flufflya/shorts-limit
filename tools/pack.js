// Zips extension/ for GitHub and the stores: exactly what the last commit holds, nothing from the working folder.
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const git = (...args) => {
  const run = spawnSync("git", args, { cwd: ROOT, encoding: "utf8" });
  if (run.status !== 0) throw new Error(run.stderr);
  return run.stdout;
};

if (git("status", "--porcelain", "--", "extension").trim()) throw new Error("extension/ has uncommitted changes");
// No version in the name: README links to releases/latest/download/shorts-limit.zip. The files lie at the top of the
// zip: the stores want that, and "Extract all" in Windows then makes a folder that can be loaded as it is.
const file = "dist/shorts-limit.zip";
mkdirSync(new URL("../dist", import.meta.url), { recursive: true });
git("archive", "--format=zip", "-o", file, "HEAD:extension");
console.log(file);
