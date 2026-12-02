// Personal finance: taxes, monthly bills, loans, credit, investments,
// statements, retirement accounts and bankruptcy.
import { fmtMoney } from '../format';
import type { ActionResult, Finances, GameState, Loan, StatementLine } from '../types';
import { clamp, amortizedPayment, newId, round } from '../util';
import { addMonths, dateOf } from '../time';
import { getCity, getCountry } from '../data/world';
import { getCondition } from '../data/people';
import { VEHICLE_MODELS } from '../data/assets';
import {
  ageOf, canAfford, charge, childrenOf, cost, earn, getRel, householdSize, liquid, livesWithParents, log,
  moodlet, partnerOf, player, playerAge, playerCountry, stat,
} from './core';
import { payDividends } from './economy';

export function initFinances(): Finances {
  return {
    checking: 0, savings: 0, retirement: 0, retirementRate: 0.05, creditCard: null, loans: [], holdings: {},
    creditScore: 650, missedPayments: 0, bankruptcyDay: null, transactions: [], statements: [], pendingLines: [],
    ytd: { gross: 0, tax: 0, capitalGains: 0, other: 0, year: 0 }, taxHistory: [], netWorthHistory: [],
    healthInsurance: 'none', lifeInsurance: false, subscriptions: [], allowance: 0, parentSupport: 0, unemployment: null, pension: 0,
  };
}

// ── Tax ──────────────────────────────────────────────────────────────────────

export interface TaxBreakdown { income: number; social: number; local: number; total: number; effective: number; marginal: number; }

/** Annual tax on employment income (USD-eq in, USD-eq out), indexed for inflation. */
export function annualTax(g: GameState, countryId: string, grossUsd: number): TaxBreakdown {
  const c = getCountry(countryId);
  const pi = g.economy.priceIndex;
  const local = (grossUsd * c.fx) / pi; // real 2026 local currency
  const taxable = Math.max(0, local - c.tax.deduction);
  let income = 0;
  let prev = 0;
  let marginal = 0;
  for (const [upTo, rate] of c.tax.brackets) {
    if (taxable > prev) {
      income += (Math.min(taxable, upTo) - prev) * rate;
      marginal = rate;
    }
    prev = upTo;
    if (taxable <= upTo) break;
  }
  const social = local * c.tax.social;
  const loc = taxable * (c.tax.local ?? 0);
  const toUsd = (v: number) => (v / c.fx) * pi;
  const total = toUsd(income + social + loc);
  return { income: toUsd(income), social: toUsd(social), local: toUsd(loc), total, effective: grossUsd > 0 ? total / grossUsd : 0, marginal: marginal + c.tax.social + (c.tax.local ?? 0) };
}

// ── Projections ──────────────────────────────────────────────────────────────

export function commuteKmPerMonth(g: GameState): number {
  const p = player(g);
  const res = g.residenceId ? g.properties[g.residenceId] : null;
  const city = getCity(p.cityId);
  const hood = city.neighborhoods.find((n) => n.name === res?.neighborhood) ?? city.neighborhoods[0];
  const commuting = (p.job && !p.job.remote) || !!p.education.current;
  if (!commuting) return 300; // errands
  return (hood.commuteMin / 60) * 32 * 2 * 21.7 + 300;
}

export function vehicleMonthlyCosts(g: GameState): StatementLine[] {
  const lines: StatementLine[] = [];
  const p = player(g);
  const country = playerCountry(g);
  const km = g.habits.commute === 'car' ? commuteKmPerMonth(g) : 250;
  let primaryUsed = false;
  for (const v of Object.values(g.vehicles)) {
    const m = VEHICLE_MODELS.find((x) => x.id === v.modelId);
    if (!m) continue;
    const motor = m.needsLicense;
    if (motor && !primaryUsed && (g.habits.commute === 'car')) {
      primaryUsed = true;
      const energy = m.electric ? (km * m.consumption) / 100 * 0.2 : (km * m.consumption) / 100 * country.fuelPrice;
      lines.push({ label: `Fuel/charging – ${v.name}`, amount: -Math.round(energy * g.economy.priceIndex), category: 'transport' });
    }
    const age = dateOf(g.day).y - v.year;
    const maint = (motor ? 45 : 6) * (1 + age * 0.09) * (1.6 - m.reliability / 100) * (1.4 - v.condition / 200);
    lines.push({ label: `Maintenance – ${v.name}`, amount: -cost(g, maint), category: 'transport' });
    if (motor && v.insured) {
      const pAge = playerAge(g);
      const ageFactor = pAge < 21 ? 2.4 : pAge < 25 ? 1.7 : pAge > 75 ? 1.4 : 1;
      const record = 1 + (g.stats.accidents ?? 0) * 0.25;
      const prem = (v.value * 0.025 + 450) / 12 * ageFactor * record;
      lines.push({ label: `Insurance – ${v.name}`, amount: -cost(g, prem), category: 'insurance' });
    }
  }
  if (!primaryUsed && g.habits.commute === 'car') {
    // Car commuting without a car means taxis.
    lines.push({ label: 'Taxis & rideshares', amount: -cost(g, 260), category: 'transport' });
  }
  if (g.habits.commute === 'transit') lines.push({ label: 'Public transport pass', amount: -cost(g, ageOf(g, p) < 18 ? 30 : 85), category: 'transport' });
  return lines;
}

