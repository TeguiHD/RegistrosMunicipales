import boundaries from "eslint-plugin-boundaries";

// Feature-Sliced Design: la dirección permitida es
// app -> widgets -> features -> entities -> shared.
// Cada slice expone únicamente su index.ts a consumidores externos.
export default {
  files: ["app/**/*.{js,jsx,ts,tsx}", "src/**/*.{js,jsx,ts,tsx}"],
  plugins: { boundaries },
  settings: {
    // Los boundaries FSD gobiernan slices internos, no dependencias del
    // workspace (@plataforma/*). pnpm resuelve estos paquetes a su ruta real
    // en packages/*, fuera de todo elemento; se ignoran para no marcarlos como
    // "unknown". Los .css tampoco son slices.
    "boundaries/ignore": [
      "**/*.css",
      "**/packages/*/**",
      "**/node_modules/@plataforma/**",
    ],
    "boundaries/elements": [
      { type: "app", pattern: "app", mode: "folder" },
      { type: "widget", pattern: "src/widgets/*", mode: "folder" },
      { type: "feature", pattern: "src/features/*", mode: "folder" },
      { type: "entity", pattern: "src/entities/*", mode: "folder" },
      { type: "shared", pattern: "src/shared/*/*", mode: "folder" },
    ],
    "import/resolver": { typescript: true },
  },
  rules: {
    "boundaries/no-unknown": "error",
    "boundaries/no-unknown-files": "error",
    "boundaries/element-types": [
      "error",
      {
        default: "disallow",
        message: "Import FSD inválido: respeta app → widgets → features → entities → shared.",
        rules: [
          { from: ["app"], allow: ["widget", "feature", "entity", "shared"] },
          { from: ["widget"], allow: ["feature", "entity", "shared"] },
          { from: ["feature"], allow: ["entity", "shared"] },
          { from: ["entity"], allow: ["shared"] },
          { from: ["shared"], allow: ["shared"] },
        ],
      },
    ],
    "boundaries/entry-point": [
      "error",
      {
        default: "disallow",
        message: "No importar internals de otro slice FSD: usa su index público.",
        rules: [{ target: ["widget", "feature", "entity", "shared"], allow: "index.*" }],
      },
    ],
  },
};
