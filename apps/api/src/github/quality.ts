import { Buffer } from "node:buffer";
import type { Bindings } from "../bindings";

class Review extends Error {}
function ensure(value: unknown, message = "字型資料不完整，請人工確認。"): asserts value {
	if (!value) throw new Review(message);
}

function nameRecords(table: DataView) {
	const count = table.getUint16(2),
		base = table.getUint16(4);
	ensure(table.getUint16(0) === 0 && count <= 1024 && base >= 6 + 12 * count);
	const identity: string[] = [],
		license: string[] = [];

	let hasLicense = false,
		hasFamily = false,
		total = 0;
	for (let i = 6; i < 6 + count * 12; i += 12) {
		const id = table.getUint16(i + 6),
			length = table.getUint16(i + 8),
			offset = base + table.getUint16(i + 10);
		total += length;
		ensure(offset + length <= table.byteLength && total <= 262144);
		// Version strings (ID 5) and unique identifiers (ID 3) change every release.
		if (![0, 1, 2, 4, 6, 7, 8, 9, 11, 12, 13, 14, 16, 17, 21, 22].includes(id)) continue;
		const bytes = new Uint8Array(table.buffer, table.byteOffset + offset, length);
		const platform = table.getUint16(i);
		if ((id === 13 || id === 1) && (platform === 0 || platform === 3)) {
			ensure(length % 2 === 0);
			const value = Buffer.from(bytes).swap16().toString("utf16le").replaceAll("\0", "").trim();
			if (id === 13 && value && !value.includes("\uFFFD")) hasLicense = true;
			if (id === 1 && value) hasFamily = true;
		}
		const list = [0, 13, 14].includes(id) ? license : identity;
		list.push(table.getUint32(i) + ":" + table.getUint32(i + 4) + ":" + Buffer.from(bytes).toString("base64"));
	}
	ensure(hasLicense, "缺少內嵌授權聲明，請人工確認授權。");
	ensure(hasFamily);
	return { identity: identity.sort().join(","), license: license.sort().join(",") };
}

function coverage(table: DataView, glyphs: number) {
	const count = table.getUint16(2);
	ensure(table.getUint16(0) === 0 && count <= 32 && glyphs > 1);
	// Compare each Unicode encoding independently, even if the union of mappings is identical.
	const maps = new Map<number, Uint32Array>(),
		cache = new Map<number, Uint32Array>();
	let variations = "";
	for (let index = 4; index < 4 + count * 8; index += 8) {
		const platform = table.getUint16(index),
			encoding = table.getUint16(index + 2);
		if (platform !== 0 && !(platform === 3 && (encoding === 1 || encoding === 10))) continue;
		const key = table.getUint32(index),
			offset = table.getUint32(index + 4);
		ensure(offset >= 4 + count * 8 && !maps.has(key));
		const format = table.getUint16(offset);
		if (format === 14) {
			// Variation sequences are reviewed on any change, including their glyph IDs.
			const n = table.getUint32(offset + 2);
			ensure(key === 5 && !variations && n >= 10 && offset + n <= table.byteLength);
			variations = Buffer.from(table.buffer, table.byteOffset + offset, n).toString("base64");
			continue;
		}
		const cached = cache.get(offset);
		if (cached) {
			maps.set(key, cached);
			continue;
		}
		ensure(cache.size < 4 && (format === 4 || format === 12), "字型使用尚未支援的字元對照格式，請人工確認。");
		const length = format === 4 ? table.getUint16(offset + 2) : table.getUint32(offset + 4);
		ensure(offset + length <= table.byteLength);
		const view = new DataView(table.buffer, table.byteOffset + offset, length);
		const bits = new Uint32Array(0x110000 / 32);
		let previous = -1,
			mapped = 0;
		const mark = (cp: number, gid: number) => {
			if (!gid) return;
			ensure(gid < glyphs && (cp < 0xd800 || cp > 0xdfff));
			bits[cp >>> 5] |= 1 << (cp & 31);
			mapped++;
		};
		if (format === 12) {
			const groups = view.getUint32(12);
			ensure(16 + groups * 12 === length);
			for (let i = 16; i < length; i += 12) {
				const start = view.getUint32(i),
					end = view.getUint32(i + 4),
					firstGlyph = view.getUint32(i + 8);
				ensure(start > previous && end >= start && end <= 0x10ffff && firstGlyph + end - start < glyphs && mapped + end - start <= 131072);
				for (let cp = start; cp <= end; cp++) mark(cp, firstGlyph + cp - start);
				previous = end;
			}
		} else {
			const n = view.getUint16(6) / 2;
			ensure(Number.isInteger(n) && 16 + 8 * n <= length);
			for (let i = 0; i < 2 * n; i += 2) {
				const start = view.getUint16(16 + 2 * n + i),
					end = view.getUint16(14 + i);
				const delta = view.getUint16(16 + 4 * n + i),
					position = 16 + 6 * n + i,
					range = view.getUint16(position);
				ensure(start > previous && end >= start && (!range || (range % 2 === 0 && position + range >= 16 + 8 * n)));
				for (let cp = start; cp <= end; cp++) {
					const gid = range ? view.getUint16(position + range + 2 * (cp - start)) : cp;
					if (!range || gid) mark(cp, (gid + delta) & 0xffff);
				}
				previous = end;
			}
			ensure(previous === 0xffff);
		}
		ensure(mapped);
		maps.set(key, bits);
		cache.set(offset, bits);
	}
	ensure(maps.size);
	return { maps, variations };
}

