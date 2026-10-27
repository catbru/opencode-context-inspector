import { expect, test } from "bun:test"
import { testRender } from "@opentui/solid"
import { TextAttributes } from "@opentui/core"
import { InspectorView, ResourceSection, scopeMark } from "../src/components/inspector.tsx"
import { measure } from "../src/metrics.ts"
import { assistant, demoResources, models, user } from "./fixtures.ts"
import { demoCatalog, demoMetrics } from "../dev/demo.ts"

test("origin badges stay bounded while retaining mixed scope in details", () => {
  const resource = demoResources[0]!
  expect(scopeMark({ ...resource, sources: [] })).toBe("[?]")
  expect(scopeMark({ ...resource, sources: [{ scope: "global", path: "g" }, { scope: "project", path: "p" }] })).toBe("[G/P]")
  expect(scopeMark({ ...resource, sources: [{ scope: "global", path: "g" }, { scope: "project", path: "p" }, { scope: "system", path: "s" }] })).toBe("[+]")
})

test.each([24, 44])("renders real inspector, origins and unknown metrics at %i columns", async (width) => {
  const setup = await testRender(() => <InspectorView resources={demoResources} metrics={undefined} warnings={[]} loading={false}
    color="#ffffff" muted="#aaaaaa" onInspect={() => {}} onMore={() => {}} onMetrics={() => {}} onRefresh={() => {}} />, { width, height: 45 })
  try {
    await setup.renderOnce()
    const frame = setup.captureCharFrame()
    expect(frame).toContain("Caché")
    expect(frame).toContain("[G]")
    expect(frame).toContain("[P]")
    expect(frame).not.toContain("Integrats")
    expect(frame).toContain("No reportada")
    expect(frame).not.toContain("0% reutilitzat")
    expect(frame).not.toContain("Context i caché")
  } finally { await setup.dispose() }
})

test("renders only cache proportion and recovered tokens", async () => {
  const metrics = measure([user("u"), assistant("a", 100, 900)], models)
  const setup = await testRender(() => <InspectorView resources={[]} metrics={metrics} warnings={[]} loading={false}
    color="#ffffff" muted="#aaaaaa" onInspect={() => {}} onMore={() => {}} onMetrics={() => {}} onRefresh={() => {}} />, { width: 44, height: 30 })
  try {
    await setup.renderOnce()
    const frame = setup.captureCharFrame()
    expect(frame).toContain("90% reutilitzat")
    expect(frame).toContain("900 tokens recuperats")
    expect(frame).not.toContain("~1.000 tokens")
    expect(frame).not.toContain("1 resposta")
    expect(frame).not.toContain("Cost:")
    expect(frame).not.toContain("Canvi: N/D")
  } finally { await setup.dispose() }
})

test("collapses a section and opens resource details on mouse release", async () => {
  let selected = ""
  const resources = Array.from({ length: 3 }, (_, index) => ({ ...demoResources[1]!, id: `s${index}`, name: `review-${index}` }))
  const setup = await testRender(() => <ResourceSection kind="skill" resources={resources} color="#ffffff" muted="#aaaaaa"
    onInspect={(resource) => { selected = resource.name }} onMore={() => {}} />, { width: 44, height: 10 })
  try {
    await setup.renderOnce()
    const lines = setup.captureCharFrame().split("\n")
    await setup.mockMouse.click(3, lines.findIndex((line) => line.includes("review-0")))
    expect(selected).toBe("review-0")
    await setup.mockMouse.click(2, lines.findIndex((line) => line.includes("Skills")))
    await setup.renderOnce()
    expect(setup.captureCharFrame()).not.toContain("review")
    expect(setup.captureCharFrame()).toContain("Skills (3)")
  } finally { await setup.dispose() }
})

test("row cap keeps more resources accessible in the picker", async () => {
  let count = 0
  const resources = Array.from({ length: 8 }, (_, index) => ({ ...demoResources[1]!, id: `s${index}`, name: `skill-${index}` }))
  const setup = await testRender(() => <ResourceSection kind="skill" resources={resources} color="#ffffff" muted="#aaaaaa"
    onInspect={() => {}} onMore={(items) => { count = items.length }} />, { width: 44, height: 20 })
  try {
    await setup.renderOnce()
    const frame = setup.captureCharFrame()
    expect(frame).not.toContain("skill-5")
    const row = frame.split("\n").findIndex((line) => line.includes("+3 més"))
    expect(row).toBeGreaterThan(0)
    await setup.mockMouse.click(2, row)
    expect(count).toBe(8)
  } finally { await setup.dispose() }
})

