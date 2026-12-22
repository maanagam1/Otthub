import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Bookmark,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Download,
  Edit3,
  Film,
  LogOut,
  MailCheck,
  Play,
  PlusCircle,
  Save,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useDownloads } from '../contexts/DownloadContext';
import {
  useMyList,
  useMyMovieRequests,
  useNotifications,
  useReadNotificationIds,
  useWatchHistory,
  useWatchProgress,
} from '../hooks/useCatalog';
import { useMyMembership } from '../hooks/useMonetization';
import { removeWatchHistoryItem } from '../services/firestore';
import { deleteStorageAssetSafely, uploadProfilePicture } from '../services/storage';
import { emailChangeSchema, profileUpdateSchema } from '../lib/validation';
import { formatFirestoreErrorMessage } from '../lib/firebase';
import { formatRelativeTime, formatTimestamp } from '../utils/format';
import { MediaCard } from '../components/cards/MediaCard';
import { PosterArtwork } from '../components/common/PosterArtwork';
import { UserAvatar } from '../components/common/UserAvatar';
import { ImageCropperModal } from '../components/common/ImageCropperModal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { MembershipSection } from '../components/profile/MembershipSection';
import type { DownloadQuality } from '../types';

export function MyListPage() {
  const { data: myList = [], isLoading } = useMyList();
  const savedIds = useMemo(() => new Set(myList.map((i) => i.itemId)), [myList]);

  return (
    <div className="min-h-screen max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-24 pb-20">
      <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mb-2">My List</h1>
      <p className="text-sm text-[#A1A1B5] mb-8">Movies and series synced privately to your account.</p>

      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="aspect-[2/3] rounded-xl bg-[#11111A] animate-pulse" />
          ))}
        </div>
      ) : myList.length === 0 ? (
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] py-16 text-center px-6">
          <Bookmark className="h-10 w-10 text-[#707089] mx-auto mb-3" />
          <h2 className="font-display text-lg font-semibold text-white">Your watchlist is empty</h2>
          <p className="mt-1.5 text-sm text-[#A1A1B5]">Bookmark movies and web series to access them anytime.</p>
          <Link to="/movies" className="mt-5 inline-block rounded-lg bg-[#8B5CF6] px-5 py-2.5 text-xs font-semibold text-white">
            Explore Movies
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-5">
          {myList.map((item) => (
            <MediaCard
              key={item.id}
              item={{
                id: item.itemId,
                kind: item.itemType,
                title: item.title,
                posterUrl: item.posterUrl,
                year: item.year,
                language: item.language,
                rating: item.rating,
              }}
              isSaved={savedIds.has(item.itemId)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function HistoryPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const { data: history = [], isLoading } = useWatchHistory();
  const { data: progress = [] } = useWatchProgress();

  const handleRemove = async (id: string) => {
    try {
      await removeWatchHistoryItem(id);
      void queryClient.invalidateQueries({ queryKey: ['watchHistory', user?.uid] });
      showToast('Removed from history', undefined, 'success');
    } catch (err) {
      showToast('Error', formatFirestoreErrorMessage(err), 'error');
    }
  };

  return (
    <div className="min-h-screen max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 pt-24 pb-20">
      <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mb-2">Watch History</h1>
      <p className="text-sm text-[#A1A1B5] mb-8">Pick up where you left off or review recently watched titles.</p>

      {progress.length > 0 && (
        <section className="mb-10">
          <h2 className="font-display text-lg font-semibold text-white mb-4">Continue Watching</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {progress.map((p) => (
              <Link
                key={p.id}
                to={p.itemType === 'movie' ? `/watch/movie/${p.itemId}` : `/watch/episode/${p.itemId}`}
                className="group rounded-xl bg-[#11111A] border border-white/[0.06] overflow-hidden hover:border-white/15 transition-colors"
              >
                <div className="relative aspect-video bg-[#171724]">
                  <PosterArtwork src={p.posterUrl} alt={p.title} title={p.title} variant="landscape" />
                  <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/20">
                    <div className="h-full bg-[#E50914]" style={{ width: `${Math.min(100, p.progressPercent)}%` }} />
                  </div>
                </div>
                <div className="p-3.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{p.title}</p>
                    <p className="text-xs text-[#8D8DA6] truncate tabular-nums">
                      {p.subtitle ? `${p.subtitle} · ` : ''}{Math.round(p.progressPercent)}% watched
                    </p>
                  </div>
                  <Play className="h-4 w-4 text-[#E50914] shrink-0 fill-current" />
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <h2 className="font-display text-lg font-semibold text-white mb-4">Recently Watched</h2>
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 rounded-xl bg-[#11111A] animate-pulse" />
          ))}
        </div>
      ) : history.length === 0 ? (
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] py-14 text-center">
          <Clock className="h-10 w-10 text-[#707089] mx-auto mb-3" />
          <p className="text-sm text-[#A1A1B5]">Titles you stream will automatically appear here.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {history.map((item) => (
            <div
              key={item.id}
              className="flex items-center gap-4 rounded-xl bg-[#11111A] border border-white/[0.06] p-3"
            >
              <Link
                to={item.itemType === 'movie' ? `/watch/movie/${item.itemId}` : `/watch/episode/${item.itemId}`}
                className="w-24 aspect-video rounded-lg overflow-hidden shrink-0 bg-[#171724]"
              >
                <PosterArtwork src={item.posterUrl} alt={item.title} title={item.title} variant="landscape" />
              </Link>
              <div className="flex-1 min-w-0">
                <Link
                  to={item.itemType === 'movie' ? `/watch/movie/${item.itemId}` : `/watch/episode/${item.itemId}`}
                  className="text-sm font-semibold text-white hover:text-[#C4B5FD] truncate block"
                >
                  {item.title}
                </Link>
                <p className="text-xs text-[#8D8DA6] truncate">
                  {item.subtitle ? `${item.subtitle} · ` : ''}{formatRelativeTime(item.watchedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleRemove(item.id)}
                aria-label="Remove from history"
                className="p-2 rounded-lg text-[#707089] hover:text-[#FCA5A5] hover:bg-[#E50914]/10"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ProfilePage() {
  const {
    user,
    profile,
    isAdmin,
    updateUserProfile,
    removeProfilePicture,
    requestEmailChange,
    resendVerification,
    logout,
  } = useAuth();
  const { showToast } = useToast();
  const { tasks } = useDownloads();
  const { data: myList = [] } = useMyList();
  const { data: history = [] } = useWatchHistory();
  const { data: myRequests = [] } = useMyMovieRequests();
  const { data: notifications = [] } = useNotifications();
  const { data: readIds = [] } = useReadNotificationIds();
  const { entitlement } = useMyMembership(user?.uid);
  const navigate = useNavigate();

  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState(profile?.fullName || profile?.displayName || user?.displayName || '');
  const [displayName, setDisplayName] = useState(profile?.displayName || user?.displayName || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [preferredQuality, setPreferredQuality] = useState<DownloadQuality>(profile?.preferredQuality || '720p');
  const [wifiOnlyDownloads, setWifiOnlyDownloads] = useState(Boolean(profile?.wifiOnlyDownloads));
  const [saving, setSaving] = useState(false);

  // Email change flow (secure Firebase verification)
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [sendingEmailChange, setSendingEmailChange] = useState(false);

  // Profile picture crop/upload modal
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarProgress, setAvatarProgress] = useState<number | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [removeConfirmOpen, setRemoveConfirmOpen] = useState(false);
  const [removingAvatar, setRemovingAvatar] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);

  const readSet = useMemo(() => new Set(readIds), [readIds]);
  const unreadCount = useMemo(
    () => notifications.filter((n) => !readSet.has(n.id)).length,
    [notifications, readSet]
  );

  const currentPhotoURL = profile?.photoURL || user?.photoURL || '';
  const currentFullName = profile?.fullName || profile?.displayName || user?.displayName || 'Viewer';
  const currentDisplayName = profile?.displayName || user?.displayName || 'Viewer';

  const startEditing = () => {
    setFullName(profile?.fullName || profile?.displayName || user?.displayName || '');
    setDisplayName(profile?.displayName || user?.displayName || '');
    setBio(profile?.bio || '');
    setPreferredQuality(profile?.preferredQuality || '720p');
    setWifiOnlyDownloads(Boolean(profile?.wifiOnlyDownloads));
    setEditing(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = profileUpdateSchema.safeParse({
      fullName,
      displayName,
      bio,
      preferredQuality,
      wifiOnlyDownloads,
    });
    if (!parsed.success) {
      showToast('Validation error', parsed.error.issues[0]?.message || 'Check your profile inputs.', 'error');
      return;
    }
    setSaving(true);
    try {
      await updateUserProfile({
        fullName: parsed.data.fullName || parsed.data.displayName,
        displayName: parsed.data.displayName,
        bio: parsed.data.bio,
        preferredQuality: parsed.data.preferredQuality,
        wifiOnlyDownloads: parsed.data.wifiOnlyDownloads,
      });
      setEditing(false);
      showToast('Profile updated', 'Your profile details were synchronized.', 'success');
    } catch (err) {
      showToast('Update failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarUpload = async (blob: Blob) => {
    if (!user) return;
    setAvatarUploading(true);
    setAvatarError(null);
    setAvatarProgress(0);
    let uploadedPath = '';
    try {
      const uploaded = await uploadProfilePicture(user.uid, blob, (pct) => {
        setAvatarProgress(pct);
      });
      uploadedPath = uploaded.storagePath;
      await updateUserProfile({
        displayName: currentDisplayName,
        fullName: currentFullName,
        photoURL: uploaded.downloadURL,
        photoStoragePath: uploaded.storagePath,
      });
      setAvatarModalOpen(false);
      showToast('Profile picture updated', 'Your new photo is synced across all devices.', 'success');
    } catch (err) {
      if (uploadedPath) {
        await deleteStorageAssetSafely(uploadedPath);
      }
      const msg = formatFirestoreErrorMessage(err);
      setAvatarError(msg);
      showToast('Upload failed', msg, 'error');
    } finally {
      setAvatarUploading(false);
      setAvatarProgress(null);
    }
  };

  const handleConfirmRemoveAvatar = async () => {
    setRemovingAvatar(true);
    try {
      await removeProfilePicture();
      setRemoveConfirmOpen(false);
      showToast('Default avatar restored', 'Your profile picture was removed.', 'info');
    } catch (err) {
      showToast('Failed to remove photo', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setRemovingAvatar(false);
    }
  };

  const handleEmailChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = emailChangeSchema.safeParse({ newEmail });
    if (!parsed.success) {
      showToast('Invalid email', parsed.error.issues[0]?.message || 'Enter a valid email.', 'error');
      return;
    }
    setSendingEmailChange(true);
    try {
      await requestEmailChange(parsed.data.newEmail);
      setEmailModalOpen(false);
      setNewEmail('');
      showToast(
        'Verification link sent',
        `Check ${parsed.data.newEmail} to confirm your email change.`,
        'success'
      );
    } catch (err) {
      showToast('Email update failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setSendingEmailChange(false);
    }
  };

  const handleCopyUid = () => {
    if (!user?.uid) return;
    void navigator.clipboard?.writeText(user.uid);
    setCopiedUid(true);
    setTimeout(() => setCopiedUid(false), 1800);
  };

  return (
    <div className="min-h-screen max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 pt-24 pb-24">
      {/* Hero Profile Card */}
      <div className="rounded-2xl bg-gradient-to-br from-[#141422] via-[#11111A] to-[#0D0D15] border border-white/[0.08] p-5 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="relative w-fit">
            <UserAvatar src={currentPhotoURL} name={currentDisplayName} size="xl" className="border-2 border-[#8B5CF6]/50 shadow-xl" />
            <button
              type="button"
              onClick={() => {
                setAvatarError(null);
                setAvatarModalOpen(true);
              }}
              aria-label="Change profile picture"
              className="absolute bottom-0 right-0 h-9 w-9 rounded-full bg-[#8B5CF6] hover:bg-[#7C3AED] border-2 border-[#11111A] flex items-center justify-center text-white shadow-lg transition-transform active:scale-95"
            >
              <Camera className="h-4 w-4" />
            </button>
          </div>

          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white truncate">
                {currentFullName}
              </h1>
              {isAdmin && (
                <span className="rounded-full bg-[#8B5CF6]/20 border border-[#8B5CF6]/40 px-2.5 py-0.5 text-[11px] font-semibold text-[#DDD6FE]">
                  Administrator
                </span>
              )}
              {entitlement.isPremiumActive && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                  <Crown className="h-3 w-3" />
                  {entitlement.tier === 'admin_grant' ? 'Premium (Grant)' : 'Premium'}
                </span>
              )}
            </div>
            <p className="text-sm text-[#A1A1B5] flex flex-wrap items-center gap-2">
              <span>@{currentDisplayName}</span>
              <span>·</span>
              <span className="truncate">{user?.email}</span>
              {user?.emailVerified && (
                <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Verified
                </span>
              )}
            </p>
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#707089] pt-0.5">
              <button
                type="button"
                onClick={handleCopyUid}
                className="inline-flex items-center gap-1.5 rounded-md bg-white/[0.04] hover:bg-white/[0.08] px-2 py-1 font-mono text-[11px] text-[#A1A1B5]"
                title="Copy User ID"
              >
                UID: {user?.uid?.slice(0, 12)}…
                {copiedUid ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              </button>
              <span>Joined {formatTimestamp(profile?.createdAt || user?.metadata?.creationTime)}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setAvatarError(null);
              setAvatarModalOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white transition-colors"
          >
            <Camera className="h-4 w-4" />
            Change Picture
          </button>

          {currentPhotoURL && (
            <button
              type="button"
              onClick={() => setRemoveConfirmOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 px-3.5 py-2 text-xs font-semibold text-[#D4D4E4]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove Photo
            </button>
          )}

          <button
            type="button"
            onClick={startEditing}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#171724] hover:bg-[#1E1E2E] border border-white/10 px-4 py-2 text-xs font-semibold text-white"
          >
            <Edit3 className="h-3.5 w-3.5" />
            Edit Profile
          </button>

          <button
            type="button"
            onClick={() => void logout().then(() => navigate('/'))}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914]/15 hover:bg-[#E50914]/25 border border-[#E50914]/30 px-4 py-2 text-xs font-semibold text-[#FCA5A5]"
          >
            <LogOut className="h-4 w-4" /> Sign Out
          </button>
        </div>
      </div>

      {/* Email Verification Prompt */}
      {user && !user.emailVerified && (
        <div className="mt-5 rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-200">
          <span className="inline-flex items-center gap-2">
            <MailCheck className="h-4 w-4 shrink-0" />
            Your email address is not verified yet. Verify it to unlock full security protections.
          </span>
          <button
            type="button"
            onClick={() => void resendVerification().then(() => showToast('Verification sent', 'Check your email inbox.', 'success'))}
            className="rounded-lg bg-amber-500/20 hover:bg-amber-500/30 px-3 py-1.5 font-semibold text-amber-100"
          >
            Resend Email
          </button>
        </div>
      )}

      {/* Quick Navigation Stats (easy mobile access to all modules) */}
      <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'My List', value: myList.length, to: '/my-list', icon: Bookmark },
          { label: 'Watch History', value: history.length, to: '/history', icon: Clock },
          { label: 'Downloads', value: tasks.length, to: '/downloads', icon: Download },
          { label: 'My Requests', value: myRequests.length, to: '/my-requests', icon: Film },
          { label: 'Request a Movie', value: '+', to: '/request', icon: PlusCircle },
          { label: 'Notifications', value: unreadCount > 0 ? `${unreadCount} new` : notifications.length, to: '/notifications', icon: Bell },
        ].map(({ label, value, to, icon: Icon }) => (
          <Link
            key={label}
            to={to}
            className="rounded-xl bg-[#11111A] border border-white/[0.06] hover:border-[#8B5CF6]/40 p-4 flex flex-col justify-between gap-3 transition-colors"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs text-[#8D8DA6]">{label}</p>
              <Icon className="h-4 w-4 text-[#8B5CF6]" />
            </div>
            <p className="font-display text-xl font-bold text-white tabular-nums">{value}</p>
          </Link>
        ))}
      </div>

      {/* Membership & Billing Status */}
      <div className="mt-6">
        <MembershipSection />
      </div>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Account Overview / Edit Profile Form */}
        <div className="lg:col-span-2 rounded-2xl bg-[#11111A] border border-white/[0.06] p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-display text-lg font-semibold text-white">
              {editing ? 'Edit Profile Details' : 'Account Details'}
            </h2>
            {!editing && (
              <button
                type="button"
                onClick={startEditing}
                className="text-xs font-semibold text-[#C4B5FD] hover:text-white"
              >
                Edit
              </button>
            )}
          </div>

          {editing ? (
            <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#A1A1B5] mb-1.5">Full Name</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full rounded-lg bg-[#171724] border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#8B5CF6]"
                  />
                </div>

                <div>
                  <label className="block text-xs text-[#A1A1B5] mb-1.5">Display Name *</label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full rounded-lg bg-[#171724] border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#8B5CF6]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#A1A1B5] mb-1.5">Bio</label>
                <textarea
                  rows={3}
                  maxLength={300}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tell us about your favorite genres..."
                  className="w-full rounded-lg bg-[#171724] border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#8B5CF6]"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <label className="block text-xs text-[#A1A1B5] mb-1.5">Preferred Download Quality</label>
                  <select
                    value={preferredQuality}
                    onChange={(e) => setPreferredQuality(e.target.value as DownloadQuality)}
                    className="w-full rounded-lg bg-[#171724] border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#8B5CF6]"
                  >
                    {(['360p', '480p', '720p', '1080p', 'Original'] as DownloadQuality[]).map((q) => (
                      <option key={q} value={q}>{q}</option>
                    ))}
                  </select>
                </div>
                <label className="flex items-center gap-3 pt-5 text-sm text-[#D4D4E4] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wifiOnlyDownloads}
                    onChange={(e) => setWifiOnlyDownloads(e.target.checked)}
                    className="h-4 w-4 accent-[#8B5CF6]"
                  />
                  Wi-Fi-only download preference
                </label>
              </div>

              <div className="pt-3 flex items-center gap-2.5">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-white transition-colors disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setEditing(false)}
                  className="rounded-lg bg-white/[0.06] hover:bg-white/[0.1] px-4 py-2.5 text-sm font-medium text-[#D4D4E4]"
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4 text-sm">
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="rounded-xl bg-[#171724] border border-white/[0.05] p-3.5">
                  <p className="text-[11px] text-[#8D8DA6]">Full Name</p>
                  <p className="text-white font-medium mt-0.5">{currentFullName}</p>
                </div>
                <div className="rounded-xl bg-[#171724] border border-white/[0.05] p-3.5">
                  <p className="text-[11px] text-[#8D8DA6]">Display Name</p>
                  <p className="text-white font-medium mt-0.5">{currentDisplayName}</p>
                </div>
                <div className="rounded-xl bg-[#171724] border border-white/[0.05] p-3.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] text-[#8D8DA6]">Email Address</p>
                    <p className="text-white font-medium mt-0.5 truncate">{user?.email || '—'}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEmailModalOpen(true)}
                    className="text-[11px] font-semibold text-[#C4B5FD] hover:text-white shrink-0"
                  >
                    Change
                  </button>
                </div>
                <div className="rounded-xl bg-[#171724] border border-white/[0.05] p-3.5">
                  <p className="text-[11px] text-[#8D8DA6]">Account Created</p>
                  <p className="text-white font-medium mt-0.5">
                    {formatTimestamp(profile?.createdAt || user?.metadata?.creationTime)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#171724] border border-white/[0.05] p-3.5 sm:col-span-2">
                  <p className="text-[11px] text-[#8D8DA6]">User ID (Read-only)</p>
                  <p className="text-xs font-mono text-[#D4D4E4] mt-1 break-all">{user?.uid}</p>
                </div>
              </div>
              {profile?.bio && (
                <div className="rounded-xl bg-[#171724] border border-white/[0.05] p-3.5">
                  <p className="text-[11px] text-[#8D8DA6]">Bio</p>
                  <p className="text-[#D4D4E4] mt-0.5 leading-relaxed">{profile.bio}</p>
                </div>
              )}
              <div className="flex flex-wrap gap-3 text-xs text-[#8D8DA6] pt-1">
                <span>Preferred Quality: <strong className="text-white">{profile?.preferredQuality || '720p'}</strong></span>
                <span>·</span>
                <span>Wi-Fi Only: <strong className="text-white">{profile?.wifiOnlyDownloads ? 'Enabled' : 'Off'}</strong></span>
              </div>
            </div>
          )}
        </div>

        {/* Recent Notifications Panel */}
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-semibold text-white">Notifications</h2>
            <Link to="/notifications" className="text-xs font-semibold text-[#C4B5FD] hover:text-white">
              View all
            </Link>
          </div>
          {notifications.length === 0 ? (
            <p className="text-xs text-[#8D8DA6]">No notifications right now.</p>
          ) : (
            <div className="space-y-3">
              {notifications.slice(0, 5).map((n) => (
                <Link
                  key={n.id}
                  to={n.targetUrl || '/notifications'}
                  className="block pb-3 border-b border-white/[0.05] last:border-0 hover:opacity-90"
                >
                  <p className="text-sm font-medium text-white flex items-center gap-2">
                    {!readSet.has(n.id) && <span className="h-2 w-2 rounded-full bg-[#E50914] shrink-0" />}
                    <span className="truncate">{n.title}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-[#A1A1B5] line-clamp-2">{n.message}</p>
                  <p className="mt-1 text-[11px] text-[#707089]">{formatRelativeTime(n.createdAt)}</p>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Secure Email Change Modal */}
      {emailModalOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <form
            onSubmit={(e) => void handleEmailChangeSubmit(e)}
            className="w-full max-w-md rounded-2xl bg-[#11111A] border border-white/10 p-6 space-y-4"
          >
            <h3 className="font-display text-lg font-semibold text-white">Update Email Address</h3>
            <p className="text-xs text-[#A1A1B5] leading-relaxed">
              For your security, Firebase will send a verification link to your new email address. Your account email updates only after you confirm it.
            </p>
            <input
              type="email"
              required
              maxLength={180}
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="new-email@example.com"
              className="w-full rounded-lg bg-[#171724] border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#8B5CF6]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEmailModalOpen(false)}
                className="rounded-lg bg-white/[0.06] hover:bg-white/[0.1] px-4 py-2 text-xs font-semibold text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sendingEmailChange}
                className="rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
              >
                {sendingEmailChange ? 'Sending...' : 'Send Verification Link'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Profile Picture Cropper & Uploader */}
      <ImageCropperModal
        open={avatarModalOpen}
        shape="circle"
        title="Update Profile Picture"
        subtitle="Crop your photo into a circular frame. Maximum size: 5 MB."
        confirmLabel="Upload & Save"
        initialImageSrc={null}
        uploadProgress={avatarProgress}
        busy={avatarUploading}
        error={avatarError}
        onClose={() => !avatarUploading && setAvatarModalOpen(false)}
        onConfirm={(blob) => handleAvatarUpload(blob)}
      />

      {/* Remove Photo Confirm Dialog */}
      <ConfirmDialog
        open={removeConfirmOpen}
        title="Remove Profile Picture?"
        description="Your uploaded photo will be removed and your account will revert to the default OTT HUB avatar."
        confirmLabel="Restore Default Avatar"
        destructive
        busy={removingAvatar}
        onConfirm={() => void handleConfirmRemoveAvatar()}
        onCancel={() => !removingAvatar && setRemoveConfirmOpen(false)}
      />
    </div>
  );
}
