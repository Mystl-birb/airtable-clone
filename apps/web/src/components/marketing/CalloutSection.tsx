import { Button } from '@/components/ui/Button';

// "Start building with Airtable": a bordered box with one button. The button goes to sign-up in lesson 14.
export function CalloutSection() {
  return (
    <section className="callout">
      <div className="callout__wrap">
        <div className="callout__box">
          {/* Airtable puts a <p> inside the h2 (not valid HTML); a block <span> looks the same and is valid */}
          <h2 className="callout__title">
            Start building with Airtable
            <span className="callout__text">
              Teams at over 500,000 forward-thinking organizations use Airtable every day. Join them.
            </span>
          </h2>
          <div className="callout__buttons">
            <Button href="#">Get started for free</Button>
          </div>
        </div>
      </div>
    </section>
  );
}