test("MCP rows follow native one-line layout with right-aligned status and origin", async () => {
  const resources = [demoResources[0]!, { ...demoResources[0]!, id: "mcp:memory", name: "memory", state: "Pendent" }]
  const setup = await testRender(() => <ResourceSection kind="mcp" resources={resources} color="#ffffff" muted="#aaaaaa"
    feedback={{ success: "#00ff00", warning: "#ffff00", error: "#ff0000" }} onInspect={() => {}} onMore={() => {}} />, { width: 44, height: 10 })
  try {
    await setup.renderOnce()
    const lines = setup.captureCharFrame().split("\n")
    const connected = lines.find((line) => line.includes("docs"))!
    const pending = lines.find((line) => line.includes("memory"))!
    expect(connected).toContain("• docs")
    expect(connected).toContain("[G]")
    expect(connected.trimEnd()).toEndWith("Connectat")
    expect(pending.trimEnd()).toEndWith("Pendent")
    expect(connected.trimEnd().length).toBe(pending.trimEnd().length)
    expect(lines.find((line) => line.includes("MCP"))).not.toContain("▼")
    expect(lines.filter((line) => line.trim()).length).toBe(3)
    const spans = setup.captureSpans().lines
    const connectedSpans = spans.find((line) => line.spans.some((span) => span.text.includes("docs")))!.spans
    expect(connectedSpans.find((span) => span.text.includes("docs"))!.attributes & TextAttributes.BOLD).toBe(TextAttributes.BOLD)
    expect(connectedSpans.find((span) => span.text.includes("•"))!.fg.toInts()).toEqual([0, 255, 0, 255])
  } finally { await setup.dispose() }
})

test("builtin plugins are hidden entirely, including failed ones", async () => {
  let selected = 0
  const builtins = Array.from({ length: 90 }, (_, index) => ({ ...demoResources[2]!, id: `b${index}`, name: `builtin-${index}` }))
  const resources = [...builtins, { ...demoResources[2]!, id: "broken", name: "broken", state: "Error" }]
  const setup = await testRender(() => <ResourceSection kind="plugin" resources={resources} color="#ffffff" muted="#aaaaaa"
    onInspect={() => {}} onMore={(items) => { selected = items.length }} />, { width: 44, height: 12 })
  try {
    await setup.renderOnce()
    const frame = setup.captureCharFrame()
    expect(frame).not.toContain("Integrats")
    expect(frame).not.toContain("builtin-0")
    expect(frame).not.toContain("broken")
    expect(frame).not.toContain("Error")
    expect(frame).not.toContain("Plugins")
    expect(selected).toBe(0)
  } finally { await setup.dispose() }
})

test("compact metrics remain clickable without an extra details link", async () => {
  let opened = 0
  const setup = await testRender(() => <InspectorView resources={[]} metrics={undefined} warnings={[]} loading={false}
    color="#ffffff" muted="#aaaaaa" onInspect={() => {}} onMore={() => {}} onMetrics={() => { opened++ }} onRefresh={() => {}} />, { width: 44, height: 12 })
  try {
    await setup.renderOnce()
    await setup.mockMouse.click(3, 1)
    expect(opened).toBe(1)
    expect(setup.captureCharFrame()).not.toContain("Veure mètriques")
    expect(setup.captureCharFrame()).not.toContain("Últim torn visible")
  } finally { await setup.dispose() }
})

test("realistic catalog fits a compact sidebar without listing 90 builtins", async () => {
  const setup = await testRender(() => <InspectorView resources={demoCatalog} metrics={demoMetrics} warnings={["Demo"]} loading={false}
    color="#ffffff" muted="#aaaaaa" onInspect={() => {}} onMore={() => {}} onMetrics={() => {}} onRefresh={() => {}} />, { width: 44, height: 40 })
  try {
    await setup.renderOnce()
    const lines = setup.captureCharFrame().split("\n")
    expect(lines.findIndex((line) => line.includes("Actualitzar"))).toBeLessThan(32)
    expect(lines.some((line) => line.includes("Integrats"))).toBe(false)
    expect(lines.some((line) => line.includes("24% reutilitzat"))).toBe(true)
    expect(lines.some((line) => line.includes("builtin-0"))).toBe(false)
    expect(lines.some((line) => line.includes("[I]"))).toBe(false)
    expect(lines.some((line) => line.includes("Browser"))).toBe(false)
  } finally { await setup.dispose() }
})

test.each(["mcp", "skill", "plugin", "instruction"] as const)("builtin %s resources do not appear in any section", async (kind) => {
  const resource = { ...demoResources[2]!, kind, name: "Must stay hidden" }
  const setup = await testRender(() => <ResourceSection kind={kind} resources={[resource]} color="#ffffff" muted="#aaaaaa"
    onInspect={() => { throw new Error("Must not be clickable") }} onMore={() => { throw new Error("Must not be listed") }} />, { width: 44, height: 8 })
  try {
    await setup.renderOnce()
    expect(setup.captureCharFrame().trim()).toBe("")
  } finally { await setup.dispose() }
})
