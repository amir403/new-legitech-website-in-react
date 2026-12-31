import { useState } from 'react'

/** A 1–10 style quantity box. It keeps what is being typed until it is a valid number, so clearing it and typing 5 gives 5. */
export function QuantityInput({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (n: number) => void; label?: string }) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <input
      type="number"
      aria-label={label}
      min={min}
      max={max}
      value={draft ?? value}
      onChange={(e) => {
        setDraft(e.target.value)
        const n = Number(e.target.value)
        if (Number.isInteger(n) && n >= min && n <= max) onChange(n)
      }}
      onBlur={() => {
        // Out of range when leaving the box: use the nearest allowed number. Empty: keep the last one.
        if (draft) onChange(Math.min(max, Math.max(min, Math.round(Number(draft)))))
        setDraft(null)
      }}
    />
  )
}
