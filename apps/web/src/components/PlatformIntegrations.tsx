import { INTEGRATION_STRIPS } from './platformContent';

// "Plan in Claude. Follow up in Slack. Publish to your CMS." + 4 columns of app icons scrolling forever.
// Server component: the scrolling is a CSS animation, no JavaScript.
export function PlatformIntegrations() {
  return (
    <section className="platform-integrations">
      <div className="platform-shell">
        <div className="platform-integrations__copy">
          <div className="platform-integrations__stack">
            <h2 className="platform-integrations__heading">
              <span className="platform-integrations__heading-line">Plan in Claude.</span>
              <span className="platform-integrations__heading-line">Follow up in Slack.</span>
              <span className="platform-integrations__heading-line">Publish to your CMS.</span>
            </h2>
            <p className="platform-integrations__text">
              Your team works across a dozen different tools. The data in Airtable is reachable from every one.
            </p>
          </div>
          {/* decorative: no integrations page on our roadmap */}
          <a className="platform-integrations__cta" href="#" aria-label="Explore Airtable integrations">
            Explore integrations
            <img className="platform-integrations__arrow" src="/platform/explore-arrow.svg" alt="" aria-hidden="true" />
          </a>
        </div>

        {/* decoration only, so screen readers skip it */}
        <div className="platform-integrations__marquee" aria-hidden="true">
          {INTEGRATION_STRIPS.map((strip, i) => (
            <div key={i} className="platform-integrations__strip">
              {/* odd strips scroll down. The icons are listed twice: the CSS moves the track by half its height,
                  so the second copy lands exactly where the first started and the loop has no jump */}
              <div className={i % 2 ? 'platform-integrations__track platform-integrations__track--down' : 'platform-integrations__track'}>
                {[...strip, ...strip].map((file, j) => (
                  <div key={j} className="platform-integrations__cell">
                    <img className="platform-integrations__logo" src={`/platform/integrations/${file}`} alt="" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}