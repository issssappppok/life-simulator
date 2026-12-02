// ─────────────────────────────────────────────────────────────────────────────
// Core data model for the Life Simulator engine.
// Everything in GameState is plain serialisable data (no classes, Maps or
// functions) so a save file is simply the JSON of the state.
// Monetary values are stored internally in "USD-equivalent" units and are
// converted to the local currency of the player's country only for display.
// ─────────────────────────────────────────────────────────────────────────────

export type Id = string;
export type Gender = 'male' | 'female' | 'nonbinary';
export type Orientation = 'straight' | 'gay' | 'bi';
export type GameMode = 'normal' | 'sandbox' | 'legacy' | 'realistic';
export type LifeStage =
  | 'infant' | 'child' | 'teen' | 'youngAdult' | 'adult' | 'middleAge' | 'senior' | 'elderly';

export type SkillId =
  | 'academic' | 'math' | 'science' | 'writing' | 'programming' | 'business' | 'medicine'
  | 'law' | 'engineering' | 'cooking' | 'music' | 'art' | 'athletics' | 'mechanical'
  | 'charisma' | 'leadership' | 'driving';

export type HairStyle =
  | 'bald' | 'buzz' | 'short' | 'side' | 'curly' | 'afro' | 'wavy' | 'bob' | 'long' | 'ponytail' | 'bun' | 'braids';

export interface Appearance {
  skinTone: number;          // index into SKIN_TONES
  hairColor: string;         // hex
  hairStyle: HairStyle;
  eyeColor: string;          // hex
  heightCm: number;
  facialHair: 'none' | 'stubble' | 'beard' | 'mustache';
  glasses: boolean;
}

export interface Personality {
  openness: number;          // 0-100 (Big Five)
  conscientiousness: number;
  extraversion: number;
  agreeableness: number;
  neuroticism: number;
}

export interface Attributes {
  intelligence: number;      // 0-100 innate potential
  creativity: number;
  athleticism: number;
  social: number;
  looks: number;
}

export type ConditionId = string;
export interface Condition {
  id: ConditionId;
  onsetDay: number;
  severity: number;          // 0-100
  diagnosed: boolean;
  treated: boolean;          // on a treatment plan
  treatmentCost: number;     // monthly cost while treated (USD-eq, before price index)
}

export interface HealthState {
  health: number;            // overall physical health 0-100
  fitness: number;           // 0-100
  stress: number;            // 0-100
  weightKg: number;
  conditions: Condition[];
  lastCheckupDay: number | null;
  addiction: { alcohol: number; nicotine: number; gambling: number }; // 0-100 dependency
  injuries: number;          // lifetime count
}

export type EduLevel =
  | 'none' | 'primary' | 'secondary' | 'highschool' | 'vocational' | 'associate'
  | 'bachelor' | 'master' | 'doctorate' | 'professional';

export type EnrollmentKind =
  | 'kindergarten' | 'primary' | 'secondary' | 'highschool' | 'university' | 'college'
  | 'graduate' | 'course';

export interface Enrollment {
  kind: EnrollmentKind;
  institution: string;
  tier: number;              // 1 (basic) – 4 (elite)
  cityId: string;
  year: number;              // current year/grade in the programme (1-based)
  totalYears: number;        // for courses: weeks / 52
  majorId?: string;
  courseId?: string;
  awards?: EduLevel;         // degree level awarded on completion
  performance: number;       // 0-100 running performance
  termGrades: number[];      // finished term grades 0-100
  attendance: number;        // 0-100 running attendance
  absences: number;
  startDay: number;
  endDay?: number;           // courses end on a fixed day
  tuitionPerYear: number;    // USD-eq nominal
  weeklyHours: number;       // class time
  clubs: string[];
  track?: string;            // high-school track
  scholarship: number;       // fraction of tuition covered 0-1
}

export interface Degree {
  level: EduLevel;
  majorId?: string;
  name: string;
  institution: string;
  tier: number;
  gpa: number;               // 0-4
  year: number;
}

export interface CourseEnrollment { courseId: string; startDay: number; endDay: number; hoursPerWeek: number; }

