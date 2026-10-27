import { render } from "@opentui/solid"
import { DevelopmentStatus } from "../src/components/development-status.tsx"

// Standalone UI preview: no server, session, credentials or model requests.
await render(() => <DevelopmentStatus />, { exitOnCtrlC: true })
