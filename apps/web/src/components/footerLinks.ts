// The footer's link lists, copied from airtable.com. Plain data, so the components only do layout.
// Links to pages we built are in FOOTER_HREFS; every other label stays decorative (href="#").

export const FOOTER_HREFS: Record<string, string> = {
  'Airtable Platform': '/platform',
    'AI Plays': '/ai-plays',
};

export type FooterColumnData = {
  title: string;
  links: string[]; // always visible
  more?: string[]; // shown after "See more"
};

export const PRIMARY_LINKS = ['Platform', 'Solutions', 'Resources', 'Enterprise', 'Pricing', 'Book Demo'];

export const SOCIAL_LINKS = [
  { name: 'Facebook', icon: '/footer/facebook.svg', width: 17, height: 17 },
  { name: 'LinkedIn', icon: '/footer/linkedin.svg', width: 16, height: 17 },
  { name: 'X (Twitter)', icon: '/footer/x.svg', width: 17, height: 17.38 },
  { name: 'Instagram', icon: '/footer/instagram.svg', width: 17, height: 17 },
  { name: 'YouTube', icon: '/footer/youtube.svg', width: 21, height: 15 },
];

export const FOOTER_COLUMNS: FooterColumnData[] = [
  {
    title: 'Platform',
    links: ['AI App Building', 'AI Agents', 'Airtable Platform', 'Portals', 'Scale', 'Automations'],
    more: ['Databases', 'Interfaces', 'Reporting', 'Governance & Security', 'Airtable AI', "What's New"],
  },
  {
    title: 'Solutions',
    links: ['Use Cases', 'Product', 'Marketing', 'Project Management', 'Operations', 'Sales'],
    more: [
      'Design & Creative',
      'Human Resources',
      'Finance',
      'Media & Entertainment',
      'Retail',
      'CPG Manufacturing',
      'Education',
      'Technology',
      'Agency & Professional Services',
    ],
  },
  {
    title: 'Resources',
    links: ['Resources Hub', 'Templates', 'AI Plays', 'Blog', 'Customer Stories', 'Videos'],
    more: ['Events', 'Marketplace', 'Partners', 'Services'],
  },
  {
    title: 'Learn',
    links: ['How-to guides', 'Developer docs', 'Airtable Academy', 'Airtable Community', 'Help center'],
  },
  {
    title: 'Company',
    links: ['Try Airtable for free', 'Pricing', 'Contact sales', 'Contact support', 'About', 'Careers'],
    more: ['Status', 'Newsroom'],
  },
];

export const UTILITY_LINKS = [
  'Security',
  'API',
  'Privacy',
  'Terms',
  'Do Not Sell/Share My Info',
  'Cookie Preferences',
  'Accessibility',
];