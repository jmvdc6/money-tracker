import { Eye, EyeOff, SunMoon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { usePreferences } from './preferences'
import { usePrivacy } from './privacy'

export function ThemeButton() {
  const setMode = usePreferences((state) => state.setMode)
  return (
    <Button
      variant="outline"
      size="icon"
      aria-label="Toggle light and dark appearance"
      onClick={() => setMode(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark')}
    >
      <SunMoon aria-hidden />
    </Button>
  )
}

export function MaskButton({ compact = false }: { compact?: boolean }) {
  const { masked, setMasked } = usePrivacy()
  const Icon = masked ? EyeOff : Eye
  return (
    <Button
      variant={compact ? 'outline' : 'ghost'}
      size={compact ? 'icon' : 'default'}
      aria-label="Mask amounts"
      aria-pressed={masked}
      onClick={() => setMasked(!masked)}
    >
      <Icon aria-hidden />
      {!compact && 'Mask amounts'}
    </Button>
  )
}
