import React, { useState } from 'react';
import { ChefHat, Loader2, ArrowRight, ShoppingBasket, AlertTriangle } from 'lucide-react';
import IngredientInput from './components/IngredientInput';
import Preferences from './components/Preferences';
import MealPlanDisplay from './components/MealPlanDisplay';
import { Ingredient, UserPreferences, WeeklyMealPlan, LoadingState } from './types';
import { generateMealPlan } from './services/geminiService';

const App: React.FC = () => {
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [preferences, setPreferences] = useState<UserPreferences>({
    dietaryRestrictions: [],
    allergies: [],
    goal: 'Balanced',
    servings: 2,
  });
  
  const [mealPlan, setMealPlan] = useState<WeeklyMealPlan | null>(null);
  const [loadingState, setLoadingState] = useState<LoadingState>(LoadingState.IDLE);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGenerate = async () => {
    if (ingredients.length === 0) {
      setErrorMsg("Please add at least one ingredient to start.");
      return;
    }
    setErrorMsg(null);
    setLoadingState(LoadingState.LOADING);
    setMealPlan(null); // Clear previous results

    try {
      const plan = await generateMealPlan(
        ingredients.map(i => i.name),
        preferences
      );
      setMealPlan(plan);
      setLoadingState(LoadingState.SUCCESS);
    } catch (err) {
      console.error(err);
      setLoadingState(LoadingState.ERROR);
      setErrorMsg("Failed to generate meal plan. Please try again later.");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-gradient-to-tr from-orange-500 to-rose-500 p-2 rounded-lg text-white">
              <ChefHat size={24} />
            </div>
            <span className="text-xl font-bold text-slate-900 tracking-tight">PantryChef</span>
          </div>
          <div className="hidden md:flex items-center gap-4 text-sm font-medium text-slate-600">
             <span>Reduce Waste</span>
             <span className="w-1 h-1 bg-slate-300 rounded-full"></span>
             <span>Save Money</span>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* Intro / Hero (only show when no plan generated) */}
        {!mealPlan && loadingState !== LoadingState.LOADING && (
          <div className="text-center max-w-2xl mx-auto mb-12 mt-4">
            <h1 className="text-4xl md:text-5xl font-extrabold text-slate-900 mb-6 leading-tight">
              Turn your groceries into <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-500 to-rose-600">gourmet meals.</span>
            </h1>
            <p className="text-lg text-slate-600 mb-8">
              Don't know what to cook with what you have? Tell us your ingredients, and our AI Chef will create a personalized 7-day meal plan just for you.
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left Sidebar: Inputs */}
          <div className={`lg:col-span-4 space-y-6 ${mealPlan ? '' : 'lg:col-start-3 lg:col-span-8'}`}>
            <IngredientInput 
              ingredients={ingredients} 
              setIngredients={setIngredients} 
            />
            
            <Preferences 
              preferences={preferences} 
              setPreferences={setPreferences} 
            />

            {errorMsg && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl flex items-center gap-3">
                <AlertTriangle size={20} />
                <span className="text-sm font-medium">{errorMsg}</span>
              </div>
            )}

            <button
              onClick={handleGenerate}
              disabled={loadingState === LoadingState.LOADING}
              className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-4 px-8 rounded-xl shadow-lg hover:shadow-xl transition-all disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-3 text-lg"
            >
              {loadingState === LoadingState.LOADING ? (
                <>
                  <Loader2 className="animate-spin" size={24} />
                  <span>Planning Menu...</span>
                </>
              ) : (
                <>
                  <span>Generate Weekly Plan</span>
                  <ArrowRight size={20} />
                </>
              )}
            </button>
          </div>

          {/* Right Content: Results */}
          {mealPlan && (
            <div className="lg:col-span-8 animate-fadeIn">
              <MealPlanDisplay plan={mealPlan} />
              
              <div className="mt-12 bg-orange-50 rounded-2xl p-6 border border-orange-100 flex flex-col md:flex-row items-center justify-between gap-6">
                <div>
                  <h3 className="text-xl font-bold text-orange-900 mb-2">Need to adjust?</h3>
                  <p className="text-orange-800/80">Update your ingredients or preferences on the left and regenerate the plan.</p>
                </div>
                <button 
                  onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                  className="px-6 py-3 bg-white text-orange-600 font-semibold rounded-xl border border-orange-200 hover:bg-orange-50 transition-colors shadow-sm"
                >
                  Back to Top
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default App;