export interface EducationState {
  level: EduLevel;
  current: Enrollment | null;
  courses: CourseEnrollment[];
  degrees: Degree[];
  certs: string[];
  hsGpa: number | null;
  testScore: number | null;  // standardised admissions test 400-1600
  extracurricular: number;   // 0-100 accumulated
  droppedOut: boolean;
}

export interface Job {
  careerId: string;
  level: number;             // index into career levels
  title: string;
  employer: string;
  industry: string;
  salary: number;            // annual, USD-eq nominal
  hoursPerWeek: number;
  vacationDays: number;
  vacationUsed: number;
  remote: boolean;
  partTime: boolean;
  startDay: number;
  levelStartDay: number;
  performance: number;       // 0-100
  nextReviewDay: number;
  poorReviews: number;
  onPIP: boolean;
  managerId: Id | null;
  colleagueIds: Id[];
  benefits: boolean;         // employer health insurance / pension match
  businessId?: Id;           // owner-operator of a player business
}

export interface CareerRecord {
  careerId: string;
  title: string;
  employer: string;
  startDay: number;
  endDay: number;
  reason: string;
  finalSalary: number;
}

export interface Person {
  id: Id;
  firstName: string;
  lastName: string;
  gender: Gender;
  orientation: Orientation;
  birthDay: number;
  alive: boolean;
  deathDay?: number;
  causeOfDeath?: string;
  nationality: string;
  citizenships: string[];
  cityId: string;
  appearance: Appearance;
  personality: Personality;
  attributes: Attributes;
  skills: Partial<Record<SkillId, number>>;
  traits: string[];
  interests: string[];
  health: HealthState;
  happiness: number;
  education: EducationState;
  job: Job | null;
  careerHistory: CareerRecord[];
  retired: boolean;
  fatherId: Id | null;
  motherId: Id | null;
  partnerId: Id | null;      // current romantic partner (any stage) — mirrors relationship
  married: boolean;
  childrenIds: Id[];
  exIds: Id[];
  wealth: number;            // NPC net liquid wealth (player uses Finances)
  goals: string[];
  friendIds: Id[];           // NPC ↔ NPC friendships
  pregnancy: { dueDay: number; otherParentId: Id | null; conceivedDay: number } | null;
  offscreenPartner: string | null; // NPCs' partners we don't simulate in detail
  offscreenChildren: number;
  generation: number;
  householdWithPlayer: boolean;
  fame: number;              // 0-100 public recognition
  criminalRecord: number;    // count of convictions
  tags: string[];            // 'classmate', 'colleague', 'neighbor', …
}

export type RelType =
  | 'acquaintance' | 'friend' | 'bestFriend' | 'dating' | 'partner' | 'engaged' | 'spouse'
  | 'ex' | 'exSpouse' | 'enemy' | 'family';

export interface Memory { day: number; text: string; impact: number; }

export interface Relationship {
  a: Id;
  b: Id;
  type: RelType;
  bond: number;              // -100..100
  romance: number;           // 0..100
  startedDay: number;
  lastInteractionDay: number;
  interactionsThisWeek: number;
  memories: Memory[];
  metAt: string;
  livingTogether: boolean;
  prenup: boolean;
}

export interface Loan {
  id: Id;
  kind: 'student' | 'personal' | 'auto' | 'mortgage' | 'business' | 'payday';
  label: string;
  principal: number;
  balance: number;
  rate: number;              // annual
  termMonths: number;
  monthlyPayment: number;
  startDay: number;
  collateralId: Id | null;
  missed: number;
  deferredUntil?: number;    // student loans in school
}

export interface Holding { shares: number; costBasis: number; }

export interface Txn { day: number; amount: number; label: string; category: string; }

export interface StatementLine { label: string; amount: number; category: string; }
export interface Statement {
  day: number;               // first day of the month the statement covers
  income: StatementLine[];
  expenses: StatementLine[];
  net: number;
}

