import React from "react";
import Navbar from "@/components/home/Navbar";
import HeroSection from "@/components/home/HeroSection";
import FeaturesSection from "@/components/home/FeaturesSection";
import HowItWorksSection from "@/components/home/HowItWorksSection";
import AIIntelligenceSection from "@/components/home/AIIntelligenceSection";
import PracticalSection from "@/components/home/PracticalSection";
import InteractiveCanvasSection from "@/components/home/InteractiveCanvasSection";
import Footer from "@/components/home/Footer";

export default function Home() {
  return (
    <div className="marketing-page min-h-screen bg-white font-sans">
      <Navbar />
      <main data-page-content>
        <HeroSection />
        <FeaturesSection />
        <PracticalSection />
        <InteractiveCanvasSection />
        <HowItWorksSection />
        <AIIntelligenceSection />
      </main>
      <Footer />
    </div>
  );
}
