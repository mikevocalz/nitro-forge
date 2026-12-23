import { configDefaults, defineConfig } from "vitest/config";
import { sourceResolve } from "../../tooling/source-condition.mjs";

export default defineConfig({
  ...sourceResolve,
  // The WASM binding runs under node:test before Vitest in the package test script.
  test: { exclude: [...configDefaults.exclude, "web-core/binding.test.mjs"] },
});
