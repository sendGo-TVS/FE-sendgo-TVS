// Shapes returned by / sent to the backend API.

export interface Connection {
  id: number;
  phone_number: string;
  phone_number_id: string;
  access_token?: string;
  business_account_id?: string | null;
  app_id?: string | null;
  label?: string | null;
  created_at?: string;
  // Webhook config, returned when a connection is created/updated.
  webhook_verify_token?: string | null;
  webhook_callback_url?: string | null;
}

// A conversation summary (one per customer number) for the inbox list.
export interface Conversation {
  from_number: string;
  contact_name: string | null;
  last_body: string | null;
  last_direction: string; // inbound | outbound
  last_type: string | null;
  last_media_url?: string | null;
  last_media_id?: string | null;
  last_at: string; // UTC ISO
}

// A single message inside a chat thread.
export interface ThreadMessage {
  direction: string; // inbound | outbound
  body: string | null;
  media_url?: string | null; // outbound template images (direct URL)
  media_id?: string | null;  // inbound customer media — fetch via the media proxy
  received_at: string | null;
  type?: string | null;
}

// WhatsApp only allows free-text replies within 24h of the customer's last
// message; outside it you must send a template instead.
export interface ReplyWindow {
  open: boolean;
  last_inbound_at?: string | null;
  expires_at?: string | null;
}

export interface ConversationThread {
  number: string;
  reply_window?: ReplyWindow;
  messages: ThreadMessage[];
}

// An inbound customer reply stored via the webhook.
export interface InboundMessage {
  id: number | string;
  connection_id: number | string;
  wa_message_id?: string | null;
  direction: string; // 'inbound'
  from_number: string | null;
  to_phone_number_id?: string | null;
  type: string | null; // text | button | interactive | image ...
  body: string | null;
  received_at?: string | null;
  created_at?: string;
}

export type UserRole = 'admin' | 'user';

export interface User {
  id: number;
  username: string;
  role?: UserRole;
  created_at?: string;
}

export interface Health {
  service: string;
  status: string;
  db_configured: boolean;
}

// WhatsApp template message component (body / header / button params).
export interface TemplateComponent {
  type: 'body' | 'header' | 'button';
  parameters: { type: 'text'; text: string }[];
}

export interface SendTemplatePayload {
  to: string;
  template: string;
  language?: string;
  components?: TemplateComponent[];
}

// A button inside a template's BUTTONS component.
export interface TemplateButton {
  type: string; // QUICK_REPLY | URL | PHONE_NUMBER | COPY_CODE
  text: string;
  url?: string;
  phone_number?: string;
  copy_code?: string;
}

// A component of a Meta template (HEADER / BODY / FOOTER / BUTTONS).
export interface TemplateMetaComponent {
  type: string; // HEADER | BODY | FOOTER | BUTTONS | POLL
  format?: string; // TEXT | IMAGE | VIDEO | DOCUMENT (for HEADER)
  text?: string;
  media_url?: string; // IMAGE header
  buttons?: TemplateButton[];
  options?: string[]; // POLL
  multiple?: boolean; // POLL: allow several answers
}

// What kind of WhatsApp message a template sends.
export type TemplateKind = 'message' | 'buttons' | 'poll';

export function templateKind(t: { components?: TemplateMetaComponent[] }): TemplateKind {
  if (t.components?.some((c) => c.type === 'POLL')) return 'poll';
  if (t.components?.some((c) => c.type === 'BUTTONS')) return 'buttons';
  return 'message';
}

// A template as returned by Meta's Graph API (passed straight through by the BE).
export interface WhatsAppTemplate {
  id?: string;
  name: string;
  language: string;
  status: string; // APPROVED | PENDING | REJECTED ...
  category?: string;
  components?: TemplateMetaComponent[];
}

export interface TemplatesResponse {
  data: WhatsAppTemplate[];
  paging?: unknown;
}

// ---- Campaigns ----
export interface Campaign {
  id: number | string;
  name: string;
  connection_id: number | string;
  created_by?: number | string | null;
  template: string;
  language: string;
  status: string; // sending | completed | failed | interrupted
  total: number;
  sent: number;
  failed: number;
  blocked?: number; // recipients skipped because they are in the block list
  created_at?: string;
}

export interface CampaignRecipient {
  id: number | string;
  phone_number: string;
  status: string; // pending | sent | failed | blocked
  wa_message_id?: string | null;
  error?: string | null;
  created_at?: string;
}

// POST /v1/campaigns replies 202 right away; sending continues in the
// background, so recipients start as 'pending' (or 'blocked', never sent).
export interface CampaignCreateResponse {
  campaign: Campaign;
  recipients: CampaignRecipient[];
}

export interface CampaignDetail extends Campaign {
  recipients: CampaignRecipient[];
}

// ---- Status (WhatsApp stories) ----
export interface StatusPost {
  id: number | string;
  connection_id: number | string;
  type: 'text' | 'image';
  caption: string | null;
  media_url: string | null;
  background_color: string | null;
  audience: string[] | null; // null = all contacts
  wa_message_id: string | null;
  created_at: string;
}

// ---- Dashboard ----
export interface DashboardSummary {
  users: number;
  connections: number;
  campaigns: number;
  recipients_total: number;
  sent_total: number;
  failed_total: number;
  pending_total: number;
  blocked_total?: number;
}

export interface DailyMessage {
  day: string; // YYYY-MM-DD
  total: number;
  sent: number;
  failed: number;
}

export interface TemplateUsage {
  template: string;
  language: string;
  campaigns: number;
  sent: number;
  failed: number;
}

export interface Dashboard {
  summary: DashboardSummary;
  daily_messages: DailyMessage[];
  templates: TemplateUsage[];
  recent_campaigns: Campaign[];
  range_days: number;
}

// ---- Tags & Contacts ----
export interface Tag {
  id: number;
  tag: string;
  account_id: number;
  user_id: number;
  created_at: string;
  updated_at?: string;
}

export interface TagNumber {
  id: number;
  phone_number: string;
  created_at: string;
}

export interface TagPagination {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface TagNumbersResponse {
  tag_id: number;
  tag: string;
  account_id: number;
  numbers: TagNumber[];
  pagination: TagPagination;
}

export interface AddNumbersResponse {
  tag_id: number;
  tag: string;
  account_id: number;
  added: number;
  total: number;
  valid_count?: number;
  existing: number;
  invalid?: number;
  invalid_samples?: string[];
  already_existed_samples?: string[];
}


// ---- Block list (per connection) ----
export interface BlockedNumber {
  id: number;
  phone_number: string;
  reason: string | null;
  created_at: string;
}

export interface BlockedNumbersResponse {
  account_id: number;
  numbers: BlockedNumber[];
  pagination: TagPagination;
}

export interface AddBlockedResponse {
  account_id: number;
  added: number;
  total: number;
  valid_count: number;
  existing: number;
  invalid: number;
  invalid_samples: string[];
}

// A tag assigned to a user (GET/PUT /v1/users/:id/tags). Limits a non-admin's inbox.
export interface UserTag {
  id: number;
  tag: string;
  account_id: number;
  connection_label: string | null;
  connection_phone: string;
}