const DIET_COST = { junk: 230, cheap: 250, balanced: 380, healthy: 480, premium: 760 };
const SPEND_COST = { frugal: 120, moderate: 350, comfortable: 800, lavish: 2200 };

/** All recurring monthly expenses the player is responsible for (negative amounts). */
export function projectedExpenses(g: GameState): StatementLine[] {
  const p = player(g);
  const age = ageOf(g, p);
  const lines: StatementLine[] = [];
  const add = (label: string, amount: number, category: string) => { if (amount > 0.5) lines.push({ label, amount: -Math.round(amount), category }); };
  const withParents = livesWithParents(g);
  const hs = householdSize(g);
  const country = playerCountry(g);
  const res = g.residenceId ? g.properties[g.residenceId] : null;
  const frugal = p.traits.includes('frugal') ? 0.9 : p.traits.includes('spendthrift') ? 1.15 : 1;

  if (age < 18 && withParents) {
    // Parents pay the bills; only the player's own discretionary spending applies.
    if (g.finances.allowance > 0) add('Snacks, games & treats', g.finances.allowance * 0.5, 'lifestyle');
  } else {
    if (res && res.ownership === 'rented') add(`Rent – ${res.name}`, res.rent, 'housing');
    if (withParents && g.flags.rentToParents) add('Rent paid to parents', g.flags.rentToParents, 'housing');
    if (!withParents && res) {
      add('Electricity & heating', cost(g, 45 + res.sizeSqm * 0.75), 'utilities');
      add('Water', cost(g, 20 + res.sizeSqm * 0.18 + hs.adults * 8), 'utilities');
      add('Internet', cost(g, 55), 'utilities');
    }
    add('Mobile phone', cost(g, 35), 'utilities');
    const diet = DIET_COST[g.habits.diet];
    const jobless = !p.job && !Object.values(g.businesses).some((b) => b.status === 'active') && g.finances.pension <= 0;
    const parentsPay = withParents && (jobless || age < 20);
    if (!parentsPay) add('Groceries', cost(g, diet * (withParents ? 0.45 : hs.adults) + diet * 0.55 * hs.children) * frugal, 'food');
    add('Lifestyle & personal spending', cost(g, SPEND_COST[g.habits.spending] * (withParents ? 0.6 : 1)) * frugal, 'lifestyle');
  }
  // Health insurance.
  if (age >= 18 || !withParents) {
    if (country.healthcare === 'private') {
      if (p.job?.benefits) add('Health insurance (employer plan)', cost(g, 130), 'insurance');
      else if (g.finances.healthInsurance !== 'none') add(`Health insurance (${g.finances.healthInsurance})`, cost(g, (g.finances.healthInsurance === 'premium' ? 620 : 360) * (1 + Math.max(0, age - 30) * 0.025)), 'insurance');
    } else if (country.healthcare === 'mixed' && g.finances.healthInsurance !== 'none') {
      add(`Private health cover (${g.finances.healthInsurance})`, cost(g, g.finances.healthInsurance === 'premium' ? 160 : 70), 'insurance');
    }
  }
  if (g.finances.lifeInsurance) add('Life insurance', cost(g, 18 + Math.max(0, age - 25) * 2.2), 'insurance');
  // Children.
  const kids = childrenOf(g, p).filter((c) => c.alive && c.householdWithPlayer && ageOf(g, c) < 18);
  for (const c of kids) {
    const ca = ageOf(g, c);
    add(`Child costs – ${c.firstName}`, cost(g, (ca < 5 ? 650 : 850) * g.parenting.childBudget), 'children');
    if (ca < 5 && g.flags.childcare === 'daycare') add(`Daycare – ${c.firstName}`, cost(g, 1100), 'children');
    if (ca < 12 && g.flags.childcare === 'nanny') add(`Nanny – ${c.firstName}`, cost(g, 900), 'children');
    if (c.education.current && c.education.current.tier >= 3 && ca < 18) add(`Private school – ${c.firstName}`, cost(g, 1600), 'children');
  }
  if (g.flags.childSupport) add('Child support', g.flags.childSupport, 'children');
  if (g.flags.alimony) add('Alimony', g.flags.alimony, 'family');
  if (g.flags.elderCare) add('Elder care for parent', g.flags.elderCare, 'family');
  // Transport.
  for (const l of vehicleMonthlyCosts(g)) lines.push(l);
  // Vices.
  const smoke = { none: 0, occasional: 40, regular: 160, heavy: 320 }[g.habits.smoking];
  const drink = { none: 0, social: 50, regular: 140, heavy: 320 }[g.habits.drinking];
  add('Cigarettes', cost(g, smoke), 'lifestyle');
  add('Alcohol & nights out', cost(g, drink), 'lifestyle');
  // Subscriptions.
  const SUBS: Record<string, [string, number]> = { gym: ['Gym membership', 45], streaming: ['Streaming services', 22], dating: ['Dating app premium', 30], music: ['Music subscription', 11], news: ['News subscription', 15] };
  for (const s of g.finances.subscriptions) { const d = SUBS[s]; if (d) add(d[0], cost(g, d[1]), 'subscriptions'); }
  // Medical treatments.
  const healthMult = country.healthcare === 'public' ? 0.08 : country.healthcare === 'mixed' ? 0.35 : 1;
  const insMult = g.finances.healthInsurance === 'premium' || p.job?.benefits ? 0.2 : g.finances.healthInsurance === 'basic' ? 0.45 : 1;
  for (const c of p.health.conditions) {
    if (!c.treated || (age < 18 && withParents)) continue;
    const def = getCondition(c.id);
    add(`Treatment – ${def.name}`, cost(g, def.treatmentCost * healthMult * (country.healthcare === 'private' ? insMult : 1)), 'health');
  }
  // Owned property running costs.
  for (const prop of Object.values(g.properties)) {
    if (prop.ownership !== 'owned') continue;
    const pc = getCountry(getCity(prop.cityId).countryId);
    add(`Property tax – ${prop.name}`, (prop.value * pc.propertyTaxRate) / 12, 'housing');
    if (prop.kind !== 'land') add(`Maintenance – ${prop.name}`, ((prop.value * 0.008) / 12) * (1.6 - prop.condition / 100), 'housing');
    if (prop.kind !== 'land' && prop.id !== g.residenceId) add(`Insurance – ${prop.name}`, cost(g, 40 + prop.sizeSqm * 0.25, prop.cityId), 'insurance');
    else if (prop.kind !== 'land') add('Home insurance', cost(g, 40 + prop.sizeSqm * 0.25, prop.cityId), 'insurance');
  }
  // Loans.
  for (const l of g.finances.loans) {
    if (l.deferredUntil && l.deferredUntil > g.day) continue;
    add(l.label, Math.min(l.monthlyPayment, l.balance * (1 + l.rate / 12)), 'debt');
  }
  if (g.finances.creditCard && g.finances.creditCard.balance > 0) {
    add('Credit card minimum payment', Math.min(g.finances.creditCard.balance, Math.max(cost(g, 25, undefined, false), g.finances.creditCard.balance * 0.03)), 'debt');
  }
  return lines;
}

