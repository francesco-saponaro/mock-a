import { configDefaults, defineConfig } from "vitest/config";

const exclude = [...configDefaults.exclude, "dist/**"];
if (!process.env.DATABASE_URL) {
  exclude.push("**/*.integration.test.ts");
}

export default defineConfig({
  test: {
    exclude,
    coverage: {
      provider: "v8",
      reporter: ["text", "cobertura"],
      exclude: ["dist/**"],
    },
  },
});
