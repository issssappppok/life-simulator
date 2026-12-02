// Vehicles, property types, furniture, renovations, businesses and stocks.

// ── Vehicles ─────────────────────────────────────────────────────────────────
export interface VehicleModel {
  id: string; make: string; model: string; category: 'bicycle' | 'ebike' | 'scooter' | 'motorcycle' | 'economy' | 'compact' | 'sedan' | 'suv' | 'ev' | 'pickup' | 'luxury' | 'sports' | 'supercar' | 'minivan';
  price: number; consumption: number; electric: boolean; reliability: number; safety: number; prestige: number; seats: number; needsLicense: boolean; description: string;
}
export const VEHICLE_MODELS: VehicleModel[] = [
  { id: 'bike_city', make: 'Pedalia', model: 'City Cruiser', category: 'bicycle', price: 450, consumption: 0, electric: false, reliability: 95, safety: 20, prestige: 5, seats: 1, needsLicense: false, description: 'A comfortable commuter bike with a basket.' },
  { id: 'bike_road', make: 'Pedalia', model: 'Aero Road', category: 'bicycle', price: 2200, consumption: 0, electric: false, reliability: 92, safety: 20, prestige: 20, seats: 1, needsLicense: false, description: 'Carbon road bike for weekend warriors.' },
  { id: 'ebike', make: 'Voltra', model: 'E-Commute', category: 'ebike', price: 2600, consumption: 0.5, electric: true, reliability: 85, safety: 25, prestige: 18, seats: 1, needsLicense: false, description: 'Effortless electric assistance up every hill.' },
  { id: 'scooter', make: 'Zippo', model: 'Urban 125', category: 'scooter', price: 3500, consumption: 2.5, electric: false, reliability: 80, safety: 25, prestige: 15, seats: 2, needsLicense: true, description: 'Nimble 125cc city scooter.' },
  { id: 'moto_naked', make: 'Raptor', model: 'Street 650', category: 'motorcycle', price: 8500, consumption: 4.5, electric: false, reliability: 78, safety: 20, prestige: 40, seats: 2, needsLicense: true, description: 'A punchy naked bike — fun and a little dangerous.' },
  { id: 'moto_tour', make: 'Raptor', model: 'Grand Tourer 1200', category: 'motorcycle', price: 21000, consumption: 5.5, electric: false, reliability: 82, safety: 25, prestige: 60, seats: 2, needsLicense: true, description: 'Long-distance touring in comfort.' },
  { id: 'car_economy', make: 'Kinto', model: 'Pico', category: 'economy', price: 16500, consumption: 5.2, electric: false, reliability: 85, safety: 60, prestige: 12, seats: 4, needsLicense: true, description: 'Cheap to buy, cheap to run, no frills.' },
  { id: 'car_compact', make: 'Halden', model: 'Civica', category: 'compact', price: 24500, consumption: 5.8, electric: false, reliability: 90, safety: 75, prestige: 25, seats: 5, needsLicense: true, description: 'The sensible, reliable hatchback everyone owns.' },
  { id: 'car_sedan', make: 'Halden', model: 'Accordo', category: 'sedan', price: 31000, consumption: 6.5, electric: false, reliability: 88, safety: 82, prestige: 35, seats: 5, needsLicense: true, description: 'A roomy family saloon.' },
  { id: 'car_minivan', make: 'Torvik', model: 'Familia', category: 'minivan', price: 38000, consumption: 8.0, electric: false, reliability: 84, safety: 85, prestige: 20, seats: 7, needsLicense: true, description: 'Seven seats and sliding doors for the school run.' },
  { id: 'car_suv', make: 'Torvik', model: 'Ridge', category: 'suv', price: 42000, consumption: 8.8, electric: false, reliability: 82, safety: 85, prestige: 45, seats: 5, needsLicense: true, description: 'Mid-size SUV for families and weekends away.' },
  { id: 'car_pickup', make: 'Torvik', model: 'Hauler', category: 'pickup', price: 47000, consumption: 11.5, electric: false, reliability: 80, safety: 78, prestige: 40, seats: 5, needsLicense: true, description: 'Tows boats, carries lumber, burns fuel.' },
  { id: 'car_ev', make: 'Lumen', model: 'Model E', category: 'ev', price: 41000, consumption: 16, electric: true, reliability: 80, safety: 90, prestige: 55, seats: 5, needsLicense: true, description: 'All-electric with a big touchscreen and cheap “fuel”.' },
  { id: 'car_ev_small', make: 'Voltra', model: 'Spark', category: 'ev', price: 27000, consumption: 14, electric: true, reliability: 82, safety: 78, prestige: 30, seats: 4, needsLicense: true, description: 'A small electric city car.' },
  { id: 'car_luxury', make: 'Esteva', model: 'Grand Sedan', category: 'luxury', price: 78000, consumption: 8.5, electric: false, reliability: 75, safety: 92, prestige: 80, seats: 5, needsLicense: true, description: 'Leather, silence and a badge that impresses.' },
  { id: 'car_luxury_suv', make: 'Esteva', model: 'Summit', category: 'luxury', price: 95000, consumption: 10.5, electric: false, reliability: 72, safety: 92, prestige: 85, seats: 7, needsLicense: true, description: 'A luxury SUV for those who have arrived.' },
  { id: 'car_sports', make: 'Corvan', model: 'GT-S', category: 'sports', price: 68000, consumption: 11, electric: false, reliability: 70, safety: 70, prestige: 85, seats: 2, needsLicense: true, description: 'A rear-wheel-drive coupé that loves corners.' },
  { id: 'car_super', make: 'Mirae', model: 'Vento V12', category: 'supercar', price: 320000, consumption: 17, electric: false, reliability: 60, safety: 75, prestige: 100, seats: 2, needsLicense: true, description: '0–100 in 2.9 seconds. Insurance not included.' },
];
export const VEHICLE_UPGRADES = [
  { id: 'audio', name: 'Premium sound system', cost: 1200, valueAdd: 400, prestige: 3, safety: 0 },
  { id: 'tune', name: 'Performance tune', cost: 2500, valueAdd: 500, prestige: 6, safety: -5 },
  { id: 'safety', name: 'Advanced safety package', cost: 1800, valueAdd: 900, prestige: 1, safety: 10 },
  { id: 'wheels', name: 'Alloy wheels & tyres', cost: 1600, valueAdd: 600, prestige: 4, safety: 3 },
  { id: 'detail', name: 'Full detailing & ceramic coat', cost: 700, valueAdd: 300, prestige: 2, safety: 0 },
];