/** Monthly income projections (positive amounts, net of tax where applicable). */
export function projectedIncome(g: GameState): { lines: StatementLine[]; gross: number; tax: number; retirement: number } {
  const p = player(g);
  const lines: StatementLine[] = [];
  let gross = 0;
  let tax = 0;
  let retirement = 0;
  const country = playerCountry(g);
  if (p.job && !p.job.businessId) {
    const monthly = p.job.salary / 12;
    const t = annualTax(g, country.id, p.job.salary).total / 12;
    const contrib = p.job.partTime ? 0 : monthly * g.finances.retirementRate;
    gross += monthly;
    tax += t;
    retirement += contrib;
    lines.push({ label: `Salary – ${p.job.employer}`, amount: Math.round(monthly - t - contrib), category: 'income' });
  }
  for (const b of Object.values(g.businesses)) {
    if (b.status !== 'active' || b.ownerSalary <= 0) continue;
    const t = annualTax(g, country.id, b.ownerSalary * 12).total / 12;
    gross += b.ownerSalary;
    tax += t;
    lines.push({ label: `Owner’s salary – ${b.name}`, amount: Math.round(b.ownerSalary - t), category: 'income' });
  }
  if (g.finances.unemployment && g.finances.unemployment.monthsLeft > 0) lines.push({ label: 'Unemployment benefit', amount: Math.round(g.finances.unemployment.monthly), category: 'income' });
  if (g.finances.pension > 0) {
    const t = annualTax(g, country.id, g.finances.pension * 12).total / 12;
    lines.push({ label: 'State pension', amount: Math.round(g.finances.pension - t * 0.5), category: 'income' });
  }
  if (g.finances.allowance > 0) lines.push({ label: 'Allowance from parents', amount: Math.round(g.finances.allowance), category: 'income' });
  if (g.finances.parentSupport > 0) lines.push({ label: 'Support from parents', amount: Math.round(g.finances.parentSupport), category: 'income' });
  for (const prop of Object.values(g.properties)) {
    if (prop.tenant) lines.push({ label: `Rent from tenant – ${prop.name}`, amount: Math.round(prop.tenant.rent), category: 'income' });
  }
  const contrib = partnerContribution(g);
  if (contrib > 0) lines.push({ label: 'Partner’s share of household costs', amount: Math.round(contrib), category: 'income' });
  return { lines, gross, tax, retirement };
}

/** Partner living with the player pays a share of shared costs proportional to income. */
export function partnerContribution(g: GameState): number {
  const p = player(g);
  const partner = partnerOf(g, p);
  if (!partner || !partner.alive) return 0;
  const r = getRel(g, p.id, partner.id);
  if (!r?.livingTogether) return 0;
  const shared = projectedExpenses(g).filter((l) => ['housing', 'utilities', 'food', 'children'].includes(l.category) || l.label.startsWith('Mortgage')).reduce((s, l) => s - l.amount, 0);
  const myIncome = (p.job?.salary ?? 0) + Object.values(g.businesses).reduce((s, b) => s + b.ownerSalary * 12, 0);
  const theirIncome = partner.job?.salary ?? (partner.wealth > 0 ? 6000 : 0);
  const share = theirIncome + myIncome > 0 ? theirIncome / (theirIncome + myIncome) : 0.5;
  return Math.max(0, shared * clamp(share, 0.1, 0.9));
}

