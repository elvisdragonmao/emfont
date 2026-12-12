import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
export default defineConfig({
	plugins: [tailwindcss(), reactRouter()],
	server: { proxy: { "/admin": { target: "http://localhost:5199", rewrite: path => path.replace(/^\/admin(?=\?|$)/, "/admin/") } } },
	resolve: { dedupe: ["react", "react-dom", "react-router"] }
});
