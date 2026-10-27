import { expect, test } from "bun:test"
import { classify, packageName, pluginMatches, scopeContext, within } from "../src/provenance.ts"
import { scope, doc } from "./fixtures.ts"

test.each([
  ["/work/project/.agents/skills/review/SKILL.md", "project"],
  ["/home/test/.config/opencode/skills/review.md", "global"],
  ["/home/test/.agents/skills/review/SKILL.md", "global"],
  ["/builtin/opencode", "builtin"],
  ["/etc/opencode/opencode.json", "system"],
  ["/work/AGENTS.md", "inherited"],
  ["/work/.opencode/opencode.json", "inherited"],
  ["/work/project-other/AGENTS.md", "external"],
  ["https://example.test/skills/", "external"],
  ["unknown", "unknown"],
] as const)("classifies %s as %s", (file, expected) => expect(classify(file, scope)).toBe(expected))

test("path membership handles sibling prefixes and traversal", () => {
  expect(within("/work/project-other", "/work/project")).toBe(false)
  expect(within("/work/project/../elsewhere", "/work/project")).toBe(false)
  expect(within("/work/project/.agents", "/work/project")).toBe(true)
})

test("infers standard global locations from server entries rather than local HOME", () => {
  const context = scopeContext("/work/project", "/work/project", [doc("/home/remote/.config/opencode/opencode.json", {})])
  expect(classify("/home/remote/.agents/skills/x/SKILL.md", context)).toBe("global")
  expect(classify("/home/local/.agents/skills/x/SKILL.md", context)).toBe("external")
})

test("supports custom XDG config through an explicit server directory", () => {
  const context = scopeContext(scope.directory, scope.projectRoot, [], ["/custom/opencode"])
  expect(classify("/custom/opencode/skills/x.md", context)).toBe("global")
})

test("global user configuration remains global when HOME itself is the project", () => {
  expect(classify("/home/test/.config/opencode/opencode.json", { ...scope, projectRoot: "/home/test", directory: "/home/test" })).toBe("global")
})

test("matches scoped package versions and local file targets", () => {
  expect(packageName("@team/plugin@1.2.3")).toBe("@team/plugin")
  expect(packageName("@team/plugin")).toBe("@team/plugin")
  expect(pluginMatches("@team/plugin@1", "@team/plugin@2", "/work")).toBe(true)
  expect(pluginMatches("./plugin", "/work/plugin", "/work")).toBe(true)
  expect(pluginMatches("file:///work/plugin", "/work/plugin", "/work")).toBe(true)
  expect(pluginMatches("foo", "foobar", "/work")).toBe(false)
})
