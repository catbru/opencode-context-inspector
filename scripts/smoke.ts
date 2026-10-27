import { OpenCode } from "@opencode/client"
import { Service } from "@opencode/client/service"
import { loadCatalog, loadSession, readCliPlugins } from "../src/data.ts"
import { cacheRatio } from "../src/metrics.ts"

// Explicit diagnostic, never run by tests/check. It only discovers an existing
// service and sends read requests; it never starts/restarts one or invokes a model.
const endpoint = await Service.discover({ version: "2.2.0" })
if (!endpoint) throw new Error("No hi ha cap servei OpenCode 2.2.0 actiu; no se n’ha iniciat cap.")
const client = OpenCode.make({ baseUrl: endpoint.url, headers: Service.headers({ url: endpoint.url, ...endpoint.auth ? { auth: endpoint.auth } : {} }) })
const cli = await readCliPlugins()
const reader = { client, signal: AbortSignal.timeout(15_000), cliPlugins: cli.resources, globalDirectories: [] }
const directory = process.cwd()
const catalog = await loadCatalog(reader, directory)
const sessionID = process.argv[2]
const session = sessionID ? await loadSession(reader, sessionID, directory) : undefined
console.log(JSON.stringify({
  // Only aggregate diagnostics: no config bodies, paths, skill text, messages,
  // headers, endpoint password or raw provider errors.
  resources: Object.fromEntries(["mcp", "skill", "plugin", "instruction"].map((kind) => [kind, catalog.resources.filter((item) => item.kind === kind).length])),
  scopes: [...new Set(catalog.resources.flatMap((item) => item.sources.map((source) => source.scope)))],
  warnings: [...catalog.warnings, ...session?.warnings ?? [], ...cli.warning ? [cli.warning] : []],
  ...(session ? { metrics: {
    cacheRatio: cacheRatio(session.metrics.turns.at(-1)?.usage),
    cacheRead: session.metrics.turns.at(-1)?.usage?.read,
    cacheWrite: session.metrics.turns.at(-1)?.usage?.write,
    visibleTurns: session.metrics.turns.length, loadedSkills: session.loadedSkills.size,
  } } : {}),
}, null, 2))
