function escapeAttribute(value) {
	return value
		.replaceAll("&", "&amp;")
		.replaceAll('"', "&quot;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;");
}

function renderTracker(env) {
	if (!env.ANALYTICS_SCRIPT_URL?.trim()) return "";

	let url;
	let data;
	try {
		url = new URL(env.ANALYTICS_SCRIPT_URL.trim());
		data = JSON.parse(env.ANALYTICS_SCRIPT_DATA?.trim() || "{}");
	} catch {
		return "";
	}
	if (url.protocol !== "https:" || url.username || url.password) return "";
	if (!data || typeof data !== "object" || Array.isArray(data)) return "";

	const websiteId = env.ANALYTICS_UMAMI_WEBSITE_ID?.trim();
	if (websiteId) {
		Object.assign(data, {
			"website-id": websiteId,
			"exclude-search": "true",
			"exclude-hash": "true",
		});
	}

	const attributes = Object.entries(data)
		.filter(
			([key, value]) =>
				/^[a-z][a-z0-9-]*$/.test(key) && typeof value === "string",
		)
		.map(([key, value]) => ` data-${key}="${escapeAttribute(value)}"`)
		.join("");
	return `<script defer src="${escapeAttribute(url.href)}"${attributes}></script>`;
}

function renderGoogleAnalytics(measurementId) {
	if (!/^G-[A-Z0-9]+$/.test(measurementId)) return "";

	return `<script async src="https://www.googletagmanager.com/gtag/js?id=${measurementId}"></script>
		<script>
			window.dataLayer = window.dataLayer || [];
			function gtag() { window.dataLayer.push(arguments); }
			gtag("js", new Date());
			gtag("config", "${measurementId}", {
				page_location: window.location.origin + window.location.pathname,
			});
		</script>`;
}

export function createAnalyticsRenderer(env = process.env) {
	const domains = (env.ANALYTICS_DOMAINS || "")
		.split(",")
		.map(hostname => hostname.trim().toLowerCase())
		.filter(Boolean);
	const html = [
		renderTracker(env),
		renderGoogleAnalytics(env.ANALYTICS_GA_MEASUREMENT_ID?.trim() || ""),
	].join("");

	return hostname =>
		domains.length === 0 || domains.includes(hostname.toLowerCase())
			? html
			: "";
}
