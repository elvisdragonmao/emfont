import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
export default defineConfig({
	base: "/admin/",
	plugins: [react(), tailwindcss()],
	build: { outDir: "../web/build/client/admin", emptyOutDir: true },
	server: { proxy: { "/api": "http://localhost:8787", "/cafe": "http://localhost:8787" } },
	resolve: { dedupe: ["react", "react-dom", "react-router"] }
});
