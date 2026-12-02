// World definition: countries, cities, neighbourhoods, taxes and living costs.
// Indices are relative to the United States (= 1.0). Tax brackets are in local
// currency and approximate each country's real personal income tax schedule.

export type CityKind = 'city' | 'town' | 'village';
export type PlaceId =
  | 'school' | 'university' | 'college' | 'hospital' | 'clinic' | 'restaurant' | 'mall' | 'office'
  | 'park' | 'gym' | 'airport' | 'station' | 'library' | 'nightclub' | 'bar' | 'museum' | 'theater'
  | 'stadium' | 'beach' | 'casino' | 'bank' | 'dealership' | 'cafe' | 'market' | 'trailhead';

export interface Neighborhood {
  id: string;
  name: string;
  priceMult: number;     // property price multiplier
  commuteMin: number;    // one-way commute to work/school
  safety: number;        // 0-100
  vibe: string;
}

export interface City {
  id: string;
  name: string;
  countryId: string;
  kind: CityKind;
  lat: number;
  lon: number;
  col: number;           // multiplier on the country's cost of living
  wage: number;          // multiplier on the country's wage index
  sqm: number;           // average property price per m² (USD, 2026)
  population: number;
  safety: number;
  industries: string[];  // boosted industries in the job market
  climate: string;
  blurb: string;
  coastal?: boolean;
  neighborhoods: Neighborhood[];
  places: PlaceId[];
}

export interface Country {
  id: string;
  isoNumeric: string;
  name: string;
  currency: string;
  fx: number;            // local currency per USD
  locale: string;
  wage: number;          // wage index vs US
  col: number;           // cost of living index vs US
  tax: { deduction: number; brackets: [number, number][]; social: number; local?: number };
  capitalGains: number;
  corporate: number;
  healthcare: 'public' | 'mixed' | 'private';
  tuition: { public: number; private: number }; // local currency per year (bachelor)
  drivingAge: number;
  drinkingAge: number;
  retirementAge: number;
  pensionReplacement: number;   // share of average late-career salary paid as pension
  unemployment: { rate: number; months: number };
  parentalLeaveWeeks: number;
  bloc?: 'EU';
  culture: string;
  nameCulture: string;
  languages: string[];
  propertyTaxRate: number;      // annual % of value
  fuelPrice: number;            // USD per litre
}

const CITY_HOODS: Omit<Neighborhood, 'id'>[] = [
  { name: 'Downtown', priceMult: 1.45, commuteMin: 12, safety: 60, vibe: 'Busy, central and expensive. Nightlife on your doorstep.' },
  { name: 'Old Quarter', priceMult: 1.2, commuteMin: 18, safety: 70, vibe: 'Historic streets, cafés and character.' },
  { name: 'Midtown', priceMult: 1.05, commuteMin: 22, safety: 72, vibe: 'Practical, well-connected residential blocks.' },
  { name: 'Leafy Suburbs', priceMult: 0.9, commuteMin: 38, safety: 85, vibe: 'Quiet streets, gardens and good schools.' },
  { name: 'Riverside', priceMult: 1.15, commuteMin: 25, safety: 78, vibe: 'Waterfront apartments and running paths.' },
  { name: 'East End', priceMult: 0.7, commuteMin: 30, safety: 52, vibe: 'Up-and-coming, gritty and affordable.' },
];
const TOWN_HOODS: Omit<Neighborhood, 'id'>[] = [
  { name: 'Town Centre', priceMult: 1.1, commuteMin: 8, safety: 78, vibe: 'Shops, pubs and the market square.' },
  { name: 'Residential Hill', priceMult: 1.0, commuteMin: 14, safety: 85, vibe: 'Family homes with views.' },
  { name: 'Outskirts', priceMult: 0.78, commuteMin: 22, safety: 80, vibe: 'Cheaper land, bigger plots.' },
];
const VILLAGE_HOODS: Omit<Neighborhood, 'id'>[] = [
  { name: 'Village Centre', priceMult: 1.0, commuteMin: 6, safety: 92, vibe: 'Everyone knows everyone.' },
  { name: 'Countryside', priceMult: 0.75, commuteMin: 18, safety: 94, vibe: 'Fields, silence and starry skies.' },
];

const CITY_PLACES: PlaceId[] = ['school', 'university', 'college', 'hospital', 'clinic', 'restaurant', 'mall', 'office', 'park', 'gym', 'airport', 'station', 'library', 'nightclub', 'bar', 'museum', 'theater', 'stadium', 'casino', 'bank', 'dealership', 'cafe', 'market'];
const TOWN_PLACES: PlaceId[] = ['school', 'college', 'hospital', 'clinic', 'restaurant', 'mall', 'office', 'park', 'gym', 'station', 'library', 'bar', 'museum', 'bank', 'dealership', 'cafe', 'market', 'trailhead'];
const VILLAGE_PLACES: PlaceId[] = ['school', 'clinic', 'restaurant', 'park', 'station', 'bar', 'cafe', 'market', 'trailhead'];

type CitySeed = [id: string, name: string, kind: CityKind, lat: number, lon: number, col: number, wage: number, sqm: number, pop: number, safety: number, industries: string[], climate: string, blurb: string, coastal?: boolean];

function cities(countryId: string, seeds: CitySeed[]): City[] {
  return seeds.map(([id, name, kind, lat, lon, col, wage, sqm, population, safety, industries, climate, blurb, coastal]) => {
    const templ = kind === 'city' ? CITY_HOODS : kind === 'town' ? TOWN_HOODS : VILLAGE_HOODS;
    const places = (kind === 'city' ? CITY_PLACES : kind === 'town' ? TOWN_PLACES : VILLAGE_PLACES).slice();
    if (coastal) places.push('beach');
    if (kind === 'city' && !places.includes('trailhead') && /mountain|alpine/i.test(climate)) places.push('trailhead');
    return {
      id, name, countryId, kind, lat, lon, col, wage, sqm, population, safety, industries, climate, blurb, coastal,
      neighborhoods: templ.map((n, i) => ({ ...n, id: `${id}-n${i}` })),
      places,
    };
  });
}

