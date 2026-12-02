import { useMemo, useState } from 'react';
import { Wallet, PiggyBank, CreditCard, Landmark, TrendingUp, Receipt, Shield, ArrowLeftRight, Percent, AlertTriangle } from 'lucide-react';
import { Core, Finance, Activities, formatDate, fmtMoney, type Loan } from '../engineExtras';
import { useGame, act } from '../store';
import { Card, Chip, Empty, Meter, PageHead, Stat, Tabs, Segmented, Slider, MoneyInput, Modal } from '../components/ui';
import { LineChart, BarList, Donut, Sparkline, PALETTE } from '../components/charts';
import { getCity, getCountry } from '../../engine/data/world';

type Tab = 'overview' | 'budget' | 'credit' | 'invest' | 'tax';

export function FinancesPage() {
  const g = useGame();
  const [tab, setTab] = useState<Tab>('overview');
  return (
    <div className="page">
      <PageHead title="Finances" sub="Every salary, bill, loan and investment — in your local currency." actions={<Tabs value={tab} onChange={setTab} items={[
        { id: 'overview', label: 'Overview' }, { id: 'budget', label: 'Budget & statements' }, { id: 'credit', label: 'Credit & loans' }, { id: 'invest', label: 'Investments' }, { id: 'tax', label: 'Tax & insurance' },
      ]} />} />
      {tab === 'overview' && <Overview />}
      {tab === 'budget' && <Budget />}
      {tab === 'credit' && <Credit />}
      {tab === 'invest' && <Invest />}
      {tab === 'tax' && <TaxInsurance />}
      {g.dead && null}
    </div>
  );
}

