import antfu from "@antfu/eslint-config";

export default antfu({
  type: "app",
  typescript: true,
  formatters: true,
  stylistic: {
    indent: 2,
    semi: true,
    quotes: "double",
  },
  ignores: ["**/migrations/*"],
}, {
  rules: {
    "no-console": ["warn"],
    "antfu/no-top-level-await": ["off"],
    "node/prefer-global/process": ["off"],
    "node/no-process-env": ["error"],
    "perfectionist/sort-imports": ["error"],
    "unicorn/filename-case": ["error", {
      case: "kebabCase",
      ignore: ["README.md"],
    }],
  },
}, {
  files: ["src/core/**/*.ts", "src/modules/**/*.ts"],
  ignores: ["**/*.test.ts"],
  rules: {
    "no-restricted-imports": ["error", {
      patterns: [
        {
          group: ["@/infra/*", "@/infra/**"],
          message: "Layer boundary violation: core and modules must depend on core ports, never infra adapters.",
        },
        {
          group: ["ioredis", "bullmq", "hono-rate-limiter", "pg", "drizzle-orm", "drizzle-orm/*", "nodemailer"],
          message: "Layer boundary violation: keep concrete infra drivers inside src/infra/.",
        },
      ],
    }],
  },
}, {
  files: ["src/core/**/*.ts"],
  ignores: ["**/*.test.ts"],
  rules: {
    "no-restricted-imports": ["error", {
      patterns: [
        {
          group: ["@/infra/*", "@/infra/**", "@/modules/*", "@/modules/**"],
          message: "Layer boundary violation: src/core must not depend on src/infra or src/modules.",
        },
        {
          group: ["ioredis", "bullmq", "hono-rate-limiter", "pg", "drizzle-orm", "drizzle-orm/*", "nodemailer"],
          message: "Layer boundary violation: keep concrete infra drivers inside src/infra/.",
        },
      ],
    }],
  },
});
