import { defineConfig } from "vite";

// .wgsl files are imported as raw strings via the `?raw` suffix (built into Vite),
// so no custom plugin is needed. Base is "./" so the build works from any subpath.
export default defineConfig({
  base: "./",
  build: {
    target: "es2022",
  },
});
