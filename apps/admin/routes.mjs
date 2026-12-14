import { copyFile, mkdir } from "node:fs/promises";
const base = "../web/build/client/admin";
for (const path of ["fonts", "fonts/edit", "users", "console"]) {
	await mkdir(base + "/" + path, { recursive: true });
	await copyFile(base + "/index.html", base + "/" + path + "/index.html");
}
