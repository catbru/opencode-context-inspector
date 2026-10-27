import solidPlugin from "@opentui/solid/bun-plugin"

const result = await Bun.build({
  entrypoints: ["./src/tui.tsx"],
  outdir: "./dist",
  target: "bun",
  format: "esm",
  sourcemap: "external",
  // The host must supply these: bundling a second renderer/reactive runtime
  // would make the plugin incompatible with OpenCode's own instances.
  external: ["@opencode/*", "@opentui/*", "solid-js", "solid-js/*"],
  plugins: [solidPlugin],
})

if (!result.success) {
  throw new AggregateError(result.logs, "Could not build the TUI plugin")
}

for (const output of result.outputs) {
  console.log(output.path)
}
