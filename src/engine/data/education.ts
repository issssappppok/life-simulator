// Education catalogue: majors, institutions, courses/certifications, clubs.
import type { EduLevel, SkillId } from '../types';
import { CITIES, type City } from './world';

export interface Major {
  id: string;
  name: string;
  skills: SkillId[];
  years: number;
  awards: EduLevel;      // bachelor or professional
  difficulty: number;    // 0-1, affects admission & performance
  track: 'stem' | 'humanities' | 'arts' | 'business' | 'health';
}

export const MAJORS: Major[] = [
  { id: 'cs', name: 'Computer Science', skills: ['programming', 'math'], years: 4, awards: 'bachelor', difficulty: 0.7, track: 'stem' },
  { id: 'engineering', name: 'Engineering', skills: ['engineering', 'math'], years: 4, awards: 'bachelor', difficulty: 0.75, track: 'stem' },
  { id: 'math', name: 'Mathematics', skills: ['math', 'academic'], years: 3, awards: 'bachelor', difficulty: 0.75, track: 'stem' },
  { id: 'physics', name: 'Physics', skills: ['science', 'math'], years: 3, awards: 'bachelor', difficulty: 0.8, track: 'stem' },
  { id: 'chemistry', name: 'Chemistry', skills: ['science', 'math'], years: 3, awards: 'bachelor', difficulty: 0.7, track: 'stem' },
  { id: 'biology', name: 'Biology', skills: ['science', 'medicine'], years: 3, awards: 'bachelor', difficulty: 0.6, track: 'stem' },
  { id: 'environmental', name: 'Environmental Science', skills: ['science', 'writing'], years: 3, awards: 'bachelor', difficulty: 0.5, track: 'stem' },
  { id: 'medicine', name: 'Medicine', skills: ['medicine', 'science'], years: 6, awards: 'professional', difficulty: 0.95, track: 'health' },
  { id: 'nursing', name: 'Nursing', skills: ['medicine', 'charisma'], years: 3, awards: 'bachelor', difficulty: 0.55, track: 'health' },
  { id: 'pharmacy', name: 'Pharmacy', skills: ['science', 'medicine'], years: 5, awards: 'professional', difficulty: 0.8, track: 'health' },
  { id: 'dentistry', name: 'Dentistry', skills: ['medicine', 'science'], years: 5, awards: 'professional', difficulty: 0.88, track: 'health' },
  { id: 'veterinary', name: 'Veterinary Medicine', skills: ['medicine', 'science'], years: 5, awards: 'professional', difficulty: 0.88, track: 'health' },
  { id: 'sports_science', name: 'Sports Science', skills: ['athletics', 'medicine'], years: 3, awards: 'bachelor', difficulty: 0.45, track: 'health' },
  { id: 'psychology', name: 'Psychology', skills: ['charisma', 'science'], years: 3, awards: 'bachelor', difficulty: 0.55, track: 'humanities' },
  { id: 'law', name: 'Law', skills: ['law', 'writing'], years: 4, awards: 'professional', difficulty: 0.85, track: 'humanities' },
  { id: 'business', name: 'Business Administration', skills: ['business', 'leadership'], years: 3, awards: 'bachelor', difficulty: 0.45, track: 'business' },
  { id: 'economics', name: 'Economics', skills: ['math', 'business'], years: 3, awards: 'bachelor', difficulty: 0.65, track: 'business' },
  { id: 'finance', name: 'Finance', skills: ['math', 'business'], years: 3, awards: 'bachelor', difficulty: 0.6, track: 'business' },
  { id: 'sociology', name: 'Sociology', skills: ['writing', 'charisma'], years: 3, awards: 'bachelor', difficulty: 0.4, track: 'humanities' },
  { id: 'political_science', name: 'Political Science', skills: ['writing', 'charisma'], years: 3, awards: 'bachelor', difficulty: 0.5, track: 'humanities' },
  { id: 'history', name: 'History', skills: ['writing', 'academic'], years: 3, awards: 'bachelor', difficulty: 0.45, track: 'humanities' },
  { id: 'literature', name: 'English Literature', skills: ['writing', 'academic'], years: 3, awards: 'bachelor', difficulty: 0.45, track: 'humanities' },
  { id: 'languages', name: 'Modern Languages', skills: ['writing', 'charisma'], years: 4, awards: 'bachelor', difficulty: 0.5, track: 'humanities' },
  { id: 'journalism', name: 'Journalism', skills: ['writing', 'charisma'], years: 3, awards: 'bachelor', difficulty: 0.45, track: 'humanities' },
  { id: 'communications', name: 'Communications', skills: ['charisma', 'writing'], years: 3, awards: 'bachelor', difficulty: 0.4, track: 'humanities' },
  { id: 'education', name: 'Education', skills: ['charisma', 'academic'], years: 3, awards: 'bachelor', difficulty: 0.4, track: 'humanities' },
  { id: 'fine_arts', name: 'Fine Arts', skills: ['art'], years: 3, awards: 'bachelor', difficulty: 0.4, track: 'arts' },
  { id: 'music', name: 'Music', skills: ['music'], years: 3, awards: 'bachelor', difficulty: 0.5, track: 'arts' },
  { id: 'film', name: 'Film & Media Production', skills: ['art', 'leadership'], years: 3, awards: 'bachelor', difficulty: 0.45, track: 'arts' },
  { id: 'architecture', name: 'Architecture', skills: ['art', 'engineering'], years: 5, awards: 'bachelor', difficulty: 0.7, track: 'arts' },
];
const majorMap = new Map(MAJORS.map((m) => [m.id, m]));
export function getMajor(id: string): Major | undefined { return majorMap.get(id); }

