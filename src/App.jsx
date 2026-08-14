import { pagesConfig } from './pages.config'
import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Route, Routes, Navigate, useLocation } from 'react-router-dom';
import SEOManager from '@/components/seo/SEOManager';
import RouteTracker from '@/components/seo/RouteTracker';
import CookieConsent from '@/components/seo/CookieConsent';
import Telemetry from '@/components/seo/Telemetry';
import { LEGACY_REDIRECTS } from '@/lib/seoConfig';
import { PUBLIC_GUIDE_PATHS } from '@/components/marketing/publicGuideMeta';
import ViewportAnimator from '@/components/ViewportAnimator';
import ErrorBoundary from '@/components/ErrorBoundary';
import { PresentationProvider } from '@/components/canvas/presentation/PresentationController';
const NotFound = lazy(() => import('./pages/NotFound'));
const Features = lazy(() => import('./pages/Features'));
const FeaturePage = lazy(() => import('./pages/FeaturePage'));
const SolutionPage = lazy(() => import('./pages/SolutionPage'));
const IntegrationPage = lazy(() => import('./pages/IntegrationPage'));
const Enterprise = lazy(() => import('./pages/Enterprise'));
const SEOAudit = lazy(() => import('./pages/SEOAudit'));
import { ThemeProvider, ThemeScope } from '@/lib/ThemeContext';
const ProtectedAppProviders = lazy(() => import('@/components/ProtectedAppProviders'));
const Pricing = lazy(() => import('./pages/Pricing'));
const ValentaraAI = lazy(() => import('./pages/ValentaraAI'));
const About = lazy(() => import('./pages/About'));
const Blog = lazy(() => import('./pages/Blog'));
const BlogArticle = lazy(() => import('./pages/BlogArticle'));
const Careers = lazy(() => import('./pages/Careers'));
const Press = lazy(() => import('./pages/Press'));
const HelpCenter = lazy(() => import('./pages/HelpCenter'));
const Contact = lazy(() => import('./pages/Contact'));
const Status = lazy(() => import('./pages/Status'));
const Templates = lazy(() => import('./pages/Templates'));
const Changelog = lazy(() => import('./pages/Changelog'));
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy'));
const TermsOfService = lazy(() => import('./pages/TermsOfService'));
const CookiePolicy = lazy(() => import('./pages/CookiePolicy'));
const UpgradeProSuccess = lazy(() => import('./pages/UpgradeProSuccess'));
const UpgradeUltraSuccess = lazy(() => import('./pages/UpgradeUltraSuccess'));
const Share = lazy(() => import('./pages/Share'));
const Auth = lazy(() => import('./pages/Auth'));
const AuthCallback = lazy(() => import('./pages/AuthCallback'));
const Invite = lazy(() => import('./pages/Invite'));
const PublicGuide = lazy(() => import('./pages/PublicGuide'));

const { Pages, Layout, mainPage } = pagesConfig;
const mainPageKey = mainPage ?? Object.keys(Pages)[0];
const MainPage = mainPageKey ? Pages[mainPageKey] : <></>;

const LayoutWrapper = ({ children, currentPageName }) => Layout ?
  <Layout currentPageName={currentPageName}>{children}</Layout>
  : <>{children}</>;

// Pages that require authentication
const PROTECTED_PATHS = ["/Dashboard", "/Canvas", "/Profile"];

const ProtectedRoute = ({ children }) => <ThemeScope className="min-h-screen"><ProtectedAppProviders>{children}</ProtectedAppProviders></ThemeScope>;

