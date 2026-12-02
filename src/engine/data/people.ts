// Traits, interests, appearance palettes and health conditions.
import type { HairStyle } from '../types';

export interface TraitDef { id: string; label: string; positive: boolean; description: string; }
export const TRAITS: TraitDef[] = [
  { id: 'ambitious', label: 'Ambitious', positive: true, description: 'Works harder for promotions; stresses more about failure.' },
  { id: 'charming', label: 'Charming', positive: true, description: 'Social interactions go better.' },
  { id: 'frugal', label: 'Frugal', positive: true, description: 'Spends ~10% less on everyday costs.' },
  { id: 'resilient', label: 'Resilient', positive: true, description: 'Stress builds up more slowly; recovers from setbacks faster.' },
  { id: 'quick_learner', label: 'Quick learner', positive: true, description: 'Skills improve 25% faster.' },
  { id: 'organized', label: 'Organised', positive: true, description: 'Better performance at school and work.' },
  { id: 'optimist', label: 'Optimist', positive: true, description: 'Happier baseline mood.' },
  { id: 'empathetic', label: 'Empathetic', positive: true, description: 'Relationships deepen faster.' },
  { id: 'creative_mind', label: 'Creative mind', positive: true, description: 'Faster progress in art, music and writing.' },
  { id: 'healthy_genes', label: 'Healthy genes', positive: true, description: 'Lower disease risk and slower ageing.' },
  { id: 'natural_leader', label: 'Natural leader', positive: true, description: 'Better promotion odds and leadership growth.' },
  { id: 'lucky', label: 'Lucky', positive: true, description: 'Random events tend to go your way.' },
  { id: 'lazy', label: 'Lazy', positive: false, description: 'Lower school and work performance.' },
  { id: 'shy', label: 'Shy', positive: false, description: 'Meeting new people and dating is harder.' },
  { id: 'hot_headed', label: 'Hot-headed', positive: false, description: 'Arguments flare up more easily.' },
  { id: 'spendthrift', label: 'Spendthrift', positive: false, description: 'Spends ~15% more and finds saving hard.' },
  { id: 'anxious', label: 'Anxious', positive: false, description: 'Stress builds up faster.' },
  { id: 'impulsive', label: 'Impulsive', positive: false, description: 'More prone to risky decisions and accidents.' },
  { id: 'pessimist', label: 'Pessimist', positive: false, description: 'Lower baseline mood.' },
  { id: 'procrastinator', label: 'Procrastinator', positive: false, description: 'Exams and deadlines go worse.' },
  { id: 'jealous', label: 'Jealous', positive: false, description: 'Romantic relationships suffer more conflict.' },
  { id: 'addictive', label: 'Addictive personality', positive: false, description: 'Habits turn into dependencies quickly.' },
  { id: 'clumsy', label: 'Clumsy', positive: false, description: 'Higher risk of injuries and accidents.' },
  { id: 'frail', label: 'Frail constitution', positive: false, description: 'Gets sick more often.' },
];
export const traitLabel = (id: string) => TRAITS.find((t) => t.id === id)?.label ?? id;

export const INTERESTS = ['sports', 'music', 'reading', 'gaming', 'travel', 'cooking', 'art', 'technology', 'nature', 'fashion', 'film', 'fitness', 'politics', 'science', 'cars', 'animals', 'dancing', 'history'];

export const SKIN_TONES = ['#FBE3D3', '#F5D0B5', '#EBC09A', '#DDA77C', '#C98E62', '#B07650', '#8F5B3B', '#71452B', '#55331F', '#3B2416'];
export const HAIR_COLORS = [
  { id: 'black', hex: '#1C1A1A' }, { id: 'darkbrown', hex: '#3B2A20' }, { id: 'brown', hex: '#6A4630' },
  { id: 'lightbrown', hex: '#9A6B45' }, { id: 'blonde', hex: '#D9B26F' }, { id: 'platinum', hex: '#EEE0B8' },
  { id: 'red', hex: '#A4452A' }, { id: 'auburn', hex: '#7C3424' }, { id: 'gray', hex: '#9C9C9C' },
  { id: 'blue', hex: '#3E66C6' }, { id: 'pink', hex: '#E07AA8' },
];
export const EYE_COLORS = [
  { id: 'brown', hex: '#5B3A21' }, { id: 'darkbrown', hex: '#2E1C10' }, { id: 'hazel', hex: '#8E6B2F' },
  { id: 'green', hex: '#4E7A45' }, { id: 'blue', hex: '#3E78B2' }, { id: 'gray', hex: '#7A8790' }, { id: 'amber', hex: '#B5762A' },
];
export const HAIR_STYLES: { id: HairStyle; label: string }[] = [
  { id: 'bald', label: 'Bald' }, { id: 'buzz', label: 'Buzz cut' }, { id: 'short', label: 'Short' }, { id: 'side', label: 'Side part' },
  { id: 'curly', label: 'Curly' }, { id: 'afro', label: 'Afro' }, { id: 'wavy', label: 'Wavy' }, { id: 'bob', label: 'Bob' },
  { id: 'long', label: 'Long' }, { id: 'ponytail', label: 'Ponytail' }, { id: 'bun', label: 'Bun' }, { id: 'braids', label: 'Braids' },
];

