"use client";

import { createContext, useCallback, useContext, useEffect, useReducer, useRef, useState } from "react";
import { onAuthStateChanged, signOut as fbSignOut, type User } from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import { NO_ACCESS, membershipOf } from "@/lib/access/client";

interface AuthCtx {
  user: User | null;
  loading: boolean;
  isAdmin: boolean;
  /** May reword the app's text: editors and admins. */
  isEditor: boolean;
  /** Invited, or here since before invitations. An account without this has no access (the server and the database rules refuse it too). */
  isMember: boolean;
  emailVerified: boolean;
  reloadUser: () => Promise<void>;
  /** Read the session's access again — after an invitation is accepted. */
  refreshAccess: () => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthCtx>({
  user: null, loading: true, ...NO_ACCESS, emailVerified: false,
  reloadUser: async () => {}, refreshAccess: async () => {}, signOut: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [access, setAccess] = useState(NO_ACCESS);
  // Lets us force a re-render after user.reload() (which mutates the user in place).
  const [, force] = useReducer((x) => x + 1, 0);
  // Only the latest check may write: a slow answer for an earlier session, or from before an invitation, is dropped.
  const run = useRef(0);

  const readAccess = useCallback(async (u: User | null) => {
    const mine = ++run.current;
    setUser(u);
    if (u) setLoading(true);
    const next = u ? await membershipOf(u) : NO_ACCESS;
    if (mine !== run.current) return;
    setAccess(next);
    setLoading(false);
  }, []);

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => void readAccess(u));
  }, [readAccess]);

  async function reloadUser() {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    setUser(auth.currentUser);
    force();
  }

  return (
    <Ctx.Provider value={{
      user, loading, ...access,
      emailVerified: !!user?.emailVerified,
      reloadUser,
      refreshAccess: () => readAccess(auth.currentUser),
      signOut: () => fbSignOut(auth),
    }}>
      {children}
    </Ctx.Provider>
  );
}

export const useAuth = () => useContext(Ctx);
