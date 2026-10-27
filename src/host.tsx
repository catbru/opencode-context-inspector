import { createMemo, createResource, onCleanup } from "solid-js"
import type { Accessor } from "solid-js"
import type { Context } from "@opencode/plugin/tui/context"
import type { Resource, SessionSnapshot } from "./model.ts"
import { previewText, safeText, sortResources, sourceLabel, visibleResource } from "./model.ts"
import { loadCatalog, loadSession, readCliPlugins, readPreview } from "./data.ts"
import type { Reader } from "./data.ts"
import { InspectorView, kindLabels, cacheTurnDetails } from "./components/inspector.tsx"

export function globalDirectories(context: Context): string[] {
  const value: unknown = context.options.globalDirectories
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.startsWith("/")) : []
}

function TextDialog(props: { title: string; text: string; context: Context }) {
  return <box flexDirection="column">
    <text fg={props.context.theme.text.base}><b>{safeText(props.title)}</b></text>
    <scrollbox height={Math.max(4, props.context.renderer.height - 10)} focused>
      <text fg={props.context.theme.text.base} wrapMode="word">{props.text}</text>
    </scrollbox>
    <text fg={props.context.theme.text.muted}>Esc · Tancar · Només lectura</text>
  </box>
}

function ResourceDialog(props: { resource: Resource; reader: Reader; directory: string; context: Context }) {
  const abort = new AbortController()
  onCleanup(() => abort.abort())
  const [body] = createResource(() => readPreview({ ...props.reader, signal: abort.signal }, props.resource, props.directory))
  const text = () => [
    `Tipus: ${kindLabels[props.resource.kind]}`,
    `Estat: ${props.resource.state}`,
    `Procedència: ${sourceLabel(props.resource.sources)}`,
    ...props.resource.sources.map((source) => `  ${source.path}`),
    "", props.resource.description, "",
    "Previsualització actual (no equival al text exacte enviat al model):",
    previewText(body() ?? "Carregant…"),
    "", "Es filtren patrons comuns de secrets; no és una garantia d’absència de dades sensibles.",
  ].join("\n")
  return <TextDialog title={props.resource.name} text={text()} context={props.context} />
}

export function inspectResource(context: Context, reader: Reader, directory: string, resource: Resource): void {
  context.ui.dialog.set({ size: "large" })
  context.ui.dialog.show(() => <ResourceDialog context={context} reader={reader} directory={directory} resource={resource} />)
}

export async function resourcePicker(context: Context, reader: Reader, directory: string, resources: Resource[]): Promise<void> {
  const resource = await context.ui.dialog.select({
    title: "Context Inspector · Recursos",
    placeholder: "Cercar recurs…",
    options: resources.filter(visibleResource).map((resource) => ({
      title: resource.name, value: resource, description: `${sourceLabel(resource.sources)} · ${resource.state}`,
      category: kindLabels[resource.kind],
    })),
  })
  if (resource && !reader.signal.aborted) inspectResource(context, reader, directory, resource)
}

export function withObservedSkills(resources: Resource[], session: SessionSnapshot | undefined): Resource[] {
  const result = resources.map((resource) => resource.kind === "skill" && session?.loadedSkills.has(resource.id.slice(6))
    ? { ...resource, state: "Carregada", description: `${resource.description}\nCàrrega/adjunt detectat a la vista de context. No garanteix la presència íntegra després d’una compactació.` } : resource)
  for (const id of session?.loadedSkills ?? []) {
    if (result.some((resource) => resource.id === `skill:${id}`)) continue
    result.push({ id: `skill:${id}`, kind: "skill", name: safeText(id), sources: [], state: "Carregada",
      description: "Càrrega/adjunt observat al context, però la skill no apareix al catàleg actual. Pot haver canviat o estar oculta.",
    })
  }
  return sortResources(result.filter(visibleResource))
}

