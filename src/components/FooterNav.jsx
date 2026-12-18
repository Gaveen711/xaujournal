import { Link } from 'react-router-dom';
import { Wordmark } from './PublicSite';

const GROUPS = [
  { label: 'Product', links: [['/', 'Trading journal'], ['/pricing', 'Pricing'], ['/login?mode=signup', 'Start free']] },
  { label: 'Resources', links: [['/blogs', 'Blog'], ['/contact', 'Contact'], ['/login?mode=signin', 'Sign in']] },
  { label: 'Policies', links: [['/privacy', 'Privacy policy'], ['/terms-and-conditions', 'Terms of service'], ['/refund-policy', 'Payment & cancellation']] },
];

const SOCIAL_LINKS = [
  ['https://x.com/xau_journal', 'X'],
  ['https://discord.gg/smbNwBZC2', 'Discord'],
  ['https://www.facebook.com/xaujournal', 'Facebook'],
  ['https://www.instagram.com/xaujournal', 'Instagram'],
];

export function PublicFooter({ className = '', style }) {
  return (
    <footer className={`xj public-footer ${className}`.trim()} style={style} data-ux-skip='true'>
      <div className='public-footer-inner'>
        <div className='public-footer-nav'>
          <div>
            <Link to='/' aria-label='xaujournal home'><Wordmark /></Link>
            <p>A trading journal for gold traders.</p>
            <ul className='public-footer-social' aria-label='Social links'>
              {SOCIAL_LINKS.map(([href, label]) => <li key={href}><a href={href}>{label}</a></li>)}
            </ul>
          </div>
          {GROUPS.map(({ label, links }) => (
            <nav aria-label={label} key={label}>
              <h2>{label}</h2>
              <ul>{links.map(([to, title]) => <li key={to}><Link to={to}>{title}</Link></li>)}</ul>
            </nav>
          ))}
        </div>
        <div className='public-footer-meta'>
          <span>© {new Date().getFullYear()} xaujournal</span>
          <p>Trading leveraged products carries risk. xaujournal provides journaling and analytics. It does not execute trades or provide investment advice.</p>
        </div>
      </div>
    </footer>
  );
}
