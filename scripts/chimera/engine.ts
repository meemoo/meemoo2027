// @ts-nocheck: see build.ts
// Stands in for CHIMERA's src/wasm/chimera.ts in the head's bundle: its modules read the
// engine's tables while they load, so the running engine is there first, as `chimeraEngine`,
// the argument of the function the bundle is wrapped in.
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function call(fn, args = {}) {
  const x = chimeraEngine;
  const bytes = encoder.encode(JSON.stringify({fn, ...args}));
  const at = x.chimera_alloc(bytes.length);
  new Uint8Array(x.memory.buffer, at, bytes.length).set(bytes);
  const status = x.chimera_call(at, bytes.length);
  x.chimera_free(at, bytes.length);
  const result = new Uint8Array(x.memory.buffer, x.chimera_result_ptr(), x.chimera_result_len());
  const value = JSON.parse(decoder.decode(result));
  if (status !== 0) throw new Error(`${fn}: ${value.error}`);
  return value;
}
