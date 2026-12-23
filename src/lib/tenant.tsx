/**
 * Who the signed-in user is on our backend: active institution, role, and
 * the institutions they can switch between. Filled by AuthGate from /api/me.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { apiFetch, getActiveInstitutionId, setActiveInstitutionId } from "@/lib/api";
import { supabase } from "@/integrations/supabase/client";

export type Role = "student" | "evaluator" | "institution_admin" | "super_admin";

export interface MeResponse {
  email: string;
  isSuperAdmin: boolean;
  role: Role;
  memberships: { institutionId: string; name: string; slug: string; logoUrl: string | null; roles: Role[] }[];
  activeInstitution: { id: string; name: string; slug: string; logoUrl: string | null } | null;
}

const RANK: Record<Role, number> = { student: 1, evaluator: 2, institution_admin: 3, super_admin: 4 };

export const hasRole = (me: MeResponse | null, min: Role) => !!me && RANK[me.role] >= RANK[min];

export type TenantStatus = "loading" | "signed_out" | "ready" | "not_enrolled" | "error";

interface TenantContextValue {
  me: MeResponse | null;
  status: TenantStatus;
  error: string;
  switchInstitution: (id: string) => void;
  refresh: () => void;
}

export const TenantContext = createContext<TenantContextValue>({
  me: null,
  status: "signed_out",
  error: "",
  switchInstitution: () => {},
  refresh: () => {},
});

export const TenantProvider = ({ children }: { children: ReactNode }) => {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [status, setStatus] = useState<TenantStatus>("loading");
  const [error, setError] = useState("");
  const requestVersion = useRef(0);
  // The user whose access is loaded (or loading). Supabase reports an auth event whenever the
  // tab becomes visible again or the token is refreshed; for the same user those must not
  // reload access, because status "loading" unmounts the page (AuthGate) and its form.
  const loadedUserId = useRef<string | null>(null);
  const statusRef = useRef<TenantStatus>("loading");
  useEffect(() => { statusRef.current = status; }, [status]);

  const loadTenant = useCallback(async (authenticated: boolean) => {
    const version = ++requestVersion.current;
    if (!authenticated) {
      setMe(null);
      setError("");
      setStatus("signed_out");
      return;
    }

    setMe(null);
    setError("");
    setStatus("loading");
    try {
      const response = await apiFetch("/api/me");
      const body = await response.json().catch(() => ({}));
      if (response.status === 403 && body?.code === "NOT_ENROLLED") {
        if (version === requestVersion.current) {
          setError(body.error || "");
          setStatus("not_enrolled");
        }
        return;
      }
      if (!response.ok) throw new Error(body?.error || `HTTP ${response.status}`);

      const data = body as MeResponse;
      if (version !== requestVersion.current) return;
      if (data.activeInstitution && data.activeInstitution.id !== getActiveInstitutionId()) {
        setActiveInstitutionId(data.activeInstitution.id);
      }
      setMe(data);
      setStatus("ready");
    } catch (cause) {
      if (version !== requestVersion.current) return;
      console.error("TenantProvider: /api/me failed", cause);
      setError(cause instanceof Error ? cause.message : String(cause));
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const userId = session?.user?.id ?? null;
      // Same user, access loaded or loading: keep the page as it is. After an error, try again.
      if (userId && userId === loadedUserId.current && statusRef.current !== "error") return;
      loadedUserId.current = userId;
      void Promise.resolve().then(() => loadTenant(!!userId));
    });
    return () => {
      requestVersion.current += 1;
      subscription.unsubscribe();
    };
  }, [loadTenant]);

  const switchInstitution = useCallback((id: string) => {
    setActiveInstitutionId(id);
    window.location.reload();
  }, []);
  const refresh = useCallback(() => { void loadTenant(true); }, [loadTenant]);

  return (
    <TenantContext.Provider value={{ me, status, error, switchInstitution, refresh }}>
      {children}
    </TenantContext.Provider>
  );
};

export const useTenant = () => useContext(TenantContext);