export function showCache(context: Context, session: SessionSnapshot | undefined, warnings: string[]): void {
  const metrics = session?.metrics
  context.ui.dialog.set({ size: "large" })
  context.ui.dialog.show(() => <TextDialog title="Caché" context={context} text={[
    "La caché és una proporció de tokens, no una prova automàtica de bon/mal funcionament.",
    "Percentatges ponderats pels tokens d’entrada del torn visible, no mitjanes de percentatges. L’historial pot ser parcial.",
    "El SDK normalitza camps absents a zero: caché N/D si no hi ha lectures/escriptures positives.",
    ...warnings, "",
    ...(metrics?.turns.slice().reverse().map(cacheTurnDetails) ?? []),
  ].join("\n\n")} />)
}

export function HostInspector(props: { context: Context; sessionID: string; revision: Accessor<number>; cliReader?: typeof readCliPlugins }) {
  const context = props.context
  const directory = () => context.data.session.get(props.sessionID)?.location.directory ?? context.location?.directory ?? context.data.location.default().directory
  let catalogAbort: AbortController | undefined
  let sessionAbort: AbortController | undefined
  let disposed = false
  const reader = (signal: AbortSignal, cliPlugins: Resource[] = []): Reader => ({ client: context.client, signal, cliPlugins, globalDirectories: globalDirectories(context) })
  const [catalog, catalogControls] = createResource(() => `${directory()}\0${props.revision()}`, async () => {
    catalogAbort?.abort()
    const abort = new AbortController()
    catalogAbort = abort
    const current = directory()
    const cli = await (props.cliReader ?? readCliPlugins)()
    const result = await loadCatalog(reader(abort.signal, cli.resources), current)
    if (cli.warning) result.warnings.push(cli.warning)
    return result
  })
  const [session, sessionControls] = createResource(() => `${props.sessionID}\0${directory()}\0${props.revision()}`, async () => {
    sessionAbort?.abort()
    sessionAbort = new AbortController()
    return loadSession(reader(sessionAbort.signal), props.sessionID, directory())
  })
  const currentCatalog = () => catalog()?.directory === directory() ? catalog() : undefined
  const currentSession = () => session()?.sessionID === props.sessionID && session()?.directory === directory() ? session() : undefined
  const resources = createMemo(() => withObservedSkills(currentCatalog()?.resources ?? [], currentSession()))
  const warnings = createMemo(() => [...currentCatalog()?.warnings ?? [], ...currentSession()?.warnings ?? []])

  let timer: ReturnType<typeof setTimeout> | undefined
  const stop = context.data.listen(({ details }) => {
    const relevant = ["session.step.ended", "session.step.failed", "session.skill.activated", "session.execution.succeeded", "session.compaction.ended", "session.revert.staged", "session.revert.cleared", "session.revert.committed", "session.moved", "session.model.selected", "session.inbox.delivered"]
    if (!(relevant.includes(details.type) && "sessionID" in details.data && details.data.sessionID === props.sessionID)) return
    clearTimeout(timer)
    timer = setTimeout(() => { if (!disposed) void sessionControls.refetch() }, 250)
  })
  onCleanup(() => {
    disposed = true
    stop()
    clearTimeout(timer)
    catalogAbort?.abort()
    sessionAbort?.abort()
  })
  const detailReader = (): Reader => reader(catalogAbort?.signal ?? AbortSignal.abort())
  return <InspectorView
    resources={resources()} metrics={currentSession()?.metrics} warnings={warnings()}
    loading={catalog.loading || session.loading}
    color={context.theme.text.base} muted={context.theme.text.muted}
    feedback={context.theme.text.feedback ? {
      success: context.theme.text.feedback.success.base,
      warning: context.theme.text.feedback.warning.base,
      error: context.theme.text.feedback.error.base,
    } : undefined}
    onInspect={(resource) => inspectResource(context, detailReader(), directory(), resource)}
    onMore={(items) => { void resourcePicker(context, detailReader(), directory(), items) }}
    onMetrics={() => showCache(context, currentSession(), warnings())}
    onRefresh={() => { void catalogControls.refetch(); void sessionControls.refetch() }}
  />
}
