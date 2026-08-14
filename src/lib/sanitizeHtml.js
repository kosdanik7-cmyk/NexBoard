import DOMPurify from "dompurify";

// HTML-only sanitization keeps stored collaborative documents from introducing
// executable SVG/MathML, event handlers, script URLs, forms or embedded pages.
const FORBIDDEN_TAGS = [
  "script", "iframe", "object", "embed", "link", "meta", "base", "form",
  "input", "button", "textarea", "select", "style", "template",
];

export default function sanitizeHtml(html) {
  if (!html) return "";
  return DOMPurify.sanitize(String(html), {
    USE_PROFILES: { html: true },
    FORBID_TAGS: FORBIDDEN_TAGS,
    FORBID_ATTR: ["srcdoc"],
  });
}
