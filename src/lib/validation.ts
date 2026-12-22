import { z } from 'zod';
import { isSafeAssetOrHttpsUrl } from './security';

const safeOptionalUrl = z
  .string()
  .max(500)
  .refine((val) => isSafeAssetOrHttpsUrl(val), 'Must be a valid HTTPS URL')
  .optional()
  .or(z.literal(''));

export const movieSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(160),
  originalTitle: z.string().trim().max(160).optional().or(z.literal('')),
  slug: z.string().trim().max(160).optional().or(z.literal('')),
  description: z.string().trim().max(2000).optional().default(''),
  shortDescription: z.string().trim().max(400).optional().or(z.literal('')),
  year: z.coerce.number().int().min(1900).max(2100),
  duration: z.string().trim().max(40).optional().or(z.literal('')),
  language: z.string().trim().min(1, 'Language is required').max(60),
  audioLanguages: z.array(z.string().trim().max(40)).max(15).optional(),
  subtitleLanguages: z.array(z.string().trim().max(40)).max(15).optional(),
  region: z.string().trim().max(60).optional().or(z.literal('')),
  rating: z.coerce.number().min(0).max(10).optional(),
  contentRating: z.string().trim().max(40).optional().or(z.literal('')),
  maturityRating: z.string().trim().max(20).optional().or(z.literal('')),
  genres: z.array(z.string().trim().min(1).max(40)).max(10).optional().default(['General']),
  cast: z.array(z.string().trim().max(80)).max(25).optional(),
  director: z.string().trim().max(120).optional().or(z.literal('')),
  posterUrl: safeOptionalUrl,
  bannerUrl: safeOptionalUrl,
  accentColor: z.string().trim().max(24).optional().or(z.literal('')),
  trailerUrl: safeOptionalUrl,
  embedUrl: safeOptionalUrl,
  availabilityLabel: z.string().trim().max(120).optional().or(z.literal('')),
  scheduledReleaseAt: z.string().trim().max(40).optional().or(z.literal('')),
  downloadAllowed: z.boolean(),
  status: z.enum(['draft', 'published']),
  featured: z.boolean(),
  trending: z.boolean().optional(),
  popular: z.boolean().optional(),
  contentSource: z.string().trim().max(120).optional().or(z.literal('')),
  originalSourceUrl: safeOptionalUrl,
  rightsStatus: z.enum(['Licensed', 'Authorized', 'Unverified', 'Disputed', 'Removed']).optional(),
  authorizationEvidence: z.string().trim().max(1000).optional().or(z.literal('')),
  rightsNotes: z.string().trim().max(1000).optional().or(z.literal('')),
  availabilityStatus: z.enum(['active', 'disabled']).optional(),
});

export const seriesSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(160),
  description: z.string().trim().max(2000),
  year: z.coerce.number().int().min(1900).max(2100),
  language: z.string().trim().min(1, 'Language is required').max(60),
  region: z.string().trim().max(60).optional().or(z.literal('')),
  rating: z.coerce.number().min(0).max(10).optional(),
  maturityRating: z.string().trim().max(20).optional().or(z.literal('')),
  genres: z.array(z.string().trim().min(1).max(40)).min(1).max(10),
  cast: z.array(z.string().trim().max(80)).max(25).optional(),
  director: z.string().trim().max(120).optional().or(z.literal('')),
  posterUrl: safeOptionalUrl,
  bannerUrl: safeOptionalUrl,
  accentColor: z.string().trim().max(24).optional().or(z.literal('')),
  trailerUrl: safeOptionalUrl,
  status: z.enum(['draft', 'published']),
  featured: z.boolean(),
  trending: z.boolean().optional(),
});

export const categorySchema = z.object({
  name: z.string().trim().min(1).max(80),
  slug: z.string().trim().min(1).max(80),
  description: z.string().trim().max(400).optional().or(z.literal('')),
  imageUrl: safeOptionalUrl,
  accentColor: z.string().trim().max(24).optional().or(z.literal('')),
  order: z.coerce.number().int().min(0).max(1000),
});

