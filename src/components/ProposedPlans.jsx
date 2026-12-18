import { useState } from 'react';
import { Check } from 'lucide-react';
import './ProposedPlans.css';

const PLANS = [
  {
    name: 'Free', monthly: 0, annual: 0,
    description: 'Build a consistent review habit.',
    features: ['Manual journal', 'Calendar and core analytics', 'Tags and notes', 'Basic export'],
  },
  {
    name: 'Plus', monthly: 9, annual: 90,
    description: 'Bring your trading and review together.',
    features: ['One connected account', 'Full analytics and screenshots', 'Playbook', 'Review workflow'],
  },
  {
    name: 'Pro', monthly: 19, annual: 190,
    description: 'Review trading across multiple accounts.',
    features: ['Three connected accounts', 'Account comparisons', 'Advanced reviews', 'API and webhook tools'],
  },
];

export function ProposedPlans({ primary = false }) {
  const [billing, setBilling] = useState('monthly');
  const Heading = primary ? 'h1' : 'h2';

  return (
    <section className='proposal' aria-labelledby='proposal-title'>
      <div className='proposal-heading'>
        <div>
          <p className='proposal-label'>Proposed pricing</p>
          <Heading id='proposal-title'>Plans that grow with your journal.</Heading>
          <p>These plans are being prepared. Current prices and checkout are shown below.</p>
        </div>
        <div className='proposal-switch' role='group' aria-label='Proposed billing period'>
          {['monthly', 'yearly'].map((period) => (
            <button type='button' key={period} aria-pressed={billing === period}
              onClick={() => setBilling(period)}>{period === 'monthly' ? 'Monthly' : 'Yearly'}</button>
          ))}
        </div>
      </div>
      <div className='proposal-grid'>
        {PLANS.map((plan) => {
          const price = billing === 'yearly' ? plan.annual : plan.monthly;
          return (
            <article className='proposal-card' key={plan.name}>
              <h3>{plan.name}</h3>
              <p>{plan.description}</p>
              <p className='proposal-price'><strong>${price}</strong><span> / {billing === 'yearly' && price ? 'year' : 'month'}</span></p>
              {price > 0 && <small>{billing === 'yearly' ? 'Billed annually in USD' : 'Billed monthly in USD'}</small>}
              <ul>{plan.features.map((feature) => <li key={feature}><Check aria-hidden='true' />{feature}</li>)}</ul>
              <span className='proposal-status'>Planned</span>
            </article>
          );
        })}
      </div>
    </section>
  );
}
