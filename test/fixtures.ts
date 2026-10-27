import type { ConfigEntry, SessionMessageAssistant, SessionMessageInfo, SkillInfo } from "@opencode/client"
import type { Resource, ScopeContext } from "../src/model.ts"

export const scope: ScopeContext = {
  directory: "/work/project", projectRoot: "/work/project", globalDirectories: ["/home/test/.config/opencode", "/home/test/.agents", "/home/test/.claude"],
}

export function doc(file: string, info: Extract<ConfigEntry, { type: "document" }>["info"]): ConfigEntry {
  return { type: "document", path: file, info }
}

export function skill(id = "review", file = "/work/project/.opencode/skills/review/SKILL.md"): SkillInfo {
  return { id, name: id, description: "Review changes", path: file, content: "# Review\nCheck the changes." }
}

export function user(id: string): SessionMessageInfo {
  return { id, type: "user", text: "synthetic test input", time: { created: 1 } }
}

export function assistant(id: string, input: number, read = 0, write = 0): SessionMessageAssistant {
  return { id, type: "assistant", agent: "build", model: { providerID: "test", id: "model" }, time: { created: 2, completed: 3 },
    content: [], cost: 0.01, tokens: { input, output: 10, reasoning: 5, cache: { read, write } },
  }
}

export const models = [{ id: "model", providerID: "test", limit: { context: 100_000, output: 10_000 } }]

export const demoResources: Resource[] = [
  { id: "mcp:docs", kind: "mcp", name: "docs", state: "Connectat", sources: [{ scope: "global", path: "/home/test/.config/opencode/opencode.json" }], description: "Servidor sintètic" },
  { id: "skill:review", kind: "skill", name: "review", state: "Carregada", sources: [{ scope: "project", path: "/work/project/.opencode/skills/review/SKILL.md" }], description: "Skill sintètica", preview: "# Skill de prova" },
  { id: "plugin:demo", kind: "plugin", name: "demo", state: "Actiu (API)", sources: [{ scope: "builtin", path: "OpenCode" }], description: "Plugin sintètic" },
  { id: "instruction:demo", kind: "instruction", name: "AGENTS.md", state: "Detectada", sources: [{ scope: "project", path: "/work/project/AGENTS.md" }], description: "Fitxer sintètic detectat" },
]
