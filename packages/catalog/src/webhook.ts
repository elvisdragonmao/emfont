export type Notification = { kind: "work"; title: string; font: string; url: string } | { kind: "error"; source: string; summary: string } | { kind: "test" };

export function endpoint(value: string) {
	try {
		const url = new URL(value);
		if (url.origin !== "https://discord.com" || url.username || url.password || url.hash || url.search) return null;
		if (!/^\/api\/(?:v\d+\/)?webhooks\/\d+\/[a-zA-Z0-9_-]+\/?$/.test(url.pathname)) return null;
		return url.origin + url.pathname.replace(/\/$/, "");
	} catch {
		return null;
	}
}
function embed(event: Notification) {
	switch (event.kind) {
		case "work":
			return {
				title: "新作品待審核",
				url: event.url,
				fields: [
					{ name: "作品", value: event.title.slice(0, 500) },
					{ name: "字型", value: event.font || "待辨識" }
				]
			};
		case "error":
			return {
				title: "系統錯誤",
				color: 0xb45138,
				fields: [
					{ name: "來源", value: event.source },
					{ name: "狀況", value: event.summary }
				]
			};
		case "test":
			return { title: "emfont 通知測試", description: "新作品審核與系統錯誤通知將送到這個頻道。" };
	}
}
export async function deliver(url: string, event: Notification) {
	const to = endpoint(url);
	if (!to) throw Error("Discord Webhook 網址無效");
	const response = await fetch(to + "?wait=true", {
		method: "POST",
		redirect: "error",
		credentials: "omit",
		referrerPolicy: "no-referrer",
		headers: { "Content-Type": "application/json" },
		signal: AbortSignal.timeout(8000),
		body: JSON.stringify({ allowed_mentions: { parse: [] }, embeds: [{ ...embed(event), timestamp: new Date().toISOString() }] })
	});
	if (!response.ok) throw Error("HTTP " + response.status);
	return response.status;
}
