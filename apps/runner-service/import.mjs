import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";

const { EMFONT_URL, RUNNER_TOKEN } = process.env;
const [family, version, weight, input, plan] = process.argv.slice(2);
if (!EMFONT_URL || !RUNNER_TOKEN || !plan) throw new Error("Set EMFONT_URL and RUNNER_TOKEN and pass family version weight input.ttf plan.bin");
const url = new URL(EMFONT_URL);
if (url.protocol !== "https:" && !["127.0.0.1", "localhost"].includes(url.hostname)) throw new Error("Use HTTPS");
async function request(path, body) {
	const res = await fetch(new URL("/api/runner/" + path, url), {
		method: body ? "POST" : "GET",
		headers: { Authorization: "Bearer " + RUNNER_TOKEN },
		body,
		redirect: "error",
		signal: AbortSignal.timeout(120000)
	});
	if (!res.ok) throw new Error(path + " HTTP " + res.status + ": " + (await res.text()).slice(0, 200));
	return res.json();
}
const bytes = await readFile(plan);
const { planHash } = await request("plans", bytes);
if (planHash !== createHash("sha256").update(bytes).digest("hex")) throw new Error("Plan digest mismatch");
const job = await request("jobs?" + new URLSearchParams({ family, version, weight, planHash }), await readFile(input));
console.log(job);
if (process.argv.includes("--queue-only")) process.exit(0);
let last;
for (let i = 0; i < 360; i++) {
	const status = await request("jobs/" + job.id);
	if (JSON.stringify(status) !== last) console.log(status);
	last = JSON.stringify(status);
	if (status.state === "ready") process.exit(0);
	if (status.state === "failed") process.exit(1);
	await wait(5000);
}
throw new Error("Timed out waiting for conversion");
