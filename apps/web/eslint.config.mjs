import base from "@plataforma/config/eslint";

export default [
  ...base,
  {
    // Service worker: corre en su propio scope global (self), no en window/node.
    files: ["public/sw.js"],
    languageOptions: { globals: { self: "readonly" } },
  },
];
