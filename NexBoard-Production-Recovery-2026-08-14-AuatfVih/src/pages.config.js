/**
 * pages.config.js - Page routing configuration
 * 
 * This file is AUTO-GENERATED. Do not add imports or modify PAGES manually.
 * Pages are auto-registered when you create files in the ./pages/ folder.
 * 
 * THE ONLY EDITABLE VALUE: mainPage
 * This controls which page is the landing page (shown when users visit the app).
 * 
 * Example file structure:
 * 
 *   import HomePage from './pages/HomePage';
 *   import Dashboard from './pages/Dashboard';
 *   import Settings from './pages/Settings';
 *   
 *   export const PAGES = {
 *       "HomePage": HomePage,
 *       "Dashboard": Dashboard,
 *       "Settings": Settings,
 *   }
 *   
 *   export const pagesConfig = {
 *       mainPage: "HomePage",
 *       Pages: PAGES,
 *   };
 * 
 * Example with Layout (wraps all pages):
 *
 *   import Home from './pages/Home';
 *   import Settings from './pages/Settings';
 *   import __Layout from './Layout.jsx';
 *
 *   export const PAGES = {
 *       "Home": Home,
 *       "Settings": Settings,
 *   }
 *
 *   export const pagesConfig = {
 *       mainPage: "Home",
 *       Pages: PAGES,
 *       Layout: __Layout,
 *   };
 *
 * To change the main page from HomePage to Dashboard, use find_replace:
 *   Old: mainPage: "HomePage",
 *   New: mainPage: "Dashboard",
 *
 * The mainPage value must match a key in the PAGES object exactly.
 */
import { lazy } from 'react';
import __Layout from './Layout.jsx';

const About = lazy(() => import('./pages/About'));
const Blog = lazy(() => import('./pages/Blog'));
const Canvas = lazy(() => import('./pages/Canvas'));
const Careers = lazy(() => import('./pages/Careers'));
const Changelog = lazy(() => import('./pages/Changelog'));
const Contact = lazy(() => import('./pages/Contact'));
const CookiePolicy = lazy(() => import('./pages/CookiePolicy'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const HelpCenter = lazy(() => import('./pages/HelpCenter'));
const Home = lazy(() => import('./pages/Home'));
const Press = lazy(() => import('./pages/Press'));
const Pricing = lazy(() => import('./pages/Pricing'));
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy'));
const Profile = lazy(() => import('./pages/Profile'));
const Status = lazy(() => import('./pages/Status'));
const Templates = lazy(() => import('./pages/Templates'));
const TermsOfService = lazy(() => import('./pages/TermsOfService'));
const ValentaraAI = lazy(() => import('./pages/ValentaraAI'));


export const PAGES = {
    "About": About,
    "Blog": Blog,
    "Canvas": Canvas,
    "Careers": Careers,
    "Changelog": Changelog,
    "Contact": Contact,
    "CookiePolicy": CookiePolicy,
    "Dashboard": Dashboard,
    "HelpCenter": HelpCenter,
    "Home": Home,
    "Press": Press,
    "Pricing": Pricing,
    "PrivacyPolicy": PrivacyPolicy,
    "Profile": Profile,
    "Status": Status,
    "Templates": Templates,
    "TermsOfService": TermsOfService,
    "ValentaraAI": ValentaraAI,
}

export const pagesConfig = {
    mainPage: "Home",
    Pages: PAGES,
    Layout: __Layout,
};