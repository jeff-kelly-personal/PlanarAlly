import { mkdirSync, renameSync } from "node:fs";

mkdirSync("../server/templates", { recursive: true });
renameSync("../server/index.html", "../server/templates/index.html");
