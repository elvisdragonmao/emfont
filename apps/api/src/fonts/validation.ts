import { HTTPException } from "hono/http-exception";
import { createPackLookup } from "../../../../packages/font-packs/src/lookup";

export const digest = /^[a-f0-9]{64}$/;
export const familyID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
export const versionID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;

export function requireValid(condition: unknown, message = "Invalid font artifact"): asserts condition {
	if (!condition) throw new HTTPException(400, { message });
}

export async function sha256(bytes: ArrayBuffer) {
	return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), b => b.toString(16).padStart(2, "0")).join("");
}

// Reject containers, truncated tables and mislabeled files before they enter R2.
// The isolated converter performs full parsing and shaping checks.
export function validateSource(source: ArrayBuffer) {
	requireValid(source.byteLength >= 12 && source.byteLength <= 32 * 1024 * 1024, "Expected an SFNT file up to 32 MiB");
	const view = new DataView(source);
	const signature = view.getUint32(0);
	const count = view.getUint16(4);
	requireValid((signature === 0x00010000 || signature === 0x4f54544f) && 12 + 16 * count <= source.byteLength, "Expected TTF or OTF");
	const tables = new Set<number>();
	for (let i = 12; i < 12 + count * 16; i += 16) {
		const tag = view.getUint32(i);
		requireValid(!tables.has(tag) && view.getUint32(i + 8) + view.getUint32(i + 12) <= source.byteLength, "Invalid SFNT table");
		tables.add(tag);
	}
	requireValid(tables.has(0x636d6170) && tables.has(0x68656164) && tables.has(0x6d617870), "Missing cmap, head or maxp");
	return signature === 0x4f54544f ? "otf" : "ttf";
}

export function validatePlan(plan: ArrayBuffer) {
	requireValid(plan.byteLength > 0 && plan.byteLength % 4 === 0 && plan.byteLength <= 4 * 1024 * 1024, "Invalid plan length");
	const rows = new DataView(plan);
	let previous = -1;
	for (let i = 0; i < rows.byteLength; i += 4) {
		const row = rows.getUint32(i, true);
		const cp = row >>> 11;
		requireValid(cp > previous && cp <= 0x10ffff && (cp < 0xd800 || cp > 0xdfff) && row & 2047, "Invalid plan record");
		previous = cp;
	}
}

export function validateWoff2(bytes: ArrayBuffer) {
	requireValid(bytes.byteLength >= 48, "Truncated WOFF2");
	const view = new DataView(bytes);
	requireValid(view.getUint32(0) === 0x774f4632 && view.getUint32(8) === bytes.byteLength && view.getUint16(12) > 0 && view.getUint16(14) === 0, "Invalid WOFF2 header");
}

function unicodeRange(points: number[]) {
	const hex = (n: number) => n.toString(16).toUpperCase();
	const ranges = [];
	for (let i = 0; i < points.length; i++) {
		const start = points[i];
		while (points[i + 1] === points[i] + 1) i++;
		ranges.push("U+" + hex(start) + (start === points[i] ? "" : "-" + hex(points[i])));
	}
	return ranges.join(",");
}

export type Job = {
	id: string;
	family: string;
	sourceKey: string;
	weight: number;
	planHash: string;
	leaseToken: string;
};

// Derive the *only* allowed CSS from a sorted index. This also checks non-overlap,
// exact coverage and pack membership without accepting arbitrary uploaded CSS.
export async function validateBuild(job: Job, uploaded: Map<string, number>, manifest: ArrayBuffer, index: ArrayBuffer, css: ArrayBuffer, plan: ArrayBuffer) {
	const decoder = new TextDecoder();
	let meta;
	try {
		meta = JSON.parse(decoder.decode(manifest));
	} catch {
		throw new HTTPException(400, { message: "Invalid manifest" });
	}
	requireValid(meta?.version === 1 && meta.family === job.family && meta.weight === job.weight && meta.planHash === job.planHash, "Build does not match lease");
	requireValid(meta.sourceHash === job.sourceKey.slice(8, -4) && meta.cssHash === (await sha256(css)) && meta.indexHash === (await sha256(index)), "Digest mismatch");
	requireValid(Array.isArray(meta.packs) && meta.packs.length && index.byteLength % 514 === 0, "Invalid index");
	const points = new Map<number, number[]>();
	const view = new DataView(index);
	const lookup = createPackLookup(plan);
	let previous = -1;
	let total = 0;
	for (let i = 0; i < view.byteLength; i += 514) {
		const block = view.getUint16(i, true);
		requireValid(block > previous && block <= 0x10ff && (block < 0xd8 || block > 0xdf), "Invalid block");
		previous = block;
		for (let j = 0; j < 256; j++) {
			const id = view.getUint16(i + 2 + j * 2, true);
			if (!id) continue;
			const cp = block * 256 + j;
			requireValid(id === lookup(cp), "Pack plan mismatch");
			if (!points.has(id)) points.set(id, []);
			points.get(id)!.push(cp);
			total++;
		}
	}
	requireValid(meta.codepoints === total && meta.packs.length === points.size, "Index coverage mismatch");
	let expected = "";
	let last = 0;
	const hashes: string[] = [];
	for (const pack of meta.packs) {
		requireValid(pack && typeof pack.hash === "string" && digest.test(pack.hash) && uploaded.has(pack.hash) && uploaded.get(pack.hash) === pack.bytes, "Missing pack");
		const cps = points.get(pack.id);
		requireValid(cps && pack.id > last && pack.range === unicodeRange(cps), "Invalid range");
		last = pack.id;
		hashes.push(pack.hash);
		expected += `@font-face{font-family:"${job.family}";font-style:normal;font-weight:${job.weight};font-display:swap;src:url("/fonts/${pack.hash}.woff2") format("woff2");unicode-range:${pack.range};}\n`;
	}
	requireValid(expected === decoder.decode(css), "Unexpected CSS");
	return hashes;
}
