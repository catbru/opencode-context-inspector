import { expect, test } from "bun:test"
import type { SessionMessageInfo } from "@opencode/client"
import { cacheRatio, measure, observedSkills } from "../src/metrics.ts"
import { assistant, models, user } from "./fixtures.ts"

test("context uses last input, not the sum of the turn or output tokens", () => {
  const result = measure([user("u"), assistant("a", 100, 900), assistant("b", 100, 1900)], models)
  expect(result.inputEstimate).toBe(2000)
  expect(result.delta).toBe(1000)
  expect(result.turns[0]?.usage?.read).toBe(2800)
  expect(result.turns[0]?.responses).toBe(2)
  expect(result.turns[0]?.cost).toBe(0.02)
  expect(cacheRatio(result.turns[0]?.usage)).toBeCloseTo(2800 / 3000)
})

test("zero normalized cache counters mean unknown, not evidence of 0%", () => {
  const turn = measure([user("u"), assistant("a", 1000)], models).turns[0]
  expect(cacheRatio(turn?.usage)).toBeUndefined()
  expect(cacheRatio(undefined)).toBeUndefined()
})

test("cache writes establish reporting even when there are no hits", () => {
  const turn = measure([user("u"), assistant("a", 100, 0, 900)], models).turns[0]
  expect(cacheRatio(turn?.usage)).toBe(0)
})

test("does not compare across model variants", () => {
  const next = assistant("b", 2000)
  next.model.variant = "high"
  expect(measure([assistant("a", 1000), next], models).delta).toBeUndefined()
})

test("compaction resets the baseline and marks partial turns", () => {
  const compact: SessionMessageInfo = { id: "c", type: "compaction", status: "completed", summary: "test", reason: "manual", time: { created: 2 } }
  const result = measure([user("u"), assistant("a", 1000), compact, assistant("b", 500)], models)
  expect(result.delta).toBeUndefined()
  expect(result.turns[0]?.partial).toBe(true)
  expect(measure([assistant("a", 1000), compact], models).inputEstimate).toBeUndefined()
})

test("empty and incomplete context does not invent usage", () => {
  expect(measure([], models).inputEstimate).toBeUndefined()
  const incomplete = assistant("a", 0)
  delete incomplete.tokens
  expect(measure([incomplete], models).turns[0]?.usage).toBeUndefined()
  expect(measure([incomplete], models).turns[0]?.partial).toBe(true)
})

test("retained old tail after a checkpoint is not treated as new context usage", () => {
  const compact: SessionMessageInfo = { id: "c", type: "compaction", status: "completed", summary: "test", reason: "manual", time: { created: 100 } }
  const result = measure([compact, user("u"), assistant("old", 9000)], models)
  expect(result.inputEstimate).toBeUndefined()
  expect(result.turns[0]?.usage?.input).toBe(9000)
})

test("counts visible tool calls but not failed skill calls as loaded", () => {
  const message = assistant("a", 100)
  message.content.push({ type: "tool", id: "t", name: "skill", time: { created: 2 }, state: {
    status: "completed", input: { id: "review" }, content: [{ type: "text", text: "skill body" }],
  } })
  expect(measure([user("u"), message], models).turns[0]?.tools).toBe(1)
  expect([...observedSkills([message])]).toEqual(["review"])
  message.content = []
  expect([...observedSkills([message])]).toEqual([])
})

test("skills before a completed compaction are not claimed as currently observed", () => {
  const attached: SessionMessageInfo = { id: "s", type: "skill", name: "review", skill: "review", text: "body", time: { created: 1 } }
  const compact: SessionMessageInfo = { id: "c", type: "compaction", status: "completed", summary: "test", reason: "manual", time: { created: 2 } }
  expect(observedSkills([attached, compact]).size).toBe(0)
  expect(observedSkills([compact, attached]).has("review")).toBe(true)
})

test("invalid token data and missing prices remain unknown", () => {
  const bad = assistant("bad", Number.NaN)
  expect(measure([bad], models).inputEstimate).toBeUndefined()
  const noPrice = assistant("n", 100)
  delete noPrice.cost
  expect(measure([noPrice], models).turns[0]?.cost).toBeUndefined()
})
