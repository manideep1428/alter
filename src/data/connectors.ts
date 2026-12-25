export const CONNECTOR_CATEGORIES = [
  'Communication',
  'Productivity',
  'Code',
  'Research',
  'Sales & marketing',
] as const

export type ConnectorCategory = (typeof CONNECTOR_CATEGORIES)[number]

export type ConnectorMeta = {
  slug: string
  name: string
  category: ConnectorCategory
  description: string
  fullBleed?: boolean
}

// Keep in sync with finn/src/shared/connectors.ts so categories and descriptions stay accurate.
export const CONNECTOR_META: readonly ConnectorMeta[] = [
  {
    slug: 'gmail',
    name: 'Gmail',
    category: 'Communication',
    description: 'Search and read email, manage drafts, send replies, label and trash messages',
  },
  {
    slug: 'googlecalendar',
    name: 'Google Calendar',
    category: 'Communication',
    description: 'Look up, create, reschedule, and delete calendar events',
  },
  {
    slug: 'outlook',
    name: 'Outlook',
    category: 'Communication',
    description: 'Read, search, draft, reply to email, and manage Outlook calendar events',
  },
  {
    slug: 'microsoft_teams',
    name: 'Microsoft Teams',
    category: 'Communication',
    description: 'Find chats, read messages, and post or edit chat and channel messages',
  },
  {
    slug: 'slack',
    name: 'Slack',
    category: 'Communication',
    description: 'Search messages, list channels, and send, schedule, or edit Slack messages',
  },
  {
    slug: 'discord',
    name: 'Discord',
    category: 'Communication',
    description: 'List your Discord servers',
  },
  {
    slug: 'whatsapp',
    name: 'WhatsApp Business',
    category: 'Communication',
    description: 'View message templates and send business messages and media',
  },
  {
    slug: 'resend',
    name: 'Resend',
    category: 'Communication',
    description: 'List, send, reschedule, and cancel emails through Resend',
  },
  {
    slug: 'granola_mcp',
    name: 'Granola',
    category: 'Communication',
    description: 'Find past meetings and edit meeting titles, private notes, and summaries',
    fullBleed: true,
  },
  {
    slug: 'googledrive',
    name: 'Google Drive',
    category: 'Productivity',
    description: 'Find, create, edit, move, copy, and trash Drive files and folders',
  },
  {
    slug: 'notion',
    name: 'Notion',
    category: 'Productivity',
    description: 'Search, read, create, and edit Notion pages, blocks, and comments',
  },
  {
    slug: 'googledocs',
    name: 'Google Docs',
    category: 'Productivity',
    description: 'Read documents by ID, create new docs, and edit document text',
  },
  {
    slug: 'googlesheets',
    name: 'Google Sheets',
    category: 'Productivity',
    description: 'Read ranges, add sheets, append rows, and update spreadsheet cells',
  },
  {
    slug: 'todoist',
    name: 'Todoist',
    category: 'Productivity',
    description: 'List, create, move, update, complete, and delete Todoist tasks',
  },
  {
    slug: 'asana',
    name: 'Asana',
    category: 'Productivity',
    description: 'Search, create, update, comment on, and delete workspace tasks',
  },
  {
    slug: 'dropbox',
    name: 'Dropbox',
    category: 'Productivity',
    description: 'Find files and folders, create folders, move, copy, and delete files',
  },
  {
    slug: 'zoom',
    name: 'Zoom',
    category: 'Productivity',
    description: 'List, schedule, update, and cancel Zoom meetings',
  },
  {
    slug: 'github',
    name: 'GitHub',
    category: 'Code',
    description: 'List repositories and gists, and create or update issues and comments',
  },
  {
    slug: 'gitlab',
    name: 'GitLab',
    category: 'Code',
    description: 'Find, create, update, and comment on GitLab project issues',
  },
  {
    slug: 'linear',
    name: 'Linear',
    category: 'Code',
    description: 'Search, create, and update Linear issues and add comments',
  },
  {
    slug: 'jira',
    name: 'Jira',
    category: 'Code',
    description: 'Search, create, edit, and comment on Jira issues and tickets',
  },
  {
    slug: 'supabase',
    name: 'Supabase',
    category: 'Code',
    description: 'List Supabase project names and details, and rename projects',
    fullBleed: true,
  },
  {
    slug: 'reddit',
    name: 'Reddit',
    category: 'Research',
    description: 'Search posts across communities and publish or edit posts and comments',
  },
  {
    slug: 'zotero',
    name: 'Zotero',
    category: 'Research',
    description: 'Browse your research library and create or edit items and collections',
  },
  {
    slug: 'semanticscholar',
    name: 'Semantic Scholar',
    category: 'Research',
    description: 'Search and find academic papers',
  },
  {
    slug: 'tavily',
    name: 'Tavily',
    category: 'Research',
    description: 'Search the web for current information',
  },
  {
    slug: 'hubspot',
    name: 'HubSpot',
    category: 'Sales & marketing',
    description: 'Search contacts and create or update contacts, deals, and notes',
    fullBleed: true,
  },
  {
    slug: 'stripe',
    name: 'Stripe',
    description: 'Look up, create, edit, and send Stripe invoices',
    category: 'Sales & marketing',
    fullBleed: true,
  },
  {
    slug: 'mailchimp',
    name: 'Mailchimp',
    category: 'Sales & marketing',
    description: 'List email campaigns and create or edit campaign settings and content',
  },
  {
    slug: 'attio',
    name: 'Attio',
    category: 'Sales & marketing',
    description: 'Search CRM records and create or update records, notes, and tasks',
  },
]

export const CONNECTOR_BY_SLUG = new Map(CONNECTOR_META.map((item) => [item.slug, item]))
