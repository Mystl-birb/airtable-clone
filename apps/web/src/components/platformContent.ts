// /platform page content, copied from airtable.com/platform. Data only: the components turn it into HTML.

export type PlatformLogo =
  | { kind: 'image'; name: string; src: string; width: number; height: number }
  | { kind: 'dropbox'; name: string }; // Dropbox = icon + wordmark, two images placed in one box

export const PLATFORM_LOGOS: PlatformLogo[] = [
  { kind: 'image', name: 'Vimeo', src: '/platform/logos/vimeo.svg', width: 70, height: 20 },
  { kind: 'image', name: 'Cisco', src: '/platform/logos/cisco.svg', width: 52, height: 27.44 },
  { kind: 'image', name: 'Red Bull', src: '/platform/logos/red-bull.svg', width: 83, height: 20 },
  { kind: 'image', name: 'West Elm', src: '/platform/logos/west-elm.svg', width: 62.44, height: 18.07 },
  { kind: 'dropbox', name: 'Dropbox' },
  { kind: 'image', name: 'eBay', src: '/platform/logos/ebay.svg', width: 70, height: 28 },
];

export type PlatformTab = {
  key: 'shared' | 'durable' | 'surfaces' | 'governance'; // also picks the CSS background colour
  label: string;
  title: string;
  body: string;
  pattern: string; // background pattern behind the screenshot
  image: string;
  alt: string;
  video?: string; // only "Open surfaces" has one
};

export const PLATFORM_TABS: PlatformTab[] = [
  {
    key: 'shared',
    label: 'Shared data',
    title: 'Data that fits your business, not the other way around.',
    body: 'Chat with an agent to configure your data to reflect your business. Then, put your agents to work inside the same data, logic, and workflows as the rest of your team.',
    pattern: '/platform/tab-1-pattern.webp',
    image: '/platform/tab-1.webp',
    alt: 'Natural-language filter over a Global Campaign Tracker table on a magenta patterned background',
  },
  {
    key: 'durable',
    label: 'Durable workflows',
    title: 'One place for humans and agents to collaborate and build.',
    body: 'Progress persists in a shared system. Build a workflow once and the whole team inherits it — each person and agent picking up where the last left off. Automations and agents keep running in one place, long after any single session closes.',
    pattern: '/platform/tab-2-pattern.webp',
    image: '/platform/tab-2.webp',
    alt: '',
  },
  {
    key: 'surfaces',
    label: 'Open surfaces',
    title: 'Work with the same data, anywhere.',
    body: 'Whether it’s Slack, Claude, Salesforce, or your CMS, every surface is a two-way door to the data living in Airtable. Anyone on your team can access the latest from the tool they already have open.',
    pattern: '/platform/tab-3-pattern.svg',
    image: '/platform/tab-3.webp',
    alt: '',
    video: '/platform/tab-3-video.mp4',
  },
  {
    key: 'governance',
    label: 'Governance',
    title: 'A platform proven for the enterprise, not retrofitted for the moment.',
    body: 'Whatever comes next, you need a mature platform that’s scalable, governed, secure. In Airtable, every action — human or agent — runs inside your permissions and audit log. That\'s what turns fast-moving work into something you can trust.',
    pattern: '/platform/tab-4-pattern.svg',
    image: '/platform/tab-4.webp',
    alt: '',
  },
];

// "Plan in Claude": 4 vertical strips of 6 app icons (files in /public/platform/integrations).
// Strips 1 and 3 scroll up, 2 and 4 scroll down (the CSS alternates them).
export const INTEGRATION_STRIPS: string[][] = [
  ['01.svg', '02.svg', '03.svg', '04.svg', '05.svg', '06.svg'],
  ['07.svg', '08.svg', '09.svg', '10.svg', '11.png', '12.svg'],
  ['13.svg', '14.svg', '15.svg', '16.svg', '17.svg', '18.svg'],
  ['19.png', '20.svg', '21.svg', '22.svg', '23.svg', '24.svg'],
];

export type BentoCard = { title: string; body: string; image: string };

export const BENTO_CARDS: BentoCard[] = [
  { title: 'Omni', body: 'Describe what you need in plain language and build it.', image: '/platform/bento-omni.webp' },
  { title: 'Field Agents', body: 'Run AI across all of your records.', image: '/platform/bento-field-agents.webp' },
  { title: 'HyperDB', body: 'Work from one trusted source at 100M-record scale.', image: '/platform/bento-hyperdb.webp' },
  { title: 'App library', body: 'Package and share high-impact apps across the org, core structure locked.', image: '/platform/bento-app-library.webp' },
];

export type StartCard = { eyebrow: string; color: 'pink' | 'yellow' | 'blue'; title: string; image: string; alt: string };

export const START_CARDS: StartCard[] = [
  {
    eyebrow: 'Quick Read',
    color: 'pink',
    title: 'The 12x leap: What separates AI adopters from AI operators',
    image: '/platform/start-12x-leap.webp',
    alt: 'Cover for The 12x Leap quick read',
  },
  {
    eyebrow: 'Airtable Templates',
    color: 'yellow',
    title: 'Ready-to-use apps that are fully customizable',
    image: '/platform/start-templates.webp',
    alt: 'Collage of Airtable template app screens',
  },
  {
    eyebrow: 'Webinar',
    color: 'blue',
    title: 'The Next Era of Work: From Automation to Orchestration',
    image: '/platform/start-webinar.webp',
    alt: 'Airtable interface from the Next Era of Work webinar',
  },
];