import { useEffect, useRef, useState } from 'react';
import { Activity, ArrowDownRight, ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, Layers3, Pause, Play, Rows3 } from 'lucide-react';
import { DEMO_SESSIONS, DEMO_TRADES, equityCurve, formatR, summarise, tradesFor } from '../../lib/deskDemo';
import './RecordCards.css';

const DAYS = [...new Set(DEMO_TRADES.map((trade) => trade.day))];
const WEEKS = Math.ceil(DAYS.at(-1) / 7);
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const SESSION_NAMES = Object.fromEntries(DEMO_SESSIONS.map(({ id, label }) => [id, label]));
const ALL = summarise(DEMO_TRADES);
const dayTrades = (day) => DEMO_TRADES.filter((trade) => trade.day === day);
const clock = (hour) => String(hour).padStart(2, '0') + ':00';
const tone = (value) => value < 0 ? 'loss' : value > 0 ? 'gain' : '';

const HERO_CURVE = equityCurve(DEMO_TRADES, 240, 48, 4);

export function RecordHero() {
  const hero = useRef(null);
  const [count, setCount] = useState(1);
  const [playing, setPlaying] = useState(() => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const [visible, setVisible] = useState(true);
  const [tabActive, setTabActive] = useState(() => !document.hidden);
  const finished = count === DEMO_TRADES.length;
  const trade = DEMO_TRADES[count - 1];
  const net = summarise(DEMO_TRADES.slice(0, count)).net;

  useEffect(() => {
    const preference = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const respectMotion = () => { if (preference.matches) setPlaying(false); };
    const checkTab = () => setTabActive(!document.hidden);
    preference?.addEventListener('change', respectMotion);
    document.addEventListener('visibilitychange', checkTab);
    const observer = window.IntersectionObserver && new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer?.observe(hero.current);
    return () => {
      preference?.removeEventListener('change', respectMotion);
      document.removeEventListener('visibilitychange', checkTab);
      observer?.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!playing || !visible || !tabActive || finished) return;
    const timer = window.setTimeout(() => setCount(count + 1), 2100);
    return () => window.clearTimeout(timer);
  }, [count, finished, playing, tabActive, visible]);

  return (
    <div className='record-hero' ref={hero}>
      <figure className='record-photo'>
        <img src='/shots/gold-desk.webp' width='1080' height='720' alt='Cast gold bullion on a graphite assay table' fetchPriority='high' />
        <figcaption><span>XAU / USD</span> Sample replay</figcaption>
        <div className='record-controls'>
          <button type='button' aria-label={finished ? 'Restart sample replay' : playing ? 'Pause sample replay' : 'Play sample replay'} onClick={() => {
            if (finished) setCount(1);
            setPlaying(finished || !playing);
          }}>{playing && !finished ? <Pause /> : <Play />}</button>
          <button type='button' aria-label='Next sample trade' disabled={finished} onClick={() => { setPlaying(false); setCount(count + 1); }}><ChevronRight /></button>
        </div>
      </figure>
      <div className='record-tiles'>
        <a href='#performance' className='record-tile bright'>
          <span>Cumulative return <ArrowUpRight /></span><strong key={count}>{formatR(net)}</strong>
          <svg className='record-spark' viewBox='0 0 240 48' preserveAspectRatio='none' aria-hidden='true'>
            <path d={HERO_CURVE.line} />
            <path d={HERO_CURVE.line} style={{ clipPath: `inset(0 ${100 - count / ALL.count * 100}% 0 0)` }} />
          </svg>
          <small>Trade {count} of {ALL.count}</small>
        </a>
        <a href='#sessions' className='record-tile'>
          <span>Latest close <ArrowUpRight /></span><strong key={count} data-tone={tone(trade.r)}>{formatR(trade.r)}</strong>
          <small>{SESSION_NAMES[trade.session]} · Day {trade.day}<br />{clock(trade.hour)} UTC</small>
        </a>
      </div>
    </div>
  );
}

function CardTitle({ icon: Icon, children }) {
  return <h3 className='record-title'><Icon aria-hidden='true' />{children}</h3>;
}

function Curve({ trades }) {
  const curve = equityCurve(trades, 560, 138, 8);
  return (
    <svg className='record-curve' viewBox='0 0 560 138' preserveAspectRatio='none' role='img'
      aria-label={`Cumulative return across ${trades.length} trades ends at ${formatR(curve.final)}`}>
      <path d={curve.area} fill='currentColor' opacity='.10' />
      <line x1='0' x2='560' y1={curve.zeroY} y2={curve.zeroY} stroke='currentColor' opacity='.4' strokeDasharray='4 6' />
      <path d={curve.line} stroke='currentColor' strokeWidth='3' fill='none' vectorEffect='non-scaling-stroke' />
    </svg>
  );
}

export function RecordCards() {
  const [session, setSession] = useState('all');
  const [day, setDay] = useState(DAYS[0]);
  const week = Math.floor((day - 1) / 7);
  const trades = tradesFor(session);
  const stats = summarise(trades);
  const fills = dayTrades(day);
  const weekStart = week * 7 + 1;
  const changeWeek = (offset) => setDay(DAYS.find((d) => Math.floor((d - 1) / 7) === week + offset));

  return (
    <section className='lp-section' id='features' aria-labelledby='record-title'>
      <div className='lp-heading'>
        <h2 id='record-title'>Inside a gold journal.</h2>
        <p>Explore {ALL.count} sample trades. Select a session to filter the curve, or a day to inspect its fills. Returns are in R, the amount risked per trade.</p>
      </div>
      <div className='record-grid'>
        <article className='lp-panel record-card' id='performance'>
          <CardTitle icon={Activity}>Performance curve</CardTitle>
          <div className='record-total'><strong>{formatR(stats.net)}</strong><span>{SESSION_NAMES[session]}<br />Cumulative return</span></div>
          <Curve key={session} trades={trades} />
          <div className='record-axis'><span>Start</span><span>Trade {stats.count}</span></div>
        </article>
        <article className='lp-panel record-card' id='sessions'>
          <CardTitle icon={Layers3}>Session analysis</CardTitle>
          <div className='record-sessions' role='group' aria-label='Filter performance by session'>
            {DEMO_SESSIONS.map(({ id, label }) => {
              const result = summarise(tradesFor(id));
              return <button key={id} type='button' aria-pressed={session === id} aria-controls='performance session-summary' onClick={() => setSession(id)}>
                <span>{label}</span><b>{formatR(result.net)}</b>
              </button>;
            })}
          </div>
          <p id='session-summary' className='record-summary' aria-live='polite'>{stats.wins} wins in {stats.count} trades · {stats.winRate}% win rate</p>
        </article>
        <article className='lp-panel record-card' id='sample-calendar'>
          <CardTitle icon={CalendarDays}>P&L calendar</CardTitle>
          <div className='record-week'><strong>Sample week {week + 1}</strong>
            <div><button type='button' aria-label='Previous sample week' disabled={week === 0} onClick={() => changeWeek(-1)}><ChevronLeft /></button>
            <button type='button' aria-label='Next sample week' disabled={week === WEEKS - 1} onClick={() => changeWeek(1)}><ChevronRight /></button></div>
          </div>
          <div className='record-days' role='group' aria-label='Select a trading day'>
            {WEEKDAYS.map((weekday, index) => {
              const number = weekStart + index;
              const value = summarise(dayTrades(number)).net;
              return <button type='button' key={weekday} data-tone={tone(value)} aria-pressed={day === number}
                aria-label={`Day ${number}, ${weekday}, ${formatR(value)}`} aria-controls='sample-fills' onClick={() => setDay(number)}>
                <small>{weekday}</small><strong>{number}</strong><span>{formatR(value)}</span>
              </button>;
            })}
          </div>
        </article>
        <article className='lp-panel record-card' id='sample-fills'>
          <CardTitle icon={Rows3}>Trade log</CardTitle>
          <div aria-live='polite'><div className='record-week'><strong>Day {day}</strong><span>{fills.length} closed trades</span></div>
            <ul key={day} className='record-fills'>{fills.map((trade) => <li key={trade.hour}>
              <span>{clock(trade.hour)} UTC</span><b>{SESSION_NAMES[trade.session]}</b><strong data-tone={tone(trade.r)}>{formatR(trade.r)}</strong>
            </li>)}</ul>
          </div>
        </article>
      </div>
    </section>
  );
}

const REPLAY_DAY = DAYS.find((day) => dayTrades(day).length >= 3);
const REPLAY = dayTrades(REPLAY_DAY);
const EVENTS = [...REPLAY.map((trade) => clock(trade.hour)), 'Review'];

export function TradingDay() {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return undefined;
    const timer = window.setTimeout(() => {
      const next = step + 1;
      setStep(next);
      if (next === EVENTS.length - 1) setPlaying(false);
    }, 2400);
    return () => window.clearTimeout(timer);
  }, [playing, step]);

  const trade = REPLAY[step];
  const recorded = REPLAY.slice(0, step + 1);
  const total = summarise(recorded);
  const select = (index) => { setPlaying(false); setStep(index); };
  return (
    <section id='how-it-works' className='lp-section'>
      <div className='lp-heading'><h2>Replay a trading day.</h2><p>Follow day {REPLAY_DAY} through three gold sessions. Each close changes the day’s result.</p></div>
      <div className='lp-panel record-replay'>
        <div className='record-timeline' role='group' aria-label='Sample day timeline'>
          {EVENTS.map((label, index) => <button type='button' key={label} aria-pressed={index === step} onClick={() => select(index)}>
            {label}<span>{index < REPLAY.length ? SESSION_NAMES[REPLAY[index].session] : 'Daily total'}</span>
          </button>)}
          <button className='record-play' type='button' onClick={() => {
            if (step === EVENTS.length - 1) setStep(0);
            setPlaying(!playing);
          }}>{playing ? <Pause /> : <Play />}{playing ? 'Pause' : 'Play day'}</button>
        </div>
        <div className='record-replay-body'>
          <div><p>Sample day {REPLAY_DAY} · UTC</p><h3>{trade ? SESSION_NAMES[trade.session] + ' close' : 'Day in review'}</h3>
            <p>{trade ? `The ${clock(trade.hour)} trade closed at ${formatR(trade.r)}. This brings the running result to ${formatR(total.net)}.` : `Across ${total.count} closed trades, this day recorded ${total.wins} wins and ${total.losses} losses.`}</p>
          </div>
          <div className='record-ticket' aria-live={playing ? 'off' : 'polite'}>
            <span>XAU / USD <ArrowDownRight aria-hidden='true' /></span><strong>{formatR(total.net)}</strong>
            <small>Running result · {total.count} of {REPLAY.length} closes</small>
            <div className='record-progress' aria-hidden='true'>{REPLAY.map((t, i) => <i key={t.hour} data-on={i < total.count} />)}</div>
          </div>
        </div>
      </div>
    </section>
  );
}
