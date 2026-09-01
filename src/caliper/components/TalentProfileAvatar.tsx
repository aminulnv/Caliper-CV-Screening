import React from 'react'

function linkedinSlug(url: string | null | undefined): string | null {
  if (!url) return null
  const match = url.match(/linkedin\.com\/in\/([^/?#]+)/i)
  return match?.[1]?.replace(/\/(en|nl|fr|de|es|it|pt)$/i, '') ?? null
}

function unavatarLinkedinUrl(slug: string): string {
  return `https://unavatar.io/linkedin/${encodeURIComponent(slug)}`
}

type TalentProfileAvatarProps = {
  name: string
  linkedinUrl?: string | null
  photoUrl?: string | null
  toneClass: string
  size?: number
}

export function TalentProfileAvatar({
  name,
  linkedinUrl,
  photoUrl,
  toneClass,
  size = 32,
}: TalentProfileAvatarProps) {
  const [failedSrc, setFailedSrc] = React.useState<string | null>(null)
  const slug = linkedinSlug(linkedinUrl)
  const candidates = React.useMemo(() => {
    const urls: string[] = []
    if (photoUrl?.trim()) urls.push(photoUrl.trim())
    if (slug) urls.push(unavatarLinkedinUrl(slug))
    return urls
  }, [photoUrl, slug])

  React.useEffect(() => {
    setFailedSrc(null)
  }, [photoUrl, linkedinUrl])

  const src = candidates.find((url) => url !== failedSrc) ?? null
  const initials = React.useMemo(() => {
    const parts = name.trim().split(/\s+/).filter(Boolean)
    if (!parts.length) return '?'
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
  }, [name])

  if (src) {
    return (
      <img
        className={`related-profiles-avatar related-profiles-avatar--photo ${toneClass}`}
        src={src}
        alt=""
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailedSrc(src)}
      />
    )
  }

  return (
    <span
      className={`related-profiles-avatar ${toneClass}`}
      aria-hidden
      style={{ width: size, height: size, fontSize: size <= 28 ? 11 : 12 }}
    >
      {initials}
    </span>
  )
}
