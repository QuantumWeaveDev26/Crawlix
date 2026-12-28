export type RouteKey = 'home' | 'store' | 'pricing' | 'console' | 'docs' | 'legal';
export interface Actor {
 id: string; name: string; slug: string; developer: string; devInitials: string; accent: string; description: string;
 category: string; industry: string; domain: string; output: string; actorType: string[];
 pricingModel: 'Free public source'; priceLabel: string; costPer1k: number; mcpReady: boolean; featured?: boolean;
 defaultInput: Record<string, unknown>;
}
export interface McpClientConfig { id: string; label: string; cta: string; secondaryCta?: string; configTitle: string; snippet: string; note: string; }
export interface ConsoleRun { id: string; actorName: string; actorSlug: string; status: 'SUCCEEDED' | 'RUNNING' | 'ABORTED' | 'FAILED'; startedAt: string; duration: string; items: number; cost: string; cu: number; ram: string; logs: string[]; }

export const ACTORS: Actor[] = [
  {
    "id": "tiktok-scraper",
    "name": "TikTok Public Metadata",
    "slug": "crawlix/tiktok-scraper",
    "developer": "Crawlix Public Sources",
    "devInitials": "CX",
    "accent": "#ec4899",
    "description": "Read real public TikTok oEmbed metadata. A labeled, free Reader relay retrieves the official JSON if the direct connection fails; no media is downloaded.",
    "category": "Collect & distribute content",
    "industry": "Media & Entertainment",
    "domain": "tiktok.com",
    "output": "JSON / CSV",
    "actorType": [
      "Public data",
      "MCP server"
    ],
    "pricingModel": "Free public source",
    "priceLabel": "Free public source",
    "costPer1k": 0,
    "mcpReady": true,
    "featured": true,
    "defaultInput": {
      "directUrls": [
        "https://www.tiktok.com/@scout2015"
      ],
      "maxResults": 5
    }
  },
  {
    "id": "google-maps-scraper",
    "name": "Public Places (OpenStreetMap)",
    "slug": "crawlix/google-maps-scraper",
    "developer": "Crawlix Public Sources",
    "devInitials": "CX",
    "accent": "#22c55e",
    "description": "Search real OpenStreetMap places by keyword and location. Returns names, addresses and coordinates, plus contact tags when available.",
    "category": "Generate leads",
    "industry": "Sales & Marketing",
    "domain": "google.com/maps",
    "output": "JSON / CSV",
    "actorType": [
      "Public data",
      "MCP server"
    ],
    "pricingModel": "Free public source",
    "priceLabel": "Free public source",
    "costPer1k": 0,
    "mcpReady": true,
    "featured": true,
    "defaultInput": {
      "searchStringsArray": [
        "coffee roasters"
      ],
      "locationQuery": "Austin, TX",
      "maxCrawledPlacesPerSearch": 10
    }
  },
  {
    "id": "instagram-scraper",
    "name": "Instagram Public Metadata",
    "slug": "crawlix/instagram-scraper",
    "developer": "Crawlix Public Sources",
    "devInitials": "CX",
    "accent": "#f97316",
    "description": "Read metadata exposed by a public Instagram URL without login. Access restrictions return an explicit error; posts and private content are not fabricated.",
    "category": "Brand monitoring",
    "industry": "Media & Entertainment",
    "domain": "instagram.com",
    "output": "JSON / CSV",
    "actorType": [
      "Public data",
      "MCP server"
    ],
    "pricingModel": "Free public source",
    "priceLabel": "Free public source",
    "costPer1k": 0,
    "mcpReady": true,
    "featured": true,
    "defaultInput": {
      "directUrls": [
        "https://www.instagram.com/instagram/"
      ]
    }
  },
  {
    "id": "website-content-crawler",
    "name": "Website Content Crawler",
    "slug": "crawlix/website-content-crawler",
    "developer": "Crawlix Public Sources",
    "devInitials": "CX",
    "accent": "#3b82f6",
    "description": "Crawl public HTML pages into Markdown, text, links and metadata. Same-site traversal is bounded at 20 pages per run.",
    "category": "Developer tools",
    "industry": "Technology",
    "domain": "any",
    "output": "JSON / CSV",
    "actorType": [
      "Public data",
      "MCP server"
    ],
    "pricingModel": "Free public source",
    "priceLabel": "Free public source",
    "costPer1k": 0,
    "mcpReady": true,
    "featured": true,
    "defaultInput": {
      "startUrls": [
        {
          "url": "https://example.com"
        }
      ],
      "maxCrawlPages": 1,
      "outputFormats": [
        "markdown"
      ]
    }
  },
  {
    "id": "ecommerce-scraping-tool",
    "name": "Public Product Extractor",
    "slug": "crawlix/ecommerce-scraping-tool",
    "developer": "Crawlix Public Sources",
    "devInitials": "CX",
    "accent": "#a855f7",
    "description": "Extract Product JSON-LD, public price metadata and supported product-page HTML from supplied URLs.",
    "category": "Track products & prices",
    "industry": "Retail & E-commerce",
    "domain": "amazon.com",
    "output": "JSON / CSV",
    "actorType": [
      "Public data",
      "MCP server"
    ],
    "pricingModel": "Free public source",
    "priceLabel": "Free public source",
    "costPer1k": 0,
    "mcpReady": true,
    "featured": true,
    "defaultInput": {
      "listingUrls": [
        "https://books.toscrape.com/catalogue/a-light-in-the-attic_1000/index.html"
      ],
      "maxItems": 5
    }
  },
  {
    "id": "facebook-posts-scraper",
    "name": "Facebook Public Metadata",
    "slug": "crawlix/facebook-posts-scraper",
    "developer": "Crawlix Public Sources",
    "devInitials": "CX",
    "accent": "#0ea5e9",
    "description": "Read public Facebook page metadata when accessible without login. This does not extract private or login-gated posts.",
    "category": "Research markets & competitors",
    "industry": "Media & Entertainment",
    "domain": "facebook.com",
    "output": "JSON / CSV",
    "actorType": [
      "Public data",
      "MCP server"
    ],
    "pricingModel": "Free public source",
    "priceLabel": "Free public source",
    "costPer1k": 0,
    "mcpReady": true,
    "featured": true,
    "defaultInput": {
      "url": "https://www.facebook.com/Meta"
    }
  },
  {
    "id": "rag-web-browser",
    "name": "RAG Web Browser",
    "slug": "crawlix/rag-web-browser",
    "developer": "Crawlix Public Sources",
    "devInitials": "CX",
    "accent": "#14b8a6",
    "description": "Search public sources and fetch result pages into text and Markdown, with source provenance and explicit per-page errors.",
    "category": "Developer tools",
    "industry": "Technology",
    "domain": "any",
    "output": "JSON / CSV",
    "actorType": [
      "Public data",
      "MCP server"
    ],
    "pricingModel": "Free public source",
    "priceLabel": "Free public source",
    "costPer1k": 0,
    "mcpReady": true,
    "defaultInput": {
      "query": "best TypeScript web scraping frameworks 2026",
      "maxResults": 5
    }
  },
  {
    "id": "google-search-scraper",
    "name": "Public Web Search",
    "slug": "crawlix/google-search-scraper",
    "developer": "Crawlix Public Sources",
    "devInitials": "CX",
    "accent": "#eab308",
    "description": "Search free public Bing RSS with explicitly labeled Hacker News/Wikipedia fallback results. Each record identifies its source.",
    "category": "Analyze SEO & marketing",
    "industry": "Sales & Marketing",
    "domain": "google.com",
    "output": "JSON / CSV",
    "actorType": [
      "Public data",
      "MCP server"
    ],
    "pricingModel": "Free public source",
    "priceLabel": "Free public source",
    "costPer1k": 0,
    "mcpReady": true,
    "defaultInput": {
      "queries": "enterprise ai agents pricing",
      "maxPagesPerQuery": 3,
      "countryCode": "us"
    }
  },
  {
    "id": "linkedin-lead-enricher",
    "name": "Public Company Contacts",
    "slug": "crawlix/linkedin-lead-enricher",
    "developer": "Crawlix Public Sources",
    "devInitials": "CX",
    "accent": "#6366f1",
    "description": "Visit supplied company websites and their contact page to return published contact details and descriptions. No inferred emails or private enrichment.",
    "category": "Generate leads",
    "industry": "Sales & Marketing",
    "domain": "any",
    "output": "JSON / CSV",
    "actorType": [
      "Public data",
      "MCP server"
    ],
    "pricingModel": "Free public source",
    "priceLabel": "Free public source",
    "costPer1k": 0,
    "mcpReady": true,
    "defaultInput": {
      "domains": [
        "brandmintai.io"
      ]
    }
  },
  {
    "id": "youtube-scraper",
    "name": "YouTube Video & Channel Metadata",
    "slug": "crawlix/youtube-scraper",
    "developer": "Crawlix Public Sources",
    "devInitials": "CX",
    "accent": "#ef4444",
    "description": "Read public video metadata through oEmbed and channel listings through RSS, with a verified public channel-page fallback. No media or transcripts.",
    "category": "Collect & distribute content",
    "industry": "Media & Entertainment",
    "domain": "youtube.com",
    "output": "JSON / CSV",
    "actorType": [
      "Public data",
      "MCP server"
    ],
    "pricingModel": "Free public source",
    "priceLabel": "Free public source",
    "costPer1k": 0,
    "mcpReady": true,
    "defaultInput": {
      "channelId": "UC_x5XG1OV2P6uZZ5FSM9Ttw",
      "maxResults": 5
    }
  },
  {
    "id": "sec-filings-agent",
    "name": "SEC Filing Metadata",
    "slug": "crawlix/sec-filings-agent",
    "developer": "Crawlix Public Sources",
    "devInitials": "CX",
    "accent": "#10b981",
    "description": "Fetch live SEC EDGAR filing metadata for supplied CIKs or tickers, including form, filing date and document URL.",
    "category": "Research markets & competitors",
    "industry": "Finance",
    "domain": "sec.gov",
    "output": "JSON / CSV",
    "actorType": [
      "Public data",
      "MCP server"
    ],
    "pricingModel": "Free public source",
    "priceLabel": "Free public source",
    "costPer1k": 0,
    "mcpReady": true,
    "defaultInput": {
      "ciks": [
        "0000320193"
      ],
      "forms": [
        "10-K",
        "8-K"
      ],
      "maxResults": 5
    }
  },
  {
    "id": "crawlee-open-starter",
    "name": "Public HTTP Crawler",
    "slug": "crawlix/crawlee-open-starter",
    "developer": "Crawlix Public Sources",
    "devInitials": "CX",
    "accent": "#38bdf8",
    "description": "Crawl up to 20 public same-site HTML pages over HTTP and save actual text, headings, links and metadata.",
    "category": "Developer tools",
    "industry": "Technology",
    "domain": "any",
    "output": "JSON / CSV",
    "actorType": [
      "Public data",
      "MCP server"
    ],
    "pricingModel": "Free public source",
    "priceLabel": "Free public source",
    "costPer1k": 0,
    "mcpReady": true,
    "defaultInput": {
      "startUrls": [
        "https://crawlee.dev"
      ],
      "maxRequestsPerCrawl": 3
    }
  },
  {id:'browser-crawler',name:'Browser Page Extractor',slug:'crawlix/browser-crawler',developer:'Crawlix Public Sources',devInitials:'CX',accent:'#6366f1',description:'Render public JavaScript pages in Chromium. Wait for elements and extract real structured records with field selectors.',category:'Developer tools',industry:'Technology',domain:'public websites',output:'JSON / CSV',actorType:['Public data','MCP server'],pricingModel:'Free public source',priceLabel:'Free public source',costPer1k:0,mcpReady:true,defaultInput:{url:'https://quotes.toscrape.com/js/',waitForSelector:'.quote',recordSelector:'.quote',fields:[{name:'quote',selector:'.text',attribute:''},{name:'author',selector:'.author',attribute:''}],scrollPages:0,maxRecords:20}}
];

