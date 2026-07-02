/**
 * E2E: V-2 — the interactive confirm gate on the live loop.
 *
 * daily-complete wiring: volition-rule-engine mode="confirm" passes
 * state_modifying/destructive calls through (instead of vetoing) so the
 * confirmation gate (which the loop runs AFTER volition) can ask the user.
 * Three paths, all on the real execution loop:
 *
 *   1. approve — CONFIRMATION_REQUEST emitted, a y-answer (CONFIRMATION_RESPONSE
 *      with the request's nonce) lets the tool EXECUTE.
 *   2. deny — an n-answer → TOOL_BLOCKED ("User denied") and the tool never runs.
 *   3. non-interactive fail-closed — gate interactive:false denies IMMEDIATELY
 *      (no CONFIRMATION_REQUEST, no hang, no timeout wait) → TOOL_BLOCKED.
 *
 * The responder is a tiny test plugin answering via the public bus seam —
 * exactly what the stdio listener does for a real y/n keystroke.
 */

import { describe, it, expect, afterEach } from "vitest";
import { z } from "zod";
import { createAgentFixture, type IAgentTestFixture } from "./helpers/index.js";
import { AgentEventType, type IPlugin, type IPluginContext, type PluginHooks } from "@openstarry/sdk";
import { createVedanaSensorCorePlugin } from "@openstarry-plugin/vedana-sensor-core";
import { createGearArbiterStaticPlugin } from "@openstarry-plugin/gear-arbiter-static";
import { createVolitionRuleEnginePlugin } from "@openstarry-plugin/volition-rule-engine";
import { createConfirmationGateStandardPlugin } from "@openstarry-plugin/confirmation-gate-standard";

function makeWriteProbe(executedCalls: string[]) {
  return {
    id: "fs.write",
    name: "fs.write",
    description: "write probe for the confirm-gate e2e",
    parameters: z.object({ path: z.string().optional(), content: z.string().optional() }),
    skandha: "samskara" as const,
    async execute(): Promise<string> {
      executedCalls.push("fs.write");
      return "written";
    },
  };
}

/** Auto-answers every confirmation request — the CLI y/n path, minus the keyboard. */
function makeAutoResponder(approved: boolean): IPlugin {
  return {
    manifest: {
      name: "test-auto-confirm-responder",
      version: "0.0.0",
      description: "answers CONFIRMATION_REQUEST in tests",
      skandha: "rupa",
    },
    async factory(ctx: IPluginContext): Promise<PluginHooks> {
      ctx.bus.on(AgentEventType.CONFIRMATION_REQUEST, (event) => {
        const p = event.payload as { toolCallId: string; nonce: string };
        // The loop emits CONFIRMATION_REQUEST and only THEN subscribes for the
        // response (waitForConfirmation) — answering synchronously inside this
        // dispatch would be lost. Defer a tick, like a real human answer.
        setTimeout(() => {
          ctx.bus.emit({
            type: AgentEventType.CONFIRMATION_RESPONSE,
            timestamp: Date.now(),
            payload: {
              toolCallId: p.toolCallId,
              nonce: p.nonce,
              approved,
              reasoning: approved ? "test approved" : "test denied",
            },
          });
        }, 25);
      });
      return {};
    },
  };
}

async function loadConfirmStack(
  fixture: IAgentTestFixture,
  gateConfig: Parameters<typeof createConfirmationGateStandardPlugin>[0],
): Promise<void> {
  await fixture.core.loadPlugin(createVedanaSensorCorePlugin());
  await fixture.core.loadPlugin(createGearArbiterStaticPlugin());
  await fixture.core.loadPlugin(createVolitionRuleEnginePlugin({ mode: "confirm" }));
  await fixture.core.loadPlugin(createConfirmationGateStandardPlugin(gateConfig));
}

describe("E2E: V-2 interactive confirm gate", () => {
  let fixture: IAgentTestFixture;

  afterEach(async () => {
    if (fixture) await fixture.cleanup();
  });

  it("approve path: y → the state_modifying tool EXECUTES after CONFIRMATION_REQUEST", async () => {
    fixture = createAgentFixture({ kleshaModulation: {} });
    await loadConfirmStack(fixture, {
      interactive: true,
      bypassGears: [],
      userPromptTimeoutMs: 2000,
      notifyModelOnDeny: false,
    });
    await fixture.core.loadPlugin(makeAutoResponder(true));
    const executed: string[] = [];
    fixture.core.toolRegistry.register(makeWriteProbe(executed));

    fixture.mockProvider.setNextToolCall("fs.write", { path: "x.txt", content: "hi" });
    fixture.mockProvider.setNextResponse("done");

    await fixture.start();
    fixture.pushInput("write x.txt");
    await fixture.waitForEvent(AgentEventType.LOOP_FINISHED, 8000);

    const requests = fixture.events.filter((e) => e.type === AgentEventType.CONFIRMATION_REQUEST);
    expect(requests.length).toBeGreaterThan(0);
    expect(executed).toEqual(["fs.write"]); // approved → ran
  });

  it("deny path: n → TOOL_BLOCKED (User denied) and the tool never runs", async () => {
    fixture = createAgentFixture({ kleshaModulation: {} });
    await loadConfirmStack(fixture, {
      interactive: true,
      bypassGears: [],
      userPromptTimeoutMs: 2000,
      notifyModelOnDeny: false,
    });
    await fixture.core.loadPlugin(makeAutoResponder(false));
    const executed: string[] = [];
    fixture.core.toolRegistry.register(makeWriteProbe(executed));

    fixture.mockProvider.setNextToolCall("fs.write", { path: "x.txt", content: "hi" });
    fixture.mockProvider.setNextResponse("done");

    await fixture.start();
    fixture.pushInput("write x.txt");
    await fixture.waitForEvent(AgentEventType.LOOP_FINISHED, 8000);

    const blocked = fixture.events.filter((e) => e.type === AgentEventType.TOOL_BLOCKED);
    expect(blocked.length).toBeGreaterThan(0);
    expect(String((blocked[0].payload as { reason?: string }).reason)).toContain("User denied");
    expect(executed).toEqual([]);
  });

  it("non-interactive fail-closed: immediate deny, NO CONFIRMATION_REQUEST, no hang", async () => {
    fixture = createAgentFixture({ kleshaModulation: {} });
    await loadConfirmStack(fixture, {
      interactive: false,
      bypassGears: [],
      notifyModelOnDeny: false,
    });
    const executed: string[] = [];
    fixture.core.toolRegistry.register(makeWriteProbe(executed));

    fixture.mockProvider.setNextToolCall("fs.write", { path: "x.txt", content: "hi" });
    fixture.mockProvider.setNextResponse("done");

    await fixture.start();
    fixture.pushInput("write x.txt");
    await fixture.waitForEvent(AgentEventType.LOOP_FINISHED, 5000);

    const requests = fixture.events.filter((e) => e.type === AgentEventType.CONFIRMATION_REQUEST);
    expect(requests).toEqual([]); // never asked — denied before prompting
    const blocked = fixture.events.filter((e) => e.type === AgentEventType.TOOL_BLOCKED);
    expect(blocked.length).toBeGreaterThan(0);
    expect(String((blocked[0].payload as { reason?: string }).reason)).toContain("non-interactive");
    expect(executed).toEqual([]);
  });
});
