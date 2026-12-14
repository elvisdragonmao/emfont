export const PACK_ID_BITS = 11;
export const PACK_ID_LIMIT = 1 << PACK_ID_BITS;
const FALLBACK_PACK_START = 10_000;
const FALLBACK_BLOCK_BITS = 7;
const RECORD_BYTES = 4;

export function isUnicodeScalar(codePoint: number): boolean {
	return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff && (codePoint < 0xd800 || codePoint > 0xdfff);
}

/** Read the shared plan. Returns 0 for input outside the Unicode scalar range. */
export function createPackLookup(data: ArrayBuffer | Uint8Array): (codePoint: number) => number {
	if (data.byteLength % RECORD_BYTES !== 0) throw new RangeError("Invalid font pack plan length");
	const records = data instanceof Uint8Array ? new DataView(data.buffer, data.byteOffset, data.byteLength) : new DataView(data);
	const recordCount = records.byteLength / RECORD_BYTES;

	return codePoint => {
		if (!isUnicodeScalar(codePoint)) return 0;
		let first = 0;
		let last = recordCount;
		while (first < last) {
			const middle = (first + last) >>> 1;
			const record = records.getUint32(middle * RECORD_BYTES, true);
			const candidate = record >>> PACK_ID_BITS;
			if (candidate === codePoint) return record & (PACK_ID_LIMIT - 1);
			if (candidate < codePoint) first = middle + 1;
			else last = middle;
		}
		return FALLBACK_PACK_START + (codePoint >>> FALLBACK_BLOCK_BITS);
	};
}
