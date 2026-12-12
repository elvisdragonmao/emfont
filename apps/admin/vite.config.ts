import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
export default defineConfig({
	base: "/admin/",
	plugins: [react(), tailwindcss()],
	build: { outDir: "../web/build/client/admin", emptyOutDir: true },
	resolve: { dedupe: ["react", "react-dom", "react-router"] }
});
