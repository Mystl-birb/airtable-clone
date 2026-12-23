// Data for /ai-plays, copied from airtable.com/ai-plays.
// Each play's AI features were found by ticking every filter on airtable.com and noting which cards stayed.

export type PlayCategory = 'operations' | 'marketing-creative' | 'digital-product' | 'physical-product';
export type PlayFeature =
  | 'document-analysis'
  | 'image-analysis'
  | 'image-generation'
  | 'web-research'
  | 'deep-analysis'
  | 'content-generation';

// Record<Key, string> = an object with exactly one label per key (like a Python dict with fixed keys).
// The key order is the order of the checkboxes.
export const CATEGORY_LABELS: Record<PlayCategory, string> = {
  operations: 'Operations',
  'marketing-creative': 'Marketing & Creative',
  'digital-product': 'Digital Product',
  'physical-product': 'Physical Product',
};

export const FEATURE_LABELS: Record<PlayFeature, string> = {
  'document-analysis': 'Document analysis',
  'image-analysis': 'Image analysis',
  'image-generation': 'Image generation',
  'web-research': 'Web research',
  'deep-analysis': 'Deep analysis',
  'content-generation': 'Content generation',
};

export type AiPlay = {
  slug: string; // also the picture's file name in /public/ai-plays/plays
  category: PlayCategory;
  features: PlayFeature[];
  title: string;
  description: string;
};

// The three big cards at the top. The filters never touch them, so they need no features.
export const FEATURED_PLAYS: AiPlay[] = [
  {
    slug: 'contract-operations',
    category: 'operations',
    features: [],
    title: 'Transform static documents into operational data',
    description:
      'Extract data from contracts and power operational workflows with live signals for marketing, support, and sales teams.',
  },
  {
    slug: 'product-asset-generation',
    category: 'marketing-creative',
    features: [],
    title: 'Create images and copy for product catalogs',
    description:
      'From lifestyle shots to web page mockups, generate copy and visual assets for your entire product catalog.',
  },
  {
    slug: 'company-people-research',
    category: 'marketing-creative',
    features: [],
    title: 'Research companies and people to personalize outreach',
    description:
      'Gather intel on companies and people—recent news, logos, headshots, bios—and turn it into personalized outreach that resonates.',
  },
];

// The filterable grid, in airtable.com's order.
export const PLAYS: AiPlay[] = [
  {
    slug: 'campaign-concept-ideation',
    category: 'marketing-creative',
    features: ['image-analysis', 'image-generation'],
    title: 'Generate high-impact campaign concepts',
    description:
      'Visualize marketing tactics in real-world contexts with our AI campaign generator—describe your idea, then let AI bring it to life.',
  },
  {
    slug: 'competitive-feature-radar',
    category: 'digital-product',
    features: ['web-research'],
    title: 'Automate competitor product research',
    description:
      'Generate a competitive analysis that benchmarks your performance against rivals using recent intelligence from the web.',
  },
  {
    slug: 'localize-images-copy',
    category: 'marketing-creative',
    features: ['image-analysis', 'image-generation', 'web-research'],
    title: 'Localize image and copy variants at scale',
    description:
      'Instantly adapt campaigns across regions, ensure cultural relevance, and maintain global brand consistency.',
  },
  {
    slug: 'product-feedback-management',
    category: 'digital-product',
    features: ['deep-analysis'],
    title: 'Analyze product feedback at scale',
    description:
      'Generate executive-ready reports from mountains of customer feedback data, and guide product decisions with customer insight.',
  },
  {
    slug: 'customized-status-summaries',
    category: 'operations',
    features: ['deep-analysis'],
    title: 'Auto-generate executive briefings',
    description: 'Generate tailored briefings for executives based on their unique needs and potential questions.',
  },
  {
    slug: 'marketing-customer-insights',
    category: 'marketing-creative',
    features: ['deep-analysis'],
    title: 'Discover marketing insights in customer feedback',
    description:
      'Turn customer feedback data from reviews and social media into actionable insights that guide your marketing strategy and messaging.',
  },
  {
    slug: 'event-attendee-research',
    category: 'marketing-creative',
    features: ['web-research', 'content-generation'],
    title: 'Accelerate event production from planning to follow-up',
    description:
      'Leverage AI for event planning to uncover attendee insights, craft tailored invites and follow-ups, and generate engaging event content.',
  },
  {
    slug: 'product-content-merchandising',
    category: 'physical-product',
    features: ['image-analysis'],
    title: 'Visualize new ways to merchandise your new product line',
    description: 'Turn basic product details and images into a fully merchandised, market-ready product catalog.',
  },
  {
    slug: 'brand-and-compliance-checker',
    category: 'marketing-creative',
    features: ['image-analysis'],
    title: 'Run instant brand and compliance reviews',
    description:
      'Use our brand checker to analyze marketing assets against your guidelines, flag off-brand issues, and send designers actionable next steps.',
  },
];