export interface Finances {
  checking: number;
  savings: number;
  retirement: number;
  retirementRate: number;    // % of gross salary contributed (0-0.15)
  creditCard: { limit: number; balance: number; apr: number } | null;
  loans: Loan[];
  holdings: Record<string, Holding>;
  creditScore: number;
  missedPayments: number;
  bankruptcyDay: number | null;
  transactions: Txn[];
  statements: Statement[];
  pendingLines: StatementLine[];  // lines accumulated for the current month
  ytd: { gross: number; tax: number; capitalGains: number; other: number; year: number };
  taxHistory: { year: number; gross: number; tax: number; effective: number }[];
  netWorthHistory: { day: number; value: number }[];
  healthInsurance: 'none' | 'basic' | 'premium';
  lifeInsurance: boolean;
  subscriptions: string[];
  allowance: number;         // monthly allowance from parents (minors)
  parentSupport: number;     // monthly support from parents (students)
  unemployment: { monthly: number; monthsLeft: number } | null;
  pension: number;           // monthly state pension once retired
}

export interface Furniture { slot: string; tier: number; name: string; price: number; }

export interface Property {
  id: Id;
  kind: string;              // studio, apartment, condo, townhouse, house, villa, cottage, farmhouse, penthouse, land
  name: string;
  cityId: string;
  neighborhood: string;
  sizeSqm: number;
  bedrooms: number;
  condition: number;         // 0-100
  quality: number;           // build quality / finish 0-100
  value: number;             // current market value
  purchasePrice: number;
  purchaseDay: number;
  ownership: 'owned' | 'rented' | 'family';
  rent: number;              // monthly rent if rented by player
  tenant: { name: string; rent: number; since: number; reliability: number } | null;
  furniture: Furniture[];
  renovations: string[];
  construction: { completeDay: number; plan: string; cost: number } | null;
  leaseEndDay: number | null;
}

export interface Vehicle {
  id: Id;
  modelId: string;
  name: string;
  category: string;
  year: number;
  value: number;
  purchasePrice: number;
  purchaseDay: number;
  condition: number;         // 0-100
  mileageKm: number;
  upgrades: string[];
  insured: boolean;
  loanId: Id | null;
}

export interface Business {
  id: Id;
  typeId: string;
  name: string;
  cityId: string;
  foundedDay: number;
  cash: number;
  invested: number;
  employees: number;
  quality: number;           // 0-100
  reputation: number;        // 0-100
  marketing: number;         // monthly spend (USD-eq)
  pricing: 'budget' | 'standard' | 'premium';
  ownerHours: number;        // weekly hours the player works in it
  ownerSalary: number;       // monthly draw
  history: { day: number; revenue: number; profit: number }[];
  status: 'active' | 'closed' | 'sold';
  valuation: number;
}

export interface Economy {
  phase: 'expansion' | 'peak' | 'recession' | 'recovery';
  phaseMonths: number;
  inflation: number;         // annual, current
  interestRate: number;      // central bank rate
  unemployment: number;      // 0-1
  priceIndex: number;        // global price level (1.0 = 2026 prices)
  growth: number;            // annual GDP growth
  history: { day: number; phase: string; inflation: number; rate: number; unemployment: number }[];
  propertyIndex: Record<string, number>; // cityId → index multiplier
}

export interface Stock {
  symbol: string;
  name: string;
  sector: string;
  price: number;
  drift: number;
  vol: number;
  dividendYield: number;
  history: number[];         // weekly closes
  change30d: number;
}

export interface Market {
  stocks: Record<string, Stock>;
  lastWeekDay: number;
}

export interface JobListing {
  id: Id;
  careerId: string;
  level: number;
  title: string;
  employer: string;
  cityId: string;
  salary: number;
  hoursPerWeek: number;
  remote: boolean;
  partTime: boolean;
  postedDay: number;
  expiresDay: number;
  benefits: boolean;
  competition: number;       // 0-1 how many other applicants
}

export interface JobApplication {
  id: Id;
  listing: JobListing;
  day: number;
  status: 'pending' | 'interview' | 'offer' | 'rejected' | 'accepted' | 'declined' | 'withdrawn';
  interviewScore?: number;
  offerSalary?: number;
  offerVacation?: number;
}

export interface UniApplication {
  id: Id;
  institution: string;
  tier: number;
  cityId: string;
  majorId: string;
  program: 'bachelor' | 'master' | 'doctorate' | 'professional' | 'associate';
  tuitionPerYear: number;
  status: 'pending' | 'accepted' | 'rejected' | 'waitlisted' | 'enrolled' | 'declined';
  scholarship: number;
  appliedDay: number;
  decisionDay: number;
}

