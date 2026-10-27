import { Plugin } from "@opencode/plugin/tui"
import { DevelopmentStatus } from "./components/development-status.tsx"

export default Plugin.define({
  id: "opencode-context-inspector",
  setup(context) {
    return context.ui.slot({
      append: "sidebar.content",
      render: () => <DevelopmentStatus />,
    })
  },
})