type Reader = (offset: number, length: number) => Promise<DataView>;
async function inspect(size: number, read: Reader) {
	ensure(size >= 12 && size <= 32 * 1024 * 1024);
	const header = await read(0, Math.min(size, 12 + 256 * 16));
	const format = header.getUint32(0),
		count = header.getUint16(4);
	ensure((format === 0x10000 || format === 0x4f54544f) && count <= 256);
	const tables = new Map<string, { offset: number; length: number }>();
	for (let i = 12; i < 12 + count * 16; i += 16) {
		const name = String.fromCharCode(header.getUint8(i), header.getUint8(i + 1), header.getUint8(i + 2), header.getUint8(i + 3));
		const offset = header.getUint32(i + 8),
			length = header.getUint32(i + 12);
		ensure(!tables.has(name) && offset >= 12 + count * 16 && offset + length <= size);
		tables.set(name, { offset, length });
	}
	let end = 12 + count * 16;
	for (const table of [...tables.values()].sort((a, b) => a.offset - b.offset)) {
		ensure(table.offset >= end);
		end = table.offset + table.length;
	}
	const required = ["hhea", "hmtx", ...(format === 0x10000 ? ["loca", "glyf"] : ["CFF "])];
	ensure(required.every(tag => tables.get(tag)?.length));
	ensure(!["fvar", "CFF2", "COLR", "CBDT", "sbix", "SVG "].some(tag => tables.has(tag)), "可變或彩色字型需要人工確認。");
	function get(tag: string, max: number) {
		const table = tables.get(tag);
		ensure(table && table.length > 0 && table.length <= max);
		return read(table.offset, table.length);
	}
	const [names, os2, head, maxp, cmap] = await Promise.all([get("name", 262144), get("OS/2", 256), get("head", 128), get("maxp", 128), get("cmap", 1048576)]);
	ensure(head.byteLength >= 54 && maxp.byteLength >= 6 && os2.byteLength >= 68);
	ensure(head.getUint32(12) === 0x5f0f3cf5 && os2.getUint16(4) >= 1 && os2.getUint16(4) <= 1000);
	const style = [format, os2.getUint16(4), os2.getUint16(6), os2.getUint16(8), os2.getUint32(58), os2.getUint16(62), head.getUint16(18), head.getUint16(44)].join(",");
	const layout = ["GSUB", "GPOS", "GDEF", "kern", "BASE", "vhea", "vmtx", "VORG", "morx", "kerx", "MATH"].filter(tag => tables.has(tag));
	for (const tag of layout) ensure(tables.get(tag)!.length >= (tag === "GSUB" || tag === "GPOS" ? 10 : 4), "字型排版資料表不完整，請人工確認。");
	return { ...nameRecords(names), ...coverage(cmap, maxp.getUint16(4)), style, layout };
}

export async function checkUpdate(env: Bindings, previousJobId: string, source: ArrayBuffer): Promise<string | null> {
	const previous = await env.DB.prepare("SELECT sourceKey FROM conversion_jobs WHERE id=? AND state='ready'").bind(previousJobId).first<{ sourceKey: string }>();
	if (!previous) return "找不到上一個已發布版本，請人工確認。";
	// Only fetch the directory and five small tables, not another 32 MiB of outlines.
	const object = await env.FILES.head(previous.sourceKey);
	if (!object) return "找不到上一版字型檔，請人工確認。";
	try {
		const before = await inspect(object.size, async (offset, length) => {
			const part = await env.FILES.get(previous.sourceKey, { range: { offset, length } });
			ensure(part);
			return new DataView(await part.arrayBuffer());
		});
		const after = await inspect(source.byteLength, async (offset, length) => new DataView(source, offset, length));
		if (before.license !== after.license) return "授權或著作權資訊已變更，請重新審核。";
		if (before.identity !== after.identity || before.style !== after.style) return "字型名稱、作者、字重或樣式已變更，請重新審核。";
		if (before.layout.some(tag => !after.layout.includes(tag))) return "新版缺少原有的排版資料表，請重新審核。";
		if (before.maps.size !== after.maps.size) return "字元對照表格式已變更，請重新審核。";
		if (before.variations !== after.variations) return "異體字序列已變更，請重新審核。";
		for (const [key, old] of before.maps) {
			const next = after.maps.get(key);
			if (!next || old.some((word, i) => (word & ~next[i]) !== 0)) return "新版缺少原有字元或字元對照表，請重新審核。";
		}
		return null;
	} catch (error) {
		if (error instanceof Review) return error.message;
		if (error instanceof RangeError) return "無法判讀字型資料，請人工確認。";
		throw error;
	}
}
