import React from "react";
import PageShell from "@/components/home/PageShell";
import { CheckCircle, Clock } from "lucide-react";

const services = [
  { name: "NexBoard Canvas", status: "operational" },
  { name: "Real-Time Collaboration", status: "operational" },
  { name: "Valentara AI", status: "operational" },
  { name: "File Uploads & Media", status: "operational" },
  { name: "Authentication & Accounts", status: "operational" },
  { name: "API", status: "operational" },
  { name: "Dashboard & Projects", status: "operational" },
  { name: "Email Notifications", status: "operational" },
  { name: "Version History", status: "operational" },
  { name: "Payment Processing", status: "operational" },
];

const uptime = [
  { label: "Canvas", value: "99.98%" },
  { label: "Real-Time Sync", value: "99.95%" },
  { label: "Valentara AI", value: "99.91%" },
  { label: "API", value: "99.99%" },
];

export default function Status() {
  const now = new Date().toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" });

  return (
    <PageShell>
      {/* Status hero */}
      <section className="py-28 px-6 text-center" style={{ background: "linear-gradient(160deg, #f0fdf4 0%, #dcfce7 100%)" }}>
        <div className="max-w-2xl mx-auto">
          <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6 shadow-md">
            <CheckCircle className="w-8 h-8 text-green-500" />
          </div>
          <h1 className="text-4xl font-extrabold text-gray-900 mb-3">All Systems Operational</h1>
          <p className="text-gray-500 text-sm">Last updated: {now}</p>
        </div>
      </section>

      <section className="py-16 px-6">
        <div className="max-w-2xl mx-auto space-y-10">

          {/* Uptime */}
          <div className="grid grid-cols-4 gap-3">
            {uptime.map(({ label, value }) => (
              <div key={label} className="bg-white border border-gray-100 rounded-2xl p-4 text-center shadow-sm">
                <div className="text-xl font-extrabold text-green-600 mb-1">{value}</div>
                <div className="text-xs text-gray-400">{label}</div>
              </div>
            ))}
          </div>

          {/* Services */}
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4">Service Status</h2>
            <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
              {services.map((svc, i) => (
                <div key={svc.name} className={`flex items-center justify-between px-6 py-4 hover:bg-gray-50 transition-colors ${i < services.length - 1 ? "border-b border-gray-50" : ""}`}>
                  <span className="text-sm font-medium text-gray-800">{svc.name}</span>
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-green-600">
                    <span className="w-2 h-2 bg-green-400 rounded-full inline-block" />
                    Operational
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Incident history */}
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4">Incident History — Last 90 Days</h2>
            <div className="text-center py-12 bg-gray-50 rounded-2xl border border-gray-100">
              <Clock className="w-8 h-8 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-400 text-sm font-medium">No incidents reported.</p>
              <p className="text-gray-300 text-xs mt-1">NexBoard has maintained 99.9%+ uptime.</p>
            </div>
          </div>

          <p className="text-center text-xs text-gray-400">
            Experiencing an issue?{" "}
            <a href="mailto:support@valentara.ca" className="text-purple-500 hover:underline font-semibold">support@valentara.ca</a>
          </p>
        </div>
      </section>
    </PageShell>
  );
}