import { describe, expect, it } from 'vitest'
import { groupRecentPlays } from '../musicDiary'
import type { RecentPlay } from '../../hooks/useSpotify'

const play = (played_at: string, id = 'same'): RecentPlay => ({
  played_at,
  track: { id, type: 'track', name: id, artists: [] }
})

describe('listening history calendar', () => {
  it('sorts events without mutating the response and preserves repeated tracks', () => {
    const plays = [
      play('2026-12-10T02:30:00Z'),
      play('2026-12-10T12:00:00Z'),
      play('2026-12-09T01:00:00Z')
    ]
    const groups = groupRecentPlays(plays, new Date('2026-12-10T15:00:00Z'), 'America/Sao_Paulo')

    expect(groups.map(({ date, label }) => ({ date, label }))).toEqual([
      { date: '2026-12-10', label: 'Hoje' },
      { date: '2026-12-09', label: 'Ontem' },
      { date: '2026-12-08', label: '8 de dezembro de 2026' }
    ])
    expect(groups.flatMap((group) => group.entries).map((entry) => entry.time)).toEqual([
      '09:00',
      '23:30',
      '22:00'
    ])
    expect(groups.flatMap((group) => group.entries)).toHaveLength(3)
    expect(plays[0].played_at).toBe('2026-12-10T02:30:00Z')
  })

  it.each([
    ['2026-03-09T04:30:00Z', '2026-03-08T05:30:00Z'],
    ['2026-11-02T04:30:00Z', '2026-11-01T03:30:00Z']
  ])('uses calendar dates across daylight-saving changes at %s', (now, previous) => {
    const groups = groupRecentPlays([play(previous)], new Date(now), 'America/New_York')

    expect(groups[0].label).toBe('Ontem')
  })

  it('handles year boundaries in the user timezone', () => {
    const groups = groupRecentPlays(
      [play('2026-12-31T12:00:00Z')],
      new Date('2027-01-01T12:00:00Z'),
      'Asia/Tokyo'
    )

    expect(groups[0].label).toBe('Ontem')
  })

  it('shows only the latest 50 valid track events without deduplicating them', () => {
    const plays = Array.from({ length: 55 }, (_, index) =>
      play(new Date(Date.UTC(2026, 11, 10, 0, index)).toISOString())
    )
    const groups = groupRecentPlays(
      [
        { played_at: 'invalid', track: null },
        { ...play('2026-12-10T12:00:00Z'), track: { ...play('').track!, type: 'episode' } },
        play('invalid'),
        ...plays
      ],
      new Date('2026-12-10T15:00:00Z'),
      'UTC'
    )
    const entries = groups.flatMap((group) => group.entries)

    expect(entries).toHaveLength(50)
    expect(entries[0].time).toBe('00:54')
    expect(entries[49].time).toBe('00:05')
  })
})
