import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
export default defineConfig({ plugins: [tailwindcss(), reactRouter()], server: { proxy: { "/admin": "http://localhost:5199" } }, resolve: { dedupe: ["react", "react-dom", "react-router"] } });
