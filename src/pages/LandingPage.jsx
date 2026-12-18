import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowDown, ArrowUpRight, CalendarDays, ChartNoAxesCombined, ListChecks, NotebookPen } from 'lucide-react';
import { RecordHero, RecordCards, TradingDay } from '../components/landing/RecordCards';
import { PublicFooter } from '../components/FooterNav';
import { ProposedPlans } from '../components/ProposedPlans';
import { PublicNavbar } from '../components/PublicNavbar';
import { CTALink, Shot } from '../components/PublicSite';
import { PRO_MONTHLY_DISPLAY, PRO_YEARLY_DISPLAY, PRO_YEARLY_MONTHLY_DISPLAY } from '../lib/pricing';
import {
  LANDING_FAQ, applyPageSEO, buildFAQSchema, buildOrganizationSchema,
  buildSoftwareSchema, buildWebSiteSchema, injectJsonLd, removeJsonLd,
} from '../lib/seo';
import './LandingPage.css';

const SIGN_UP = '/login?mode=signup';
const FEATURES = [
  { icon: NotebookPen, target: '#sample-fills', title: 'Trade journal', text: 'Record your trades and keep the reasoning behind each entry.' },
  { icon: ChartNoAxesCombined, target: '#sessions', title: 'Session analytics', text: 'Compare expectancy and results by trading session and setup.' },
  { icon: CalendarDays, target: '#sample-calendar', title: 'P&L calendar', text: 'See how individual trading days shape the month.' },
  { icon: ListChecks, target: '#journal-screen', title: 'Discipline', text: 'Set trading rules and review where your execution strayed.' },
];

export function LandingPage() {
  const [yearly, setYearly] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    applyPageSEO(pathname);
  }, [pathname]);

  useEffect(() => {
    injectJsonLd('ld-organization', buildOrganizationSchema());
    injectJsonLd('ld-website', buildWebSiteSchema());
    injectJsonLd('ld-software', buildSoftwareSchema());
    injectJsonLd('ld-faq', buildFAQSchema(LANDING_FAQ));
    return () => {
      removeJsonLd('ld-organization');
      removeJsonLd('ld-website');
      removeJsonLd('ld-software');
      removeJsonLd('ld-faq');
    };
  }, []);

  return (
    <>
      <PublicNavbar />
      <main className='xj lp' data-ux-skip='true'>
        <div className='lp-shell'>
          <section className='lp-hero' aria-labelledby='home-title'>
            <div className='lp-hero-copy lp-panel'>
              <p className='lp-market'>Trading journal for gold traders</p>
              <h1 id='home-title'>Your gold trades,<br /><span>in focus.</span></h1>
              <p>Record your gold trades, compare setups and sessions, and review how closely you followed your plan.</p>
              <div className='lp-actions'>
                <CTALink to={SIGN_UP}>Start free</CTALink>
                <a className='lp-secondary' href='#how-it-works'>See how it works <ArrowDown aria-hidden='true' /></a>
              </div>
              <div className='lp-hero-meta'><span>XAU/USD</span><span>Manual logging · MT4 / MT5 import with Pro</span></div>
            </div>
            <RecordHero />
          </section>

          <section className='lp-section' aria-labelledby='features-title'>
            <div className='lp-heading'>
              <h2 id='features-title'>Make each trade easier to review.</h2>
              <p>Keep your executions, market context, and trading notes together.</p>
            </div>
            <div className='lp-feature-grid'>
              {FEATURES.map(({ icon: Icon, title, text, target }) => (
                <a key={title} href={target} className='lp-panel lp-feature'>
                  <div className='record-feature-icons'><Icon aria-hidden='true' /><ArrowDown aria-hidden='true' /></div><h3>{title}</h3><p>{text}</p>
                </a>
              ))}
            </div>
          </section>

          <RecordCards />
          <TradingDay />

          <section id='journal-screen' className='lp-section lp-panel lp-chapter'>
            <div><h2>The notes behind the trade.</h2><p>Keep your reasoning, mood and rule checks next to each session’s trades. This is the journal with sample entries.</p></div>
            <Shot name='journal' chrome={false} />
          </section>

          <section className='lp-section' aria-labelledby='start-title'>
            <div className='lp-heading'><h2 id='start-title'>Set up your journal.</h2></div>
            <ol className='lp-steps'>
              <li><h3>Create your account</h3><p>Start with the free journal.</p></li>
              <li><h3>Add your trades</h3><p>Log manually or use a supported MT4 or MT5 connection with Pro.</p></li>
              <li><h3>Review your session</h3><p>Open your calendar or analytics to see the trades behind your results.</p></li>
            </ol>
          </section>

          <ProposedPlans />
          <section className='lp-section' aria-labelledby='plans-title'>
            <div className='lp-heading'><h2 id='plans-title'>Current plans.</h2>
              <div className='record-billing' role='group' aria-label='Billing period'>
                <button type='button' aria-pressed={!yearly} onClick={() => setYearly(false)}>Monthly</button>
                <button type='button' aria-pressed={yearly} onClick={() => setYearly(true)}>Yearly</button>
              </div>
            </div>
            <div className='lp-plans'>
              <article className='lp-panel'>
                <h3>Free</h3><p className='lp-price'>$0 <small>/ month</small></p>
                <p>Manual trade logging, notes, setup tags, P&L calendar and core stats.</p>
                <CTALink to={SIGN_UP}>Start free</CTALink>
              </article>
              <article className='lp-panel'>
                <h3>Pro</h3><p className='lp-price'>{yearly ? PRO_YEARLY_MONTHLY_DISPLAY : PRO_MONTHLY_DISPLAY} <small>/ month</small></p>
                <p>{yearly ? PRO_YEARLY_DISPLAY + ' billed yearly.' : 'Billed monthly.'} Adds broker imports, screenshots, and full session and setup analytics.</p>
                <CTALink to='/pricing' ghost>Compare plans</CTALink>
              </article>
            </div>
          </section>

          <section className='lp-section lp-faq' aria-labelledby='faq-title'>
            <div><h2 id='faq-title'>Common questions.</h2><Link to='/contact'>Contact support <ArrowUpRight aria-hidden='true' /></Link></div>
            <div className='xj-faq-list'>
              {LANDING_FAQ.map(({ q, a }) => (
                <details key={q}><summary>{q}<span aria-hidden='true'>+</span></summary><p>{a}</p></details>
              ))}
            </div>
          </section>

          <section className='lp-closing' aria-labelledby='closing-title'>
            <h2 id='closing-title'>Make your next trade part of the record.</h2>
            <Link className='lp-closing-link' to={SIGN_UP}>Start free <ArrowUpRight aria-hidden='true' /></Link>
          </section>
        </div>
      </main>
      <PublicFooter />
    </>
  );
}
