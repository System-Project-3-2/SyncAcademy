// SPDX-License-Identifier: MIT
/**
 * Landing Page Component
 * Professional, modern, student-friendly landing page
 * Fully responsive with dark/light theme support
 */
import React, { useEffect, useState } from 'react';
import { Box } from '@mui/material';
import { statsService } from '../services';
import Header from './landing/Header';
import HeroSection from './landing/HeroSection';
import FeaturesSection from './landing/FeaturesSection';
import HowItWorksSection from './landing/HowItWorksSection';
import BenefitsSection from './landing/BenefitsSection';
import CTASection from './landing/CTASection';
import Footer from './landing/Footer';

// ══════════════════════════════════════════════════════════════════════
// MAIN LANDING PAGE COMPONENT
// ══════════════════════════════════════════════════════════════════════
const LandingPage = () => {
  const [heroStats, setHeroStats] = useState({
    materials: 0,
    students: 0,
    teachers: 0,
  });

  useEffect(() => {
    const fetchLandingStats = async () => {
      try {
        const data = await statsService.getPublicLandingStats();
        setHeroStats({
          materials: Number(data.materials) || 0,
          students: Number(data.students) || 0,
          teachers: Number(data.teachers) || 0,
        });
      } catch (error) {
        console.warn('Failed to load public landing stats:', error?.message || error);
      }
    };

    fetchLandingStats();
  }, []);

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <Header />
      <HeroSection heroStats={heroStats} />
      <FeaturesSection />
      <HowItWorksSection />
      <BenefitsSection />
      <CTASection />
      <Footer />
    </Box>
  );
};

export default LandingPage;
