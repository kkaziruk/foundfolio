import { createContext, useContext } from 'react';
import type * as T from './types';

/**
 * Everything the screens need from the outside world. There are two
 * implementations: Supabase for the real site, and an in-browser one for /demo.
 * Methods throw an Error whose message can be shown to the person as it is.
 */
export interface Backend {
  isDemo: boolean;

  auth: {
    current(): Promise<T.AuthState>;
    onChange(callback: () => void): () => void;
    withGoogle(): Promise<void>;
    withPassword(email: string, password: string): Promise<void>;
    sendReset(email: string): Promise<void>;
    /** Uses the link in the address bar. False when it has expired. */
    openEmailLink(): Promise<boolean>;
    setPassword(password: string): Promise<void>;
    signOut(): Promise<void>;
  };

  buildings(): Promise<T.Building[]>;
  categories(): Promise<T.Category[]>;

  // Students
  search(query: T.SearchQuery, submitted: boolean): Promise<T.PublicItem[]>;
  item(id: string): Promise<T.PublicItem | null>;
  lostReports(): Promise<T.LostReport[]>;
  addLostReport(draft: T.LostReportDraft): Promise<void>;
  closeLostReport(id: string): Promise<void>;
  markMatch(reportId: string, itemId: string, state: 'seen' | 'dismissed'): Promise<void>;
  myClaims(): Promise<T.MyClaim[]>;
  submitClaim(itemId: string, proof: string): Promise<void>;
  withdrawClaim(id: string): Promise<void>;
  reportFound(photo: File, buildingId: string, description: string, note: string): Promise<void>;

  // Staff
  inventory(query: T.InventoryQuery): Promise<{ items: T.StaffItem[]; total: number }>;
  allItems(building?: string): Promise<T.StaffItem[]>;
  staffItem(id: string): Promise<T.StaffItem | null>;
  history(itemId: string): Promise<T.ItemEvent[]>;
  pickup(itemId: string): Promise<T.Pickup | null>;
  seekers(itemId: string): Promise<T.Seeker[]>;
  uploadPhoto(photo: File): Promise<string>;
  deletePhoto(url: string): Promise<void>;
  /** Whether a photo may be sent to an outside service that suggests details. Off unless the site is built with it on. */
  readsPhotos: boolean;
  suggest(photoUrl: string): Promise<T.Suggestion>;
  logItem(draft: T.ItemDraft): Promise<T.StaffItem>;
  saveItem(id: string, patch: Partial<T.ItemDraft>): Promise<void>;
  moveItems(ids: string[], building: string): Promise<void>;
  deleteItems(items: T.StaffItem[]): Promise<void>;
  handOver(itemId: string, name: string, email: string, claimId?: string): Promise<void>;
  undoHandOver(itemId: string): Promise<void>;
  claims(): Promise<T.StaffClaim[]>;
  decideClaim(id: string, approve: boolean, note: string): Promise<void>;
  foundReports(): Promise<T.FoundReport[]>;
  /** Resolves to the id of the new item. */
  acceptReport(report: T.FoundReport, draft: Pick<T.ItemDraft, 'description' | 'category' | 'specific_location' | 'is_high_value' | 'sensitive'>): Promise<string>;
  dismissReport(id: string): Promise<void>;
  overview(days: number, building?: string): Promise<T.Overview>;

  // Admins
  addBuilding(name: string): Promise<void>;
  deleteBuilding(id: string): Promise<void>;
  saveHours(buildingId: string, hours: string): Promise<void>;
  saveCampus(patch: Pick<T.Campus, 'contact_email' | 'hold_days' | 'policy_note'>): Promise<void>;
  invites(): Promise<T.Invite[]>;
  /** Resolves to whether an email went out. The invitation is saved either way. */
  invite(email: string, role: T.Invite['role'], buildingId: string | null): Promise<boolean>;
  removeInvite(id: string): Promise<void>;

  // Public site
  requestPilot(request: T.PilotRequest): Promise<void>;
}

export const BackendContext = createContext<Backend | null>(null);

export function useBackend(): Backend {
  const backend = useContext(BackendContext);
  if (!backend) throw new Error('BackendContext is missing');
  return backend;
}
