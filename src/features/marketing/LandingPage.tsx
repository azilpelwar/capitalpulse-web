import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AiSection,
  ConnectsTo,
  CoverageAnalytics,
  FamilySection,
  Faq,
  FinalCta,
  Footer,
  Hero,
  HowItWorks,
  ProductTour,
  PromptsAndCaps,
  Roadmap,
  Security,
  WhatItDoes,
} from '@/features/marketing/sections';

interface LandingPageProps {
  onNavigate?: (page: string) => void;
}

const LandingPage = ({ onNavigate }: LandingPageProps) => {
  const navigate = useNavigate();
  const [mounted, setMounted] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setMounted(true), 60);
    return () => clearTimeout(timer);
  }, []);

  const handleJoinWaitlist = () => {
    if (onNavigate) {
      onNavigate('waitlist');
      return;
    }
    navigate('/signup');
  };

  const scrollToHow = () => {
    document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' });
  };

  const chrome = { mounted, openFaqIndex, setOpenFaqIndex, handleJoinWaitlist, scrollToHow };

  return (
    <div className="min-h-screen bg-cp-canvas text-cp-text">
      <Hero {...chrome} />
      <main>
        <ConnectsTo />
        <WhatItDoes />
        <ProductTour />
        <HowItWorks />
        <FamilySection />
        <AiSection />
        <PromptsAndCaps />
        <CoverageAnalytics />
        <Roadmap />
        <Security />
        <Faq {...chrome} />
        <FinalCta {...chrome} />
      </main>
      <Footer />
    </div>
  );
};

export default LandingPage;
