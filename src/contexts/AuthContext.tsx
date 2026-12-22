import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  User,
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  inMemoryPersistence,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile as firebaseUpdateProfile,
  verifyBeforeUpdateEmail,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  ADMIN_BOOTSTRAP_EMAIL,
  auth,
  db,
  googleProvider,
  testConnection,
} from '../lib/firebase';
import { deleteStorageAssetSafely } from '../services/storage';
import { sanitizeUsername, syncPublicProfile, updateMyPresence } from '../services/chat';
import type { AdminRoleRecord, AdminRoleType, DownloadQuality, UserProfile } from '../types';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  adminRole: AdminRoleType | null;
  isBlocked: boolean;
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  requestEmailChange: (newEmail: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUserProfile: (updates: {
    fullName?: string;
    displayName: string;
    bio?: string;
    photoURL?: string;
    photoStoragePath?: string;
    preferredQuality?: DownloadQuality;
    wifiOnlyDownloads?: boolean;
  }) => Promise<void>;
  removeProfilePicture: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

async function resolveAdminRole(fbUser: User): Promise<AdminRoleType | null> {
  if (fbUser.emailVerified && fbUser.email?.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL.toLowerCase()) {
    return 'SUPER_ADMIN';
  }
  try {
    const roleSnap = await getDoc(doc(db, 'adminRoles', fbUser.uid));
    if (roleSnap.exists()) {
      const roleData = roleSnap.data() as AdminRoleRecord;
      if (roleData.status === 'active') return roleData.role;
      return null;
    }
  } catch {
    // Fall through to legacy admins check
  }
  try {
    const snap = await getDoc(doc(db, 'admins', fbUser.uid));
    if (snap.exists()) return 'ADMIN';
  } catch {
    // No legacy admin record
  }
  return null;
}

async function ensureUserProfileDoc(fbUser: User): Promise<UserProfile> {
  const ref = doc(db, 'users', fbUser.uid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    const existing = snap.data() as UserProfile;
    // Best-effort lastLoginAt stamp without blocking auth readiness
    void updateDoc(ref, {
      lastLoginAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);
    return existing;
  }
  const defaultName = (fbUser.displayName || fbUser.email?.split('@')[0] || 'Viewer').slice(0, 80);
  const newProfile: UserProfile = {
    uid: fbUser.uid,
    fullName: defaultName,
    displayName: defaultName,
    email: (fbUser.email || '').slice(0, 180),
    photoURL: fbUser.photoURL || '',
    photoStoragePath: '',
    role: 'USER',
    status: 'active',
    bio: '',
    preferredQuality: '720p',
    wifiOnlyDownloads: false,
  };
  await setDoc(ref, {
    ...newProfile,
    lastLoginAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return newProfile;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [adminRole, setAdminRole] = useState<AdminRoleType | null>(null);

  const loadUserState = useCallback(async (fbUser: User | null) => {
    setUser(fbUser);
    if (!fbUser) {
      setProfile(null);
      setAdminRole(null);
      setAuthReady(true);
      return;
    }
    try {
      const [userProf, role] = await Promise.all([
        ensureUserProfileDoc(fbUser),
        resolveAdminRole(fbUser),
      ]);
      setProfile(userProf);
      setAdminRole(role);
      void syncPublicProfile({
        uid: fbUser.uid,
        displayName: userProf.displayName || fbUser.displayName || 'Viewer',
        username: userProf.username || sanitizeUsername(userProf.displayName || fbUser.displayName || 'viewer', fbUser.uid),
        photoURL: userProf.photoURL || fbUser.photoURL || '',
        bio: userProf.bio || '',
      });
    } catch {
      setProfile({
        uid: fbUser.uid,
        displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Viewer',
        email: fbUser.email || '',
        photoURL: fbUser.photoURL || '',
        role: 'USER',
        status: 'active',
      });
      setAdminRole(
        fbUser.emailVerified && fbUser.email?.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL.toLowerCase()
          ? 'SUPER_ADMIN'
          : null
      );
    } finally {
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    testConnection();
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      void loadUserState(fbUser);
    });
    return unsubscribe;
  }, [loadUserState]);

  const loginWithGoogle = useCallback(async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await loadUserState(cred.user);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('DB_TIMEOUT')) {
        // If Firebase already authenticated the user before storage timed out, continue gracefully
        if (auth.currentUser) {
          await loadUserState(auth.currentUser);
          return;
        }
        // Fallback to non-IndexedDB persistence and retry once
        try {
          await setPersistence(auth, browserLocalPersistence);
        } catch {
          try {
            await setPersistence(auth, browserSessionPersistence);
          } catch {
            await setPersistence(auth, inMemoryPersistence);
          }
        }
        const retryCred = await signInWithPopup(auth, googleProvider);
        await loadUserState(retryCred.user);
        return;
      }
      throw err;
    }
  }, [loadUserState]);

  const loginWithEmail = useCallback(async (email: string, password: string) => {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    await loadUserState(cred.user);
  }, [loadUserState]);

  const registerWithEmail = useCallback(async (name: string, email: string, password: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (name.trim()) {
      await firebaseUpdateProfile(cred.user, { displayName: name.trim().slice(0, 80) });
    }
    try {
      await sendEmailVerification(cred.user);
    } catch {
      // Verification mail is best effort during registration
    }
    await loadUserState(cred.user);
  }, [loadUserState]);

  const resetPassword = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const resendVerification = useCallback(async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
  }, []);

  const requestEmailChange = useCallback(async (newEmail: string) => {
    if (!auth.currentUser) throw new Error('Not authenticated');
    await verifyBeforeUpdateEmail(auth.currentUser, newEmail.trim());
  }, []);

  const logout = useCallback(async () => {
    if (auth.currentUser) {
      await updateMyPresence({ userId: auth.currentUser.uid, online: false }).catch(() => undefined);
    }
    await signOut(auth);
    setUser(null);
    setProfile(null);
    setAdminRole(null);
  }, []);

  const updateUserProfile = useCallback(async (updates: {
    fullName?: string;
    displayName: string;
    bio?: string;
    photoURL?: string;
    photoStoragePath?: string;
    preferredQuality?: DownloadQuality;
    wifiOnlyDownloads?: boolean;
  }) => {
    if (!auth.currentUser) throw new Error('Not authenticated');
    const cleanDisplay = updates.displayName.trim().slice(0, 80);
    const cleanFull = (updates.fullName ?? profile?.fullName ?? cleanDisplay).trim().slice(0, 80);
    const nextPhotoURL = (updates.photoURL !== undefined ? updates.photoURL : profile?.photoURL || '').trim().slice(0, 500);
    const nextStoragePath = (updates.photoStoragePath !== undefined ? updates.photoStoragePath : profile?.photoStoragePath || '').trim().slice(0, 260);
    const prevStoragePath = profile?.photoStoragePath || '';

    await firebaseUpdateProfile(auth.currentUser, {
      displayName: cleanDisplay,
      photoURL: nextPhotoURL || null,
    });

    const payload: Record<string, unknown> = {
      fullName: cleanFull,
      displayName: cleanDisplay,
      bio: (updates.bio !== undefined ? updates.bio : profile?.bio || '').slice(0, 300),
      photoURL: nextPhotoURL,
      photoStoragePath: nextStoragePath,
      preferredQuality: updates.preferredQuality || profile?.preferredQuality || '720p',
      wifiOnlyDownloads: updates.wifiOnlyDownloads !== undefined ? Boolean(updates.wifiOnlyDownloads) : Boolean(profile?.wifiOnlyDownloads),
      updatedAt: serverTimestamp(),
    };

    await updateDoc(doc(db, 'users', auth.currentUser.uid), payload);

    void syncPublicProfile({
      uid: auth.currentUser.uid,
      displayName: cleanDisplay,
      username: profile?.username || sanitizeUsername(cleanDisplay, auth.currentUser.uid),
      photoURL: nextPhotoURL,
      bio: payload.bio as string,
    });

    if (prevStoragePath && prevStoragePath !== nextStoragePath) {
      await deleteStorageAssetSafely(prevStoragePath);
    }

    setProfile((prev) =>
      prev
        ? {
            ...prev,
            fullName: cleanFull,
            displayName: cleanDisplay,
            bio: payload.bio as string,
            photoURL: nextPhotoURL,
            photoStoragePath: nextStoragePath,
            preferredQuality: payload.preferredQuality as DownloadQuality,
            wifiOnlyDownloads: payload.wifiOnlyDownloads as boolean,
          }
        : prev
    );
  }, [profile]);

  const removeProfilePicture = useCallback(async () => {
    if (!auth.currentUser) throw new Error('Not authenticated');
    const prevStoragePath = profile?.photoStoragePath || '';
    await firebaseUpdateProfile(auth.currentUser, { photoURL: '' });
    await updateDoc(doc(db, 'users', auth.currentUser.uid), {
      photoURL: '',
      photoStoragePath: '',
      updatedAt: serverTimestamp(),
    });
    if (prevStoragePath) {
      await deleteStorageAssetSafely(prevStoragePath);
    }
    void syncPublicProfile({
      uid: auth.currentUser.uid,
      displayName: profile?.displayName || auth.currentUser.displayName || 'Viewer',
      username: profile?.username,
      photoURL: '',
      bio: profile?.bio || '',
    });
    setProfile((prev) =>
      prev ? { ...prev, photoURL: '', photoStoragePath: '' } : prev
    );
  }, [profile]);

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    await loadUserState(auth.currentUser);
  }, [loadUserState]);

  const isAdmin = Boolean(adminRole);
  const isSuperAdmin = adminRole === 'SUPER_ADMIN';
  const isBlocked =
    profile?.status === 'blocked' ||
    profile?.status === 'suspended' ||
    profile?.status === 'deleted';

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        isAdmin,
        isSuperAdmin,
        adminRole,
        isBlocked,
        loginWithGoogle,
        loginWithEmail,
        registerWithEmail,
        resetPassword,
        resendVerification,
        requestEmailChange,
        logout,
        updateUserProfile,
        removeProfilePicture,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