export interface Course {
  id: string;
  name: string;
  provider: string;
  weeks: number;
  hoursPerWeek: number;
  cost: number;            // USD, before cost-of-living scaling
  skills: Partial<Record<SkillId, number>>; // total skill gain on completion
  grantsCert?: string;
  grantsLevel?: EduLevel;
  minAge: number;
  req?: { edu?: EduLevel; skill?: [SkillId, number]; fitness?: number; license?: boolean; noRecord?: boolean };
  kind: 'online' | 'bootcamp' | 'academy' | 'trade' | 'license';
  description: string;
}

export const COURSES: Course[] = [
  { id: 'ged', name: 'High School Equivalency (GED)', provider: 'Adult Education Centre', weeks: 16, hoursPerWeek: 8, cost: 150, skills: { academic: 8, math: 5, writing: 5 }, grantsLevel: 'highschool', minAge: 17, kind: 'online', description: 'Earn a high-school-equivalent diploma.' },
  { id: 'bootcamp', name: 'Coding Bootcamp', provider: 'CodeForge Academy', weeks: 14, hoursPerWeek: 45, cost: 15000, skills: { programming: 25, math: 4 }, grantsCert: 'bootcamp', minAge: 17, kind: 'bootcamp', req: { edu: 'highschool' }, description: 'Intensive full-stack web development. Qualifies you for junior developer roles.' },
  { id: 'data_bootcamp', name: 'Data Science Bootcamp', provider: 'Insight Labs', weeks: 16, hoursPerWeek: 45, cost: 17000, skills: { programming: 15, math: 18 }, grantsCert: 'data_bootcamp', minAge: 18, kind: 'bootcamp', req: { edu: 'highschool', skill: ['math', 25] }, description: 'Statistics, Python and machine learning for analyst roles.' },
  { id: 'it_cert', name: 'IT Support Professional Certificate', provider: 'Online', weeks: 12, hoursPerWeek: 8, cost: 400, skills: { programming: 10 }, grantsCert: 'it_cert', minAge: 15, kind: 'online', description: 'Networking, troubleshooting and operating systems.' },
  { id: 'security_cert', name: 'Cybersecurity Certification', provider: 'SecureNet Institute', weeks: 20, hoursPerWeek: 10, cost: 3000, skills: { programming: 15, math: 4 }, grantsCert: 'security_cert', minAge: 17, kind: 'online', req: { skill: ['programming', 25] }, description: 'Penetration testing, defence and incident response.' },
  { id: 'ux_cert', name: 'UX Design Certificate', provider: 'Online', weeks: 24, hoursPerWeek: 8, cost: 1500, skills: { art: 12, programming: 4 }, grantsCert: 'ux_cert', minAge: 16, kind: 'online', description: 'Research, wireframing and prototyping.' },
  { id: 'design_cert', name: 'Graphic Design Diploma', provider: 'Online', weeks: 26, hoursPerWeek: 8, cost: 2000, skills: { art: 15 }, grantsCert: 'design_cert', minAge: 16, kind: 'online', description: 'Typography, branding and layout.' },
  { id: 'marketing_cert', name: 'Digital Marketing Certificate', provider: 'Online', weeks: 8, hoursPerWeek: 6, cost: 300, skills: { business: 8, writing: 4 }, grantsCert: 'marketing_cert', minAge: 16, kind: 'online', description: 'SEO, social ads and analytics.' },
  { id: 'finance_cert', name: 'Certified Financial Planner Programme', provider: 'Financial Planning Board', weeks: 26, hoursPerWeek: 8, cost: 4000, skills: { business: 12, math: 6 }, grantsCert: 'finance_cert', minAge: 18, kind: 'online', req: { edu: 'highschool' }, description: 'Investments, tax and retirement planning.' },
  { id: 'real_estate', name: 'Real Estate Licence', provider: 'Realty School', weeks: 8, hoursPerWeek: 8, cost: 800, skills: { business: 6, law: 4 }, grantsCert: 'real_estate', minAge: 18, kind: 'license', req: { edu: 'highschool' }, description: 'Legally sell property on commission.' },
  { id: 'teaching_cert', name: 'Teaching Certification', provider: 'School of Education', weeks: 40, hoursPerWeek: 20, cost: 5000, skills: { charisma: 8, academic: 8 }, grantsCert: 'teaching_cert', minAge: 21, kind: 'academy', req: { edu: 'bachelor' }, description: 'Qualify as a teacher with any bachelor’s degree.' },
  { id: 'police_academy', name: 'Police Academy', provider: 'Police Training College', weeks: 26, hoursPerWeek: 40, cost: 0, skills: { athletics: 10, law: 12 }, grantsCert: 'police_academy', minAge: 18, kind: 'academy', req: { edu: 'highschool', fitness: 40, noRecord: true }, description: 'Recruit training. Requires fitness and a clean record.' },
  { id: 'fire_academy', name: 'Fire Academy', provider: 'Fire Service College', weeks: 16, hoursPerWeek: 40, cost: 2000, skills: { athletics: 10, mechanical: 8 }, grantsCert: 'fire_academy', minAge: 18, kind: 'academy', req: { edu: 'highschool', fitness: 50 }, description: 'Firefighting, rescue and hazmat training.' },
  { id: 'emt', name: 'EMT Certification', provider: 'Community College', weeks: 12, hoursPerWeek: 15, cost: 1500, skills: { medicine: 12 }, grantsCert: 'emt', minAge: 18, kind: 'academy', req: { edu: 'highschool' }, description: 'Emergency medical technician training.' },
  { id: 'cdl', name: 'Commercial Driver’s Licence', provider: 'Truck Driving School', weeks: 6, hoursPerWeek: 30, cost: 5000, skills: { driving: 15 }, grantsCert: 'cdl', minAge: 21, kind: 'license', req: { license: true }, description: 'Drive heavy goods vehicles professionally.' },
  { id: 'pilot_license', name: 'Airline Transport Pilot Training', provider: 'Flight Academy', weeks: 90, hoursPerWeek: 40, cost: 90000, skills: { driving: 25, math: 10 }, grantsCert: 'pilot_license', minAge: 18, kind: 'academy', req: { edu: 'highschool' }, description: 'Integrated training to fly for the airlines.' },
  { id: 'pt_cert', name: 'Personal Trainer Certification', provider: 'Fitness Institute', weeks: 10, hoursPerWeek: 8, cost: 800, skills: { athletics: 6, medicine: 4 }, grantsCert: 'pt_cert', minAge: 18, kind: 'online', req: { skill: ['athletics', 30] }, description: 'Coach clients safely and effectively.' },
  { id: 'cosmetology', name: 'Cosmetology Diploma', provider: 'Beauty Academy', weeks: 40, hoursPerWeek: 25, cost: 10000, skills: { art: 12, charisma: 6 }, grantsCert: 'cosmetology', minAge: 16, kind: 'trade', description: 'Hairdressing and beauty licence.' },
  { id: 'welding', name: 'Welding Certificate', provider: 'Technical College', weeks: 26, hoursPerWeek: 25, cost: 6000, skills: { mechanical: 18 }, grantsCert: 'welding', minAge: 16, kind: 'trade', description: 'MIG, TIG and stick welding certification.' },
  { id: 'paralegal', name: 'Paralegal Certificate', provider: 'Community College', weeks: 40, hoursPerWeek: 15, cost: 5000, skills: { law: 18, writing: 6 }, grantsCert: 'paralegal', minAge: 18, kind: 'trade', req: { edu: 'highschool' }, description: 'Legal research, drafting and procedure.' },
  { id: 'culinary', name: 'Culinary Arts Diploma', provider: 'Culinary Institute', weeks: 52, hoursPerWeek: 25, cost: 20000, skills: { cooking: 30, business: 4 }, grantsCert: 'culinary', minAge: 16, kind: 'trade', description: 'Classical technique for professional kitchens.' },
  { id: 'language', name: 'Language Course', provider: 'Language School', weeks: 12, hoursPerWeek: 6, cost: 400, skills: { writing: 6, charisma: 4 }, minAge: 10, kind: 'online', description: 'Learn a new language for travel and work abroad.' },
  { id: 'photo_course', name: 'Photography Course', provider: 'Online', weeks: 8, hoursPerWeek: 5, cost: 250, skills: { art: 8 }, minAge: 12, kind: 'online', description: 'Composition, light and editing.' },
  { id: 'music_lessons', name: 'Music Lessons (term)', provider: 'Music School', weeks: 12, hoursPerWeek: 3, cost: 600, skills: { music: 10 }, minAge: 5, kind: 'online', description: 'Weekly lessons with a professional teacher.' },
  { id: 'cooking_class', name: 'Cooking Class Series', provider: 'Cookery School', weeks: 6, hoursPerWeek: 3, cost: 350, skills: { cooking: 8 }, minAge: 10, kind: 'online', description: 'Knife skills and classic dishes.' },
  { id: 'public_speaking', name: 'Public Speaking Workshop', provider: 'Toastmasters-style Club', weeks: 10, hoursPerWeek: 2, cost: 150, skills: { charisma: 8, leadership: 4 }, minAge: 14, kind: 'online', description: 'Speak with confidence.' },
  { id: 'leadership', name: 'Executive Leadership Programme', provider: 'Business School', weeks: 12, hoursPerWeek: 6, cost: 8000, skills: { leadership: 15, business: 6 }, minAge: 25, kind: 'online', req: { edu: 'bachelor' }, description: 'Lead teams and organisations.' },
  { id: 'driving_lessons', name: 'Driving Lessons & Test', provider: 'Driving School', weeks: 8, hoursPerWeek: 2, cost: 1200, skills: { driving: 15 }, minAge: 16, kind: 'license', description: 'Learn to drive and sit your driving test.' },
];
const courseMap = new Map(COURSES.map((c) => [c.id, c]));
export function getCourse(id: string): Course | undefined { return courseMap.get(id); }

