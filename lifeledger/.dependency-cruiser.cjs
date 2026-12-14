// Layer rules of the modular monolith (System Plan §3), checked by `npm run lint:layers` and in CI.
// Imports only point DOWN:  app/components (L5) → ai (L4) → engine (L3) → modules (L2) → infra (L1) → core (L0).
// container.ts is the composition root and may import anything. A broken rule fails the build with its name.
/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "core-is-the-bottom",
      comment: "core (L0: money, time, http, tokens) must not depend on any layer above it.",
      severity: "error",
      from: { path: "^src/server/core/" },
      to: { path: "^src/(server/(infra|modules|engine|ai|container)|app|components)" },
    },
    {
      name: "infra-only-uses-core",
      comment: "infra (L1: db, calendar, payments, email…) may use core only.",
      severity: "error",
      from: { path: "^src/server/infra/" },
      to: { path: "^src/(server/(modules|engine|ai|container)|app|components)" },
    },
    {
      name: "modules-do-not-reach-up",
      comment: "modules (L2) may use core, infra and other modules — never engine, ai or the UI.",
      severity: "error",
      from: { path: "^src/server/modules/" },
      to: { path: "^src/(server/(engine|ai|container)|app|components)" },
    },
    {
      name: "engine-does-not-reach-up",
      comment: "engine (L3: insights, policy, audit) must not depend on ai or the UI.",
      severity: "error",
      from: { path: "^src/server/engine/" },
      to: { path: "^src/(server/(ai|container)|app|components)" },
    },
    {
      name: "ai-does-not-reach-up",
      comment: "ai (L4) must not depend on the UI.",
      severity: "error",
      from: { path: "^src/server/ai/" },
      to: { path: "^src/(server/container|app|components)" },
    },
    {
      name: "modules-talk-through-service",
      comment: "A module may use another module only through its service.ts (its one public door).",
      severity: "error",
      from: { path: "^src/server/modules/([^/]+)/" },
      to: { path: "^src/server/modules/[^/]+/", pathNot: ["^src/server/modules/$1/", "/service\\.ts$"] },
    },
    {
      name: "upper-layers-use-services",
      comment: "engine and ai use modules only through service.ts.",
      severity: "error",
      from: { path: "^src/server/(engine|ai)/" },
      to: { path: "^src/server/modules/[^/]+/", pathNot: "/service\\.ts$" },
    },
    {
      name: "repo-is-private",
      comment: "repo.ts (the Prisma queries) is private to its own module.",
      severity: "error",
      from: { path: "^src/", pathNot: "^src/server/modules/([^/]+)/" },
      to: { path: "^src/server/modules/[^/]+/repo\\.ts$" },
    },
    {
      name: "ui-goes-through-services",
      comment: "Pages, route handlers and components never query the database directly.",
      severity: "error",
      from: { path: "^src/(app|components)/" },
      to: { path: "^src/server/infra/db\\.ts$" },
    },
    {
      name: "no-circular",
      comment: "Circular imports make load order fragile.",
      severity: "warn",
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "^src/generated/" }, // the Prisma client is generated code
    tsConfig: { fileName: "tsconfig.json" },
    tsPreCompilationDeps: true, // also check `import type` lines
    enhancedResolveOptions: { exportsFields: ["exports"], conditionNames: ["import", "require", "node", "default"], extensions: [".ts", ".tsx", ".js", ".mjs"] },
  },
};