export const COUNTRIES: Country[] = [
  { id: 'us', isoNumeric: '840', name: 'United States', currency: 'USD', fx: 1, locale: 'en-US', wage: 1, col: 1,
    tax: { deduction: 14600, brackets: [[11600, 0.1], [47150, 0.12], [100525, 0.22], [191950, 0.24], [243725, 0.32], [609350, 0.35], [Infinity, 0.37]], social: 0.0765, local: 0.04 },
    capitalGains: 0.15, corporate: 0.21, healthcare: 'private', tuition: { public: 11000, private: 42000 }, drivingAge: 16, drinkingAge: 21, retirementAge: 67, pensionReplacement: 0.4, unemployment: { rate: 0.45, months: 6 }, parentalLeaveWeeks: 0,
    culture: 'Individualistic, entrepreneurial and car-centric. High salaries, expensive healthcare and education.', nameCulture: 'anglo', languages: ['English'], propertyTaxRate: 0.011, fuelPrice: 0.92 },
  { id: 'ca', isoNumeric: '124', name: 'Canada', currency: 'CAD', fx: 1.37, locale: 'en-CA', wage: 0.78, col: 0.85,
    tax: { deduction: 15705, brackets: [[55867, 0.2005], [111733, 0.2965], [173205, 0.3348], [246752, 0.4341], [Infinity, 0.5353]], social: 0.07 },
    capitalGains: 0.13, corporate: 0.26, healthcare: 'public', tuition: { public: 7500, private: 30000 }, drivingAge: 16, drinkingAge: 19, retirementAge: 65, pensionReplacement: 0.4, unemployment: { rate: 0.55, months: 9 }, parentalLeaveWeeks: 52,
    culture: 'Polite, multicultural and outdoorsy. Public healthcare and long winters.', nameCulture: 'anglo', languages: ['English', 'French'], propertyTaxRate: 0.008, fuelPrice: 1.15 },
  { id: 'gb', isoNumeric: '826', name: 'United Kingdom', currency: 'GBP', fx: 0.79, locale: 'en-GB', wage: 0.78, col: 0.82,
    tax: { deduction: 12570, brackets: [[37700, 0.2], [125140, 0.4], [Infinity, 0.45]], social: 0.08 },
    capitalGains: 0.2, corporate: 0.25, healthcare: 'public', tuition: { public: 9250, private: 9250 }, drivingAge: 17, drinkingAge: 18, retirementAge: 66, pensionReplacement: 0.3, unemployment: { rate: 0.2, months: 6 }, parentalLeaveWeeks: 39,
    culture: 'Pubs, queues and dry humour. The NHS covers healthcare; London dominates the economy.', nameCulture: 'anglo', languages: ['English'], propertyTaxRate: 0.006, fuelPrice: 1.85 },
  { id: 'ie', isoNumeric: '372', name: 'Ireland', currency: 'EUR', fx: 0.92, locale: 'en-IE', wage: 0.85, col: 0.88, bloc: 'EU',
    tax: { deduction: 18750, brackets: [[42000, 0.2], [Infinity, 0.4]], social: 0.08 },
    capitalGains: 0.33, corporate: 0.125, healthcare: 'mixed', tuition: { public: 3000, private: 12000 }, drivingAge: 17, drinkingAge: 18, retirementAge: 66, pensionReplacement: 0.35, unemployment: { rate: 0.35, months: 9 }, parentalLeaveWeeks: 26,
    culture: 'Warm, talkative and musical. A tech hub with a housing shortage.', nameCulture: 'anglo', languages: ['English', 'Irish'], propertyTaxRate: 0.002, fuelPrice: 1.8 },
  { id: 'fr', isoNumeric: '250', name: 'France', currency: 'EUR', fx: 0.92, locale: 'fr-FR', wage: 0.65, col: 0.75, bloc: 'EU',
    tax: { deduction: 0, brackets: [[11294, 0], [28797, 0.11], [82341, 0.3], [177106, 0.41], [Infinity, 0.45]], social: 0.22 },
    capitalGains: 0.3, corporate: 0.25, healthcare: 'public', tuition: { public: 175, private: 9000 }, drivingAge: 18, drinkingAge: 18, retirementAge: 64, pensionReplacement: 0.6, unemployment: { rate: 0.57, months: 18 }, parentalLeaveWeeks: 16,
    culture: 'Food, philosophy and long lunches. Strong worker protections and 25+ days of holiday.', nameCulture: 'french', languages: ['French'], propertyTaxRate: 0.01, fuelPrice: 1.95 },
  { id: 'de', isoNumeric: '276', name: 'Germany', currency: 'EUR', fx: 0.92, locale: 'de-DE', wage: 0.78, col: 0.78, bloc: 'EU',
    tax: { deduction: 0, brackets: [[11604, 0], [66760, 0.28], [277825, 0.42], [Infinity, 0.45]], social: 0.2 },
    capitalGains: 0.26, corporate: 0.3, healthcare: 'public', tuition: { public: 300, private: 12000 }, drivingAge: 18, drinkingAge: 16, retirementAge: 67, pensionReplacement: 0.48, unemployment: { rate: 0.6, months: 12 }, parentalLeaveWeeks: 52,
    culture: 'Punctual, engineering-driven and orderly. Free university and an apprenticeship culture.', nameCulture: 'german', languages: ['German'], propertyTaxRate: 0.003, fuelPrice: 1.9 },
  { id: 'nl', isoNumeric: '528', name: 'Netherlands', currency: 'EUR', fx: 0.92, locale: 'nl-NL', wage: 0.82, col: 0.82, bloc: 'EU',
    tax: { deduction: 10000, brackets: [[75518, 0.3697], [Infinity, 0.495]], social: 0 },
    capitalGains: 0.32, corporate: 0.258, healthcare: 'mixed', tuition: { public: 2500, private: 12000 }, drivingAge: 18, drinkingAge: 18, retirementAge: 67, pensionReplacement: 0.7, unemployment: { rate: 0.7, months: 12 }, parentalLeaveWeeks: 16,
    culture: 'Direct, bicycle-mad and egalitarian. Excellent work–life balance.', nameCulture: 'dutch', languages: ['Dutch'], propertyTaxRate: 0.001, fuelPrice: 2.1 },
  { id: 'es', isoNumeric: '724', name: 'Spain', currency: 'EUR', fx: 0.92, locale: 'es-ES', wage: 0.5, col: 0.6, bloc: 'EU',
    tax: { deduction: 5550, brackets: [[12450, 0.19], [20200, 0.24], [35200, 0.3], [60000, 0.37], [300000, 0.45], [Infinity, 0.47]], social: 0.0635 },
    capitalGains: 0.21, corporate: 0.25, healthcare: 'public', tuition: { public: 1500, private: 10000 }, drivingAge: 18, drinkingAge: 18, retirementAge: 66, pensionReplacement: 0.8, unemployment: { rate: 0.6, months: 12 }, parentalLeaveWeeks: 16,
    culture: 'Late dinners, sunshine and family first. Higher unemployment, lower costs.', nameCulture: 'spanish', languages: ['Spanish'], propertyTaxRate: 0.005, fuelPrice: 1.65 },
  { id: 'it', isoNumeric: '380', name: 'Italy', currency: 'EUR', fx: 0.92, locale: 'it-IT', wage: 0.55, col: 0.66, bloc: 'EU',
    tax: { deduction: 8500, brackets: [[28000, 0.23], [50000, 0.35], [Infinity, 0.43]], social: 0.0919 },
    capitalGains: 0.26, corporate: 0.24, healthcare: 'public', tuition: { public: 2000, private: 12000 }, drivingAge: 18, drinkingAge: 18, retirementAge: 67, pensionReplacement: 0.75, unemployment: { rate: 0.6, months: 12 }, parentalLeaveWeeks: 21,
    culture: 'Art, family and the best food on earth. Bureaucratic but beautiful.', nameCulture: 'italian', languages: ['Italian'], propertyTaxRate: 0.008, fuelPrice: 1.9 },
  { id: 'se', isoNumeric: '752', name: 'Sweden', currency: 'SEK', fx: 10.5, locale: 'sv-SE', wage: 0.68, col: 0.78, bloc: 'EU',
    tax: { deduction: 40000, brackets: [[614000, 0.32], [Infinity, 0.52]], social: 0 },
    capitalGains: 0.3, corporate: 0.206, healthcare: 'public', tuition: { public: 0, private: 0 }, drivingAge: 18, drinkingAge: 20, retirementAge: 66, pensionReplacement: 0.55, unemployment: { rate: 0.8, months: 10 }, parentalLeaveWeeks: 69,
    culture: 'Fika, flat hierarchies and generous parental leave. Dark winters, bright summers.', nameCulture: 'swedish', languages: ['Swedish'], propertyTaxRate: 0.0075, fuelPrice: 1.8 },
  { id: 'ch', isoNumeric: '756', name: 'Switzerland', currency: 'CHF', fx: 0.88, locale: 'de-CH', wage: 1.35, col: 1.3,
    tax: { deduction: 0, brackets: [[30000, 0.05], [100000, 0.15], [200000, 0.25], [Infinity, 0.33]], social: 0.106 },
    capitalGains: 0, corporate: 0.15, healthcare: 'private', tuition: { public: 1500, private: 30000 }, drivingAge: 18, drinkingAge: 18, retirementAge: 65, pensionReplacement: 0.6, unemployment: { rate: 0.7, months: 18 }, parentalLeaveWeeks: 14,
    culture: 'Precise, prosperous and multilingual. Mountains, banks and very high wages.', nameCulture: 'german', languages: ['German', 'French', 'Italian'], propertyTaxRate: 0.003, fuelPrice: 2.0 },
  { id: 'jp', isoNumeric: '392', name: 'Japan', currency: 'JPY', fx: 150, locale: 'ja-JP', wage: 0.55, col: 0.68,
    tax: { deduction: 1000000, brackets: [[1950000, 0.15], [3300000, 0.2], [6950000, 0.3], [9000000, 0.33], [18000000, 0.43], [40000000, 0.5], [Infinity, 0.55]], social: 0.15 },
    capitalGains: 0.2, corporate: 0.3, healthcare: 'public', tuition: { public: 540000, private: 1000000 }, drivingAge: 18, drinkingAge: 20, retirementAge: 65, pensionReplacement: 0.36, unemployment: { rate: 0.6, months: 6 }, parentalLeaveWeeks: 52,
    culture: 'Courteous, safe and hard-working. Long office hours, superb public transport.', nameCulture: 'japanese', languages: ['Japanese'], propertyTaxRate: 0.014, fuelPrice: 1.15 },
  { id: 'kr', isoNumeric: '410', name: 'South Korea', currency: 'KRW', fx: 1350, locale: 'ko-KR', wage: 0.58, col: 0.65,
    tax: { deduction: 5000000, brackets: [[14000000, 0.066], [50000000, 0.165], [88000000, 0.264], [150000000, 0.385], [300000000, 0.418], [500000000, 0.44], [1000000000, 0.462], [Infinity, 0.495]], social: 0.09 },
    capitalGains: 0.22, corporate: 0.24, healthcare: 'public', tuition: { public: 4500000, private: 9000000 }, drivingAge: 18, drinkingAge: 19, retirementAge: 65, pensionReplacement: 0.3, unemployment: { rate: 0.6, months: 8 }, parentalLeaveWeeks: 52,
    culture: 'Fast-paced, competitive and tech-savvy. Education is everything.', nameCulture: 'korean', languages: ['Korean'], propertyTaxRate: 0.004, fuelPrice: 1.25 },
  { id: 'au', isoNumeric: '036', name: 'Australia', currency: 'AUD', fx: 1.5, locale: 'en-AU', wage: 0.88, col: 0.88,
    tax: { deduction: 0, brackets: [[18200, 0], [45000, 0.16], [135000, 0.3], [190000, 0.37], [Infinity, 0.45]], social: 0.02 },
    capitalGains: 0.2, corporate: 0.3, healthcare: 'mixed', tuition: { public: 9000, private: 35000 }, drivingAge: 17, drinkingAge: 18, retirementAge: 67, pensionReplacement: 0.45, unemployment: { rate: 0.3, months: 12 }, parentalLeaveWeeks: 22,
    culture: 'Laid-back, sunny and sporty. High wages and very high housing costs.', nameCulture: 'anglo', languages: ['English'], propertyTaxRate: 0.004, fuelPrice: 1.3 },
  { id: 'br', isoNumeric: '076', name: 'Brazil', currency: 'BRL', fx: 5.2, locale: 'pt-BR', wage: 0.18, col: 0.33,
    tax: { deduction: 27110, brackets: [[6809, 0.075], [17902, 0.15], [28866, 0.225], [Infinity, 0.275]], social: 0.11 },
    capitalGains: 0.15, corporate: 0.34, healthcare: 'mixed', tuition: { public: 0, private: 30000 }, drivingAge: 18, drinkingAge: 18, retirementAge: 65, pensionReplacement: 0.7, unemployment: { rate: 0.5, months: 5 }, parentalLeaveWeeks: 17,
    culture: 'Vibrant, musical and football-obsessed. Big inequality, bigger hospitality.', nameCulture: 'portuguese', languages: ['Portuguese'], propertyTaxRate: 0.01, fuelPrice: 1.15 },
  { id: 'mx', isoNumeric: '484', name: 'Mexico', currency: 'MXN', fx: 17.5, locale: 'es-MX', wage: 0.17, col: 0.35,
    tax: { deduction: 0, brackets: [[8952, 0.0192], [75984, 0.064], [133536, 0.1088], [155229, 0.16], [185852, 0.1792], [374837, 0.2136], [590796, 0.2352], [1127926, 0.3], [1503902, 0.32], [4511707, 0.34], [Infinity, 0.35]], social: 0.03 },
    capitalGains: 0.1, corporate: 0.3, healthcare: 'mixed', tuition: { public: 5000, private: 150000 }, drivingAge: 18, drinkingAge: 18, retirementAge: 65, pensionReplacement: 0.45, unemployment: { rate: 0, months: 0 }, parentalLeaveWeeks: 12,
    culture: 'Family-centred, festive and resourceful. Rich history, informal economy.', nameCulture: 'spanish', languages: ['Spanish'], propertyTaxRate: 0.002, fuelPrice: 1.3 },
  { id: 'in', isoNumeric: '356', name: 'India', currency: 'INR', fx: 83, locale: 'en-IN', wage: 0.09, col: 0.22,
    tax: { deduction: 75000, brackets: [[300000, 0], [700000, 0.05], [1000000, 0.1], [1200000, 0.15], [1500000, 0.2], [Infinity, 0.3]], social: 0.12 },
    capitalGains: 0.125, corporate: 0.25, healthcare: 'mixed', tuition: { public: 60000, private: 400000 }, drivingAge: 18, drinkingAge: 21, retirementAge: 60, pensionReplacement: 0.3, unemployment: { rate: 0, months: 0 }, parentalLeaveWeeks: 26,
    culture: 'Diverse, entrepreneurial and family-oriented. A booming tech sector and fierce exams.', nameCulture: 'indian', languages: ['Hindi', 'English'], propertyTaxRate: 0.002, fuelPrice: 1.2 },
  { id: 'ma', isoNumeric: '504', name: 'Morocco', currency: 'MAD', fx: 10, locale: 'fr-MA', wage: 0.12, col: 0.3,
    tax: { deduction: 0, brackets: [[30000, 0], [50000, 0.1], [60000, 0.2], [80000, 0.3], [180000, 0.34], [Infinity, 0.38]], social: 0.0674 },
    capitalGains: 0.2, corporate: 0.2, healthcare: 'mixed', tuition: { public: 0, private: 70000 }, drivingAge: 18, drinkingAge: 18, retirementAge: 63, pensionReplacement: 0.5, unemployment: { rate: 0.4, months: 6 }, parentalLeaveWeeks: 14,
    culture: 'Hospitable, traditional and colourful. Souks, mint tea and strong family ties.', nameCulture: 'maghreb', languages: ['Arabic', 'Amazigh', 'French'], propertyTaxRate: 0.005, fuelPrice: 1.4 },
  { id: 'dz', isoNumeric: '012', name: 'Algeria', currency: 'DZD', fx: 135, locale: 'fr-DZ', wage: 0.09, col: 0.24,
    tax: { deduction: 0, brackets: [[240000, 0], [480000, 0.23], [960000, 0.27], [1920000, 0.3], [3840000, 0.33], [Infinity, 0.35]], social: 0.09 },
    capitalGains: 0.15, corporate: 0.26, healthcare: 'public', tuition: { public: 200, private: 300000 }, drivingAge: 18, drinkingAge: 18, retirementAge: 60, pensionReplacement: 0.8, unemployment: { rate: 0.5, months: 12 }, parentalLeaveWeeks: 14,
    culture: 'Proud, generous and family-centred. Mediterranean coast, Sahara interior, cheap energy.', nameCulture: 'maghreb', languages: ['Arabic', 'Amazigh', 'French'], propertyTaxRate: 0.002, fuelPrice: 0.35 },
  { id: 'eg', isoNumeric: '818', name: 'Egypt', currency: 'EGP', fx: 48, locale: 'ar-EG', wage: 0.07, col: 0.2,
    tax: { deduction: 20000, brackets: [[40000, 0], [55000, 0.1], [70000, 0.15], [200000, 0.2], [400000, 0.225], [1200000, 0.25], [Infinity, 0.275]], social: 0.11 },
    capitalGains: 0.1, corporate: 0.225, healthcare: 'mixed', tuition: { public: 5000, private: 150000 }, drivingAge: 18, drinkingAge: 21, retirementAge: 60, pensionReplacement: 0.6, unemployment: { rate: 0, months: 0 }, parentalLeaveWeeks: 13,
    culture: 'Ancient, humorous and bustling. Low costs, low salaries, strong community.', nameCulture: 'arabic', languages: ['Arabic'], propertyTaxRate: 0.001, fuelPrice: 0.3 },
  { id: 'ng', isoNumeric: '566', name: 'Nigeria', currency: 'NGN', fx: 1500, locale: 'en-NG', wage: 0.06, col: 0.25,
    tax: { deduction: 600000, brackets: [[300000, 0.07], [600000, 0.11], [1100000, 0.15], [1600000, 0.19], [3200000, 0.21], [Infinity, 0.24]], social: 0.08 },
    capitalGains: 0.1, corporate: 0.3, healthcare: 'private', tuition: { public: 150000, private: 2500000 }, drivingAge: 18, drinkingAge: 18, retirementAge: 60, pensionReplacement: 0.3, unemployment: { rate: 0, months: 0 }, parentalLeaveWeeks: 12,
    culture: 'Energetic, ambitious and entrepreneurial. Nollywood, Afrobeats and hustle.', nameCulture: 'nigerian', languages: ['English', 'Yoruba', 'Igbo', 'Hausa'], propertyTaxRate: 0.002, fuelPrice: 0.6 },
  { id: 'za', isoNumeric: '710', name: 'South Africa', currency: 'ZAR', fx: 18.5, locale: 'en-ZA', wage: 0.22, col: 0.38,
    tax: { deduction: 95750, brackets: [[237100, 0.18], [370500, 0.26], [512800, 0.31], [673000, 0.36], [857900, 0.39], [1817000, 0.41], [Infinity, 0.45]], social: 0.01 },
    capitalGains: 0.18, corporate: 0.27, healthcare: 'mixed', tuition: { public: 60000, private: 120000 }, drivingAge: 18, drinkingAge: 18, retirementAge: 60, pensionReplacement: 0.2, unemployment: { rate: 0.38, months: 8 }, parentalLeaveWeeks: 17,
    culture: 'Rainbow nation: stunning landscapes, braais and a dynamic but unequal economy.', nameCulture: 'southafrican', languages: ['English', 'Zulu', 'Afrikaans', 'Xhosa'], propertyTaxRate: 0.007, fuelPrice: 1.25 },
  { id: 'ae', isoNumeric: '784', name: 'United Arab Emirates', currency: 'AED', fx: 3.67, locale: 'en-AE', wage: 0.85, col: 0.8,
    tax: { deduction: 0, brackets: [[Infinity, 0]], social: 0 },
    capitalGains: 0, corporate: 0.09, healthcare: 'private', tuition: { public: 40000, private: 90000 }, drivingAge: 18, drinkingAge: 21, retirementAge: 60, pensionReplacement: 0.2, unemployment: { rate: 0.6, months: 3 }, parentalLeaveWeeks: 9,
    culture: 'Tax-free, ambitious and international. Skyscrapers, desert and a mostly expat workforce.', nameCulture: 'arabic', languages: ['Arabic', 'English'], propertyTaxRate: 0, fuelPrice: 0.75 },
  { id: 'sg', isoNumeric: '702', name: 'Singapore', currency: 'SGD', fx: 1.35, locale: 'en-SG', wage: 0.9, col: 0.95,
    tax: { deduction: 0, brackets: [[20000, 0], [30000, 0.02], [40000, 0.035], [80000, 0.07], [120000, 0.115], [160000, 0.15], [200000, 0.18], [240000, 0.19], [280000, 0.195], [320000, 0.2], [500000, 0.22], [1000000, 0.23], [Infinity, 0.24]], social: 0.2 },
    capitalGains: 0, corporate: 0.17, healthcare: 'mixed', tuition: { public: 12000, private: 40000 }, drivingAge: 18, drinkingAge: 18, retirementAge: 63, pensionReplacement: 0.4, unemployment: { rate: 0, months: 0 }, parentalLeaveWeeks: 16,
    culture: 'Efficient, multicultural and spotless. Cars are extremely expensive; hawker food is cheap.', nameCulture: 'singapore', languages: ['English', 'Mandarin', 'Malay', 'Tamil'], propertyTaxRate: 0.04, fuelPrice: 2.0 },
  { id: 'cn', isoNumeric: '156', name: 'China', currency: 'CNY', fx: 7.2, locale: 'zh-CN', wage: 0.25, col: 0.4,
    tax: { deduction: 60000, brackets: [[36000, 0.03], [144000, 0.1], [300000, 0.2], [420000, 0.25], [660000, 0.3], [960000, 0.35], [Infinity, 0.45]], social: 0.105 },
    capitalGains: 0.2, corporate: 0.25, healthcare: 'mixed', tuition: { public: 6000, private: 40000 }, drivingAge: 18, drinkingAge: 18, retirementAge: 63, pensionReplacement: 0.45, unemployment: { rate: 0.3, months: 12 }, parentalLeaveWeeks: 14,
    culture: 'Fast-growing, family-oriented and hard-working. Megacities and high-speed rail.', nameCulture: 'chinese', languages: ['Mandarin'], propertyTaxRate: 0, fuelPrice: 1.1 },
  { id: 'tr', isoNumeric: '792', name: 'Türkiye', currency: 'TRY', fx: 34, locale: 'tr-TR', wage: 0.2, col: 0.35,
    tax: { deduction: 0, brackets: [[110000, 0.15], [230000, 0.2], [870000, 0.27], [3000000, 0.35], [Infinity, 0.4]], social: 0.15 },
    capitalGains: 0.1, corporate: 0.25, healthcare: 'public', tuition: { public: 0, private: 400000 }, drivingAge: 18, drinkingAge: 18, retirementAge: 60, pensionReplacement: 0.7, unemployment: { rate: 0.4, months: 8 }, parentalLeaveWeeks: 16,
    culture: 'Where Europe meets Asia: tea, bazaars and high inflation.', nameCulture: 'turkish', languages: ['Turkish'], propertyTaxRate: 0.002, fuelPrice: 1.3 },
];

