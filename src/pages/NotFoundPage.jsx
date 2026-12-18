import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { PublicNavbar } from '../components/PublicNavbar';
import { PublicFooter } from '../components/FooterNav';
import './PublicSite.css';

/**
 * Unknown URLs used to render `<Navigate to="/" />`, so every mistyped or stale
 * link returned HTTP 200 with the full homepage. Google reads that as a soft
 * 404: the URL stays in the index, competes with the real homepage, and eats
 * crawl budget.
 *
 * A client-rendered SPA cannot return a 404 status, so the next best signal is
 * an explicit noindex plus content that is visibly not the homepage. This is
 * the one place in the app that sets noindex — it is removed again on the next
 * route change by applyPageSEO().
 */
export function NotFoundPage({ embedded = false }) {
  useEffect(() => {
    document.title = 'Page not found — xaujournal';

    let robots = document.querySelector('meta[name="robots"]');
    if (!robots) {
      robots = document.createElement('meta');
      robots.setAttribute('name', 'robots');
      document.head.appendChild(robots);
    }
    // Restore whatever the site normally declares, not a hardcoded guess — the
    // real value carries max-image-preview and friends.
    const previousRobots = robots.getAttribute('content');
    robots.setAttribute('content', 'noindex, follow');

    // Nothing here should be claimed as canonical, and og:url would otherwise
    // still advertise the bogus path that PageSEO wrote on the way in.
    document.querySelector('link[rel="canonical"]')?.remove();
    document.querySelector('meta[property="og:url"]')?.remove();

    return () => {
      if (previousRobots) robots.setAttribute('content', previousRobots);
    };
  }, []);

  return (
    <>
      {!embedded && <PublicNavbar />}
      <main className='xj public-not-found'>
        <div className='public-not-found-card'>
          <p className='public-not-found-code'>404</p>
          <h1>That page does not exist.</h1>
          <p>The link may be out of date, or the address mistyped.</p>
          <Link to="/">Back to xaujournal</Link>
        </div>
      </main>
      {!embedded && <PublicFooter />}
    </>
  );
}