export const STORE_CATEGORIES = [
  "All",
  "Generate leads",
  "Developer tools",
  "Research markets & competitors",
  "Collect & distribute content",
  "Brand monitoring",
  "Analyze SEO & marketing",
  "Track products & prices"
];

export const MCP_CLIENTS: McpClientConfig[] = [
  {
    "id": "claude",
    "label": "Claude",
    "cta": "Open local MCP setup",
    "configTitle": "Local HTTP MCP endpoint",
    "snippet": "Name: Crawlix\nURL: https://mcp.crawlix.dev\nTransport: HTTP JSON-RPC 2.0\nAuthentication: No remote OAuth in this local build",
    "note": "Use a client that can reach this computer. Cloud-hosted clients cannot access your localhost directly."
  },
  {
    "id": "claude-code",
    "label": "Claude Code CLI",
    "cta": "Copy CLI example",
    "configTitle": "Local CLI connection example",
    "snippet": "claude mcp add Crawlix --transport http https://mcp.crawlix.dev",
    "note": "Run on this computer while the API is running. Client installation and connection are not automatically performed."
  },
  {
    "id": "codex",
    "label": "Codex",
    "cta": "Copy config example",
    "configTitle": "~/.codex/config.toml example",
    "snippet": "[mcp_servers.Crawlix]\nurl = \"https://mcp.crawlix.dev\"",
    "note": "Example for a local HTTP-compatible client. Tools: list-public-providers, run-public-actor, website-content-crawler, import-public-data and list-datasets."
  },
  {
    "id": "grok",
    "label": "Grok",
    "cta": "View local setup",
    "configTitle": "Endpoint and available tools",
    "snippet": "Endpoint: https://mcp.crawlix.dev\nTransport: HTTP JSON-RPC 2.0\nTools: list-public-providers, run-public-actor, website-content-crawler, import-public-data, list-datasets",
    "note": "No native Grok integration is installed. Remote clients require a reachable deployment; localhost is not publicly accessible."
  },
  {
    "id": "cursor",
    "label": "Build (Cursor)",
    "cta": "Copy config example",
    "configTitle": ".cursor/mcp.json example",
    "snippet": "{ \"mcpServers\": { \"Crawlix\": { \"url\": \"https://mcp.crawlix.dev\" } } }",
    "note": "Configure a local HTTP-compatible client manually. This button does not install or authorize Cursor."
  },
  {
    "id": "chatgpt",
    "label": "ChatGPT",
    "cta": "View local setup",
    "configTitle": "Remote connection requirements",
    "snippet": "Local endpoint: https://mcp.crawlix.dev\nTools: list-public-providers, run-public-actor, website-content-crawler, import-public-data, list-datasets\nRemote OAuth: Not implemented",
    "note": "No ChatGPT connector is installed. Cloud connectors cannot reach localhost; a reachable deployment and appropriate access controls are required."
  },
  {
    "id": "other",
    "label": "Other",
    "cta": "View local MCP docs",
    "configTitle": "JSON-RPC discovery request",
    "snippet": "curl -X POST https://mcp.crawlix.dev -H \"Content-Type: application/json\" -d '{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"tools/list\"}'",
    "note": "The local JSON-RPC endpoint is tested. Individual third-party client connections are not verified."
  }
];
