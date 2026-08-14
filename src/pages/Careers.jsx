import React, { useState } from "react";
import PageShell from "@/components/home/PageShell";
import { publicClient } from "@/api/backend/publicClient";
import { MapPin, Clock, Briefcase, X, Upload, CheckCircle } from "lucide-react";

export default function Careers() {
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", phone: "", linkedin: "", portfolio: "", why: "", file: null });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      let resume = {};
      if (form.file) {
        resume = await publicClient.uploadResume(form.file);
      }
      await publicClient.apply({ name: form.name, email: form.email, phone: form.phone, linkedin: form.linkedin, portfolio: form.portfolio, why: form.why, ...resume });
      setSubmitted(true);
    } catch {
      setError("Something went wrong. Please try again or email us directly at careers@valentara.ca");
    }
    setSubmitting(false);
  };

  const closeModal = () => {
    setShowModal(false);
    setSubmitted(false);
    setError("");
    setForm({ name: "", email: "", phone: "", linkedin: "", portfolio: "", why: "", file: null });
  };

  return (
    <PageShell>
      {/* Hero */}
      <section className="py-28 px-6 text-center" style={{ background: "linear-gradient(160deg, #f8fafc 0%, #ede9fe 100%)" }}>
        <div className="max-w-2xl mx-auto">
          <h1 className="text-5xl font-extrabold text-gray-900 mb-4">Join the Team</h1>
          <p className="text-xl text-gray-600">
            We're a small, fully remote team building the future of collaborative work.
            If that excites you, we'd love to hear from you.
          </p>
        </div>
      </section>

      {/* Culture cards */}
      <section className="py-16 px-6">
        <div className="max-w-4xl mx-auto grid md:grid-cols-3 gap-5 mb-16">
          {[
            { title: "100% Remote", desc: "Work from anywhere. Async-first, results-driven culture." },
            { title: "Small Team, Big Impact", desc: "You're not a cog. Your work directly shapes the product people use every day." },
            { title: "Learning-Driven", desc: "We invest in the people who invest in us. Grow with us from the ground up." },
          ].map(c => (
            <div key={c.title} className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm text-center">
              <h3 className="font-bold text-gray-900 mb-2">{c.title}</h3>
              <p className="text-sm text-gray-500 leading-relaxed">{c.desc}</p>
            </div>
          ))}
        </div>

        {/* Job listing */}
        <div className="max-w-3xl mx-auto">
          <h2 className="text-2xl font-bold text-gray-900 mb-6">Open Positions</h2>

          <div className="bg-white rounded-3xl border border-purple-100 shadow-md overflow-hidden">
            {/* Header */}
            <div className="p-8 border-b border-gray-50" style={{ background: "linear-gradient(135deg, #1e3a5f08, #7c3aed08)" }}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <span className="px-3 py-1 bg-purple-100 text-purple-700 text-xs font-bold rounded-full">Internship</span>
                    <span className="px-3 py-1 bg-green-100 text-green-700 text-xs font-bold rounded-full">● Now Hiring</span>
                  </div>
                  <h3 className="text-2xl font-bold text-gray-900">Marketing & Social Media Intern</h3>
                  <div className="flex flex-wrap items-center gap-4 mt-3 text-sm text-gray-500">
                    <span className="flex items-center gap-1.5"><MapPin className="w-4 h-4" />Remote</span>
                    <span className="flex items-center gap-1.5"><Clock className="w-4 h-4" />Part-time or Full-time</span>
                    <span className="flex items-center gap-1.5"><Briefcase className="w-4 h-4" />Marketing</span>
                  </div>
                </div>
                <button type="button" onClick={() => setShowModal(true)}
                  className="px-6 py-3 rounded-xl text-white font-semibold hover:shadow-lg hover:scale-[1.02] transition-all text-sm"
                  style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
                  Apply Now
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="p-8 space-y-8 text-sm text-gray-600 leading-relaxed">
              <div>
                <h4 className="font-bold text-gray-900 text-base mb-3">About the Role</h4>
                <p>
                  We're looking for a creative and motivated individual to join Valentara as our first Marketing & Social Media Intern.
                  You'll be at the heart of how we communicate NexBoard to the world — crafting posts, engaging with our community,
                  and helping us grow our online presence across platforms.
                </p>
                <p className="mt-3">
                  This is a hands-on role. You won't be filing reports in the background —
                  you'll be writing copy, scheduling content, and seeing your work go live in real time.
                  As a small team, every person has real ownership over what they do.
                </p>
              </div>

              <div>
                <h4 className="font-bold text-gray-900 text-base mb-3">What You'll Be Doing</h4>
                <ul className="space-y-2">
                  {[
                    "Create and schedule social media content for Twitter/X, LinkedIn, and Instagram",
                    "Write engaging captions, threads, and short-form content in our brand voice",
                    "Monitor and respond to comments, messages, and community interactions",
                    "Assist with email newsletters and product announcement campaigns",
                    "Track key engagement metrics and share weekly performance summaries with the team",
                    "Collaborate closely on upcoming product launches and feature announcements",
                    "Pitch creative content ideas and run your own experiments",
                  ].map(item => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="text-purple-400 mt-0.5 shrink-0">▸</span>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h4 className="font-bold text-gray-900 text-base mb-3">What We're Looking For</h4>
                <ul className="space-y-2">
                  {[
                    "Currently enrolled in or recently graduated from a Marketing, Communications, Media, or related program",
                    "Strong written English — you can write clearly, concisely, and with personality",
                    "Genuine interest in SaaS, productivity tools, or tech startups",
                    "Comfortable working independently in an async, remote environment",
                    "Familiarity with social platforms: Twitter/X, LinkedIn, Instagram, TikTok",
                    "Basic design skills — Canva is great, Figma or Adobe is a bonus",
                    "A self-starter who doesn't wait to be told what to do",
                  ].map(item => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="text-purple-400 mt-0.5 shrink-0">▸</span>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h4 className="font-bold text-gray-900 text-base mb-3">How NexBoard Works</h4>
                <p>
                  NexBoard is a collaborative canvas platform — think of it as a shared digital whiteboard your whole team works on simultaneously.
                  You can write sticky notes, draw diagrams, create documents, build spreadsheets, and plan roadmaps — all in one place, all in real time.
                  Our AI assistant, Valentara AI, helps teams summarize ideas, generate content, and get unstuck.
                  As part of our marketing team, you'll become an expert in the product and help us communicate its value to new audiences.
                </p>
              </div>

              <div className="bg-amber-50 border border-amber-100 rounded-2xl p-5">
                <h4 className="font-bold text-gray-900 text-base mb-2">Compensation</h4>
                <p className="text-gray-600">
                  This is an <strong>unpaid internship</strong>. We're a small early-stage startup and cannot offer a salary at this time.
                  We can support your institution's co-op or internship credit requirements, provide a strong reference letter,
                  and offer real hands-on experience working directly with the founding team on a growing product.
                </p>
              </div>

              <div className="text-center pt-2">
                <button type="button" onClick={() => setShowModal(true)}
                  className="px-10 py-3.5 rounded-xl text-white font-semibold hover:shadow-lg hover:scale-[1.02] transition-all"
                  style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
                  Apply Now →
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* No role */}
      <section className="py-16 px-6 text-center bg-gray-50">
        <div className="max-w-xl mx-auto">
          <h2 className="text-2xl font-bold text-gray-900 mb-3">Don't see your role?</h2>
          <p className="text-gray-500 mb-4 text-sm">We're always interested in meeting great people. Send us a note.</p>
          <a href="mailto:careers@valentara.ca" className="text-purple-600 font-semibold hover:underline">careers@valentara.ca</a>
        </div>
      </section>

      {/* Apply Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto">
            <div className="sticky top-0 bg-white px-8 pt-8 pb-4 border-b border-gray-100 flex items-start justify-between z-10">
              <div>
                <h2 className="text-xl font-bold text-gray-900">Apply — Marketing Intern</h2>
                <p className="text-sm text-gray-400 mt-0.5">We'll get back to you within 5 business days.</p>
              </div>
              <button type="button" onClick={closeModal} className="text-gray-400 hover:text-gray-600 p-1 mt-1" aria-label="Close application form">
                <X className="w-5 h-5" />
              </button>
            </div>

            {submitted ? (
              <div className="px-8 py-14 text-center">
                <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <CheckCircle className="w-8 h-8 text-green-600" />
                </div>
                <h3 className="text-xl font-bold text-gray-900 mb-2">Application Received!</h3>
                <p className="text-gray-500 text-sm">Thanks, {form.name}! We'll review your application and be in touch soon.</p>
                <button type="button" onClick={closeModal}
                  className="mt-6 px-7 py-2.5 rounded-xl text-white font-semibold text-sm hover:shadow-md transition-all"
                  style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
                  Close
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="px-8 py-6 space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="career-name" className="block text-xs font-semibold text-gray-700 mb-1.5">Full Name *</label>
                    <input id="career-name" required value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                      className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-purple-300"
                      placeholder="Jane Smith" />
                  </div>
                  <div>
                    <label htmlFor="career-phone" className="block text-xs font-semibold text-gray-700 mb-1.5">Phone Number *</label>
                    <input id="career-phone" required value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
                      className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-purple-300"
                      placeholder="+1 (416) 555-0100" />
                  </div>
                </div>
                <div>
                  <label htmlFor="career-email" className="block text-xs font-semibold text-gray-700 mb-1.5">Email Address *</label>
                  <input id="career-email" required type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-purple-300"
                    placeholder="jane@example.com" />
                </div>
                <div>
                  <label htmlFor="career-linkedin" className="block text-xs font-semibold text-gray-700 mb-1.5">LinkedIn Profile URL</label>
                  <input id="career-linkedin" type="url" value={form.linkedin} onChange={e => setForm(f => ({ ...f, linkedin: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-purple-300"
                    placeholder="https://linkedin.com/in/your-profile" />
                </div>
                <div>
                  <label htmlFor="career-portfolio" className="block text-xs font-semibold text-gray-700 mb-1.5">Portfolio or Website URL</label>
                  <input id="career-portfolio" type="url" value={form.portfolio} onChange={e => setForm(f => ({ ...f, portfolio: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-purple-300"
                    placeholder="https://yourportfolio.com" />
                </div>
                <div>
                  <label htmlFor="career-why" className="block text-xs font-semibold text-gray-700 mb-1.5">Why do you want to join Valentara? *</label>
                  <textarea id="career-why" required minLength={20} rows={4} value={form.why} onChange={e => setForm(f => ({ ...f, why: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-purple-300 resize-none"
                    placeholder="Tell us about yourself and why you're excited about this role..." />
                </div>
                <div>
                  <label htmlFor="career-resume" className="block text-xs font-semibold text-gray-700 mb-1.5">Resume (PDF, DOC, or DOCX)</label>
                  <label className="flex items-center gap-3 px-4 py-3 border-2 border-dashed border-gray-200 rounded-xl cursor-pointer hover:border-purple-300 hover:bg-purple-50 transition-colors">
                    <Upload className="w-4 h-4 text-gray-400 shrink-0" />
                    <span className="text-sm text-gray-500 truncate">{form.file ? form.file.name : "Click to upload your resume"}</span>
                    <input id="career-resume" type="file" accept=".pdf,.doc,.docx" className="hidden" onChange={e => setForm(f => ({ ...f, file: e.target.files[0] }))} />
                  </label>
                </div>
                {error && <p className="text-red-500 text-xs bg-red-50 p-3 rounded-xl">{error}</p>}
                <button type="submit" disabled={submitting}
                  className="w-full py-3.5 rounded-xl text-white font-semibold text-sm disabled:opacity-60 hover:shadow-lg transition-all"
                  style={{ background: "linear-gradient(135deg, #1e3a5f, #7c3aed)" }}>
                  {submitting ? "Submitting..." : "Submit Application →"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </PageShell>
  );
}
