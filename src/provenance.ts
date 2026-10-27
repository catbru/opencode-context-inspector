import path from "node:path"
import { fileURLToPath } from "node:url"
import type { ConfigEntry } from "@opencode/client"
import type { Scope, ScopeContext, Source } from "./model.ts"
import { safeSource } from "./model.ts"

export function within(candidate: string, directory: string): boolean {
  const relative = path.relative(path.resolve(directory), path.resolve(candidate))
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative))
}

export function classify(value: string, context: ScopeContext): Scope {
  if (value === "/builtin" || value.startsWith("/builtin/")) return "builtin"
  if (/^https?:\/\//.test(value)) return "external"
  if (!path.isAbsolute(value)) return "unknown"
  if (within(value, "/etc/opencode")) return "system"
  if (context.globalDirectories.some((directory) => within(value, directory))) return "global"
  // A project's .agents directory must not be mistaken for the user's .agents.
  if (within(value, context.projectRoot)) return "project"
  if (within(context.directory, path.dirname(value))) return "inherited"
  const marker = value.match(/^(.*)\/(?:\.opencode|\.agents|\.claude)(?:\/|$)/)
  if (marker?.[1] && within(context.directory, marker[1])) return "inherited"
  return "external"
}

export function scopeContext(directory: string, projectRoot: string, entries: ConfigEntry[], extra: string[] = []): ScopeContext {
  const directories = entries.flatMap((entry) => {
    if (!entry.path) return []
    const candidate = entry.type === "directory" ? entry.path : path.dirname(entry.path)
    return /(?:^|\/)\.config\/opencode$/.test(candidate) ? [candidate] : []
  })
  const homes = directories.map((directory) => path.dirname(path.dirname(directory)))
  return {
    directory, projectRoot,
    globalDirectories: [...new Set([...extra, ...directories, ...homes.flatMap((home) => [path.join(home, ".agents"), path.join(home, ".claude")])])],
  }
}

export function source(value: string | undefined, context: ScopeContext): Source {
  return value ? { path: safeSource(value), scope: classify(value, context) } : { path: "Configuració sense ruta exposada", scope: "unknown" }
}

export function uniqueSources(sources: Source[]): Source[] {
  return sources.filter((item, i) => sources.findIndex((other) => other.scope === item.scope && other.path === item.path) === i)
}

export function resolveTarget(target: string, base: string): string {
  if (target.startsWith("file://")) {
    try { return fileURLToPath(target) } catch { return target }
  }
  return target.startsWith(".") ? path.resolve(base, target) : target
}

export function packageName(target: string): string {
  if (target.startsWith("@")) return target.replace(/@[^/]*$/, "")
  return target.replace(/@[^/]*$/, "")
}

export function pluginMatches(declaration: string, target: string, base: string): boolean {
  const resolved = resolveTarget(declaration, base)
  if (path.isAbsolute(resolved) || path.isAbsolute(target)) return resolved === target
  return packageName(resolved) === packageName(target)
}
