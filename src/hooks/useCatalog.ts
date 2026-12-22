import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addToMyList,
  fetchCategories,
  fetchMyList,
  fetchNotifications,
  fetchPlatformSettings,
  fetchPublishedBanners,
  fetchPublishedMovies,
  fetchPublishedSeries,
  fetchWatchHistory,
  fetchWatchProgress,
  removeFromMyList,
} from '../services/firestore';
import {
  fetchCommunityRequests,
  fetchMyMovieRequests,
  fetchReadNotificationIds,
  fetchUserVotedRequestIds,
} from '../services/requests';
import { useAuth } from '../contexts/AuthContext';
import { isMoviePubliclyStreamable } from '../services/legal';
import type { MediaKind } from '../types';

export function useMovies() {
  return useQuery({
    queryKey: ['movies', 'published'],
    queryFn: async () => {
      const rows = await fetchPublishedMovies(60);
      return rows.filter((m) => isMoviePubliclyStreamable(m));
    },
    staleTime: 60_000,
  });
}

export function useSeries() {
  return useQuery({
    queryKey: ['series', 'published'],
    queryFn: () => fetchPublishedSeries(40),
    staleTime: 60_000,
  });
}

export function useCategories() {
  return useQuery({
    queryKey: ['categories'],
    queryFn: fetchCategories,
    staleTime: 120_000,
  });
}

export function useBanners() {
  return useQuery({
    queryKey: ['banners', 'published'],
    queryFn: fetchPublishedBanners,
    staleTime: 60_000,
  });
}

export function usePlatformSettings() {
  return useQuery({
    queryKey: ['platformSettings'],
    queryFn: fetchPlatformSettings,
    staleTime: 120_000,
  });
}

export function useNotifications() {
  const { user, authReady } = useAuth();
  return useQuery({
    queryKey: ['notifications', user?.uid || 'guest'],
    queryFn: () => fetchNotifications(user?.uid),
    enabled: authReady,
    staleTime: 45_000,
  });
}

export function useMyList() {
  const { user, authReady } = useAuth();
  return useQuery({
    queryKey: ['myList', user?.uid],
    queryFn: () => fetchMyList(user!.uid),
    enabled: authReady && Boolean(user?.uid),
    staleTime: 30_000,
  });
}

export function useToggleMyList() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: {
      itemId: string;
      itemType: MediaKind;
      title: string;
      posterUrl?: string;
      year?: number;
      language?: string;
      rating?: number;
      isSaved: boolean;
    }) => {
      if (!user?.uid) throw new Error('Please sign in to save titles to My List.');
      if (params.isSaved) {
        await removeFromMyList(user.uid, params.itemId);
        return { saved: false };
      }
      await addToMyList({
        userId: user.uid,
        itemId: params.itemId,
        itemType: params.itemType,
        title: params.title,
        posterUrl: params.posterUrl || '',
        year: params.year,
        language: params.language,
        rating: params.rating,
      });
      return { saved: true };
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['myList', user?.uid] });
    },
  });
}

export function useWatchHistory() {
  const { user, authReady } = useAuth();
  return useQuery({
    queryKey: ['watchHistory', user?.uid],
    queryFn: () => fetchWatchHistory(user!.uid),
    enabled: authReady && Boolean(user?.uid),
    staleTime: 20_000,
  });
}

export function useWatchProgress() {
  const { user, authReady } = useAuth();
  return useQuery({
    queryKey: ['watchProgress', user?.uid],
    queryFn: () => fetchWatchProgress(user!.uid),
    enabled: authReady && Boolean(user?.uid),
    staleTime: 20_000,
  });
}

export function useMyMovieRequests() {
  const { user, authReady } = useAuth();
  return useQuery({
    queryKey: ['myMovieRequests', user?.uid],
    queryFn: () => fetchMyMovieRequests(user!.uid),
    enabled: authReady && Boolean(user?.uid),
    staleTime: 20_000,
  });
}

export function useCommunityRequests() {
  const { user, authReady } = useAuth();
  return useQuery({
    queryKey: ['communityRequests'],
    queryFn: () => fetchCommunityRequests(100),
    enabled: authReady && Boolean(user?.uid),
    staleTime: 20_000,
  });
}

export function useUserVotedRequestIds() {
  const { user, authReady } = useAuth();
  return useQuery({
    queryKey: ['requestVotes', user?.uid],
    queryFn: () => fetchUserVotedRequestIds(user!.uid),
    enabled: authReady && Boolean(user?.uid),
    staleTime: 20_000,
  });
}

export function useReadNotificationIds() {
  const { user, authReady } = useAuth();
  return useQuery({
    queryKey: ['notificationReads', user?.uid],
    queryFn: () => fetchReadNotificationIds(user!.uid),
    enabled: authReady && Boolean(user?.uid),
    staleTime: 30_000,
  });
}

