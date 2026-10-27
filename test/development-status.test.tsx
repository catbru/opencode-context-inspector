import { expect, test } from "bun:test"
import { testRender } from "@opentui/solid"
import { DevelopmentStatus } from "../src/components/development-status.tsx"

test.each([24, 44])("renders the scaffold at %i columns", async (width) => {
  const setup = await testRender(() => <DevelopmentStatus />, {
    width,
    height: 6,
  })

  try {
    await setup.renderOnce()
    const frame = setup.captureCharFrame()
    expect(frame).toContain("Context Inspector")
    expect(frame).toContain("En desenvolupament")
  } finally {
    await setup.dispose()
  }
})
