import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { callCloudFunction, firebaseAuth, firestoreDb } from '@/services/firebase/config';
import { logoutUser } from '@/services/auth/authService';
import type { UserProfile, UserRole } from '@/types/domain';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  role: UserRole;
  loading: boolean;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [claimRole, setClaimRole] = useState<UserRole>('user');
  const [loading, setLoading] = useState(true);

  const syncUser = useCallback(async (firebaseUser: User) => {
    try {
      const tokenRes = await firebaseUser.getIdTokenResult();
      const tokenRole = tokenRes.claims.role;
      if (tokenRole === 'admin' || tokenRole === 'organizer' || tokenRole === 'user') {
        setClaimRole(tokenRole);
      } else {
        setClaimRole('user');
      }

      const pendingRole =
        typeof window !== 'undefined' &&
        window.sessionStorage.getItem('seatura_pending_role') === 'organizer'
          ? 'organizer'
          : 'user';

      // Ensure user profile exists on first login (preserving signup role race safely)
      const res = await callCloudFunction<
        { displayName: string; photoURL?: string | null; requestedRole?: 'user' | 'organizer' },
        { profile: UserProfile }
      >('registerUserProfile', {
        displayName:
          firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Member',
        photoURL: firebaseUser.photoURL,
        requestedRole: pendingRole,
      });
      setProfile(res.profile);
      if (res.profile.role === 'organizer') {
        setClaimRole('organizer');
      } else if (res.profile.role === 'admin') {
        setClaimRole('admin');
      }
    } catch {
      // Profile subscription below will also populate if already created
    }
  }, []);

  useEffect(() => {
    if (!firebaseAuth) {
      setLoading(false);
      return;
    }

    let unsubProfile: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(firebaseAuth, async (firebaseUser) => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }

      setUser(firebaseUser);

      if (!firebaseUser) {
        setProfile(null);
        setClaimRole('user');
        setLoading(false);
        return;
      }

      setLoading(true);
      await syncUser(firebaseUser);

      if (firestoreDb) {
        unsubProfile = onSnapshot(doc(firestoreDb, 'users', firebaseUser.uid), (snap) => {
          if (snap.exists()) {
            setProfile(snap.data() as UserProfile);
          }
          setLoading(false);
        });
      } else {
        setLoading(false);
      }
    });

    return () => {
      unsubAuth();
      if (unsubProfile) unsubProfile();
    };
  }, [syncUser]);

  const effectiveRole: UserRole =
    claimRole === 'admin'
      ? 'admin'
      : claimRole === 'organizer' || profile?.role === 'organizer'
        ? 'organizer'
        : 'user';

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    await user.getIdToken(true);
    await syncUser(user);
  }, [user, syncUser]);

  const logout = useCallback(async () => {
    await logoutUser();
    setUser(null);
    setProfile(null);
    setClaimRole('user');
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        role: effectiveRole,
        loading,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return ctx;
}