const RouteFallback = () => {
  const { pathname } = useLocation();
  const loading = <div className="fixed inset-0 flex items-center justify-center bg-background"><div className="h-7 w-7 animate-spin rounded-full border-2 border-muted border-t-primary" /></div>;
  return PROTECTED_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`)) ? <ThemeScope>{loading}</ThemeScope> : loading;
};

const AuthenticatedApp = () => {
  return (
    <>
    <SEOManager />
    <RouteTracker />
    <ViewportAnimator />
    <CookieConsent />
    <Telemetry />
    <Suspense fallback={<RouteFallback />}>
    <Routes>
      <Route path="/" element={
        <LayoutWrapper currentPageName={mainPageKey}>
          <MainPage />
        </LayoutWrapper>
      } />
      {/* Permanent redirects: legacy capitalised URLs → canonical lowercase URLs */}
      {LEGACY_REDIRECTS.map(([from, to]) => (
        <Route key={from} path={from} caseSensitive element={<Navigate to={to} replace />} />
      ))}
      {Object.entries(Pages).filter(([path]) => !PROTECTED_PATHS.includes(`/${path}`)).map(([path, Page]) => (
        <Route
          key={path}
          path={`/${path}`}
          caseSensitive
          element={
            <LayoutWrapper currentPageName={path}>
              <Page />
            </LayoutWrapper>
          }
        />
      ))}
      {/* Canonical lowercase public routes */}
      <Route path="/pricing" element={<LayoutWrapper currentPageName="Pricing"><Pricing /></LayoutWrapper>} />
      <Route path="/valentara-ai" element={<LayoutWrapper currentPageName="ValentaraAI"><ValentaraAI /></LayoutWrapper>} />
      <Route path="/about" element={<LayoutWrapper currentPageName="About"><About /></LayoutWrapper>} />
      <Route path="/blog" element={<LayoutWrapper currentPageName="Blog"><Blog /></LayoutWrapper>} />
      <Route path="/blog/:slug" element={<LayoutWrapper currentPageName="BlogArticle"><BlogArticle /></LayoutWrapper>} />
      <Route path="/careers" element={<LayoutWrapper currentPageName="Careers"><Careers /></LayoutWrapper>} />
      <Route path="/press" element={<LayoutWrapper currentPageName="Press"><Press /></LayoutWrapper>} />
      <Route path="/help" element={<LayoutWrapper currentPageName="HelpCenter"><HelpCenter /></LayoutWrapper>} />
      <Route path="/contact" element={<LayoutWrapper currentPageName="Contact"><Contact /></LayoutWrapper>} />
      <Route path="/status" element={<LayoutWrapper currentPageName="Status"><Status /></LayoutWrapper>} />
      <Route path="/templates" element={<LayoutWrapper currentPageName="Templates"><Templates /></LayoutWrapper>} />
      <Route path="/changelog" element={<LayoutWrapper currentPageName="Changelog"><Changelog /></LayoutWrapper>} />
      <Route path="/privacy" element={<LayoutWrapper currentPageName="PrivacyPolicy"><PrivacyPolicy /></LayoutWrapper>} />
      <Route path="/terms" element={<LayoutWrapper currentPageName="TermsOfService"><TermsOfService /></LayoutWrapper>} />
      <Route path="/cookies" element={<LayoutWrapper currentPageName="CookiePolicy"><CookiePolicy /></LayoutWrapper>} />
      {/* Feature / solution / integration / enterprise pages */}
      <Route path="/features" element={<LayoutWrapper currentPageName="Features"><Features /></LayoutWrapper>} />
      <Route path="/features/:slug" element={<LayoutWrapper currentPageName="FeaturePage"><FeaturePage /></LayoutWrapper>} />
      <Route path="/solutions/:slug" element={<LayoutWrapper currentPageName="SolutionPage"><SolutionPage /></LayoutWrapper>} />
      <Route path="/integrations/:slug" element={<LayoutWrapper currentPageName="IntegrationPage"><IntegrationPage /></LayoutWrapper>} />
      <Route path="/enterprise" element={<LayoutWrapper currentPageName="Enterprise"><Enterprise /></LayoutWrapper>} />
      {PUBLIC_GUIDE_PATHS.map((path) => <Route key={path} path={path} element={<LayoutWrapper currentPageName="PublicGuide"><PublicGuide /></LayoutWrapper>} />)}
      {/* Internal admin tooling (noindex, robots-blocked, admin-gated) */}
      <Route path="/seo-audit" element={<LayoutWrapper currentPageName="SEOAudit"><SEOAudit /></LayoutWrapper>} />
      {/* Checkout results + tokenised share links (noindex; /Share kept for existing external links) */}
      <Route path="/UpgradeProSuccess" element={<LayoutWrapper currentPageName="UpgradeProSuccess"><UpgradeProSuccess /></LayoutWrapper>} />
      <Route path="/UpgradeUltraSuccess" element={<LayoutWrapper currentPageName="UpgradeUltraSuccess"><UpgradeUltraSuccess /></LayoutWrapper>} />
      <Route path="/Share" element={<LayoutWrapper currentPageName="Share"><Share /></LayoutWrapper>} />
      <Route path="/share" element={<LayoutWrapper currentPageName="Share"><Share /></LayoutWrapper>} />
      <Route path="/share/:token" element={<LayoutWrapper currentPageName="Share"><Share /></LayoutWrapper>} />
      <Route path="/auth" element={<Auth />} />
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route path="/auth/confirm" element={<AuthCallback confirmation />} />
      <Route path="/auth/reset-password" element={<Auth />} />
      <Route path="/invite/:token" element={<Invite />} />
      <Route path="/login" element={<Navigate to="/auth" replace />} />
      {/* Protected routes — require login */}
      {Object.entries(Pages).filter(([path]) => PROTECTED_PATHS.includes(`/${path}`)).map(([path, Page]) => (
        <Route key={"protected_" + path} path={`/${path}`} element={
          <ProtectedRoute>
            <LayoutWrapper currentPageName={path}><Page /></LayoutWrapper>
          </ProtectedRoute>
        } />
      ))}
      <Route path="*" element={<NotFound />} />
    </Routes>
    </Suspense>
    </>
  );
};


function App() {

  return (
    <ThemeProvider>
      <ErrorBoundary>
        <Router>
          <PresentationProvider><AuthenticatedApp /></PresentationProvider>
        </Router>
      </ErrorBoundary>
    </ThemeProvider>
  )
}

export default App
