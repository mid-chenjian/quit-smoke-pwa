export interface HealthMilestone {
  id: string
  timing: string
  thresholdHours: number
  title: string
  description: string
  sourceLabel: string
  sourceUrl: string
}

const sourceLabel = 'WHO · 戒烟的健康益处'
const sourceUrl = 'https://www.who.int/news-room/questions-and-answers/item/tobacco-health-benefits-of-smoking-cessation'

export const healthMilestones: HealthMilestone[] = [
  {
    id: 'heart-rate',
    timing: '20 分钟',
    thresholdHours: 20 / 60,
    title: '心率和血压开始下降',
    description: '戒烟后的早期阶段，身体开始从烟草暴露中恢复。',
    sourceLabel,
    sourceUrl,
  },
  {
    id: 'carbon-monoxide',
    timing: '12 小时',
    thresholdHours: 12,
    title: '一氧化碳水平恢复到正常范围',
    description: '血液中的一氧化碳水平逐步回到正常范围。',
    sourceLabel,
    sourceUrl,
  },
  {
    id: 'circulation',
    timing: '2–12 周',
    thresholdHours: 14 * 24,
    title: '血液循环改善，肺功能提高',
    description: '持续无烟后，循环和肺功能会逐步改善。',
    sourceLabel,
    sourceUrl,
  },
  {
    id: 'coughing',
    timing: '1–9 个月',
    thresholdHours: 30 * 24,
    title: '咳嗽和气短减少',
    description: '呼吸道相关症状可能随着时间逐步减轻。',
    sourceLabel,
    sourceUrl,
  },
  {
    id: 'heart-disease',
    timing: '1 年',
    thresholdHours: 365 * 24,
    title: '冠心病风险进一步下降',
    description: '持续戒烟会带来长期心血管健康收益。',
    sourceLabel,
    sourceUrl,
  },
]
