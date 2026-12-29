// Zips extension/ for GitHub and the stores: exactly what the last commit holds, nothing from the working folder.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const git = (...args) => {
  const run = spawnSync("git", args, { cwd: ROOT, encoding: "utf8" });
  if (run.status !== 0) throw new Error(run.stderr);
  return run.stdout;
};

if (git("status", "--porcelain", "--", "extension").trim()) throw new Error("extension/ has uncommitted changes");
const { version } = JSON.parse(readFileSync(new URL("../extension/manifest.json", import.meta.url), "utf8"));
const file = `dist/shorts-limit-${version}.zip`;
mkdirSync(new URL("../dist", import.meta.url), { recursive: true });
git("archive", "--format=zip", "-o", file, "HEAD:extension");
console.log(file);
