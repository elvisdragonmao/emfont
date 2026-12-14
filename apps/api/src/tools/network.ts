import { isIP } from "node:net";

const privateDomain = /(?:^|\.)(?:localhost|local|internal|intranet|lan|home|test|invalid|example|onion)$/i;
const redirectStatuses = new Set([301, 302, 303, 307, 308]);

export class InvalidDestination extends Error {}
export class SizeLimit extends Error {}

export async function readBytes(body: ReadableStream<Uint8Array> | null, limit: number) {
	if (!body) return new Uint8Array();
	const reader = body.getReader();
	const chunks: Uint8Array[] = [];
	let length = 0;
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			length += value.byteLength;
			if (length > limit) {
				await reader.cancel();
				throw new SizeLimit();
			}
			chunks.push(value);
		}
	} finally {
		reader.releaseLock();
	}
	const bytes = new Uint8Array(length);
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return bytes;
}

function isPublicIP(address: string) {
	const version = isIP(address);
	if (version === 4) {
		const [a, b, c] = address.split(".").map(Number);
		return !(
			a === 0 ||
			a === 10 ||
			a === 127 ||
			a >= 224 ||
			(a === 100 && b >= 64 && b <= 127) ||
			(a === 169 && b === 254) ||
			(a === 172 && b >= 16 && b <= 31) ||
			(a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)) || (b === 88 && c === 99))) ||
			(a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
			(a === 203 && b === 0 && c === 113)
		);
	}
	if (version !== 6) return false;
	const [a, b] = address.split(":").map(part => parseInt(part, 16) || 0);
	return a >= 0x2000 && a <= 0x3fff && a !== 0x2002 && a !== 0x3fff && !(a === 0x2001 && (b < 0x0200 || b === 0x0db8));
}

export function validateURL(raw: string, base?: URL) {
	let url: URL;
	try {
		url = new URL(raw, base);
	} catch {
		throw new InvalidDestination();
	}
	const host = url.hostname.replace(/\.$/, "");
	if (
		url.href.length > 2048 ||
		!["http:", "https:"].includes(url.protocol) ||
		url.username ||
		url.password ||
		url.port ||
		isIP(host.replace(/^\[|\]$/g, "")) ||
		!host.includes(".") ||
		!/^[a-z0-9.-]+$/.test(host) ||
		privateDomain.test(host)
	)
		throw new InvalidDestination();
	url.hostname = host;
	url.hash = "";
	return url;
}

type DnsAnswer = { type: number; data: string };
type DnsResponse = { Status: number; TC?: boolean; Answer?: DnsAnswer[] };

export function publicWeb(signal: AbortSignal) {
	let requests = 0;
	const validated = new Map<string, Promise<void>>();
	function request(url: URL, accept: string, signal: AbortSignal) {
		if (++requests > 36) throw new Error("Subrequest limit");
		return fetch(url, { headers: { Accept: accept }, redirect: "manual", signal, cache: "no-store" });
	}
	async function resolve(host: string, type: number) {
		const query = new URL("https://cloudflare-dns.com/dns-query");
		query.search = new URLSearchParams({ name: host, type: String(type) }).toString();
		const reply = await request(query, "application/dns-json", signal);
		if (!reply.ok) {
			await reply.body?.cancel();
			throw new Error("DNS lookup failed");
		}
		const data: DnsResponse = JSON.parse(new TextDecoder().decode(await readBytes(reply.body, 16 * 1024)));
		if (data.TC || data.Status !== 0) throw new Error("DNS lookup failed");
		return (data.Answer ?? []).filter(answer => answer.type === type).map(answer => answer.data);
	}
	async function check(host: string) {
		if (!validated.has(host)) {
			validated.set(
				host,
				Promise.all([resolve(host, 1), resolve(host, 28)]).then(results => {
					const addresses = results.flat();
					if (!addresses.length || addresses.some(address => !isPublicIP(address))) throw new InvalidDestination();
				})
			);
		}
		await validated.get(host);
	}
	return async function read(url: URL, mediaType: string, limit: number, timeout: number) {
		const timed = AbortSignal.any([signal, AbortSignal.timeout(timeout)]);
		for (let hop = 0; hop <= 3; hop++) {
			await check(url.hostname);
			const reply = await request(url, mediaType, timed);
			if (redirectStatuses.has(reply.status)) {
				const location = reply.headers.get("location");
				await reply.body?.cancel();
				if (!location || hop === 3) throw new Error("Redirect limit");
				url = validateURL(location, url);
				continue;
			}
			const type = reply.headers.get("content-type") ?? "";
			if (!reply.ok || type.split(";")[0].trim().toLowerCase() !== mediaType) {
				await reply.body?.cancel();
				throw new Error("Unexpected response");
			}
			if (Number(reply.headers.get("content-length")) > limit) {
				await reply.body?.cancel();
				throw new SizeLimit();
			}
			const bytes = await readBytes(reply.body, limit);
			const encoding = type.match(/charset\s*=\s*["']?([^;"'\s]+)/i)?.[1];
			let decoder = new TextDecoder();
			if (encoding) {
				try {
					decoder = new TextDecoder(encoding);
				} catch {
					// Some servers advertise encodings unavailable in the Worker.
				}
			}
			return { url, text: decoder.decode(bytes) };
		}
		throw new Error("Redirect limit");
	};
}
