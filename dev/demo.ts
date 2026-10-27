import type { Resource } from "../src/model.ts"
import { measure } from "../src/metrics.ts"
import { assistant, models, user } from "../test/fixtures.ts"

// Fictional catalog sized like a real setup, including a large builtin registry.
export const demoCatalog: Resource[] = [
  ...["context7", "engram"].map((name): Resource => ({ id: `mcp:${name}`, kind: "mcp", name, state: "Connectat", sources: [{ scope: "global", path: "/home/demo/.config/opencode/opencode.json" }], description: "Servidor sintètic" })),
  ...([
    ["opentui", "project"], ["actualitzar-enquestes-parlament-catalunya", "global"], ["context7-mcp", "global"],
    ["Browser", "builtin"], ["OpenCode", "builtin"], ["Report", "builtin"],
  ] as const).map(([name, scope]): Resource => ({ id: `skill:${name}`, kind: "skill", name, state: "Disponible", sources: [{ scope, path: "Font de demostració" }], description: "Skill sintètica", preview: "# Skill de demostració\nSense accés a dades reals." })),
  { id: "plugin:self", kind: "plugin", name: "opencode-context-inspector", state: "Actiu TUI", sources: [{ scope: "global", path: "Configuració de demostració" }], description: "Plugin sintètic" },
  { id: "plugin:engram", kind: "plugin", name: "engram", state: "Actiu (API)", sources: [{ scope: "global", path: "Configuració de demostració" }], description: "Plugin sintètic" },
  ...Array.from({ length: 90 }, (_, index): Resource => ({ id: `plugin:builtin-${index}`, kind: "plugin", name: `opencode.builtin-${index}`, state: "Actiu (API)", sources: [{ scope: "builtin", path: "OpenCode" }], description: "Plugin integrat sintètic" })),
  ...(["project", "global"] as const).map((scope): Resource => ({ id: `instruction:${scope}`, kind: "instruction", name: "AGENTS.md", state: "Detectada", sources: [{ scope, path: "Font de demostració" }], description: "Fitxer sintètic" })),
]

export const demoMetrics = measure([user("demo-user"), assistant("demo-response", 6483, 2000)], models.map((model) => ({ ...model, limit: { ...model.limit, context: 628_000 } })))
