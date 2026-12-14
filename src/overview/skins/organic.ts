import type { Counts } from '../model'

// A completed worker stays visible. Future workers must not grow the scene during replay.
export function growth({ run, done }: Pick<Counts, 'run' | 'done'>) {
  const started = run + done
  const size = Math.min(7, Math.log2(1 + started))
  return { size, buds: Math.min(started, Math.ceil(2 * size)) }
}

// Use elapsed time so a drag, a replay update and a regular frame settle at the same rate.
export function transition(dt: number, reduced: boolean) {
  const step = reduced ? 1 : -Math.expm1(-10 * dt)
  return (current: number, target: number) => {
    const value = current + (target - current) * step
    return Math.abs(target - value) < .0001 ? target : value
  }
}
