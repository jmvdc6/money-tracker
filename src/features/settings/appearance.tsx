import { RadioGroup } from 'radix-ui'
import { Check, Monitor, Moon, Sun } from 'lucide-react'
import { labels, modes, parseMode, usePreferences } from './preferences'

const icons = { system: Monitor, light: Sun, dark: Moon }

export function Appearance() {
  const { mode, setMode, sessionOnly } = usePreferences()
  return (
    <section className="panel" aria-labelledby="appearance">
      <h2 id="appearance" className="section-title">
        Appearance
      </h2>
      <p className="mt-2 mb-4 text-sm text-muted-foreground">
        Choose a theme for this device. System follows your device settings.
      </p>
      <RadioGroup.Root
        className="grid grid-cols-1 gap-2 @min-[30rem]:grid-cols-3"
        value={mode}
        onValueChange={(value) => setMode(parseMode(value))}
        aria-labelledby="appearance"
      >
        {modes.map((value) => {
          const Icon = icons[value]
          return (
            <RadioGroup.Item key={value} value={value} className="theme-option">
              <Icon className="shrink-0" aria-hidden size={18} />
              <span className="grow text-sm font-semibold">{labels[value]}</span>
              <RadioGroup.Indicator className="shrink-0 text-primary">
                <Check size={17} aria-hidden />
              </RadioGroup.Indicator>
            </RadioGroup.Item>
          )
        })}
      </RadioGroup.Root>
      {sessionOnly && (
        <p role="status" className="mt-5 text-warning">
          Browser storage is unavailable. This choice lasts until you reload.
        </p>
      )}
    </section>
  )
}
