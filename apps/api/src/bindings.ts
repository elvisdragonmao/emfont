export type Bindings = {
	DB: D1Database;
	FILES: R2Bucket;
	ASSETS: Fetcher;
	SITE_URL: string;
	RUNNER_TOKEN?: string;
	DISCORD_WEBHOOK_URL?: string;
	MAILTRAP_API_TOKEN?: string;
	MAILTRAP_FROM_EMAIL?: string;
	GITHUB_CLIENT_ID?: string;
	GITHUB_CLIENT_SECRET?: string;
};
