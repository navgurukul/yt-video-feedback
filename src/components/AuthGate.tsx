import React, { useEffect, useState, useContext } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import ApiKeyModal from "@/components/ApiKeyModal";
import { ApiKeyContext } from "@/App";
import { setActiveInstitutionId } from "@/lib/api";
import { useTenant } from "@/lib/tenant";

const AuthGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);
  const { apiKey, setApiKey } = useContext(ApiKeyContext);
  const { status: tenantStatus, error: tenantError, refresh: refreshTenant } = useTenant();

  useEffect(() => {
    let mounted = true;

    const init = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!mounted) return;
        setUser(user);

        // Don't show modal on initial load if API key already exists
        // Only the onAuthStateChange will trigger the modal for new logins
      } catch (err) {
        console.error("AuthGate: getUser error", err);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    init();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);

      // Show API key modal only when user signs in (new login) and API key is not set
      if (event === 'SIGNED_IN' && session?.user && !apiKey) {
        setShowApiKeyModal(true);
      }
    });

    return () => {
      mounted = false;
      try { subscription.unsubscribe(); } catch {}
    };
  }, [apiKey]);

  const handleApiKeySubmit = (key: string) => {
    setApiKey(key);
    setShowApiKeyModal(false);
  };

  const startGoogle = async () => {
    try {
      await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: window.location.href, scopes: "https://www.googleapis.com/auth/youtube.upload" },
      });
    } catch (err) {
      console.error("AuthGate: signInWithOAuth error", err);
    }
  };

  const signOut = async () => {
    setActiveInstitutionId(null);
    await supabase.auth.signOut();
  };

  // While loading, render nothing (or a spinner). When user not present, show blocking prompt.
  if (loading) return null;

  if (!user) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/90 p-4">
        <div className="max-w-md w-full bg-card border-4 border-foreground p-8 rounded-lg shadow-brutal text-center">
          <h2 className="text-2xl font-black mb-4">Login Required 🔐</h2>
          <p className="mb-6 font-bold">Please sign in with your institution's Google account to continue.</p>
          <div className="flex gap-4 justify-center">
            <Button variant="outline" onClick={startGoogle}>Sign in with Google</Button>
          </div>
          <Link className="mt-4 inline-block font-bold underline" to="/roadmap">Explore My Goal Achiever</Link>
        </div>
      </div>
    );
  }

  if (tenantStatus === "loading" || tenantStatus === "signed_out") return null;

  if (tenantStatus === "not_enrolled" || tenantStatus === "error") {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/90 p-4">
        <div className="max-w-md w-full bg-card border-4 border-foreground p-8 rounded-lg shadow-brutal text-center">
          <h2 className="text-2xl font-black mb-4">
            {tenantStatus === "not_enrolled" ? "Not set up yet 🏫" : "Couldn't reach the server ⚠️"}
          </h2>
          <p className="mb-2 font-bold">
            {tenantStatus === "not_enrolled"
              ? "Your institution isn't set up yet — contact your admin."
              : "We couldn't check your access. Please try again in a moment."}
          </p>
          <p className="text-sm text-muted-foreground mb-6">
            Signed in as <strong>{user.email}</strong>
            {tenantStatus === "error" && tenantError ? <><br />({tenantError})</> : null}
          </p>
          <div className="flex gap-4 justify-center">
            {tenantStatus === "error" && <Button onClick={refreshTenant}>Try again</Button>}
            <Button variant="outline" onClick={signOut}>Use another account</Button>
          </div>
          {tenantStatus === "not_enrolled" && <Link className="mt-4 inline-block font-bold underline" to="/roadmap">Use the public learner roadmap</Link>}
        </div>
      </div>
    );
  }

  return (
    <>
      <ApiKeyModal
        isOpen={showApiKeyModal}
        onSubmit={handleApiKeySubmit}
        onClose={() => setShowApiKeyModal(false)}
      />
      {children}
    </>
  );
};

export default AuthGate;
