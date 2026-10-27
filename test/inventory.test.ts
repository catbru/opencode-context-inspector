import { expect, test } from "bun:test"
import { inventory, localPluginResources } from "../src/inventory.ts"
import { previewText, safeSource, safeText } from "../src/model.ts"
import { doc, scope, skill } from "./fixtures.ts"

test("MCPs can have global and project contributions without exposing secrets", () => {
  const result = inventory({ context: scope, skills: [], plugins: [], servers: [{ name: "docs", status: { status: "connected" } }], entries: [
    doc("/home/test/.config/opencode/opencode.json", { mcp: { servers: { docs: { type: "remote", url: "https://example.test", headers: { Authorization: "PRIVATE_VALUE" } } } } }),
    doc("/work/project/opencode.json", { mcp: { servers: { docs: { type: "remote", url: "https://example.test", disabled: false } } } }),
  ] })
  expect(result[0]?.sources.map((source) => source.scope)).toEqual(["global", "project"])
  expect(result[0]?.state).toBe("Connectat")
  expect(JSON.stringify(result)).not.toContain("PRIVATE_VALUE")
})

test("effective skill path determines which duplicate definition is shown", () => {
  const result = inventory({ context: scope, entries: [], plugins: [], servers: [], skills: [skill()] })
  expect(result[0]?.sources[0]?.scope).toBe("project")
  expect(result[0]?.state).toBe("Disponible")
})

test("external local skill source inherits the declaring config scope", () => {
  const result = inventory({ context: scope, servers: [], plugins: [], skills: [skill("review", "/shared/skills/review/SKILL.md")],
    entries: [doc("/work/project/opencode.json", { skills: ["/shared/skills"] })],
  })
  expect(result[0]?.sources[0]?.scope).toBe("project")
})

test("plugin declared is not active unless confirmed by the API", () => {
  const result = inventory({ context: scope, skills: [], servers: [], entries: [doc("/work/project/opencode.json", { plugins: ["demo@1", "other"] })],
    plugins: [{ id: "demo.id", source: { type: "package", target: "demo", version: "1" }, features: { tui: true }, state: { status: "active" } }],
  })
  expect(result.find((resource) => resource.name === "demo.id")?.state).toBe("Actiu (API)")
  expect(result.find((resource) => resource.name === "other")?.state).toBe("Configurat")
  expect(result).toHaveLength(2)
})

test("instruction declarations retain glob uncertainty and do not expose URL secrets", () => {
  const result = inventory({ context: scope, skills: [], servers: [], plugins: [], entries: [doc("/work/project/opencode.json", { instructions: ["docs/*.md", "https://user:password@example.test/rules.md?token=SECRET"] })] })
  expect(result[0]?.state).toBe("Configurada")
  expect(result[0]?.previewPath).toBeUndefined()
  expect(JSON.stringify(result)).not.toContain("SECRET")
  expect(JSON.stringify(result)).not.toContain("password")
})

test("CLI-only declarations remain distinct from server runtime state", () => {
  const result = localPluginResources(["*", "-builtin", "plugin"], "/local/.config/opencode/cli.json")
  expect(result).toHaveLength(1)
  expect(result[0]?.state).toBe("Configurat TUI")
})

test("terminal escapes and common secrets are filtered from previews", () => {
  expect(safeText("hello\x1b[31mred\x1b[0m\x00")).toBe("hellored")
  expect(safeSource("https://user:secret@example.test/doc?token=private#x")).toBe("https://example.test/doc")
  expect(previewText("api_key=PRIVATE\nHello")).toBe("api_key=[ocult]\nHello")
})
