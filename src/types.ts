export type Sex = 'male' | 'female'
export type Units = 'imperial' | 'metric'
export type Activity = 'sedentary' | 'light' | 'moderate' | 'very' | 'extra'

export interface Profile {
  onboarded: boolean
  sex: Sex
  born: string // YYYY-MM-DD
  heightCm: number
  activity: Activity
  units: Units
}

export const emptyProfile = (): Profile => ({ onboarded: false, sex: 'male', born: '', heightCm: 0, activity: 'moderate', units: 'imperial' })

export type WeightLog = Record<string, number> // local date YYYY-MM-DD -> kg
