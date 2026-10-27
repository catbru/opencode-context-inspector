import assert from "node:assert/strict"
import { Host } from "@opencode/plugin/host"
import type { Plugin } from "@opencode/plugin/tui"
import type { Context } from "@opencode/plugin/tui/context"

const entries = Host.resolve({ directory: process.cwd() })
const entry = entries.tui
assert.ok(entry, "The package must expose a TUI entrypoint")
assert.ok(entry.endsWith("/dist/tui.js"), "The published ./tui export must resolve to the built bundle")
assert.equal(entries.server, undefined, "This package must remain TUI-only")
const module = await Host.load(entry) as { default: Plugin.Definition }
assert.equal(module.default.id, "opencode-context-inspector")

let listeners = 0
let slots = 0
let commands = 0
// Exercises the actual built entrypoint and lifecycle through the official
// loader, but deliberately does not render/fetch or access real configuration.
const fixture = {
  data: { listen: () => { listeners++; return () => { listeners-- } } },
  ui: { slot: () => { slots++; return () => { slots-- } } },
  keymap: { layer: (factory: () => { commands: unknown[] }) => { commands += factory().commands.length } },
} as unknown as Context
const cleanup = await module.default.setup(fixture)
assert.equal(slots, 1)
assert.equal(listeners, 1)
assert.equal(commands, 1)
assert.equal(typeof cleanup, "function")
await cleanup!()
assert.equal(slots, 0)
assert.equal(listeners, 0)
console.log("Official loader: ./tui resolves; built plugin setup and cleanup pass (no service/model calls).")
