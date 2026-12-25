export type RouteKey = 'home' | 'store' | 'pricing' | 'console' | 'docs' | 'legal';

export interface Actor {
  id: string;
  name: string;
  slug: string;
  developer: string;
  devInitials: string;
  accent: string;
  description: string;
  users: string;
  usersNum: number;
  rating: number;
  reviews: number;
  category: string;
  industry: string;
  domain: string;
  output: string;
  actorType: string[];
  pricingModel: 'Pay per event' | 'Pay per usage' | 'Event + usage' | 'Open source';
  priceLabel: string;
  costPer1k: number;
  successRate: number;
  medianRuntime: string;
  mcpReady: boolean;
  x402Payable: boolean;
  featured?: boolean;
  risingStar?: boolean;
  sampleInput: Record<string, unknown>;
  sampleOutput: Record<string, unknown>[];
}

export const ACTORS: Actor[] = [
  {
    id: 'tiktok-scraper',
    name: 'TikTok Public Metadata',
    slug: 'clockworks/tiktok-scraper',
    developer: 'Crawlix Public Sources',
    devInitials: 'CX',
    accent: '#ec4899',
    description: 'Read real public TikTok oEmbed metadata. A labeled, free Reader relay retrieves the official JSON if the direct connection fails; no media is downloaded.',
    users: '548K',
    usersNum: 548000,
    rating: 4.7,
    reviews: 615,
    category: 'Collect & distribute content',
    industry: 'Media & Entertainment',
    domain: 'tiktok.com',
    output: 'JSON / CSV',
    actorType: ['AI tools', 'MCP server', 'Automation'],
    pricingModel: 'Pay per event',
    priceLabel: 'Free public source',
    costPer1k: 0,
    successRate: 99.3,
    medianRuntime: '14s',
    mcpReady: true,
    x402Payable: true,
    featured: true,
    sampleInput: { directUrls: ['https://www.tiktok.com/@scout2015'], maxResults: 5 },
    sampleOutput: [
      { id: '7492018291', author: '@dev_pulse', plays: 184200, likes: 12490, caption: 'Building autonomous MCP agents in 60 seconds' },
      { id: '7492019442', author: '@dataforge', plays: 92400, likes: 6310, caption: 'Crawlix pipeline demo: Maps to CRM' },
      { id: '7492020115', author: '@cloudnative', plays: 61800, likes: 4120, caption: 'Crawlee vs Playwright benchmarks 2026' }
    ]
  },
  {
    id: 'google-maps-scraper',
    name: 'Public Places (OpenStreetMap)',
    slug: 'compass/crawler-google-places',
    developer: 'Crawlix Public Sources',
    devInitials: 'CX',
    accent: '#22c55e',
    description: 'Search real OpenStreetMap places by keyword and location. Returns names, addresses and coordinates, plus contact tags when available.',
    users: '751K',
    usersNum: 751000,
    rating: 4.8,
    reviews: 1240,
    category: 'Generate leads',
    industry: 'Sales & Marketing',
    domain: 'google.com/maps',
    output: 'JSON / Excel',
    actorType: ['AI tools', 'MCP server', 'Agent'],
    pricingModel: 'Pay per event',
    priceLabel: 'Free public source',
    costPer1k: 0,
    successRate: 99.7,
    medianRuntime: '19s',
    mcpReady: true,
    x402Payable: true,
    featured: true,
    sampleInput: { searchStringsArray: ['coffee roasters'], locationQuery: 'Austin, TX', maxCrawledPlacesPerSearch: 10 },
    sampleOutput: [
      { title: 'Houndstooth Coffee', rating: 4.7, reviews: 1420, phone: '+1 512-394-6051', website: 'houndstoothcoffee.com', city: 'Austin' },
      { title: 'Fleet Coffee', rating: 4.8, reviews: 865, phone: '+1 512-524-0392', website: 'fleetcoffee.com', city: 'Austin' },
      { title: 'Cuvee Coffee Bar', rating: 4.6, reviews: 2110, phone: '+1 512-583-0663', website: 'cuveecoffee.com', city: 'Austin' }
    ]
  },
  {
    id: 'instagram-scraper',
    name: 'Instagram Public Metadata',
    slug: 'crawlix/instagram-scraper',
    developer: 'Crawlix Public Sources',
    devInitials: 'CX',
    accent: '#f97316',
    description: 'Read metadata exposed by a public Instagram URL without login. Access restrictions return an explicit error; posts and private content are not fabricated.',
    users: '620K',
    usersNum: 620000,
    rating: 4.7,
    reviews: 892,
    category: 'Brand monitoring',
    industry: 'Media & Entertainment',
    domain: 'instagram.com',
    output: 'JSON / CSV',
    actorType: ['AI tools', 'MCP server', 'Automation'],
    pricingModel: 'Pay per event',
    priceLabel: 'Free public source',
    costPer1k: 0,
    successRate: 98.9,
    medianRuntime: '12s',
    mcpReady: true,
    x402Payable: true,
    featured: true,
    sampleInput: { directUrls: ['https://www.instagram.com/instagram/'] },
    sampleOutput: [
      { shortCode: 'DEx82aLkP1', likes: 3420, comments: 118, type: 'Reel', caption: 'Zero-cold-start Standby Actors are live' },
      { shortCode: 'DEw91mPqR8', likes: 2190, comments: 64, type: 'Carousel', caption: '5 MCP tools every founder should connect' }
    ]
  },
  {
    id: 'website-content-crawler',
    name: 'Website Content Crawler',
    slug: 'crawlix/website-content-crawler',
    developer: 'Crawlix Public Sources',
    devInitials: 'CX',
    accent: '#3b82f6',
    description: 'Crawl public HTML pages into Markdown, text, links and metadata. Same-site traversal is bounded at 20 pages per run.',
    users: '389K',
    usersNum: 389000,
    rating: 4.9,
    reviews: 512,
    category: 'Developer tools',
    industry: 'Technology',
    domain: 'any',
    output: 'Markdown / JSON',
    actorType: ['AI tools', 'Open source', 'MCP server', 'Agent'],
    pricingModel: 'Pay per usage',
    priceLabel: 'Free public source',
    costPer1k: 0,
    successRate: 99.8,
    medianRuntime: '22s',
    mcpReady: true,
    x402Payable: true,
    featured: true,
    sampleInput: { startUrls: [{ url: 'https://example.com' }], maxCrawlPages: 1, outputFormats: ['markdown'] },
    sampleOutput: [
      { url: 'https://example.com/platform/actors', title: 'Actors | Crawlix Docs', tokens: 1420, status: 200 },
      { url: 'https://example.com/platform/storage', title: 'Storage | Crawlix Docs', tokens: 1180, status: 200 }
    ]
  },
  {
    id: 'ecommerce-scraping-tool',
    name: 'Public Product Extractor',
    slug: 'crawlix/e-commerce-scraping-tool',
    developer: 'Crawlix Public Sources',
    devInitials: 'CX',
    accent: '#a855f7',
    description: 'Extract Product JSON-LD, public price metadata and supported product-page HTML from supplied URLs.',
    users: '245K',
    usersNum: 245000,
    rating: 4.6,
    reviews: 344,
    category: 'Track products & prices',
    industry: 'Retail & E-commerce',
    domain: 'amazon.com',
    output: 'JSON / CSV',
    actorType: ['Automation', 'Integration', 'MCP server'],
    pricingModel: 'Event + usage',
    priceLabel: 'Free public source',
    costPer1k: 0,
    successRate: 99.1,
    medianRuntime: '16s',
    mcpReady: true,
    x402Payable: true,
    featured: true,
    sampleInput: { listingUrls: ['https://books.toscrape.com/catalogue/a-light-in-the-attic_1000/index.html'], maxItems: 5 },
    sampleOutput: [
      { title: 'Sony WH-1000XM5 Wireless Headphones', price: 298.0, currency: 'USD', rating: 4.6, inStock: true },
      { title: 'Bose QuietComfort Ultra', price: 379.0, currency: 'USD', rating: 4.5, inStock: true }
    ]
  },
  {
    id: 'facebook-posts-scraper',
    name: 'Facebook Public Metadata',
    slug: 'crawlix/facebook-posts-scraper',
    developer: 'Crawlix Public Sources',
    devInitials: 'CX',
    accent: '#0ea5e9',
    description: 'Read public Facebook page metadata when accessible without login. This does not extract private or login-gated posts.',
    users: '198K',
    usersNum: 198000,
    rating: 4.5,
    reviews: 287,
    category: 'Research markets & competitors',
    industry: 'Media & Entertainment',
    domain: 'facebook.com',
    output: 'JSON / CSV',
    actorType: ['Automation', 'MCP server'],
    pricingModel: 'Pay per event',
    priceLabel: 'Free public source',
    costPer1k: 0,
    successRate: 98.4,
    medianRuntime: '18s',
    mcpReady: true,
    x402Payable: true,
    featured: true,
    sampleInput: { startUrls: [{ url: 'https://www.facebook.com/Crawlixtech' }], resultsLimit: 30 },
    sampleOutput: [
      { postId: 'fb_98412', reactions: 412, comments: 28, shares: 54, text: 'Introducing Crawlix MCP Server v2' },
      { postId: 'fb_98301', reactions: 289, comments: 19, shares: 31, text: 'How teams scale RAG pipelines cleanly' }
    ]
  },
  {
    id: 'rag-web-browser',
    name: 'RAG Web Browser',
    slug: 'crawlix/rag-web-browser',
    developer: 'Crawlix Public Sources',
    devInitials: 'CX',
    accent: '#14b8a6',
    description: 'Search public sources and fetch result pages into text and Markdown, with source provenance and explicit per-page errors.',
    users: '164K',
    usersNum: 164000,
    rating: 4.9,
    reviews: 215,
    category: 'Developer tools',
    industry: 'Technology',
    domain: 'any',
    output: 'Markdown / JSON',
    actorType: ['AI tools', 'MCP server', 'Agent'],
    pricingModel: 'Pay per usage',
    priceLabel: 'Free public source',
    costPer1k: 0,
    successRate: 99.6,
    medianRuntime: '4.2s',
    mcpReady: true,
    x402Payable: true,
    risingStar: true,
    sampleInput: { query: 'best TypeScript web scraping frameworks 2026', maxResults: 5 },
    sampleOutput: [
      { rank: 1, title: 'Crawlee v4 Documentation', url: 'https://crawlee.dev', snippet: 'Modern browser and HTTP crawling...' },
      { rank: 2, title: 'Playwright Best Practices', url: 'https://playwright.dev', snippet: 'Reliable end-to-end automation...' }
    ]
  },
  {
    id: 'google-search-scraper',
    name: 'Public Web Search',
    slug: 'crawlix/google-search-scraper',
    developer: 'Crawlix Public Sources',
    devInitials: 'CX',
    accent: '#eab308',
    description: 'Search free public Bing RSS with explicitly labeled Hacker News/Wikipedia fallback results. Each record identifies its source.',
    users: '412K',
    usersNum: 412000,
    rating: 4.8,
    reviews: 590,
    category: 'Analyze SEO & marketing',
    industry: 'Sales & Marketing',
    domain: 'google.com',
    output: 'JSON / CSV',
    actorType: ['AI tools', 'MCP server', 'Automation'],
    pricingModel: 'Pay per event',
    priceLabel: 'Free public source',
    costPer1k: 0,
    successRate: 99.5,
    medianRuntime: '6.8s',
    mcpReady: true,
    x402Payable: true,
    sampleInput: { queries: 'enterprise ai agents pricing', maxPagesPerQuery: 3, countryCode: 'us' },
    sampleOutput: [
      { position: 1, title: 'Enterprise AI Agent Guide 2026', url: 'https://example.com/ai-agents', type: 'organic' },
      { position: 2, title: 'Crawlix MCP Server for Teams', url: 'https://Crawlix.com/mcp', type: 'organic' }
    ]
  },
  {
    id: 'linkedin-lead-enricher',
    name: 'Public Company Contacts',
    slug: 'Crawlix-labs/ai-lead-enricher',
    developer: 'Crawlix Public Sources',
    devInitials: 'CX',
    accent: '#6366f1',
    description: 'Visit supplied company websites and their contact page to return published contact details and descriptions. No inferred emails or private enrichment.',
    users: '89K',
    usersNum: 89000,
    rating: 4.9,
    reviews: 128,
    category: 'Generate leads',
    industry: 'Sales & Marketing',
    domain: 'any',
    output: 'JSON / CSV',
    actorType: ['AI tools', 'Agent', 'MCP server'],
    pricingModel: 'Pay per event',
    priceLabel: 'Free public source',
    costPer1k: 0,
    successRate: 99.1,
    medianRuntime: '9.4s',
    mcpReady: true,
    x402Payable: true,
    risingStar: true,
    sampleInput: { domains: ['brandmintai.io'] },
    sampleOutput: [
      { domain: 'intercom.com', email: 'sales@intercom.com', techStack: 'React, AWS, Segment', employees: '1,000+' },
      { domain: 'opentable.com', email: 'partners@opentable.com', techStack: 'Next.js, Cloudflare', employees: '1,500+' }
    ]
  },
  {
    id: 'youtube-scraper',
    name: 'YouTube Video & Channel Metadata',
    slug: 'streamers/youtube-scraper',
    developer: 'Crawlix Public Sources',
    devInitials: 'CX',
    accent: '#ef4444',
    description: 'Read public video metadata through oEmbed and channel listings through RSS, with a verified public channel-page fallback. No media or transcripts.',
    users: '276K',
    usersNum: 276000,
    rating: 4.8,
    reviews: 403,
    category: 'Collect & distribute content',
    industry: 'Media & Entertainment',
    domain: 'youtube.com',
    output: 'JSON / Markdown',
    actorType: ['AI tools', 'MCP server', 'Automation'],
    pricingModel: 'Pay per event',
    priceLabel: 'Free public source',
    costPer1k: 0,
    successRate: 99.4,
    medianRuntime: '11s',
    mcpReady: true,
    x402Payable: true,
    sampleInput: { channelId: 'UC_x5XG1OV2P6uZZ5FSM9Ttw', maxResults: 5 },
    sampleOutput: [
      { videoId: 'dQw4w9WgXcQ', title: 'Building Tool-Using Agents', views: 94210, duration: '18:42' },
      { videoId: 'xKp2mN9vLqR', title: 'MCP Server Deep Dive', views: 61840, duration: '24:10' }
    ]
  },
  {
    id: 'sec-filings-agent',
    name: 'SEC Filing Metadata',
    slug: 'quantcore/sec-filings-agent',
    developer: 'Crawlix Public Sources',
    devInitials: 'CX',
    accent: '#10b981',
    description: 'Fetch live SEC EDGAR filing metadata for supplied CIKs or tickers, including form, filing date and document URL.',
    users: '41K',
    usersNum: 41000,
    rating: 4.8,
    reviews: 76,
    category: 'Research markets & competitors',
    industry: 'Finance',
    domain: 'sec.gov',
    output: 'JSON / Parquet',
    actorType: ['AI tools', 'Agent', 'MCP server'],
    pricingModel: 'Pay per event',
    priceLabel: 'Free public source',
    costPer1k: 0,
    successRate: 99.9,
    medianRuntime: '7.5s',
    mcpReady: true,
    x402Payable: true,
    risingStar: true,
    sampleInput: { ciks: ['0000320193'], forms: ['10-K', '8-K'], maxResults: 5 },
    sampleOutput: [
      { ticker: 'NVDA', form: '10-Q', filedAt: '2026-11-21', sentiment: 0.84, summary: 'Data center revenue beat consensus' },
      { ticker: 'MSFT', form: '8-K', filedAt: '2026-11-18', sentiment: 0.72, summary: 'Updated cloud AI capacity guidance' }
    ]
  },
  {
    id: 'crawlee-open-starter',
    name: 'Public HTTP Crawler',
    slug: 'crawlix/crawlee-stealth-starter',
    developer: 'Crawlix Public Sources',
    devInitials: 'CX',
    accent: '#38bdf8',
    description: 'Crawl up to 20 public same-site HTML pages over HTTP and save actual text, headings, links and metadata.',
    users: '132K',
    usersNum: 132000,
    rating: 4.9,
    reviews: 194,
    category: 'Developer tools',
    industry: 'Technology',
    domain: 'any',
    output: 'JSON / CSV',
    actorType: ['Open source', 'Automation'],
    pricingModel: 'Open source',
    priceLabel: 'Free public source',
    costPer1k: 0,
    successRate: 99.6,
    medianRuntime: '8.1s',
    mcpReady: true,
    x402Payable: false,
    sampleInput: { startUrls: ['https://crawlee.dev'], maxRequestsPerCrawl: 3 },
    sampleOutput: [
      { url: 'https://crawlee.dev/docs', title: 'Crawlee Docs', crawlTimeMs: 412 },
      { url: 'https://crawlee.dev/api', title: 'API Reference', crawlTimeMs: 368 }
    ]
  }
];

