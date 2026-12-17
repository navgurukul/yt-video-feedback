/**
 * @fileoverview Main application header with authentication state
 * @module components/Header
 */

import { useState, useEffect, useContext } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { MessageSquareQuote, LogOut, Key, Menu, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { ApiKeyContext } from "@/App";
import { ApiKeyModal } from "@/components/ApiKeyModal";
import { useTenant, hasRole } from "@/lib/tenant";

/**
 * Header Component
 * 
 * Displays the main navigation bar with logo, navigation links, and auth status.
 * Manages user authentication state and provides logout functionality.
 * 
 * @returns {JSX.Element} Application header component
 */
export const Header = () => {
  const [user, setUser] = useState<any>(null);
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const { apiKey, setApiKey } = useContext(ApiKeyContext);
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { me, switchInstitution } = useTenant();
  const institution = me?.activeInstitution;
  const switchable = (me?.memberships?.length ?? 0) > 1 || !!me?.isSuperAdmin;
  const canSeeAll = hasRole(me, "evaluator");
  const canAdmin = hasRole(me, "institution_admin");
  const isSuper = !!me?.isSuperAdmin;

  useEffect(() => {
    checkUser();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  /**
   * Fetches and sets current user from Supabase
   * @async
   */
  const checkUser = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    setUser(user);
  };

  /**
   * Handles user logout and redirects to home page
   * @async
   */
  const handleLogout = async () => {
    await supabase.auth.signOut();
    toast({
      title: "Logged out! 👋",
      description: "See you next time",
    });
    window.location.href = "/";
  };

  const handleGoogleSignIn = async () => {
    try {
      setLoading(true);
      await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.href } });
    } catch (error: any) {
      toast({ title: "Error", description: error?.message || "Google sign-in failed", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  /**
   * Handles API key management - opens modal to change/clear API key
   */
  const handleApiKeyManagement = () => {
    setShowApiKeyModal(true);
  };

  /**
   * Handles removing the API key
   */
  const handleRemoveApiKey = () => {
    setApiKey('');
    localStorage.removeItem('gemini_api_key');
    setShowApiKeyModal(false);
    toast({
      title: "API Key Removed! 🗑️",
      description: "You'll need to enter a new API key for evaluations",
    });
  };

  /**
   * Handles API key modal submission
   */
  const handleApiKeySubmit = (newApiKey: string) => {
    setApiKey(newApiKey);
    setShowApiKeyModal(false);
    toast({
      title: "API Key Updated! ✅",
      description: "Your new API key has been saved",
    });
  };

  return (
    <>
      <header className="border-b-4 border-foreground bg-card relative">
        <div className="container mx-auto grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-4 2xl:grid-cols-[auto_minmax(0,1fr)_auto] 2xl:gap-4">
          <div className="flex min-w-0 items-center gap-3 md:gap-4">
            <Link to="/" className="group flex shrink-0 items-center gap-2 md:gap-3">
              <div className="bg-primary border-4 border-foreground p-2 shadow-brutal-sm group-hover:translate-x-1 group-hover:translate-y-1 group-hover:shadow-none group-hover:rotate-3 transition-all duration-300">
                <MessageSquareQuote className="w-5 h-5 md:w-6 md:h-6 group-hover:scale-110 transition-transform" />
              </div>
              <span className="whitespace-nowrap text-lg font-black uppercase tracking-tight group-hover:scale-105 transition-transform md:text-xl 2xl:text-2xl">
                Feedback<span className="text-primary">Hub</span> 💬
              </span>
            </Link>
            {/* Active institution (name + logo); switcher when the user has several */}
            {institution && (
              <div className="hidden min-w-0 max-w-[180px] shrink items-center gap-2 border-2 border-foreground bg-background px-2 py-1 lg:flex" title={institution.name}>
                {institution.logoUrl && (
                  <img src={institution.logoUrl} alt="" className="h-6 w-6 shrink-0 object-contain" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />
                )}
                {switchable && me && me.memberships.length > 1 ? (
                  <select
                    aria-label="Switch institution"
                    className="min-w-0 max-w-[130px] truncate bg-transparent text-sm font-bold focus:outline-none"
                    value={institution.id}
                    onChange={(e) => switchInstitution(e.target.value)}
                  >
                    {me.memberships.map((m) => (
                      <option key={m.institutionId} value={m.institutionId}>{m.name}</option>
                    ))}
                  </select>
                ) : (
                  <span className="min-w-0 max-w-[140px] truncate text-sm font-bold">{institution.name}</span>
                )}
              </div>
            )}
          </div>

          {/* Desktop navigation */}
          <nav className="hidden min-w-0 max-w-full flex-wrap content-center items-center justify-center gap-x-3 gap-y-1 px-2 2xl:flex">
            <Link to="/" className="whitespace-nowrap text-sm font-bold hover:text-primary transition-colors">Home</Link>
            <Link to="/video-analyzer" className="whitespace-nowrap text-sm font-bold hover:text-primary transition-colors">Analyzer</Link>
            <Link to="/roadmap" className="whitespace-nowrap text-sm font-bold hover:text-primary transition-colors">My Goal Achiever</Link>
            <Link to="/history" className="whitespace-nowrap text-sm font-bold hover:text-primary transition-colors">History</Link>
            {canSeeAll && <Link to="/all-evaluations" className="whitespace-nowrap text-sm font-bold hover:text-primary transition-colors">All Evaluations</Link>}
            {canAdmin && <Link to="/admin" className="whitespace-nowrap text-sm font-bold hover:text-primary transition-colors">Admin</Link>}
            {isSuper && <Link to="/super-admin" className="whitespace-nowrap text-sm font-bold hover:text-primary transition-colors">Super Admin</Link>}
          </nav>
          
          <div className="flex shrink-0 items-center gap-2 md:gap-3">
            {/* Mobile Menu Toggle */}
            <Button 
              variant="outline" 
              size="sm"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="2xl:hidden"
              aria-label={isMobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={isMobileMenuOpen}
              aria-controls="mobile-navigation"
            >
              {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </Button>

            {/* Desktop API Key Button */}
            <Button 
              variant="outline" 
              size="sm" 
              onClick={handleApiKeyManagement}
              className={`hidden 2xl:flex gap-2 ${apiKey ? 'border-green-500 text-green-700 hover:bg-green-50' : 'border-orange-500 text-orange-700 hover:bg-orange-50'}`}
              title={apiKey ? "API Key Set - Click to Manage" : "No API Key - Click to Set"}
            >
              <Key className={`w-4 h-4 ${apiKey ? 'text-green-600' : 'text-orange-600'}`} />
              <span>
                {apiKey ? "API Key" : "Set API Key"}
              </span>
              {apiKey && (
                <div className="w-2 h-2 bg-green-500 rounded-full ml-1" title="API Key Active" />
              )}
            </Button>

            {/* Desktop User Controls */}
            {user ? (
              <div className="hidden 2xl:flex items-center gap-3">
                <span className="font-bold text-sm truncate max-w-[150px]">
                  {user.email}
                </span>
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={handleLogout}
                  className="gap-2 whitespace-nowrap"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Logout</span>
                </Button>
              </div>
            ) : (
              <Button 
                variant="outline" 
                size="sm" 
                onClick={handleGoogleSignIn} 
                disabled={loading}
                className="hidden 2xl:flex whitespace-nowrap"
              >
                {loading ? "Redirecting..." : "Sign in with Google"}
              </Button>
            )}
          </div>
        </div>

        {/* Mobile Menu */}
        {isMobileMenuOpen && (
          <div id="mobile-navigation" className="border-t-4 border-foreground bg-card 2xl:hidden">
            <nav className="container mx-auto px-4 py-4 flex flex-col gap-3">
              {/* Navigation Links */}
              <Link 
                to="/" 
                className="font-bold hover:text-primary py-2 px-3 hover:bg-muted rounded transition-all"
                onClick={() => setIsMobileMenuOpen(false)}
              >
                Home
              </Link>
              <Link 
                to="/video-analyzer" 
                className="font-bold hover:text-primary py-2 px-3 hover:bg-muted rounded transition-all"
                onClick={() => setIsMobileMenuOpen(false)}
              >
                Analyzer
              </Link>
              <Link to="/roadmap" className="font-bold hover:text-primary py-2 px-3 hover:bg-muted rounded transition-all" onClick={() => setIsMobileMenuOpen(false)}>
                My Goal Achiever
              </Link>
              <Link 
                to="/history" 
                className="font-bold hover:text-primary py-2 px-3 hover:bg-muted rounded transition-all"
                onClick={() => setIsMobileMenuOpen(false)}
              >
                History
              </Link>
              {canSeeAll && (
                <Link 
                  to="/all-evaluations" 
                  className="font-bold hover:text-primary py-2 px-3 hover:bg-muted rounded transition-all"
                  onClick={() => setIsMobileMenuOpen(false)}
                >
                  All Evaluations
                </Link>
              )}
              {canAdmin && (
                <Link to="/admin" className="font-bold hover:text-primary py-2 px-3 hover:bg-muted rounded transition-all" onClick={() => setIsMobileMenuOpen(false)}>
                  Admin
                </Link>
              )}
              {isSuper && (
                <Link to="/super-admin" className="font-bold hover:text-primary py-2 px-3 hover:bg-muted rounded transition-all" onClick={() => setIsMobileMenuOpen(false)}>
                  Super Admin
                </Link>
              )}

              {/* Divider */}
              <div className="border-t-2 border-foreground my-2"></div>

              {/* API Key Button */}
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => {
                  handleApiKeyManagement();
                  setIsMobileMenuOpen(false);
                }}
                className={`gap-2 justify-start ${apiKey ? 'border-green-500 text-green-700 hover:bg-green-50' : 'border-orange-500 text-orange-700 hover:bg-orange-50'}`}
                title={apiKey ? "API Key Set - Click to Manage" : "No API Key - Click to Set"}
              >
                <Key className={`w-4 h-4 ${apiKey ? 'text-green-600' : 'text-orange-600'}`} />
                <span>
                  {apiKey ? "API Key" : "Set API Key"}
                </span>
                {apiKey && (
                  <div className="w-2 h-2 bg-green-500 rounded-full ml-1" title="API Key Active" />
                )}
              </Button>

              {/* User Info / Auth */}
              {user ? (
                <>
                  <div className="font-bold text-sm py-2 px-3 truncate">
                    {user.email}
                  </div>
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={() => {
                      handleLogout();
                      setIsMobileMenuOpen(false);
                    }}
                    className="gap-2 justify-start"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Logout</span>
                  </Button>
                </>
              ) : (
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={handleGoogleSignIn} 
                  disabled={loading}
                  className="justify-start"
                >
                  {loading ? "Redirecting..." : "Sign in with Google"}
                </Button>
              )}
            </nav>
          </div>
        )}
      </header>

      {/* API Key Management Modal */}
      <ApiKeyModal
        isOpen={showApiKeyModal}
        onClose={() => setShowApiKeyModal(false)}
        onSubmit={handleApiKeySubmit}
        onRemove={handleRemoveApiKey}
        currentApiKey={apiKey}
      />
    </>
  );
};
