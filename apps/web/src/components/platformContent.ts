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