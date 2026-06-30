import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./" makes asset paths relative, so it works when GitHub serves the
// site from https://<you>.github.io/<repo>/ as well as locally.
export default defineConfig({ base: "./", plugins: [react()] });
