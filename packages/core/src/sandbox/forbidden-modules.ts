/**
 * Single source of truth for the Node built-in modules a sandboxed plugin may not
 * load. Consumed by BOTH runtime interception layers in the worker:
 *   - the CommonJS Module._load patch (plugin-worker-runner.ts), and
 *   - the ESM resolve hook (esm-import-hook.ts, registered via module.register).
 * Names are stored without the "node:" prefix; both layers normalize before matching.
 */
export const RUNTIME_FORBIDDEN_MODULES: readonly string[] = [
  "fs",
  "fs/promises",
  "child_process",
  "net",
  "dgram",
  "http",
  "https",
  "http2",
  "cluster",
  "worker_threads",
  "inspector",
  "v8",
];
