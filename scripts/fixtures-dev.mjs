// Start all fixture origins served by fixtures/server.mjs.
// Test harness family (used by automated tests): 4011 compatible/caller, 4012 misconfigured, 4013 restricted, 4014 compatible peer.
// Richer demo family: 4101 compatible-site, 4102 misconfigured-site, 4103 restricted-site, 4104 reference-peer.
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const server = path.resolve(here, "../fixtures/server.mjs");
const child = spawn(process.execPath, [server], { stdio: "inherit" });

const shutdown = () => { child.kill("SIGTERM"); process.exit(0); };
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
child.on("exit", (code) => { if (code && code !== 0) console.error(`fixture host exited with ${code}`); });
console.log("Fixtures: 4011-4014 test harness · 4101-4104 richer demo fixtures (all 8 origins)");
