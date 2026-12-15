// Starts this project's local Postgres (the cluster in .pgdata, port 5433) if it is not already running.
// `npm run dev` runs it first (the "predev" script), and Windows runs it at log-in, so the database is
// always up. It does nothing on machines without a .pgdata folder (CI, Docker, Neon).
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

const PORT = "5433";
const root = join(import.meta.dirname, "..");
const data = join(root, ".pgdata");
// The log sits next to the data folder, not inside it: after a crash Postgres re-reads every file in .pgdata,
// and a log that is still open there holds that up for 30 seconds.
const log = join(root, "postgres.log");
const bin = process.env.PG_BIN ?? "C:\\Program Files\\PostgreSQL\\18\\bin";
const exe = (name) => join(bin, process.platform === "win32" ? `${name}.exe` : name);

if (!existsSync(data)) process.exit(0);

// pg_isready exits with 0 when the server is accepting connections.
const ready = () => spawnSync(exe("pg_isready"), ["-h", "localhost", "-p", PORT, "-q"]).status === 0;

if (ready()) {
  console.log(`Postgres is already running on port ${PORT}.`);
} else {
  // On Windows Postgres lives in a console, and closing that console's window stops the database. "windowsHide"
  // starts pg_ctl in a console with no window at all, and Postgres stays in it, so there is no window to close.
  // -w makes pg_ctl wait until the server accepts connections; a stale postmaster.pid after a crash is fine.
  const pgCtl = spawn(exe("pg_ctl"), ["-D", data, "-o", `-p ${PORT}`, "-l", log, "-w", "start"], { windowsHide: true, stdio: "ignore" });
  try {
    await new Promise((resolve, reject) => { pgCtl.on("error", reject); pgCtl.on("exit", resolve); });
  } catch (err) {
    console.error(`Could not run pg_ctl from ${bin} (set PG_BIN to your Postgres bin folder): ${err.message}`);
    process.exit(1);
  }
  console.log(ready() ? `Started Postgres on port ${PORT}.` : `Postgres did not start; see ${log}.`);
}
