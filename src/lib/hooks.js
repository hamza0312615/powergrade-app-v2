import { useEffect, useRef, useState } from 'react'

// Ease-out count-up for big numbers (Pmax, health %, money saved).
// Returns a number rounded to `decimals` places, animating 0 → target.
export function useCountUp(target, { duration = 1100, decimals = 0 } = {}) {
  const [value, setValue] = useState(0)
  const raf = useRef(null)
  useEffect(() => {
    const start = performance.now()
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = target * (1 - Math.pow(1 - t, 3))
      setValue(+eased.toFixed(decimals))
      if (t < 1) raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [target, duration, decimals])
  return value
}
