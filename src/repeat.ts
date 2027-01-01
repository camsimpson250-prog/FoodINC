// Copying a logged meal to other days.
import { rid, shiftDate } from './logic'
import type { Entry, Meal } from './types'

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
/** 0 = Monday … 6 = Sunday */
export const weekday = (date: string) => (new Date(date + 'T12:00').getDay() + 6) % 7

/** Every chosen weekday from `start` through `weeks` weeks. */
export function repeatDates(start: string, days: number[], weeks: number): string[] {
  return Array.from({ length: weeks * 7 }, (_, i) => shiftDate(start, i)).filter((d) => days.includes(weekday(d)))
}

/** Copies of `items` on each date, skipping a food that's already in that meal that day. */
export function copies(items: Entry[], dates: string[], meal: Meal, existing: Entry[], repeat?: string): Entry[] {
  const have = new Set(existing.map((e) => `${e.date}|${e.meal}|${e.food.id}`))
  const now = Date.now()
  return dates.flatMap((date) => items.filter((e) => !have.has(`${date}|${meal}|${e.food.id}`)).map((e, k): Entry => ({
    id: `${date}-${rid()}`, date, meal, food: e.food, g: e.g, amount: e.amount, at: now + k, ...(repeat && { repeat }),
  })))
}

/** The last time this meal was logged in the week before `date`. */
export function lastMeal(entries: Entry[], date: string, meal: Meal): { date: string; items: Entry[] } | null {
  for (let i = 1; i <= 7; i++) {
    const d = shiftDate(date, -i)
    const items = entries.filter((e) => e.date === d && e.meal === meal).sort((a, b) => a.at - b.at)
    if (items.length) return { date: d, items }
  }
  return null
}
