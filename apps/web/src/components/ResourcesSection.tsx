// "Resources to inspire": three cards (picture on top, title + text below), copied from airtable.com.
// A server component: the hover lift and title colour are pure CSS. Decorative: the links go nowhere yet.

type Resource = {
  image: string;
  title: string;
  description: string;
};

const RESOURCES: Resource[] = [
  {
    image: '/resources/builders-breakthroughs.webp',
    title: 'Builders & Breakthroughs',
    description:
      'Hear from top product leaders as they share the pivotal insights and decisions behind building great products—hosted by Airtable CEO Howie Liu.',
  },
  {
    image: '/resources/ai-guide-marketers.webp',
    title: 'The 2026 AI guide for marketers',
    description:
      'Learn how to prep your marketing organization for AI integration and layer Airtable across your most critical marketing workflows.',
  },
  {
    image: '/resources/productcentral-demo.webp',
    title: 'In action: Airtable ProductCentral',
    description:
      'See how Airtable ProductCentral delivers a complete view of product investments at every altitude, infusing AI at each step of the product development process.',
  },
];

export function ResourcesSection() {
  return (
    <section className="resources">
      <div className="resources__wrap">
        <div className="resources__grid">
          <h2 className="resources__title">Resources to inspire</h2>
          <div className="resources__cards">
            {RESOURCES.map((resource) => (
              <a key={resource.title} href="#" className="resource-card-link">
                <div className="resource-card">
                  <div className="resource-card__image">
                    <img src={resource.image} alt="" width={1280} height={720} loading="lazy" />
                  </div>
                  <div className="resource-card__content">
                    <h3 className="resource-card__title">{resource.title}</h3>
                    <p className="resource-card__description">{resource.description}</p>
                  </div>
                </div>
              </a>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}