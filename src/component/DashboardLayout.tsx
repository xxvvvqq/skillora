import { motion, AnimatePresence } from 'framer-motion';
import { User, Settings, Users, FileText, LogOut, Menu, X, Search } from 'lucide-react';
import { useClerk, useUser } from '@clerk/clerk-react';
import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import ProfileOnboarding from './ProfileOnboarding';

interface DashboardLayoutProps {
  role: 'candidate' | 'employer';
  activeTab: string;
  onTabChange: (tab: string) => void;
  children: React.ReactNode;
}

export default function DashboardLayout({ role, activeTab, onTabChange, children }: DashboardLayoutProps) {
  const { signOut } = useClerk();
  const { user } = useUser();
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    let mounted = true;
    if (user && !user.unsafeMetadata?.onboardingComplete) {
      setTimeout(() => {
        if (mounted) setShowOnboarding(true);
      }, 0);
    }
    return () => { mounted = false; };
  }, [user]);

  const candidateTabs = [
    { id: 'challenges', label: 'Explore gigs', icon: Search },
    { id: 'profile', label: 'My Profile', icon: User },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const employerTabs = [
    { id: 'overview', label: 'Overview', icon: FileText },
    { id: 'challenges', label: 'My gigs', icon: FileText },
    { id: 'pipeline', label: 'Pipeline', icon: Users },
    { id: 'leaderboard', label: 'Talent Pool', icon: Users },
    { id: 'profile', label: 'Company Profile', icon: User },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const tabs = role === 'candidate' ? candidateTabs : employerTabs;

  return (
    <div className="h-screen w-full bg-[#f8fbfa] flex font-sans transition-colors duration-200 overflow-hidden relative">
      
      {/* Background Soft Subtle Grid (Optional for a premium feel) */}
      <div className="fixed inset-0 z-0 pointer-events-none bg-white" />

      <ProfileOnboarding isOpen={showOnboarding} onClose={() => setShowOnboarding(false)} />

      {/* Persistent Left Sidebar (Desktop) */}
      <aside className="w-64 bg-[#132c28] border-r border-[#132c28] flex-col shrink-0 hidden md:flex h-full z-10 relative">
         <div className="h-20 flex items-center px-8 border-b border-black/5 shrink-0">
           <Link to="/" className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
             <div className="w-8 h-8 bg-[#357b70] rounded-[5px] grid place-items-center text-white text-sm">S</div>
             Skillora
           </Link>
         </div>
         
         <div className="flex-1 overflow-y-auto py-8 px-4 flex flex-col gap-2">
           {tabs.map((tab) => {
             const Icon = tab.icon;
             const isActive = activeTab === tab.id;
             return (
               <button
                 key={tab.id}
                 onClick={() => onTabChange(tab.id)}
                 className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-semibold transition-all relative ${
                   isActive 
                     ? 'bg-[#357b70] text-white rounded-[5px]' 
                     : 'text-white/65 hover:bg-white/10 hover:text-white rounded-[5px]'
                 }`}
               >
                 <Icon size={18} className={isActive ? 'text-white' : 'text-current'} />
                 {tab.label}
               </button>
             );
           })}
         </div>

         <div className="p-6 border-t border-black/5 flex flex-col gap-4 shrink-0">
            <div className="text-[10px] font-bold tracking-widest uppercase text-white/40 text-center">
              Logged in as {role === 'candidate' ? 'Candidate' : 'Employer'}
            </div>
            <button
              onClick={() => signOut({ redirectUrl: '/' })}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-[5px] text-sm font-semibold text-white/75 hover:bg-white/10 transition-colors"
            >
              <LogOut size={18} /> Log Out
            </button>
         </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col h-full overflow-hidden relative z-10">
        
        {/* Mobile Header */}
        <header className="md:hidden h-16 bg-white/80 backdrop-blur-md border-b border-black/5 flex items-center px-6 justify-between shrink-0 z-50 relative">
           <Link to="/" className="text-xl font-bold tracking-tight flex items-center gap-2">
             <div className="w-5 h-5 bg-black rounded-md"></div> Skillora
           </Link>
           <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="p-2 rounded-xl hover:bg-black/5 transition-colors text-black">
             {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
           </button>
        </header>

        {/* Mobile Dropdown Menu */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div 
              initial={{ opacity: 0, y: -10 }} 
              animate={{ opacity: 1, y: 0 }} 
              exit={{ opacity: 0, y: -10 }}
              className="md:hidden absolute top-16 left-0 right-0 bg-white border-b border-black/5 p-6 z-40 flex flex-col gap-2 shadow-xl"
            >
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => { onTabChange(tab.id); setMobileMenuOpen(false); }}
                    className={`flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-semibold transition-all ${
                      isActive ? 'bg-[#357b70] text-white' : 'text-[#132c28]'
                    }`}
                  >
                    <Icon size={18} />
                    {tab.label}
                  </button>
                );
              })}
              <div className="h-px bg-black/5 my-4" />
              <button
                onClick={() => signOut({ redirectUrl: '/' })}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-semibold text-black hover:bg-black/5 transition-colors"
              >
                <LogOut size={18} /> Log Out
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Scrollable Page Content */}
        <div className="flex-1 overflow-y-auto p-4 md:p-8 lg:p-12 relative bg-[#f8fbfa]">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.3 }}
            className="w-full max-w-[90rem] mx-auto bg-transparent relative"
          >
            {children}
          </motion.div>
        </div>
      </main>
    </div>
  );
}
