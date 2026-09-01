import { useEffect, useId, useRef, useState } from 'react'
import { cn } from '@/lib/utils'

const DEFAULT_TASK_SEQUENCES = [
  {
    status: 'Parsing CV Documents',
    lines: [
      'Extracting Text from PDFs…',
      'Detecting Layout and Sections…',
      'Normalizing Employment History…',
      'Checking for Scan Quality Issues…',
      'Preparing Content for Scoring…',
    ],
  },
  {
    status: 'Scoring Against Criteria',
    lines: [
      'Loading Job Rubric…',
      'Matching Must-Have Requirements…',
      'Evaluating Nice-to-Have Signals…',
      'Checking Red-Flag Criteria…',
      'Calculating Confidence Bands…',
      'Applying Quality Adjustments…',
    ],
  },
  {
    status: 'Ranking Candidates',
    lines: [
      'Computing Composite Scores…',
      'Sorting by Fit…',
      'Building Evidence Summaries…',
      'Updating Live Results…',
      'Finalizing Shortlist Order…',
    ],
  },
]

function LoadingAnimation({ progress, maskId }: { progress: number; maskId: string }) {
  const strokeDash = `${(progress / 100) * 754}, 754`

  return (
    <div className="relative h-6 w-6 shrink-0">
      <svg
        aria-label={`Loading Progress: ${Math.round(progress)}%`}
        className="h-full w-full"
        fill="none"
        viewBox="0 0 240 240"
        xmlns="http://www.w3.org/2000/svg"
      >
        <title>Loading Progress Indicator</title>
        <defs>
          <mask id={maskId}>
            <rect fill="black" height="240" width="240" />
            <circle
              cx="120"
              cy="120"
              fill="white"
              r="120"
              strokeDasharray={strokeDash}
              transform="rotate(-90 120 120)"
            />
          </mask>
        </defs>
        <style>
          {`
            @keyframes ai-loading-rotate-cw {
              from { transform: rotate(0deg); }
              to { transform: rotate(360deg); }
            }
            @keyframes ai-loading-rotate-ccw {
              from { transform: rotate(360deg); }
              to { transform: rotate(0deg); }
            }
            .ai-loading-spin circle {
              transform-origin: 120px 120px;
            }
            .ai-loading-spin circle:nth-child(1) { animation: ai-loading-rotate-cw 8s linear infinite; }
            .ai-loading-spin circle:nth-child(2) { animation: ai-loading-rotate-ccw 8s linear infinite; }
            .ai-loading-spin circle:nth-child(3) { animation: ai-loading-rotate-cw 8s linear infinite; }
            .ai-loading-spin circle:nth-child(4) { animation: ai-loading-rotate-ccw 8s linear infinite; }
            .ai-loading-spin circle:nth-child(5) { animation: ai-loading-rotate-cw 8s linear infinite; }
            .ai-loading-spin circle:nth-child(6) { animation: ai-loading-rotate-ccw 8s linear infinite; }
            .ai-loading-spin circle:nth-child(2n) { animation-delay: 0.2s; }
            .ai-loading-spin circle:nth-child(3n) { animation-delay: 0.3s; }
          `}
        </style>
        <g
          className="ai-loading-spin"
          mask={`url(#${maskId})`}
          strokeDasharray="18% 40%"
          strokeWidth="16"
        >
          <circle cx="120" cy="120" opacity="0.95" r="150" stroke="#FF2E7E" />
          <circle cx="120" cy="120" opacity="0.95" r="130" stroke="#00E5FF" />
          <circle cx="120" cy="120" opacity="0.95" r="110" stroke="#4ADE80" />
          <circle cx="120" cy="120" opacity="0.95" r="90" stroke="#FFA726" />
          <circle cx="120" cy="120" opacity="0.95" r="70" stroke="#FFEB3B" />
          <circle cx="120" cy="120" opacity="0.95" r="50" stroke="#FF4081" />
        </g>
      </svg>
    </div>
  )
}

export type AILoadingProps = {
  /** 0–100 completion for the ring mask */
  progress?: number
  /** Override the status headline (without trailing ellipsis) */
  status?: string
  /** Live activity lines shown in the scrolling panel */
  activityLines?: string[]
  className?: string
  compact?: boolean
}

