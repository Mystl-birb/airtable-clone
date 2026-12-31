import Link from 'next/link';

// "Join 2M+ builders on Airtable.": a white card on a full-width pattern (Airtable's still frame).
export function PlatformJoin() {
  return (
    <section className="platform-join" aria-label="Call to action">
      <div className="platform-join__pattern" aria-hidden="true">
        <img src="/platform/cta-pattern.svg" alt="" />
      </div>
      <div className="platform-join__layer">
        <div className="platform-join__card">
          <h2 className="platform-join__heading">Join 2M+ builders on Airtable.</h2>
          <div className="platform-join__ctas">
            <Link className="platform-cta platform-cta--primary" href="/signup">
              Try it now
            </Link>
            <a className="platform-cta platform-cta--secondary" href="#">
              Book demo
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}