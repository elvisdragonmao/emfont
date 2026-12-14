export type UploadEvent = { kind: "work"; id: string; title: string; font: string; url: string } | { kind: "avatar" } | { kind: "test" };
export function endpoint(value: string) {
	try {
		const url = new URL(value);
		return url.protocol === "https:" && !url.username && !url.password && !url.hash ? url.href : null;
	} catch {
		return null;
	}
}
export async function deliver(url: string, event: UploadEvent) {
	const to = endpoint(url);
	if (!to) throw Error("請輸入有效的 HTTPS 網址。");
	const response = await fetch(to, {
		method: "POST",
		redirect: "error",
		credentials: "omit",
		referrerPolicy: "no-referrer",
		headers: { "Content-Type": "application/json" },
		signal: AbortSignal.timeout(8000),
		body: JSON.stringify({ event: event.kind === "test" ? "webhook.test" : "image.uploaded", time: new Date().toISOString(), ...event })
	});
	if (!response.ok) throw Error("HTTP " + response.status);
	return response.status;
}