export function AILoadingState({
  progress = 0,
  status,
  activityLines = [],
  className,
  compact = false,
}: AILoadingProps) {
  const maskId = useId().replace(/:/g, '')
  const [sequenceIndex, setSequenceIndex] = useState(0)
  const [visibleLines, setVisibleLines] = useState<Array<{ text: string; number: number }>>([])
  const [scrollPosition, setScrollPosition] = useState(0)
  const codeContainerRef = useRef<HTMLDivElement>(null)
  const lineHeight = 28

  const sequences = DEFAULT_TASK_SEQUENCES
  const currentSequence = sequences[sequenceIndex] ?? sequences[0]
  const feedLines = activityLines.length > 0 ? activityLines : currentSequence.lines
  const totalLines = feedLines.length
  const headline = status ?? currentSequence.status

  useEffect(() => {
    const initialLines = []
    for (let i = 0; i < Math.min(5, totalLines); i++) {
      initialLines.push({ text: feedLines[i], number: i + 1 })
    }
    setVisibleLines(initialLines)
    setScrollPosition(0)
  }, [sequenceIndex, feedLines, totalLines, activityLines.length])

  useEffect(() => {
    if (activityLines.length > 0) return undefined

    const advanceTimer = window.setInterval(() => {
      const firstVisibleLineIndex = Math.floor(scrollPosition / lineHeight)
      const nextLineIndex = (firstVisibleLineIndex + 3) % totalLines

      if (nextLineIndex < firstVisibleLineIndex && nextLineIndex !== 0) {
        setSequenceIndex((prevIndex) => (prevIndex + 1) % sequences.length)
        return
      }

      if (nextLineIndex >= visibleLines.length && nextLineIndex < totalLines) {
        setVisibleLines((prevLines) => [
          ...prevLines,
          { text: feedLines[nextLineIndex], number: nextLineIndex + 1 },
        ])
      }

      setScrollPosition((prevPosition) => prevPosition + lineHeight)
    }, 2000)

    return () => window.clearInterval(advanceTimer)
  }, [
    activityLines.length,
    scrollPosition,
    visibleLines,
    totalLines,
    sequenceIndex,
    feedLines,
    lineHeight,
    sequences.length,
  ])

  useEffect(() => {
    if (activityLines.length > 0 && codeContainerRef.current) {
      codeContainerRef.current.scrollTop = codeContainerRef.current.scrollHeight
    }
  }, [activityLines])

  useEffect(() => {
    if (codeContainerRef.current) {
      codeContainerRef.current.scrollTop = scrollPosition
    }
  }, [scrollPosition])

  return (
    <div className={cn('flex w-full items-center justify-center', className)}>
      <div className={cn('w-full', compact ? 'space-y-3' : 'space-y-4')}>
        <div className="ml-1 flex items-center gap-2 font-medium text-muted-foreground">
          <LoadingAnimation progress={progress} maskId={maskId} />
          <span className="text-sm text-foreground">{headline}…</span>
        </div>

        <div className="relative">
          <div
            className="relative h-[84px] w-full overflow-hidden rounded-lg border border-border/60 bg-muted/30 font-mono text-xs"
            ref={codeContainerRef}
            style={{ scrollBehavior: 'smooth' }}
          >
            <div>
              {(activityLines.length > 0
                ? activityLines.slice(-8).map((text, index) => ({
                    text,
                    number: index + 1,
                  }))
                : visibleLines
              ).map((line) => (
                <div
                  className="flex h-[28px] items-center px-2"
                  key={`${line.number}-${line.text}`}
                >
                  <div className="w-6 select-none pr-3 text-right text-muted-foreground">
                    {line.number}
                  </div>
                  <div className="ml-1 flex-1 truncate text-foreground">{line.text}</div>
                </div>
              ))}
            </div>
          </div>

          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-lg bg-gradient-to-b from-background/90 via-background/50 to-transparent"
          />
        </div>
      </div>
    </div>
  )
}

export default AILoadingState