// ── Monthly processing ───────────────────────────────────────────────────────

function finalizeStatement(g: GameState) {
  const f = g.finances;
  if (!f.pendingLines.length) return;
  const income = f.pendingLines.filter((l) => l.amount > 0).sort((a, b) => b.amount - a.amount);
  const expenses = f.pendingLines.filter((l) => l.amount < 0).sort((a, b) => a.amount - b.amount);
  const net = f.pendingLines.reduce((s, l) => s + l.amount, 0);
  f.statements.unshift({ day: addMonths(g.day, -1), income, expenses, net });
  if (f.statements.length > 36) f.statements.length = 36;
  f.pendingLines = [];
}

export function monthlyFinances(g: GameState) {
  const f = g.finances;
  const p = player(g);
  const age = ageOf(g, p);
  finalizeStatement(g);

  // Year rollover for tax summary.
  const yr = dateOf(g.day).y;
  if (f.ytd.year !== yr) {
    if (f.ytd.year && f.ytd.gross > 0) {
      f.taxHistory.unshift({ year: f.ytd.year, gross: Math.round(f.ytd.gross), tax: Math.round(f.ytd.tax), effective: f.ytd.tax / f.ytd.gross });
      if (f.taxHistory.length > 80) f.taxHistory.length = 80;
      log(g, `Tax year ${f.ytd.year} closed: earned ${fmtMoney(g, Math.round(f.ytd.gross))} gross, paid ${fmtMoney(g, Math.round(f.ytd.tax))} in tax.`, 'money', 0);
    }
    f.ytd = { gross: 0, tax: 0, capitalGains: 0, other: 0, year: yr };
  }

  // Income.
  const inc = projectedIncome(g);
  for (const l of inc.lines) earn(g, l.amount, l.label, l.category);
  f.ytd.gross += inc.gross;
  f.ytd.tax += inc.tax;
  if (inc.retirement > 0) {
    f.retirement += inc.retirement * (p.job?.benefits ? 2 : 1); // employer match
  }
  if (f.unemployment) {
    f.unemployment.monthsLeft -= 1;
    if (f.unemployment.monthsLeft <= 0) {
      f.unemployment = null;
      log(g, 'Your unemployment benefits have run out.', 'money', 2);
    }
  }
  // Savings interest.
  if (f.savings > 0) {
    const interest = (f.savings * Math.max(0, g.economy.interestRate - 0.005)) / 12;
    f.savings += interest;
    f.ytd.other += interest;
  }
  // Retirement account tracks a 70/30 portfolio.
  const widx = g.market.stocks.WIDX?.price ?? 1;
  const bond = g.market.stocks.BOND?.price ?? 1;
  const last = g.flags.lastPortfolio as [number, number] | undefined;
  if (last && f.retirement > 0) f.retirement *= 0.7 * (widx / last[0]) + 0.3 * (bond / last[1]);
  g.flags.lastPortfolio = [widx, bond];
  // Retired: draw down retirement savings when cash runs low.
  if (p.retired && age >= 60 && f.retirement > 0 && f.checking < -projectedExpenses(g).reduce((s, l) => s + l.amount, 0) * 2) {
    const draw = Math.min(f.retirement, f.retirement * 0.045 / 12 + cost(g, 500));
    f.retirement -= draw;
    earn(g, Math.round(draw), 'Retirement account withdrawal', 'income');
  }
  if (dateOf(g.day).m % 3 === 1) payDividends(g, (a, l) => earn(g, a, l, 'investments'));

  // Expenses: essentials first; discretionary spending is limited to the cash you actually have.
  const DISCRETIONARY = ['lifestyle', 'subscriptions', 'social'];
  const lines = projectedExpenses(g);
  for (const l of lines) if (!DISCRETIONARY.includes(l.category)) charge(g, -l.amount, l.label, l.category);
  for (const l of lines) {
    if (!DISCRETIONARY.includes(l.category)) continue;
    const avail = Math.max(0, f.checking + f.savings);
    const amt = Math.min(-l.amount, avail);
    if (amt > 0) charge(g, amt, l.label, l.category);
  }

  // Loans amortise.
  for (const loan of f.loans) {
    if (loan.deferredUntil && loan.deferredUntil > g.day) {
      loan.balance *= 1 + loan.rate / 12 * 0.5; // subsidised interest while studying
      continue;
    }
    const interest = loan.balance * (loan.rate / 12);
    const pay = Math.min(loan.monthlyPayment, loan.balance + interest);
    loan.balance = Math.max(0, loan.balance + interest - pay);
  }
  const finished = f.loans.filter((l) => l.balance < 1);
  for (const l of finished) log(g, `You paid off your ${l.label.toLowerCase()}! 🎉`, 'money', 2);
  if (finished.length) moodlet(g, 'loan_paid', 'Paid off a loan', 8, 30);
  f.loans = f.loans.filter((l) => l.balance >= 1);
  for (const v of Object.values(g.vehicles)) if (v.loanId && !f.loans.find((l) => l.id === v.loanId)) v.loanId = null;

  // Credit card: minimum was charged above; interest on the rest.
  if (f.creditCard) {
    const cc = f.creditCard;
    const minPay = Math.min(cc.balance, Math.max(cost(g, 25, undefined, false), cc.balance * 0.03));
    cc.balance = Math.max(0, cc.balance - minPay);
    if (cc.balance > 0) cc.balance *= 1 + cc.apr / 12;
  }

  // Minors can't go into debt: parents cover any shortfall.
  if (age < 18 && f.checking < 0) {
    const par = [p.fatherId, p.motherId].map((id) => (id ? g.people[id] : undefined)).find((x) => x?.alive);
    if (par) par.wealth += f.checking;
    f.checking = 0;
  }
  // Overdraft / missed payments. Persistent overdrafts go to collections.
  if (f.checking < -cost(g, 300, undefined, false)) g.flags.overdraftMonths = (g.flags.overdraftMonths ?? 0) + 1;
  else g.flags.overdraftMonths = 0;
  if ((g.flags.overdraftMonths ?? 0) >= 3 && age >= 18) {
    const debt = Math.round(-f.checking);
    f.checking = 0;
    const rate = 0.18;
    f.loans.push({ id: newId(g, 'l'), kind: 'personal', label: 'Debt collection payment plan', principal: debt, balance: debt, rate, termMonths: 48, monthlyPayment: round(amortizedPayment(debt, rate, 48), 2), startDay: g.day, collateralId: null, missed: 0 });
    f.creditScore = Math.max(300, f.creditScore - 60);
    g.flags.overdraftMonths = 0;
    stat(g, 'collections');
    moodlet(g, 'collections', 'Debt collectors calling', -15, 120);
    log(g, `Your unpaid overdraft of ${fmtMoney(g, Math.round(debt))} was sent to collections and turned into a payment plan at 18% interest. Your credit score took a big hit.`, 'money', 3);
  }
  if (f.checking < 0) {
    const fee = cost(g, 35, undefined, false);
    f.checking -= fee;
    f.missedPayments += 1;
    stat(g, 'missedPayments');
    log(g, `Your account is overdrawn. A missed payment was reported and you were charged a ${fmtMoney(g, Math.round(fee))} fee.`, 'money', 2);
    moodlet(g, 'overdrawn', 'Money worries', -12, 35);
  } else if (f.missedPayments > 0 && dateOf(g.day).m === 1) {
    f.missedPayments = Math.max(0, f.missedPayments - 1);
  }
  updateCreditScore(g);

  // Parents pay allowance to minors (re-evaluated monthly).
  updateAllowance(g);

  // Net worth tracking.
  f.netWorthHistory.push({ day: g.day, value: Math.round(netWorth(g)) });
  if (f.netWorthHistory.length > 1300) f.netWorthHistory.shift();
}

