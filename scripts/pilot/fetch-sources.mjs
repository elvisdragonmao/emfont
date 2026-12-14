import { execFile, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

const genYoArchive = {
	url: "https://github.com/ButTaiwan/genyog-font/releases/download/v2.100/GenYoGothic2TW-otf.zip",
	size: 59641637,
	sha256: "616be26e3448b1396b342533d046d8bb0d5b1801d80b5a8ee882811bdc625d7c"
};
const genYoFiles = [
	{
		name: "GenYoGothicTW.otf",
		entry: "GenYoGothic2TW-R.otf",
		size: 10753852,
		sha256: "425f22fe1e7cf51d6afb5a6a0608f6c6e45b69a71ca3a1f73f13fedc5253f3c3"
	},
	{
		name: "GenYoGothicTW.txt",
		entry: "SIL_Open_Font_License_1.1.txt",
		size: 4559,
		sha256: "a6e4f868df1b9eec9284d26f35808a9a08f0733b8fd96109e509d6eac29f2aca"
	}
];
const chenFiles = [
	{
		name: "ChenYuLuoYan.ttf",
		url: "https://github.com/Chenyu-otf/chenyuluoyan_thin/releases/download/v2.0/ChenYuluoyan-2.0-Thin.ttf",
		size: 9522140,
		sha256: "1289e42a6d1ec995d0cb23aee89efc69fc95749fbd54a610057a3e992dc453db"
	},
	{
		name: "ChenYuLuoYan.txt",
		url: "https://raw.githubusercontent.com/Chenyu-otf/chenyuluoyan_thin/79d19aa663b4647291c57568d52321d81b719103/license.txt",
		size: 4506,
		sha256: "393732512d2658fa5841dfaad325e002ccb6755b9037a818500434c0a5c4a6d1"
	}
];

function verify(bytes, { name, url, size, sha256 }) {
	const digest = createHash("sha256").update(bytes).digest("hex");
	if (bytes.length !== size || digest !== sha256) {
		throw new Error(`Unexpected size or SHA-256 for ${name ?? url}`);
	}
	return bytes;
}

async function download(source) {
	const { stdout } = await run(
		"curl",
		["--disable", "--fail", "--silent", "--show-error", "--location", "--proto", "=https", "--proto-redir", "=https", "--max-time", "120", "--max-filesize", String(source.size), source.url],
		{ encoding: "buffer", maxBuffer: source.size + 1 }
	);
	return verify(stdout, source);
}

const [directory, ...extraArgs] = process.argv.slice(2);
if (!directory || extraArgs.length) {
	throw new Error("Usage: pnpm exec node scripts/pilot/fetch-sources.mjs <new-output-directory>");
}

const output = resolve(directory);
const temp = await mkdtemp(join(tmpdir(), "emfont-pilot-sources-"));
try {
	const [archive, ...chen] = await Promise.all([genYoArchive, ...chenFiles].map(download));
	const archivePath = join(temp, "GenYoGothic2TW-otf.zip");
	await writeFile(archivePath, archive);
	const genYo = genYoFiles.map(file => {
		const bytes = execFileSync("unzip", ["-p", archivePath, file.entry], { maxBuffer: file.size + 1 });
		return verify(bytes, file);
	});

	const files = [...genYoFiles, ...chenFiles];
	const contents = [...genYo, ...chen];
	await mkdir(output);
	for (const [index, file] of files.entries()) {
		const path = join(output, file.name);
		await writeFile(path, contents[index], { flag: "wx" });
		console.log(`${file.sha256}  ${path}`);
	}
} finally {
	await rm(temp, { force: true, recursive: true });
}
