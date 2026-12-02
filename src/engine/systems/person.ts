// Person generation: genetics, appearance, personality and NPC back-stories.
import type { Attributes, EduLevel, GameState, Gender, Orientation, Person, Personality, SkillId, HairStyle, Appearance, Degree } from '../types';
import { chance, gaussian, pick, pickN, rand, randInt, weightedPick } from '../rng';
import { clamp, newId } from '../util';
import { addYears, ageOn, dayFrom, yearOf } from '../time';
import { getCity, getCountry } from '../data/world';
import { NONBINARY_NAMES, poolFor } from '../data/names';
import { EYE_COLORS, HAIR_COLORS, INTERESTS, SKIN_TONES, TRAITS } from '../data/people';
import { CAREERS, EDU_RANK, type Career } from '../data/careers';
import { MAJORS, institutionsIn } from '../data/education';
import { ageOf, practice, wage } from './core';

const SKIN_RANGE: Record<string, [number, number]> = {
  anglo: [0, 7], french: [0, 7], german: [0, 3], dutch: [0, 4], spanish: [1, 5], italian: [1, 4], swedish: [0, 3],
  japanese: [1, 3], korean: [1, 3], portuguese: [1, 8], indian: [3, 7], maghreb: [2, 6], arabic: [2, 6], nigerian: [6, 9],
  southafrican: [2, 9], singapore: [1, 6], chinese: [1, 3], turkish: [2, 5],
};
const LIGHT_HAIR_CULTURES = ['anglo', 'german', 'dutch', 'swedish', 'french'];

export function cultureOf(countryId: string) {
  return getCountry(countryId).nameCulture;
}

export function randomName(g: GameState, culture: string, gender: Gender): string {
  const pool = poolFor(culture);
  if (gender === 'nonbinary') return chance(g, 0.5) ? pick(g, NONBINARY_NAMES) : pick(g, chance(g, 0.5) ? pool.male : pool.female);
  return pick(g, gender === 'male' ? pool.male : pool.female);
}
export function randomLastName(g: GameState, culture: string) {
  return pick(g, poolFor(culture).last);
}

export function randomPersonality(g: GameState): Personality {
  const v = () => Math.round(clamp(gaussian(g, 50, 18), 2, 98));
  return { openness: v(), conscientiousness: v(), extraversion: v(), agreeableness: v(), neuroticism: v() };
}

function inherit(g: GameState, a?: number, b?: number, mean = 50, sd = 15) {
  if (a === undefined || b === undefined) return Math.round(clamp(gaussian(g, mean, sd), 5, 98));
  const mid = (a + b) / 2;
  const regressed = mid + (mean - mid) * 0.3;
  return Math.round(clamp(gaussian(g, regressed, 10), 5, 99));
}

export function randomAttributes(g: GameState, father?: Person, mother?: Person): Attributes {
  const fa = father?.attributes;
  const ma = mother?.attributes;
  return {
    intelligence: inherit(g, fa?.intelligence, ma?.intelligence),
    creativity: inherit(g, fa?.creativity, ma?.creativity),
    athleticism: inherit(g, fa?.athleticism, ma?.athleticism),
    social: inherit(g, fa?.social, ma?.social),
    looks: inherit(g, fa?.looks, ma?.looks),
  };
}

