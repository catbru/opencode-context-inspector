import { expect, test } from "bun:test"
import { OpenCode } from "@opencode/client"
import { loadCatalog, loadSession, readPreview } from "../src/data.ts"
import type { Reader } from "../src/data.ts"
import { assistant, doc, skill, user } from "./fixtures.ts"

function fakeServer(failPath?: string): { reader: Reader; paths: string[] } {
  const paths: string[] = []
  const location = { directory: "/work/project" }
  const fetcher = (async (input: Parameters<typeof fetch>[0], init?: RequestInit): Promise<Response> => {
    const url = new URL(input instanceof Request ? input.url : String(input))
    paths.push(url.pathname)
    expect(init?.method ?? "GET").toBe("GET")
    if (url.pathname === failPath) return new Response("PRIVATE_ERROR_CONTENT", { status: 500 })
    const responses: Record<string, unknown> = {
      "/api/config": [doc("/home/remote/.config/opencode/opencode.json", { mcp: { servers: { docs: { type: "local", command: ["NEVER_DISPLAY_THIS_COMMAND"] } } } })],
      "/api/skill": { location, data: [skill()] },
      "/api/mcp": { location, data: [{ name: "docs", status: { status: "connected" } }] },
      "/api/plugin": { location, data: [] },
      "/api/location": { directory: location.directory, project: { id: "p", directory: location.directory, canonical: location.directory } },
      "/api/fs/list": { location, data: [{ path: "AGENTS.md", type: "file" }] },
      "/api/session/s/context": { data: [user("u"), assistant("a", 100, 900)] },
      "/api/session/s": { data: { id: "s", revert: { messageID: "not-in-effective-context" } } },
      "/api/model": { location, data: [] },
    }
    if (url.pathname.startsWith("/api/fs/read/")) return new Response("# Rules\nSynthetic test body")
    const value = responses[url.pathname]
    if (!value) return new Response("unknown test endpoint", { status: 404 })
    return Response.json(value)
  }) as typeof fetch
  return { paths, reader: { client: OpenCode.make({ baseUrl: "http://fixture.invalid", fetch: fetcher }), signal: new AbortController().signal, cliPlugins: [], globalDirectories: [] } }
}

test("catalog adapter uses real SDK read-only endpoints and server paths", async () => {
  const { reader, paths } = fakeServer()
  const result = await loadCatalog(reader, "/work/project")
  expect(result.resources.find((item) => item.kind === "mcp")?.sources[0]?.scope).toBe("global")
  expect(result.resources.filter((item) => item.kind === "instruction")).toHaveLength(2)
  expect(paths).toContain("/api/skill")
  expect(JSON.stringify(result)).not.toContain("NEVER_DISPLAY_THIS_COMMAND")
})

test("individual API failures leave other sections usable and suppress raw errors", async () => {
  const { reader } = fakeServer("/api/plugin")
  const result = await loadCatalog(reader, "/work/project")
  expect(result.warnings).toContain("Plugins: no disponible")
  expect(result.resources.some((resource) => resource.kind === "skill")).toBe(true)
  expect(JSON.stringify(result)).not.toContain("PRIVATE_ERROR_CONTENT")
})

test("session adapter does not apply staged revert twice to effective context", async () => {
  const { reader, paths } = fakeServer()
  const result = await loadSession(reader, "s", "/work/project")
  expect(result.sessionID).toBe("s")
  expect(result.directory).toBe("/work/project")
  expect(result.metrics.inputEstimate).toBe(1000)
  expect(result.metrics.note).toContain("reversió")
  expect(paths).not.toContain("/api/model")
})

test("preview reads Markdown from server, never local fallback or HTTP targets", async () => {
  const { reader, paths } = fakeServer()
  const resource = { id: "x", kind: "instruction" as const, name: "rules", state: "Configurada", sources: [], description: "test" }
  expect(await readPreview(reader, { ...resource, previewPath: "/work/project/AGENTS.md" }, "/work/project")).toContain("Synthetic test body")
  const count = paths.length
  await readPreview(reader, { ...resource, previewPath: "https://example.test/rules.md" }, "/work/project")
  await readPreview(reader, { ...resource, previewPath: "/work/project/.env" }, "/work/project")
  expect(paths.length).toBe(count)
})
