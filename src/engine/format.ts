// Display formatting. Internal amounts are USD-equivalent; the player sees the
// currency of the country they currently live in.
import type { GameState } from './types';
import { getCity, getCountry, type Country } from './data/world';

const cache = new Map<string, Intl.NumberFormat>();
function nf(country: Country, compact: boolean) {
  const key = `${country.id}|${compact}`;
  let f = cache.get(key);
  if (!f) {
    try {
      f = new Intl.NumberFormat(country.locale, {
        style: 'currency', currency: country.currency, maximumFractionDigits: compact ? 1 : 0, minimumFractionDigits: 0,
        notation: compact ? 'compact' : 'standard',
      } as Intl.NumberFormatOptions);
    } catch {
      f = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
    }
    cache.set(key, f);
  }
  return f;
}

export function countryOf(g: GameState): Country {
  const p = g.people[g.playerId];
  return getCountry(getCity(p.cityId).countryId);
}

/** Format a USD-equivalent amount in the player's local currency. */
export function fmtMoney(g: GameState, usd: number, compact = false): string {
  const c = countryOf(g);
  const local = usd * c.fx;
  const useCompact = compact && Math.abs(local) >= 100000;
  return nf(c, useCompact).format(Math.round(useCompact ? local : local));
}

/** Convert a local-currency amount typed by the player into USD-equivalent. */
export function fromLocal(g: GameState, local: number): number {
  return local / countryOf(g).fx;
}
export function toLocal(g: GameState, usd: number): number {
  return usd * countryOf(g).fx;
}

export function fmtSigned(g: GameState, usd: number) {
  return `${usd >= 0 ? '+' : '−'}${fmtMoney(g, Math.abs(usd))}`;
}
