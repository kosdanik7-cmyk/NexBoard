import { useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";

const PUBLIC_BLOCK_SELECTOR = "main > section, main > article, main [data-scroll-reveal]";
const PRIVATE_ROUTE = /^\/(canvas|dashboard|profile|share)(\/|$)/i;

/** One lightweight reveal per public-page section; native scrolling remains untouched. */
export default function ViewportAnimator() {
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    if (PRIVATE_ROUTE.test(pathname)) return undefined;
    const root = document.getElementById("root");
    if (!root) return undefined;
    const seen = new WeakSet();
    const pending = new Set();
    let frame = 0;
    const observer = "IntersectionObserver" in window
      ? new IntersectionObserver((entries) => entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("reveal-visible");
          observer.unobserve(entry.target);
        }), { threshold: 0.06, rootMargin: "0px 0px -5%" })
      : null;

    const prepare = (block) => {
      if (seen.has(block) || block.closest("[data-canvas-bg]")) return;
      seen.add(block);
      block.classList.add("scroll-reveal");
      if (observer) observer.observe(block);
      else block.classList.add("reveal-visible");
    };
    const register = (scope) => {
      if (scope.matches?.(PUBLIC_BLOCK_SELECTOR)) prepare(scope);
      scope.querySelectorAll?.(PUBLIC_BLOCK_SELECTOR).forEach(prepare);
    };
    const flush = () => { frame = 0; Array.from(pending).forEach(register); pending.clear(); };
    const queue = (node) => {
      if (node?.nodeType !== Node.ELEMENT_NODE) return;
      pending.add(node);
      if (!frame) frame = requestAnimationFrame(flush);
    };
    register(root);
    const mutations = new MutationObserver((records) => records.forEach((record) => record.addedNodes.forEach(queue)));
    mutations.observe(root, { childList: true, subtree: true });
    return () => { mutations.disconnect(); observer?.disconnect(); if (frame) cancelAnimationFrame(frame); };
  }, [pathname]);

  return null;
}