export interface Moodlet { id: string; label: string; value: number; expiresDay: number; }

export interface LogEntry {
  day: number;
  text: string;
  category: string;          // life, career, money, family, love, health, school, world, event
  importance: number;        // 0 trivial … 3 milestone
}

export interface ChoiceView {
  id: string;
  label: string;
  hint?: string;
  disabled?: string | null;  // reason if disabled
  tone?: 'good' | 'bad' | 'neutral' | 'risky';
}

export interface EventInstance {
  uid: Id;
  defId: string;
  day: number;
  title: string;
  body: string;
  category: string;
  npcId?: Id;
  params: Record<string, any>;
  choices: ChoiceView[];
  input?: { label: string; default: string } | null;
}

export interface ScheduledEvent { day: number; defId: string; params: Record<string, any>; }

export interface GameSettings {
  difficulty: number;        // cost / harshness multiplier (1 normal, 1.2 realistic)
  eventFrequency: number;    // 0.5 – 2
  autosaveMonths: number;    // autosave every n in-game months (0 = off)
  pauseOnEvents: boolean;
  startingMoney?: number;
}

export interface LineageEntry {
  personId: Id;
  name: string;
  birthDay: number;
  deathDay: number;
  causeOfDeath: string;
  netWorth: number;
  career: string;
  education: string;
  children: number;
  generation: number;
  summary: string;
}

export interface Tradition { id: string; label: string; startedDay: number; lastHeldDay: number; }

export interface Trip { cityId: string; startDay: number; endDay: number; cost: number; }

export interface GameState {
  meta: {
    id: Id;
    saveVersion: number;
    mode: GameMode;
    createdAt: number;
    playTimeMs: number;
    generation: number;
    familyName: string;
  };
  settings: GameSettings;
  rng: number;
  nextId: number;
  day: number;
  hour: number;
  startDay: number;
  playerId: Id;
  people: Record<Id, Person>;
  rels: Record<string, Relationship>;
  finances: Finances;
  habits: Habits;
  properties: Record<Id, Property>;
  residenceId: Id | null;
  vehicles: Record<Id, Vehicle>;
  businesses: Record<Id, Business>;
  economy: Economy;
  market: Market;
  jobMarket: { refreshedDay: number; listings: JobListing[] };
  propertyMarket: { refreshedDay: number; cityId: string; listings: Property[] };
  applications: JobApplication[];
  uniApplications: UniApplication[];
  scheduled: ScheduledEvent[];
  pendingEvents: EventInstance[];
  cooldowns: Record<string, number>;
  flags: Record<string, any>;
  log: LogEntry[];
  moodlets: Moodlet[];
  week: { startDay: number; usedHours: number };
  achievements: Record<string, number>;
  lineage: LineageEntry[];
  will: { heirId: Id | null; split: 'equal' | 'heir' | 'charity' };
  traditions: Tradition[];
  travel: { visitedCities: string[]; trips: Trip[]; currentTrip: Trip | null };
  stats: Record<string, number>;
  dead: boolean;
  parenting: { style: 'strict' | 'balanced' | 'permissive'; hoursPerWeek: number; childBudget: number };
}

export interface Habits {
  sleepHours: number;        // 5 – 10 per night
  diet: 'junk' | 'cheap' | 'balanced' | 'healthy' | 'premium';
  exerciseHours: number;     // per week
  studyHours: number;        // extra study per week
  socialHours: number;       // per week
  hobbyHours: number;        // per week
  hobby: SkillId | null;
  workEffort: 'minimal' | 'normal' | 'hard' | 'overtime';
  smoking: 'none' | 'occasional' | 'regular' | 'heavy';
  drinking: 'none' | 'social' | 'regular' | 'heavy';
  spending: 'frugal' | 'moderate' | 'comfortable' | 'lavish';
  commute: 'walk' | 'bike' | 'transit' | 'car';
}

export interface ActionResult {
  ok: boolean;
  title?: string;
  message: string;
  tone?: 'good' | 'bad' | 'neutral';
}
