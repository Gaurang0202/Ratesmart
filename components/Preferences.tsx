import React from 'react';
import { UserPreferences } from '../types';
import { Settings, Leaf, Flame, Heart, Zap, DollarSign } from 'lucide-react';

interface PreferencesProps {
  preferences: UserPreferences;
  setPreferences: React.Dispatch<React.SetStateAction<UserPreferences>>;
}

const DIET_OPTIONS = ["Vegetarian", "Vegan", "Gluten-Free", "Keto", "Paleo", "Dairy-Free"];
const GOAL_OPTIONS: { value: UserPreferences['goal']; icon: React.ReactNode; label: string }[] = [
  { value: 'Budget', icon: <DollarSign size={16} />, label: "Budget Friendly" },
  { value: 'Healthy', icon: <Heart size={16} />, label: "Health Focus" },
  { value: 'Quick', icon: <Zap size={16} />, label: "Quick & Easy" },
  { value: 'Gourmet', icon: <Flame size={16} />, label: "Culinary & Gourmet" },
];

const Preferences: React.FC<PreferencesProps> = ({ preferences, setPreferences }) => {
  
  const toggleDiet = (diet: string) => {
    setPreferences(prev => {
      const exists = prev.dietaryRestrictions.includes(diet);
      return {
        ...prev,
        dietaryRestrictions: exists
          ? prev.dietaryRestrictions.filter(d => d !== diet)
          : [...prev.dietaryRestrictions, diet]
      };
    });
  };

  const handleGoalChange = (goal: UserPreferences['goal']) => {
    setPreferences(prev => ({ ...prev, goal }));
  };

  const handleServingsChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value);
    if (!isNaN(val) && val > 0) {
      setPreferences(prev => ({ ...prev, servings: val }));
    }
  };

  return (
    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 mt-6">
      <div className="flex items-center gap-2 mb-4">
        <div className="bg-blue-100 p-2 rounded-lg text-blue-600">
          <Settings size={20} />
        </div>
        <h2 className="text-xl font-semibold text-slate-800">Preferences</h2>
      </div>

      <div className="space-y-6">
        {/* Goal Selection */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-3">Meal Plan Goal</label>
          <div className="grid grid-cols-2 gap-3">
            {GOAL_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => handleGoalChange(opt.value)}
                className={`flex items-center justify-center gap-2 px-4 py-3 rounded-xl border text-sm font-medium transition-all ${
                  preferences.goal === opt.value
                    ? 'bg-slate-900 text-white border-slate-900 shadow-md'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                {opt.icon}
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Dietary Restrictions */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-3">Dietary Needs</label>
          <div className="flex flex-wrap gap-2">
            {DIET_OPTIONS.map(diet => (
              <button
                key={diet}
                onClick={() => toggleDiet(diet)}
                className={`px-3 py-1.5 rounded-lg text-sm transition-colors border ${
                  preferences.dietaryRestrictions.includes(diet)
                    ? 'bg-green-100 text-green-800 border-green-200 font-medium'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                }`}
              >
                {diet}
              </button>
            ))}
          </div>
        </div>

        {/* Servings */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">
            People to feed (Servings)
          </label>
          <div className="flex items-center gap-4">
            <input
              type="range"
              min="1"
              max="10"
              value={preferences.servings}
              onChange={handleServingsChange}
              className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-orange-500"
            />
            <span className="text-lg font-bold text-slate-900 w-8 text-center">{preferences.servings}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Preferences;