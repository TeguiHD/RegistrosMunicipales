import base from "@plataforma/config/eslint";
import fsdBoundaries from "@plataforma/config/eslint-fsd-boundaries";

export default [
  ...base,
  fsdBoundaries,
  {
    // Service worker: corre en su propio scope global (self), no en window/node.
    files: ["public/sw.js"],
    languageOptions: { globals: { self: "readonly" } },
  },
];