// ── Housing ──────────────────────────────────────────────────────────────────
export interface PropertyKind { id: string; label: string; sizeRange: [number, number]; mult: number; bedrooms: [number, number]; allowed: ('city' | 'town' | 'village')[]; }
export const PROPERTY_KINDS: PropertyKind[] = [
  { id: 'studio', label: 'Studio flat', sizeRange: [22, 38], mult: 1.1, bedrooms: [0, 0], allowed: ['city', 'town'] },
  { id: 'apartment', label: 'Apartment', sizeRange: [45, 95], mult: 1.0, bedrooms: [1, 3], allowed: ['city', 'town', 'village'] },
  { id: 'condo', label: 'Modern condo', sizeRange: [60, 120], mult: 1.15, bedrooms: [1, 3], allowed: ['city'] },
  { id: 'townhouse', label: 'Townhouse', sizeRange: [90, 160], mult: 1.0, bedrooms: [2, 4], allowed: ['city', 'town'] },
  { id: 'house', label: 'Detached house', sizeRange: [120, 240], mult: 0.95, bedrooms: [3, 5], allowed: ['city', 'town', 'village'] },
  { id: 'cottage', label: 'Cottage', sizeRange: [70, 130], mult: 0.9, bedrooms: [2, 3], allowed: ['town', 'village'] },
  { id: 'farmhouse', label: 'Farmhouse with land', sizeRange: [150, 300], mult: 0.65, bedrooms: [3, 6], allowed: ['village'] },
  { id: 'penthouse', label: 'Penthouse', sizeRange: [140, 320], mult: 1.8, bedrooms: [2, 5], allowed: ['city'] },
  { id: 'villa', label: 'Luxury villa', sizeRange: [280, 650], mult: 1.5, bedrooms: [4, 8], allowed: ['city', 'town', 'village'] },
  { id: 'land', label: 'Building plot', sizeRange: [400, 1500], mult: 0.12, bedrooms: [0, 0], allowed: ['town', 'village', 'city'] },
];
export const FURNITURE_SLOTS = [
  { slot: 'bed', label: 'Bed', base: 400 },
  { slot: 'sofa', label: 'Sofa', base: 600 },
  { slot: 'dining', label: 'Dining set', base: 450 },
  { slot: 'tv', label: 'TV & entertainment', base: 500 },
  { slot: 'kitchen', label: 'Kitchen appliances', base: 900 },
  { slot: 'office', label: 'Desk & office chair', base: 350 },
  { slot: 'decor', label: 'Art & décor', base: 300 },
  { slot: 'garden', label: 'Garden & patio', base: 500 },
  { slot: 'gym', label: 'Home gym', base: 800 },
  { slot: 'smart', label: 'Smart-home system', base: 700 },
];
export const FURNITURE_TIERS = [
  { tier: 1, label: 'Basic', mult: 1, comfort: 3 },
  { tier: 2, label: 'Mid-range', mult: 2.5, comfort: 6 },
  { tier: 3, label: 'Premium', mult: 6, comfort: 9 },
  { tier: 4, label: 'Designer', mult: 15, comfort: 12 },
];
export const RENOVATIONS = [
  { id: 'paint', name: 'Repaint & refresh', costPerSqm: 25, condition: 15, quality: 3, months: 0 },
  { id: 'kitchen', name: 'New kitchen', costPerSqm: 0, flat: 25000, condition: 10, quality: 10, months: 1 },
  { id: 'bathroom', name: 'Bathroom remodel', costPerSqm: 0, flat: 15000, condition: 8, quality: 8, months: 1 },
  { id: 'insulation', name: 'Insulation & windows', costPerSqm: 90, condition: 10, quality: 6, months: 1 },
  { id: 'full', name: 'Full renovation', costPerSqm: 600, condition: 60, quality: 20, months: 4 },
  { id: 'extension', name: 'Add an extension (+25 m²)', costPerSqm: 0, flat: 70000, condition: 5, quality: 5, months: 5, size: 25 },
  { id: 'pool', name: 'Swimming pool', costPerSqm: 0, flat: 45000, condition: 0, quality: 8, months: 2 },
  { id: 'solar', name: 'Solar panels', costPerSqm: 0, flat: 14000, condition: 2, quality: 4, months: 1 },
];
export const HOUSE_PLANS = [
  { id: 'compact', name: 'Compact family home', size: 110, bedrooms: 3, costPerSqm: 1900, quality: 60, months: 9 },
  { id: 'modern', name: 'Modern architect house', size: 180, bedrooms: 4, costPerSqm: 2800, quality: 80, months: 12 },
  { id: 'luxury', name: 'Luxury villa', size: 380, bedrooms: 6, costPerSqm: 4200, quality: 95, months: 16 },
];