function updateCreditScore(g: GameState) {
  const f = g.finances;
  if (playerAge(g) < 18) return;
  let target = 720;
  const util = f.creditCard && f.creditCard.limit > 0 ? f.creditCard.balance / f.creditCard.limit : 0;
  target -= util > 0.3 ? (util - 0.3) * 200 : 0;
  target -= f.missedPayments * 45;
  target += Math.min(60, (g.stats.monthsOfCredit ?? 0) / 4);
  if (f.loans.length && f.missedPayments === 0) target += 25;
  if (f.checking < 0) target -= 40;
  if (f.bankruptcyDay && g.day - f.bankruptcyDay < 365 * 7) target = Math.min(target, 560);
  f.creditScore = Math.round(clamp(f.creditScore + (target - f.creditScore) * 0.12, 300, 850));
  if (f.creditCard || f.loans.length) g.stats.monthsOfCredit = (g.stats.monthsOfCredit ?? 0) + 1;
}

function updateAllowance(g: GameState) {
  const p = player(g);
  const age = ageOf(g, p);
  if (age < 6 || age >= 18 || !livesWithParents(g)) { g.finances.allowance = 0; return; }
  const parents = [p.fatherId, p.motherId].map((id) => (id ? g.people[id] : null)).filter((x) => x && x.alive);
  if (!parents.length) { g.finances.allowance = 0; return; }
  const wealth = parents.reduce((s, x) => s + Math.max(0, x!.wealth), 0);
  const tier = g.flags.familyTier ?? 2;
  const bond = parents.reduce((s, x) => s + (getRel(g, p.id, x!.id)?.bond ?? 30), 0) / parents.length;
  const base = (4 + age * 2.2) * [0.3, 0.6, 1, 1.6, 3][tier] * (bond > 0 ? 1 : 0.4);
  g.finances.allowance = Math.round(cost(g, base) * (wealth < 0 ? 0.3 : 1));
}

// ── Net worth ────────────────────────────────────────────────────────────────