export const STORE_CATEGORIES = [
  'All',
  'Generate leads',
  'Developer tools',
  'Research markets & competitors',
  'Collect & distribute content',
  'Brand monitoring',
  'Analyze SEO & marketing',
  'Track products & prices'
];

export interface McpClientConfig {
  id: string;
  label: string;
  cta: string;
  secondaryCta?: string;
  configTitle: string;
  snippet: string;
  note: string;
}

export const MCP_CLIENTS: McpClientConfig[] = [
  {
    id: 'claude', label: 'Claude', cta: 'Open local MCP setup',
    configTitle: 'Local HTTP MCP endpoint',
    snippet: `Name: Crawlix
URL: https://mcp.crawlix.dev
Transport: HTTP JSON-RPC 2.0
Authentication: No remote OAuth in this local build`,
    note: 'Use a client that can reach this computer. Cloud-hosted clients cannot access your localhost directly.'
  },
  {
    id: 'claude-code', label: 'Claude Code CLI', cta: 'Copy CLI example',
    configTitle: 'Local CLI connection example',
    snippet: 'claude mcp add Crawlix --transport http https://mcp.crawlix.dev',
    note: 'Run on this computer while the API is running. Client installation and connection are not automatically performed.'
  },
  {
    id: 'codex', label: 'Codex', cta: 'Copy config example', configTitle: '~/.codex/config.toml example',
    snippet: `[mcp_servers.Crawlix]
url = "https://mcp.crawlix.dev"`,
    note: 'Example for a local HTTP-compatible client. Tools: list-public-providers, run-public-actor, website-content-crawler, import-public-data and list-datasets.'
  },
  {
    id: 'grok', label: 'Grok', cta: 'View local setup', configTitle: 'Endpoint and available tools',
    snippet: `Endpoint: https://mcp.crawlix.dev
Transport: HTTP JSON-RPC 2.0
Tools: list-public-providers, run-public-actor, website-content-crawler, import-public-data, list-datasets`,
    note: 'No native Grok integration is installed. Remote clients require a reachable deployment; localhost is not publicly accessible.'
  },
  {
    id: 'cursor', label: 'Build (Cursor)', cta: 'Copy config example', configTitle: '.cursor/mcp.json example',
    snippet: `{ "mcpServers": { "Crawlix": { "url": "https://mcp.crawlix.dev" } } }`,
    note: 'Configure a local HTTP-compatible client manually. This button does not install or authorize Cursor.'
  },
  {
    id: 'chatgpt', label: 'ChatGPT', cta: 'View local setup', configTitle: 'Remote connection requirements',
    snippet: `Local endpoint: https://mcp.crawlix.dev
Tools: list-public-providers, run-public-actor, website-content-crawler, import-public-data, list-datasets
Remote OAuth: Not implemented`,
    note: 'No ChatGPT connector is installed. Cloud connectors cannot reach localhost; a reachable deployment and appropriate access controls are required.'
  },
  {
    id: 'other', label: 'Other', cta: 'View local MCP docs', configTitle: 'JSON-RPC discovery request',
    snippet: `curl -X POST https://mcp.crawlix.dev -H "Content-Type: application/json" -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`,
    note: 'The local JSON-RPC endpoint is tested. Individual third-party client connections are not verified.'
  }
];