export function randomAppearance(g: GameState, culture: string, gender: Gender, father?: Person, mother?: Person): Appearance {
  let skinTone: number;
  let hairColor: string;
  let eyeColor: string;
  if (father && mother) {
    const avg = (father.appearance.skinTone + mother.appearance.skinTone) / 2;
    skinTone = clamp(Math.round(avg + gaussian(g, 0, 0.6)), 0, SKIN_TONES.length - 1);
    const pa = chance(g, 0.5) ? father : mother;
    hairColor = pa.appearance.hairColor === '#9C9C9C' ? HAIR_COLORS[2].hex : pa.appearance.hairColor;
    if (['#3E66C6', '#E07AA8'].includes(hairColor)) hairColor = HAIR_COLORS[1].hex;
    // Brown eyes are dominant.
    const dark = [father.appearance.eyeColor, mother.appearance.eyeColor].filter((e) => ['#5B3A21', '#2E1C10'].includes(e));
    eyeColor = dark.length && chance(g, 0.75) ? dark[0] : pick(g, [father.appearance.eyeColor, mother.appearance.eyeColor]);
  } else {
    const [lo, hi] = SKIN_RANGE[culture] ?? [0, 9];
    skinTone = randInt(g, lo, hi);
    const light = LIGHT_HAIR_CULTURES.includes(culture) && skinTone <= 3;
    hairColor = light
      ? weightedPick(g, HAIR_COLORS.slice(0, 8), (h) => ({ black: 1, darkbrown: 3, brown: 4, lightbrown: 3, blonde: 3, platinum: 0.5, red: 0.6, auburn: 0.6 } as any)[h.id] ?? 0)!.hex
      : weightedPick(g, HAIR_COLORS.slice(0, 4), (h) => ({ black: 5, darkbrown: 4, brown: 1.5, lightbrown: 0.5 } as any)[h.id] ?? 0)!.hex;
    eyeColor = light
      ? weightedPick(g, EYE_COLORS, (e) => ({ brown: 3, darkbrown: 1, hazel: 2, green: 1.5, blue: 3, gray: 1, amber: 0.3 } as any)[e.id])!.hex
      : weightedPick(g, EYE_COLORS, (e) => ({ brown: 4, darkbrown: 5, hazel: 1, green: 0.3, blue: 0.2, gray: 0.1, amber: 0.5 } as any)[e.id])!.hex;
  }
  const baseHeight = gender === 'male' ? 176 : gender === 'female' ? 163 : 170;
  let heightCm = baseHeight + gaussian(g, 0, 6.5);
  if (father && mother) heightCm = (father.appearance.heightCm + mother.appearance.heightCm) / 2 + (gender === 'male' ? 6 : gender === 'female' ? -6 : 0) + gaussian(g, 0, 4);
  const maleStyles: HairStyle[] = ['buzz', 'short', 'side', 'curly', 'wavy', 'short', 'side'];
  const femaleStyles: HairStyle[] = ['long', 'bob', 'ponytail', 'bun', 'wavy', 'curly', 'braids', 'long'];
  let hairStyle = pick(g, gender === 'male' ? maleStyles : gender === 'female' ? femaleStyles : [...maleStyles, ...femaleStyles]);
  if (skinTone >= 6 && chance(g, 0.35)) hairStyle = gender === 'female' ? pick(g, ['afro', 'braids', 'curly'] as HairStyle[]) : pick(g, ['afro', 'buzz', 'curly'] as HairStyle[]);
  return {
    skinTone, hairColor, eyeColor, hairStyle, heightCm: Math.round(heightCm),
    facialHair: gender === 'male' && chance(g, 0.35) ? pick(g, ['stubble', 'beard', 'mustache'] as const) : 'none',
    glasses: chance(g, 0.22),
  };
}

const GROWTH: [number, number][] = [[0, 0.29], [1, 0.43], [2, 0.49], [5, 0.63], [8, 0.73], [10, 0.79], [12, 0.86], [14, 0.93], [16, 0.98], [18, 1]];
/** Height in cm at a given age (children grow toward their adult genetic height). */
export function heightAt(p: Person, age: number): number {
  if (age >= 18) return p.appearance.heightCm;
  for (let i = 1; i < GROWTH.length; i++) {
    const [a1, f1] = GROWTH[i];
    const [a0, f0] = GROWTH[i - 1];
    if (age <= a1) return p.appearance.heightCm * (f0 + ((f1 - f0) * (age - a0)) / (a1 - a0));
  }
  return p.appearance.heightCm;
}
export function healthyWeight(p: Person, age: number) {
  const h = heightAt(p, age) / 100;
  const bmi = age < 2 ? 16.5 : age < 12 ? 16 + age * 0.1 : age < 18 ? 18 + (age - 12) * 0.5 : 22;
  return bmi * h * h;
}
export function bmi(p: Person, age: number) {
  const h = heightAt(p, age) / 100;
  return p.health.weightKg / (h * h);
}

function randomOrientation(g: GameState): Orientation {
  const r = rand(g);
  return r < 0.9 ? 'straight' : r < 0.96 ? 'bi' : 'gay';
}

