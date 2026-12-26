export type Role = 'student' | 'building_manager' | 'campus_admin';
export type ItemStatus = 'available' | 'picked_up';
export type ClaimStatus = 'pending' | 'approved' | 'declined' | 'withdrawn' | 'collected';

export interface Campus {
  slug: string;
  name: string;
  contact_email: string | null;
  hold_days: number;
  policy_note: string | null;
}

export interface Building {
  id: string;
  name: string;
  is_system: boolean;
  claim_hours: string | null;
}

export interface Category {
  name: string;
  is_high_value: boolean;
  is_sensitive: boolean;
}

export interface Session {
  userId: string;
  email: string;
  name: string;
  role: Role;
  campus: Campus;
  /** The one building a manager runs. Null for students and admins. */
  building: Building | null;
}

export type AuthState =
  | { kind: 'signed-out' }
  | { kind: 'no-campus'; email: string }
  | { kind: 'ready'; session: Session };

/** What a student may see. Notes, exact location and who logged it stay with staff. */
export interface PublicItem {
  id: string;
  tag: string;
  description: string;
  category: string;
  building: string;
  date_found: string;
  photo_url: string | null;
  /** The desk has a photo and keeps it back, because the item is valuable. */
  photo_hidden: boolean;
  sensitive: boolean;
  status: ItemStatus;
  /** 0 to 1, how well it answers the search. 2 means the tag number was typed. */
  score: number;
}

export interface StaffItem extends Omit<PublicItem, 'score' | 'photo_hidden'> {
  specific_location: string;
  additional_notes: string | null;
  is_high_value: boolean;
  logged_by_name: string | null;
  created_at: string;
}

export type ItemDraft = Pick<
  StaffItem,
  'description' | 'category' | 'building' | 'specific_location' | 'date_found' | 'photo_url' | 'additional_notes' | 'sensitive' | 'is_high_value'
>;

export interface SearchQuery {
  text: string;
  category?: string;
  building?: string;
}

export interface LostReport {
  id: string;
  description: string;
  category: string | null;
  last_seen: string | null;
  lost_on: string;
  status: 'open' | 'closed';
  matches: { state: 'new' | 'seen'; item: PublicItem }[];
}

export interface LostReportDraft {
  description: string;
  category: string;
  last_seen: string;
  lost_on: string;
}

/** A lost report as staff see it: the description, never the student. */
export interface Seeker {
  description: string;
  last_seen: string | null;
  lost_on: string;
}

export interface MyClaim {
  id: string;
  status: ClaimStatus;
  proof: string;
  staff_note: string | null;
  created_at: string;
  item: PublicItem;
}

export interface StaffClaim {
  id: string;
  status: ClaimStatus;
  proof: string;
  staff_note: string | null;
  contact_name: string;
  contact_email: string;
  created_at: string;
  decided_at: string | null;
  /** When they reported it lost, if that was before the item was logged. */
  reported_lost_at: string | null;
  /** How many other items they claimed in the 30 days before. */
  other_claims: number;
  item: StaffItem;
}

export interface FoundReport {
  id: string;
  building: string;
  photo_url: string | null;
  /** What the finder says it is. */
  description: string | null;
  note: string | null;
  status: 'pending_review' | 'converted' | 'dismissed';
  ai_description: string | null;
  ai_category: string | null;
  ai_high_value: boolean;
  ai_sensitive: boolean;
  created_at: string;
}

export type EventKind = 'logged' | 'edited' | 'moved' | 'handed_over' | 'returned_to_desk' | 'deleted';

export interface ItemEvent {
  id: number;
  kind: EventKind;
  actor_name: string | null;
  detail: { building?: string; from?: string; to?: string; spot?: string; fields?: string[] };
  created_at: string;
}

export interface Pickup {
  owner_name: string;
  owner_email: string;
  created_at: string;
}

export interface Tally {
  name: string;
  logged: number;
  returned: number;
}

export interface Overview {
  logged: number;
  returned: number;
  median_hours: number | null;
  on_shelf: number;
  past_hold: number;
  needs_attention: number;
  hold_days: number;
  open_alerts: number;
  /** How long the returned items waited: within a day, within a week, or longer. */
  speed: { day: number; week: number; later: number };
  /** The same number of days just before this period. */
  before: { logged: number; handed_back: number };
  /** What is waiting now, by how long ago it was found. Rows are buildings, or kinds of item when one building is chosen. */
  shelf: { name: string; week: number; older: number; past: number }[];
  by_day: { day: string; logged: number; returned: number }[];
  by_building: Tally[];
  by_category: Tally[];
  unmet_searches: { term: string; times: number }[];
}

export interface Invite {
  id: string;
  email: string;
  role: Exclude<Role, 'student'>;
  building_id: string | null;
}

export interface Suggestion {
  description: string;
  category: string;
  high_value: boolean;
  sensitive: boolean;
}

export type InventoryView = 'available' | 'attention' | 'past_hold' | 'picked_up';

export interface InventoryQuery {
  view: InventoryView;
  building?: string;
  text?: string;
  page: number;
}

export interface PilotRequest {
  name: string;
  email: string;
  university: string;
  locations: string;
  notes: string;
}