function Overview() {
  const g = useGame();
  const f = g.finances;
  const p = Core.player(g);
  const a = Finance.assets(g);
  const debt = Finance.totalDebt(g);
  const nw = Finance.netWorth(g);
  const [amt, setAmt] = useState(0);
  const parts = [
    { label: 'Cash', value: a.cash, color: PALETTE[0] }, { label: 'Retirement', value: a.retirement, color: PALETTE[1] }, { label: 'Investments', value: a.investments, color: PALETTE[4] },
    { label: 'Property', value: a.property, color: PALETTE[2] }, { label: 'Vehicles', value: a.vehicles, color: PALETTE[5] }, { label: 'Business', value: a.business, color: PALETTE[6] },
  ];
  const hist = f.netWorthHistory;
  return (
    <div className="stack">
      <div className="grid" style={{ gridTemplateColumns: '1.5fr 1fr' }}>
        <Card className="hero">
          <div className="row between"><Stat large label="Net worth" value={<span className={nw < 0 ? 'bad' : ''}>{fmtMoney(g, nw)}</span>} /><div className="row"><Chip>{getCountry(getCity(p.cityId).countryId).currency}</Chip>{Core.ageOf(g, p) >= 18 && <Chip tone={f.creditScore > 700 ? 'good' : f.creditScore > 600 ? 'warn' : 'bad'}>Credit {f.creditScore}</Chip>}</div></div>
          <div style={{ marginTop: 12 }}><LineChart data={hist.map((h) => h.value)} height={170} format={(v) => fmtMoney(g, v, true)} labels={hist.map((h) => formatDate(h.day, 'month'))} /></div>
        </Card>
        <Card title="Balance sheet" icon={<Wallet size={16} />} iconTone="good">
          <div className="row" style={{ gap: 16 }}>
            <Donut parts={parts} label={fmtMoney(g, parts.reduce((s, x) => s + x.value, 0), true)} sub="total assets" />
            <div className="grow col" style={{ gap: 5 }}>
              {parts.filter((x) => x.value > 0).map((x) => <div key={x.label} className="row small"><span style={{ width: 9, height: 9, borderRadius: 3, background: x.color }} /><span className="grow muted">{x.label}</span><b className="num">{fmtMoney(g, x.value, true)}</b></div>)}
              <div className="row small"><span style={{ width: 9, height: 9, borderRadius: 3, background: 'var(--bad)' }} /><span className="grow muted">Debts</span><b className="num bad">−{fmtMoney(g, debt, true)}</b></div>
            </div>
          </div>
        </Card>
      </div>
      <div className="grid g3">
        <Card title="Current account" icon={<Wallet size={16} />}>
          <Stat label="Balance" value={<span className={f.checking < 0 ? 'bad' : ''}>{fmtMoney(g, f.checking)}</span>} />
          {f.checking < 0 && <div className="notice bad small" style={{ marginTop: 8 }}><AlertTriangle size={14} /> Overdrawn. Fees and credit damage apply each month; after 3 months it goes to collections.</div>}
        </Card>
        <Card title="Savings account" icon={<PiggyBank size={16} />} iconTone="good">
          <Stat label="Balance" value={fmtMoney(g, f.savings)} delta={<span className="muted">earning {Math.max(0, (g.economy.interestRate - 0.005) * 100).toFixed(1)}% a year</span>} />
          <div className="row" style={{ marginTop: 10 }}><div className="grow"><MoneyInput g={g} value={amt} onChange={setAmt} placeholder="Amount" /></div></div>
          <div className="row" style={{ marginTop: 8 }}>
            <button className="btn sm" onClick={() => act(() => Finance.transfer(g, 'checking', amt))}><ArrowLeftRight size={13} /> Deposit</button>
            <button className="btn sm" onClick={() => act(() => Finance.transfer(g, 'savings', amt))}>Withdraw</button>
            <button className="btn sm ghost" onClick={() => act(() => Finance.transfer(g, 'checking', Math.max(0, f.checking - Core.cost(g, 500))))}>Sweep spare cash</button>
          </div>
        </Card>
        <Card title="Retirement account" icon={<Landmark size={16} />} iconTone="info">
          <Stat label="Balance" value={fmtMoney(g, f.retirement)} delta={<span className="muted">invested 70/30 stocks/bonds{p.job?.benefits ? ' · employer matches' : ''}</span>} />
          <div className="row between small" style={{ marginTop: 10 }}><span>Contribution</span><b>{Math.round(f.retirementRate * 100)}% of salary</b></div>
          <Slider value={f.retirementRate * 100} min={0} max={20} onChange={(v) => act(() => Finance.setRetirementRate(g, v / 100), { silent: true })} />
          <button className="btn sm ghost" style={{ marginTop: 6 }} onClick={() => act(() => Finance.withdrawRetirement(g, amt || f.retirement * 0.1), { modal: true })}>Withdraw{Core.ageOf(g, p) < 60 ? ' (10% penalty)' : ''}</button>
        </Card>
      </div>
      <Card title="Recent transactions" icon={<Receipt size={16} />}>
        {f.transactions.length === 0 ? <Empty>No transactions yet.</Empty> : (
          <table className="table"><tbody>{f.transactions.slice(0, 25).map((t, i) => <tr key={i}><td className="small faint" style={{ width: 110 }}>{formatDate(t.day, 'short')}</td><td>{t.label}</td><td><Chip>{t.category}</Chip></td><td className={`r num ${t.amount >= 0 ? 'good' : ''}`}>{t.amount >= 0 ? '+' : '−'}{fmtMoney(g, Math.abs(t.amount))}</td></tr>)}</tbody></table>
        )}
      </Card>
    </div>
  );
}