// ── Health conditions ────────────────────────────────────────────────────────
export interface ConditionDef {
  id: string; name: string; chronic: boolean; silent: boolean;
  healthDrain: number;        // health loss per month at severity 100 untreated
  happiness: number;          // happiness penalty
  productivity: number;       // performance penalty
  treatmentCost: number;      // monthly treatment cost USD (private system)
  oneOffCost: number;         // diagnosis/procedure cost
  cureChance: number;         // monthly chance of resolution when treated
  naturalRecovery: number;    // monthly chance of resolution when untreated
  mortality: number;          // extra annual mortality at severity 100 untreated
  minAge: number;
  description: string;
}
export const CONDITIONS: ConditionDef[] = [
  { id: 'cold', name: 'Common cold', chronic: false, silent: false, healthDrain: 2, happiness: 4, productivity: 8, treatmentCost: 0, oneOffCost: 20, cureChance: 0.95, naturalRecovery: 0.9, mortality: 0, minAge: 0, description: 'Runny nose and a sore throat.' },
  { id: 'flu', name: 'Influenza', chronic: false, silent: false, healthDrain: 8, happiness: 8, productivity: 25, treatmentCost: 0, oneOffCost: 80, cureChance: 0.95, naturalRecovery: 0.75, mortality: 0.01, minAge: 0, description: 'Fever, aches and a week in bed.' },
  { id: 'back_pain', name: 'Chronic back pain', chronic: true, silent: false, healthDrain: 2, happiness: 8, productivity: 10, treatmentCost: 120, oneOffCost: 250, cureChance: 0.15, naturalRecovery: 0.03, mortality: 0, minAge: 20, description: 'Years at a desk or lifting take their toll.' },
  { id: 'depression', name: 'Depression', chronic: true, silent: false, healthDrain: 3, happiness: 25, productivity: 25, treatmentCost: 180, oneOffCost: 200, cureChance: 0.12, naturalRecovery: 0.03, mortality: 0.01, minAge: 12, description: 'Persistent low mood, fatigue and hopelessness.' },
  { id: 'anxiety', name: 'Anxiety disorder', chronic: true, silent: false, healthDrain: 2, happiness: 15, productivity: 15, treatmentCost: 150, oneOffCost: 200, cureChance: 0.12, naturalRecovery: 0.04, mortality: 0, minAge: 10, description: 'Constant worry and panic attacks.' },
  { id: 'burnout', name: 'Burnout', chronic: false, silent: false, healthDrain: 4, happiness: 20, productivity: 35, treatmentCost: 150, oneOffCost: 150, cureChance: 0.25, naturalRecovery: 0.08, mortality: 0, minAge: 18, description: 'Total exhaustion from chronic stress.' },
  { id: 'hypertension', name: 'High blood pressure', chronic: true, silent: true, healthDrain: 3, happiness: 0, productivity: 0, treatmentCost: 40, oneOffCost: 150, cureChance: 0.02, naturalRecovery: 0, mortality: 0.01, minAge: 25, description: 'The silent killer — raises heart and stroke risk.' },
  { id: 'diabetes', name: 'Type 2 diabetes', chronic: true, silent: true, healthDrain: 4, happiness: 5, productivity: 5, treatmentCost: 180, oneOffCost: 300, cureChance: 0.01, naturalRecovery: 0, mortality: 0.015, minAge: 25, description: 'Linked to weight, diet and inactivity.' },
  { id: 'heart_disease', name: 'Coronary heart disease', chronic: true, silent: true, healthDrain: 6, happiness: 8, productivity: 10, treatmentCost: 300, oneOffCost: 25000, cureChance: 0.02, naturalRecovery: 0, mortality: 0.06, minAge: 35, description: 'Narrowed arteries; risk of heart attack.' },
  { id: 'cancer', name: 'Cancer', chronic: true, silent: true, healthDrain: 10, happiness: 20, productivity: 30, treatmentCost: 2500, oneOffCost: 40000, cureChance: 0.05, naturalRecovery: 0, mortality: 0.35, minAge: 20, description: 'Early detection dramatically improves survival.' },
  { id: 'broken_bone', name: 'Broken bone', chronic: false, silent: false, healthDrain: 4, happiness: 10, productivity: 30, treatmentCost: 0, oneOffCost: 3500, cureChance: 0.5, naturalRecovery: 0.2, mortality: 0, minAge: 0, description: 'Weeks in a cast.' },
  { id: 'sports_injury', name: 'Torn ligament', chronic: false, silent: false, healthDrain: 3, happiness: 8, productivity: 15, treatmentCost: 200, oneOffCost: 8000, cureChance: 0.3, naturalRecovery: 0.08, mortality: 0, minAge: 10, description: 'Needs physio, maybe surgery.' },
  { id: 'liver_disease', name: 'Liver disease', chronic: true, silent: true, healthDrain: 6, happiness: 8, productivity: 15, treatmentCost: 400, oneOffCost: 2000, cureChance: 0.03, naturalRecovery: 0, mortality: 0.08, minAge: 25, description: 'Usually caused by heavy drinking.' },
  { id: 'lung_disease', name: 'COPD', chronic: true, silent: false, healthDrain: 5, happiness: 10, productivity: 15, treatmentCost: 250, oneOffCost: 800, cureChance: 0, naturalRecovery: 0, mortality: 0.05, minAge: 35, description: 'Breathlessness caused by smoking.' },
  { id: 'arthritis', name: 'Arthritis', chronic: true, silent: false, healthDrain: 2, happiness: 8, productivity: 10, treatmentCost: 90, oneOffCost: 300, cureChance: 0, naturalRecovery: 0, mortality: 0, minAge: 45, description: 'Painful, stiff joints.' },
  { id: 'dementia', name: 'Dementia', chronic: true, silent: false, healthDrain: 5, happiness: 15, productivity: 60, treatmentCost: 1500, oneOffCost: 1000, cureChance: 0, naturalRecovery: 0, mortality: 0.12, minAge: 60, description: 'Gradual loss of memory and independence.' },
];
export const getCondition = (id: string) => CONDITIONS.find((c) => c.id === id)!;