export const CITIES: City[] = [
  ...cities('us', [
    ['nyc', 'New York', 'city', 40.71, -74.0, 1.45, 1.25, 11000, 8300000, 65, ['finance', 'media', 'law', 'arts'], 'Humid continental', 'The city that never sleeps — finance, media and ambition.', true],
    ['la', 'Los Angeles', 'city', 34.05, -118.24, 1.3, 1.12, 8500, 3800000, 60, ['arts', 'media', 'tech'], 'Mediterranean, sunny', 'Sunshine, freeways and the entertainment industry.', true],
    ['austin', 'Austin', 'city', 30.27, -97.74, 1.0, 1.05, 4200, 980000, 75, ['tech', 'education', 'arts'], 'Hot subtropical', 'Live music, tech start-ups and breakfast tacos.'],
    ['bozeman', 'Bozeman', 'town', 45.68, -111.04, 0.95, 0.88, 4000, 56000, 88, ['healthcare', 'education', 'outdoors'], 'Alpine continental', 'A mountain college town near Yellowstone.'],
    ['taos', 'Taos', 'village', 36.41, -105.57, 0.85, 0.75, 2800, 6000, 85, ['arts', 'hospitality'], 'High desert', 'Adobe, art galleries and big skies.'],
  ]),
  ...cities('ca', [
    ['toronto', 'Toronto', 'city', 43.65, -79.38, 1.2, 1.12, 8500, 2800000, 78, ['finance', 'tech', 'media'], 'Continental', 'Canada’s multicultural financial capital.'],
    ['vancouver', 'Vancouver', 'city', 49.28, -123.12, 1.25, 1.08, 9500, 680000, 76, ['tech', 'arts', 'trade'], 'Oceanic, rainy', 'Mountains meet ocean; expensive and beautiful.', true],
    ['banff', 'Banff', 'village', 51.18, -115.57, 1.0, 0.85, 7000, 8300, 92, ['hospitality', 'outdoors'], 'Alpine', 'A national-park village in the Rockies.'],
  ]),
  ...cities('gb', [
    ['london', 'London', 'city', 51.51, -0.13, 1.4, 1.3, 13000, 8900000, 68, ['finance', 'law', 'media', 'tech', 'arts'], 'Temperate oceanic', 'A global capital of finance, culture and drizzle.'],
    ['manchester', 'Manchester', 'city', 53.48, -2.24, 0.95, 0.95, 3800, 550000, 66, ['media', 'education', 'tech'], 'Temperate, wet', 'Music, football and northern grit.'],
    ['edinburgh', 'Edinburgh', 'city', 55.95, -3.19, 1.05, 1.0, 4600, 525000, 80, ['finance', 'education', 'tourism'], 'Cool oceanic', 'A medieval old town and a famous festival.'],
    ['york', 'York', 'town', 53.96, -1.08, 0.92, 0.88, 4000, 200000, 84, ['tourism', 'education'], 'Temperate', 'Roman walls and Viking history.'],
    ['cotswolds', 'Bibury', 'village', 51.76, -1.83, 0.95, 0.8, 4800, 600, 95, ['tourism', 'agriculture'], 'Temperate', 'A honey-stone Cotswold village.'],
  ]),
  ...cities('ie', [
    ['dublin', 'Dublin', 'city', 53.35, -6.26, 1.2, 1.1, 6500, 1200000, 72, ['tech', 'finance', 'pharma'], 'Mild oceanic', 'Tech giants, Georgian doors and lively pubs.', true],
    ['galway', 'Galway', 'town', 53.27, -9.05, 0.95, 0.88, 4000, 85000, 85, ['education', 'medtech', 'arts'], 'Wet oceanic', 'A bohemian harbour city on the Atlantic.', true],
  ]),
  ...cities('fr', [
    ['paris', 'Paris', 'city', 48.86, 2.35, 1.35, 1.25, 11000, 2100000, 66, ['finance', 'fashion', 'arts', 'tech'], 'Temperate', 'The City of Light: art, fashion and ambition.'],
    ['lyon', 'Lyon', 'city', 45.76, 4.84, 1.0, 1.0, 5200, 520000, 74, ['pharma', 'gastronomy', 'industry'], 'Semi-continental', 'France’s gastronomic capital.'],
    ['marseille', 'Marseille', 'city', 43.3, 5.37, 0.95, 0.92, 3800, 870000, 58, ['trade', 'tourism'], 'Mediterranean', 'A sun-drenched, gritty port city.', true],
    ['annecy', 'Annecy', 'town', 45.9, 6.13, 1.05, 0.95, 6000, 130000, 88, ['tourism', 'industry'], 'Alpine', 'Lakeside canals in the Alps.'],
    ['gordes', 'Gordes', 'village', 43.91, 5.2, 0.95, 0.75, 4500, 2000, 93, ['tourism', 'agriculture'], 'Mediterranean', 'A hilltop village above lavender fields.'],
  ]),
  ...cities('de', [
    ['berlin', 'Berlin', 'city', 52.52, 13.4, 1.05, 1.0, 5800, 3700000, 70, ['tech', 'arts', 'government'], 'Temperate', 'Creative, cheap(ish) and open all night.'],
    ['munich', 'Munich', 'city', 48.14, 11.58, 1.25, 1.18, 9500, 1500000, 86, ['engineering', 'finance', 'insurance'], 'Continental', 'Prosperous, Bavarian and close to the Alps.'],
    ['hamburg', 'Hamburg', 'city', 53.55, 9.99, 1.1, 1.08, 6500, 1850000, 78, ['trade', 'media', 'aerospace'], 'Oceanic', 'Germany’s gateway to the world.', true],
    ['heidelberg', 'Heidelberg', 'town', 49.4, 8.67, 0.98, 0.95, 5000, 160000, 88, ['education', 'science'], 'Temperate', 'Romantic university town on the Neckar.'],
  ]),
  ...cities('nl', [
    ['amsterdam', 'Amsterdam', 'city', 52.37, 4.9, 1.25, 1.1, 8000, 900000, 76, ['tech', 'finance', 'creative'], 'Oceanic', 'Canals, bikes and an international workforce.'],
    ['rotterdam', 'Rotterdam', 'city', 51.92, 4.48, 1.0, 1.0, 4500, 650000, 70, ['trade', 'logistics', 'architecture'], 'Oceanic', 'Europe’s largest port and modern skyline.'],
    ['delft', 'Delft', 'town', 52.01, 4.36, 0.98, 0.95, 5000, 105000, 88, ['engineering', 'education'], 'Oceanic', 'Blue pottery and a top technical university.'],
  ]),
  ...cities('es', [
    ['madrid', 'Madrid', 'city', 40.42, -3.7, 1.2, 1.15, 5000, 3300000, 76, ['finance', 'government', 'tech'], 'Hot-summer continental', 'Late nights, art museums and politics.'],
    ['barcelona', 'Barcelona', 'city', 41.39, 2.17, 1.2, 1.08, 5000, 1600000, 68, ['tourism', 'tech', 'design'], 'Mediterranean', 'Gaudí, beaches and start-ups.', true],
    ['valencia', 'Valencia', 'city', 39.47, -0.38, 0.92, 0.9, 2500, 800000, 78, ['agriculture', 'tourism', 'trade'], 'Mediterranean', 'Paella, oranges and sunshine.', true],
    ['ronda', 'Ronda', 'town', 36.74, -5.17, 0.8, 0.78, 1600, 34000, 88, ['tourism', 'agriculture'], 'Mediterranean', 'A white town perched on a gorge.'],
  ]),
  ...cities('it', [
    ['rome', 'Rome', 'city', 41.9, 12.5, 1.1, 1.02, 4500, 2800000, 68, ['government', 'tourism', 'arts'], 'Mediterranean', 'The Eternal City.'],
    ['milan', 'Milan', 'city', 45.46, 9.19, 1.25, 1.2, 6000, 1400000, 72, ['fashion', 'finance', 'design'], 'Humid subtropical', 'Italy’s capital of fashion and finance.'],
    ['florence', 'Florence', 'city', 43.77, 11.26, 1.08, 0.95, 4800, 370000, 78, ['tourism', 'arts', 'crafts'], 'Mediterranean', 'Cradle of the Renaissance.'],
    ['positano', 'Positano', 'village', 40.63, 14.48, 1.2, 0.8, 9000, 4000, 92, ['tourism'], 'Mediterranean', 'Pastel cliffs on the Amalfi coast.', true],
  ]),
  ...cities('se', [
    ['stockholm', 'Stockholm', 'city', 59.33, 18.07, 1.15, 1.1, 9000, 980000, 80, ['tech', 'finance', 'design'], 'Humid continental', 'A capital spread over fourteen islands.', true],
    ['gothenburg', 'Gothenburg', 'city', 57.71, 11.97, 1.0, 1.0, 6000, 600000, 80, ['automotive', 'trade'], 'Oceanic', 'Sweden’s industrial west-coast hub.', true],
  ]),
  ...cities('ch', [
    ['zurich', 'Zurich', 'city', 47.37, 8.54, 1.12, 1.1, 17000, 430000, 92, ['finance', 'insurance', 'tech'], 'Temperate, alpine', 'Banking, lakes and Alpine views.'],
    ['geneva', 'Geneva', 'city', 46.2, 6.14, 1.1, 1.08, 16000, 205000, 88, ['diplomacy', 'finance', 'luxury'], 'Temperate', 'Diplomats, watches and the UN.'],
  ]),
  ...cities('jp', [
    ['tokyo', 'Tokyo', 'city', 35.68, 139.69, 1.25, 1.2, 11000, 14000000, 95, ['tech', 'finance', 'media'], 'Humid subtropical', 'The world’s greatest metropolis.', true],
    ['osaka', 'Osaka', 'city', 34.69, 135.5, 1.0, 1.02, 6000, 2700000, 90, ['trade', 'manufacturing', 'gastronomy'], 'Humid subtropical', 'Street food, comedy and commerce.', true],
    ['kyoto', 'Kyoto', 'city', 35.01, 135.77, 1.0, 0.95, 6000, 1450000, 94, ['tourism', 'education', 'crafts'], 'Humid subtropical', 'Temples, tea houses and tradition.'],
    ['shirakawa', 'Shirakawa-go', 'village', 36.26, 136.91, 0.8, 0.75, 1200, 1600, 98, ['tourism', 'agriculture'], 'Snowy mountain', 'Thatched farmhouses in a mountain valley.'],
  ]),
  ...cities('kr', [
    ['seoul', 'Seoul', 'city', 37.57, 126.98, 1.2, 1.15, 12000, 9700000, 90, ['tech', 'media', 'finance'], 'Humid continental', 'K-pop, chaebols and 24-hour energy.'],
    ['busan', 'Busan', 'city', 35.18, 129.08, 0.95, 0.95, 5000, 3400000, 88, ['trade', 'tourism', 'shipbuilding'], 'Humid subtropical', 'Beaches, mountains and a giant port.', true],
  ]),
  ...cities('au', [
    ['sydney', 'Sydney', 'city', -33.87, 151.21, 1.25, 1.12, 9500, 5300000, 82, ['finance', 'tourism', 'media'], 'Humid subtropical', 'Harbour, beaches and a famous opera house.', true],
    ['melbourne', 'Melbourne', 'city', -37.81, 144.96, 1.1, 1.05, 6500, 5000000, 82, ['education', 'arts', 'finance'], 'Oceanic', 'Coffee, laneways and four seasons in a day.', true],
    ['byron', 'Byron Bay', 'town', -28.64, 153.61, 1.15, 0.85, 9000, 35000, 88, ['tourism', 'wellness'], 'Subtropical', 'Surf, yoga and lighthouse sunrises.', true],
  ]),
  ...cities('br', [
    ['saopaulo', 'São Paulo', 'city', -23.55, -46.63, 1.2, 1.25, 2200, 12300000, 52, ['finance', 'industry', 'media'], 'Subtropical', 'South America’s economic powerhouse.'],
    ['rio', 'Rio de Janeiro', 'city', -22.91, -43.17, 1.12, 1.05, 2300, 6700000, 48, ['tourism', 'energy', 'media'], 'Tropical', 'Carnival, Copacabana and Christ the Redeemer.', true],
    ['floripa', 'Florianópolis', 'town', -27.6, -48.55, 1.0, 0.95, 2000, 520000, 70, ['tech', 'tourism'], 'Subtropical', 'An island of beaches and start-ups.', true],
  ]),
  ...cities('mx', [
    ['cdmx', 'Mexico City', 'city', 19.43, -99.13, 1.2, 1.25, 2300, 9200000, 55, ['finance', 'government', 'media'], 'Subtropical highland', 'A vast capital of art, food and history.'],
    ['guadalajara', 'Guadalajara', 'city', 20.66, -103.35, 1.0, 1.0, 1500, 1400000, 58, ['tech', 'manufacturing'], 'Subtropical', 'Mariachi, tequila and Mexico’s Silicon Valley.'],
    ['oaxaca', 'Oaxaca', 'town', 17.07, -96.73, 0.8, 0.75, 1000, 270000, 70, ['tourism', 'crafts', 'agriculture'], 'Tropical highland', 'Mezcal, mole and indigenous culture.'],
  ]),
  ...cities('in', [
    ['mumbai', 'Mumbai', 'city', 19.08, 72.88, 1.3, 1.3, 4000, 12400000, 62, ['finance', 'media', 'trade'], 'Tropical', 'Bollywood, finance and endless energy.', true],
    ['bangalore', 'Bengaluru', 'city', 12.97, 77.59, 1.1, 1.3, 1500, 8400000, 70, ['tech', 'education'], 'Tropical savanna', 'India’s tech capital.'],
    ['delhi', 'New Delhi', 'city', 28.61, 77.21, 1.1, 1.15, 1800, 16700000, 55, ['government', 'trade'], 'Semi-arid', 'Seat of government and a historic metropolis.'],
    ['hampi', 'Hampi', 'village', 15.34, 76.46, 0.7, 0.6, 400, 3000, 85, ['tourism', 'agriculture'], 'Tropical', 'Boulder-strewn ruins of an ancient empire.'],
  ]),
  ...cities('ma', [
    ['casablanca', 'Casablanca', 'city', 33.57, -7.59, 1.15, 1.2, 1500, 3350000, 62, ['finance', 'trade', 'industry'], 'Mediterranean', 'Morocco’s economic heart on the Atlantic.', true],
    ['marrakesh', 'Marrakesh', 'city', 31.63, -8.01, 1.0, 0.95, 1300, 930000, 70, ['tourism', 'crafts'], 'Hot semi-arid', 'Red-walled medina beneath the Atlas mountains.'],
    ['chefchaouen', 'Chefchaouen', 'town', 35.17, -5.27, 0.8, 0.7, 700, 42000, 88, ['tourism', 'agriculture'], 'Mediterranean mountain', 'The blue pearl of the Rif mountains.'],
  ]),
  ...cities('dz', [
    ['algiers', 'Algiers', 'city', 36.75, 3.06, 1.15, 1.2, 1500, 3400000, 68, ['government', 'energy', 'trade'], 'Mediterranean', 'Alger la Blanche — a white city over the bay.', true],
    ['oran', 'Oran', 'city', 35.7, -0.63, 1.0, 1.0, 1000, 1500000, 70, ['energy', 'trade', 'industry'], 'Semi-arid Mediterranean', 'Raï music, the Santa Cruz fort and the sea.', true],
    ['constantine', 'Constantine', 'city', 36.37, 6.61, 0.95, 0.95, 800, 950000, 74, ['education', 'industry'], 'Mediterranean', 'The city of bridges, built over a gorge.'],
    ['ghardaia', 'Ghardaïa', 'town', 32.49, 3.67, 0.8, 0.75, 500, 120000, 82, ['crafts', 'agriculture', 'tourism'], 'Hot desert', 'A Saharan oasis of the M’zab valley.'],
  ]),
  ...cities('eg', [
    ['cairo', 'Cairo', 'city', 30.04, 31.24, 1.15, 1.2, 800, 10000000, 62, ['government', 'tourism', 'media'], 'Hot desert', 'Pyramids, the Nile and a megacity’s roar.'],
    ['alexandria', 'Alexandria', 'city', 31.2, 29.92, 1.0, 0.95, 600, 5400000, 66, ['trade', 'education'], 'Mediterranean', 'Egypt’s pearl on the Mediterranean.', true],
  ]),
  ...cities('ng', [
    ['lagos', 'Lagos', 'city', 6.52, 3.38, 1.3, 1.35, 1500, 15400000, 45, ['finance', 'media', 'tech'], 'Tropical', 'Africa’s hustling megacity.', true],
    ['abuja', 'Abuja', 'city', 9.08, 7.4, 1.1, 1.15, 1200, 3800000, 60, ['government'], 'Tropical savanna', 'A planned capital in the heart of Nigeria.'],
  ]),
  ...cities('za', [
    ['capetown', 'Cape Town', 'city', -33.92, 18.42, 1.1, 1.05, 1800, 4700000, 50, ['tourism', 'tech', 'finance'], 'Mediterranean', 'Table Mountain over two oceans.', true],
    ['joburg', 'Johannesburg', 'city', -26.2, 28.05, 1.05, 1.15, 1000, 5600000, 42, ['finance', 'mining', 'media'], 'Subtropical highland', 'The City of Gold.'],
  ]),
  ...cities('ae', [
    ['dubai', 'Dubai', 'city', 25.2, 55.27, 1.15, 1.1, 4500, 3600000, 93, ['finance', 'tourism', 'trade', 'real estate'], 'Hot desert', 'Superlatives, skyscrapers and zero income tax.', true],
    ['abudhabi', 'Abu Dhabi', 'city', 24.45, 54.38, 1.05, 1.08, 3500, 1500000, 95, ['energy', 'government', 'finance'], 'Hot desert', 'The calm, oil-rich capital.', true],
  ]),
  ...cities('sg', [
    ['singapore', 'Singapore', 'city', 1.35, 103.82, 1.0, 1.0, 15000, 5900000, 97, ['finance', 'tech', 'trade'], 'Tropical rainforest', 'A garden city-state and Asian financial hub.', true],
  ]),
  ...cities('cn', [
    ['shanghai', 'Shanghai', 'city', 31.23, 121.47, 1.25, 1.3, 12000, 24800000, 88, ['finance', 'trade', 'tech'], 'Humid subtropical', 'The Bund, Pudong and relentless growth.', true],
    ['beijing', 'Beijing', 'city', 39.9, 116.41, 1.2, 1.25, 11000, 21800000, 88, ['government', 'tech', 'education'], 'Continental monsoon', 'Imperial history and modern power.'],
  ]),
  ...cities('tr', [
    ['istanbul', 'Istanbul', 'city', 41.01, 28.98, 1.2, 1.2, 1500, 15600000, 68, ['trade', 'tourism', 'finance'], 'Mediterranean', 'Two continents, one magnificent city.', true],
    ['ankara', 'Ankara', 'city', 39.93, 32.86, 0.95, 1.0, 900, 5700000, 74, ['government', 'education', 'defence'], 'Continental', 'Türkiye’s orderly capital.'],
  ]),
];