function Budget() {
  const g = useGame();
  const inc = Finance.projectedIncome(g);
  const exp = Finance.projectedExpenses(g);
  const [idx, setIdx] = useState(0);
  const st = g.finances.statements[idx];
  const totalIn = inc.lines.reduce((s, l) => s + l.amount, 0);
  const totalOut = exp.reduce((s, l) => s - l.amount, 0);
  const byCat = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of exp) m.set(l.category, (m.get(l.category) ?? 0) - l.amount);
    return [...m.entries()].map(([label, value], i) => ({ label, value, color: PALETTE[i % PALETTE.length] })).sort((a, b) => b.value - a.value);
  }, [exp]);
  return (
    <div className="grid g2" style={{ alignItems: 'start' }}>
      <Card title="Projected monthly budget" icon={<Receipt size={16} />} actions={<b className={`num ${totalIn - totalOut >= 0 ? 'good' : 'bad'}`}>{totalIn - totalOut >= 0 ? '+' : '−'}{fmtMoney(g, Math.abs(totalIn - totalOut))}/mo</b>}>
        <h4 style={{ marginBottom: 6 }}>Income (after tax)</h4>
        {inc.lines.length === 0 ? <div className="small faint">No regular income.</div> : inc.lines.map((l) => <div key={l.label} className="row between small" style={{ padding: '4px 0' }}><span className="muted">{l.label}</span><b className="num good">+{fmtMoney(g, l.amount)}</b></div>)}
        {inc.tax > 0 && <div className="tiny faint">Tax withheld: {fmtMoney(g, inc.tax)}/month · pension contribution {fmtMoney(g, inc.retirement)}/month</div>}
        <div className="divider" />
        <h4 style={{ marginBottom: 6 }}>Expenses</h4>
        {exp.map((l) => <div key={l.label} className="row between small" style={{ padding: '4px 0' }}><span className="muted">{l.label}</span><b className="num">−{fmtMoney(g, -l.amount)}</b></div>)}
        <div className="divider" />
        <div className="row between"><b>Total</b><b className="num">{fmtMoney(g, totalIn)} in · {fmtMoney(g, totalOut)} out</b></div>
        <div className="tiny faint" style={{ marginTop: 6 }}>Change your lifestyle spending, diet, housing, vehicles or subscriptions to reshape this budget.</div>
      </Card>
      <div className="stack">
        <Card title="Where the money goes" icon={<Percent size={16} />} iconTone="warn">
          <BarList items={byCat} format={(v) => fmtMoney(g, v)} />
        </Card>
        <Card title="Monthly statements" icon={<Receipt size={16} />} actions={g.finances.statements.length > 0 && <select className="select" style={{ width: 170 }} value={idx} onChange={(e) => setIdx(Number(e.target.value))}>{g.finances.statements.map((s, i) => <option key={i} value={i}>{formatDate(s.day, 'month')}</option>)}</select>}>
          {!st ? <Empty>Your first statement arrives at the start of next month.</Empty> : (
            <>
              <div className="row between"><span className="muted">Net for the month</span><b className={`num ${st.net >= 0 ? 'good' : 'bad'}`}>{st.net >= 0 ? '+' : '−'}{fmtMoney(g, Math.abs(st.net))}</b></div>
              <div className="divider" />
              {[...st.income, ...st.expenses].slice(0, 30).map((l, i) => <div key={i} className="row between small" style={{ padding: '3px 0' }}><span className="muted ellipsis" style={{ maxWidth: '70%' }}>{l.label}</span><span className={`num ${l.amount >= 0 ? 'good' : ''}`}>{l.amount >= 0 ? '+' : '−'}{fmtMoney(g, Math.abs(l.amount))}</span></div>)}
            </>
          )}
        </Card>
        <Card title="Subscriptions" icon={<CreditCard size={16} />}>
          {Activities.SUBSCRIPTIONS.map((s) => { const on = g.finances.subscriptions.includes(s.id); return <div key={s.id} className="list-item small"><div className="grow"><b>{s.label}</b> <span className="muted">{fmtMoney(g, Core.cost(g, s.base))}/mo {s.note && `· ${s.note}`}</span></div><button className={`btn sm ${on ? 'good' : ''}`} onClick={() => act(() => Activities.toggleSubscription(g, s.id))}>{on ? 'Subscribed' : 'Subscribe'}</button></div>; })}
        </Card>
      </div>
    </div>
  );
}

