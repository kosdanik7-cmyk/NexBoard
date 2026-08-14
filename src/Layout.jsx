import React from "react";
import { useLocation } from "react-router-dom";

export default function Layout({ children, currentPageName }) {
  const location = useLocation();

  const fullScreenPages = ["Canvas", "Home", "Dashboard", "Share"];

  if (fullScreenPages.includes(currentPageName)) {
    const entrance = currentPageName === "Canvas" ? "canvas-enter" : "page-enter";
    return <div key={location.pathname} className={`font-sans ${entrance}`}>{children}</div>;
  }

  return (
    <div key={location.pathname} className="font-sans min-h-screen bg-gray-50 page-enter">
      {children}
    </div>
  );
}