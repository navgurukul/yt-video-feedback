/**
 * @fileoverview Application footer with social media links
 * @module components/Footer
 */

import { Github, Twitter, Linkedin } from "lucide-react";
import { Link } from "react-router-dom";
import { useTenant } from "@/lib/tenant";

/**
 * Footer Component
 * 
 * Displays copyright information and social media links.
 * Uses neobrutalist design with shadow effects on links.
 * 
 * @returns {JSX.Element} Application footer component
 */
export const Footer = () => {
  const { me } = useTenant();
  const institution = me?.activeInstitution;
  // Navgurukul's social links are only shown to Navgurukul users
  const showNavgurukulLinks = !institution || institution.slug === "navgurukul";
  return (
    <footer className="border-t-4 border-foreground bg-card mt-20">
      <div className="container mx-auto px-4 py-8">
        <div className="flex flex-col md:flex-row justify-between items-center gap-4">
          <p className="font-bold">
            © 2026 {institution ? `${institution.name} · ` : ""}YT VIDEO FEEDBACK. All rights reserved.
          </p>
          <div className="flex flex-col items-center gap-4 sm:flex-row">
            <nav aria-label="Legal and support" className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm font-bold">
              <Link className="underline underline-offset-4" to="/privacy">Privacy</Link>
              <a className="underline underline-offset-4" href="https://www.navgurukul.org/donate" target="_blank" rel="noopener noreferrer">
                Donate to Navgurukul
              </a>
            </nav>
            {showNavgurukulLinks && <div className="flex gap-4">
            <a
              href="https://github.com/navgurukul"
              target="_blank"
              rel="noopener noreferrer"
              className="p-3 bg-primary border-4 border-foreground shadow-brutal-sm hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all"
            >
              <Github className="w-5 h-5" />
            </a>
            <a
              href="https://x.com/NavGurukul"
              target="_blank"
              rel="noopener noreferrer"
              className="p-3 bg-secondary border-4 border-foreground shadow-brutal-sm hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all"
            >
              <Twitter className="w-5 h-5" />
            </a>
            <a
              href="https://in.linkedin.com/school/navgurukul/"
              target="_blank"
              rel="noopener noreferrer"
              className="p-3 bg-primary border-4 border-foreground shadow-brutal-sm hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all"
            >
              <Linkedin className="w-5 h-5" />
            </a>
            </div>}
          </div>
        </div>
      </div>
    </footer>
  );
};