// ── Businesses ───────────────────────────────────────────────────────────────
export interface BusinessType {
  id: string; name: string; industry: string; startup: number; rentMonthly: number; baseRevenue: number; cogs: number; wagePerEmployee: number;
  skills: string[]; sensitivity: number; minEmployees: number; maxEmployees: number; scale: number; risk: number; description: string;
}
export const BUSINESS_TYPES: BusinessType[] = [
  { id: 'cafe', name: 'Café', industry: 'hospitality', startup: 60000, rentMonthly: 3500, baseRevenue: 22000, cogs: 0.32, wagePerEmployee: 2600, skills: ['cooking', 'business'], sensitivity: 0.5, minEmployees: 1, maxEmployees: 12, scale: 0.7, risk: 0.5, description: 'Coffee, pastries and regulars.' },
  { id: 'restaurant', name: 'Restaurant', industry: 'hospitality', startup: 180000, rentMonthly: 7000, baseRevenue: 65000, cogs: 0.33, wagePerEmployee: 2800, skills: ['cooking', 'leadership'], sensitivity: 0.65, minEmployees: 4, maxEmployees: 30, scale: 0.75, risk: 0.65, description: 'High risk, high reward — most close within three years.' },
  { id: 'bakery', name: 'Bakery', industry: 'hospitality', startup: 75000, rentMonthly: 3000, baseRevenue: 25000, cogs: 0.3, wagePerEmployee: 2500, skills: ['cooking'], sensitivity: 0.3, minEmployees: 1, maxEmployees: 10, scale: 0.6, risk: 0.4, description: 'Up at 4am for fresh bread.' },
  { id: 'retail', name: 'Boutique Shop', industry: 'retail', startup: 90000, rentMonthly: 4500, baseRevenue: 30000, cogs: 0.5, wagePerEmployee: 2400, skills: ['business', 'charisma'], sensitivity: 0.6, minEmployees: 1, maxEmployees: 15, scale: 0.7, risk: 0.5, description: 'Curated products in a prime location.' },
  { id: 'ecommerce', name: 'Online Store', industry: 'retail', startup: 20000, rentMonthly: 500, baseRevenue: 12000, cogs: 0.45, wagePerEmployee: 3200, skills: ['business', 'programming'], sensitivity: 0.45, minEmployees: 0, maxEmployees: 25, scale: 1.0, risk: 0.45, description: 'Sell to the world from your spare room.' },
  { id: 'startup', name: 'Tech Start-up', industry: 'tech', startup: 50000, rentMonthly: 2500, baseRevenue: 9000, cogs: 0.15, wagePerEmployee: 9000, skills: ['programming', 'business'], sensitivity: 0.55, minEmployees: 1, maxEmployees: 120, scale: 1.4, risk: 0.8, description: 'Build software, burn cash, chase hyper-growth.' },
  { id: 'consulting', name: 'Consulting Firm', industry: 'business', startup: 15000, rentMonthly: 2000, baseRevenue: 20000, cogs: 0.05, wagePerEmployee: 8000, skills: ['business', 'charisma'], sensitivity: 0.5, minEmployees: 0, maxEmployees: 60, scale: 1.0, risk: 0.35, description: 'Sell expertise by the day.' },
  { id: 'construction', name: 'Construction Company', industry: 'construction', startup: 120000, rentMonthly: 3000, baseRevenue: 70000, cogs: 0.55, wagePerEmployee: 4200, skills: ['mechanical', 'leadership'], sensitivity: 0.8, minEmployees: 3, maxEmployees: 80, scale: 0.9, risk: 0.55, description: 'Build homes and win contracts.' },
  { id: 'gym', name: 'Fitness Studio', industry: 'services', startup: 110000, rentMonthly: 6000, baseRevenue: 30000, cogs: 0.1, wagePerEmployee: 3000, skills: ['athletics', 'business'], sensitivity: 0.45, minEmployees: 2, maxEmployees: 20, scale: 0.7, risk: 0.5, description: 'Memberships, classes and personal training.' },
  { id: 'agency', name: 'Real Estate Agency', industry: 'real estate', startup: 40000, rentMonthly: 3500, baseRevenue: 35000, cogs: 0.1, wagePerEmployee: 4000, skills: ['charisma', 'business'], sensitivity: 0.85, minEmployees: 1, maxEmployees: 40, scale: 0.9, risk: 0.55, description: 'Commission on every sale — booms and busts with the market.' },
  { id: 'salon', name: 'Hair & Beauty Salon', industry: 'services', startup: 50000, rentMonthly: 3000, baseRevenue: 18000, cogs: 0.15, wagePerEmployee: 2500, skills: ['art', 'charisma'], sensitivity: 0.35, minEmployees: 1, maxEmployees: 12, scale: 0.6, risk: 0.4, description: 'Loyal clients and steady bookings.' },
  { id: 'clinic', name: 'Private Clinic', industry: 'healthcare', startup: 300000, rentMonthly: 9000, baseRevenue: 90000, cogs: 0.2, wagePerEmployee: 7000, skills: ['medicine', 'business'], sensitivity: 0.15, minEmployees: 3, maxEmployees: 50, scale: 0.9, risk: 0.3, description: 'Requires medical qualifications. Recession-proof.' },
];

