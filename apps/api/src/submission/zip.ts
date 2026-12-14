import { HTTPException } from "hono/http-exception";

export const fontLimit = 32 * 1024 * 1024;
export const fontExtension = /\.(ttf|otf)$/i;
const utf8 = new TextDecoder("utf-8", { fatal: true });
const invalid = () => new HTTPException(400, { message: "ZIP 無法讀取。請使用未加密的標準 ZIP，內含 32 MiB 以下的 TTF 或 OTF。" });
type Entry = { path: string; size: number; offset: number; compressed: number; method: number; crc: number };

const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
	for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
	return n;
});

// Only inspect the central directory and inflate the selected member. Never materialize a directory tree.
function directory(data: ArrayBuffer) {
	const view = new DataView(data);
	const u16 = (offset: number) => view.getUint16(offset, true),
		u32 = (offset: number) => view.getUint32(offset, true);
	let end = data.byteLength - 22;
	const limit = Math.max(0, end - 65535);
	while (end >= limit && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== data.byteLength)) end--;
	if (end < limit || u32(end + 4) !== 0 || u16(end + 8) !== u16(end + 10)) throw invalid();
	const count = u16(end + 10),
		start = u32(end + 16);
	if (count > 2048 || start + u32(end + 12) !== end) throw invalid();
	const files = new Map<string, Entry>();
	let pos = start;
	for (let i = 0; i < count; i++) {
		if (pos + 46 > end || u32(pos) !== 0x02014b50) throw invalid();
		const method = u16(pos + 10),
			compressed = u32(pos + 20),
			size = u32(pos + 24),
			length = u16(pos + 28),
			local = u32(pos + 42),
			crc = u32(pos + 16);
		const flags = u16(pos + 8),
			nameOffset = pos + 46;
		pos += 46 + length + u16(pos + 30) + u16(pos + 32);
		if (pos > end) throw invalid();
		if (!length || length > 512 || flags & 1 || ![0, 8].includes(method) || size === 0 || size > fontLimit) continue;
		let path;
		try {
			path = utf8.decode(new Uint8Array(data, nameOffset, length));
		} catch {
			continue;
		}
		if (
			!fontExtension.test(path) ||
			path.includes("\\") ||
			/\p{Cc}/u.test(path) ||
			path.split("/").some(part => !part || part.startsWith(".") || part === "__MACOSX") ||
			path.split("/").at(-1)!.length > 200
		)
			continue;
		if (files.has(path) || local + 30 > start || u32(local) !== 0x04034b50 || u16(local + 8) !== method || u16(local + 6) !== flags || u16(local + 26) !== length) throw invalid();
		const offset = local + 30 + length + u16(local + 28);
		if (offset + compressed > start || utf8.decode(new Uint8Array(data, local + 30, length)) !== path) throw invalid();
		files.set(path, { path, size, compressed, offset, method, crc });
	}
	if (pos !== end) throw invalid();
	return files;
}

export function listFonts(data: ArrayBuffer) {
	try {
		return Array.from(directory(data).values(), ({ path, size }) => ({ path, size }));
	} catch {
		throw invalid();
	}
}

export async function extractFont(data: ArrayBuffer, path: string) {
	try {
		const entry = directory(data).get(path);
		if (!entry) throw invalid();
		const src = new Uint8Array(data, entry.offset, entry.compressed);
		let bytes;
		if (entry.method === 0) {
			if (src.length !== entry.size) throw invalid();
			bytes = src.slice();
		} else {
			bytes = new Uint8Array(entry.size);
			let input = 0;
			const stream = new ReadableStream<BufferSource>({
				pull(controller) {
					if (input >= src.length) {
						controller.close();
						return;
					}
					const next = Math.min(input + 4096, src.length);
					controller.enqueue(src.slice(input, next));
					input = next;
				}
			});
			const reader = stream.pipeThrough(new DecompressionStream("deflate-raw")).getReader();
			let offset = 0;
			for (;;) {
				const { value, done } = await reader.read();
				if (done) break;
				if (offset + value.byteLength > entry.size) {
					await reader.cancel();
					throw invalid();
				}
				bytes.set(value, offset);
				offset += value.byteLength;
			}
			if (offset !== entry.size) throw invalid();
		}
		let crc = 0xffffffff;
		for (let i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
		if (~crc >>> 0 !== entry.crc) throw invalid();
		return bytes.buffer;
	} catch {
		throw invalid();
	}
}
