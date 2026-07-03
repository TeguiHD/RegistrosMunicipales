import boundaries from "eslint-plugin-boundaries";

// Cada módulo en src/modules/<dominio> es un boundary; solo se puede importar
// su index público, nunca archivos internos de otro módulo.
export default {
  plugins: { boundaries },
  settings: {
    "boundaries/elements": [
      { type: "modulo", pattern: "src/modules/*", mode: "folder" },
    ],
    // Los imports relativos usan la extensión ".js" (estilo ESM de TypeScript,
    // moduleResolution NodeNext) apuntando a archivos ".ts" en disco. El resolver
    // node/"resolve" estándar no sabe mapear ".js" -> ".ts", así que boundaries
    // no podía ubicar el archivo destino y trataba el import como "unknown"
    // (la regla nunca se disparaba). eslint-import-resolver-typescript sí sabe
    // resolver esa convención.
    "import/resolver": {
      typescript: true,
    },
  },
  rules: {
    // "element-types" solo distingue por TYPE de elemento (aquí hay un único
    // type, "modulo"), no por archivo dentro del elemento: no puede expresar
    // "el index.ts público sí, los internos no". Se deja permisiva (no bloquea
    // modulo->modulo) y es "boundaries/entry-point" la que hace cumplir esa
    // regla a nivel de archivo (allow "index.*", el resto queda disallow por
    // el default).
    "boundaries/element-types": ["error", { default: "allow" }],
    "boundaries/entry-point": [
      "error",
      {
        default: "disallow",
        message: "No importar internals de otro módulo: usa su index público.",
        rules: [{ target: ["modulo"], allow: "index.*" }],
      },
    ],
    // "boundaries/no-private" se quitó: con este único type ("modulo") plano
    // (sin jerarquía anidada de padres/tíos) su regla NoPrivate nunca puede
    // dispararse, queda inerte. Si en el futuro se introducen módulos anidados
    // (padre/hijo dentro de src/modules), reevaluar y volver a agregarla.
  },
};
