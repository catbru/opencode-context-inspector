import { Plugin } from "@opencode/plugin/tui"
import { ErrorBoundary, createSignal } from "solid-js"
import { loadCatalog, loadSession, readCliPlugins } from "./data.ts"
import { HostInspector, globalDirectories, resourcePicker, showCache, withObservedSkills } from "./host.tsx"

export default Plugin.define({
  id: "opencode-context-inspector",
  setup(context) {
    const [revision, setRevision] = createSignal(0)
    const abort = new AbortController()
    const stop = context.data.listen(({ details }) => {
      if (["config.updated", "plugin.updated", "skill.updated", "mcp.status.changed", "server.connected"].includes(details.type)) setRevision((value) => value + 1)
    })
    context.keymap.layer(() => ({
      commands: [{
        id: "context-inspector.open", title: "Open Context Inspector", group: "Context Inspector",
        palette: true, slash: { name: "inspector" },
        run: async () => {
          const route = context.ui.router.current()
          const sessionID = route.type === "session" ? route.sessionID : undefined
          const directory = (sessionID ? context.data.session.get(sessionID)?.location.directory : undefined) ?? context.location?.directory ?? context.data.location.default().directory
          try {
            const cli = await readCliPlugins()
            const reader = { client: context.client, signal: abort.signal, globalDirectories: globalDirectories(context), cliPlugins: cli.resources }
            const [catalog, session] = await Promise.all([loadCatalog(reader, directory), sessionID ? loadSession(reader, sessionID, directory) : undefined])
            const current = context.ui.router.current()
            if (abort.signal.aborted || (current.type === "session" ? current.sessionID : undefined) !== sessionID) return
            const choice = await context.ui.dialog.select({ title: "Context Inspector", options: [
              { title: "Recursos i procedència", value: "resources" },
              { title: "Caché i avisos", value: "cache" },
            ] })
            if (choice === "resources") await resourcePicker(context, reader, directory, withObservedSkills(catalog.resources, session))
            if (choice === "cache") showCache(context, session, [...catalog.warnings, ...session?.warnings ?? [], ...cli.warning ? [cli.warning] : []])
          } catch { if (!abort.signal.aborted) context.ui.toast.show({ message: "No s’ha pogut carregar l’inspector", variant: "warning" }) }
        },
      }],
    }))
    const remove = context.ui.slot({
      append: "sidebar.content",
      render: (input) => <ErrorBoundary fallback={<text>Inspector no disponible · /inspector</text>}>
        <HostInspector context={context} sessionID={input.sessionID} revision={revision} />
      </ErrorBoundary>,
    })
    return () => { abort.abort(); stop(); remove() }
  },
})
