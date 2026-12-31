import { AutoplayVideo } from './AutoplayVideo';
import { Button } from '@/components/ui/Button';

// The eBay customer quote: a grey pane with a muted looping video behind the text.
// A server component; only the video inside is a client component.
export function QuoteSection() {
  return (
    <section className="quote" aria-label="Customer story">
      <div className="quote__wrap">
        <div className="quote__pane">
          {/* #t=0.5 = start half a second in (Airtable does the same) */}
          <AutoplayVideo className="quote__video" src="/quote/ebay-quote.mp4#t=0.5" preload="metadata" respectReducedMotion />
          <div className="quote__inner">
            <div className="quote__text">
              <blockquote className="quote__body">
                “Airtable makes it easy to deliver AI insights to every team quickly and without complex builds.”
              </blockquote>
              <div className="quote__attribution">
                <img className="quote__logo" src="/quote/ebay-logo.svg" alt="eBay" width={88} height={50} />
                <div className="quote__person">
                  <p>Angela Yanes</p>
                  <p>Director of Product Operations</p>
                </div>
              </div>
            </div>
            <div className="quote__cta">
              <Button href="#" variant="inverse">
                Explore all customer stories
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}