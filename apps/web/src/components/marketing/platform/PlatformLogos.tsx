import { PLATFORM_LOGOS } from './platformContent';

// "Trusted by the companies building what's next": six logo cells. Server component.
export function PlatformLogos() {
  return (
    <section className="platform-logos" aria-label="Customer logos">
      <div className="platform-shell">
        <div className="platform-logos__heading-frame">
          <div className="platform-logos__heading-cell">
            <p className="platform-logos__heading">Trusted by the companies building what’s next</p>
          </div>
        </div>
        <ul className="platform-logos__list">
          {PLATFORM_LOGOS.map((logo) => (
            <li key={logo.name} className="platform-logos__cell">
              {logo.kind === 'dropbox' ? (
                <div className="platform-logos__dropbox">
                  <img className="platform-logos__dropbox-icon" src="/platform/logos/dropbox-icon.svg" alt="Dropbox" />
                  <img className="platform-logos__dropbox-wordmark" src="/platform/logos/dropbox-wordmark.svg" alt="" />
                </div>
              ) : (
                <img className="platform-logos__logo" src={logo.src} width={logo.width} height={logo.height} alt={logo.name} />
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}