export const CERT_NAMES: Record<string, string> = Object.fromEntries(
  COURSES.filter((c) => c.grantsCert).map((c) => [c.grantsCert!, c.name]),
);

export interface Institution { id: string; name: string; cityId: string; tier: number; kind: 'university' | 'college'; privateInst: boolean; }

const UNI_PATTERNS = [
  (c: string) => `University of ${c}`,
  (c: string) => `${c} Institute of Technology`,
  (c: string) => `${c} State University`,
  (c: string) => `Royal College of ${c}`,
  (c: string) => `${c} Metropolitan University`,
];

/** Generate the higher-education institutions of a city deterministically. */
export function institutionsIn(city: City): Institution[] {
  const out: Institution[] = [];
  if (city.places.includes('university')) {
    const big = city.population > 2_000_000;
    out.push({ id: `${city.id}-u1`, name: UNI_PATTERNS[0](city.name), cityId: city.id, tier: big ? 4 : 3, kind: 'university', privateInst: false });
    out.push({ id: `${city.id}-u2`, name: UNI_PATTERNS[1](city.name), cityId: city.id, tier: 3, kind: 'university', privateInst: true });
    out.push({ id: `${city.id}-u3`, name: UNI_PATTERNS[4](city.name), cityId: city.id, tier: 2, kind: 'university', privateInst: false });
  }
  if (city.places.includes('college')) {
    out.push({ id: `${city.id}-c1`, name: `${city.name} Community College`, cityId: city.id, tier: 1, kind: 'college', privateInst: false });
  }
  return out;
}

