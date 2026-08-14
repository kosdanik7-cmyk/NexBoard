import React, { useEffect, useState } from "react";
import PageShell from "@/components/home/PageShell";
import { publicClient } from "@/api/backend/publicClient";
import { Mail, CheckCircle, Clock3, AlertTriangle, Loader2 } from "lucide-react";

export default function Contact() {
  const [form, setForm] = useState({ name: "", email: "", subject: "", message: "" });
  const [submitting, setSubmitting] = useState(false);
  const [delivery, setDelivery] = useState(null);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const queued = await publicClient.contact(form);
      setDelivery(queued);
    } catch (failure) {
      setError(`${failure?.message || "Something went wrong."}${failure?.requestId ? ` Request ${failure.requestId}.` : ""}`);
    }
    setSubmitting(false);
  };

  useEffect(() => {
    if (!delivery?.contactRequestId || !delivery?.statusToken || ["sent", "failed"].includes(delivery.deliveryStatus)) return undefined;
    let active = true;
    let attempts = 0;
    const poll = async () => {
      attempts += 1;
      try {
        const current = await publicClient.contactStatus(delivery.contactRequestId, delivery.statusToken);
        if (active) setDelivery((previous) => ({ ...previous, ...current }));
        if (active && !["sent", "failed"].includes(current.deliveryStatus) && attempts < 15) window.setTimeout(poll, 2000);
      } catch { if (active && attempts < 15) window.setTimeout(poll, 2500); }
    };
    const timer = window.setTimeout(poll, 1200);
    return () => { active = false; window.clearTimeout(timer); };
  }, [delivery?.contactRequestId, delivery?.deliveryStatus, delivery?.statusToken]);

  const retry = async () => {
    if (!delivery?.contactRequestId || !delivery?.statusToken) return;
    setSubmitting(true); setError("");
    try {
      const result = await publicClient.retryContact(delivery.contactRequestId, delivery.statusToken);
      setDelivery((current) => ({ ...current, ...result }));
    } catch (failure) { setError(`${failure?.message || "The message could not be retried."}${failure?.requestId ? ` Request ${failure.requestId}.` : ""}`); }
    finally { setSubmitting(false); }
  };

  return (
    <PageShell>
      <section className="py-28 px-6 text-center" style={{ background: "linear-gradient(160deg, #f8fafc 0%, #ede9fe 100%)" }}>
        <div className="max-w-2xl mx-auto">
          <h1 className="text-5xl font-extrabold text-gray-900 mb-4">Get in Touch</h1>
          <p className="text-xl text-gray-600">We read every message. Whether it's a question, an idea, or just a hello — we'd love to hear from you.</p>
        </div>
      </section>

      <section className="py-16 px-6">
        <div className="max-w-4xl mx-auto grid md:grid-cols-5 gap-12 items-start">
          {/* Form */}
          <div className="md:col-span-3 bg-white rounded-3xl border border-gray-100 shadow-md p-8">
            {delivery ? (
              <div className="py-10 text-center">
                <div className={`w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-4 ${delivery.deliveryStatus === "sent" ? "bg-green-100" : delivery.deliveryStatus === "failed" ? "bg-red-100" : "bg-amber-100"}`}>
                  {delivery.deliveryStatus === "sent" ? <CheckCircle className="w-7 h-7 text-green-600" /> : delivery.deliveryStatus === "failed" ? <AlertTriangle className="w-7 h-7 text-red-600" /> : delivery.deliveryStatus === "sending" ? <Loader2 className="w-7 h-7 animate-spin text-amber-600" /> : <Clock3 className="w-7 h-7 text-amber-600" />}
                </div>
                <h3 className="text-xl font-bold text-gray-900 mb-2">{delivery.deliveryStatus === "sent" ? "Message sent" : delivery.deliveryStatus === "failed" ? "We couldn’t send the message" : delivery.deliveryStatus === "sending" ? "Sending message…" : "Message queued"}</h3>
                <p className="text-gray-500 text-sm">{delivery.deliveryStatus === "sent" ? `Thanks for reaching out, ${form.name}. We'll get back to you within 1–2 business days.` : delivery.deliveryStatus === "failed" ? "Your message is still available to retry, or you can email us directly." : "NexBoard is waiting for confirmation from our email provider. This page will update automatically."}</p>
                {delivery.deliveryStatus === "failed" && <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row"><button type="button" onClick={retry} disabled={submitting} className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{submitting ? "Retrying…" : "Retry"}</button><a href={`mailto:nexboard@valentara.ca?subject=${encodeURIComponent(form.subject)}&body=${encodeURIComponent(form.message)}`} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700">Email directly</a></div>}
                {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-600">{error}</p>}
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <h2 className="text-xl font-bold text-gray-900 mb-1">Send us a message</h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="contact-name" className="block text-xs font-semibold text-gray-700 mb-1.5">Name *</label>
                    <input id="contact-name" required value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                      className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-purple-300"
                      placeholder="Your name" />
                  </div>
                  <div>
                    <label htmlFor="contact-email" className="block text-xs font-semibold text-gray-700 mb-1.5">Email *</label>
                    <input id="contact-email" required type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                      className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-purple-300"
                      placeholder="you@example.com" />
                  </div>
                </div>
                <div>
                  <label htmlFor="contact-subject" className="block text-xs font-semibold text-gray-700 mb-1.5">Subject *</label>
                  <input id="contact-subject" required value={form.subject} onChange={e => setForm(f => ({ ...f, subject: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-purple-300"
                    placeholder="What's this about?" />
                </div>
                <div>
                  <label htmlFor="contact-message" className="block text-xs font-semibold text-gray-700 mb-1.5">Message *</label>
                  <textarea id="contact-message" required rows={5} value={form.message} onChange={e => setForm(f => ({ ...f, message: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-purple-300 resize-none"
                    placeholder="Tell us more..." />
                </div>
                {error && <p className="text-red-500 text-xs bg-red-50 p-3 rounded-xl">{error}</p>}
                <button type="submit" disabled={submitting}
                  className="w-full py-3.5 rounded-xl text-white font-semibold text-sm disabled:opacity-60 hover:shadow-lg transition-all"
                  style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
                  {submitting ? "Sending..." : "Send Message →"}
                </button>
              </form>
            )}
          </div>

          {/* Info */}
          <div className="md:col-span-2 space-y-6">
            <div>
              <h2 className="text-xl font-bold text-gray-900 mb-4">Contact Info</h2>
              <div className="space-y-3">
                <a href="mailto:nexboard@valentara.ca" className="flex items-center gap-3 text-sm text-gray-600 hover:text-purple-600 transition-colors">
                  <div className="w-9 h-9 rounded-xl bg-gray-100 flex items-center justify-center shrink-0"><Mail className="w-4 h-4" /></div>
                  nexboard@valentara.ca
                </a>
              </div>
            </div>

            <div className="bg-gray-50 rounded-2xl p-5">
              <h3 className="font-bold text-gray-900 mb-3 text-sm">Response Times</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-500">General inquiries</span>
                  <span className="font-semibold text-gray-900">1–2 days</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Billing issues</span>
                  <span className="font-semibold text-gray-900">1 day</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Press & partnerships</span>
                  <span className="font-semibold text-gray-900">2–3 days</span>
                </div>
              </div>
            </div>

            <div className="bg-purple-50 border border-purple-100 rounded-2xl p-5">
              <h3 className="font-bold text-gray-900 mb-1 text-sm">Looking for support?</h3>
              <p className="text-xs text-gray-500 mb-2">Check our Help Center for quick answers to common questions.</p>
              <a href="/help" className="text-purple-600 font-semibold text-xs hover:underline">Visit Help Center →</a>
            </div>
          </div>
        </div>
      </section>
    </PageShell>
  );
}