export interface PersonOpts {
  gender?: Gender;
  birthDay: number;
  cityId: string;
  nationality?: string;
  firstName?: string;
  lastName?: string;
  father?: Person;
  mother?: Person;
  culture?: string;
  orientation?: Orientation;
  tags?: string[];
  wealthTier?: number;   // 0-4 used for adult back-story
  setupAdult?: boolean;  // generate education / job / wealth for adults
  generation?: number;
}

export function createPerson(g: GameState, o: PersonOpts): Person {
  const city = getCity(o.cityId);
  const nationality = o.nationality ?? o.father?.nationality ?? o.mother?.nationality ?? city.countryId;
  const culture = o.culture ?? cultureOf(nationality);
  const gender: Gender = o.gender ?? (rand(g) < 0.495 ? 'male' : rand(g) < 0.985 ? 'female' : 'nonbinary');
  const id = newId(g, 'p');
  const appearance = randomAppearance(g, culture, gender, o.father, o.mother);
  const p: Person = {
    id,
    firstName: o.firstName ?? randomName(g, culture, gender),
    lastName: o.lastName ?? o.father?.lastName ?? o.mother?.lastName ?? randomLastName(g, culture),
    gender,
    orientation: o.orientation ?? randomOrientation(g),
    birthDay: o.birthDay,
    alive: true,
    nationality,
    citizenships: Array.from(new Set([nationality, ...(o.father?.citizenships ?? []), ...(o.mother?.citizenships ?? [])])),
    cityId: o.cityId,
    appearance,
    personality: randomPersonality(g),
    attributes: randomAttributes(g, o.father, o.mother),
    skills: {},
    traits: [],
    interests: pickN(g, INTERESTS, 3),
    health: { health: clamp(gaussian(g, 92, 5), 60, 100), fitness: 50, stress: 15, weightKg: 3.4, conditions: [], lastCheckupDay: null, addiction: { alcohol: 0, nicotine: 0, gambling: 0 }, injuries: 0 },
    happiness: 70,
    education: { level: 'none', current: null, courses: [], degrees: [], certs: [], hsGpa: null, testScore: null, extracurricular: 0, droppedOut: false },
    job: null,
    careerHistory: [],
    retired: false,
    fatherId: o.father?.id ?? null,
    motherId: o.mother?.id ?? null,
    partnerId: null,
    married: false,
    childrenIds: [],
    exIds: [],
    wealth: 0,
    goals: pickN(g, ['career', 'family', 'wealth', 'travel', 'fame', 'stability', 'adventure', 'knowledge', 'community'], 2),
    friendIds: [],
    pregnancy: null,
    offscreenPartner: null,
    offscreenChildren: 0,
    generation: o.generation ?? 0,
    householdWithPlayer: false,
    fame: 0,
    criminalRecord: 0,
    tags: o.tags ?? [],
  };
  // Personality-driven traits for NPCs (player picks their own).
  const tr: string[] = [];
  const P = p.personality;
  if (P.conscientiousness > 75) tr.push('organized');
  if (P.conscientiousness < 22) tr.push(chance(g, 0.5) ? 'lazy' : 'procrastinator');
  if (P.extraversion > 78) tr.push('charming');
  if (P.extraversion < 20) tr.push('shy');
  if (P.neuroticism > 78) tr.push('anxious');
  if (P.agreeableness < 20) tr.push('hot_headed');
  if (P.agreeableness > 80) tr.push('empathetic');
  if (chance(g, 0.08)) tr.push(pick(g, TRAITS).id);
  p.traits = Array.from(new Set(tr)).slice(0, 3);
  if (o.father) o.father.childrenIds.push(id);
  if (o.mother) o.mother.childrenIds.push(id);
  g.people[id] = p;

  const age = ageOn(p.birthDay, g.day);
  p.health.weightKg = healthyWeight(p, age) * clamp(gaussian(g, 1.04, 0.1), 0.85, 1.4);
  p.health.fitness = clamp(30 + p.attributes.athleticism * 0.4 + gaussian(g, 0, 10) - Math.max(0, age - 35) * 0.5);
  if (o.setupAdult !== false && age >= 6) setupBackstory(g, p, age, o.wealthTier ?? randInt(g, 1, 3));
  return p;
}