// ── Stock market ─────────────────────────────────────────────────────────────
export const STOCK_SEEDS: { symbol: string; name: string; sector: string; price: number; drift: number; vol: number; div: number }[] = [
  { symbol: 'WIDX', name: 'World Index Fund', sector: 'Index fund', price: 100, drift: 0.07, vol: 0.15, div: 0.018 },
  { symbol: 'BOND', name: 'Global Bond Fund', sector: 'Bonds', price: 50, drift: 0.03, vol: 0.05, div: 0.03 },
  { symbol: 'NXR', name: 'Nexora Systems', sector: 'Technology', price: 180, drift: 0.11, vol: 0.32, div: 0 },
  { symbol: 'QAR', name: 'Quantum Arc', sector: 'Technology', price: 42, drift: 0.13, vol: 0.55, div: 0 },
  { symbol: 'HLX', name: 'Helix Pharma', sector: 'Healthcare', price: 95, drift: 0.07, vol: 0.24, div: 0.015 },
  { symbol: 'BWE', name: 'Brightwave Energy', sector: 'Energy', price: 64, drift: 0.05, vol: 0.28, div: 0.04 },
  { symbol: 'MBK', name: 'Meridian Bank', sector: 'Financials', price: 58, drift: 0.06, vol: 0.27, div: 0.035 },
  { symbol: 'VDF', name: 'Verdant Foods', sector: 'Consumer staples', price: 72, drift: 0.05, vol: 0.14, div: 0.03 },
  { symbol: 'SKY', name: 'Skyline REIT', sector: 'Real estate', price: 34, drift: 0.05, vol: 0.2, div: 0.05 },
  { symbol: 'ORB', name: 'Orbit Motors', sector: 'Automotive', price: 120, drift: 0.09, vol: 0.45, div: 0 },
  { symbol: 'PLS', name: 'Pulse Media', sector: 'Communication', price: 88, drift: 0.08, vol: 0.3, div: 0.005 },
  { symbol: 'ATR', name: 'Atlas Retail', sector: 'Consumer discretionary', price: 150, drift: 0.07, vol: 0.25, div: 0.012 },
  { symbol: 'HBL', name: 'Harbor Logistics', sector: 'Industrials', price: 77, drift: 0.06, vol: 0.22, div: 0.022 },
  { symbol: 'ICI', name: 'Ironclad Industrial', sector: 'Industrials', price: 110, drift: 0.055, vol: 0.2, div: 0.025 },
  { symbol: 'CBT', name: 'Coinbit Trust', sector: 'Crypto', price: 25, drift: 0.15, vol: 0.85, div: 0 },
];
