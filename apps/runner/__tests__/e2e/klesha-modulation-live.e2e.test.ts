/**
 * E2E: 第七末那識 (klesha self-regulation) LIVE in the agent loop.
 *
 * This proves the manas layer actually RUNS in the live execution loop with the
 * configs/daily-complete.json wiring — not merely that the plugins load. With a
 * `kleshaModulation` config block + vedana-sensor-core + gear-arbiter-static +
 * volition-rule-engine loaded, a tool_use turn drives, inside one real loop tick:
 *   1. manoAggregator.route() → the klesha threshold fn → a 'klesha:modulation'
 *      event (proof the θ(t) = clamp(θ₀ + wₛ·μₛ + wₘ·μₘ, min, max) path executed),
 *   2. volition.deliberatePlan() → a VOLITION_DELIBERATION event (the mandatory
 *      checkpoint actually deliberated).
 *
 * Negative control: the SAME three plugins loaded but NO kleshaModulation block →
 * the klesha threshold fn is undefined (agent-core.ts) → 'klesha:modulation' never
 * fires. This isolates the config block (not plugin loading) as what activates
 * manas — exactly the "live path, not just loads" distinction.
 */

import { describe, it, expect, afterEach } from "vitest";
import { z } from "zod";
import { createAgentFixture, type IAgentTestFixture } from "./helpers/index.js";
import { AgentEventType } from "@openstarry/sdk";
import { createVedanaSensorCorePlugin } from "@openstarry-plugin/vedana-sensor-core";
import { createGearArbiterStaticPlugin } from "@openstarry-plugin/gear-arbiter-static";
import { createVolitionRuleEnginePlugin } from "@openstarry-plugin/volition-rule-engine";

// Raw event string emitted by createKleshaThresholdFn (agent-core.ts) — not an
// AgentEventType enum member, so reference it by its literal.
const KLESHA_MODULATION = "klesha:modulation";

/** A probe tool whose id matches gear-arbiter-static's default `fs.read` rule. */
function makeProbeTool() {
  return {
    id: "fs.read",
    name: "fs.read",
    description: "probe tool for the manas live e2e",
    parameters: z.object({ path: z.string().optional() }),
    skandha: "samskara" as const,
    async execute(): Promise<string> {
      return "probe ok";
    },
  };
}

/** Load the three manas plugins (vedana sensor → gear arbiter → volition). */
async function loadManasPlugins(fixture: IAgentTestFixture): Promise<void> {
  await fixture.core.loadPlugin(createVedanaSensorCorePlugin());
  await fixture.core.loadPlugin(createGearArbiterStaticPlugin());
  await fixture.core.loadPlugin(createVolitionRuleEnginePlugin());
}

describe("E2E: 第七末那識 (klesha modulation) live in the loop", () => {
  let fixture: IAgentTestFixture;

  afterEach(async () => {
    if (fixture) await fixture.cleanup();
  });

  it("with kleshaModulation + the three plugins, a tool_use turn drives the LIVE klesha→threshold→volition path", async () => {
    fixture = createAgentFixture({ kleshaModulation: {} });
    await loadManasPlugins(fixture);
    fixture.core.toolRegistry.register(makeProbeTool());

    fixture.mockProvider.setNextToolCall("fs.read", { path: "README.md" });
    fixture.mockProvider.setNextResponse("done");

    await fixture.start();
    fixture.pushInput("read the readme");
    await fixture.waitForEvent(AgentEventType.LOOP_FINISHED, 5000);

    // (1) The klesha threshold fn actually ran in the live route() — manas alive.
    const kleshaEvents = fixture.events.filter((e) => e.type === KLESHA_MODULATION);
    expect(kleshaEvents.length).toBeGreaterThan(0);

    // θ(t) stays within the configured [minThreshold, maxThreshold] floor/ceiling.
    const payload = kleshaEvents[0].payload as { threshold?: number };
    expect(typeof payload.threshold).toBe("number");
    expect(payload.threshold!).toBeGreaterThanOrEqual(0.3);
    expect(payload.threshold!).toBeLessThanOrEqual(0.9);

    // (2) The IVolition mandatory checkpoint deliberated this turn.
    const volitionEvents = fixture.events.filter(
      (e) => e.type === AgentEventType.VOLITION_DELIBERATION,
    );
    expect(volitionEvents.length).toBeGreaterThan(0);
  });

  it("negative control: SAME plugins but NO kleshaModulation → klesha threshold fn never runs (config activates manas, not loading)", async () => {
    fixture = createAgentFixture(); // no kleshaModulation block
    await loadManasPlugins(fixture);
    fixture.core.toolRegistry.register(makeProbeTool());

    fixture.mockProvider.setNextToolCall("fs.read", { path: "README.md" });
    fixture.mockProvider.setNextResponse("done");

    await fixture.start();
    fixture.pushInput("read the readme");
    await fixture.waitForEvent(AgentEventType.LOOP_FINISHED, 5000);

    // Static threshold path: manas inert, no modulation event.
    const kleshaEvents = fixture.events.filter((e) => e.type === KLESHA_MODULATION);
    expect(kleshaEvents.length).toBe(0);

    // Volition still deliberates — it is independent of kleshaModulation.
    const volitionEvents = fixture.events.filter(
      (e) => e.type === AgentEventType.VOLITION_DELIBERATION,
    );
    expect(volitionEvents.length).toBeGreaterThan(0);
  });
});
