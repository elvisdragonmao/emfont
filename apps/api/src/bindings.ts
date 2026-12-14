export type Bindings = {
	DB: D1Database;
	FILES: R2Bucket;
	ASSETS: Fetcher;
	SITE_URL: string;
	RUNNER_TOKEN?: string;
	DISCORD_WEBHOOK_URL?: string;
	MAILTRAP_API_TOKEN?: string;
	MAILTRAP_FROM_EMAIL?: string;
	GITHUB_APP_ID?: string;
	GITHUB_APP_CLIENT_ID?: string;
	GITHUB_APP_CLIENT_SECRET?: string;
	GITHUB_APP_PRIVATE_KEY?: string;
	GITHUB_APP_WEBHOOK_SECRET?: string;
};
