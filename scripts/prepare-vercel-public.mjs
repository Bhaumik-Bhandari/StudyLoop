import { cp, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const webBuild = resolve(projectRoot, "apps/web/dist");
const publicDirectory = resolve(projectRoot, "public");

await rm(publicDirectory, { recursive: true, force: true });
await cp(webBuild, publicDirectory, { recursive: true });