export function portfolioValue(g: GameState) {
  return Object.entries(g.finances.holdings).reduce((s, [sym, h]) => s + h.shares * (g.market.stocks[sym]?.price ?? 0), 0);
}
export function totalDebt(g: GameState) {
  return g.finances.loans.reduce((s, l) => s + l.balance, 0) + (g.finances.creditCard?.balance ?? 0) + Math.max(0, -g.finances.checking);
}
export function assets(g: GameState) {
  const props = Object.values(g.properties).filter((p) => p.ownership === 'owned').reduce((s, p) => s + p.value, 0);
  const vehicles = Object.values(g.vehicles).reduce((s, v) => s + v.value, 0);
  const business = Object.values(g.businesses).filter((b) => b.status === 'active').reduce((s, b) => s + b.valuation, 0);
  return { cash: Math.max(0, g.finances.checking) + g.finances.savings, retirement: g.finances.retirement, investments: portfolioValue(g), property: props, vehicles, business };
}
export function netWorth(g: GameState) {
  const a = assets(g);
  return a.cash + a.retirement + a.investments + a.property + a.vehicles + a.business - totalDebt(g);
}
export function monthlyGrossIncome(g: GameState) {
  const p = player(g);
  return (p.job?.salary ?? 0) / 12 + Object.values(g.businesses).reduce((s, b) => s + (b.status === 'active' ? b.ownerSalary : 0), 0) + Object.values(g.properties).reduce((s, x) => s + (x.tenant?.rent ?? 0), 0) + g.finances.pension;
}

// ── Banking actions ──────────────────────────────────────────────────────────

export function transfer(g: GameState, from: 'checking' | 'savings', amount: number): ActionResult {
  const f = g.finances;
  amount = Math.round(amount);
  if (amount <= 0) return { ok: false, message: 'Enter an amount greater than zero.' };
  if (f[from] < amount) return { ok: false, message: 'Insufficient funds in that account.' };
  const to = from === 'checking' ? 'savings' : 'checking';
  f[from] -= amount;
  f[to] += amount;
  return { ok: true, message: `Moved money to ${to}.`, tone: 'good' };
}

export function setRetirementRate(g: GameState, rate: number) {
  g.finances.retirementRate = clamp(rate, 0, 0.2);
}

export function withdrawRetirement(g: GameState, amount: number): ActionResult {
  const f = g.finances;
  amount = Math.min(Math.round(amount), Math.round(f.retirement));
  if (amount <= 0) return { ok: false, message: 'Nothing to withdraw.' };
  const age = playerAge(g);
  const penalty = age < 60 ? 0.1 : 0;
  const t = annualTax(g, playerCountry(g).id, amount).income;
  f.retirement -= amount;
  const net = Math.round(amount * (1 - penalty) - t * 0.6);
  earn(g, net, 'Retirement account withdrawal', 'income');
  return { ok: true, message: `Withdrew ${fmtMoney(g, amount)}. After tax${penalty ? ' and a 10% early-withdrawal penalty' : ''} you received ${fmtMoney(g, net)}.`, tone: penalty ? 'bad' : 'neutral' };
}

export function applyCreditCard(g: GameState): ActionResult {
  const f = g.finances;
  if (playerAge(g) < 18) return { ok: false, message: 'You must be 18 to open a credit card.' };
  if (f.creditCard) return { ok: false, message: 'You already have a credit card.' };
  const income = monthlyGrossIncome(g) * 12;
  if (f.creditScore < 580) return { ok: false, message: `Application declined — your credit score (${f.creditScore}) is too low.`, tone: 'bad' };
  const limit = Math.round(clamp(income * (f.creditScore > 720 ? 0.3 : 0.15), cost(g, 500, undefined, false), cost(g, 50000, undefined, false)));
  const apr = f.creditScore > 740 ? 0.18 : f.creditScore > 680 ? 0.22 : 0.27;
  f.creditCard = { limit, balance: 0, apr };
  log(g, `Opened a credit card with a ${fmtMoney(g, Math.round(limit))} limit at ${(apr * 100).toFixed(0)}% APR.`, 'money', 1);
  return { ok: true, message: `Approved! Credit limit ${fmtMoney(g, limit)} at ${(apr * 100).toFixed(0)}% APR. Using it responsibly builds your credit score.`, tone: 'good' };
}

export function payCreditCard(g: GameState, amount?: number): ActionResult {
  const cc = g.finances.creditCard;
  if (!cc || cc.balance <= 0) return { ok: false, message: 'No balance to pay.' };
  const pay = Math.min(amount ?? cc.balance, cc.balance, liquid(g));
  if (pay <= 0) return { ok: false, message: 'Not enough cash to pay the card.' };
  charge(g, pay, 'Credit card payment', 'debt');
  cc.balance -= pay;
  return { ok: true, message: `Paid ${fmtMoney(g, Math.round(pay))} off your credit card.`, tone: 'good' };
}

export function cancelCreditCard(g: GameState): ActionResult {
  const cc = g.finances.creditCard;
  if (!cc) return { ok: false, message: 'No card to cancel.' };
  if (cc.balance > 1) return { ok: false, message: 'Pay off the balance before cancelling.' };
  g.finances.creditCard = null;
  return { ok: true, message: 'Credit card cancelled.' };
}

