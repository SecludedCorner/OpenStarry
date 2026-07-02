/**
 * ESM loader resolve-hook — the runtime ESM counterpart to the CommonJS Module._load
 * patch. Registered (via module.register) inside the sandbox worker in STRICT mode so a
 * plugin's `import 'node:fs'` / `await import('node:fs')` is rejected at resolution time,
 * not only by the pre-spawn static analyzer. This closes the v0.59.9 documented gap
 * (Module._load is CommonJS-only) for the strict default.
 *
 * Compiles to dist/sandbox/esm-import-hook.js (ESM, since the package is type:module) and
 * is loaded by Node's off-thread loader; keep it dependency-light and side-effect-free.
 */
import { RUNTIME_FORBIDDEN_MODULES } from "./forbidden-modules.js";

const FORBIDDEN = new Set(RUNTIME_FORBIDDEN_MODULES.map((m) => m.replace(/^node:/, "")));

type NextResolve = (specifier: string, context: unknown) => unknown;

export async function resolve(
  specifier: string,
  context: unknown,
  nextResolve: NextResolve,
): Promise<unknown> {
  const normalized = specifier.replace(/^node:/, "");
  if (FORBIDDEN.has(normalized)) {
    // Mirror the Module._load message so audits/tests match either layer.
    throw new Error(
      `Sandbox security violation: Module "${specifier}" is forbidden (ESM import; SANDBOX_MODULE_BLOCKED)`,
    );
  }
  return nextResolve(specifier, context);
}
