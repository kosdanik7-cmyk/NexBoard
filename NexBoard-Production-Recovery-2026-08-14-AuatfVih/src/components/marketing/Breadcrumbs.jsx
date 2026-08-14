import React from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";

// Visible breadcrumb trail (matches BreadcrumbList structured data).
// items: [{ name, path }] — last item is the current page (not linked).
export default function Breadcrumbs({ items }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-6">
      <ol className="flex flex-wrap items-center gap-1.5 text-xs text-gray-400">
        {items.map((it, i) => {
          const last = i === items.length - 1;
          return (
            <li key={it.path} className="flex items-center gap-1.5">
              {i > 0 && <ChevronRight className="w-3 h-3 text-gray-300" />}
              {last ? (
                <span className="font-semibold text-gray-600" aria-current="page">{it.name}</span>
              ) : (
                <Link to={it.path} className="hover:text-purple-600 transition-colors">{it.name}</Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}