/** Dev-only: expose a hero object on `window.__hero` so motion can be sampled from the console. */
export function devExpose(name: string, value: unknown) {
  if (!import.meta.env.DEV) return
  const w = window as unknown as { __hero?: Record<string, unknown> }
  w.__hero ??= {}
  w.__hero[name] = value
}
