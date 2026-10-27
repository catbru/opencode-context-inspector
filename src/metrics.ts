import type { ModelInfo, SessionMessageAssistant, SessionMessageInfo } from "@opencode/client"
import type { Metrics, Turn, Usage } from "./model.ts"

export function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
}

function usage(message: SessionMessageAssistant): Usage | undefined {
  const tokens = message.tokens
  if (!tokens || ![tokens.input, tokens.output, tokens.reasoning, tokens.cache.read, tokens.cache.write].every(finite)) return undefined
  return { input: tokens.input, output: tokens.output, reasoning: tokens.reasoning, read: tokens.cache.read, write: tokens.cache.write }
}

export function inputTotal(value: Usage): number {
  return value.input + value.read + value.write
}

export function cacheRatio(value: Usage | undefined): number | undefined {
  // SDK 2.2 normalizes missing provider cache counters to zero. A zero in both
  // counters cannot establish whether caching was supported/reported at all.
  if (!value || value.read + value.write === 0 || inputTotal(value) === 0) return undefined
  return value.read / inputTotal(value)
}

export function measure(messages: readonly SessionMessageInfo[], models: readonly Pick<ModelInfo, "id" | "providerID" | "limit">[]): Metrics {
  const turns: Turn[] = []
  let current: Turn | undefined
  let previous: { input: number; model: string } | undefined
  let latest: { input: number; model: string; limit: number | undefined; delta: number | undefined } | undefined
  let epochTime = 0
  let note = "Entrada estimada de l’última resposta; no és el context exacte ni el consum acumulat."

  for (const message of messages) {
    if (message.type === "user") {
      current = { id: message.id, created: message.time.created, responses: 0, tools: 0, usage: undefined, cost: undefined, partial: false }
      turns.push(current)
    }
    if (message.type === "compaction" && message.status === "completed") {
      epochTime = Math.max(epochTime, message.time.created)
      previous = undefined
      latest = undefined
      note = "Context compactat: l’increment es reinicia. El cost auxiliar de compactació no s’inclou als torns."
      if (current) current.partial = true
    }
    if (message.type === "model-switched" || message.type === "location-switched") {
      epochTime = Math.max(epochTime, message.time.created)
      previous = undefined
      latest = undefined
    }
    if (message.type !== "assistant") continue
    // An active-context window can start halfway through a turn.
    if (!current) {
      current = { id: "segment", created: message.time.created, responses: 0, tools: 0, usage: undefined, cost: undefined, partial: true }
      turns.push(current)
    }
    current.tools += message.content.filter((part) => part.type === "tool").length
    const value = usage(message)
    if (!value) { current.partial = true; previous = undefined; continue }
    current.responses++
    if (!current.usage) current.usage = { input: 0, output: 0, reasoning: 0, read: 0, write: 0 }
    for (const key of Object.keys(current.usage) as (keyof Usage)[]) current.usage[key] += value[key]
    if (finite(message.cost)) current.cost = (current.cost ?? 0) + message.cost
    else current.partial = true

    // A compacted effective view can retain old tail messages after its
    // checkpoint. Their billed usage is history, not a post-compaction sample.
    if (message.time.created < epochTime) continue

    const model = `${message.model.providerID}/${message.model.id}/${message.model.variant ?? ""}`
    const match = models.find((item) => item.providerID === message.model.providerID && item.id === message.model.id)
    const input = inputTotal(value)
    if (input === 0) continue
    latest = { input, model, limit: match?.limit.context, delta: previous?.model === model ? input - previous.input : undefined }
    previous = { input, model }
  }
  return {
    inputEstimate: latest?.input,
    limit: latest?.limit,
    delta: latest?.delta,
    turns: turns.slice(-10), note,
  }
}

export function observedSkills(messages: readonly SessionMessageInfo[]): Set<string> {
  const result = new Set<string>()
  for (const message of messages) {
    if (message.type === "compaction" && message.status === "completed") result.clear()
    if (message.type === "skill") result.add(message.skill)
    if (message.type === "user") for (const skill of message.skills ?? []) result.add(skill.id)
    if (message.type !== "assistant") continue
    for (const part of message.content) {
      if (part.type !== "tool" || part.name !== "skill" || part.state.status !== "completed") continue
      const id = part.state.input.id
      if (typeof id === "string") result.add(id)
    }
  }
  return result
}

export function tokens(value: number | undefined): string {
  return value === undefined ? "N/D" : new Intl.NumberFormat("ca", { maximumFractionDigits: 0 }).format(value)
}

export function percent(value: number | undefined): string {
  return value === undefined ? "N/D" : `${(value * 100).toFixed(0)}%`
}
