import { expect, test } from "bun:test"
import { createSignal } from "solid-js"
import { testRender } from "@opentui/solid"
import { OpenCode } from "@opencode/client"
import type { Context } from "@opencode/plugin/tui/context"
import type { OpenCodeEvent } from "@opencode/client"
import { HostInspector, inspectResource, resourcePicker, showCache, withObservedSkills } from "../src/host.tsx"
import { measure } from "../src/metrics.ts"
import { assistant, demoResources, models, user } from "./fixtures.ts"
import type { SessionSnapshot } from "../src/model.ts"

test("observed hidden skills stay visible and sort above builtin resources", () => {
  const session: SessionSnapshot = { sessionID: "s", directory: "/work/project", loadedSkills: new Set(["hidden"]), warnings: [],
    metrics: { inputEstimate: undefined, limit: undefined, delta: undefined, turns: [], note: "test" },
  }
  const result = withObservedSkills(demoResources, session)
  expect(result[0]?.name).toBe("hidden")
  expect(result[0]?.state).toBe("Carregada")
  expect(result[0]?.sources).toEqual([])
})

test("host adapter refreshes, isolates session switches and cleans listeners/requests", async () => {
  const handlers = new Set<(event: { details: OpenCodeEvent }) => void>()
  let firstSignal: AbortSignal | null | undefined
  let respondOld: (() => void) | undefined
  let calls = 0
  const client = OpenCode.make({ baseUrl: "http://fixture.invalid", fetch: (async (input, init) => {
    const url = new URL(String(input))
    const location = { directory: "/work/project" }
    if (url.pathname === "/api/session/old/context") {
      firstSignal = init?.signal
      return new Promise<Response>((resolve) => { respondOld = () => resolve(Response.json({ data: [user("u-old"), assistant("a-old", 9000, 1000)] })) })
    }
    if (url.pathname === "/api/session/new/context") {
      calls++
      return Response.json({ data: [user("u-new"), assistant("a-new", 10, 90)] })
    }
    if (url.pathname === "/api/location") return Response.json({ ...location, project: { id: "p", directory: location.directory, canonical: location.directory } })
    if (url.pathname === "/api/config") return Response.json([])
    if (url.pathname.startsWith("/api/session/")) return Response.json({ data: {} })
    return Response.json({ location, data: [] })
  }) as typeof fetch })
  // Only the SDK surface consumed by this component is provided. No real config
  // or network access; cliReader below is also explicitly isolated.
  const context = {
    client, options: {}, location: { directory: "/work/project" },
    theme: { text: { base: "#ffffff", muted: "#aaaaaa" } },
    data: { session: { get: () => undefined }, location: { default: () => ({ directory: "/work/project" }) },
      listen: (callback: (event: { details: OpenCodeEvent }) => void) => { handlers.add(callback); return () => { handlers.delete(callback) } },
    },
  } as unknown as Context
  const [id, setID] = createSignal("old")
  const setup = await testRender(() => <HostInspector context={context} sessionID={id()} revision={() => 0} cliReader={async () => ({ resources: [] })} />, { width: 44, height: 45 })
  const waitUntil = async (predicate: () => boolean) => {
    const deadline = Date.now() + 2000
    while (!predicate()) {
      if (Date.now() > deadline) throw new Error("Host fixture did not settle")
      await new Promise((resolve) => setTimeout(resolve, 1))
      await setup.renderOnce()
    }
  }
  try {
    await waitUntil(() => respondOld !== undefined)
    setID("new")
    await waitUntil(() => setup.captureCharFrame().includes("90% reutilitzat"))
    expect(firstSignal?.aborted).toBe(true)
    respondOld!()
    await setup.renderOnce()
    expect(setup.captureCharFrame()).not.toContain("10.000")
    expect(handlers.size).toBe(1)
    expect(calls).toBe(1)
    // Disposal must remove the listener, not keep polling the server.
  } finally { respondOld?.(); await setup.dispose() }
  expect(handlers.size).toBe(0)
})

