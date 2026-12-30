import { RadioGroup } from 'radix-ui'
import { Check, Monitor, Moon, Sun } from 'lucide-react'
import { labels, modes, parseMode, usePreferences, type Mode } from './preferences'

const icons = { system: Monitor, light: Sun, dark: Moon }

function Preview({ mode }: { mode: Mode }) {
  return (
    <span
      className="flex h-16 w-full overflow-hidden rounded-lg border border-border @min-[36rem]:h-36"
      aria-hidden
    >
      {(mode === 'system' ? ['light', 'dark'] : [mode]).map((color) => (
        <span
          key={color}
          className={
            color === 'light'
              ? 'flex flex-1 flex-col gap-1 @min-[36rem]:gap-2 bg-[#f7f8f6] p-2 @min-[36rem]:p-3 text-[#09665c]'
              : 'flex flex-1 flex-col gap-1 @min-[36rem]:gap-2 bg-[#101412] p-2 @min-[36rem]:p-3 text-[#76d9c8]'
          }
        >
          <span className="size-3 rounded-full bg-current" />
          <span className="h-2 w-3/4 rounded-full bg-current opacity-60" />
          <span className="h-2 w-1/2 rounded-full bg-current opacity-35" />
          <span className="grow rounded bg-current opacity-15" />
        </span>
      ))}
    </span>
  )
}

export function Appearance() {
  const { mode, setMode, sessionOnly } = usePreferences()
  return (
    <>
      <h1 className="mb-8 text-[1.625rem] leading-8 font-semibold tracking-tight">Settings</h1>
      <h2 id="appearance" className="text-xl font-semibold">
        Appearance
      </h2>
      <p className="mt-2 mb-6 text-muted-foreground">
        Choose a theme for this device. System follows your device settings.
      </p>
      <RadioGroup.Root
        className="grid max-w-3xl grid-cols-1 gap-3 @min-[36rem]:grid-cols-3"
        value={mode}
        onValueChange={(value) => setMode(parseMode(value))}
        aria-labelledby="appearance"
      >
        {modes.map((value) => {
          const Icon = icons[value]
          return (
            <RadioGroup.Item
              key={value}
              value={value}
              className="flex items-center gap-3 rounded-panel border-2 border-transparent bg-card p-4 @max-[12rem]:p-2 text-left data-[state=checked]:border-primary @min-[36rem]:flex-col @min-[36rem]:items-start"
            >
              <span className="w-20 shrink-0 @max-[17rem]:hidden @min-[36rem]:w-full">
                <Preview mode={value} />
              </span>
              <span className="flex grow items-center gap-2 font-medium @min-[36rem]:w-full">
                <Icon aria-hidden size={18} />
                {labels[value]}
                <RadioGroup.Indicator className="ml-auto text-primary">
                  <Check size={19} aria-hidden />
                </RadioGroup.Indicator>
              </span>
            </RadioGroup.Item>
          )
        })}
      </RadioGroup.Root>
      {sessionOnly && (
        <p role="status" className="mt-5 text-warning">
          Browser storage is unavailable. This choice lasts until you reload.
        </p>
      )}
    </>
  )
}