function Credit() {
  const g = useGame();
  const f = g.finances;
  const p = Core.player(g);
  const [kind, setKind] = useState<Loan['kind']>('personal');
  const [amount, setAmount] = useState(Core.cost(g, 5000));
  const [months, setMonths] = useState(36);
  const [repay, setRepay] = useState<Loan | null>(null);
  const [repayAmt, setRepayAmt] = useState(0);
  const offer = Finance.loanOffer(g, kind, amount, months);
  const adult = Core.ageOf(g, p) >= 18;
  return (
    <div className="grid g2" style={{ alignItems: 'start' }}>
      <div className="stack">
        <Card title="Credit score" icon={<Shield size={16} />} iconTone={f.creditScore > 700 ? 'good' : 'warn'}>
          {!adult ? <Empty>You’ll start building credit at 18.</Empty> : (
            <>
              <div className="row between"><Stat large label="Score" value={f.creditScore} /><Chip tone={f.creditScore >= 740 ? 'good' : f.creditScore >= 670 ? 'accent' : f.creditScore >= 580 ? 'warn' : 'bad'}>{f.creditScore >= 740 ? 'Excellent' : f.creditScore >= 670 ? 'Good' : f.creditScore >= 580 ? 'Fair' : 'Poor'}</Chip></div>
              <Meter value={(f.creditScore - 300) / 5.5} color={f.creditScore > 700 ? 'var(--good)' : f.creditScore > 600 ? 'var(--warn)' : 'var(--bad)'} />
              <div className="small faint" style={{ marginTop: 8 }}>Built by borrowing responsibly and paying on time. Missed payments ({f.missedPayments}) and high card balances hurt it.{f.bankruptcyDay ? ` Bankruptcy on record since ${formatDate(f.bankruptcyDay, 'short')}.` : ''}</div>
            </>
          )}
        </Card>
        <Card title="Credit card" icon={<CreditCard size={16} />}>
          {f.creditCard ? (
            <>
              <div className="row between"><Stat label="Balance" value={fmtMoney(g, f.creditCard.balance)} /><Stat label="Limit" value={fmtMoney(g, f.creditCard.limit)} /><Stat label="APR" value={`${(f.creditCard.apr * 100).toFixed(0)}%`} /></div>
              <Meter value={(f.creditCard.balance / f.creditCard.limit) * 100} invert label="Utilisation" suffix="%" />
              <div className="row" style={{ marginTop: 10 }}><button className="btn sm good" onClick={() => act(() => Finance.payCreditCard(g))}>Pay in full</button><button className="btn sm ghost" onClick={() => act(() => Finance.cancelCreditCard(g))}>Cancel card</button></div>
              <div className="tiny faint" style={{ marginTop: 6 }}>Only the 3% minimum is paid automatically each month — the rest accrues interest.</div>
            </>
          ) : <div className="row between"><span className="small muted">No credit card.</span><button className="btn sm" disabled={!adult} onClick={() => act(() => Finance.applyCreditCard(g), { modal: true })}>Apply</button></div>}
        </Card>
        {Finance.bankruptcyEligible(g) && (
          <Card title="Bankruptcy" icon={<AlertTriangle size={16} />} iconTone="bad">
            <p className="small muted">Your unsecured debts exceed what you can repay. Bankruptcy wipes credit card, personal and payday debts but liquidates savings and investments and ruins your credit for 7 years.</p>
            <button className="btn danger" style={{ marginTop: 10 }} onClick={() => { if (window.confirm('Declare personal bankruptcy? This cannot be undone.')) act(() => Finance.declareBankruptcy(g), { modal: true }); }}>Declare bankruptcy</button>
          </Card>
        )}
      </div>
      <div className="stack">
        <Card title="Your loans" icon={<Landmark size={16} />} iconTone="warn">
          {f.loans.length === 0 ? <Empty>Debt-free!</Empty> : f.loans.map((l) => (
            <div key={l.id} className="list-item">
              <div className="grow">
                <div className="row between"><b className="small">{l.label}</b><span className="num bold">{fmtMoney(g, l.balance)}</span></div>
                <div className="tiny muted">{(l.rate * 100).toFixed(2)}% · {fmtMoney(g, l.monthlyPayment)}/month{l.deferredUntil && l.deferredUntil > g.day ? ` · deferred until ${formatDate(l.deferredUntil, 'short')}` : ''}</div>
                <Meter value={(1 - l.balance / l.principal) * 100} thin color="var(--good)" />
              </div>
              <button className="btn sm" onClick={() => { setRepay(l); setRepayAmt(Math.min(l.balance, Core.liquid(g))); }}>Pay extra</button>
            </div>
          ))}
        </Card>
        <Card title="Borrow money" icon={<Landmark size={16} />}>
          {!adult ? <Empty>You must be 18 to borrow.</Empty> : (
            <div className="stack">
              <Segmented value={kind} onChange={(v) => setKind(v)} items={[{ id: 'personal', label: 'Personal' }, { id: 'payday', label: 'Payday' }, { id: 'business', label: 'Business' }]} />
              <div className="grid g2"><div className="field"><label>Amount</label><MoneyInput g={g} value={amount} onChange={setAmount} /></div><div className="field"><label>Term: {months} months</label><Slider value={months} min={kind === 'payday' ? 1 : 6} max={kind === 'payday' ? 6 : 120} onChange={setMonths} /></div></div>
              <div className={`notice ${offer.approved ? 'good' : 'bad'}`}>{offer.approved ? <>Offer: <b>{(offer.rate * 100).toFixed(2)}% APR</b>, {fmtMoney(g, offer.payment)}/month (total {fmtMoney(g, offer.payment * months)}).</> : offer.reason}</div>
              <button className="btn primary" disabled={!offer.approved} onClick={() => act(() => Finance.takeLoan(g, kind, amount, months))}>Take the loan</button>
              <div className="tiny faint">Mortgages are arranged when buying property; car loans at the dealership.</div>
            </div>
          )}
        </Card>
      </div>
      {repay && (
        <Modal title={`Extra payment – ${repay.label}`} onClose={() => setRepay(null)} footer={<><button className="btn ghost" onClick={() => setRepay(null)}>Cancel</button><button className="btn primary" onClick={() => { act(() => Finance.repayLoan(g, repay.id, repayAmt)); setRepay(null); }}>Pay {fmtMoney(g, repayAmt)}</button></>}>
          <div className="field"><label>Amount (balance {fmtMoney(g, repay.balance)})</label><MoneyInput g={g} value={repayAmt} onChange={setRepayAmt} /></div>
          <div className="row" style={{ marginTop: 8 }}><button className="btn sm" onClick={() => setRepayAmt(Math.min(repay.balance, Core.liquid(g)))}>Max</button></div>
        </Modal>
      )}
    </div>
  );
}

