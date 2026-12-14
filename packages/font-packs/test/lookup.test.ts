import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { positioningGroups, positioningRanges } from "../plans/zh-Hant/v3/plan.ts";
import { createPackLookup, PACK_PLAN_HASH, PACK_PLAN_VERSION } from "../src/index.ts";

const plan = readFileSync(new URL("../generated/zh-Hant.bin", import.meta.url));
const packId = createPackLookup(plan);

test("the committed plan has one sorted little-endian record per scalar", () => {
	assert.equal(PACK_PLAN_VERSION, "zh-Hant-v3");
	assert.equal(createHash("sha256").update(plan).digest("hex"), PACK_PLAN_HASH);
	assert.ok(plan.byteLength > 0);
	let previous = -1;
	for (let offset = 0; offset < plan.byteLength; offset += 4) {
		const record = plan.readUInt32LE(offset);
		const codePoint = record >>> 11;
		const id = record & 2047;
		assert.ok(codePoint > previous && codePoint <= 0x10ffff);
		assert.ok(codePoint < 0xd800 || codePoint > 0xdfff);
		assert.ok(id > 0 && id <= 109);
		assert.equal(packId(codePoint), id);
		previous = codePoint;
	}
});

test("Latin, space and generic combining marks share the core package", () => {
	for (const character of "a é e\u0301 o\u0358\u0301 ṳ \u1AB0\u1DC0\u20D0\uFE20 \u{1DF00}") {
		assert.equal(packId(character.codePointAt(0)!), 1, character);
	}
});

test("Google CSS groups retain snapshot order and the first group owns overlaps", () => {
	assert.equal(packId(0x3401), 2);
	assert.equal(packId(0x2028e), 4);
	assert.equal(packId(0x4e00), 105);
	assert.equal(packId(0x2212), 80);
	assert.equal(packId(0xfffd), 90);
});

test("the 臺灣 positioning pair shares the pack of 臺", () => {
	assert.equal(packId(0x81fa), 101);
	assert.equal(packId(0x7063), 101);
});

test("Latin and Kana positioning groups each stay in one pack", () => {
	assert.equal(packId("A".codePointAt(0)!), 1);
	assert.equal(packId("あ".codePointAt(0)!), 100);
	for (const [anchor, members] of positioningGroups) {
		for (const member of members) assert.equal(packId(member.codePointAt(0)!), packId(anchor), member);
	}
	for (const [anchor, start, end] of positioningRanges) {
		for (let codePoint = start; codePoint <= end; codePoint++) assert.equal(packId(codePoint), packId(anchor));
	}
});

test("unmapped scalars use stable blocks across supplementary planes and private use", () => {
	assert.equal(packId(0x23a7f), 11140);
	assert.equal(packId(0x23a80), 11141);
	assert.equal(packId(0xe000), 10448);
	assert.equal(packId(0xf0000), 17680);
	assert.equal(packId(0x100000), 18192);
	assert.equal(packId(0x10fffd), 18703);
	for (const value of [-1, 0x110000, 0xd800, 0xdfff, 0.1, NaN, Infinity]) assert.equal(packId(value), 0);
});

test("lookup handles ArrayBuffer and offset views, including high unsigned records", () => {
	const data = new ArrayBuffer(4);
	new DataView(data).setUint32(0, 0x10fffd * 2048 + 17, true);
	assert.equal(createPackLookup(data)(0x10fffd), 17);

	const wrapped = new Uint8Array(6);
	wrapped.set(new Uint8Array(data), 1);
	assert.equal(createPackLookup(wrapped.subarray(1, 5))(0x10fffd), 17);
	assert.throws(() => createPackLookup(wrapped), /Invalid font pack plan length/);
});
