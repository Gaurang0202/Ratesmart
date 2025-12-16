import { GoogleGenAI, Type, Schema } from "@google/genai";
import { WeeklyMealPlan, UserPreferences } from "../types";

const apiKey = process.env.API_KEY;

// Define the schema strictly using the Type enum as per guidelines
const recipeSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    name: { type: Type.STRING, description: "Name of the dish" },
    description: { type: Type.STRING, description: "Short appetizing description" },
    ingredientsUsed: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "List of ingredients from the user's pantry used in this recipe"
    },
    missingIngredients: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "List of ingredients the user needs to buy"
    },
    instructions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "Step by step cooking instructions"
    },
    calories: { type: Type.INTEGER, description: "Approximate calories per serving" },
    preparationTimeMinutes: { type: Type.INTEGER, description: "Total prep and cook time in minutes" }
  },
  required: ["name", "description", "ingredientsUsed", "missingIngredients", "instructions", "preparationTimeMinutes"]
};

const daySchema: Schema = {
  type: Type.OBJECT,
  properties: {
    day: { type: Type.STRING, description: "Day of the week (e.g., Monday)" },
    breakfast: recipeSchema,
    lunch: recipeSchema,
    dinner: recipeSchema,
    summary: { type: Type.STRING, description: "Brief overview of the day's nutrition" }
  },
  required: ["day", "breakfast", "lunch", "dinner", "summary"]
};

const mealPlanSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    weeklySummary: { type: Type.STRING, description: "Overview of the week's meal strategy based on ingredients" },
    days: {
      type: Type.ARRAY,
      items: daySchema
    }
  },
  required: ["weeklySummary", "days"]
};

export const generateMealPlan = async (
  ingredients: string[],
  preferences: UserPreferences
): Promise<WeeklyMealPlan> => {
  if (!apiKey) {
    throw new Error("API Key is missing");
  }

  const ai = new GoogleGenAI({ apiKey });

  const prompt = `
    Create a 7-day weekly meal plan based on the following available ingredients (rations):
    ${ingredients.join(", ")}.

    User Preferences:
    - Dietary Restrictions: ${preferences.dietaryRestrictions.join(", ") || "None"}
    - Allergies: ${preferences.allergies.join(", ") || "None"}
    - Goal: ${preferences.goal}
    - Servings per meal: ${preferences.servings}

    IMPORTANT:
    1. Prioritize using the available ingredients to minimize waste.
    2. Suggest realistic recipes.
    3. Clearly list any *missing* ingredients that are absolutely necessary for the recipe (e.g., oils, spices, or fresh produce if not listed).
    4. Ensure the plan is varied and appetizing.
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: mealPlanSchema,
        systemInstruction: "You are a world-class nutritionist and chef who specializes in creating delicious meals from limited pantry ingredients. You focus on sustainability, budget, and flavor."
      }
    });

    const text = response.text;
    if (!text) {
      throw new Error("No response generated");
    }

    return JSON.parse(text) as WeeklyMealPlan;
  } catch (error) {
    console.error("Gemini API Error:", error);
    throw error;
  }
};