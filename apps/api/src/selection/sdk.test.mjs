import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

test("emfont.init reuses the published weight, ignores private fields and handles additional characters", async () => {
	const sdk = readFileSync(new URL("./emfont.js.txt", import.meta.url), "utf8");
	const sent = [];
	let weight = "400";
	const root = { nodeType: 1, matches: () => true, type: "text", value: "private", placeholder: "臺灣", classList: ["emfont-ChenYuLuoYan"], closest: () => null };
	const context = {
		Node: { ELEMENT_NODE: 1 },
		getComputedStyle: () => ({ fontWeight: weight }),
		fetch: async (_url, req) => {
			const { words } = JSON.parse(req.body);
			sent.push(words);
			return Response.json({ status: "success", name: "ChenYuLuoYan", cssFamily: "EmfontInkThin", weight: 100, packs: [] });
		}
	};
	runInNewContext("(" + sdk + ")('https://emfont.com')", context);
	context.emfont.apply = (_variant, family, applied) => {
		assert.equal(family, "EmfontInkThin");
		weight = applied;
	};
	await context.emfont.init({ root });
	assert.equal(weight, "100");
	assert.equal((await context.emfont.init())[0].status, "skipped");
	root.placeholder = "臺灣人";
	await context.emfont.init();
	assert.deepEqual(sent, [" 灣臺", "人"]);
});