/** Plausible education, job, skills and wealth for an NPC of a given age. */
export function setupBackstory(g: GameState, p: Person, age: number, tier: number) {
  const iq = p.attributes.intelligence;
  const P = p.personality;
  // Childhood skills.
  const yearsLearning = Math.min(age, 22);
  practice(p, 'academic', yearsLearning * (1 + iq / 60));
  practice(p, 'math', yearsLearning * (0.6 + iq / 90));
  practice(p, 'writing', yearsLearning * 0.8);
  practice(p, 'athletics', yearsLearning * (0.4 + p.attributes.athleticism / 100));
  practice(p, 'charisma', yearsLearning * (0.3 + p.attributes.social / 100));
  for (const s of ['art', 'music', 'cooking'] as SkillId[]) if (chance(g, 0.35)) practice(p, s, randInt(g, 5, 25));
  if (age >= 18) practice(p, 'driving', 25);

  // Education attainment.
  let level: EduLevel = age >= 18 ? 'highschool' : age >= 12 ? 'primary' : 'none';
  if (age >= 18 && chance(g, 0.08 - tier * 0.015)) level = 'secondary';
  let degree: Degree | null = null;
  if (age >= 22) {
    const pUni = clamp(0.12 + tier * 0.12 + (iq - 50) / 120 + (P.conscientiousness - 50) / 300, 0.03, 0.92);
    if (chance(g, pUni)) {
      const major = weightedPick(g, MAJORS, (m) => (m.difficulty * 100 < iq + 25 + tier * 5 ? 1 : 0.1) * (m.years > 4 ? 0.35 : 1))!;
      const city = getCity(p.cityId);
      const insts = institutionsIn(city);
      const inst = insts.length ? pick(g, insts.filter((i) => i.kind === 'university').length ? insts.filter((i) => i.kind === 'university') : insts) : null;
      level = major.awards;
      degree = { level: major.awards, majorId: major.id, name: `${major.awards === 'professional' ? 'Doctor of' : 'Bachelor of'} ${major.name}`, institution: inst?.name ?? `University of ${city.name}`, tier: inst?.tier ?? 2, gpa: Math.round(clamp(gaussian(g, 2.4 + iq / 70, 0.4), 2, 4) * 10) / 10, year: yearOf(addYears(p.birthDay, 18 + major.years)) };
      p.education.degrees.push(degree);
      for (const s of major.skills) practice(p, s, 35);
      if (age >= 25 && major.awards === 'bachelor' && chance(g, 0.18 + tier * 0.04)) {
        level = 'master';
        p.education.degrees.push({ ...degree, level: 'master', name: `Master of ${major.name}`, year: degree.year + 2 });
        for (const s of major.skills) practice(p, s, 15);
      }
    } else if (chance(g, 0.3)) {
      level = 'vocational';
    }
  }
  p.education.level = level;
  if (age >= 18) p.education.hsGpa = Math.round(clamp(gaussian(g, 1.8 + iq / 55, 0.5), 1, 4) * 10) / 10;

  // Employment.
  const country = getCountry(getCity(p.cityId).countryId);
  if (age >= country.retirementAge + randInt(g, -3, 3)) {
    p.retired = true;
  } else if (age >= 18 && !(age < 23 && level === 'highschool' && chance(g, 0.3))) {
    const unemployedP = 0.05 + (tier === 0 ? 0.08 : 0) + g.economy.unemployment * 0.5;
    if (!chance(g, unemployedP) && !(p.gender !== 'male' && age > 30 && chance(g, 0.05))) assignNpcJob(g, p, age, tier);
  }
  // Wealth: savings proportional to income and age.
  const salary = p.job?.salary ?? wage(g, 30000, p.cityId);
  const working = Math.max(0, age - 22);
  const rate = clamp(0.03 + tier * 0.035 + (P.conscientiousness - 50) / 600, 0, 0.25);
  p.wealth = Math.round(salary * working * rate * (0.6 + rand(g) * 0.8) + (tier >= 4 ? wage(g, 400000, p.cityId) * rand(g) : 0));
  if (tier === 0) p.wealth = Math.round(p.wealth * 0.3);

  // Marital status.
  if (age >= 24 && chance(g, clamp((age - 22) / 18, 0, 0.62))) {
    p.married = chance(g, 0.75);
    const culture = cultureOf(p.nationality);
    p.offscreenPartner = `${randomName(g, culture, p.gender === 'male' ? 'female' : 'male')} ${p.lastName}`;
    if (age >= 28 && chance(g, 0.7)) p.offscreenChildren = randInt(g, 1, 3);
  }
}

