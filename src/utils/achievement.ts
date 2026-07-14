import type { Achievement, DailySettlement } from '../types'
import { daysBetween } from './date'

export const BADGE_DEFINITIONS: Record<string, { name: string; icon: string }> = {
  day_1: { name: '第一天', icon: '🌱' },
  day_7: { name: '一周达成', icon: '🍀' },
  save_100: { name: '首次省100元', icon: '💰' },
  quit_success: { name: '戒烟成功', icon: '🎉' },
}

export function recalculateAchievement(
  settlements: DailySettlement[],
  current: Achievement,
): Achievement {
  const sorted = [...settlements].sort((a, b) => a.date.localeCompare(b.date))
  let recordStreak = 0
  let quotaStreak = 0
  let smokeFreeStreak = 0
  let longestRecordStreak = 0
  let longestQuotaStreak = 0
  let longestSmokeFreeStreak = 0
  let totalMoneySaved = 0
  let previousDate = ''

  for (const settlement of sorted) {
    totalMoneySaved += settlement.moneySaved
    const consecutive = previousDate !== '' && daysBetween(previousDate, settlement.date) === 1
    recordStreak = consecutive ? recordStreak + 1 : 1
    quotaStreak = settlement.metQuota ? (consecutive ? quotaStreak + 1 : 1) : 0
    smokeFreeStreak = settlement.smokeFree ? (consecutive ? smokeFreeStreak + 1 : 1) : 0
    longestRecordStreak = Math.max(longestRecordStreak, recordStreak)
    longestQuotaStreak = Math.max(longestQuotaStreak, quotaStreak)
    longestSmokeFreeStreak = Math.max(longestSmokeFreeStreak, smokeFreeStreak)
    previousDate = settlement.date
  }

  const badges = new Set(current.badges)
  if (longestQuotaStreak >= 1) badges.add('day_1')
  if (longestQuotaStreak >= 7) badges.add('day_7')
  if (totalMoneySaved >= 100) badges.add('save_100')
  if (current.quitStartedAt) badges.add('quit_success')

  return {
    ...current,
    recordStreak,
    quotaStreak,
    smokeFreeStreak,
    longestRecordStreak,
    longestQuotaStreak,
    longestSmokeFreeStreak,
    totalMoneySaved: Math.round(totalMoneySaved * 100) / 100,
    lastSettledDate: sorted.at(-1)?.date ?? '',
    badges: [...badges],
  }
}
