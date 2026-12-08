import { rmSync } from "node:fs";

rmSync("../server/static/vite", { recursive: true, force: true });
