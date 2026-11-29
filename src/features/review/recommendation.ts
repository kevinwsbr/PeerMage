interface RecommendationOption {
  value: string
  label: string
}

interface RecommendationGroup {
  label: string
  options: readonly RecommendationOption[]
}

export const recommendationGroups: readonly RecommendationGroup[] = [
  {
    label: 'Conference review',
    options: [
      { value: 'strong-accept', label: 'Strong accept' },
      { value: 'accept', label: 'Accept' },
      { value: 'weak-accept', label: 'Weak accept' },
      { value: 'borderline', label: 'Borderline' },
      { value: 'weak-reject', label: 'Weak reject' },
      { value: 'reject', label: 'Reject' },
      { value: 'strong-reject', label: 'Strong reject' }
    ]
  },
  {
    label: 'Journal review',
    options: [
      { value: 'accept-as-is', label: 'Accept as is' },
      { value: 'minor-revision', label: 'Minor revision' },
      { value: 'major-revision', label: 'Major revision' },
      { value: 'revise-and-resubmit', label: 'Revise and resubmit' },
      { value: 'journal-reject', label: 'Reject' }
    ]
  }
] as const

export type RecommendationValue = typeof recommendationGroups[number]['options'][number]['value']

export function recommendationLabel(value: unknown): string {
  return recommendationGroups.flatMap(group => group.options).find(option => option.value === value)?.label || ''
}

export function normalizeRecommendation(value: unknown): RecommendationValue | '' {
  return recommendationLabel(value) ? value as RecommendationValue : ''
}
