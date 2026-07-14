import type { DailySettlement } from '../types'

export function getWeeklyAdvice(settlements: DailySettlement[]): string | null {
  if (settlements.length === 0 || settlements.length % 7 !== 0) return null
  const metQuota = settlements.filter((settlement) => settlement.metQuota).length
  const rate = Math.round((metQuota / settlements.length) * 100)
  return `你已完成${settlements.length}个结算日，最近达标率为${rate}%，可以继续保持当前节奏。`
}
