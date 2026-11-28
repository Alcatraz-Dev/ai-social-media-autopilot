import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  // `.agents/skills` holds third-party skill packages (including their example
  // code). They are vendored content, not project source, so they are not linted.
  globalIgnores([".next/**", ".data/**", "drizzle/**", "next-env.d.ts", ".agents/**"]),
]);
