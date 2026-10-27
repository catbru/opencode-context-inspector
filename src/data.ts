import { homedir } from "node:os"
import path from "node:path"
import type { ConfigEntry, OpenCodeClient } from "@opencode/client"
import type { Catalog, Resource, ScopeContext, SessionSnapshot } from "./model.ts"
import { safeText } from "./model.ts"
import { agentResource, inventory, localPluginResources } from "./inventory.ts"
import { measure, observedSkills } from "./metrics.ts"
import { scopeContext, within } from "./provenance.ts"

export interface Reader {
  client: OpenCodeClient
  signal: AbortSignal
  globalDirectories: string[]
  // Local CLI config is independent of remote server configuration.
  cliPlugins: Resource[]
}

async function attempt<T>(task: Promise<T>, fallback: T, warnings: string[], label: string): Promise<T> {
  try { return await task } catch {
    // API errors can contain commands, environment values or auth headers.
    warnings.push(`${label}: no disponible`)
    return fallback
  }
}

export async function readCliPlugins(): Promise<{ resources: Resource[]; warning?: string }> {
  const directory = process.env.XDG_CONFIG_HOME ? path.join(process.env.XDG_CONFIG_HOME, "opencode") : path.join(homedir(), ".config/opencode")
  const file = path.join(directory, "cli.json")
  const inline = process.env.OPENCODE_CLI_CONFIG_CONTENT
  const resources: Resource[] = []
  try {
    const disk = Bun.file(file)
    let targets: string[] = []
    let origin = file
    const extract = (value: unknown): string[] => {
      if (typeof value !== "object" || value === null || !("plugins" in value) || !Array.isArray(value.plugins)) return []
      return value.plugins.flatMap((item: unknown) => typeof item === "string" ? [item]
        : typeof item === "object" && item !== null && "package" in item && typeof item.package === "string" ? [item.package] : [])
    }
    if (await disk.exists()) {
      if (disk.size > 256_000) return { resources, warning: "cli.json massa gran: omès" }
      targets = extract(JSON.parse(await disk.text()))
    }
    if (inline) {
      const parsed: unknown = JSON.parse(inline)
      if (typeof parsed === "object" && parsed !== null && "plugins" in parsed) {
        targets = extract(parsed)
        origin = "OPENCODE_CLI_CONFIG_CONTENT (client local)"
      }
    }
    resources.push(...localPluginResources(targets, origin))
    return { resources }
  } catch { return { resources, warning: "Configuració TUI local no llegible (només JSON): inventari parcial" } }
}

async function discoverAgents(reader: Reader, context: ScopeContext): Promise<Resource[]> {
  const directories = new Set<string>(context.globalDirectories.filter((directory) => path.basename(directory) === "opencode"))
  let current = context.directory
  for (let depth = 0; depth < 32 && within(current, context.projectRoot); depth++) {
    directories.add(current)
    if (current === context.projectRoot || path.dirname(current) === current) break
    current = path.dirname(current)
  }
  const resources = await Promise.all([...directories].map(async (directory) => {
    try {
      const files = await reader.client.file.list({ location: { directory: context.directory }, path: directory }, { signal: reader.signal })
      if (!files.data.some((file) => file.type === "file" && path.basename(file.path) === "AGENTS.md")) return []
      return [agentResource(path.join(directory, "AGENTS.md"), context)]
    } catch { return [] } // Missing/inaccessible is not evidence of a loaded source.
  }))
  return resources.flat()
}

export async function loadCatalog(reader: Reader, directory: string): Promise<Catalog> {
  const warnings: string[] = []
  const location = { directory }
  const options = { signal: AbortSignal.any([reader.signal, AbortSignal.timeout(10_000)]) }
  const [entries, skills, servers, plugins, info] = await Promise.all([
    attempt(reader.client.config.get({ location }, options), [] as ConfigEntry[], warnings, "Fonts de configuració"),
    attempt(reader.client.skill.list({ location }, options), { data: [], location }, warnings, "Skills"),
    attempt(reader.client.mcp.list({ location }, options), { data: [], location }, warnings, "MCPs"),
    attempt(reader.client.plugin.list({ location }, options), { data: [], location }, warnings, "Plugins"),
    attempt(reader.client.location.get({ location }, options), undefined, warnings, "Projecte"),
  ])
  const context = scopeContext(directory, info?.project.directory ?? directory, entries, reader.globalDirectories)
  let resources = inventory({ entries, skills: skills.data, servers: servers.data, plugins: plugins.data, context })
  resources.push(...await discoverAgents({ ...reader, signal: options.signal }, context), ...reader.cliPlugins)
  // This TUI part is certainly executing. Do not make that assumption for any
  // other client plugin simply because it occurs in cli.json.
  const own = resources.filter((resource) => resource.kind === "plugin" && resource.name === "opencode-context-inspector")
  resources = resources.filter((resource) => !own.includes(resource))
  resources.push({ id: "plugin:self", kind: "plugin", name: "opencode-context-inspector", state: "Actiu TUI",
    sources: own.flatMap((resource) => resource.sources), description: "Aquesta part TUI s’està executant. Les fonts només apareixen si se’n pot associar una declaració; el context del host no exposa directament la configuració de càrrega TUI.",
  })
  warnings.push("Instruccions: descoberta parcial; subdirectoris no explorats i fonts no accessibles poden no aparèixer.")
  return { directory, resources, warnings }
}

export async function loadSession(reader: Reader, sessionID: string, directory: string): Promise<SessionSnapshot> {
  const warnings: string[] = []
  const options = { signal: AbortSignal.any([reader.signal, AbortSignal.timeout(10_000)]) }
  const [messages, session] = await Promise.all([
    attempt(reader.client.session.context({ sessionID }, options), [], warnings, "Context de sessió"),
    attempt(reader.client.session.get({ sessionID }, options), undefined, warnings, "Sessió"),
  ])
  // session.context is the host's effective view and already applies staged
  // reverts. Applying the boundary again would incorrectly empty that view.
  const metrics = measure(messages, [])
  if (session?.revert) metrics.note += " Vista amb reversió aplicada pel host."
  metrics.note += " Torn = segment visible des d’un missatge d’usuari; no inclou títols, reintents ocults ni subagents."
  return { sessionID, directory, metrics, loadedSkills: observedSkills(messages), warnings }
}

export async function readPreview(reader: Reader, resource: Resource, directory: string): Promise<string> {
  if (resource.preview !== undefined) return resource.preview
  const target = resource.previewPath
  // No generic file browser, config preview, glob expansion or HTTP fetching.
  if (!target || !path.isAbsolute(target) || !/\.md$/i.test(target) || target.includes("\0")) return "No hi ha previsualització disponible."
  try {
    const data = await reader.client.file.read({ location: { directory }, path: target }, { signal: AbortSignal.any([reader.signal, AbortSignal.timeout(10_000)]) })
    if (data.byteLength > 192_000) return "Fitxer massa gran per previsualitzar (màxim 192 kB)."
    return safeText(new TextDecoder().decode(data))
  } catch { return "Contingut no accessible a través del servidor. No s’ha llegit cap fitxer del client com a alternativa." }
}
