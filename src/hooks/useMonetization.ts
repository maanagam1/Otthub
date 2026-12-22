import { useQuery } from '@tanstack/react-query';
import {
  DEFAULT_FREE_PREVIEW_SETTINGS,
  DEFAULT_PREMIUM_PLAN,
  DEFAULT_UPI_SETTINGS,
  fetchContentPreviewOverride,
  fetchContentPreviewOverrides,
  fetchFreePreviewSettings,
  fetchMembershipPlans,
  fetchMyMembership,
  fetchMyPaymentRequests,
  fetchUpiPaymentSettings,
  resolveEntitlement,
} from '../services/monetization';

export function useFreePreviewSettings() {
  return useQuery({
    queryKey: ['monetization', 'freePreviewSettings'],
    queryFn: fetchFreePreviewSettings,
    staleTime: 60_000,
    placeholderData: DEFAULT_FREE_PREVIEW_SETTINGS,
  });
}

export function useContentPreviewOverrides(enabled = true) {
  return useQuery({
    queryKey: ['monetization', 'contentPreviewOverrides'],
    queryFn: fetchContentPreviewOverrides,
    staleTime: 60_000,
    enabled,
  });
}

export function useContentPreviewOverride(contentType: 'movie' | 'episode', contentId: string) {
  return useQuery({
    queryKey: ['monetization', 'override', contentType, contentId],
    queryFn: () => fetchContentPreviewOverride(contentType, contentId),
    enabled: Boolean(contentId),
    staleTime: 60_000,
  });
}

export function useMembershipPlans() {
  return useQuery({
    queryKey: ['monetization', 'membershipPlans'],
    queryFn: fetchMembershipPlans,
    staleTime: 120_000,
    placeholderData: [DEFAULT_PREMIUM_PLAN],
  });
}

export function useUpiPaymentSettings(enabled = true) {
  return useQuery({
    queryKey: ['monetization', 'upiSettings'],
    queryFn: fetchUpiPaymentSettings,
    enabled,
    staleTime: 60_000,
    placeholderData: DEFAULT_UPI_SETTINGS,
  });
}

export function useMyMembership(userId?: string) {
  const query = useQuery({
    queryKey: ['monetization', 'myMembership', userId],
    queryFn: () => (userId ? fetchMyMembership(userId) : Promise.resolve(null)),
    enabled: Boolean(userId),
    staleTime: 30_000,
  });
  const entitlement = resolveEntitlement(query.data);
  return { ...query, entitlement };
}

export function useMyPaymentRequests(userId?: string) {
  return useQuery({
    queryKey: ['monetization', 'myPaymentRequests', userId],
    queryFn: () => (userId ? fetchMyPaymentRequests(userId) : Promise.resolve([])),
    enabled: Boolean(userId),
    staleTime: 30_000,
  });
}
