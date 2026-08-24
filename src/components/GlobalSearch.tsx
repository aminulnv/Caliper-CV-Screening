import { Search } from 'lucide-react'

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
        aria-label="Open command palette"
      >
        <Search size={13} className="shell-search__icon" aria-hidden />
        <span className="shell-search__placeholder">Search jobs, runs, candidates…</span>
        <kbd className="global-search__shortcut">{shortcut}</kbd>
      </button>
    </div>
  )
}