// ── Loans ────────────────────────────────────────────────────────────────────

const SPREAD: Record<Loan['kind'], number> = { mortgage: 0.018, auto: 0.035, personal: 0.07, student: 0.03, business: 0.05, payday: 0.35 };
const KIND_LABEL: Record<Loan['kind'], string> = { mortgage: 'Mortgage', auto: 'Car loan', personal: 'Personal loan', student: 'Student loan', business: 'Business loan', payday: 'Payday loan' };

export interface LoanOffer { approved: boolean; rate: number; payment: number; reason: string; }

export function loanOffer(g: GameState, kind: Loan['kind'], amount: number, months: number): LoanOffer {
  const f = g.finances;
  const age = playerAge(g);
  const score = f.creditScore;
  let rate = g.economy.interestRate + SPREAD[kind];
  if (kind !== 'payday' && kind !== 'student') rate += score >= 760 ? 0 : score >= 700 ? 0.006 : score >= 650 ? 0.016 : score >= 600 ? 0.035 : 0.07;
  if (g.meta.mode === 'realistic') rate += 0.005;
  const payment = amortizedPayment(amount, rate, months);
  const res = (approved: boolean, reason: string): LoanOffer => ({ approved, rate, payment, reason });
  if (age < 18) return res(false, 'You must be an adult to borrow.');
  if (amount <= 0) return res(false, 'Enter an amount.');
  if (kind === 'student') return res(true, 'Student loans are available to enrolled students regardless of income.');
  if (f.bankruptcyDay && g.day - f.bankruptcyDay < 365 * 7 && kind !== 'payday') return res(false, 'Lenders refuse: you declared bankruptcy within the last 7 years.');
  if (kind !== 'payday' && score < 560) return res(false, `Your credit score (${score}) is too low.`);
  const income = monthlyGrossIncome(g);
  const existing = f.loans.reduce((s, l) => s + l.monthlyPayment, 0);
  const dtiLimit = (kind === 'mortgage' ? 0.43 : 0.4) * (g.meta.mode === 'realistic' ? 0.85 : 1);
  if (kind === 'payday') {
    if (amount > income * 1.5 + cost(g, 300, undefined, false)) return res(false, 'Payday lenders only lend up to about a month and a half of income.');
    return res(true, 'Approved instantly — at a punishing interest rate.');
  }
  if (income <= 0 && kind !== 'business') return res(false, 'You need a regular income to qualify.');
  const dti = (existing + payment) / Math.max(1, income);
  if (dti > dtiLimit) return res(false, `Your debt-to-income ratio would be ${(dti * 100).toFixed(0)}% (limit ${(dtiLimit * 100).toFixed(0)}%).`);
  if (kind === 'business' && liquid(g) < amount * 0.2) return res(false, 'Banks want you to put in at least 20% of your own money.');
  return res(true, `Approved at ${(rate * 100).toFixed(2)}% for ${months} months.`);
}

export function takeLoan(g: GameState, kind: Loan['kind'], amount: number, months: number, opts: { label?: string; collateralId?: string; disburse?: boolean; deferredUntil?: number } = {}): ActionResult & { loan?: Loan } {
  amount = Math.round(amount);
  const offer = loanOffer(g, kind, amount, months);
  if (!offer.approved) return { ok: false, message: offer.reason, tone: 'bad' };
  const loan: Loan = {
    id: newId(g, 'l'), kind, label: opts.label ?? KIND_LABEL[kind], principal: amount, balance: amount, rate: offer.rate, termMonths: months,
    monthlyPayment: round(offer.payment, 2), startDay: g.day, collateralId: opts.collateralId ?? null, missed: 0, deferredUntil: opts.deferredUntil,
  };
  g.finances.loans.push(loan);
  if (opts.disburse !== false) earn(g, amount, `${loan.label} disbursed`, 'loan');
  log(g, `Took out a ${loan.label.toLowerCase()} of ${fmtMoney(g, amount)} at ${(offer.rate * 100).toFixed(2)}%.`, 'money', 1);
  return { ok: true, message: `${loan.label} approved: ${fmtMoney(g, Math.round(offer.payment))}/month for ${months} months.`, tone: 'neutral', loan };
}

export function repayLoan(g: GameState, loanId: string, amount: number): ActionResult {
  const loan = g.finances.loans.find((l) => l.id === loanId);
  if (!loan) return { ok: false, message: 'Loan not found.' };
  const pay = Math.min(Math.round(amount), Math.ceil(loan.balance));
  if (pay <= 0) return { ok: false, message: 'Enter an amount.' };
  if (!canAfford(g, pay)) return { ok: false, message: 'Not enough cash.' };
  charge(g, pay, `Extra payment – ${loan.label}`, 'debt');
  loan.balance -= pay;
  if (loan.balance < 1) {
    g.finances.loans = g.finances.loans.filter((l) => l.id !== loanId);
    for (const v of Object.values(g.vehicles)) if (v.loanId === loanId) v.loanId = null;
    log(g, `Paid off your ${loan.label.toLowerCase()} early.`, 'money', 2);
    moodlet(g, 'loan_paid', 'Debt-free feeling', 10, 30);
    return { ok: true, message: `${loan.label} fully repaid!`, tone: 'good' };
  }
  // Recalculate payment on the remaining term.
  const monthsLeft = Math.max(1, loan.termMonths - Math.round((g.day - loan.startDay) / 30.4));
  loan.monthlyPayment = round(amortizedPayment(loan.balance, loan.rate, monthsLeft), 2);
  return { ok: true, message: `Paid ${fmtMoney(g, pay)} towards your ${loan.label.toLowerCase()}. New monthly payment: ${fmtMoney(g, Math.round(loan.monthlyPayment))}.`, tone: 'good' };
}