export const DEV_PLATFORM_TABS = [
  {
    id: 'oss',
    label: 'Open-source tools',
    heading: 'We love open source',
    body: 'Build scrapers with Crawlee — our MIT-licensed crawling library with 26,831+ GitHub stars. Switch between headless browsers and lightning-fast HTTP in one line.',
    badge: 'crawlix/crawlee · ★ 26,831',
    jsCode: `import { PlaywrightCrawler, Dataset } from 'crawlee';

const crawler = new PlaywrightCrawler({
  async requestHandler({ page, enqueueLinks }) {
    const title = await page.title();
    await Dataset.pushData({ url: page.url(), title });
    await enqueueLinks();
  },
});

await crawler.run(['https://crawlee.dev']);`,
    pyCode: `import asyncio
from crawlee.crawlers import PlaywrightCrawler

async def main():
    crawler = PlaywrightCrawler()

    @crawler.router.default_handler
    async def handle(ctx):
        title = await ctx.page.title()
        await ctx.push_data({'url': ctx.request.url, 'title': title})
        await ctx.enqueue_links()

    await crawler.run(['https://crawlee.dev'])

asyncio.run(main())`
  },
  {
    id: 'proxies',
    label: 'Proxies',
    heading: 'Proxies are baked in',
    body: 'Rotate across datacenter, residential, and Google SERP IP pools in 195+ countries with automatic session stickiness and zero config overhead.',
    badge: '99.2% avg success rate',
    jsCode: `const proxyConfig = await Actor.createProxyConfiguration({
  groups: ['RESIDENTIAL'],
  countryCode: 'US',
});`,
    pyCode: `proxy_config = await Actor.create_proxy_configuration(
    groups=['RESIDENTIAL'],
    country_code='US',
)`
  },
  {
    id: 'unblocking',
    label: 'Unblocking',
    heading: 'Never get blocked',
    body: 'Automatic TLS fingerprint emulation, human-like browser signatures, smart header rotation, and instant retry routing keep every run green.',
    badge: 'Adaptive Anti-Block v2',
    jsCode: `const crawler = new PlaywrightCrawler({
  useSessionPool: true,
  sessionPoolOptions: { maxPoolSize: 50 },
  browserPoolOptions: { useFingerprints: true },
});`,
    pyCode: `crawler = PlaywrightCrawler(
    use_session_pool=True,
    concurrency_settings=ConcurrencySettings(max_concurrency=20),
)`
  },
  {
    id: 'deploy',
    label: 'Cloud deployment',
    heading: 'Scale as you go',
    body: 'Deploy from GitHub, CLI, or our in-browser IDE. Auto-scale from 1 to 256 concurrent runs with up to 512 GB RAM and zero-cold-start Standby mode.',
    badge: 'Standby HTTP Mode',
    jsCode: `npx Crawlix init my-actor
cd my-actor
npx Crawlix push --version 2.0`,
    pyCode: `Crawlix create my-py-actor --template python-playwright
cd my-py-actor
Crawlix push --version 2.0`
  },
  {
    id: 'monitoring',
    label: 'Monitoring',
    heading: 'Know when it breaks',
    body: 'Real-time schema drift alerts, error anomaly detection, latency histograms, and auto-triggered Slack/PagerDuty webhooks protect production pipelines.',
    badge: 'AI Drift Detection',
    jsCode: `await Actor.setStatusMessage('Processed 12,485 items (0.1% err)');
// Automatic alert rule triggers if schema mismatch > 2%`,
    pyCode: `await Actor.set_status_message('Processed 12,485 items (0.1% err)')
# Automatic alert rule triggers if schema mismatch > 2%`
  },
  {
    id: 'data',
    label: 'Data processing',
    heading: 'Store and export data',
    body: 'Append-only Datasets, Key-Value Stores, and Request Queues included with every run. Preview inline or export to JSON, CSV, Excel, Parquet, or XML.',
    badge: '12,485 items ready',
    jsCode: `const items = await client.dataset('amazon-products').listItems();
console.log(\`Exported \${items.items.length} structured records\`);`,
    pyCode: `items = client.dataset('amazon-products').list_items().items
print(f'Exported {len(items)} structured records')`
  }
];

