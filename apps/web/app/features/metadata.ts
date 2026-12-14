import type { FontInfo } from "@emfont/catalog";
import { create } from "zustand";

export const useFontMetadata = create<Record<string, FontInfo>>(() => ({}));

export async function hydrateMetadata() {
	try {
		const response = await fetch("/api/font-metadata", { headers: { Accept: "application/json" } });
		if (!response.ok) return;
		const data: { metadata?: Record<string, FontInfo> } = await response.json();
		if (data.metadata) useFontMetadata.setState(data.metadata, true);
	} catch {
		// Bundled catalog metadata remains available if the API is unreachable.
	}
}
