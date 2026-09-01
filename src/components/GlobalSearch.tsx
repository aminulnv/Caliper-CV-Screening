import { Search } from 'lucide-react'
import { AnimatedLucide } from '@/components/AnimatedLucide'

type GlobalSearchProps = {
  onOpenPalette: () => void
}

/** Top-bar affordance that opens the shared command palette. */
export function GlobalSearch({ onOpenPalette }: GlobalSearchProps) {
  const shortcut =
    typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
      ? '⌘K'
      : 'Ctrl+K'

  return (
    <div className="global-search">
      <button
        type="button"
        className="shell-search global-search__input-wrap global-search__trigger"
        onClick={onOpenPalette}
        aria-haspopup="dialog"
        aria-label="Open Command Palette"
      >
        <AnimatedLucide icon={Search} motionKey="search" size={13} strokeWidth={1.5} className="shell-search__icon" />
        <span className="shell-search__placeholder">Search Jobs, Runs, Candidates…</span>
        <kbd className="global-search__shortcut">{shortcut}</kbd>
      </button>
    </div>
  )
}
