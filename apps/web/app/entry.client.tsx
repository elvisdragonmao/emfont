import { reportSystemError } from "@emfont/catalog";
import { startTransition, StrictMode } from "react";
import { hydrateRoot } from "react-dom/client";
import { isRouteErrorResponse } from "react-router";
import { HydratedRouter } from "react-router/dom";

startTransition(() => {
	hydrateRoot(
		document,
		<StrictMode>
			<HydratedRouter
				onError={error => {
					if (isRouteErrorResponse(error) && error.status < 500) return;
					reportSystemError("公開站", "頁面載入或顯示失敗");
				}}
			/>
		</StrictMode>
	);
});
