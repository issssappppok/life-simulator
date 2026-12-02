// Career catalogue: 80+ career tracks, each with a ladder of positions
// (≈330 distinct occupations). Salaries are 2026 US baselines in USD and are
// scaled by country/city wage indices and the global price index.
import type { EduLevel, SkillId } from '../types';

export interface CareerLevel { title: string; salary: number; years: number; edu?: EduLevel; }

export interface Career {
  id: string;
  name: string;
  industry: string;
  edu: EduLevel;
  majors?: string[];
  certs?: string[];
  certMode?: 'required' | 'alternative';
  skills: SkillId[];
  skillMin: number;
  hours: number;
  stress: number;
  sensitivity: number;     // recession sensitivity 0-1
  remote: boolean;
  minAge: number;
  maxEntryAge?: number;
  fitness?: number;
  special?: 'fame' | 'election' | 'athlete';
  partTime?: boolean;
  benefits: number;
  experienceFrom?: { careerId: string; years: number };
  levels: CareerLevel[];
  description: string;
}

/** Parse "Title:salaryK:years[:edu]|…" */
function L(spec: string): CareerLevel[] {
  return spec.split('|').map((s) => {
    const [title, sal, yrs, edu] = s.split(':');
    return { title: title.trim(), salary: Number(sal) * 1000, years: Number(yrs), edu: (edu as EduLevel) || undefined };
  });
}

type Opts = Partial<Career>;
function C(id: string, name: string, industry: string, edu: EduLevel, skills: SkillId[], hours: number, stress: number, levels: string, description: string, o: Opts = {}): Career {
  return {
    id, name, industry, edu, skills, hours, stress, levels: L(levels), description,
    skillMin: o.skillMin ?? 0, sensitivity: o.sensitivity ?? 0.4, remote: o.remote ?? false, minAge: o.minAge ?? 18,
    benefits: o.benefits ?? 0.7, ...o,
  };
}

const STEM = ['cs', 'engineering', 'math', 'physics'];

