export type UserRole = 'USER' | 'ADMIN';
export type AdminRoleType =
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'CONTENT_MANAGER'
  | 'USER_MANAGER'
  | 'MODERATOR'
  | 'ANALYST';
export type AdminAccountStatus = 'active' | 'suspended' | 'revoked';
export type AccountStatus = 'active' | 'suspended' | 'blocked' | 'deleted';
export type PublishStatus = 'draft' | 'published';
export type DownloadQuality = '360p' | '480p' | '720p' | '1080p' | 'Original';
export type DownloadStatus = 'downloading' | 'completed' | 'paused' | 'failed' | 'cancelled';
export type NotificationType = 'release' | 'episode' | 'announcement' | 'account' | 'request' | 'maintenance' | 'payment' | 'premium' | 'chat' | 'copyright';
export type MediaKind = 'movie' | 'series';
export type RequestStatus =
  | 'Pending'
  | 'Under Review'
  | 'Approved'
  | 'Rejected'
  | 'Added to OTT HUB'
  | 'Cancelled';

export interface StreamingSource {
  id: string;
  label: string;
  type: 'iframe' | 'html5';
  url: string;
  quality?: DownloadQuality;
  provider?: string;
}

export interface DownloadSource {
  id: string;
  quality: DownloadQuality;
  url: string;
  fileSizeBytes: number;
  label?: string;
  authorized: boolean;
}

