// wctools validate: checks the pages' tags and attributes against the custom-elements manifest that
// @citolab/qti-components publishes (every element, the /extended plugins included).
// Run: pnpm dlx @wc-toolkit/wctools@0.0.20 validate -c wc.config.mjs "examples/**/*.html"
// Keep this file a plain object: wctools ignores a config with imports or other code, silently.
export default {
  manifestSrc: "./node_modules/@citolab/qti-components/dist/custom-elements.json",
  include: ["examples/**/*.html"],
  diagnosticSeverity: {
    unknownElement: "error",
    unknownAttribute: "error",
    invalidAttributeValue: "error",
    invalidNumber: "error",
    invalidBoolean: "error",
    duplicateAttribute: "error",
    deprecatedElement: "warning",
    deprecatedAttribute: "warning",
  },
};