function Invest() {
  const g = useGame();
  const p = Core.player(g);
  const [sym, setSym] = useState('WIDX');
  const [amount, setAmount] = useState(Core.cost(g, 1000));
  const stocks = Object.values(g.market.stocks);
  const s = g.market.stocks[sym];
  const h = g.finances.holdings[sym];
  const pv = Finance.portfolioValue(g);
  const basis = Object.values(g.finances.holdings).reduce((t, x) => t + x.costBasis, 0);
  const adult = Core.ageOf(g, p) >= 18;
  return (
    <div className="grid" style={{ gridTemplateColumns: '1.5fr 1fr', alignItems: 'start' }}>
      <div className="card flush">
        <table className="table">
          <thead><tr><th>Security</th><th>Sector</th><th className="r">Price</th><th className="r">30 days</th><th>Trend</th><th className="r">Your stake</th></tr></thead>
          <tbody>{stocks.map((x) => { const hh = g.finances.holdings[x.symbol]; return (
            <tr key={x.symbol} className="click" onClick={() => setSym(x.symbol)} style={x.symbol === sym ? { background: 'var(--accent-soft)' } : undefined}>
              <td><b>{x.symbol}</b> <span className="small muted">{x.name}</span></td><td className="small muted">{x.sector}</td>
              <td className="r num">{fmtMoney(g, x.price)}</td><td className={`r num ${x.change30d >= 0 ? 'good' : 'bad'}`}>{(x.change30d * 100).toFixed(1)}%</td>
              <td><Sparkline data={x.history.slice(-26)} /></td><td className="r num">{hh ? fmtMoney(g, hh.shares * x.price, true) : '—'}</td>
            </tr>
          ); })}</tbody>
        </table>
      </div>
      <div className="stack">
        <Card title="Portfolio" icon={<TrendingUp size={16} />} iconTone="good">
          <div className="row between"><Stat label="Value" value={fmtMoney(g, pv)} /><Stat label="Gain / loss" value={<span className={pv - basis >= 0 ? 'good' : 'bad'}>{pv - basis >= 0 ? '+' : '−'}{fmtMoney(g, Math.abs(pv - basis))}</span>} /></div>
          <div className="tiny faint" style={{ marginTop: 6 }}>Markets follow the business cycle ({g.economy.phase}). Dividends are paid quarterly. Gains are taxed when you sell.</div>
        </Card>
        <Card title={`${s.name} (${s.symbol})`} icon={<TrendingUp size={16} />}>
          <LineChart data={s.history.slice(-104)} height={140} color={s.change30d >= 0 ? 'var(--good)' : 'var(--bad)'} format={(v) => fmtMoney(g, v)} />
          <div className="kv small" style={{ marginTop: 10 }}><dt>Sector</dt><dd>{s.sector}</dd><dt>Volatility</dt><dd>{s.vol > 0.4 ? 'Very high' : s.vol > 0.25 ? 'High' : s.vol > 0.12 ? 'Medium' : 'Low'}</dd><dt>Dividend yield</dt><dd>{(s.dividendYield * 100).toFixed(1)}%</dd>{h && <><dt>You own</dt><dd>{h.shares.toFixed(2)} shares ({fmtMoney(g, h.shares * s.price)})</dd></>}</div>
          {!adult ? <div className="small faint" style={{ marginTop: 10 }}>You must be 18 to invest.</div> : (
            <>
              <div className="row" style={{ marginTop: 12 }}><div className="grow"><MoneyInput g={g} value={amount} onChange={setAmount} /></div><button className="btn primary" onClick={() => act(() => Finance.buyStock(g, sym, amount))}>Buy</button></div>
              {h && <div className="row" style={{ marginTop: 8 }}>{[0.25, 0.5, 1].map((fr) => <button key={fr} className="btn sm" onClick={() => act(() => Finance.sellStock(g, sym, fr))}>Sell {fr * 100}%</button>)}</div>}
            </>
          )}
        </Card>
      </div>
    </div>
  );
}

