// Macro-economy (business cycle, inflation, interest rates, unemployment),
// property price indices and a simulated stock market.
import type { Economy, GameState, Market, Stock } from '../types';
import { chance, gaussian, rand } from '../rng';
import { clamp } from '../util';
import { yearOf } from '../time';
import { CITIES } from '../data/world';
import { STOCK_SEEDS } from '../data/assets';
import { log, stat } from './core';

export function initEconomy(g: GameState): Economy {
  const year = yearOf(g.day);
  return {
    phase: 'expansion',
    phaseMonths: Math.floor(rand(g) * 40),
    inflation: 0.025,
    interestRate: 0.03,
    unemployment: 0.05,
    // Prices follow ~2.5% annual inflation relative to 2026 so the calendar feels right.
    priceIndex: Math.pow(1.025, year - 2026),
    growth: 0.022,
    history: [],
    propertyIndex: Object.fromEntries(CITIES.map((c) => [c.id, 1])),
  };
}

export function initMarket(g: GameState): Market {
  const stocks: Record<string, Stock> = {};
  for (const s of STOCK_SEEDS) {
    const price = s.price * g.economy.priceIndex;
    stocks[s.symbol] = { symbol: s.symbol, name: s.name, sector: s.sector, price, drift: s.drift, vol: s.vol, dividendYield: s.div, history: [price], change30d: 0 };
  }
  return { stocks, lastWeekDay: g.day };
}

const PHASE_LABEL = { expansion: 'expanding', peak: 'overheating', recession: 'in recession', recovery: 'recovering' };

/** Monthly macro update: business cycle state machine and derived rates. */
export function monthlyEconomy(g: GameState) {
  const e = g.economy;
  e.phaseMonths += 1;
  const realistic = g.meta.mode === 'realistic' ? 1.3 : 1;
  let next = e.phase;
  switch (e.phase) {
    case 'expansion': if (e.phaseMonths > 36 && chance(g, 0.018 * realistic)) next = 'peak'; break;
    case 'peak': if (e.phaseMonths > 6 && chance(g, 0.12 * realistic)) next = 'recession'; else if (chance(g, 0.02)) next = 'expansion'; break;
    case 'recession': if (e.phaseMonths > 8 && chance(g, 0.12)) next = 'recovery'; break;
    case 'recovery': if (e.phaseMonths > 10 && chance(g, 0.1)) next = 'expansion'; break;
  }
  if (next !== e.phase) {
    e.phase = next;
    e.phaseMonths = 0;
    log(g, `Economic news: the economy is now ${PHASE_LABEL[next]}.`, 'world', next === 'recession' ? 3 : 2);
    if (next === 'recession') stat(g, 'recessionsLived');
  }
  const target = {
    expansion: { inf: 0.025, rate: 0.035, unemp: 0.045, growth: 0.025 },
    peak: { inf: 0.045, rate: 0.055, unemp: 0.038, growth: 0.02 },
    recession: { inf: 0.012, rate: 0.015, unemp: 0.085, growth: -0.02 },
    recovery: { inf: 0.02, rate: 0.02, unemp: 0.065, growth: 0.015 },
  }[e.phase];
  e.inflation = clamp(e.inflation + (target.inf - e.inflation) * 0.15 + gaussian(g, 0, 0.002), -0.01, 0.12);
  e.interestRate = clamp(e.interestRate + (target.rate - e.interestRate) * 0.12 + gaussian(g, 0, 0.0015), 0, 0.1);
  e.unemployment = clamp(e.unemployment + (target.unemp - e.unemployment) * 0.12 + gaussian(g, 0, 0.002), 0.02, 0.2);
  e.growth = clamp(e.growth + (target.growth - e.growth) * 0.2 + gaussian(g, 0, 0.002), -0.08, 0.08);
  e.priceIndex *= 1 + e.inflation / 12;

  // Property markets: national cycle + city momentum + noise.
  const cyc = { expansion: 0.004, peak: 0.002, recession: -0.007, recovery: 0.001 }[e.phase];
  for (const c of CITIES) {
    const cur = e.propertyIndex[c.id] ?? 1;
    const hot = c.population > 3_000_000 ? 0.0008 : 0;
    e.propertyIndex[c.id] = clamp(cur * (1 + cyc + hot + gaussian(g, 0, 0.004)), 0.4, 4);
  }
  e.history.push({ day: g.day, phase: e.phase, inflation: e.inflation, rate: e.interestRate, unemployment: e.unemployment });
  if (e.history.length > 1300) e.history.shift();
}

/** Daily stock prices (geometric Brownian motion with cycle-dependent drift). */
export function dailyMarket(g: GameState) {
  const phaseDrift = { expansion: 0.04, peak: -0.02, recession: -0.22, recovery: 0.18 }[g.economy.phase];
  const shock = gaussian(g, 0, 0.006); // shared market factor
  for (const s of Object.values(g.market.stocks)) {
    const beta = s.symbol === 'BOND' ? -0.2 : s.symbol === 'CBT' ? 1.8 : s.sector === 'Consumer staples' ? 0.5 : 1;
    const mu = (s.drift + phaseDrift * beta) / 365;
    const sigma = s.vol / Math.sqrt(365);
    const r = mu - (sigma * sigma) / 2 + sigma * gaussian(g, 0, 1) + shock * beta;
    s.price = Math.max(0.5, s.price * Math.exp(r));
  }
  if (g.day - g.market.lastWeekDay >= 7) {
    g.market.lastWeekDay = g.day;
    for (const s of Object.values(g.market.stocks)) {
      s.history.push(s.price);
      if (s.history.length > 1040) {
        // Downsample old history to keep save files small.
        s.history = s.history.filter((_, i) => i % 2 === 0 || i > 520);
      }
      const back = s.history[Math.max(0, s.history.length - 5)];
      s.change30d = back ? s.price / back - 1 : 0;
    }
  }
}

/** Quarterly dividends paid to the player's holdings. */
export function payDividends(g: GameState, earn: (amount: number, label: string) => void) {
  let total = 0;
  for (const [sym, h] of Object.entries(g.finances.holdings)) {
    const s = g.market.stocks[sym];
    if (!s || h.shares <= 0 || s.dividendYield <= 0) continue;
    total += (h.shares * s.price * s.dividendYield) / 4;
  }
  if (total > 1) earn(Math.round(total), 'Dividends');
  return total;
}

export function economyLabel(g: GameState) {
  return { expansion: 'Expansion', peak: 'Overheating', recession: 'Recession', recovery: 'Recovery' }[g.economy.phase];
}
