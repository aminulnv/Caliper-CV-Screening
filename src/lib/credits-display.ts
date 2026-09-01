import type { BudgetStatus } from '@/services/api'

export function creditsStatusLabel(status: BudgetStatus | string | undefined): string {
  switch (status) {
    case 'blocked':
      return 'No Credits Left'
    case 'warn':
      return 'Low Credits'
    case 'unlimited':
      return 'Pay as You Go'
    case 'ok':
      return 'Credits Available'
    default:
      return '-'
  }
}
