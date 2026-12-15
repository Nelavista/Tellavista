import { Smartphone } from 'lucide-react';

/**
 * "The app is coming to both stores." No store links: the listings are not
 * live yet, and a guessed store URL would send a student nowhere. Replace the
 * badges with real links (apps.apple.com / play.google.com) on the day the
 * listings go live (docs/store/mobile-store-readiness.md).
 */
const STORES = [
  { key: 'app-store', lead: 'Coming soon on the', name: 'App Store' },
  { key: 'google-play', lead: 'Coming soon on', name: 'Google Play' },
] as const;

export function MobileAppSoonBand(): JSX.Element {
  return (
    <section aria-labelledby="mobile-app-title" className="nv-container nv-chapter" id="mobile-app">
      <div className="nv-app-soon">
        <div className="nv-stack nv-stack--tight">
          <span className="nv-eyebrow">Mobile app</span>
          <h2 id="mobile-app-title">
            Nelavista is coming to your phone. <span className="nv-app-soon__soft">iPhone and Android.</span>
          </h2>
          <p className="nv-muted" style={{ maxWidth: '46ch' }}>
            The app is on its way to the App Store and Google Play. Until then, keep using Nelavista in your
            browser. The account you use today will sign in to the app on day one.
          </p>
        </div>
        <ul aria-label="App stores" className="nv-app-soon__stores">
          {STORES.map((store) => (
            <li className="nv-app-soon__store" key={store.key}>
              <Smartphone aria-hidden="true" size={22} />
              <span>
                <small>{store.lead}</small>
                {store.name}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function MobileAppSoonFooter(): JSX.Element {
  return (
    <div className="nv-footer-col">
      <h2>Get the app</h2>
      {STORES.map((store) => (
        <span className="nv-app-soon__footer-item" key={store.key}>
          {store.name} <span className="nv-app-soon__tag">coming soon</span>
        </span>
      ))}
    </div>
  );
}
