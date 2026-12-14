export type Pack = { id: number; hash: string; range: string };
export type Manifest = { version: number; packs: Pack[] };
const PAGE_BYTES = 2 + 256 * 2;

function readPack(index: DataView, codePoint: number): number {
	const block = codePoint >>> 8;
	let low = 0;
	let high = index.byteLength / PAGE_BYTES;
	while (low < high) {
		const middle = (low + high) >>> 1;
		const row = middle * PAGE_BYTES;
		const candidate = index.getUint16(row, true);
		if (candidate === block) return index.getUint16(row + 2 + (codePoint & 255) * 2, true);
		if (candidate < block) low = middle + 1;
		else high = middle;
	}
	return 0;
}

export function selectPacks(index: DataView, packs: ReadonlyMap<number, Pack>, words: string) {
	if (index.byteLength % PAGE_BYTES !== 0) throw new Error("Invalid font index length");
	const requested = new Set<number>();
	const missing: string[] = [];
	for (const character of new Set(words)) {
		const id = readPack(index, character.codePointAt(0)!);
		if (id !== 0 && packs.has(id)) requested.add(id);
		else missing.push(character);
	}
	return { packs: [...requested].sort((a, b) => a - b).map(id => packs.get(id)!), missing };
}
