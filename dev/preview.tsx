import { render } from "@opentui/solid"
import { Show, createSignal } from "solid-js"
import type { Accessor } from "solid-js"
import type { Resource } from "../src/model.ts"
import { InspectorView } from "../src/components/inspector.tsx"
import { previewText, sourceLabel } from "../src/model.ts"
import { demoCatalog, demoMetrics } from "./demo.ts"

// Synthetic, labelled preview. No service/session/model requests or real config.
function Preview() {
  const [selected, setSelected] = createSignal<Resource>()
  return <scrollbox focused>
    <text><b>DEMO · Dades sintètiques · Ctrl+C per sortir</b></text>
    <box width={44} flexDirection="column">
      <InspectorView resources={demoCatalog} metrics={demoMetrics} warnings={[]} loading={false} color="#ffffff" muted="#aaaaaa"
        feedback={{ success: "#7fd88f", warning: "#e6c384", error: "#e17878" }}
        onInspect={setSelected} onMore={(resources) => setSelected(resources[0])} onMetrics={() => setSelected(undefined)} onRefresh={() => setSelected(undefined)} />
    </box>
    <Show when={selected()}>{(resource: Accessor<Resource>) => <text>{`${resource().name}\n${sourceLabel(resource().sources)}\n${previewText(resource().preview ?? resource().description)}`}</text>}</Show>
  </scrollbox>
}

await render(() => <Preview />, { exitOnCtrlC: true })
