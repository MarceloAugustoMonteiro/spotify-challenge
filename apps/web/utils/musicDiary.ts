import type { RecentPlay } from '../hooks/useSpotify'

export interface DiaryEntry {
  playedAt: string
  time: string
  track: NonNullable<RecentPlay['track']>
}

interface DiaryDay {
  date: string
  label: string
  entries: DiaryEntry[]
}

export function groupRecentPlays(
  plays: RecentPlay[],
  now = new Date(),
  timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
): DiaryDay[] {
  const calendar = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  })
  const dayKey = (date: Date) => {
    const parts = calendar.formatToParts(date)
    const value = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((part) => part.type === type)!.value

    return `${value('year')}-${value('month')}-${value('day')}`
  }
  const today = dayKey(now)
  const [year, month, day] = today.split('-').map(Number)
  // Calendar arithmetic avoids assuming a local day always lasts 24 hours.
  const yesterday = new Date(Date.UTC(year, month - 1, day - 1)).toISOString().slice(0, 10)
  const dateFormat = new Intl.DateTimeFormat('pt-BR', {
    timeZone,
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  })
  const timeFormat = new Intl.DateTimeFormat('pt-BR', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  })
  const groups = new Map<string, DiaryDay>()
  const entries = plays
    .filter(
      (play) =>
        play.track &&
        (!play.track.type || play.track.type === 'track') &&
        Number.isFinite(Date.parse(play.played_at))
    )
    .sort((a, b) => Date.parse(b.played_at) - Date.parse(a.played_at))
    .slice(0, 50)

  for (const entry of entries) {
    const date = new Date(entry.played_at)
    const key = dayKey(date)
    const group = groups.get(key) ?? {
      date: key,
      label: key === today ? 'Hoje' : key === yesterday ? 'Ontem' : dateFormat.format(date),
      entries: []
    }

    group.entries.push({
      playedAt: entry.played_at,
      time: timeFormat.format(date),
      track: entry.track!
    })
    groups.set(key, group)
  }

  return [...groups.values()]
}