function TaxInsurance() {
  const g = useGame();
  const p = Core.player(g);
  const country = getCountry(getCity(p.cityId).countryId);
  const [gross, setGross] = useState(p.job?.salary ?? Core.wage(g, 50000, p.cityId));
  const t = Finance.annualTax(g, country.id, gross);
  const f = g.finances;
  return (
    <div className="grid g2" style={{ alignItems: 'start' }}>
      <div className="stack">
        <Card title={`Income tax in ${country.name}`} icon={<Percent size={16} />}>
          <div className="field"><label>Annual gross income</label><MoneyInput g={g} value={gross} onChange={setGross} /></div>
          <div className="kv" style={{ marginTop: 12 }}>
            <dt>Income tax</dt><dd>{fmtMoney(g, t.income)}</dd>
            <dt>Social contributions</dt><dd>{fmtMoney(g, t.social)}</dd>
            {t.local > 0 && <><dt>Local tax</dt><dd>{fmtMoney(g, t.local)}</dd></>}
            <dt>Total</dt><dd>{fmtMoney(g, t.total)}</dd>
            <dt>Effective rate</dt><dd>{(t.effective * 100).toFixed(1)}%</dd>
            <dt>Marginal rate</dt><dd>{(t.marginal * 100).toFixed(1)}%</dd>
            <dt>Take-home / month</dt><dd className="good">{fmtMoney(g, (gross - t.total) / 12)}</dd>
          </div>
          <div className="tiny faint" style={{ marginTop: 8 }}>Capital gains {(country.capitalGains * 100).toFixed(0)}% · corporate {(country.corporate * 100).toFixed(0)}% · property tax {(country.propertyTaxRate * 100).toFixed(2)}%/yr</div>
        </Card>
        <Card title="Tax history" icon={<Receipt size={16} />}>
          <div className="kv small"><dt>This year so far</dt><dd>{fmtMoney(g, f.ytd.gross)} earned · {fmtMoney(g, f.ytd.tax)} tax</dd></div>
          {f.taxHistory.length === 0 ? <Empty>No completed tax years.</Empty> : <table className="table" style={{ marginTop: 8 }}><thead><tr><th>Year</th><th className="r">Gross</th><th className="r">Tax</th><th className="r">Rate</th></tr></thead><tbody>{f.taxHistory.slice(0, 15).map((x) => <tr key={x.year}><td>{x.year}</td><td className="r num">{fmtMoney(g, x.gross, true)}</td><td className="r num">{fmtMoney(g, x.tax, true)}</td><td className="r">{(x.effective * 100).toFixed(1)}%</td></tr>)}</tbody></table>}
        </Card>
      </div>
      <Card title="Insurance" icon={<Shield size={16} />} iconTone="info">
        <div className="small muted" style={{ marginBottom: 10 }}>{country.healthcare === 'public' ? `${country.name} has public healthcare: treatment is mostly free.` : country.healthcare === 'mixed' ? `${country.name} has mixed healthcare: public care with optional private cover for faster, better treatment.` : `${country.name} relies on private health insurance. Without it, medical bills can be ruinous.`}{p.job?.benefits ? ' Your employer provides a health plan.' : ''}</div>
        {country.healthcare !== 'public' && (
          <div className="row between wrap"><b className="small">Health insurance</b><Segmented value={f.healthInsurance} onChange={(v) => act(() => { f.healthInsurance = v; }, { silent: true })} items={[{ id: 'none', label: 'None' }, { id: 'basic', label: 'Basic' }, { id: 'premium', label: 'Premium' }]} /></div>
        )}
        <div className="row between" style={{ marginTop: 12 }}><div><b className="small">Life insurance</b><div className="tiny faint">Protects your family financially.</div></div><button className={`btn sm ${f.lifeInsurance ? 'good' : ''}`} onClick={() => act(() => { f.lifeInsurance = !f.lifeInsurance; }, { silent: true })}>{f.lifeInsurance ? 'Active' : 'Get cover'}</button></div>
        <div className="small faint" style={{ marginTop: 12 }}>Car insurance is managed per vehicle; home insurance is included automatically for property you own.</div>
      </Card>
    </div>
  );
}