export interface PricingPlan {
  id: string;
  name: string;
  monthly: number | null;
  annual: number | null;
  includedUsage: string;
  payg: string;
  cuPrice: string;
  maxRam: string;
  maxConcurrent: string;
  datacenterProxies: string;
  residentialProxies: string;
  serpProxies: string;
  unblocker: string;
  storeDiscount: string;
  support: string;
  recommended?: boolean;
  cta: string;
}

export const PRICING_PLANS: PricingPlan[] = [
  {
    id: 'free',
    name: 'Free',
    monthly: 0,
    annual: 0,
    includedUsage: '$5/mo (renews monthly)',
    payg: 'No',
    cuPrice: '$0.20 / CU',
    maxRam: '16 GB',
    maxConcurrent: '5',
    datacenterProxies: '5 IPs included',
    residentialProxies: '$8.00 / GB',
    serpProxies: '$2.50 / 1k',
    unblocker: '$0.15 / 1k',
    storeDiscount: 'Standard Store prices',
    support: 'Community',
    cta: 'Start free'
  },
  {
    id: 'starter',
    name: 'Starter',
    monthly: 19,
    annual: 17,
    includedUsage: '$19/mo prepaid usage',
    payg: 'Yes',
    cuPrice: '$0.20 / CU',
    maxRam: '64 GB',
    maxConcurrent: '32',
    datacenterProxies: '30 IPs, then $1/IP',
    residentialProxies: '$8.00 / GB',
    serpProxies: '$2.50 / 1k',
    unblocker: '$0.15 / 1k',
    storeDiscount: 'Store discounts',
    support: 'Chat',
    cta: 'Choose plan'
  },
  {
    id: 'scale',
    name: 'Scale',
    monthly: 199,
    annual: 179,
    includedUsage: '$199/mo prepaid usage',
    payg: 'Yes',
    cuPrice: '$0.16 / CU',
    maxRam: '256 GB',
    maxConcurrent: '128',
    datacenterProxies: '200 IPs, then $0.8/IP',
    residentialProxies: '$7.50 / GB',
    serpProxies: '$2.00 / 1k',
    unblocker: '$0.13 / 1k',
    storeDiscount: 'Larger Store discounts',
    support: 'Priority chat',
    recommended: true,
    cta: 'Choose plan'
  },
  {
    id: 'business',
    name: 'Business',
    monthly: 999,
    annual: 899,
    includedUsage: '$999/mo prepaid usage',
    payg: 'Yes',
    cuPrice: '$0.13 / CU',
    maxRam: '512 GB',
    maxConcurrent: '256',
    datacenterProxies: '500 IPs, then $0.6/IP',
    residentialProxies: '$7.00 / GB',
    serpProxies: '$1.70 / 1k',
    unblocker: '$0.10 / 1k',
    storeDiscount: 'Largest Store discounts',
    support: 'Account manager',
    cta: 'Choose plan'
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    monthly: null,
    annual: null,
    includedUsage: 'Unlimited custom volume',
    payg: 'Custom',
    cuPrice: 'Custom',
    maxRam: 'Custom',
    maxConcurrent: 'Custom',
    datacenterProxies: 'Custom',
    residentialProxies: 'Custom',
    serpProxies: 'Custom',
    unblocker: 'Custom',
    storeDiscount: 'Custom',
    support: 'Dedicated SLA + SSO',
    cta: 'Contact sales'
  }
];

