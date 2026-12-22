import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Clock, Crown, Lock, RefreshCw, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  useContentPreviewOverride,
  useFreePreviewSettings,
  useMembershipPlans,
  useMyMembership,
} from '../../hooks/useMonetization';
import {
  DEFAULT_PREMIUM_PLAN,
  formatCountdown,
  formatDurationLabel,
  heartbeatFreePreviewSession,
  resolveEffectivePreviewPolicy,
  startFreePreviewSession,
  stopFreePreviewSession,
} from '../../services/monetization';

interface FreePreviewGuardProps {
  contentId: string;
  contentType: 'movie' | 'episode';
  contentTitle?: string;
  children: React.ReactNode;
}

const HEARTBEAT_INTERVAL_SEC = 15;

export function FreePreviewGuard({
  contentId,
  contentType,
  contentTitle,
  children,
}: FreePreviewGuardProps) {
  const { user, authReady } = useAuth();
  const { data: globalSettings, isLoading: loadingGlobal } = useFreePreviewSettings();
  const { data: override, isLoading: loadingOverride } = useContentPreviewOverride(contentType, contentId);
  const { entitlement, isLoading: loadingMembership } = useMyMembership(user?.uid);
  const { data: plans = [DEFAULT_PREMIUM_PLAN] } = useMembershipPlans();

  const defaultPlan = useMemo(
    () => plans.find((p) => p.enabled && p.isDefault) || plans.find((p) => p.enabled) || DEFAULT_PREMIUM_PLAN,
    [plans]
  );

  const policy = useMemo(
    () => resolveEffectivePreviewPolicy(globalSettings, override),
    [globalSettings, override]
  );

  const [sessionState, setSessionState] = useState<'initializing' | 'active' | 'expired' | 'superseded' | 'error'>('initializing');
  const [allowedSeconds, setAllowedSeconds] = useState<number>(policy.allowedSeconds);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(policy.allowedSeconds);
  const [errorMsg, setErrorMsg] = useState('');

  const sessionIdRef = useRef<string>('');
  const pendingDeltaRef = useRef<number>(0);
  const lastSyncRef = useRef<number>(Date.now());
  const isMountedRef = useRef<boolean>(true);
  const activeKeyRef = useRef<string>('');

  const isChecking = !authReady || loadingGlobal || loadingOverride || (Boolean(user?.uid) && loadingMembership);
  const isBypassed = entitlement.isPremiumActive || !policy.enabled;

  const initSession = useCallback(async () => {
    if (!user?.uid || !contentId || isBypassed) return;
    const sessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    sessionIdRef.current = sessionId;
    pendingDeltaRef.current = 0;
    lastSyncRef.current = Date.now();
    setSessionState('initializing');
    setErrorMsg('');
    try {
      const res = await startFreePreviewSession({
        userId: user.uid,
        contentId,
        contentType,
        sessionId,
        policyAllowedSeconds: policy.allowedSeconds,
      });
      if (!isMountedRef.current) return;
      setAllowedSeconds(res.allowedSeconds);
      setRemainingSeconds(res.remainingSeconds);
      setSessionState(res.completed || res.remainingSeconds <= 0 ? 'expired' : 'active');
    } catch (err) {
      if (!isMountedRef.current) return;
      const msg = err instanceof Error ? err.message : 'Unable to start Free Preview session.';
      setErrorMsg(msg);
      setSessionState('error');
    }
  }, [user?.uid, contentId, contentType, isBypassed, policy.allowedSeconds]);

  // Start / reset preview session when content or user changes
  useEffect(() => {
    isMountedRef.current = true;
    const key = `${user?.uid || 'anon'}:${contentType}:${contentId}:${policy.allowedSeconds}:${isBypassed}`;
    if (!isChecking && !isBypassed && user?.uid && contentId && activeKeyRef.current !== key) {
      activeKeyRef.current = key;
      void initSession();
    }
    return () => {
      isMountedRef.current = false;
    };
  }, [isChecking, isBypassed, user?.uid, contentType, contentId, policy.allowedSeconds, initSession]);

  // Stop & flush usage when leaving page or tab closes
  useEffect(() => {
    if (!user?.uid || !contentId || isBypassed) return;
    const flushStop = () => {
      if (!sessionIdRef.current) return;
      const delta = Math.max(0, pendingDeltaRef.current);
      pendingDeltaRef.current = 0;
      void stopFreePreviewSession({
        userId: user.uid,
        contentId,
        sessionId: sessionIdRef.current,
        elapsedDeltaSeconds: delta,
      });
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden' && sessionIdRef.current && sessionState === 'active') {
        const delta = Math.max(0, pendingDeltaRef.current);
        pendingDeltaRef.current = 0;
        void heartbeatFreePreviewSession({
          userId: user.uid,
          contentId,
          sessionId: sessionIdRef.current,
          elapsedDeltaSeconds: delta,
        });
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', flushStop);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', flushStop);
      flushStop();
    };
  }, [user?.uid, contentId, isBypassed, sessionState]);

  // 1-second local display tick reconciled every 15s with server heartbeat
  useEffect(() => {
    if (isChecking || isBypassed || !user?.uid || sessionState !== 'active') return;

    const timer = window.setInterval(() => {
      pendingDeltaRef.current += 1;
      setRemainingSeconds((prev) => {
        const next = Math.max(0, prev - 1);
        if (next <= 0) {
          setSessionState('expired');
          const delta = pendingDeltaRef.current;
          pendingDeltaRef.current = 0;
          void stopFreePreviewSession({
            userId: user.uid,
            contentId,
            sessionId: sessionIdRef.current,
            elapsedDeltaSeconds: delta,
          });
        }
        return next;
      });

      if (pendingDeltaRef.current >= HEARTBEAT_INTERVAL_SEC) {
        const delta = pendingDeltaRef.current;
        pendingDeltaRef.current = 0;
        lastSyncRef.current = Date.now();
        void heartbeatFreePreviewSession({
          userId: user.uid,
          contentId,
          sessionId: sessionIdRef.current,
          elapsedDeltaSeconds: delta,
        }).then((res) => {
          if (!isMountedRef.current) return;
          if (res.superseded) {
            setSessionState('superseded');
            return;
          }
          if (res.allowedSeconds > 0) {
            setAllowedSeconds(res.allowedSeconds);
            setRemainingSeconds(res.remainingSeconds);
            if (res.completed || res.remainingSeconds <= 0) {
              setSessionState('expired');
            }
          }
        }).catch(() => undefined);
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isChecking, isBypassed, user?.uid, contentId, sessionState]);

  if (isChecking) {
    return (
      <div className="aspect-video w-full rounded-2xl bg-[#11111A] border border-white/[0.06] flex flex-col items-center justify-center gap-3">
        <div className="h-8 w-8 rounded-full border-2 border-[#E50914] border-t-transparent animate-spin" />
        <p className="text-xs text-[#A1A1B5]">Checking membership & preview access…</p>
      </div>
    );
  }

  // Active Premium or Admin Grant bypasses timer completely
  if (entitlement.isPremiumActive) {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#141420] border border-emerald-500/25 px-4 py-2.5 text-xs">
          <span className="inline-flex items-center gap-2 font-semibold text-emerald-300">
            <Crown className="h-3.5 w-3.5" />
            {entitlement.tier === 'admin_grant' ? 'Admin-Granted Premium Active' : 'OTT HUB Premium Active'}
          </span>
          <span className="text-[#A1A1B5]">
            Unlimited viewing · {entitlement.remainingDays} day{entitlement.remainingDays === 1 ? '' : 's'} remaining
          </span>
        </div>
        {children}
      </div>
    );
  }

  // Free Preview globally or individually disabled -> allow unlimited playback cleanly
  if (!policy.enabled) {
    return <>{children}</>;
  }

  // Guest user prompt when Free Preview is enabled
  if (!user?.uid) {
    return (
      <div className="aspect-video w-full rounded-2xl bg-gradient-to-br from-[#141422] via-[#0E0E17] to-[#1A0C12] border border-white/10 p-6 sm:p-10 flex flex-col items-center justify-center text-center">
        <div className="h-14 w-14 rounded-2xl bg-[#E50914]/15 border border-[#E50914]/35 flex items-center justify-center mb-4">
          <Lock className="h-7 w-7 text-[#FCA5A5]" />
        </div>
        <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
          Sign in to start your {formatDurationLabel(policy.durationMinutes)} Free Preview
        </h2>
        <p className="mt-2 max-w-md text-xs sm:text-sm text-[#A1A1B5]">
          Sign in with your account to track your preview allowance securely or upgrade to Premium for unlimited viewing.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/login"
            className="rounded-lg bg-[#E50914] hover:bg-[#F4111D] px-5 py-2.5 text-sm font-semibold text-white transition-colors"
          >
            Sign In
          </Link>
          <Link
            to="/premium"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B5CF6]/20 hover:bg-[#8B5CF6]/30 border border-[#8B5CF6]/40 px-5 py-2.5 text-sm font-semibold text-[#DDD6FE] transition-colors"
          >
            <Crown className="h-4 w-4" />
            Upgrade to Premium
          </Link>
        </div>
      </div>
    );
  }

  if (sessionState === 'initializing') {
    return (
      <div className="aspect-video w-full rounded-2xl bg-[#11111A] border border-white/[0.06] flex flex-col items-center justify-center gap-3">
        <div className="h-8 w-8 rounded-full border-2 border-[#8B5CF6] border-t-transparent animate-spin" />
        <p className="text-xs text-[#A1A1B5]">Starting Free Preview timer…</p>
      </div>
    );
  }

  if (sessionState === 'error') {
    return (
      <div className="aspect-video w-full rounded-2xl bg-[#14111A] border border-amber-500/30 p-6 sm:p-10 flex flex-col items-center justify-center text-center">
        <AlertTriangle className="h-10 w-10 text-amber-400 mb-3" />
        <h2 className="font-display text-lg sm:text-xl font-bold text-white">Preview Timer Unavailable</h2>
        <p className="mt-2 max-w-md text-xs sm:text-sm text-[#A1A1B5]">{errorMsg || 'Please retry to initialize your viewing session.'}</p>
        <div className="mt-5 flex flex-wrap gap-3 justify-center">
          <button
            type="button"
            onClick={() => void initSession()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/15 px-4 py-2 text-xs font-semibold text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </button>
          <Link
            to="/premium"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914] hover:bg-[#F4111D] px-4 py-2 text-xs font-semibold text-white"
          >
            <Crown className="h-3.5 w-3.5" /> Upgrade to Premium
          </Link>
        </div>
      </div>
    );
  }

  if (sessionState === 'superseded') {
    return (
      <div className="aspect-video w-full rounded-2xl bg-[#141422] border border-white/10 p-6 sm:p-10 flex flex-col items-center justify-center text-center">
        <ShieldCheck className="h-10 w-10 text-[#8B5CF6] mb-3" />
        <h2 className="font-display text-xl font-bold text-white">Preview Active on Another Device</h2>
        <p className="mt-2 max-w-md text-xs sm:text-sm text-[#A1A1B5]">
          Only one Free Preview session can run per title at a time. Resume here to continue your remaining preview ({formatCountdown(remainingSeconds)} left).
        </p>
        <div className="mt-5 flex flex-wrap gap-3 justify-center">
          <button
            type="button"
            onClick={() => void initSession()}
            className="rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Continue Here
          </button>
          <Link
            to="/premium"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914] hover:bg-[#F4111D] px-5 py-2.5 text-sm font-semibold text-white"
          >
            <Crown className="h-4 w-4" /> Get Unlimited Access
          </Link>
        </div>
      </div>
    );
  }

  // Expired -> unmount iframe completely & show Premium Upgrade screen
  if (sessionState === 'expired' || remainingSeconds <= 0) {
    return (
      <div className="aspect-video w-full rounded-2xl bg-gradient-to-br from-[#180C12] via-[#0D0D16] to-[#16102A] border border-[#E50914]/35 p-6 sm:p-10 flex flex-col items-center justify-center text-center">
        <div className="h-16 w-16 rounded-2xl bg-[#E50914]/15 border border-[#E50914]/40 flex items-center justify-center mb-4">
          <Crown className="h-8 w-8 text-[#FCA5A5]" />
        </div>
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
          Your Free Preview Has Ended
        </h2>
        <p className="mt-2.5 max-w-lg text-xs sm:text-sm text-[#C4C4D8] leading-relaxed">
          You have used your {formatDurationLabel(Math.round(allowedSeconds / 60))} free preview for{' '}
          <span className="text-white font-semibold">{contentTitle || 'this title'}</span>. Upgrade to{' '}
          <span className="text-white font-semibold">{defaultPlan.name}</span> for{' '}
          <span className="text-[#FCA5A5] font-semibold">
            {defaultPlan.currency === 'INR' ? '₹' : `${defaultPlan.currency} `}
            {defaultPlan.price} / {defaultPlan.billingCycle}
          </span>{' '}
          to continue watching with no timer limits.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/premium"
            className="inline-flex items-center gap-2 rounded-lg bg-[#E50914] hover:bg-[#F4111D] px-6 py-3 text-sm font-semibold text-white transition-colors"
          >
            <Crown className="h-4 w-4" />
            Upgrade to Premium — {defaultPlan.currency === 'INR' ? '₹' : `${defaultPlan.currency} `}{defaultPlan.price}
          </Link>
          <Link
            to="/"
            className="rounded-lg bg-white/10 hover:bg-white/15 px-5 py-3 text-sm font-semibold text-white transition-colors"
          >
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  const isWarning1m = remainingSeconds <= 60;
  const isWarning5m = remainingSeconds <= 300 && remainingSeconds > 60;
  const progressPct = allowedSeconds > 0 ? Math.min(100, Math.max(0, ((allowedSeconds - remainingSeconds) / allowedSeconds) * 100)) : 0;

  return (
    <div className="space-y-3">
      {/* Elapsed-session Free Preview bar above the untouched player */}
      <div
        className={`rounded-xl border px-4 py-3 transition-colors ${
          isWarning1m
            ? 'bg-[#E50914]/15 border-[#E50914]/45'
            : isWarning5m
            ? 'bg-amber-500/12 border-amber-500/35'
            : 'bg-[#12121D] border-white/10'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Clock
              className={`h-4 w-4 shrink-0 ${
                isWarning1m ? 'text-[#FCA5A5]' : isWarning5m ? 'text-amber-300' : 'text-[#C4B5FD]'
              }`}
            />
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-semibold text-white tabular-nums">
                Free Preview:{' '}
                <span className={isWarning1m ? 'text-[#FCA5A5]' : isWarning5m ? 'text-amber-300' : 'text-[#DDD6FE]'}>
                  {formatCountdown(remainingSeconds)} remaining
                </span>{' '}
                <span className="text-[11px] font-normal text-[#A1A1B5]">
                  (of {formatDurationLabel(Math.round(allowedSeconds / 60))})
                </span>
              </p>
              <p className="text-[11px] text-[#9A9AB2]">
                {isWarning1m
                  ? 'Less than 1 minute left — upgrade now for uninterrupted viewing.'
                  : isWarning5m
                  ? 'Less than 5 minutes left in your free preview session.'
                  : 'Session countdown tracks elapsed time while this player is open.'}
              </p>
            </div>
          </div>

          <Link
            to="/premium"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914] hover:bg-[#F4111D] px-3.5 py-2 text-xs font-semibold text-white shrink-0 transition-colors"
          >
            <Crown className="h-3.5 w-3.5" />
            Upgrade — {defaultPlan.currency === 'INR' ? '₹' : `${defaultPlan.currency} `}{defaultPlan.price}
          </Link>
        </div>

        <div className="mt-2.5 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
          <div
            className={`h-full transition-all duration-1000 ${
              isWarning1m ? 'bg-[#E50914]' : isWarning5m ? 'bg-amber-400' : 'bg-[#8B5CF6]'
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Existing AuthorizedPlayer (iframe untouched) */}
      {children}
    </div>
  );
}
