function words(...values) {
	const result = Buffer.alloc(values.length * 2);
	values.forEach((v, i) => result.writeUInt16BE(v & 0xffff, i * 2));
	return result;
}
export function font({ family = "Test", license = "SIL OFL 1.1", copyright = "Author", version = "1", weight = 400, gpos = true, last = 0x20001, gid = 2, invalidOffset = false } = {}) {
	const strings = [],
		records = [];
	let offset = 0;
	for (const [id, text] of [
		[1, family],
		[0, copyright],
		[13, license],
		[5, version]
	]) {
		const encoded = Buffer.from(text, "utf16le").swap16();
		strings.push(encoded);
		records.push(words(3, 1, 1033, id, encoded.length, offset));
		offset += encoded.length;
	}
	const name = Buffer.concat([words(0, records.length, 6 + 12 * records.length), ...records, ...strings]);
	// The BMP map uses an explicit glyph array. The second map includes supplementary characters.
	const bmp = words(4, 36, 0, 4, 4, 1, 0, 66, 0xffff, 0, 65, 0xffff, 0, 1, invalidOffset ? 50 : 4, 0, 1, gid);
	const full = words(12, 0, 0, 40, 0, 0, 0, 2, 0, 65, 0, 66, 0, 1, 2, 0, last >>> 16, last, 0, 3);
	const cmap = Buffer.concat([words(0, 2, 3, 1, 0, 20, 3, 10, 0, 20 + bmp.length), bmp, full]);
	const head = Buffer.alloc(54);
	head.writeUInt32BE(0x5f0f3cf5, 12);
	head.writeUInt16BE(1000, 18);
	const tables = Object.entries({
		name,
		cmap,
		head,
		"OS/2": Buffer.concat([words(0, 0, weight, 5), Buffer.alloc(70)]),
		maxp: words(1, 0, 10),
		hhea: Buffer.alloc(36),
		hmtx: Buffer.alloc(40),
		glyf: Buffer.alloc(8192),
		loca: Buffer.alloc(22),
		...(gpos ? { GPOS: Buffer.alloc(10) } : {})
	});
	const directory = Buffer.alloc(12 + tables.length * 16);
	directory.writeUInt32BE(0x10000);
	directory.writeUInt16BE(tables.length, 4);
	offset = directory.length;
	for (const [i, [tag, bytes]] of tables.entries()) {
		directory.write(tag, 12 + i * 16);
		directory.writeUInt32BE(offset, 20 + i * 16);
		directory.writeUInt32BE(bytes.length, 24 + i * 16);
		offset += bytes.length;
	}
	return Uint8Array.from(Buffer.concat([directory, ...tables.map(([, bytes]) => bytes)])).buffer;
}
