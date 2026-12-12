import { useSyncExternalStore } from "react";
import { useSearchParams } from "react-router";

const subscribe = () => () => {};
const defaults = new URLSearchParams();
// A prerendered URL has one HTML document for every filter combination.
// Hydrate that exact document first. Client navigations can read the URL immediately.
export function useViewParams() {
	const ready = useSyncExternalStore(
		subscribe,
		() => true,
		() => false
	);
	const [params, update] = useSearchParams();
	return [ready ? params : defaults, update] as const;
}
