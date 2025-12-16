export interface Ingredient {
  id: string;
  name: string;
}

export interface UserPreferences {
  dietaryRestrictions: string[];
  allergies: string[];
  goal: 'Budget' | 'Healthy' | 'Quick' | 'Gourmet' | 'Balanced';
  servings: number;
}

export interface Recipe {
  name: string;
  description: string;
  ingredientsUsed: string[];
  missingIngredients: string[];
  instructions: string[];
  calories?: number;
  preparationTimeMinutes: number;
}

export interface DailyPlan {
  day: string;
  breakfast: Recipe;
  lunch: Recipe;
  dinner: Recipe;
  snack?: Recipe;
  summary: string;
}

export interface WeeklyMealPlan {
  weeklySummary: string;
  days: DailyPlan[];
}

export enum LoadingState {
  IDLE = 'IDLE',
  LOADING = 'LOADING',
  SUCCESS = 'SUCCESS',
  ERROR = 'ERROR',
}