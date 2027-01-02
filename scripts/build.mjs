import { spawnSync } from "node:child_process";

const isCloudflareWorkersCI = process.env.WORKERS_CI === "1";
const insideOpenNext = process.env.OPENNEXT_BUILD_RUNNING === "1";
const useOpenNext = isCloudflareWorkersCI && !insideOpenNext;

const args = useOpenNext
  ? ["--no-install", "opennextjs-cloudflare", "build"]
  : ["--no-install", "next", "build"];

const result = spawnSync("npx", args, {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: {
    ...process.env,
    ...(useOpenNext ? { OPENNEXT_BUILD_RUNNING: "1" } : {}),
  },
});

if (result.error) {
  console.error(result.error);
  process.exit(1);
}

process.exit(result.status ?? 1);
