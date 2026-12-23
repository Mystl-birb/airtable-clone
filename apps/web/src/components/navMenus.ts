// The three dropdown menus' content, copied from airtable.com. Data only: NavMenuPanel turns it into HTML.
// kind 'link'   = a normal row (decorative link for now)
// kind 'nested' = a row with › that opens a second level (lesson 8b)

export type NavItem = {
  kind: 'link' | 'nested';
  title: string;
  sub?: string; // grey line under the title
  icon?: string; // image in /public/nav
};
export type NavGroup = { title: string; items: NavItem[] };
export type NavPromo = {
  color: 'cyan' | 'gray' | 'teal';
  eyebrow?: string;
  heading: string;
  overview: string;
  cta: string;
  image: { src: string; width: number; height: number };
};
export type NavMenu = { label: string; groups: NavGroup[]; promo: NavPromo };

export const NAV_MENUS: NavMenu[] = [
  {
    label: 'Platform',
    groups: [
      {
        title: 'Platform & Products',
        items: [
          { kind: 'link', title: 'Airtable Platform', sub: 'Unlock the power of a next-gen app-building platform' },
          { kind: 'link', title: 'AI App Building', sub: 'Anyone can build — and everything stays governed', icon: '/nav/icon-ai-app-building.svg' },
          { kind: 'link', title: 'AI Agents', sub: 'Deploy agents that act inside your workflows', icon: '/nav/icon-ai-agents.svg' },
          { kind: 'link', title: 'MCP', sub: 'Work from Claude or ChatGPT; the trail lands in Airtable', icon: '/nav/icon-mcp.svg' },
          { kind: 'link', title: 'Scale', sub: 'Build apps on top of massive data sets with 100M records', icon: '/nav/icon-scale.svg' },
          { kind: 'nested', title: 'Platform Features', sub: 'Capabilities across data, workflows, surfaces, governance', icon: '/nav/icon-platform-features.svg' },
        ],
      },
      {
        title: 'Tools',
        items: [
          { kind: 'nested', title: 'Integrations' },
          { kind: 'link', title: 'Download' },
        ],
      },
    ],
    promo: {
      color: 'cyan',
      heading: 'The Airtable Platform',
      overview: 'Propel your business with a next-gen app-building platform. See data move in real-time and securely transform your work with AI.',
      cta: 'Explore the platform',
      image: { src: '/nav/promo-platform.webp', width: 384, height: 264 },
    },
  },
  {
    label: 'Solutions',
    groups: [
      {
        title: 'Teams',
        items: [
          { kind: 'link', title: 'Use Cases', sub: 'Browse workflows built for specific jobs.' },
          { kind: 'link', title: 'Product', sub: "See what's happening across your portfolio, and ship better products." },
          { kind: 'link', title: 'Marketing', sub: 'Plan smarter campaigns and scale impact with unifed marketing workflows.' },
          { kind: 'link', title: 'Project Management', sub: 'Strategic project management built for outcomes, not just to-do lists.' },
          { kind: 'link', title: 'Operations', sub: 'Run operations in one platform that connects workflows, data, and tools.' },
          { kind: 'link', title: 'Sales', sub: 'Surface sales opportunities, spot churn risk early, and close more deals faster.' },
          { kind: 'link', title: 'Design & Creative', sub: 'Unify design workflows, stay on-brand, and innovate creative quickly.' },
          { kind: 'link', title: 'Human Resources', sub: 'Manage and streamline processes from hire to retire' },
          { kind: 'link', title: 'Finance', sub: 'Streamline requests, manage budgets, and automate reporting' },
        ],
      },
      {
        title: 'Industries',
        items: [
          { kind: 'link', title: 'Media & Entertainment', sub: 'Run content production, digital assets, and crew operations in one place' },
          { kind: 'link', title: 'Retail', sub: 'Power critical retail workflows from product planning to final purchase' },
          { kind: 'link', title: 'CPG Manufacturing', sub: 'Keep track of your products, supply chain, and quality assurance' },
          { kind: 'link', title: 'Education', sub: 'Manage student services, planning, and grants more efficiently' },
          { kind: 'link', title: 'Technology', sub: 'Unite your entire SaaS org to drive faster GTM execution and greater impact.' },
          { kind: 'link', title: 'Agency & Professional Services', sub: 'Streamline coordination, protect margins, and deliver better client outcomes.' },
        ],
      },
    ],
    promo: {
      color: 'gray',
      eyebrow: 'Customer Story',
      heading: 'More money, fewer problems',
      overview: 'How Code and Theory consolidated tooling and saved more than 10,000 hours with Airtable.',
      cta: 'Learn more',
      image: { src: '/nav/promo-solutions.webp', width: 384, height: 268 },
    },
  },
  {
    label: 'Resources',
    groups: [
      {
        title: 'Explore',
        items: [
          { kind: 'nested', title: 'Resources Hub' },
          { kind: 'nested', title: 'Templates' },
          { kind: 'link', title: 'AI Plays' },
          { kind: 'link', title: 'Blog' },
          { kind: 'link', title: 'Customer Stories' },
          { kind: 'link', title: 'Videos' },
          { kind: 'link', title: 'Events' },
        ],
      },
      {
        title: 'Learn & Support',
        items: [
          { kind: 'link', title: 'Airtable Academy' },
          { kind: 'link', title: 'Airtable Community' },
          { kind: 'nested', title: 'Developers Docs' },
          { kind: 'link', title: 'How-to guides' },
          { kind: 'nested', title: 'Support' },
        ],
      },
      {
        title: 'Ecosystem',
        items: [
          { kind: 'link', title: 'Marketplace' },
          { kind: 'link', title: 'Partners' },
          { kind: 'link', title: 'Services' },
        ],
      },
    ],
    promo: {
      color: 'teal',
      eyebrow: 'Resource Center',
      heading: 'Stay one step ahead of the trends',
      overview: 'This content is packed with demos, best practices, industry trends, and more. See how to win in a fast-moving market.',
      cta: 'Explore all resources',
      image: { src: '/nav/promo-resources.webp', width: 384, height: 260 },
    },
  },
];