export function eligibleCareers(p: Person, age: number): Career[] {
  return CAREERS.filter((c) => {
    if (c.special) return false;
    if (age < c.minAge) return false;
    if (EDU_RANK[p.education.level] < EDU_RANK[c.edu]) return false;
    if (c.majors && EDU_RANK[c.edu] >= EDU_RANK.bachelor) {
      const has = p.education.degrees.some((d) => d.majorId && c.majors!.includes(d.majorId));
      if (!has && c.certMode !== 'alternative') return false;
      if (!has && !c.certs?.some((x) => p.education.certs.includes(x))) return false;
    }
    if (c.certMode === 'required' && !c.certs?.every((x) => p.education.certs.includes(x))) return false;
    if (c.experienceFrom) return false;
    return true;
  });
}

/** Assign an NPC a believable job and seniority. */
export function assignNpcJob(g: GameState, p: Person, age: number, tier: number) {
  // NPCs in certified careers are assumed to have earned the certificate.
  let options = eligibleCareers(p, age);
  if (chance(g, 0.25)) {
    const certCareer = pick(g, CAREERS.filter((c) => c.certMode === 'required' && EDU_RANK[p.education.level] >= EDU_RANK[c.edu] && !c.special));
    if (certCareer?.certs) {
      p.education.certs.push(...certCareer.certs);
      options = [certCareer];
    }
  }
  if (!options.length) return;
  const city = getCity(p.cityId);
  const career = weightedPick(g, options, (c) => {
    let w = 1 + EDU_RANK[c.edu] * 0.5;
    if (city.industries.includes(c.industry)) w *= 1.8;
    if (tier <= 1 && EDU_RANK[c.edu] <= 3) w *= 1.6;
    return w;
  })!;
  const years = Math.max(0, age - (EDU_RANK[p.education.level] >= 6 ? 23 : 19) - randInt(g, 0, 3));
  let level = 0;
  for (let i = 1; i < career.levels.length; i++) {
    if (years >= career.levels[i].years * (0.9 + rand(g) * 0.8) && chance(g, 0.7 + (p.personality.conscientiousness - 50) / 200)) level = i;
    else break;
  }
  const lv = career.levels[level];
  for (const s of career.skills) practice(p, s, 15 + years * 3);
  p.job = {
    careerId: career.id, level, title: lv.title, employer: employerName(g, career.industry, p.cityId), industry: career.industry,
    salary: Math.round(wage(g, lv.salary, p.cityId) * (0.85 + rand(g) * 0.3)), hoursPerWeek: career.hours, vacationDays: 20, vacationUsed: 0,
    remote: false, partTime: false, startDay: g.day - Math.min(years, 8) * 365, levelStartDay: g.day - randInt(g, 0, 700),
    performance: Math.round(clamp(gaussian(g, 60, 12))), nextReviewDay: g.day + randInt(g, 30, 360), poorReviews: 0, onPIP: false,
    managerId: null, colleagueIds: [], benefits: chance(g, career.benefits),
  };
}

