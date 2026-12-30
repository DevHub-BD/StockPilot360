"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ApiError, apiClient } from "@/lib/api/client";
import type { AccessProfile } from "@/lib/permissions";

interface AccessContextValue {
  profile: AccessProfile | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

const AccessContext = createContext<AccessContextValue | null>(null);

function fetchAccessProfile() {
  return apiClient<AccessProfile>("/api/me");
}

export function AccessProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<AccessProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const currentProfile = await fetchAccessProfile();
      setProfile(currentProfile);
    } catch (cause) {
      setProfile(null);
      setError(
        cause instanceof ApiError || cause instanceof Error
          ? cause.message
          : "Unable to load your access profile.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchAccessProfile()
      .then((currentProfile) => {
        if (active) setProfile(currentProfile);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setProfile(null);
        setError(
          cause instanceof ApiError || cause instanceof Error
            ? cause.message
            : "Unable to load your access profile.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const value = useMemo(
    () => ({ profile, loading, error, refresh }),
    [profile, loading, error, refresh],
  );

  return (
    <AccessContext.Provider value={value}>
      {children}
    </AccessContext.Provider>
  );
}

export function useAccess() {
  const value = useContext(AccessContext);
  if (!value) {
    throw new Error("useAccess must be used within an AccessProvider.");
  }
  return value;
}