test("loaded builtin skills are not reinserted after filtering", () => {
  const session: SessionSnapshot = { sessionID: "s", directory: "/work/project", loadedSkills: new Set(["builtin-skill", "review"]), warnings: [],
    metrics: measure([], []),
  }
  const resources = [...demoResources, { ...demoResources[1]!, id: "skill:builtin-skill", name: "Builtin skill", sources: [{ scope: "builtin" as const, path: "/builtin/skill" }] }]
  const result = withObservedSkills(resources, session)
  expect(result.some((resource) => resource.id === "skill:builtin-skill")).toBe(false)
  expect(result.some((resource) => resource.kind === "plugin" && resource.sources.some((source) => source.scope === "builtin"))).toBe(false)
  expect(result.find((resource) => resource.id === "skill:review")?.state).toBe("Carregada")
})

test("resource picker also omits builtins", async () => {
  let options: { value: { name: string } }[] = []
  const context = { ui: { dialog: { select: async (input: { options: typeof options }) => { options = input.options; return undefined } } } } as unknown as Context
  const client = OpenCode.make({ baseUrl: "http://fixture.invalid" })
  await resourcePicker(context, { client, signal: new AbortController().signal, cliPlugins: [], globalDirectories: [] }, "/work/project", demoResources)
  expect(options.some((option) => option.value.name === "demo")).toBe(false)
  expect(options.some((option) => option.value.name === "review")).toBe(true)
})

test("cache details contain no context window, output or cost section", async () => {
  let renderDialog: (() => unknown) | undefined
  const context = { ui: { dialog: { set: () => {}, show: (render: () => unknown) => { renderDialog = render } } },
    theme: { text: { base: "#ffffff", muted: "#aaaaaa" } }, renderer: { height: 80 },
  } as unknown as Context
  const session: SessionSnapshot = { sessionID: "s", directory: "/work/project", loadedSkills: new Set(), warnings: [],
    metrics: measure([user("u"), assistant("a", 100, 900)], models),
  }
  showCache(context, session, [])
  const setup = await testRender(() => renderDialog!() as ReturnType<typeof HostInspector>, { width: 80, height: 80 })
  try {
    await setup.renderOnce()
    const frame = setup.captureCharFrame()
    expect(frame).toContain("Caché")
    expect(frame).toContain("Reutilització: 90%")
    expect(frame).not.toContain("Entrada estimada")
    expect(frame).not.toContain("Límit del model")
    expect(frame).not.toContain("Cost reportat")
    expect(frame).not.toContain("Sortida visible")
  } finally { await setup.dispose() }
})

test("detail dialog previews skill body without invoking the skill tool", async () => {
  let renderDialog: (() => unknown) | undefined
  let calls = 0
  const context = { ui: { dialog: { set: () => {}, show: (render: () => unknown) => { renderDialog = render } } },
    theme: { text: { base: "#ffffff", muted: "#aaaaaa" } }, renderer: { height: 24 },
  } as unknown as Context
  const client = OpenCode.make({ baseUrl: "http://fixture.invalid", fetch: (async (_input: Parameters<typeof fetch>[0]): Promise<Response> => { calls++; throw new Error("Unexpected network call") }) as typeof fetch })
  inspectResource(context, { client, signal: new AbortController().signal, cliPlugins: [], globalDirectories: [] }, "/work/project", demoResources[1]!)
  expect(renderDialog).toBeDefined()
  // The render callback is a Solid JSX result; using its declared return type
  // preserves the fixture's actual renderer semantics.
  const setup = await testRender(() => renderDialog!() as ReturnType<typeof HostInspector>, { width: 60, height: 30 })
  try {
    await setup.renderOnce()
    expect(setup.captureCharFrame()).toContain("Skill de prova")
    expect(calls).toBe(0)
  } finally { await setup.dispose() }
})
