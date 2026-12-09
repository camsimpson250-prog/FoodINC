// A small built-in list of common whole foods used for suggestions.
// Nutrients are per 100 g, rounded from USDA FoodData Central (SR Legacy / Foundation). Brands vary.
import type { Food } from '../types'
import type { Nutrients } from '../nutrients'

export type Role = 'protein' | 'legume' | 'carb' | 'veg' | 'fruit' | 'fat' | 'dairy'
export interface Curated extends Food { role: Role }

const F = (key: string, name: string, role: Role, label: string, g: number, per100: Nutrients): Curated =>
  ({ id: `lib:${key}`, name, role, source: 'custom', per100, servings: [{ label: `${label} (${g} g)`, g }] })

export const CURATED: Curated[] = [
  // Protein
  F('chicken', 'Chicken breast, cooked', 'protein', '4 oz', 113, { kcal: 165, protein: 31, carbs: 0, fat: 3.6, satFat: 1, sodium: 74, potassium: 256, iron: 1, magnesium: 29, zinc: 1, selenium: 27.6, niacin: 13.7, vitB6: 0.6, vitB12: 0.34, phosphorus: 228, choline: 85 }),
  F('salmon', 'Salmon, cooked', 'protein', '4 oz', 113, { kcal: 206, protein: 22, carbs: 0, fat: 12, satFat: 2.5, sodium: 61, potassium: 384, magnesium: 30, selenium: 41, vitD: 13.1, vitB12: 2.8, vitB6: 0.65, niacin: 8, phosphorus: 252, choline: 90 }),
  F('tuna', 'Tuna, canned in water', 'protein', '1 can drained', 113, { kcal: 116, protein: 26, carbs: 0, fat: 0.8, sodium: 247, potassium: 237, iron: 1.5, selenium: 80, niacin: 13, vitB12: 2.5, vitD: 1.7 }),
  F('beef', 'Lean ground beef (93%), cooked', 'protein', '4 oz', 113, { kcal: 182, protein: 25, carbs: 0, fat: 8.5, satFat: 3.4, sodium: 72, potassium: 360, iron: 2.7, zinc: 6.3, selenium: 21, niacin: 5.4, vitB12: 2.4 }),
  F('eggs', 'Eggs, hard boiled', 'protein', '2 large', 100, { kcal: 155, protein: 12.6, carbs: 1.1, fat: 10.6, satFat: 3.3, cholesterol: 373, sodium: 124, potassium: 126, calcium: 50, iron: 1.2, selenium: 30.8, vitD: 2.2, vitA: 149, vitB12: 1.1, riboflavin: 0.5, folate: 44, choline: 294 }),
  F('whites', 'Egg whites', 'protein', '3 large whites', 100, { kcal: 52, protein: 10.9, carbs: 0.7, fat: 0.2, sodium: 166, potassium: 163, riboflavin: 0.44, selenium: 20 }),
  F('shrimp', 'Shrimp, cooked', 'protein', '4 oz', 113, { kcal: 99, protein: 24, carbs: 0.2, fat: 0.3, cholesterol: 189, sodium: 111, selenium: 39.6, vitB12: 1.1, zinc: 1.6, choline: 135 }),
  F('pork', 'Pork tenderloin, cooked', 'protein', '4 oz', 113, { kcal: 143, protein: 26, carbs: 0, fat: 3.5, sodium: 57, potassium: 420, thiamin: 0.95, selenium: 38, zinc: 2.4, vitB6: 0.74, niacin: 7.9 }),
  F('sardines', 'Sardines, canned in oil', 'protein', '1 can', 92, { kcal: 208, protein: 24.6, carbs: 0, fat: 11.5, sodium: 307, calcium: 382, iron: 2.9, phosphorus: 490, vitD: 4.8, vitB12: 8.9, selenium: 52.7 }),
  F('tofu', 'Tofu, firm', 'protein', '1/2 cup', 126, { kcal: 144, protein: 17.3, carbs: 2.8, fat: 8.7, calcium: 350, iron: 2.7, magnesium: 58, zinc: 1.6 }),
  F('lentils', 'Lentils, cooked', 'legume', '1 cup', 198, { kcal: 116, protein: 9, carbs: 20, fat: 0.4, fiber: 7.9, sodium: 2, potassium: 369, iron: 3.3, magnesium: 36, zinc: 1.3, folate: 181, thiamin: 0.17, vitB6: 0.18, phosphorus: 180 }),
  F('blackbeans', 'Black beans, cooked', 'legume', '1 cup', 172, { kcal: 132, protein: 8.9, carbs: 23.7, fat: 0.5, fiber: 8.7, sodium: 1, potassium: 355, iron: 2.1, magnesium: 70, zinc: 1.1, folate: 149 }),
  F('chickpeas', 'Chickpeas, cooked', 'legume', '1 cup', 164, { kcal: 164, protein: 8.9, carbs: 27.4, fat: 2.6, fiber: 7.6, sodium: 7, potassium: 291, iron: 2.9, magnesium: 48, zinc: 1.5, folate: 172 }),
  F('edamame', 'Edamame', 'legume', '1 cup', 155, { kcal: 121, protein: 11.9, carbs: 8.9, fat: 5.2, fiber: 5.2, potassium: 436, calcium: 63, iron: 2.3, magnesium: 64, folate: 311, vitK: 26.7, vitC: 6.1 }),
  F('whey', 'Whey protein (typical)', 'protein', '1 scoop', 30, { kcal: 380, protein: 75, carbs: 10, fat: 5, sodium: 200, potassium: 500, calcium: 400 }),
  // Dairy
  F('greekyogurt', 'Greek yogurt, plain nonfat', 'dairy', '1 container', 170, { kcal: 59, protein: 10.2, carbs: 3.6, fat: 0.4, sugar: 3.2, sodium: 36, potassium: 141, calcium: 110, phosphorus: 135, riboflavin: 0.23, vitB12: 0.75 }),
  F('cottage', 'Cottage cheese, 2%', 'dairy', '1/2 cup', 113, { kcal: 84, protein: 11, carbs: 4.3, fat: 2.3, sodium: 321, calcium: 111, phosphorus: 150, selenium: 11.9, vitB12: 0.47 }),
  F('milk', 'Milk, 2%', 'dairy', '1 cup', 244, { kcal: 50, protein: 3.3, carbs: 4.8, fat: 2, satFat: 1.2, sugar: 5, sodium: 47, potassium: 150, calcium: 120, vitD: 1.1, vitA: 55, riboflavin: 0.19, vitB12: 0.53 }),
  F('cheddar', 'Cheddar cheese', 'dairy', '1 oz', 28, { kcal: 403, protein: 24.9, carbs: 1.3, fat: 33.1, satFat: 21, sodium: 621, calcium: 721, phosphorus: 512, zinc: 3.1, vitA: 265, vitB12: 0.83 }),
  // Carbs
  F('oats', 'Oats, dry', 'carb', '1/2 cup', 40, { kcal: 379, protein: 13.2, carbs: 67.7, fat: 6.5, fiber: 10.1, potassium: 362, iron: 4.3, magnesium: 138, zinc: 3.6, manganese: 4.9, thiamin: 0.46, phosphorus: 410 }),
  F('brownrice', 'Brown rice, cooked', 'carb', '1 cup', 195, { kcal: 123, protein: 2.7, carbs: 25.6, fat: 1, fiber: 1.6, potassium: 86, magnesium: 39, manganese: 1, selenium: 5.8, niacin: 1.6, vitB6: 0.12 }),
  F('whiterice', 'White rice, cooked', 'carb', '1 cup', 158, { kcal: 130, protein: 2.7, carbs: 28, fat: 0.3, fiber: 0.4, iron: 1.2, folate: 58, thiamin: 0.16 }),
  F('quinoa', 'Quinoa, cooked', 'carb', '1 cup', 185, { kcal: 120, protein: 4.4, carbs: 21.3, fat: 1.9, fiber: 2.8, potassium: 172, iron: 1.5, magnesium: 64, zinc: 1.1, manganese: 0.63, folate: 42, phosphorus: 152 }),
  F('sweetpotato', 'Sweet potato, baked', 'carb', '1 medium', 150, { kcal: 90, protein: 2, carbs: 20.7, fat: 0.2, fiber: 3.3, sodium: 36, potassium: 475, magnesium: 27, vitA: 961, vitC: 19.6, vitB6: 0.29, manganese: 0.5 }),
  F('potato', 'Potato, baked with skin', 'carb', '1 medium', 173, { kcal: 93, protein: 2.5, carbs: 21, fat: 0.1, fiber: 2.2, potassium: 535, iron: 1.1, magnesium: 28, vitC: 9.6, vitB6: 0.31 }),
  F('wwbread', 'Whole wheat bread', 'carb', '2 slices', 64, { kcal: 252, protein: 12.5, carbs: 42.7, fat: 3.5, fiber: 6, sodium: 450, iron: 2.5, magnesium: 76, selenium: 25.8, thiamin: 0.4, niacin: 4.4, folate: 42 }),
  F('wwpasta', 'Whole wheat pasta, cooked', 'carb', '1 cup', 140, { kcal: 149, protein: 6, carbs: 30, fat: 1.7, fiber: 3.9, magnesium: 53, selenium: 36, manganese: 1.4 }),
  // Fruit
  F('banana', 'Banana', 'fruit', '1 medium', 118, { kcal: 89, protein: 1.1, carbs: 22.8, fat: 0.3, fiber: 2.6, sugar: 12.2, potassium: 358, magnesium: 27, vitC: 8.7, vitB6: 0.37 }),
  F('apple', 'Apple', 'fruit', '1 medium', 182, { kcal: 52, protein: 0.3, carbs: 13.8, fat: 0.2, fiber: 2.4, sugar: 10.4, potassium: 107, vitC: 4.6, vitK: 2.2 }),
  F('orange', 'Orange', 'fruit', '1 medium', 131, { kcal: 47, protein: 0.9, carbs: 11.8, fat: 0.1, fiber: 2.4, sugar: 9.4, potassium: 181, calcium: 40, vitC: 53.2, folate: 30, thiamin: 0.087 }),
  F('blueberries', 'Blueberries', 'fruit', '1 cup', 148, { kcal: 57, protein: 0.7, carbs: 14.5, fat: 0.3, fiber: 2.4, sugar: 10, vitC: 9.7, vitK: 19.3, manganese: 0.34 }),
  F('strawberries', 'Strawberries', 'fruit', '1 cup', 152, { kcal: 32, protein: 0.7, carbs: 7.7, fat: 0.3, fiber: 2, sugar: 4.9, potassium: 153, vitC: 58.8, folate: 24, manganese: 0.39 }),
  F('kiwi', 'Kiwi', 'fruit', '2 kiwis', 138, { kcal: 61, protein: 1.1, carbs: 14.7, fat: 0.5, fiber: 3, sugar: 9, potassium: 312, vitC: 92.7, vitK: 40.3, vitE: 1.5 }),
  // Vegetables
  F('spinach', 'Spinach, raw', 'veg', '2 cups', 60, { kcal: 23, protein: 2.9, carbs: 3.6, fat: 0.4, fiber: 2.2, sodium: 79, potassium: 558, calcium: 99, iron: 2.7, magnesium: 79, vitA: 469, vitC: 28, vitE: 2, vitK: 483, folate: 194 }),
  F('broccoli', 'Broccoli, cooked', 'veg', '1 cup', 156, { kcal: 35, protein: 2.4, carbs: 7.2, fat: 0.4, fiber: 3.3, potassium: 293, calcium: 40, vitA: 77, vitC: 64.9, vitK: 141, folate: 108 }),
  F('kale', 'Kale, raw', 'veg', '2 cups', 42, { kcal: 35, protein: 2.9, carbs: 4.4, fat: 1.5, fiber: 4.1, potassium: 348, calcium: 254, vitA: 241, vitC: 93, vitK: 390 }),
  F('carrots', 'Carrots', 'veg', '1 cup', 128, { kcal: 41, protein: 0.9, carbs: 9.6, fat: 0.2, fiber: 2.8, sodium: 69, potassium: 320, vitA: 835, vitK: 13.2 }),
  F('pepper', 'Red bell pepper', 'veg', '1 medium', 119, { kcal: 31, protein: 1, carbs: 6, fat: 0.3, fiber: 2.1, vitA: 157, vitC: 127.7, vitB6: 0.29, folate: 46, vitE: 1.6 }),
  F('brussels', 'Brussels sprouts, cooked', 'veg', '1 cup', 156, { kcal: 36, protein: 2.6, carbs: 7.1, fat: 0.5, fiber: 2.6, vitC: 62, vitK: 140, folate: 60 }),
  F('tomato', 'Tomato', 'veg', '1 medium', 123, { kcal: 18, protein: 0.9, carbs: 3.9, fat: 0.2, fiber: 1.2, potassium: 237, vitA: 42, vitC: 13.7, vitK: 7.9 }),
  // Fats, nuts, seeds
  F('almonds', 'Almonds', 'fat', '1 oz', 28, { kcal: 579, protein: 21.2, carbs: 21.6, fat: 49.9, satFat: 3.8, fiber: 12.5, potassium: 733, calcium: 269, iron: 3.7, magnesium: 270, copper: 1, manganese: 2.2, vitE: 25.6, riboflavin: 1.14 }),
  F('pb', 'Peanut butter', 'fat', '2 tbsp', 32, { kcal: 588, protein: 25, carbs: 20, fat: 50, satFat: 10, fiber: 6, sodium: 400, potassium: 649, magnesium: 168, niacin: 13, vitE: 9 }),
  F('walnuts', 'Walnuts', 'fat', '1 oz', 28, { kcal: 654, protein: 15.2, carbs: 13.7, fat: 65.2, satFat: 6.1, fiber: 6.7, magnesium: 158, copper: 1.6, manganese: 3.4 }),
  F('chia', 'Chia seeds', 'fat', '2 tbsp', 24, { kcal: 486, protein: 16.5, carbs: 42, fat: 30.7, fiber: 34.4, calcium: 631, iron: 7.7, magnesium: 335, zinc: 4.6, phosphorus: 860, manganese: 2.7 }),
  F('pumpkinseeds', 'Pumpkin seeds', 'fat', '1 oz', 28, { kcal: 559, protein: 30.2, carbs: 10.7, fat: 49, satFat: 8.7, fiber: 6, potassium: 809, iron: 8.8, magnesium: 592, zinc: 7.8, phosphorus: 1233, copper: 1.3, manganese: 4.5 }),
  F('avocado', 'Avocado', 'fat', '1/2 avocado', 100, { kcal: 160, protein: 2, carbs: 8.5, fat: 14.7, satFat: 2.1, fiber: 6.7, potassium: 485, folate: 81, vitC: 10, vitE: 2.1, vitK: 21, vitB6: 0.26, pantothenic: 1.39 }),
  F('oliveoil', 'Olive oil', 'fat', '1 tbsp', 13.5, { kcal: 884, fat: 100, satFat: 13.8, vitE: 14.4, vitK: 60 }),
  F('darkchoc', 'Dark chocolate (70–85%)', 'fat', '1 oz', 28, { kcal: 598, protein: 7.8, carbs: 45.9, fat: 42.6, satFat: 24.5, fiber: 10.9, sugar: 24, iron: 11.9, magnesium: 228, copper: 1.8, manganese: 1.9 }),
]
