import React, { useState, KeyboardEvent } from 'react';
import { Plus, X, Carrot, Wheat, Beef } from 'lucide-react';
import { Ingredient } from '../types';

interface IngredientInputProps {
  ingredients: Ingredient[];
  setIngredients: React.Dispatch<React.SetStateAction<Ingredient[]>>;
}

const SUGGESTIONS = ["Rice", "Pasta", "Eggs", "Chicken Breast", "Tomatoes", "Onions", "Garlic", "Potatoes", "Beans", "Spinach", "Milk", "Cheese"];

const IngredientInput: React.FC<IngredientInputProps> = ({ ingredients, setIngredients }) => {
  const [inputValue, setInputValue] = useState('');

  const addIngredient = () => {
    if (inputValue.trim()) {
      const newIngredient: Ingredient = {
        id: crypto.randomUUID(),
        name: inputValue.trim(),
      };
      setIngredients([...ingredients, newIngredient]);
      setInputValue('');
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      addIngredient();
    }
  };

  const removeIngredient = (id: string) => {
    setIngredients(ingredients.filter(ing => ing.id !== id));
  };

  const addSuggestion = (name: string) => {
    const newIngredient: Ingredient = {
      id: crypto.randomUUID(),
      name: name,
    };
    setIngredients(prev => [...prev, newIngredient]);
  };

  return (
    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
      <div className="flex items-center gap-2 mb-4">
        <div className="bg-orange-100 p-2 rounded-lg text-orange-600">
          <Wheat size={20} />
        </div>
        <h2 className="text-xl font-semibold text-slate-800">Your Rations & Pantry</h2>
      </div>
      
      <p className="text-slate-500 text-sm mb-4">
        What do you have available? We'll build the plan around these items.
      </p>

      <div className="flex gap-2 mb-4">
        <div className="relative flex-1">
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="e.g., Red Lentils, Canned Tuna, Quinoa"
            className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent transition-all"
          />
        </div>
        <button
          onClick={addIngredient}
          className="bg-slate-900 text-white px-5 rounded-xl hover:bg-slate-800 transition-colors flex items-center justify-center"
        >
          <Plus size={20} />
        </button>
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        {ingredients.length === 0 && (
          <p className="text-slate-400 text-sm italic w-full text-center py-2">No ingredients added yet.</p>
        )}
        {ingredients.map((ing) => (
          <div
            key={ing.id}
            className="flex items-center gap-2 bg-orange-50 text-orange-900 px-3 py-1.5 rounded-full text-sm font-medium border border-orange-100 animate-fadeIn"
          >
            <span>{ing.name}</span>
            <button
              onClick={() => removeIngredient(ing.id)}
              className="text-orange-400 hover:text-orange-700 focus:outline-none"
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>

      <div className="border-t border-slate-100 pt-4">
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Quick Add Essentials</p>
        <div className="flex flex-wrap gap-2">
          {SUGGESTIONS.map((sug) => {
             // Don't show if already added (case insensitive check)
             if (ingredients.some(i => i.name.toLowerCase() === sug.toLowerCase())) return null;
             
             return (
              <button
                key={sug}
                onClick={() => addSuggestion(sug)}
                className="px-3 py-1 text-xs border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 hover:border-slate-300 transition-colors"
              >
                + {sug}
              </button>
             )
          })}
        </div>
      </div>
    </div>
  );
};

export default IngredientInput;