const EMPLOYER_PARTS: Record<string, [string[], string[]]> = {
  tech: [['Nexora', 'Bluepeak', 'Quantix', 'Lumio', 'Cobalt', 'Vertex', 'Pixelwave', 'Stackline', 'Cloudnest', 'Brightloop'], ['Labs', 'Systems', 'Technologies', 'Software', 'AI', 'Digital']],
  healthcare: [['St. Mary’s', 'Riverside', 'Mercy', 'Central', 'Northgate', 'Royal', 'Hope Valley', 'Unity'], ['Hospital', 'Medical Centre', 'Health Clinic', 'Care Group']],
  finance: [['Meridian', 'Sterling', 'Ashford', 'Crown', 'Harbour', 'Summit', 'Oakridge', 'Granite'], ['Capital', 'Partners', 'Bank', 'Financial', 'Securities', 'Advisors']],
  business: [['Atlas', 'Pinnacle', 'Keystone', 'Northstar', 'Evergreen', 'Beacon', 'Horizon'], ['Group', 'Consulting', 'Holdings', 'Corporation', 'Associates']],
  law: [['Hartley', 'Whitmore', 'Castellan', 'Pemberton', 'Lyle & Grant', 'Blackwood'], ['LLP', 'Legal', 'Law Chambers', '& Partners']],
  education: [['Greenfield', 'Westbrook', 'Lincoln', 'Maple', 'St. Anne’s', 'Hillcrest'], ['Academy', 'High School', 'Primary School', 'College', 'Learning Centre']],
  government: [['Ministry of', 'Department of', 'Office of', 'Agency for'], ['Finance', 'Transport', 'Health', 'Interior', 'Education', 'Environment']],
  'public safety': [['City', 'Metropolitan', 'County', 'Regional'], ['Police Service', 'Fire Service', 'Security Services']],
  engineering: [['Arcadia', 'Ironbridge', 'Strata', 'Meridian', 'Titan', 'Fulcrum'], ['Engineering', 'Design Group', 'Infrastructure', 'Dynamics']],
  science: [['Helix', 'Nova', 'Polaris', 'Genome', 'Quantum'], ['Research Institute', 'Laboratories', 'BioSciences']],
  trades: [['Reliable', 'Precision', 'Ace', 'Pro', 'Hometown'], ['Electrical', 'Plumbing', 'Services', 'Builders', 'Auto Repair']],
  construction: [['Bedrock', 'Skyline', 'Cornerstone', 'Steelframe'], ['Construction', 'Builders', 'Contracting']],
  transport: [['SwiftLine', 'Orbit', 'CargoMax', 'TransGlobal', 'AirMeridian'], ['Logistics', 'Freight', 'Airways', 'Express']],
  manufacturing: [['Ironclad', 'Forgeworks', 'Apex', 'Precision'], ['Manufacturing', 'Industries', 'Works']],
  agriculture: [['Green Acres', 'Sunfield', 'Valley', 'Harvest Moon'], ['Farm', 'Agriculture Co-op', 'Growers']],
  hospitality: [['The Golden', 'Olive &', 'Blue', 'Grand', 'Copper'], ['Spoon', 'Thyme', 'Bistro', 'Hotel', 'Kitchen', 'Lounge']],
  retail: [['Atlas', 'Market', 'Urban', 'Fresh', 'Corner'], ['Retail', 'Store', 'Outfitters', 'Supermarket']],
  services: [['Sparkle', 'Prime', 'Style', 'Fit'], ['Services', 'Studio', 'Salon', 'Club']],
  media: [['Pulse', 'Daily', 'Silverline', 'Echo', 'Lighthouse'], ['Media', 'Times', 'Studios', 'Broadcasting', 'Press']],
  arts: [['Independent', 'Self-employed', 'Freelance'], ['']],
  sports: [['City', 'United', 'Athletic', 'Rovers', 'FC'], ['Club', 'Sports Club', 'Athletics']],
  'real estate': [['Keystone', 'Homeward', 'Prime', 'Cityscape'], ['Realty', 'Properties', 'Estates']],
};
export function employerName(g: GameState, industry: string, cityId: string): string {
  const parts = EMPLOYER_PARTS[industry] ?? EMPLOYER_PARTS.business;
  const a = pick(g, parts[0]);
  const b = pick(g, parts[1]);
  if (industry === 'arts') return 'Self-employed';
  if (industry === 'government') return `${a} ${b}`;
  if (industry === 'public safety' || industry === 'sports') return `${getCity(cityId).name} ${b}`;
  return `${a} ${b}`.trim();
}

/** Birth day for someone of a given age (random day within the year). */
export function birthDayForAge(g: GameState, age: number): number {
  return g.day - Math.round(age * 365.25) - randInt(g, 0, 364);
}

export function createAdultNpc(g: GameState, cityId: string, minAge: number, maxAge: number, extra: Partial<PersonOpts> = {}): Person {
  const age = randInt(g, minAge, maxAge);
  return createPerson(g, { birthDay: birthDayForAge(g, age), cityId, ...extra });
}

export const ageOfPerson = ageOf;
export const yearsSince = (g: GameState, day: number) => (g.day - day) / 365.25;
export { dayFrom };