const countryMap = new Map(COUNTRIES.map((c) => [c.id, c]));
const cityMap = new Map(CITIES.map((c) => [c.id, c]));

export function getCountry(id: string): Country {
  const c = countryMap.get(id);
  if (!c) throw new Error(`Unknown country ${id}`);
  return c;
}
export function getCity(id: string): City {
  const c = cityMap.get(id);
  if (!c) throw new Error(`Unknown city ${id}`);
  return c;
}
export function citiesOf(countryId: string): City[] {
  return CITIES.filter((c) => c.countryId === countryId);
}
export function countryOfCity(cityId: string): Country {
  return getCountry(getCity(cityId).countryId);
}
export function capitalOf(countryId: string): City {
  return citiesOf(countryId)[0];
}

/** Great-circle distance in km. */
export function distanceKm(a: City, b: City): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Effective cost-of-living multiplier of a city (vs US average). */
export function cityCol(cityId: string): number {
  const city = getCity(cityId);
  return getCountry(city.countryId).col * city.col;
}
/** Effective wage multiplier of a city (vs US average). */
export function cityWage(cityId: string): number {
  const city = getCity(cityId);
  return getCountry(city.countryId).wage * city.wage;
}

/** Whether a citizen of `citizenships` can live/work freely in `countryId`. */
export function hasRightToWork(citizenships: string[], countryId: string): boolean {
  if (citizenships.includes(countryId)) return true;
  const target = getCountry(countryId);
  if (target.bloc === 'EU') return citizenships.some((c) => getCountry(c).bloc === 'EU');
  return false;
}