export function allInstitutions(): Institution[] {
  return CITIES.flatMap(institutionsIn);
}

export const TIER_LABEL = ['', 'Community college', 'Regional university', 'Prestigious university', 'Elite university'];

export const CLUBS = [
  { id: 'football', name: 'Football Team', skill: 'athletics' as SkillId, hours: 5 },
  { id: 'basketball', name: 'Basketball Team', skill: 'athletics' as SkillId, hours: 5 },
  { id: 'swimming', name: 'Swim Team', skill: 'athletics' as SkillId, hours: 5 },
  { id: 'band', name: 'School Band', skill: 'music' as SkillId, hours: 4 },
  { id: 'choir', name: 'Choir', skill: 'music' as SkillId, hours: 3 },
  { id: 'drama', name: 'Drama Club', skill: 'charisma' as SkillId, hours: 4 },
  { id: 'debate', name: 'Debate Society', skill: 'charisma' as SkillId, hours: 3 },
  { id: 'chess', name: 'Chess Club', skill: 'math' as SkillId, hours: 2 },
  { id: 'robotics', name: 'Robotics Club', skill: 'engineering' as SkillId, hours: 4 },
  { id: 'coding', name: 'Coding Club', skill: 'programming' as SkillId, hours: 3 },
  { id: 'art', name: 'Art Club', skill: 'art' as SkillId, hours: 3 },
  { id: 'newspaper', name: 'School Newspaper', skill: 'writing' as SkillId, hours: 3 },
  { id: 'science', name: 'Science Olympiad', skill: 'science' as SkillId, hours: 3 },
  { id: 'student_council', name: 'Student Council', skill: 'leadership' as SkillId, hours: 3 },
];

