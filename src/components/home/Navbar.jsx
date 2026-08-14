import React, { useState, useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { trackEvent } from "@/lib/analytics";

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const frameRef = useRef(0);
  const { pathname } = useLocation();

  useEffect(() => {
    const update = () => {
      frameRef.current = 0;
      setScrolled(window.scrollY > 20);
    };
    const onScroll = () => {
      if (!frameRef.current) frameRef.current = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
    };
  }, []);

  useEffect(() => setMenuOpen(false), [pathname]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  return (
    <nav className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${scrolled ? "bg-white/95 backdrop-blur-md shadow-sm border-b border-gray-100" : "bg-transparent"}`}>
      <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
        {/* Logo */}
        <Link to="/" className="flex items-center gap-2 hover:opacity-80 transition-opacity">
          <img src="/nexboard-logo-192.png" alt="NexBoard" className="w-8 h-8 object-contain" />
          <span className="text-xl font-bold text-gray-900 tracking-tight">NexBoard</span>
        </Link>

        {/* Desktop Links */}
        <div className="hidden md:flex items-center gap-8">
          <Link to="/features" className="text-sm text-gray-600 hover:text-gray-900 font-medium transition-colors">
            Features
          </Link>
          <a href="/#how-it-works" className="text-sm text-gray-600 hover:text-gray-900 font-medium transition-colors">
            How It Works
          </a>
          <Link to="/valentara-ai" className="text-sm font-semibold text-violet-600 hover:text-violet-800 transition-colors flex items-center gap-1">
            Valentara AI
          </Link>
          <Link to="/templates" className="text-sm text-gray-600 hover:text-gray-900 font-medium transition-colors">
            Templates
          </Link>
          <Link to="/pricing" className="text-sm text-gray-600 hover:text-gray-900 font-medium transition-colors">
            Pricing
          </Link>
        </div>

        {/* Actions */}
        <div className="hidden md:flex items-center gap-3">
          <Link to="/auth?from=%2FDashboard" className="text-sm font-medium text-gray-700 hover:text-gray-900 transition-colors">
            Sign In
          </Link>
          <Link to="/auth?mode=signup&from=%2FDashboard" onClick={() => trackEvent("signup_started", { source: "navbar" })} className="rounded-xl bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-violet-800">
            Get Started
          </Link>
        </div>

        {/* Mobile toggle */}
        <button
          className="md:hidden grid place-items-center min-w-11 min-h-11 rounded-xl text-gray-700 hover:bg-gray-100"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label={menuOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={menuOpen}
          aria-controls="mobile-navigation"
        >
          {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Menu */}
      {menuOpen && (
        <div id="mobile-navigation" className="mobile-nav-panel md:hidden bg-white/95 backdrop-blur-xl border-t border-gray-100 px-6 py-4 space-y-2 shadow-xl">
          <Link to="/features" className="block text-sm text-gray-700 font-medium" onClick={() => setMenuOpen(false)}>
            Features
          </Link>
          <a href="/#how-it-works" className="block text-sm text-gray-700 font-medium" onClick={() => setMenuOpen(false)}>
            How It Works
          </a>
          <Link to="/templates" className="block text-sm text-gray-700 font-medium" onClick={() => setMenuOpen(false)}>
            Templates
          </Link>
          <Link to="/valentara-ai" className="block text-sm text-gray-700 font-medium" onClick={() => setMenuOpen(false)}>
            Valentara AI
          </Link>
          <Link to="/pricing" className="block text-sm text-gray-700 font-medium" onClick={() => setMenuOpen(false)}>
            Pricing
          </Link>
          <Link to="/auth?from=%2FDashboard" className="block rounded-xl border border-slate-200 px-5 py-3 text-center text-sm font-semibold text-slate-700" onClick={() => setMenuOpen(false)}>
            Sign In
          </Link>
          <Link to="/auth?mode=signup&from=%2FDashboard" className="block w-full rounded-xl bg-violet-700 px-5 py-3 text-center text-sm font-semibold text-white">
            Get Started
          </Link>
        </div>
      )}
    </nav>
  );
}