export interface UserProfile {
  uid: string;
  username?: string;
  fullName?: string;
  displayName: string;
  email: string;
  photoURL?: string;
  photoStoragePath?: string;
  role: UserRole;
  status: AccountStatus;
  statusReason?: string;
  chatDisabled?: boolean;
  bio?: string;
  preferredQuality?: DownloadQuality;
  wifiOnlyDownloads?: boolean;
  lastLoginAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminRoleRecord {
  uid: string;
  email: string;
  displayName: string;
  role: AdminRoleType;
  permissions: string[];
  status: AdminAccountStatus;
  assignedBy?: string;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Movie {
  id: string;
  title: string;
  originalTitle?: string;
  slug?: string;
  description: string;
  shortDescription?: string;
  year: number;
  duration?: string;
  language: string;
  audioLanguages?: string[];
  subtitleLanguages?: string[];
  region?: string;
  rating?: number;
  contentRating?: string;
  maturityRating?: string;
  genres: string[];
  cast?: string[];
  director?: string;
  posterUrl?: string;
  bannerUrl?: string;
  accentColor?: string;
  trailerUrl?: string;
  embedUrl?: string;
  streamingSources?: StreamingSource[];
  downloadAllowed: boolean;
  downloadSources?: DownloadSource[];
  availabilityLabel?: string;
  scheduledReleaseAt?: string;
  status: PublishStatus;
  featured: boolean;
  trending?: boolean;
  popular?: boolean;
  views: number;
  contentSource?: string;
  originalSourceUrl?: string;
  rightsStatus?: ContentRightsStatus;
  authorizationEvidence?: string;
  rightsNotes?: string;
  availabilityStatus?: ContentAvailabilityStatus;
  disabledAt?: unknown;
  disabledBy?: string;
  disabledReason?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Series {
  id: string;
  title: string;
  description: string;
  year: number;
  language: string;
  region?: string;
  rating?: number;
  maturityRating?: string;
  genres: string[];
  cast?: string[];
  director?: string;
  posterUrl?: string;
  bannerUrl?: string;
  accentColor?: string;
  trailerUrl?: string;
  status: PublishStatus;
  featured: boolean;
  trending?: boolean;
  views: number;
  seasonCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Season {
  id: string;
  seriesId: string;
  seasonNumber: number;
  title: string;
  description?: string;
  year?: number;
  createdAt?: unknown;
}

export interface Episode {
  id: string;
  seriesId: string;
  seasonId: string;
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  description?: string;
  duration?: string;
  thumbnailUrl?: string;
  embedUrl?: string;
  streamingSources?: StreamingSource[];
  downloadAllowed: boolean;
  downloadSources?: DownloadSource[];
  status: PublishStatus;
  createdAt?: unknown;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  imageUrl?: string;
  accentColor?: string;
  order: number;
  createdAt?: unknown;
}

export interface Banner {
  id: string;
  title: string;
  subtitle?: string;
  ctaLabel?: string;
  imageUrl?: string;
  targetType: MediaKind;
  targetId: string;
  scheduledAt?: string;
  order: number;
  status: PublishStatus;
  createdAt?: unknown;
}

export type HomepageSectionType =
  | 'trending'
  | 'top10'
  | 'recent'
  | 'recommended'
  | 'popular_series'
  | 'new_releases'
  | 'most_watched'
  | 'continue_watching'
  | 'genre'
  | 'region'
  | 'custom';

export interface HomepageSection {
  id: string;
  title: string;
  subtitle?: string;
  sectionType: HomepageSectionType;
  filterValue?: string;
  itemIds?: string[];
  layout?: 'poster' | 'landscape';
  viewAllHref?: string;
  order: number;
  enabled: boolean;
  status: PublishStatus;
  scheduledAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ManagedStreamingSource {
  id: string;
  name: string;
  contentType: 'movie' | 'episode';
  contentId: string;
  contentTitle?: string;
  sourceType: 'iframe' | 'html5';
  url: string;
  quality?: DownloadQuality;
  language?: string;
  audioLanguages?: string[];
  subtitleLanguages?: string[];
  priority: number;
  preferred: boolean;
  enabled: boolean;
  healthStatus?: 'healthy' | 'warning' | 'error' | 'unchecked';
  lastError?: string;
  lastVerifiedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReviewItem {
  id: string;
  contentType: MediaKind;
  contentId: string;
  contentTitle?: string;
  userId: string;
  userName?: string;
  userPhotoURL?: string;
  rating: number;
  comment: string;
  moderationStatus: 'visible' | 'hidden' | 'removed';
  moderationNote?: string;
  moderatedBy?: string;
  moderatedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ContentReport {
  id: string;
  reporterUid: string;
  reporterEmail?: string;
  targetType: 'review' | 'comment' | 'user' | 'playback' | 'content';
  targetId: string;
  targetLabel?: string;
  category: 'spam' | 'abuse' | 'playback' | 'inappropriate' | 'other';
  reason: string;
  status: 'pending' | 'resolved' | 'rejected';
  resolutionNote?: string;
  resolvedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AnalyticsEvent {
  id: string;
  eventType:
    | 'view'
    | 'download_attempt'
    | 'download_complete'
    | 'playback_error'
    | 'buffering'
    | 'admin_login'
    | 'admin_logout'
    | 'failed_login';
  userId?: string;
  contentId?: string;
  contentType?: 'movie' | 'series' | 'episode';
  contentTitle?: string;
  deviceCategory?: 'desktop' | 'mobile' | 'tablet';
  details?: string;
  createdAt?: unknown;
}

export interface BackupRecord {
  id: string;
  scope: 'firestore' | 'storage' | 'full';
  triggerType: 'manual_log' | 'scheduled_policy' | 'restore_request';
  destination?: string;
  scheduleCadence?: string;
  status: 'configured' | 'requested' | 'completed' | 'failed';
  notes?: string;
  actorUid: string;
  actorEmail?: string;
  createdAt?: unknown;
}

export interface WatchHistoryItem {
  id: string;
  userId: string;
  itemId: string;
  itemType: 'movie' | 'episode';
  seriesId?: string;
  title: string;
  subtitle?: string;
  posterUrl?: string;
  watchedAt?: unknown;
}

export interface WatchProgressItem {
  id: string;
  userId: string;
  itemId: string;
  itemType: 'movie' | 'episode';
  seriesId?: string;
  title: string;
  subtitle?: string;
  posterUrl?: string;
  progressSeconds?: number;
  durationSeconds?: number;
  progressPercent: number;
  updatedAt?: unknown;
}

export interface MyListItem {
  id: string;
  userId: string;
  itemId: string;
  itemType: MediaKind;
  title: string;
  posterUrl?: string;
  year?: number;
  language?: string;
  rating?: number;
  addedAt?: unknown;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: NotificationType;
  targetUrl?: string;
  imageUrl?: string;
  actorPhotoURL?: string;
  audience?: 'all' | 'selected' | 'group';
  status?: 'draft' | 'scheduled' | 'sent';
  scheduledFor?: string;
  createdAt?: unknown;
}

export interface AdminLog {
  id: string;
  adminUid: string;
  adminEmail?: string;
  actorRole?: AdminRoleType | string;
  action: string;
  targetType: string;
  targetId?: string;
  details?: string;
  result?: 'success' | 'failure';
  createdAt?: unknown;
}

export interface PlatformSettings {
  siteName: string;
  tagline?: string;
  description?: string;
  announcement?: string;
  logoUrl?: string;
  faviconUrl?: string;
  contactEmail?: string;
  supportEmail?: string;
  copyrightEmail?: string;
  businessContactInfo?: string;
  websiteUrl?: string;
  registrationEnabled?: boolean;
  googleLoginEnabled?: boolean;
  emailLoginEnabled?: boolean;
  maintenanceMode?: boolean;
  maintenanceMessage?: string;
  allowAdminDuringMaintenance?: boolean;
  defaultLanguage?: string;
  supportedLanguages?: string[];
  themeAccent?: string;
  approvedEmbedDomains: string[];
  maxSimultaneousDownloads: number;
  homepageSections?: string[];
  backupScheduleNotes?: string;
  updatedAt?: unknown;
  updatedBy?: string;
}

export interface DownloadLogItem {
  id: string;
  userId: string;
  itemId: string;
  title: string;
  thumbnailUrl?: string;
  quality: DownloadQuality;
  fileSizeBytes?: number;
  fileName?: string;
  sourceUrl?: string;
  status: DownloadStatus;
  progress: number;
  updatedAt?: unknown;
}

export interface ActiveDownloadTask {
  id: string;
  itemId: string;
  title: string;
  thumbnailUrl?: string;
  quality: DownloadQuality;
  sourceUrl: string;
  fileName: string;
  totalBytes: number;
  receivedBytes: number;
  progress: number;
  speedBps: number;
  etaSeconds: number;
  status: DownloadStatus;
  error?: string;
  createdAt: number;
  updatedAt: number;
}

export interface MovieRequest {
  requestId: string;
  userId: string;
  userName?: string;
  userPhotoURL?: string;
  contentType: MediaKind;
  title: string;
  normalizedTitle: string;
  releaseYear: number;
  language: string;
  genre?: string;
  description?: string;
  posterURL?: string;
  posterStoragePath?: string;
  additionalNotes?: string;
  status: RequestStatus;
  adminResponse?: string;
  linkedContentId?: string;
  voteCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CommunityRequest {
  requestId: string;
  contentType: MediaKind;
  title: string;
  normalizedTitle: string;
  releaseYear: number;
  language: string;
  genre?: string;
  posterURL?: string;
  status: RequestStatus;
  linkedContentId?: string;
  voteCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RequestVote {
  voteId: string;
  requestId: string;
  userId: string;
  createdAt?: unknown;
}

export interface NotificationRead {
  userId: string;
  notificationId: string;
  readAt?: unknown;
}

// ==================================================
// MONETIZATION, FREE PREVIEW & MEMBERSHIP TYPES
// ==================================================

export interface FreePreviewSettings {
  enabled: boolean;
  defaultDurationMinutes: number; // 1 to 1440 (24 hours)
  applyToExistingUsage?: 'keep_usage';
  updatedAt?: unknown;
  updatedBy?: string;
}

export interface ContentPreviewOverride {
  id: string; // `${contentType}_${contentId}`
  contentId: string;
  contentType: 'movie' | 'episode';
  contentTitle?: string;
  enabled: boolean;
  durationMinutes: number; // 1 to 1440
  updatedAt?: unknown;
  updatedBy?: string;
}

export interface FreePreviewUsage {
  id: string; // `${userId}_${contentId}`
  userId: string;
  contentId: string;
  contentType: 'movie' | 'episode';
  allowedDurationSeconds: number;
  consumedDurationSeconds: number;
  remainingDurationSeconds: number;
  completed: boolean;
  activeSessionId?: string;
  sessionStartedAt?: unknown;
  lastHeartbeatAt?: unknown;
  updatedAt?: unknown;
}

export interface MembershipPlan {
  id: string;
  name: string;
  price: number;
  currency: string;
  durationDays: number;
  billingCycle: string;
  benefits: string[];
  enabled: boolean;
  isDefault?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UpiPaymentSettings {
  enabled: boolean;
  upiId: string;
  qrCodeURL: string;
  qrStoragePath?: string;
  accountDisplayName: string;
  instructions: string;
  acceptedAmount: number;
  membershipDurationDays: number;
  updatedAt?: unknown;
  updatedBy?: string;
}

export type PaymentRequestStatus =
  | 'Pending'
  | 'Under Review'
  | 'Approved'
  | 'Rejected'
  | 'Refunded';

export interface PaymentRequest {
  paymentRequestId: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  planId: string;
  planName: string;
  durationDays: number;
  transactionId: string;
  normalizedTransactionId: string;
  amountPaid: number;
  currency: string;
  paymentDate: string;
  screenshotURL?: string;
  screenshotStoragePath?: string;
  note?: string;
  status: PaymentRequestStatus;
  adminNote?: string;
  reviewedBy?: string;
  reviewedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type MembershipStatus = 'active' | 'expired' | 'suspended' | 'revoked';
export type MembershipSource = 'PAID_UPI' | 'ADMIN_GRANT';

export interface UserMembership {
  userId: string;
  planId: string;
  planName: string;
  status: MembershipStatus;
  source: MembershipSource;
  paymentAmount: number;
  currency: string;
  paymentRequestId?: string;
  grantingAdminId?: string;
  grantReason?: string;
  adminNote?: string;
  startDate: unknown;
  expiryDate: unknown;
  updatedAt?: unknown;
}

export interface EffectiveEntitlement {
  tier: 'free' | 'premium' | 'admin_grant' | 'expired';
  isPremiumActive: boolean;
  membership: UserMembership | null;
  remainingDays: number;
}

export interface MonetizationLog {
  id: string;
  actorUid: string;
  actorEmail?: string;
  actorRole?: string;
  action: string;
  targetUserId?: string;
  targetId?: string;
  reason?: string;
  details?: string;
  createdAt?: unknown;
}

// ==================================================
// REAL-TIME CHAT, SHARING & MODERATION TYPES
// ==================================================

export interface PublicProfile {
  uid: string;
  username: string;
  usernameLower: string;
  displayName: string;
  displayNameLower: string;
  photoURL?: string;
  bio?: string;
  status: 'active' | 'suspended';
  chatDisabled?: boolean;
  updatedAt?: unknown;
}

export interface ConversationParticipantInfo {
  displayName: string;
  username: string;
  photoURL?: string;
}

export type ChatMessageType = 'text' | 'movie' | 'series';

export interface SharedContentPreview {
  id: string;
  kind: MediaKind;
  title: string;
  year?: number;
  language?: string;
  posterUrl?: string;
}

export interface Conversation {
  conversationId: string;
  participantIds: string[];
  participants: Record<string, ConversationParticipantInfo>;
  lastMessage: string;
  lastMessageType: ChatMessageType;
  lastSenderId: string;
  lastMessageAt?: unknown;
  unreadCount: Record<string, number>;
  deletedBy?: Record<string, unknown>;
  clearedAt?: Record<string, unknown>;
  typing?: Record<string, unknown>;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessage {
  messageId: string;
  conversationId: string;
  senderId: string;
  receiverId: string;
  messageType: ChatMessageType;
  text: string;
  sharedContentId?: string;
  sharedContentType?: MediaKind;
  sharedContent?: SharedContentPreview;
  createdAt?: unknown;
  deliveredAt?: unknown;
  seenAt?: unknown;
}

export interface UserBlock {
  blockId: string;
  blockerUid: string;
  blockedUid: string;
  blockedDisplayName?: string;
  blockedUsername?: string;
  blockedPhotoURL?: string;
  createdAt?: unknown;
}

export type UserReportCategory = 'spam' | 'abuse' | 'harassment' | 'inappropriate' | 'scam' | 'other';
export type UserReportStatus = 'pending' | 'reviewing' | 'resolved' | 'dismissed';

export interface UserReport {
  reportId: string;
  reporterUid: string;
  reportedUserId: string;
  reportedDisplayName?: string;
  conversationId?: string;
  messageId?: string;
  reportedMessageSnippet?: string;
  category: UserReportCategory;
  reason: string;
  status: UserReportStatus;
  adminNote?: string;
  resolvedBy?: string;
  resolvedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPresence {
  userId: string;
  online: boolean;
  lastSeen?: unknown;
  showOnlineStatus: boolean;
  showLastSeen: boolean;
  updatedAt?: unknown;
}

export interface UserNotificationSettings {
  userId: string;
  chatMessages: boolean;
  movieShares: boolean;
  soundEnabled: boolean;
  updatedAt?: unknown;
}

export interface ChatSettings {
  enabled: boolean;
  maxMessageLength: number;
  cooldownSeconds: number;
  maxMessagesPerMinute: number;
  allowMovieSharing: boolean;
  updatedAt?: unknown;
  updatedBy?: string;
}

export interface ChatModerationLog {
  id: string;
  actorUid: string;
  actorEmail?: string;
  actorRole?: string;
  action: string;
  targetUserId?: string;
  targetId?: string;
  reason?: string;
  details?: string;
  createdAt?: unknown;
}

export interface ShareableContent {
  id: string;
  kind: MediaKind;
  title: string;
  year?: number;
  language?: string;
  posterUrl?: string;
  episodeLabel?: string;
  episodeId?: string;
}

// ==================================================
// LEGAL, CONTENT RIGHTS & COPYRIGHT PROTECTION TYPES
// ==================================================

export type ContentRightsStatus = 'Licensed' | 'Authorized' | 'Unverified' | 'Disputed' | 'Removed';
export type ContentAvailabilityStatus = 'active' | 'disabled';

export type CopyrightComplaintStatus =
  | 'Submitted'
  | 'Under Review'
  | 'Action Required'
  | 'Resolved'
  | 'Rejected';

export type CopyrightRepresentativeRole = 'owner' | 'authorized_agent';

export interface CopyrightComplaint {
  complaintId: string;
  submitterUid?: string;
  fullName: string;
  email: string;
  representativeRole: CopyrightRepresentativeRole;
  originalWork: string;
  disputedUrl: string;
  linkedMovieId?: string;
  ownershipProofText: string;
  evidenceFileURL?: string;
  evidenceFilePath?: string;
  evidenceFileName?: string;
  details: string;
  declarationAccepted: boolean;
  status: CopyrightComplaintStatus;
  internalNotes?: string;
  decisionSummary?: string;
  complainantNotifiedAt?: unknown;
  actionBy?: string;
  actionByEmail?: string;
  actionAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

/**
 * Zero-PII public lookup document so guests can track a complaint by Complaint ID
 * without exposing names, emails, evidence files, or internal admin notes.
 */
export interface CopyrightComplaintStatusLookup {
  complaintId: string;
  status: CopyrightComplaintStatus;
  publicNote?: string;
  updatedAt?: unknown;
}

export interface LegalAuditLog {
  id: string;
  actorUid: string;
  actorEmail?: string;
  actorRole?: string;
  action: string;
  targetType: 'movie' | 'complaint' | 'settings';
  targetId?: string;
  details?: string;
  createdAt?: unknown;
}