export const HS_TRACKS = [
  { id: 'stem', name: 'Science & Mathematics', skills: ['math', 'science'] as SkillId[] },
  { id: 'humanities', name: 'Humanities & Languages', skills: ['writing', 'academic'] as SkillId[] },
  { id: 'business', name: 'Economics & Business', skills: ['business', 'math'] as SkillId[] },
  { id: 'arts', name: 'Arts & Music', skills: ['art', 'music'] as SkillId[] },
  { id: 'vocational', name: 'Technical & Vocational', skills: ['mechanical', 'engineering'] as SkillId[] },
];

/** School stage by age (typical system). */
export function schoolStageForAge(age: number): 'kindergarten' | 'primary' | 'secondary' | 'highschool' | null {
  if (age >= 3 && age <= 5) return 'kindergarten';
  if (age >= 6 && age <= 11) return 'primary';
  if (age >= 12 && age <= 14) return 'secondary';
  if (age >= 15 && age <= 17) return 'highschool';
  return null;
}

/** Grade number (1-12) for age at the start of the school year. */
export function gradeForAge(age: number) {
  return Math.max(1, Math.min(12, age - 5));
}

/** Convert a 0-100 grade to a 4.0 GPA. */
export function toGpa(score: number): number {
  if (score >= 93) return 4.0;
  if (score >= 90) return 3.7;
  if (score >= 87) return 3.3;
  if (score >= 83) return 3.0;
  if (score >= 80) return 2.7;
  if (score >= 77) return 2.3;
  if (score >= 73) return 2.0;
  if (score >= 70) return 1.7;
  if (score >= 67) return 1.3;
  if (score >= 63) return 1.0;
  if (score >= 60) return 0.7;
  return 0;
}

export function letterGrade(score: number): string {
  if (score >= 93) return 'A';
  if (score >= 90) return 'A−';
  if (score >= 87) return 'B+';
  if (score >= 83) return 'B';
  if (score >= 80) return 'B−';
  if (score >= 77) return 'C+';
  if (score >= 73) return 'C';
  if (score >= 70) return 'C−';
  if (score >= 67) return 'D+';
  if (score >= 60) return 'D';
  return 'F';
}
