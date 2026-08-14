import React from "react";
import { Link } from "react-router-dom";
import { Activity, CircleHelp, Mail } from "lucide-react";

const columns = [
  {
    title: "Product",
    links: [
      { label: "Features", to: "/features" },
      { label: "Valentara AI", to: "/valentara-ai" },
      { label: "Templates", to: "/templates" },
      { label: "Pricing", to: "/pricing" },
      { label: "Enterprise", to: "/enterprise" },
      { label: "Changelog", to: "/changelog" },
      { label: "Offline work", to: "/offline-work" },
    ],
  },
  {
    title: "Solutions",
    links: [
      { label: "Students", to: "/solutions/students" },
      { label: "Startups", to: "/solutions/startups" },
      { label: "Project Managers", to: "/solutions/project-managers" },
      { label: "Software Teams", to: "/solutions/software-teams" },
      { label: "Researchers", to: "/solutions/researchers" },
      { label: "Remote Teams", to: "/solutions/remote-teams" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Blog", to: "/blog" },
      { label: "Help Centre", to: "/help" },
      { label: "Contact", to: "/contact" },
      { label: "Status", to: "/status" },
      { label: "Documentation", to: "/docs" },
      { label: "FAQ", to: "/faq" },
      { label: "Glossary", to: "/glossary" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About", to: "/about" },
      { label: "Careers", to: "/careers" },
      { label: "Press", to: "/press" },
      { label: "Security", to: "/security" },
      { label: "Accessibility", to: "/accessibility" },
    ],
  },
];

export default function Footer() {
  return (
    <footer className="bg-white border-t border-gray-100 py-16">
      <div className="max-w-7xl mx-auto px-6">
        <div className="grid grid-cols-2 md:grid-cols-6 gap-8 mb-12">
          <div className="col-span-2">
            <div className="flex items-center gap-2 mb-4">
              <img src="/nexboard-logo-192.png" alt="NexBoard" className="w-7 h-7 object-contain" />
              <span className="font-bold text-gray-900">NexBoard</span>
            </div>
            <p className="text-sm text-gray-500 max-w-xs leading-relaxed">The professional collaborative workspace platform for modern teams.</p>
            <div className="flex items-center gap-3 mt-4">
              <a href="mailto:support@nexboard.ca" aria-label="Email NexBoard support" title="Email support" className="grid h-9 w-9 place-items-center rounded-lg bg-gray-100 transition-colors hover:bg-gray-200"><Mail className="h-4 w-4 text-gray-600" /></a>
              <Link to="/help" aria-label="Open the NexBoard help centre" title="Help centre" className="grid h-9 w-9 place-items-center rounded-lg bg-gray-100 transition-colors hover:bg-gray-200"><CircleHelp className="h-4 w-4 text-gray-600" /></Link>
              <Link to="/status" aria-label="View NexBoard service status" title="Service status" className="grid h-9 w-9 place-items-center rounded-lg bg-gray-100 transition-colors hover:bg-gray-200"><Activity className="h-4 w-4 text-gray-600" /></Link>
            </div>
          </div>

          {columns.map(col => (
            <div key={col.title}>
              <p className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-4">{col.title}</p>
              <ul className="space-y-2.5">
                {col.links.map(({ label, to }) => (
                  <li key={label}>
                    {to.startsWith("/#") ? (
                      <a href={to} className="text-sm text-gray-600 hover:text-gray-900 transition-colors">{label}</a>
                    ) : (
                      <Link to={to} className="text-sm text-gray-600 hover:text-gray-900 transition-colors">{label}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="border-t border-gray-100 pt-8 flex flex-col md:flex-row justify-between items-center gap-4">
          <p className="text-xs text-slate-600">© 2026 Valentara Inc. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <Link to="/privacy" className="text-xs text-slate-600 hover:text-slate-900">Privacy Policy</Link>
            <Link to="/terms" className="text-xs text-slate-600 hover:text-slate-900">Terms of Service</Link>
            <Link to="/cookies" className="text-xs text-slate-600 hover:text-slate-900">Cookie Policy</Link>
            <button onClick={() => window.dispatchEvent(new Event("open-cookie-preferences"))} className="text-xs text-slate-600 hover:text-slate-900">Cookie Preferences</button>
          </div>
        </div>
      </div>
    </footer>
  );
}
