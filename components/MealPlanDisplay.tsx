import React, { useState } from 'react';
import { WeeklyMealPlan, DailyPlan, Recipe } from '../types';
import { Clock, Users, ChevronRight, CheckCircle2, AlertCircle } from 'lucide-react';

interface MealPlanDisplayProps {
  plan: WeeklyMealPlan;
}

const MealTypeLabel: React.FC<{ type: string }> = ({ type }) => {
  const colors: Record<string, string> = {
    breakfast: "text-amber-600 bg-amber-50 border-amber-100",
    lunch: "text-emerald-600 bg-emerald-50 border-emerald-100",
    dinner: "text-indigo-600 bg-indigo-50 border-indigo-100",
  };
  
  const className = colors[type.toLowerCase()] || "text-slate-600 bg-slate-50 border-slate-100";
  
  return (
    <span className={`text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${className}`}>
      {type}
    </span>
  );
};

const RecipeModal: React.FC<{ recipe: Recipe; onClose: () => void; mealType: string }> = ({ recipe, onClose, mealType }) => {
  if (!recipe) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn" onClick={onClose}>
      <div 
        className="bg-white w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl shadow-2xl p-0" 
        onClick={e => e.stopPropagation()}
      >
        <div className="relative h-32 bg-gradient-to-r from-orange-400 to-rose-500 flex items-end p-6">
          <button 
            onClick={onClose}
            className="absolute top-4 right-4 bg-white/20 hover:bg-white/40 text-white rounded-full p-2 transition-colors"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
          </button>
          <div>
            <MealTypeLabel type={mealType} />
            <h2 className="text-3xl font-bold text-white mt-2 leading-tight">{recipe.name}</h2>
          </div>
        </div>

        <div className="p-6 md:p-8 space-y-8">
          <p className="text-lg text-slate-600 italic leading-relaxed">{recipe.description}</p>

          <div className="flex gap-6 text-sm text-slate-500 border-b border-slate-100 pb-6">
            <div className="flex items-center gap-2">
              <Clock size={18} />
              <span>{recipe.preparationTimeMinutes} mins</span>
            </div>
            {recipe.calories && (
              <div className="flex items-center gap-2">
                <FlameIcon />
                <span>~{recipe.calories} kcal</span>
              </div>
            )}
          </div>

          <div className="grid md:grid-cols-2 gap-8">
            <div>
              <h3 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
                <CheckCircle2 size={20} className="text-green-500" /> 
                Used From Pantry
              </h3>
              <ul className="space-y-2">
                {recipe.ingredientsUsed.map((ing, i) => (
                  <li key={i} className="text-slate-700 flex items-start gap-2">
                    <span className="block w-1.5 h-1.5 rounded-full bg-green-400 mt-2"></span>
                    {ing}
                  </li>
                ))}
              </ul>

              {recipe.missingIngredients.length > 0 && (
                <div className="mt-6 p-4 bg-rose-50 rounded-xl border border-rose-100">
                  <h3 className="text-sm font-bold text-rose-700 mb-2 flex items-center gap-2 uppercase tracking-wide">
                     Needs Shopping
                  </h3>
                  <ul className="space-y-1">
                    {recipe.missingIngredients.map((ing, i) => (
                      <li key={i} className="text-rose-800 text-sm flex items-start gap-2">
                        <span>•</span> {ing}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div>
              <h3 className="text-lg font-semibold text-slate-900 mb-4">Instructions</h3>
              <ol className="space-y-4">
                {recipe.instructions.map((step, i) => (
                  <li key={i} className="flex gap-4">
                    <span className="flex-shrink-0 w-6 h-6 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center text-xs font-bold mt-0.5">
                      {i + 1}
                    </span>
                    <span className="text-slate-700 leading-relaxed">{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const DayCard: React.FC<{ day: DailyPlan }> = ({ day }) => {
  const [selectedRecipe, setSelectedRecipe] = useState<{ recipe: Recipe; type: string } | null>(null);

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col h-full hover:shadow-md transition-shadow duration-300">
      <div className="bg-slate-50 p-4 border-b border-slate-100 flex justify-between items-center">
        <h3 className="font-bold text-slate-800 text-lg">{day.day}</h3>
        <span className="text-xs text-slate-500 font-medium px-2 py-1 bg-white rounded-md border border-slate-200">
          {day.breakfast.preparationTimeMinutes + day.lunch.preparationTimeMinutes + day.dinner.preparationTimeMinutes}m total
        </span>
      </div>
      
      <div className="p-4 flex-1 space-y-4">
        <div className="text-sm text-slate-500 mb-4 italic leading-snug">
          "{day.summary}"
        </div>

        {(['breakfast', 'lunch', 'dinner'] as const).map((mealType) => (
          <div 
            key={mealType} 
            className="group cursor-pointer rounded-xl p-3 hover:bg-slate-50 transition-colors border border-transparent hover:border-slate-100"
            onClick={() => setSelectedRecipe({ recipe: day[mealType], type: mealType })}
          >
            <div className="flex justify-between items-start mb-1">
              <MealTypeLabel type={mealType} />
              <ChevronRight size={16} className="text-slate-300 group-hover:text-slate-500 transition-colors" />
            </div>
            <h4 className="font-semibold text-slate-800 leading-tight mb-1">{day[mealType].name}</h4>
            <p className="text-xs text-slate-500 line-clamp-2">{day[mealType].description}</p>
          </div>
        ))}
      </div>
      
      {selectedRecipe && (
        <RecipeModal 
          recipe={selectedRecipe.recipe} 
          mealType={selectedRecipe.type} 
          onClose={() => setSelectedRecipe(null)} 
        />
      )}
    </div>
  );
};

const FlameIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.113.434-2.16 1.134-2.956Z"/></svg>
);

const MealPlanDisplay: React.FC<MealPlanDisplayProps> = ({ plan }) => {
  return (
    <div className="space-y-8 animate-fadeIn">
      <div className="bg-gradient-to-r from-slate-900 to-slate-800 rounded-3xl p-8 text-white shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 -mr-8 -mt-8 w-64 h-64 bg-white/5 rounded-full blur-3xl"></div>
        <h2 className="text-3xl font-bold mb-4 relative z-10">Weekly Strategy</h2>
        <p className="text-lg text-slate-200 max-w-3xl relative z-10 leading-relaxed">
          {plan.weeklySummary}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {plan.days.map((day, idx) => (
          <DayCard key={idx} day={day} />
        ))}
      </div>
    </div>
  );
};

export default MealPlanDisplay;