import { For, Show, createSignal } from "solid-js"
import type { RGBA } from "@opentui/core"
import type { Kind, Metrics, Resource, Turn } from "../model.ts"
import { safeText, visibleResource } from "../model.ts"
import { cacheRatio, inputTotal, percent, tokens } from "../metrics.ts"

export const kindLabels: Record<Kind, string> = { mcp: "MCP", skill: "Skills", plugin: "Plugins", instruction: "Instruccions" }

type Color = string | RGBA
export interface FeedbackColors { success: Color; warning: Color; error: Color }

const scopeMarks = { global: "G", project: "P", builtin: "I", system: "S", inherited: "H", external: "E", unknown: "?" } as const

export function scopeMark(resource: Resource): string {
  const marks = [...new Set(resource.sources.map((source) => scopeMarks[source.scope]))]
  return marks.length > 2 ? "[+]" : `[${marks.join("/") || "?"}]`
}

function statusLabel(resource: Resource): string {
  return resource.state.replace(/ \((?:API)\)$/, "").replace(/ TUI$/, "")
}

function statusColor(resource: Resource, muted: Color, feedback?: FeedbackColors): Color {
  if (resource.state === "Error") return feedback?.error ?? muted
  if (["Pendent", "Cal autenticar"].includes(resource.state)) return feedback?.warning ?? muted
  if (["Connectat", "Carregada", "Actiu (API)", "Actiu TUI"].includes(resource.state)) return feedback?.success ?? muted
  return muted
}

export function cacheTurnDetails(turn: Turn): string {
  const usage = turn.usage
  return [
    `Torn: ${turn.id}`,
    `Entrada del torn (base del percentatge): ${usage ? tokens(inputTotal(usage)) : "N/D"}`,
    `Entrada sense caché: ${tokens(usage?.input)}`,
    `Lectura de caché: ${tokens(usage?.read)}`,
    `Escriptura de caché: ${tokens(usage?.write)}`,
    `Reutilització: ${percent(cacheRatio(usage))}`,
    ...(turn.partial ? ["Segment parcial de l’historial disponible."] : []),
    "",
    "Els tokens de caché continuen ocupant context. N/D no vol dir 0%.",
    "Respostes visibles, no recompte garantit de peticions HTTP ni reintents interns.",
  ].join("\n")
}

export function CacheView(props: { metrics: Metrics | undefined; onDetails: () => void; color: Color; muted: Color }) {
  const lastTurn = () => props.metrics?.turns.at(-1)
  const ratio = () => cacheRatio(lastTurn()?.usage)
  return (
    <box flexDirection="column" flexShrink={0} onMouseUp={(event) => {
      if (event.button === 0) { event.stopPropagation(); props.onDetails() }
    }}>
      <text fg={props.color}><b>Caché</b></text>
      <text fg={props.muted} height={1} wrapMode="none" truncate>{ratio() === undefined ? "No reportada" : `${percent(ratio())} reutilitzat`}</text>
      <Show when={ratio() !== undefined}><text fg={props.muted} height={1} wrapMode="none" truncate>{tokens(lastTurn()?.usage?.read)} tokens recuperats</text></Show>
    </box>
  )
}

export function ResourceSection(props: {
  kind: Kind
  resources: Resource[]
  onInspect: (resource: Resource) => void
  onMore: (resources: Resource[]) => void
  color: Color
  muted: Color
  feedback?: FeedbackColors | undefined
  rowLimit?: number
}) {
  const [collapsed, setCollapsed] = createSignal(false)
  const rows = () => props.resources.filter((resource) => resource.kind === props.kind && visibleResource(resource))
  const visible = () => rows().slice(0, props.rowLimit ?? 5)
  const statusWidth = () => Math.max(0, ...visible().map((resource) => statusLabel(resource).length))
  const scopeWidth = () => Math.max(3, ...visible().map((resource) => scopeMark(resource).length))
  const canCollapse = () => rows().length > 2
  return (
    <Show when={rows().length > 0}>
    <box flexDirection="column" flexShrink={0} paddingTop={1}>
      <box flexDirection="row" columnGap={1} onMouseUp={(event) => {
        if (event.button !== 0 || !canCollapse()) return
        event.stopPropagation(); setCollapsed((value) => !value)
      }}>
        <Show when={canCollapse()}><text fg={props.color} flexShrink={0}>{collapsed() ? "▶" : "▼"}</text></Show>
        <text fg={props.color}><b>{kindLabels[props.kind]}</b><Show when={collapsed()}><span style={{ fg: props.muted }}> ({rows().length})</span></Show></text>
      </box>
      <Show when={!collapsed()}>
          <For each={visible()}>{(resource) => (
            <box flexDirection="row" columnGap={1} minWidth={0} height={1} flexShrink={0} onMouseUp={(event) => {
              if (event.button !== 0) return
              event.stopPropagation()
              props.onInspect(resource)
            }}>
              <text fg={statusColor(resource, props.muted, props.feedback)} flexShrink={0}>•</text>
              <text fg={props.color} height={1} wrapMode="none" truncate flexGrow={1} flexShrink={1} minWidth={0}><b>{resource.id === "plugin:self" ? "Context Inspector" : safeText(resource.name)}</b></text>
              <text fg={props.muted} width={scopeWidth()} flexShrink={0} wrapMode="none">{scopeMark(resource)}</text>
              <text fg={resource.state === "Error" ? statusColor(resource, props.muted, props.feedback) : props.muted} width={statusWidth()} textAlign="right" flexShrink={0} wrapMode="none">{statusLabel(resource)}</text>
            </box>
          )}</For>
          <Show when={rows().length > visible().length}>
            <text fg={props.muted} onMouseUp={(event) => {
              if (event.button === 0) { event.stopPropagation(); props.onMore(rows()) }
            }}>+{rows().length - visible().length} més ›</text>
          </Show>
      </Show>
    </box>
    </Show>
  )
}

export function InspectorView(props: {
  resources: Resource[]
  metrics: Metrics | undefined
  warnings: string[]
  loading: boolean
  onInspect: (resource: Resource) => void
  onMore: (resources: Resource[]) => void
  onMetrics: () => void
  onRefresh: () => void
  color: Color
  muted: Color
  feedback?: FeedbackColors | undefined
}) {
  return (
    <box flexDirection="column" flexShrink={0}>
      <CacheView metrics={props.metrics} onDetails={props.onMetrics} color={props.color} muted={props.muted} />
      <For each={["mcp", "skill", "plugin", "instruction"] as Kind[]}>{(kind) => (
        <ResourceSection kind={kind} resources={props.resources} onInspect={props.onInspect} onMore={props.onMore} color={props.color} muted={props.muted} feedback={props.feedback} />
      )}</For>
      <box flexDirection="column" paddingTop={1}>
        <Show when={props.resources.some(visibleResource)}><text fg={props.muted}>G global · P projecte</text></Show>
        <box flexDirection="row">
          <text fg={props.muted} flexGrow={1} onMouseUp={(event) => {
            if (event.button === 0) { event.stopPropagation(); props.onMetrics() }
          }}>{props.warnings.length ? `${props.warnings.length} ${props.warnings.length === 1 ? "avís" : "avisos"}` : "/inspector"}</text>
          <text fg={props.muted} flexShrink={0} onMouseUp={(event) => {
            if (event.button === 0) { event.stopPropagation(); props.onRefresh() }
          }}>{props.loading ? "Carregant…" : "Actualitzar"}</text>
        </box>
      </box>
    </box>
  )
}
