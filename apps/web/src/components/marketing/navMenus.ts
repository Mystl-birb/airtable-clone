// The three dropdown menus' content, copied from airtable.com. Data only: NavMenuPanel turns it into HTML.
// kind 'link'   = a normal row (decorative link for now)
// kind 'nested' = a row with › that opens a second-level panel (its content is in `panel`)

export type NavLink = {
  title: string;
  sub?: string; // grey line under the title
  srSub?: string; // description only screen readers get (airtable.com hides it at 1x1px)
  icon?: string; // image in /public/nav
  badge?: string; // small rainbow flag after the title, e.g. "New"
  href?: string; // a page we built (lesson 13+); without it the row stays decorative (#)
};
export type NavPanel = { title: string; items: NavLink[]; seeAll?: string };
export type NavItem = NavLink & { kind: 'link' | 'nested'; panel?: NavPanel };
export type NavGroup = { title: string; items: NavItem[] };
export type NavPromo = {
  color: 'cyan' | 'gray' | 'teal';
  eyebrow?: string;
  heading: string;
  overview: string;
  cta: string;
  ctaHref?: string; // where the promo button goes; without it, #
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
          { kind: 'link', title: 'Airtable Platform', sub: 'Unlock the power of a next-gen app-building platform', href: '/platform' },
          { kind: 'link', title: 'AI App Building', sub: 'Anyone can build — and everything stays governed', icon: '/nav/icon-ai-app-building.svg' },
          { kind: 'link', title: 'AI Agents', sub: 'Deploy agents that act inside your workflows', icon: '/nav/icon-ai-agents.svg' },
          { kind: 'link', title: 'MCP', sub: 'Work from Claude or ChatGPT; the trail lands in Airtable', icon: '/nav/icon-mcp.svg' },
          { kind: 'link', title: 'Scale', sub: 'Build apps on top of massive data sets with 100M records', icon: '/nav/icon-scale.svg' },
          {
            kind: 'nested',
            title: 'Platform Features',
            sub: 'Capabilities across data, workflows, surfaces, governance',
            icon: '/nav/icon-platform-features.svg',
            panel: {
              title: 'Features',
              items: [
                { title: "What's New", sub: "See Airtable's latest updates", icon: '/nav/icon-what-s-new.svg' },
                { title: 'Automations', sub: 'Deterministic and generative logic on shared triggers', icon: '/nav/icon-automations.svg' },
                { title: 'Governance & Security', sub: 'Centrally manage human and agent access and permissions', icon: '/nav/icon-governance-and-security.svg' },
                { title: 'Portals', sub: 'Collaborate seamlessly with guest users outside your organization', icon: '/nav/icon-portals.svg' },
                { title: 'Airtable AI', sub: 'Build apps, automations, and agents conversationally', icon: '/nav/icon-airtable-ai.svg' },
                { title: 'Databases', sub: 'Model your business and connect data', icon: '/nav/icon-databases.svg' },
                { title: 'Interfaces', sub: 'Build the surface each team needs', icon: '/nav/icon-interfaces.svg' },
                { title: 'Reporting', sub: 'Measure, analyze, and share insights', icon: '/nav/icon-reporting.svg' },
              ],
            },
          },
        ],
      },
      {
        title: 'Tools',
        items: [
          {
            kind: 'nested',
            title: 'Integrations',
            srSub: 'Integrate with tools like Slack, Google Drive, and Salesforce',
            panel: {
              title: 'Integrations',
              items: [
                { title: 'Slack', sub: 'Add real-time messaging to your workflows', icon: '/nav/icon-slack.svg' },
                { title: 'Google Drive', sub: 'Sync information and build workflows', icon: '/nav/icon-google-drive.svg' },
                { title: 'Salesforce', sub: 'Leverage CRM data across teams and tools', icon: '/nav/icon-salesforce.svg' },
                { title: 'Jira', sub: 'Generate tickets and sync work from Airtable', icon: '/nav/icon-jira.svg' },
                { title: 'Zendesk', sub: 'Simplify and streamline workflows', icon: '/nav/icon-zendesk.svg' },
              ],
              seeAll: 'See all integrations',
            },
          },
          { kind: 'link', title: 'Download', srSub: 'Get the Airtable app for desktop and mobile' },
        ],
      },
    ],
    promo: {
      color: 'cyan',
      heading: 'The Airtable Platform',
      overview: 'Propel your business with a next-gen app-building platform. See data move in real-time and securely transform your work with AI.',
      cta: 'Explore the platform',
      ctaHref: '/platform',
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
          {
            kind: 'nested',
            title: 'Resources Hub',
            panel: {
              title: 'Resources Hub',
              items: [
                { title: 'Reports', icon: '/nav/icon-reports.svg' },
                { title: 'eBooks', icon: '/nav/icon-ebooks.svg' },
                { title: 'Webinars', icon: '/nav/icon-webinars.svg' },
                { title: 'Quick Reads', icon: '/nav/icon-quick-reads.svg' },
                { title: 'Demos', icon: '/nav/icon-demos.svg' },
              ],
              seeAll: 'See all resources',
            },
          },
          {
            kind: 'nested',
            title: 'Templates',
            panel: {
              title: 'Templates',
              items: [
                { title: 'Project Management', icon: '/nav/icon-project-management.svg', badge: 'New' },
                { title: 'Content Calendar', icon: '/nav/icon-content-calendar.svg' },
                { title: 'Event Planning', icon: '/nav/icon-event-planning.svg' },
                { title: 'Product Roadmap', icon: '/nav/icon-product-roadmap.svg' },
                { title: 'Organizational Chart', icon: '/nav/icon-organizational-chart.svg' },
                { title: 'Resource Allocation', icon: '/nav/icon-resource-allocation.svg', badge: 'New' },
                { title: 'Social Media Calendar', icon: '/nav/icon-social-media-calendar.svg' },
                { title: 'Marketing Campaign Tracker', icon: '/nav/icon-marketing-campaign-tracker.svg' },
                { title: 'Product Launch', icon: '/nav/icon-product-launch.svg' },
                { title: 'Content Strategy', icon: '/nav/icon-content-strategy.svg' },
                { title: 'Product Strategy', icon: '/nav/icon-product-strategy.svg' },
                { title: 'Inventory Tracker', icon: '/nav/icon-inventory-tracker.svg' },
                { title: 'Product Catalog', icon: '/nav/icon-product-catalog.svg' },
              ],
              seeAll: 'See all templates',
            },
          },
          { kind: 'link', title: 'AI Plays', href: '/ai-plays' },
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
          {
            kind: 'nested',
            title: 'Developers Docs',
            panel: {
              title: 'Developers',
              items: [
                { title: 'Dev Community', sub: 'Share ideas and find solutions from peers', icon: '/nav/icon-dev-community.svg' },
                { title: 'API Docs', sub: 'Build with the Airtable API', icon: '/nav/icon-api-docs.svg' },
                { title: 'Custom Extensions', sub: 'Create real-time, interactive extensions', icon: '/nav/icon-custom-extensions.svg' },
                { title: 'Scripting', sub: 'Build something custom with scripts', icon: '/nav/icon-scripting.svg' },
              ],
            },
          },
          { kind: 'link', title: 'How-to guides' },
          {
            kind: 'nested',
            title: 'Support',
            panel: {
              title: 'Support',
              items: [{ title: 'Help center' }, { title: 'Contact Support' }],
            },
          },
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