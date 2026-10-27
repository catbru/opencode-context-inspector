export type Scope = "global" | "project" | "builtin" | "system" | "inherited" | "external" | "unknown"
export type Kind = "mcp" | "skill" | "plugin" | "instruction"

export interface Source {
  scope: Scope
  path: string
}

export interface Resource {
  id: string
  kind: Kind
  name: string
  state: string
  sources: Source[]
  description: string
  // Only skill/instruction bodies, never complete config documents or errors.
  preview?: string
  previewPath?: string
}

export interface ScopeContext {
  directory: string
  projectRoot: string
  globalDirectories: string[]
}

export interface Catalog {
  directory: string
  resources: Resource[]
  warnings: string[]
}

export interface Usage {
  input: number
  output: number
  reasoning: number
  read: number
  write: number
}

export interface Turn {
  id: string
  created: number
  responses: number
  tools: number
  usage: Usage | undefined
  cost: number | undefined
  partial: boolean
}

export interface Metrics {
  inputEstimate: number | undefined
  limit: number | undefined
  delta: number | undefined
  turns: Turn[]
  note: string
}

export interface SessionSnapshot {
  sessionID: string
  directory: string
  metrics: Metrics
  loadedSkills: Set<string>
  warnings: string[]
}

export const scopeLabels: Record<Scope, string> = {
  global: "Global", project: "Projecte", builtin: "Integrat", system: "Sistema",
  inherited: "Heretat", external: "Extern", unknown: "Origen ?",
}

export function sourceLabel(sources: Source[]): string {
  return [...new Set(sources.map((source) => scopeLabels[source.scope]))].join(" + ") || "Origen ?"
}

export function visibleResource(resource: Resource): boolean {
  return resource.sources.length === 0 || !resource.sources.every((source) => source.scope === "builtin")
}

export function sortResources(resources: Resource[]): Resource[] {
  const rank: Record<Scope, number> = { project: 0, global: 1, inherited: 2, system: 3, external: 4, builtin: 5, unknown: 6 }
  const priority = (resource: Resource) => resource.state === "Carregada" || resource.id === "plugin:self" ? -1
    : Math.min(...resource.sources.map((item) => rank[item.scope]), 6)
  return resources.slice().sort((a, b) => priority(a) - priority(b) || a.name.localeCompare(b.name))
}

export function safeText(value: string): string {
  // Terminal escape/control characters must never be interpreted as UI commands.
  return value.replace(/\x1b\][^\x07]*(?:\x07|\x1b\\)/g, "")
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "")
    .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "")
}

export function safeSource(value: string): string {
  if (/^https?:\/\//.test(value)) {
    try {
      const url = new URL(value)
      return `${url.origin}${url.pathname}` // no userinfo, query parameters or fragment
    } catch { return "URL no vàlida" }
  }
  return safeText(value)
}

export function previewText(value: string): string {
  return safeText(value)
    .replace(/\b(?:gh[pousr]_[\w]{20,}|github_pat_[\w]{20,}|sk-[\w-]{20,})\b/g, "[secret ocult]")
    .replace(/((?:api[_-]?key|access[_-]?token|password|client[_-]?secret|authorization)\s*[=:]\s*)[^\n]+/gi, "$1[ocult]")
    .slice(0, 48_000)
}
