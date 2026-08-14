import React from "react";
import { Link } from "react-router-dom";
import { Rocket, ArrowRight } from "lucide-react";

export default function OnboardingSection() {
  return (
    <section className="py-20 bg-white">
      <div className="max-w-7xl mx-auto px-6">
        <div className="text-center mb-14">
          <h2 className="text-4xl md:text-5xl font-extrabold text-gray-900 tracking-tight mb-4">
            From blank canvas<br className="hidden md:block" />
            to team workspace in minutes
          </h2>
          <p className="text-lg text-gray-600 max-w-2xl mx-auto">
            NexBoard is so intuitive, your team can start collaborating without training. Choose a template or start from scratch.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-10 items-center mb-12">
          <div className="space-y-5">
            {[
              { num: "1", title: "Create a workspace", desc: "Sign up, name your project, pick a template or go blank." },
              { num: "2", title: "Build on the canvas", desc: "Drag, drop, and design. Add text, images, shapes, documents, and more." },
              { num: "3", title: "Invite your team", desc: "Share a link or email invites. Set permissions: Viewer, Editor, or Admin." },
              { num: "4", title: "Collaborate in real-time", desc: "See live cursors, reactions, and changes from everyone instantly." }
            ].map((step, i) => (
              <div key={i} className="flex gap-4">
                <div className="w-8 h-8 rounded-full bg-purple-600 text-white flex items-center justify-center flex-shrink-0 font-bold text-sm">
                  {step.num}
                </div>
                <div>
                  <h3 className="font-bold text-gray-900">{step.title}</h3>
                  <p className="text-sm text-gray-600 mt-0.5">{step.desc}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl overflow-hidden border border-gray-200 bg-gray-50 p-6 shadow-sm">
            <div className="bg-white rounded-lg p-4 border border-gray-200 text-center">
              <div className="w-full h-40 bg-gradient-to-br from-purple-100 to-indigo-100 rounded-lg flex items-center justify-center mb-3">
                <Rocket className="w-12 h-12 text-purple-600 opacity-50" />
              </div>
              <p className="text-sm text-gray-500 font-medium">Your workspace awaits</p>
            </div>
          </div>
        </div>

        <div className="text-center">
          <Link to="/auth?mode=signup&from=%2FDashboard" className="inline-flex items-center gap-2 px-8 py-4 rounded-xl text-white font-bold text-lg transition-all hover:shadow-lg hover:scale-105" style={{background: "linear-gradient(135deg, #1e3a5f, #7c3aed)"}}>
            Start Free — No Card Required
            <ArrowRight className="w-5 h-5" />
          </Link>
        </div>
      </div>
    </section>
  );
}