// ── Stock market ─────────────────────────────────────────────────────────────

export function buyStock(g: GameState, symbol: string, amountCash: number): ActionResult {
  const s = g.market.stocks[symbol];
  if (!s) return { ok: false, message: 'Unknown security.' };
  if (playerAge(g) < 18) return { ok: false, message: 'You must be 18 to open a brokerage account.' };
  const fee = cost(g, 5, undefined, false);
  amountCash = Math.round(amountCash);
  if (amountCash <= fee) return { ok: false, message: 'Amount too small.' };
  if (!canAfford(g, amountCash)) return { ok: false, message: 'Not enough cash.' };
  const shares = (amountCash - fee) / s.price;
  charge(g, amountCash, `Bought ${symbol}`, 'investments');
  const h = g.finances.holdings[symbol] ?? { shares: 0, costBasis: 0 };
  h.shares += shares;
  h.costBasis += amountCash - fee;
  g.finances.holdings[symbol] = h;
  stat(g, 'trades');
  return { ok: true, message: `Bought ${shares.toFixed(2)} shares of ${s.name}.`, tone: 'neutral' };
}

export function sellStock(g: GameState, symbol: string, fraction: number): ActionResult {
  const s = g.market.stocks[symbol];
  const h = g.finances.holdings[symbol];
  if (!s || !h || h.shares <= 0) return { ok: false, message: 'You do not own this.' };
  fraction = clamp(fraction, 0, 1);
  const shares = h.shares * fraction;
  const proceeds = shares * s.price;
  const basis = h.costBasis * fraction;
  const gain = proceeds - basis;
  const taxRate = getCountry(getCity(player(g).cityId).countryId).capitalGains;
  const tax = gain > 0 ? gain * taxRate : 0;
  h.shares -= shares;
  h.costBasis -= basis;
  if (h.shares < 1e-6) delete g.finances.holdings[symbol];
  earn(g, Math.round(proceeds - tax), `Sold ${symbol}${tax > 0 ? ' (after capital gains tax)' : ''}`, 'investments');
  g.finances.ytd.capitalGains += gain;
  stat(g, 'trades');
  if (gain > cost(g, 10000, undefined, false)) moodlet(g, 'stock_win', 'Big investment win', 10, 30);
  return { ok: true, message: `Sold for ${fmtMoney(g, Math.round(proceeds))} (${gain >= 0 ? 'gain' : 'loss'} of ${fmtMoney(g, Math.round(Math.abs(gain)))}${tax > 0 ? `, tax ${fmtMoney(g, Math.round(tax))}` : ''}).`, tone: gain >= 0 ? 'good' : 'bad' };
}

// ── Bankruptcy ───────────────────────────────────────────────────────────────

export function bankruptcyEligible(g: GameState) {
  const unsecured = g.finances.loans.filter((l) => ['personal', 'payday', 'business'].includes(l.kind)).reduce((s, l) => s + l.balance, 0) + (g.finances.creditCard?.balance ?? 0) + Math.max(0, -g.finances.checking);
  return unsecured > liquid(g) + portfolioValue(g) + monthlyGrossIncome(g) * 3 && unsecured > cost(g, 5000, undefined, false);
}

export function declareBankruptcy(g: GameState): ActionResult {
  if (!bankruptcyEligible(g)) return { ok: false, message: 'A court would reject your petition — you can still repay your debts.' };
  const f = g.finances;
  // Liquidate non-exempt assets.
  f.savings = 0;
  f.holdings = {};
  f.checking = 0;
  const keep = ['student', 'mortgage', 'auto'];
  f.loans = f.loans.filter((l) => keep.includes(l.kind));
  f.creditCard = null;
  f.bankruptcyDay = g.day;
  f.creditScore = 500;
  f.missedPayments = 0;
  for (const v of Object.values(g.vehicles)) if (!v.loanId && v.value > cost(g, 15000, undefined, false)) { delete g.vehicles[v.id]; log(g, `The court sold your ${v.name} to pay creditors.`, 'money', 2); }
  stat(g, 'bankruptcies');
  moodlet(g, 'bankrupt', 'Declared bankruptcy', -25, 180);
  log(g, 'You declared personal bankruptcy. Unsecured debts were wiped, but your credit is ruined for years.', 'money', 3);
  return { ok: true, message: 'Bankruptcy granted. Your unsecured debts are discharged. Your credit score will take years to recover.', tone: 'bad' };
}

export function insurancePlans(g: GameState) {
  return playerCountry(g).healthcare;
}
