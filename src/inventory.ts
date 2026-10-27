import path from "node:path"
import type { ConfigEntry, McpServer, PluginInfo, SkillInfo } from "@opencode/client"
import type { Resource, ScopeContext, Source } from "./model.ts"
import { safeSource, safeText } from "./model.ts"
import { classify, pluginMatches, resolveTarget, source, uniqueSources, within } from "./provenance.ts"

export function inventory(input: {
  entries: ConfigEntry[]
  skills: SkillInfo[]
  servers: McpServer[]
  plugins: PluginInfo[]
  context: ScopeContext
}): Resource[] {
  const { entries, skills, servers, plugins, context } = input
  const documents = entries.filter((entry) => entry.type === "document")
  const resources: Resource[] = []

  for (const skill of skills) {
    let sources = [source(skill.path, context)]
    if (sources[0]?.scope === "external") {
      // Explicit local sources may live outside the project. Their declaring
      // config determines the scope, not the location of the shared directory.
      const declarations = documents.flatMap((entry) => (entry.info.skills ?? []).flatMap((target) => {
        if (/^https?:/.test(target) || target.startsWith("~/")) return []
        const resolved = path.isAbsolute(target) ? target : path.resolve(context.directory, target)
        return within(skill.path, resolved) ? [source(entry.path, context)] : []
      }))
      if (declarations.length) sources = declarations
    }
    resources.push({
      id: `skill:${skill.id}`, kind: "skill", name: safeText(skill.name || skill.id),
      state: skill.autoinvoke === false ? "Manual" : "Disponible",
      sources: uniqueSources(sources),
      description: safeText(skill.description ?? "Sense descripció"),
      preview: skill.content,
    })
  }

  const serverNames = new Set([...servers.map((server) => server.name), ...documents.flatMap((entry) => Object.keys(entry.info.mcp?.servers ?? {}))])
  for (const name of serverNames) {
    const server = servers.find((item) => item.name === name)
    const sources = documents.filter((entry) => Object.hasOwn(entry.info.mcp?.servers ?? {}, name)).map((entry) => source(entry.path, context))
    const states = { connected: "Connectat", pending: "Pendent", disabled: "Desactivat", failed: "Error", needs_auth: "Cal autenticar" }
    resources.push({ id: `mcp:${name}`, kind: "mcp", name: safeText(name),
      state: server ? states[server.status.status] : "Configurat",
      sources: uniqueSources(sources),
      description: "Estat del servidor reportat per OpenCode. Les fonts indiquen documents que hi contribueixen, no una còpia de la configuració ni les credencials.",
    })
  }

  const declared: { target: string; source: Source; base: string }[] = documents.flatMap((entry) => (entry.info.plugins ?? []).flatMap((value) => {
    const target = typeof value === "string" ? value : value.package
    if (target.startsWith("-") || target === "*") return []
    return [{ target, source: source(entry.path, context), base: entry.path ? path.dirname(entry.path) : context.directory }]
  }))
  const matched = new Set<number>()
  for (const [index, plugin] of plugins.entries()) {
    const origin = plugin.source
    const target = origin.type === "local" ? origin.path : origin.type === "package" ? origin.target : plugin.id ?? origin.type
    const contributors = declared.flatMap((entry, i) => {
      if (!pluginMatches(entry.target, target, entry.base)) return []
      matched.add(i)
      return [entry.source]
    })
    const sources = origin.type === "builtin" ? [{ scope: "builtin" as const, path: "OpenCode" }]
      : contributors.length ? uniqueSources(contributors) : origin.type === "local" ? [source(origin.path, context)] : []
    const features = Object.keys(plugin.features).join(", ") || "No exposades"
    const version = origin.type === "package" && origin.version ? `\nVersió: ${safeText(origin.version)}` : ""
    resources.push({ id: `plugin:${index}:${safeSource(target)}`, kind: "plugin", name: safeSource(plugin.id ?? target),
      state: plugin.state.status === "active" ? "Actiu (API)" : "Error",
      sources, description: `Parts declarades: ${features}${version}\nFont: ${safeSource(target)}\nL’estat és el del registre del servidor; no confirma per separat la càrrega de cada part TUI.`,
    })
  }
  for (const [index, entry] of declared.entries()) {
    if (matched.has(index)) continue
    resources.push({ id: `plugin:configured:${index}`, kind: "plugin", name: safeSource(entry.target), state: "Configurat",
      sources: [entry.source], description: "Declarat en configuració però no confirmat pel registre de plugins del servidor.",
    })
  }

  for (const entry of documents) {
    for (const target of entry.info.instructions ?? []) {
      // Preserve patterns as declarations. Never claim a glob was loaded or
      // resolve it against the config file (instructions resolve at workspace).
      const absolute = path.isAbsolute(target) ? target : undefined
      resources.push({ id: `instruction:${entry.path ?? "inline"}:${safeSource(target)}`, kind: "instruction", name: safeSource(target),
        state: "Configurada", sources: [source(entry.path, context)],
        description: "Font declarada a instructions. La presència a la configuració no confirma la càrrega a la conversa. Els patrons poden correspondre a diversos fitxers.",
        ...(absolute && /\.md$/i.test(absolute) ? { previewPath: absolute } : {}),
      })
    }
  }
  return resources
}

export function agentResource(file: string, context: ScopeContext): Resource {
  return { id: `instruction:file:${file}`, kind: "instruction", name: "AGENTS.md", state: "Detectada",
    sources: [{ scope: classify(file, context), path: file }], previewPath: file,
    description: "Fitxer detectat al servidor. No confirma si la versió actual del text ja s’ha incorporat a aquesta sessió.",
  }
}

export function localPluginResources(targets: string[], configPath: string): Resource[] {
  return targets.filter((target) => target !== "*" && !target.startsWith("-")).map((target, index) => ({
    id: `plugin:cli:${index}`, kind: "plugin", name: safeSource(path.isAbsolute(resolveTarget(target, path.dirname(configPath))) ? path.basename(resolveTarget(target, path.dirname(configPath))) : target), state: "Configurat TUI",
    sources: [{ scope: "global", path: configPath }],
    description: `Declaració del client de terminal local (també en connectar a un servidor remot). Càrrega no confirmada.\nFont: ${safeSource(resolveTarget(target, path.dirname(configPath)))}`,
  }))
}
