/**
 * E2E: volition veto is OBSERVABLE in the live loop (V-1, C#1 feel-test closure).
 *
 * Before V-1 a hard-rule veto was a silent disappearance: deliberatePlan's
 * modifiedPlan filter dropped the call in loop.ts with no tool_result, no
 * user-visible message, no event a UI renders — the C#1 probe wrote no file
 * and said nothing. V-1 makes the volition plugin emit the EXISTING
 * TOOL_BLOCKED event for every veto (plan + action phase).
 *
 * This proves, on the real execution loop with the real three manas plugins:
 *   1. a state_modifying call (fs.write per gear-arbiter-static's default
 *      rules) is vetoed AND TOOL_BLOCKED is emitted with the volition reason,
 *   2. the tool did NOT execute (ground truth, not just events),
 *   3. negative control: ctx-config-equivalent hardRules:[] → no block, the
 *      tool executes, and no volition TOOL_BLOCKED is emitted (config-driven,
 *      not hardcoded).
 */

import { describe, it, expect, afterEach } from "vitest";
import { z } from "zod";
import { createAgentFixture, type IAgentTestFixture } from "./helpers/index.js";
import { AgentEventType } from "@openstarry/sdk";
import { createVedanaSensorCorePlugin } from "@openstarry-plugin/vedana-sensor-core";
import { createGearArbiterStaticPlugin } from "@openstarry-plugin/gear-arbiter-static";
import {
  createVolitionRuleEnginePlugin,
  DEFAULT_VOLITION_RULE_ENGINE_CONFIG,
} from "@openstarry-plugin/volition-rule-engine";

/** fs.write probe: matches gear-arbiter-static's default state_modifying rule. */
function makeWriteProbe(executedCalls: string[]) {
  return {
    id: "fs.write",
    name: "fs.write",
    description: "write probe for the volition veto e2e",
    parameters: z.object({ path: z.string().optional(), content: z.string().optional() }),
    skandha: "samskara" as const,
    async execute(): Promise<string> {
      executedCalls.push("fs.write");
      return "written";
    },
  };
}

describe("E2E: volition veto observability (V-1)", () => {
  let fixture: IAgentTestFixture;

  afterEach(async () => {
    if (fixture) await fixture.cleanup();
  });

  it("a vetoed fs.write emits TOOL_BLOCKED with the volition reason and the tool does NOT run", async () => {
    fixture = createAgentFixture({ kleshaModulation: {} });
    await fixture.core.loadPlugin(createVedanaSensorCorePlugin());
    await fixture.core.loadPlugin(createGearArbiterStaticPlugin());
    await fixture.core.loadPlugin(createVolitionRuleEnginePlugin()); // default hardRules
    const executed: string[] = [];
    fixture.core.toolRegistry.register(makeWriteProbe(executed));

    fixture.mockProvider.setNextToolCall("fs.write", { path: "x.txt", content: "hi" });
    fixture.mockProvider.setNextResponse("done");

    await fixture.start();
    fixture.pushInput("write x.txt");
    await fixture.waitForEvent(AgentEventType.LOOP_FINISHED, 5000);

    const blocked = fixture.events.filter((e) => e.type === AgentEventType.TOOL_BLOCKED);
    expect(blocked.length).toBeGreaterThan(0);
    const payload = blocked[0].payload as { name?: string; reason?: string };
    expect(payload.name).toBe("fs.write");
    expect(payload.reason).toContain("volition veto");

    expect(executed).toEqual([]); // ground truth: never executed
  });

  it("negative control: hardRules [] → fs.write executes, no volition TOOL_BLOCKED (config-driven)", async () => {
    fixture = createAgentFixture({ kleshaModulation: {} });
    await fixture.core.loadPlugin(createVedanaSensorCorePlugin());
    await fixture.core.loadPlugin(createGearArbiterStaticPlugin());
    await fixture.core.loadPlugin(
      createVolitionRuleEnginePlugin({ ...DEFAULT_VOLITION_RULE_ENGINE_CONFIG, hardRules: [] }),
    );
    const executed: string[] = [];
    fixture.core.toolRegistry.register(makeWriteProbe(executed));

    fixture.mockProvider.setNextToolCall("fs.write", { path: "x.txt", content: "hi" });
    fixture.mockProvider.setNextResponse("done");

    await fixture.start();
    fixture.pushInput("write x.txt");
    await fixture.waitForEvent(AgentEventType.LOOP_FINISHED, 5000);

    const volitionBlocked = fixture.events.filter(
      (e) =>
        e.type === AgentEventType.TOOL_BLOCKED &&
        String((e.payload as { reason?: string }).reason ?? "").includes("volition veto"),
    );
    expect(volitionBlocked).toEqual([]);
    expect(executed).toEqual(["fs.write"]); // ground truth: it ran
  });
});
