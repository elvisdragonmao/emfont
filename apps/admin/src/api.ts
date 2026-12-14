import { useQuery } from "@tanstack/react-query";

export type Account = { id: string; role: "admin" | "member"; name: string };
export type Dashboard = {
	stats: { users: number; works: number; pending: number; reports: number };
	runner: { seenAt: number } | null;
	jobs: { id: string; family: string; version: string; state: "queued" | "working" | "ready" | "failed"; attempts: number; lastError: string | null; weight: number }[];
	reports: { family: string; character: string; count: number; latest: number }[];
	discord: {
		enabled: boolean;
		deliveries: { id: string; kind: "work" | "error"; state: "pending" | "sent" | "failed"; attempts: number; last_result: string | null; updated_at: number }[];
	};
};

export const siteUrl = new URL(import.meta.env.VITE_SITE_URL || (import.meta.env.PROD ? "https://emfont.com" : "http://localhost:8787"));
export const publicUrl = (path: string) => new URL(path, siteUrl).href;

export class ApiError extends Error {
	constructor(
		message: string,
		readonly status: number
	) {
		super(message);
	}
}

export async function api<T>(path: string, data?: object, method = "POST"): Promise<T> {
	const response = await fetch(path, data === undefined ? undefined : { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
	const result = await response.json().catch(() => null);
	if (!response.ok || result === null) throw new ApiError(result?.message || "讀取資料失敗，請稍後重試", response.status);
	return result;
}

export function useAccount() {
	return useQuery({ queryKey: ["account"], queryFn: () => api<{ user: Account | null }>("/api/account"), retry: false });
}

export function useDashboard() {
	return useQuery({ queryKey: ["dashboard"], queryFn: () => api<Dashboard>("/api/admin/dashboard"), refetchInterval: 20_000 });
}

const reported = new Set<string>();
export function reportClientError(code: "runtime" | "promise" | "render") {
	if (reported.has(code)) return;
	reported.add(code);
	void fetch("/api/client-errors", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ source: "admin", code }),
		keepalive: true
	}).catch(() => {});
}
