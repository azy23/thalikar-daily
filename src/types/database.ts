export type UserRole = 'editor' | 'manager' | 'super_admin';

export interface UserProfile {
  user_id: string;
  role: UserRole;
  display_name: string | null;
  created_at: string;
}

export type SlotType =
  | 'ear_box'
  | 'inline_box'
  | 'full_page'
  | 'classified'
  | 'edition_sponsor';

export type CtaType = 'none' | 'tel' | 'viber' | 'url' | 'map';

export type ContractStatus = 'active' | 'paused' | 'cancelled';

export type PaymentActionType =
  | 'initial'
  | 'extension'
  | 'bonus_credit'
  | 'payment_only'
  | 'credit_revoke';

export type PaymentMethod =
  | 'cash'
  | 'kpay'
  | 'wavepay'
  | 'ayapay'
  | 'bank_transfer'
  | 'other'
  | 'none';

export type EditionStatus = 'draft' | 'published' | 'archived';

export type ArticleLayoutType =
  | 'hero'
  | 'standard'
  | 'quote'
  | 'cartoon'
  | 'notice';

export type ImageFilterType = 'original' | 'sepia_bw' | 'halftone';

export interface Advertiser {
  id: string;
  name: string;
  phone: string | null;
  business_type: string | null;
  address: string | null;
  note: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdPackage {
  id: string;
  slot_type: SlotType;
  label: string;
  rate_per_issue: number;
  is_active: boolean;
  created_at: string;
}

export interface AdContract {
  id: string;
  advertiser_id: string;
  package_id: string | null;
  slot_type: SlotType;
  title: string;
  body_copy: string | null;
  image_url: string | null;
  cta_type: CtaType;
  cta_value: string | null;
  credits_purchased: number;
  credits_used: number;
  credits_remaining: number;
  agreed_total: number;
  paid_total: number;
  allow_credit: boolean;
  status: ContractStatus;
  note: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdPaymentCreditLedger {
  id: string;
  contract_id: string;
  action_type: PaymentActionType;
  credits_delta: number;
  prev_credits_purchased: number;
  new_credits_purchased: number;
  amount_charged: number;
  amount_paid: number;
  payment_method: PaymentMethod;
  receipt_ref: string | null;
  note: string | null;
  approved_by: string | null;
  created_at: string;
}

export interface Edition {
  id: string;
  edition_date: string;
  volume_no: number;
  issue_no: number;
  myanmar_era_date: string | null;
  weather_note: string | null;
  editor_note: string | null;
  status: EditionStatus;
  published_at: string | null;
  published_by: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Article {
  id: string;
  edition_id: string;
  section: string;
  layout_type: ArticleLayoutType;
  sort_order: number;
  headline: string;
  subheadline: string | null;
  body: string | null;
  image_url: string | null;
  image_caption: string | null;
  image_filter: ImageFilterType;
  is_breaking: boolean;
  created_at: string;
  updated_at: string;
}

export interface AdSnapshot {
  contract_id: string;
  advertiser_name: string;
  slot_type: SlotType;
  title: string;
  body_copy: string | null;
  image_url: string | null;
  cta_type: CtaType;
  cta_value: string | null;
  edition_date: string;
  issue_no: number;
}

export interface EditionAdPlacement {
  id: string;
  edition_id: string;
  ad_contract_id: string;
  slot_type: SlotType;
  sort_order: number;
  is_billed: boolean;
  billed_at: string | null;
  snapshot_json: AdSnapshot | null;
  created_at: string;
}

export interface CmsAdPickerItem {
  contract_id: string;
  advertiser_name: string;
  slot_type: SlotType;
  title: string;
  body_copy: string | null;
  image_url: string | null;
  cta_type: CtaType;
  cta_value: string | null;
  credits_purchased: number;
  credits_used: number;
  credits_remaining: number;
  reserved_in_other_drafts: number;
  available_to_place: number;
  status: ContractStatus;
  payment_ok: boolean;
  allow_credit: boolean;
  is_locked: boolean;
  lock_reason: string | null;
}

export interface PublishEditionResult {
  edition_id: string;
  edition_date: string;
  issue_no: number;
  status: EditionStatus;
  ads_billed: number;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  action: string;
  target_table: string;
  target_id: string | null;
  detail_json: Record<string, unknown> | null;
  created_at: string;
}

export interface QrLocation {
  id: string;
  code: string;
  label: string;
  address: string | null;
  note: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type AnalyticsEventType = 'scan' | 'impression' | 'click';

export interface AnalyticsDailyRow {
  id: string;
  event_date: string;
  edition_id: string;
  ad_contract_id: string | null;
  source_tag: string;
  event_type: AnalyticsEventType;
  count: number;
  updated_at: string;
}