export const CAREERS: Career[] = [
  // ── Technology ───────────────────────────────────────────────────────────
  C('software', 'Software Engineering', 'tech', 'bachelor', ['programming', 'math'], 42, 55, 'Junior Developer:75:0|Software Engineer:105:2|Senior Software Engineer:140:5|Staff Engineer:185:9|Principal Engineer:230:13|Chief Technology Officer:300:16', 'Design and build software products.', { majors: ['cs', 'engineering', 'math', 'physics'], certs: ['bootcamp'], certMode: 'alternative', skillMin: 30, remote: true, sensitivity: 0.45 }),
  C('data', 'Data Science', 'tech', 'bachelor', ['math', 'programming'], 42, 50, 'Data Analyst:65:0|Data Scientist:110:2|Senior Data Scientist:145:5|Head of Data:190:10', 'Turn messy data into decisions.', { majors: ['math', 'cs', 'economics', 'physics', 'finance'], certs: ['data_bootcamp'], certMode: 'alternative', skillMin: 25, remote: true }),
  C('it_support', 'IT Operations', 'tech', 'highschool', ['programming'], 40, 45, 'IT Support Technician:45:0|Systems Administrator:70:3|IT Manager:105:7|IT Director:150:12', 'Keep computers, networks and people running.', { certs: ['it_cert'], certMode: 'required', skillMin: 15 }),
  C('cybersecurity', 'Cybersecurity', 'tech', 'bachelor', ['programming', 'math'], 43, 60, 'Security Analyst:80:0|Security Engineer:120:3|Security Architect:160:7|Chief Information Security Officer:230:12', 'Defend organisations from attackers.', { majors: ['cs', 'engineering', 'math'], certs: ['security_cert'], certMode: 'alternative', skillMin: 35, remote: true, sensitivity: 0.2 }),
  C('ux', 'Product Design', 'tech', 'bachelor', ['art', 'programming'], 40, 45, 'Junior UX Designer:60:0|Product Designer:95:2|Senior Product Designer:130:5|Design Director:175:10', 'Shape how people experience technology.', { majors: ['fine_arts', 'cs', 'psychology', 'communications', 'architecture'], certs: ['ux_cert'], certMode: 'alternative', skillMin: 20, remote: true, sensitivity: 0.5 }),
  C('product', 'Product Management', 'tech', 'bachelor', ['business', 'charisma'], 45, 60, 'Associate Product Manager:90:0|Product Manager:125:2|Senior Product Manager:155:5|Director of Product:200:9|VP of Product:260:13', 'Decide what gets built and why.', { skillMin: 20, remote: true, sensitivity: 0.45 }),
  C('gamedev', 'Game Development', 'tech', 'bachelor', ['programming', 'art'], 48, 62, 'Junior Game Developer:58:0|Game Developer:82:2|Senior Game Developer:112:5|Lead Game Designer:140:9|Studio Creative Director:185:14', 'Build the games people love (and crunch to ship them).', { majors: ['cs', 'fine_arts', 'engineering'], certs: ['bootcamp'], certMode: 'alternative', skillMin: 25, remote: true, sensitivity: 0.5 }),
  // ── Healthcare ───────────────────────────────────────────────────────────
  C('physician', 'Medicine', 'healthcare', 'professional', ['medicine', 'science'], 58, 78, 'Medical Intern:62:0|Resident Doctor:68:1|Attending Physician:240:4|Senior Consultant:320:10|Chief of Medicine:400:16', 'Diagnose and treat patients.', { majors: ['medicine'], skillMin: 40, sensitivity: 0.02, benefits: 1 }),
  C('surgeon', 'Surgery', 'healthcare', 'professional', ['medicine', 'science'], 62, 88, 'Surgical Resident:70:0|Surgeon:400:6|Chief Surgeon:550:14', 'Operate where precision is life or death.', { majors: ['medicine'], skillMin: 55, sensitivity: 0.02, benefits: 1 }),
  C('nurse', 'Nursing', 'healthcare', 'bachelor', ['medicine', 'charisma'], 40, 70, 'Registered Nurse:75:0|Senior Nurse:88:4|Nurse Practitioner:125:6:master|Director of Nursing:140:12', 'Care for patients around the clock.', { majors: ['nursing'], skillMin: 20, sensitivity: 0.02, benefits: 1 }),
  C('pharmacist', 'Pharmacy', 'healthcare', 'professional', ['science', 'medicine'], 40, 50, 'Pharmacist:130:0|Senior Pharmacist:145:5|Pharmacy Manager:160:9', 'Dispense medicines and advise patients.', { majors: ['pharmacy'], skillMin: 30, sensitivity: 0.05 }),
  C('dentist', 'Dentistry', 'healthcare', 'professional', ['medicine', 'science'], 38, 50, 'Associate Dentist:160:0|Dentist:200:4|Practice Owner:280:9', 'Look after the nation’s smiles.', { majors: ['dentistry'], skillMin: 30, sensitivity: 0.1 }),
  C('paramedic', 'Emergency Medical Services', 'healthcare', 'highschool', ['medicine', 'athletics'], 46, 75, 'EMT:38:0|Paramedic:52:2|Paramedic Supervisor:70:7', 'First on the scene of every emergency.', { certs: ['emt'], certMode: 'required', fitness: 40, sensitivity: 0.02 }),
  C('psychologist', 'Psychology', 'healthcare', 'bachelor', ['charisma', 'science'], 38, 55, 'Counsellor:50:0|Clinical Psychologist:95:3:master|Senior Psychologist:120:8:doctorate', 'Help people with their minds and lives.', { majors: ['psychology'], sensitivity: 0.1 }),
  C('vet', 'Veterinary Medicine', 'healthcare', 'professional', ['medicine', 'science'], 45, 60, 'Veterinarian:100:0|Senior Veterinarian:125:5|Veterinary Clinic Director:160:10', 'Heal animals of every shape and size.', { majors: ['veterinary'], skillMin: 30, sensitivity: 0.1 }),
  C('physio', 'Physiotherapy', 'healthcare', 'bachelor', ['medicine', 'athletics'], 38, 40, 'Physiotherapist:70:0|Senior Physiotherapist:90:5|Clinic Lead:110:10', 'Get people moving again.', { majors: ['sports_science', 'biology', 'nursing'], sensitivity: 0.1 }),
  C('caregiver', 'Care Work', 'healthcare', 'none', ['charisma', 'medicine'], 40, 60, 'Care Assistant:30:0|Senior Carer:36:3|Care Home Manager:55:8', 'Support the elderly and vulnerable.', { sensitivity: 0.05, benefits: 0.4 }),
  // ── Finance & business ───────────────────────────────────────────────────
  C('accountant', 'Accounting', 'finance', 'bachelor', ['math', 'business'], 42, 50, 'Junior Accountant:55:0|Accountant:70:2|Senior Accountant:85:4|Accounting Manager:110:7|Chief Financial Officer:220:14', 'Make the numbers add up.', { majors: ['finance', 'business', 'economics', 'math'], skillMin: 20, remote: true, sensitivity: 0.2 }),
  C('banker', 'Investment Banking', 'finance', 'bachelor', ['math', 'business'], 70, 88, 'Investment Banking Analyst:110:0|Associate:175:3|Vice President:250:6|Director:350:9|Managing Director:500:13', 'Advise on mergers, IPOs and billion-dollar deals.', { majors: ['finance', 'economics', 'math', 'business', 'engineering'], skillMin: 40, sensitivity: 0.75, benefits: 1 }),
  C('advisor', 'Financial Advice', 'finance', 'bachelor', ['business', 'charisma'], 42, 50, 'Financial Advisor Trainee:45:0|Financial Advisor:75:2|Senior Financial Advisor:110:6|Wealth Manager:150:10', 'Help clients grow and protect their money.', { certs: ['finance_cert'], certMode: 'alternative', majors: ['finance', 'economics', 'business'], sensitivity: 0.5 }),
  C('marketing', 'Marketing', 'business', 'bachelor', ['business', 'writing'], 42, 50, 'Marketing Assistant:45:0|Marketing Specialist:62:2|Marketing Manager:95:5|Marketing Director:150:9|Chief Marketing Officer:230:14', 'Tell the world why it needs your product.', { majors: ['business', 'communications', 'journalism', 'psychology', 'economics'], certs: ['marketing_cert'], certMode: 'alternative', remote: true, sensitivity: 0.6 }),
  C('sales', 'Sales', 'business', 'highschool', ['charisma', 'business'], 45, 62, 'Sales Representative:45:0|Account Executive:75:2|Sales Manager:110:5|VP of Sales:190:10', 'Close deals and hit quota.', { sensitivity: 0.65, benefits: 0.6 }),
  C('hr', 'Human Resources', 'business', 'bachelor', ['charisma', 'business'], 40, 45, 'HR Assistant:42:0|HR Specialist:60:2|HR Manager:90:6|HR Director:140:11', 'Hire, develop and look after people.', { majors: ['psychology', 'business', 'sociology', 'communications'], sensitivity: 0.4 }),
  C('consultant', 'Management Consulting', 'business', 'bachelor', ['business', 'charisma'], 60, 78, 'Business Analyst:90:0|Consultant:120:2|Engagement Manager:160:5|Partner:300:10', 'Parachute into companies and fix their problems.', { majors: ['business', 'economics', 'engineering', 'finance', 'math', 'cs'], skillMin: 35, sensitivity: 0.55, benefits: 1 }),
  C('realtor', 'Real Estate', 'real estate', 'highschool', ['charisma', 'business'], 45, 55, 'Real Estate Agent:50:0|Senior Agent:80:4|Broker:120:8', 'Match people with homes — on commission.', { certs: ['real_estate'], certMode: 'required', sensitivity: 0.8, benefits: 0.2 }),
  C('insurance', 'Insurance', 'finance', 'bachelor', ['math', 'business'], 40, 40, 'Claims Adjuster:50:0|Underwriter:70:2|Senior Underwriter:95:6|Insurance Manager:125:10', 'Price and manage risk.', { sensitivity: 0.2, remote: true }),
  C('admin', 'Administration', 'business', 'highschool', ['business', 'writing'], 40, 40, 'Administrative Assistant:40:0|Office Manager:55:3|Executive Assistant:70:6|Operations Manager:90:10', 'Keep organisations organised.', { sensitivity: 0.4 }),
  C('management', 'Corporate Management', 'business', 'bachelor', ['leadership', 'business'], 50, 65, 'Management Trainee:60:0|Assistant Manager:75:2|Department Manager:100:5|General Manager:150:9|Vice President:220:13|Chief Executive Officer:450:18', 'Climb the corporate ladder to the corner office.', { majors: ['business', 'economics', 'finance', 'engineering', 'law'], sensitivity: 0.45, benefits: 0.9 }),
  C('economist', 'Economics', 'finance', 'bachelor', ['math', 'writing'], 42, 45, 'Junior Economist:70:0|Economist:105:3:master|Senior Economist:140:7|Chief Economist:190:12:doctorate', 'Forecast the economy and advise policy.', { majors: ['economics', 'math', 'finance'], skillMin: 35, sensitivity: 0.2, remote: true }),
  // ── Law & public service ─────────────────────────────────────────────────
  C('lawyer', 'Law', 'law', 'professional', ['law', 'writing'], 55, 75, 'Junior Associate:90:0|Associate:130:2|Senior Associate:170:5|Partner:300:9|Senior Partner:500:14', 'Argue, negotiate and bill in six-minute increments.', { majors: ['law'], skillMin: 35, sensitivity: 0.25, benefits: 0.9 }),
  C('paralegal', 'Paralegal', 'law', 'highschool', ['law', 'writing'], 42, 50, 'Legal Assistant:40:0|Paralegal:55:2|Senior Paralegal:70:6', 'Do the research that wins cases.', { certs: ['paralegal'], certMode: 'required', sensitivity: 0.25 }),
  C('judge', 'Judiciary', 'law', 'professional', ['law', 'leadership'], 45, 60, 'Magistrate:150:0|Judge:190:5|Supreme Court Justice:280:14', 'Interpret the law and decide cases.', { majors: ['law'], experienceFrom: { careerId: 'lawyer', years: 8 }, minAge: 30, skillMin: 70, sensitivity: 0, benefits: 1 }),
  C('police', 'Policing', 'public safety', 'highschool', ['athletics', 'law'], 45, 72, 'Police Officer:55:0|Sergeant:72:4|Detective:85:6|Lieutenant:98:10|Police Chief:140:16', 'Protect and serve.', { certs: ['police_academy'], certMode: 'required', fitness: 45, sensitivity: 0, benefits: 1 }),
  C('firefighter', 'Firefighting', 'public safety', 'highschool', ['athletics', 'mechanical'], 48, 70, 'Firefighter:50:0|Fire Engineer:62:4|Fire Captain:80:8|Fire Chief:115:15', 'Run towards the danger everyone else flees.', { certs: ['fire_academy'], certMode: 'required', fitness: 55, sensitivity: 0, benefits: 1 }),
  C('military', 'Armed Forces', 'government', 'highschool', ['athletics', 'leadership'], 50, 70, 'Private:30:0|Corporal:38:2|Sergeant:48:5|Lieutenant:60:7:bachelor|Captain:78:10|Major:95:14|Colonel:120:19|General:190:25', 'Serve your country in uniform.', { fitness: 50, minAge: 17, maxEntryAge: 35, sensitivity: 0, benefits: 1 }),
  C('civil_servant', 'Civil Service', 'government', 'highschool', ['writing', 'business'], 37, 35, 'Clerk:40:0|Administrative Officer:55:3|Senior Officer:75:7:bachelor|Department Head:105:12|Director-General:150:18', 'Keep the machinery of government turning.', { sensitivity: 0.05, benefits: 1 }),
  C('politician', 'Politics', 'government', 'highschool', ['charisma', 'leadership'], 60, 80, 'City Council Member:45:0|Mayor:90:4|Member of Parliament:175:8|Government Minister:230:12|Head of Government:400:16', 'Win elections, pass laws, make enemies.', { special: 'election', minAge: 21, sensitivity: 0, benefits: 1 }),
  C('diplomat', 'Diplomacy', 'government', 'bachelor', ['charisma', 'writing'], 45, 60, 'Foreign Service Officer:70:0|Consul:100:6|Ambassador:160:14', 'Represent your country abroad.', { majors: ['political_science', 'history', 'languages', 'law', 'economics'], skillMin: 35, sensitivity: 0, benefits: 1 }),
  C('social_worker', 'Social Work', 'government', 'bachelor', ['charisma', 'writing'], 40, 68, 'Social Worker:50:0|Senior Social Worker:62:4|Case Manager:72:8', 'Protect children and support families in crisis.', { majors: ['psychology', 'sociology', 'education'], sensitivity: 0.05, benefits: 1 }),
  // ── Education ────────────────────────────────────────────────────────────
  C('teacher', 'Teaching', 'education', 'bachelor', ['charisma', 'academic'], 45, 62, 'Teacher:55:0|Senior Teacher:68:4|Head of Department:80:8|Vice Principal:95:12|Principal:115:16', 'Shape the next generation (and mark homework at midnight).', { majors: ['education'], certs: ['teaching_cert'], certMode: 'alternative', sensitivity: 0.05, benefits: 1 }),
  C('professor', 'Academia', 'education', 'doctorate', ['academic', 'writing'], 50, 55, 'Postdoctoral Researcher:58:0|Assistant Professor:85:2|Associate Professor:105:7|Professor:145:12|Dean:200:18', 'Research, teach and publish (or perish).', { skillMin: 50, sensitivity: 0.05, benefits: 1 }),
  C('childcare', 'Childcare', 'education', 'highschool', ['charisma'], 40, 55, 'Daycare Worker:30:0|Lead Caregiver:36:3|Daycare Director:52:8', 'Look after little ones while parents work.', { sensitivity: 0.2, benefits: 0.4 }),
  C('librarian', 'Library Services', 'education', 'bachelor', ['writing', 'academic'], 37, 25, 'Library Assistant:32:0|Librarian:60:2:master|Head Librarian:80:10', 'Curate knowledge in a quiet place.', { sensitivity: 0.05 }),
  C('translator', 'Translation', 'media', 'bachelor', ['writing', 'charisma'], 38, 40, 'Translator:50:0|Senior Translator:65:5|Conference Interpreter:95:10', 'Bridge languages and cultures.', { majors: ['languages', 'literature'], remote: true, sensitivity: 0.3 }),
  // ── Science & engineering ────────────────────────────────────────────────
  C('civil_eng', 'Civil Engineering', 'engineering', 'bachelor', ['engineering', 'math'], 42, 50, 'Junior Civil Engineer:68:0|Civil Engineer:88:3|Senior Civil Engineer:115:7|Chief Engineer:150:12', 'Design bridges, roads and cities.', { majors: ['engineering'], skillMin: 25, sensitivity: 0.5 }),
  C('mech_eng', 'Mechanical Engineering', 'engineering', 'bachelor', ['engineering', 'math'], 42, 48, 'Junior Mechanical Engineer:70:0|Mechanical Engineer:92:3|Senior Mechanical Engineer:118:7|Engineering Manager:150:12', 'Make machines that move the world.', { majors: ['engineering', 'physics'], skillMin: 25, sensitivity: 0.45 }),
  C('elec_eng', 'Electrical Engineering', 'engineering', 'bachelor', ['engineering', 'math'], 42, 48, 'Junior Electrical Engineer:72:0|Electrical Engineer:95:3|Senior Electrical Engineer:122:7|Principal Electrical Engineer:155:12', 'Power grids, chips and circuits.', { majors: ['engineering', 'physics'], skillMin: 25, sensitivity: 0.4 }),
  C('aero_eng', 'Aerospace Engineering', 'engineering', 'bachelor', ['engineering', 'math'], 45, 55, 'Aerospace Engineer I:80:0|Aerospace Engineer II:105:3|Senior Aerospace Engineer:135:7|Chief Aerospace Engineer:175:13', 'Design aircraft and spacecraft.', { majors: ['engineering', 'physics'], skillMin: 40, sensitivity: 0.35 }),
  C('architect', 'Architecture', 'engineering', 'bachelor', ['art', 'engineering'], 48, 55, 'Architectural Assistant:50:0|Architect:82:3|Senior Architect:110:7|Principal Architect:160:12', 'Design the spaces we live in.', { majors: ['architecture'], sensitivity: 0.6 }),
  C('scientist', 'Scientific Research', 'science', 'bachelor', ['science', 'math'], 45, 45, 'Research Assistant:45:0|Research Scientist:85:2:master|Senior Scientist:120:6:doctorate|Lead Scientist:155:10|Research Director:200:15', 'Push the boundaries of human knowledge.', { majors: ['biology', 'chemistry', 'physics', 'environmental', 'medicine'], skillMin: 30, sensitivity: 0.2 }),
  C('lab_tech', 'Laboratory', 'science', 'associate', ['science'], 40, 35, 'Lab Technician:45:0|Senior Lab Technician:58:4|Lab Manager:75:9', 'Run the experiments and keep the lab safe.', { sensitivity: 0.2 }),
  C('environmental', 'Sustainability', 'science', 'bachelor', ['science', 'business'], 40, 40, 'Environmental Consultant:55:0|Senior Environmental Consultant:75:4|Director of Sustainability:120:10', 'Help businesses go green.', { majors: ['environmental', 'biology', 'chemistry', 'engineering'], sensitivity: 0.4 }),
  C('astronaut', 'Space Exploration', 'science', 'master', ['engineering', 'science', 'athletics'], 55, 80, 'Astronaut Candidate:90:0|Astronaut:130:2|Mission Commander:165:8', 'Leave the planet. Literally.', { majors: ['engineering', 'physics', 'medicine', 'cs'], skillMin: 60, fitness: 70, maxEntryAge: 45, minAge: 26, sensitivity: 0, benefits: 1 }),
  // ── Trades & transport ───────────────────────────────────────────────────
  C('electrician', 'Electrical Trade', 'trades', 'none', ['mechanical', 'engineering'], 42, 45, 'Apprentice Electrician:35:0|Journeyman Electrician:60:4|Master Electrician:85:8|Electrical Contractor:120:12', 'Wire homes, offices and factories.', { sensitivity: 0.45, benefits: 0.5 }),
  C('plumber', 'Plumbing', 'trades', 'none', ['mechanical'], 42, 45, 'Apprentice Plumber:34:0|Plumber:58:4|Master Plumber:82:8|Plumbing Contractor:115:12', 'Water in, water out — and well paid for it.', { sensitivity: 0.4, benefits: 0.4 }),
  C('carpenter', 'Carpentry', 'trades', 'none', ['mechanical', 'art'], 42, 40, 'Apprentice Carpenter:32:0|Carpenter:50:3|Master Carpenter:68:8|Site Foreman:85:12', 'Build with wood and precision.', { sensitivity: 0.55, benefits: 0.4 }),
  C('construction', 'Construction', 'construction', 'none', ['mechanical', 'athletics'], 45, 55, 'Construction Laborer:38:0|Skilled Tradesperson:50:2|Site Supervisor:72:6|Construction Manager:105:10', 'Build the skyline, brick by brick.', { fitness: 30, sensitivity: 0.75, benefits: 0.5 }),
  C('mechanic', 'Automotive Repair', 'trades', 'none', ['mechanical', 'driving'], 42, 45, 'Apprentice Mechanic:32:0|Automotive Technician:50:3|Master Technician:68:7|Service Manager:85:11', 'Diagnose the rattle and fix it.', { sensitivity: 0.3, benefits: 0.4 }),
  C('welder', 'Welding', 'trades', 'highschool', ['mechanical'], 44, 50, 'Welder:45:0|Senior Welder:58:4|Welding Inspector:75:9', 'Fuse metal for pipelines, ships and skyscrapers.', { certs: ['welding'], certMode: 'required', sensitivity: 0.55 }),
  C('trucker', 'Trucking & Delivery', 'transport', 'none', ['driving'], 50, 50, 'Delivery Driver:38:0|Truck Driver:55:2|Owner-Operator:85:7', 'Keep the shelves stocked across the country.', { sensitivity: 0.5, benefits: 0.4 }),
  C('pilot', 'Aviation', 'transport', 'highschool', ['driving', 'math'], 40, 65, 'First Officer:90:0|Captain:200:8|Senior Captain:280:15', 'Fly commercial airliners around the world.', { certs: ['pilot_license'], certMode: 'required', sensitivity: 0.6, benefits: 1 }),
  C('flight_attendant', 'Cabin Crew', 'transport', 'highschool', ['charisma'], 38, 55, 'Flight Attendant:45:0|Senior Flight Attendant:55:4|Purser:68:9', 'Safety and service at 35,000 feet.', { maxEntryAge: 45, sensitivity: 0.6, benefits: 0.9 }),
  C('factory', 'Manufacturing', 'manufacturing', 'none', ['mechanical'], 42, 50, 'Production Worker:35:0|Machine Operator:42:2|Shift Supervisor:55:6|Plant Manager:100:12', 'Make the things the world buys.', { sensitivity: 0.7, benefits: 0.6 }),
  C('farmer', 'Agriculture', 'agriculture', 'none', ['athletics', 'mechanical'], 55, 50, 'Farmhand:30:0|Farmer:45:4|Farm Owner:80:10', 'Work the land from dawn to dusk.', { sensitivity: 0.25, benefits: 0.1 }),
  C('warehouse', 'Logistics', 'transport', 'none', ['athletics'], 40, 50, 'Warehouse Associate:34:0|Forklift Operator:40:1|Warehouse Supervisor:52:4|Logistics Manager:80:9', 'Pick, pack and ship.', { sensitivity: 0.5, benefits: 0.6 }),
  C('security', 'Security Services', 'public safety', 'none', ['athletics'], 42, 45, 'Security Guard:33:0|Security Supervisor:42:3|Security Manager:60:8', 'Watch the doors so others can sleep.', { sensitivity: 0.3, benefits: 0.4 }),
  C('cleaner', 'Facilities', 'services', 'none', ['athletics'], 40, 40, 'Cleaner:28:0|Custodial Supervisor:36:3|Facilities Manager:65:8', 'Keep buildings spotless and running.', { sensitivity: 0.3, benefits: 0.3 }),
  // ── Hospitality & retail ─────────────────────────────────────────────────
  C('chef', 'Culinary', 'hospitality', 'none', ['cooking', 'leadership'], 52, 72, 'Line Cook:32:0|Sous Chef:48:3|Head Chef:65:6|Executive Chef:90:10', 'Fire, knives and service at 8pm sharp.', { skillMin: 15, sensitivity: 0.6, benefits: 0.3 }),
  C('waiter', 'Restaurant Service', 'hospitality', 'none', ['charisma'], 38, 55, 'Server:28:0|Head Server:34:2|Restaurant Manager:55:5', 'Smile, carry four plates, earn tips.', { minAge: 16, sensitivity: 0.65, benefits: 0.2 }),
  C('hotel', 'Hotel Management', 'hospitality', 'highschool', ['charisma', 'business'], 42, 50, 'Front Desk Agent:32:0|Hotel Supervisor:42:3|Hotel Manager:70:7|Hotel General Manager:110:12', 'Make strangers feel at home.', { sensitivity: 0.65, benefits: 0.5 }),
  C('retail', 'Retail', 'retail', 'none', ['charisma', 'business'], 38, 45, 'Retail Associate:29:0|Shift Supervisor:35:2|Store Manager:55:5|District Manager:85:10', 'Stock shelves, serve customers, run stores.', { minAge: 16, sensitivity: 0.55, benefits: 0.3 }),
  C('stylist', 'Hairdressing', 'services', 'none', ['art', 'charisma'], 40, 40, 'Junior Stylist:28:0|Hair Stylist:40:2|Senior Stylist:52:6|Salon Manager:60:10', 'Cut, colour and listen to everyone’s stories.', { certs: ['cosmetology'], certMode: 'required', sensitivity: 0.4, benefits: 0.2 }),
  C('trainer', 'Fitness', 'services', 'highschool', ['athletics', 'charisma'], 40, 35, 'Personal Trainer:40:0|Senior Trainer:55:4|Fitness Manager:70:8', 'Get clients strong and keep them motivated.', { certs: ['pt_cert'], certMode: 'required', fitness: 60, sensitivity: 0.5, benefits: 0.3 }),
  C('event_planner', 'Events', 'hospitality', 'highschool', ['business', 'charisma'], 45, 62, 'Event Coordinator:42:0|Event Manager:58:3|Events Director:85:8', 'Weddings, launches and festivals that run like clockwork.', { sensitivity: 0.7, benefits: 0.4 }),
  // ── Media & arts ─────────────────────────────────────────────────────────
  C('journalist', 'Journalism', 'media', 'bachelor', ['writing', 'charisma'], 45, 65, 'Junior Reporter:38:0|Reporter:55:2|Senior Correspondent:78:6|Editor:95:9|Editor-in-Chief:150:15', 'Chase the story and hold power to account.', { majors: ['journalism', 'communications', 'literature', 'political_science', 'history'], sensitivity: 0.5 }),
  C('writer', 'Writing', 'arts', 'none', ['writing', 'art'], 35, 50, 'Freelance Writer:28:0|Published Author:60:3|Bestselling Author:220:8', 'Write books. Hope someone reads them.', { special: 'fame', skillMin: 35, remote: true, sensitivity: 0.3, benefits: 0 }),
  C('musician', 'Music', 'arts', 'none', ['music', 'charisma'], 40, 60, 'Street Musician:15:0|Session Musician:35:2|Touring Musician:70:4|Recording Artist:150:7|Music Star:1500:10', 'Play for tips, then for stadiums.', { special: 'fame', skillMin: 30, minAge: 14, sensitivity: 0.4, benefits: 0 }),
  C('actor', 'Acting', 'arts', 'none', ['charisma', 'art'], 40, 65, 'Extra:18:0|Theatre Actor:35:2|Television Actor:80:4|Film Actor:250:7|Movie Star:3000:10', 'Audition a hundred times; land one role.', { special: 'fame', skillMin: 25, minAge: 8, sensitivity: 0.4, benefits: 0 }),
  C('graphic', 'Graphic Design', 'media', 'bachelor', ['art'], 40, 45, 'Junior Graphic Designer:42:0|Graphic Designer:58:2|Senior Graphic Designer:75:5|Art Director:110:9', 'Make brands and ideas look good.', { majors: ['fine_arts', 'communications', 'architecture'], certs: ['design_cert'], certMode: 'alternative', remote: true, sensitivity: 0.5 }),
  C('photographer', 'Photography', 'arts', 'none', ['art'], 40, 45, 'Photography Assistant:30:0|Photographer:48:2|Senior Photographer:65:6|Studio Owner:90:10', 'Capture moments that matter.', { skillMin: 20, sensitivity: 0.55, benefits: 0.1 }),
  C('influencer', 'Content Creation', 'media', 'none', ['charisma', 'art'], 40, 55, 'Content Creator:20:0|Influencer:60:2|Celebrity Influencer:400:5', 'Post, grow, monetise, repeat.', { special: 'fame', remote: true, minAge: 13, sensitivity: 0.45, benefits: 0 }),
  C('film', 'Film Production', 'media', 'bachelor', ['art', 'leadership'], 55, 70, 'Production Assistant:35:0|Assistant Director:60:3|Producer:110:7|Film Director:250:12', 'Bring stories to the big screen.', { majors: ['film', 'communications', 'fine_arts', 'literature'], sensitivity: 0.5 }),
  // ── Sports ───────────────────────────────────────────────────────────────
  C('athlete', 'Professional Sport', 'sports', 'none', ['athletics'], 40, 70, 'Amateur Athlete:15:0|Professional Athlete:90:2|Star Athlete:900:5|Sports Legend:5000:9', 'Train like a machine and compete with the best.', { special: 'athlete', skillMin: 55, fitness: 75, minAge: 16, maxEntryAge: 26, sensitivity: 0.1, benefits: 0.5 }),
  C('coach', 'Coaching', 'sports', 'highschool', ['athletics', 'leadership'], 45, 55, 'Assistant Coach:40:0|Head Coach:70:5|National Team Coach:150:12', 'Turn talent into champions.', { skillMin: 35, sensitivity: 0.2 }),
];