export const bannerSchema = z.object({
  title: z.string().trim().min(1).max(140),
  subtitle: z.string().trim().max(400).optional().or(z.literal('')),
  ctaLabel: z.string().trim().max(40).optional().or(z.literal('')),
  imageUrl: safeOptionalUrl,
  targetType: z.enum(['movie', 'series']),
  targetId: z.string().trim().min(1).max(128),
  scheduledAt: z.string().trim().max(40).optional().or(z.literal('')),
  order: z.coerce.number().int().min(0).max(100),
  status: z.enum(['draft', 'published']),
});

export const profileUpdateSchema = z.object({
  fullName: z.string().trim().max(80).optional().or(z.literal('')),
  displayName: z.string().trim().min(1, 'Display name is required').max(80),
  bio: z.string().trim().max(300).optional().or(z.literal('')),
  photoURL: safeOptionalUrl,
  preferredQuality: z.enum(['360p', '480p', '720p', '1080p', 'Original']).optional(),
  wifiOnlyDownloads: z.boolean().optional(),
});

export const movieRequestSchema = z.object({
  contentType: z.enum(['movie', 'series']),
  title: z.string().trim().min(1, 'Movie or series name is required').max(160),
  releaseYear: z.coerce.number().int().min(1900, 'Enter a valid year (1900–2100)').max(2100, 'Enter a valid year (1900–2100)'),
  language: z.string().trim().min(1, 'Preferred language is required').max(60),
  genre: z.string().trim().max(80).optional().or(z.literal('')),
  description: z.string().trim().max(1500).optional().or(z.literal('')),
  additionalNotes: z.string().trim().max(600).optional().or(z.literal('')),
});

export const emailChangeSchema = z.object({
  newEmail: z.string().trim().email('Please enter a valid email address').max(180),
});

export const adminRoleSchema = z.object({
  uid: z.string().trim().min(4, 'Valid Firebase UID is required').max(128),
  email: z.string().trim().email('Valid email is required').max(180),
  displayName: z.string().trim().min(1, 'Display name is required').max(80),
  role: z.enum(['SUPER_ADMIN', 'ADMIN', 'CONTENT_MANAGER', 'USER_MANAGER', 'MODERATOR', 'ANALYST']),
  status: z.enum(['active', 'suspended', 'revoked']),
  notes: z.string().trim().max(300).optional().or(z.literal('')),
});

export const streamingSourceSchema = z.object({
  name: z.string().trim().min(1, 'Source name is required').max(120),
  contentType: z.enum(['movie', 'episode']),
  contentId: z.string().trim().min(1, 'Select associated movie or episode').max(128),
  contentTitle: z.string().trim().max(160).optional().or(z.literal('')),
  sourceType: z.enum(['iframe', 'html5']),
  url: z.string().trim().min(1, 'Streaming URL is required').max(500),
  quality: z.enum(['360p', '480p', '720p', '1080p', 'Original']).optional(),
  language: z.string().trim().max(60).optional().or(z.literal('')),
  priority: z.coerce.number().int().min(1).max(100),
  preferred: z.boolean(),
  enabled: z.boolean(),
});

export const platformSettingsSchema = z.object({
  siteName: z.string().trim().min(1).max(80),
  tagline: z.string().trim().max(160).optional().or(z.literal('')),
  description: z.string().trim().max(600).optional().or(z.literal('')),
  announcement: z.string().trim().max(400).optional().or(z.literal('')),
  logoUrl: safeOptionalUrl,
  faviconUrl: safeOptionalUrl,
  contactEmail: z.string().trim().max(180).optional().or(z.literal('')),
  approvedEmbedDomains: z.array(z.string().trim().min(1).max(120)).max(50),
  maxSimultaneousDownloads: z.coerce.number().int().min(1).max(10),
});

export const freePreviewSettingsSchema = z.object({
  enabled: z.boolean(),
  defaultDurationMinutes: z.coerce.number().int().min(1, 'Minimum duration is 1 minute').max(1440, 'Maximum duration is 24 hours (1440 minutes)'),
});

export const contentPreviewOverrideSchema = z.object({
  contentId: z.string().trim().min(1).max(128),
  contentType: z.enum(['movie', 'episode']),
  contentTitle: z.string().trim().max(160).optional().or(z.literal('')),
  enabled: z.boolean(),
  durationMinutes: z.coerce.number().int().min(1, 'Minimum duration is 1 minute').max(1440, 'Maximum duration is 24 hours (1440 minutes)'),
});