export const PRICING_FAQS = [
  {
    q: 'How does prepaid platform usage work?',
    a: 'Your monthly plan fee converts 1:1 into platform usage credits. Compute units, proxy traffic, storage operations, and paid Store Actors all draw down from this balance.'
  },
  {
    q: 'What is the difference between Pay per event and Pay per usage?',
    a: 'Pay per event charges a transparent fixed price for outcomes (e.g., $1.80 per 1,000 Google Maps places). Pay per usage charges for underlying Compute Units (RAM × runtime) and proxy bandwidth.'
  },
  {
    q: 'How can AI agents pay with x402 or MPP?',
    a: 'Autonomous agents can attach an x402 payment header or MPP wallet token directly to Actor API/MCP requests with configurable per-run and daily spending caps.'
  },
  {
    q: 'Can I cap my monthly overage spend?',
    a: 'Yes. Every paid tier includes a hard monthly safety limit that pauses new runs automatically before exceeding your budget.'
  },
  {
    q: 'What is included in the Creator Plan?',
    a: 'New developers building public Actors or AI agent tools receive $500 in free platform credits valid for 6 months with zero upfront infrastructure cost.'
  }
];

export interface ConsoleRun {
  id: string;
  actorName: string;
  actorSlug: string;
  status: 'SUCCEEDED' | 'RUNNING' | 'ABORTED' | 'FAILED';
  startedAt: string;
  duration: string;
  items: number;
  cost: string;
  cu: number;
  ram: string;
  logs: string[];
}