// Part-time jobs available to teenagers and students. Salaries are hourly × 52 × hours.
export interface PartTimeJob { id: string; title: string; hourly: number; hours: number; minAge: number; skills: SkillId[]; industry: string; needs?: 'car' | 'academic'; }
export const PART_TIME_JOBS: PartTimeJob[] = [
  { id: 'pt_fastfood', title: 'Fast Food Crew', hourly: 12, hours: 15, minAge: 15, skills: ['cooking'], industry: 'hospitality' },
  { id: 'pt_cashier', title: 'Supermarket Cashier', hourly: 13, hours: 15, minAge: 15, skills: ['charisma'], industry: 'retail' },
  { id: 'pt_babysitter', title: 'Babysitter', hourly: 15, hours: 8, minAge: 13, skills: ['charisma'], industry: 'services' },
  { id: 'pt_dogwalker', title: 'Dog Walker', hourly: 14, hours: 6, minAge: 12, skills: ['athletics'], industry: 'services' },
  { id: 'pt_lifeguard', title: 'Lifeguard', hourly: 14, hours: 12, minAge: 16, skills: ['athletics'], industry: 'services' },
  { id: 'pt_tutor', title: 'Private Tutor', hourly: 22, hours: 6, minAge: 15, skills: ['academic'], industry: 'education', needs: 'academic' },
  { id: 'pt_barista', title: 'Barista', hourly: 14, hours: 16, minAge: 16, skills: ['cooking', 'charisma'], industry: 'hospitality' },
  { id: 'pt_waiter', title: 'Waiter', hourly: 15, hours: 16, minAge: 16, skills: ['charisma'], industry: 'hospitality' },
  { id: 'pt_retail', title: 'Retail Assistant', hourly: 14, hours: 16, minAge: 16, skills: ['charisma'], industry: 'retail' },
  { id: 'pt_library', title: 'Library Assistant', hourly: 13, hours: 10, minAge: 16, skills: ['writing'], industry: 'education' },
  { id: 'pt_warehouse', title: 'Warehouse Picker', hourly: 17, hours: 20, minAge: 18, skills: ['athletics'], industry: 'transport' },
  { id: 'pt_delivery', title: 'Food Delivery Rider', hourly: 16, hours: 15, minAge: 18, skills: ['driving'], industry: 'transport' },
  { id: 'pt_rideshare', title: 'Rideshare Driver', hourly: 20, hours: 15, minAge: 21, skills: ['driving'], industry: 'transport', needs: 'car' },
];

const careerMap = new Map(CAREERS.map((c) => [c.id, c]));
export function getCareer(id: string): Career | undefined { return careerMap.get(id); }

export const EDU_RANK: Record<EduLevel, number> = {
  none: 0, primary: 1, secondary: 2, highschool: 3, vocational: 4, associate: 5, bachelor: 6, master: 7, doctorate: 8, professional: 8,
};
export const EDU_LABEL: Record<EduLevel, string> = {
  none: 'No formal education', primary: 'Primary school', secondary: 'Secondary school', highschool: 'High school diploma',
  vocational: 'Vocational diploma', associate: 'Associate degree', bachelor: 'Bachelor’s degree', master: 'Master’s degree',
  doctorate: 'Doctorate (PhD)', professional: 'Professional degree',
};

export const STEM_MAJORS = STEM;
export const totalOccupations = () => CAREERS.reduce((n, c) => n + c.levels.length, 0) + PART_TIME_JOBS.length;
