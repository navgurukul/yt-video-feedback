import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import YoutubeFeedback from "./pages/YoutubeFeedback";
import RoadmapBuilder from "./pages/RoadmapBuilder";
import RoadmapReview from "./pages/RoadmapReview";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import VideoAnalyzer from "./pages/VideoAnalyzer";
import AnalysisResults from "./pages/AnalysisResults";
import History from "./pages/History";
import AllEvaluations from "./pages/AllEvaluations";
import ManualEvaluation from "./pages/ManualEvaluation";
import NotFound from "./pages/NotFound";
import AdminPage from "./pages/admin/AdminPage";
import SuperAdminPage from "./pages/admin/SuperAdminPage";
import { useEffect, useState, createContext } from "react";
import { supabase } from "@/integrations/supabase/client";
import AuthGate from "@/components/AuthGate";
import { TenantProvider } from "@/lib/tenant";

const queryClient = new QueryClient();
const YOUTUBE_AUTH_RETURN_KEY = "youtube_upload_return_to";

// Create context for API key
export const ApiKeyContext = createContext<{
  apiKey: string | null;
  setApiKey: (key: string) => void;
}>({
  apiKey: null,
  setApiKey: () => {},
});

const App = () => {
  const [apiKey, setApiKey] = useState<string | null>(() => {
    // Initialize from localStorage
    return localStorage.getItem('gemini_api_key');
  });

  // Update localStorage whenever apiKey changes
  const handleSetApiKey = (key: string) => {
    setApiKey(key);
    localStorage.setItem('gemini_api_key', key);
  };

  useEffect(() => {
    // Remove legacy auth diagnostics, which may contain callback URLs or session data.
    try { localStorage.removeItem('supabase_auth_debug'); } catch { /* storage unavailable */ }

    // If the app is loaded with OAuth callback params, let Supabase process them
    const href = window.location.href;
    const isCallback = href.includes("access_token=") || href.includes("code=") || href.includes("error=");
    if (isCallback) {
      (async () => {
        try {
          // Supabase processes the callback; don't log or persist the URL or session.
          await supabase.auth.getUser();
        } catch (e) {
          console.error("App: OAuth callback could not be processed");
        }

        // remove query/hash params from URL to keep it clean
        try {
          const clean = window.location.origin + window.location.pathname;
          window.history.replaceState({}, document.title, clean);
        } catch {
          // Ignore URL cleanup failures; never log callback URLs because they may contain credentials.
        }

        const returnTo = sessionStorage.getItem(YOUTUBE_AUTH_RETURN_KEY);
        sessionStorage.removeItem(YOUTUBE_AUTH_RETURN_KEY);
        if (returnTo === "/roadmap") {
          window.location.replace(`${window.location.origin}${returnTo}`);
        }
      })();
    }
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ApiKeyContext.Provider value={{ apiKey, setApiKey: handleSetApiKey }}>
          <TenantProvider>
            <Routes>
              <Route path="/privacy" element={<PrivacyPolicy />} />
              <Route path="/roadmap" element={<RoadmapBuilder />} />
              <Route path="/roadmap-review" element={<AuthGate><RoadmapReview /></AuthGate>} />
              <Route path="/" element={<AuthGate><Index /></AuthGate>} />
              <Route path="/video-analyzer" element={<AuthGate><VideoAnalyzer /></AuthGate>} />
              <Route path="/history" element={<AuthGate><History /></AuthGate>} />
              <Route path="/all-evaluations" element={<AuthGate><AllEvaluations /></AuthGate>} />
              <Route path="/manual-evaluation" element={<AuthGate><ManualEvaluation /></AuthGate>} />
              <Route path="/analysis-results" element={<AuthGate><AnalysisResults /></AuthGate>} />
              <Route path="/yt-feedback" element={<AuthGate><YoutubeFeedback /></AuthGate>} />
              <Route path="/admin" element={<AuthGate><AdminPage /></AuthGate>} />
              <Route path="/super-admin" element={<AuthGate><SuperAdminPage /></AuthGate>} />
              <Route path="*" element={<AuthGate><NotFound /></AuthGate>} />
            </Routes>
          </TenantProvider>
        </ApiKeyContext.Provider>
      </BrowserRouter>
    </QueryClientProvider>
  );
};

export default App;
