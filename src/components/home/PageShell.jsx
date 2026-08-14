import React, { useEffect } from "react";
import { useLocation } from "react-router-dom";
import Navbar from "./Navbar";
import Footer from "./Footer";

export default function PageShell({ children }) {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);

  return (
    <div className="marketing-page min-h-screen bg-white font-sans">
      <Navbar />
      <main className="pt-16" data-page-content>{children}</main>
      <Footer />
    </div>
  );
}
