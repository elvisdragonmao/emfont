import assert from "node:assert/strict";
import { test } from "node:test";
import { checkUpdate } from "./quality.ts";

import { font } from "./font-fixture.mjs";

function bindings(previous = font()) {
	const DB = {
		prepare(sql) {
			assert.match(sql, /state='ready'/);
			return {
				bind(id) {
					assert.equal(id, "previous");
					return { first: async () => (previous ? { sourceKey: "old.ttf" } : null) };
				}
			};
		}
	};
	const FILES = {
		head: async () => ({ size: previous.byteLength }),
		get: async (key, { range: { offset, length } }) => {
			assert.equal(key, "old.ttf");
			assert.ok(length < previous.byteLength);
			return { arrayBuffer: async () => previous.slice(offset, offset + length) };
		}
	};
	return { DB, FILES };
}

test("allows version changes and expanded Unicode coverage", async () => {
	assert.equal(await checkUpdate(bindings(), "previous", font({ version: "2", last: 0x20002 })), null);
});
test("requires review for changes in licensing, copyright, identity, style, or layout", async () => {
	for (const [options, reason] of [
		[{ license: "" }, /授權/],
		[{ license: "changed" }, /授權/],
		[{ copyright: "different" }, /著作權/],
		[{ family: "different" }, /名稱/],
		[{ weight: 700 }, /字重/],
		[{ gpos: false }, /排版/]
	])
		assert.match(await checkUpdate(bindings(), "previous", font(options)), reason);
});
test("detects losses in either Unicode map and malformed mapping data", async () => {
	for (const options of [{ last: 0x20000 }, { gid: 0 }]) assert.match(await checkUpdate(bindings(), "previous", font(options)), /缺少原有字元/);
	for (const next of [font({ invalidOffset: true }), font({ last: 0x110000 }), font().slice(0, 800)]) assert.ok(await checkUpdate(bindings(), "previous", next));
});
test("missing releases require review and transient R2 errors propagate for retry", async () => {
	assert.match(await checkUpdate(bindings(null), "previous", font()), /上一個/);
	const env = bindings();
	env.FILES.get = async () => {
		throw new TypeError("R2 unavailable");
	};
	await assert.rejects(checkUpdate(env, "previous", font()), /R2 unavailable/);
});
