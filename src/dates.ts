import { shiftDate, todayLocal } from './logic'

export const dateLabel = (d: string) => {
  const t = todayLocal()
  if (d === t) return 'Today'
  if (d === shiftDate(t, -1)) return 'Yesterday'
  if (d === shiftDate(t, 1)) return 'Tomorrow'
  return new Date(d + 'T12:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
}