export const membershipPlanSchema = z.object({
  name: z.string().trim().min(2, 'Plan name is required').max(100),
  price: z.coerce.number().min(0, 'Price cannot be negative').max(100000),
  currency: z.string().trim().min(3).max(6).default('INR'),
  durationDays: z.coerce.number().int().min(1, 'Duration must be at least 1 day').max(3650),
  billingCycle: z.string().trim().min(1).max(40),
  benefits: z.array(z.string().trim().min(1).max(160)).min(1, 'Add at least one benefit').max(15),
  enabled: z.boolean(),
});

// Validates standard UPI VPA syntax (local@handle); does NOT prove account ownership.
export const UPI_ID_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;

export const upiPaymentSettingsSchema = z.object({
  enabled: z.boolean(),
  upiId: z
    .string()
    .trim()
    .max(120)
    .refine((v) => v === '' || UPI_ID_REGEX.test(v), 'Enter a valid UPI ID format (e.g., name@bank)'),
  accountDisplayName: z.string().trim().max(100).optional().or(z.literal('')),
  instructions: z.string().trim().max(1200).optional().or(z.literal('')),
  acceptedAmount: z.coerce.number().min(0).max(100000),
  membershipDurationDays: z.coerce.number().int().min(1).max(3650),
});

export const paymentRequestSchema = z.object({
  transactionId: z
    .string()
    .trim()
    .min(6, 'Enter a valid Transaction ID / UTR (min 6 characters)')
    .max(64)
    .regex(/^[a-zA-Z0-9._-]+$/, 'Transaction ID may only contain letters, numbers, dots, dashes, or underscores'),
  amountPaid: z.coerce.number().positive('Amount paid must be greater than 0').max(100000),
  paymentDate: z.string().trim().min(4, 'Select the payment date').max(40),
  note: z.string().trim().max(500).optional().or(z.literal('')),
});

export const grantPremiumSchema = z.object({
  userId: z.string().trim().min(4, 'Select a valid user').max(128),
  planId: z.string().trim().min(1).max(100),
  durationDays: z.coerce.number().int().min(1, 'Duration must be at least 1 day').max(3650),
  reason: z.string().trim().min(3, 'Provide a reason for this grant').max(300),
  adminNote: z.string().trim().max(500).optional().or(z.literal('')),
});

const safeHttpsOnlyUrl = z
  .string()
  .trim()
  .min(1, 'A valid HTTPS URL is required')
  .max(500)
  .refine((val) => {
    try {
      const parsed = new URL(val);
      return parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }, 'Enter a complete HTTPS URL (starting with https://)');

export const copyrightComplaintSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  email: z.string().trim().email('Enter a valid email address').max(180),
  representativeRole: z.enum(['owner', 'authorized_agent']),
  originalWork: z.string().trim().min(2, 'Describe the original copyrighted work').max(300),
  disputedUrl: safeHttpsOnlyUrl,
  ownershipProofText: z.string().trim().min(10, 'Provide proof of ownership or authorization details').max(1500),
  details: z.string().trim().min(20, 'Please provide at least 20 characters explaining the complaint').max(3000),
  declarationAccepted: z.literal(true, {
    message: 'You must accept the declaration of accuracy before submitting.',
  }),
});

export const contentRightsSchema = z.object({
  contentSource: z.string().trim().max(120).optional().or(z.literal('')),
  originalSourceUrl: safeOptionalUrl,
  embedUrl: safeOptionalUrl,
  rightsStatus: z.enum(['Licensed', 'Authorized', 'Unverified', 'Disputed', 'Removed']),
  authorizationEvidence: z.string().trim().max(1000).optional().or(z.literal('')),
  rightsNotes: z.string().trim().max(1000).optional().or(z.literal('')),
  availabilityStatus: z.enum(['active', 'disabled']),
});

export const legalContactSettingsSchema = z.object({
  siteName: z.string().trim().min(1, 'Website name is required').max(80),
  websiteUrl: safeOptionalUrl,
  supportEmail: z.string().trim().email('Enter a valid support email').max(180).optional().or(z.literal('')),
  copyrightEmail: z.string().trim().email('Enter a valid copyright email').max(180).optional().or(z.literal('')),
  businessContactInfo: z.string().trim().max(600).optional().or(z.literal('')),
});



