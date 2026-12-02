import { FlatCompat } from "@eslint/eslintrc";

const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

export default [
  { ignores: [".next/**", "node_modules/**", "next-env.d.ts"] },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    // Legacy services still use `any`; tracked for removal in the sync/typing step.
    rules: { "@typescript-eslint/no-explicit-any": "warn" },
  },
];