export const INITIAL_RUNS: ConsoleRun[] = [
  {
    id: 'run_8xK2pQ9a',
    actorName: 'Google Maps Scraper',
    actorSlug: 'compass/crawler-google-places',
    status: 'SUCCEEDED',
    startedAt: '2 mins ago',
    duration: '18.4s',
    items: 248,
    cost: '$0.45',
    cu: 0.12,
    ram: '2 GB',
    logs: [
      '[INFO] Actor started (container 2048 MB, Standby warm)',
      '[INFO] Acquired US Residential proxy session #8821',
      '[INFO] Crawling query "coffee roasters" in Austin, TX',
      '[INFO] Extracted 248 places (deduplicated 12)',
      '[SUCCESS] Pushed 248 records to dataset ds_austin_coffee'
    ]
  },
  {
    id: 'run_3mL9vR4c',
    actorName: 'Website Content Crawler',
    actorSlug: 'crawlix/website-content-crawler',
    status: 'RUNNING',
    startedAt: '14 secs ago',
    duration: '14.2s',
    items: 86,
    cost: '$0.08',
    cu: 0.04,
    ram: '4 GB',
    logs: [
      '[INFO] Actor started (container 4096 MB)',
      '[INFO] Request queue seeded: 142 URLs',
      '[INFO] Converted 86 pages to clean Markdown chunks',
      '[INFO] Streaming embeddings hook to webhook...'
    ]
  },
  {
    id: 'run_9wZ1nB6d',
    actorName: 'AI Contact & Lead Enricher',
    actorSlug: 'Crawlix-labs/ai-lead-enricher',
    status: 'SUCCEEDED',
    startedAt: '19 mins ago',
    duration: '9.1s',
    items: 120,
    cost: '$0.48',
    cu: 0.09,
    ram: '1 GB',
    logs: [
      '[INFO] Received 120 domains from upstream pipeline node',
      '[INFO] Verified 114 executive email patterns (95.0%)',
      '[SUCCESS] Dispatched webhook to Slack #outbound-leads'
    ]
  }
];
