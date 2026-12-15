import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Clock, Sparkles, ChevronRight, User, Lock, Unlock, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth, UserProfile as ClerkUserProfile } from '@clerk/clerk-react';
import toast from 'react-hot-toast';
import DashboardLayout from './DashboardLayout';
import UserProfile from './UserProfile';
import CandidatePricingModal from './CandidatePricingModal';
import { apiUrl, authenticatedFetch } from '../utils/api';

interface Challenge {
  id: string;
  title: string;
  company: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  duration: string;
  tags: string[];
  reward: string;
  participants: number;
  status?: string;
  isPremium?: boolean;
  cost?: number;
}

export default function CandidatePortal() {
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('All');
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('challenges');
  const [candidateCredits, setCandidateCredits] = useState(0);
  const [isUnlockingLoading, setIsUnlockingLoading] = useState(false);
  const navigate = useNavigate();
  const { getToken } = useAuth();
  const [isPricingOpen, setIsPricingOpen] = useState(false);
  const [activeModalChallenge, setActiveModalChallenge] = useState<Challenge | null>(null);

  // Fetch all active platform challenges from FastAPI on mount
  useEffect(() => {
    fetch(apiUrl('/api/challenges'))
      .then((res) => {
        if (!res.ok) throw new Error("Backend unavailable");
        return res.json();
      })
      .then((data) => {
        setChallenges(data.filter((challenge: Challenge) => challenge.status === 'Active'));
        setLoading(false);
      })
      .catch((err) => {
        console.error("Backend connection failed:", err);
        setChallenges([]);
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    authenticatedFetch('/api/account/credits', getToken)
      .then(async (response) => {
        if (!response.ok) throw new Error(`Could not load credit balance (${response.status})`);
        return response.json();
      })
      .then((data) => setCandidateCredits(data.balance))
      .catch((error: unknown) => {
        console.error('Failed to load candidate credit balance:', error);
        toast.error(error instanceof Error ? error.message : 'Could not load credit balance.');
      });
  }, [getToken]);

  const handleStartChallenge = (challenge: Challenge) => {
    if (challenge.isPremium) {
      setActiveModalChallenge(challenge);
    } else {
      // Free challenge, go straight to sandbox and optionally award token logic later
      navigate(`/sandbox/${challenge.id}`);
    }
  };

  const handleConfirmUnlock = async () => {
    if (!activeModalChallenge) return;
    setIsUnlockingLoading(true);
    try {
      const response = await authenticatedFetch(
        `/api/challenges/${encodeURIComponent(activeModalChallenge.id)}/unlock`,
        getToken,
        { method: 'POST' },
      );
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(result?.detail || `Could not unlock challenge (${response.status})`);
      }
      setCandidateCredits(result.balance);
      navigate(`/sandbox/${activeModalChallenge.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not unlock challenge.');
    } finally {
      setIsUnlockingLoading(false);
    }
  };

  const filteredChallenges = challenges.filter(c => {
    const matchesSearch = c.title.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          c.company.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesDifficulty = selectedDifficulty === 'All' || c.difficulty === selectedDifficulty;
    return matchesSearch && matchesDifficulty;
  });

  return (
    <DashboardLayout role="candidate" activeTab={activeTab} onTabChange={setActiveTab}>
      <AnimatePresence mode="wait">
        {activeTab === 'challenges' && (
          <motion.div
            key="challenges"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="w-full relative"
          >
            {/* Header Section with Credit Tracker */}
            <div className="mb-10 flex flex-col md:flex-row md:items-start justify-between gap-6">
              <div>
                <div className="flex items-center gap-2 text-black/60 font-semibold tracking-widest text-xs uppercase mb-3">
                  <Sparkles size={16} /> Open Challenges
                </div>
                <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-[#050505]">
                  Prove Your Skills
                </h1>
                <p className="text-black/60 mt-4 text-base max-w-xl leading-relaxed">
                  Complete real-world tasks set by top companies. Use verified credits to access premium challenges.
                </p>
              </div>

              <div className="bg-white border border-black/5 rounded-3xl p-5 flex gap-6 items-center shadow-lg shrink-0">
                <div>
                  <div className="text-xs text-black/40 uppercase font-bold tracking-widest mb-1">Premium balance</div>
                  <div className="text-2xl font-bold text-black flex items-center gap-2">
                    <Sparkles size={20} className="text-yellow-500" /> {candidateCredits} Credits
                  </div>
                </div>
                <div className="w-px bg-black/5 h-12"></div>
                <button
                  onClick={() => setIsPricingOpen(true)}
                  className="bg-[#132c28] hover:bg-[#357b70] text-white text-xs font-bold uppercase tracking-widest px-6 py-3 rounded-xl transition-all"
                >
                  Buy Credits
                </button>
              </div>
            </div>

            {/* Filters */}
            <div className="flex flex-col md:flex-row gap-4 mb-10">
              <div className="relative flex-1 group">
                <Search className="absolute left-6 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-black transition-colors" size={20} />
                <input
                  type="text"
                  placeholder="Search challenges or companies..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full bg-white border border-black/5 rounded-full pl-14 pr-6 py-4 text-sm font-medium shadow-sm focus:outline-none focus:border-black/20 focus:ring-4 focus:ring-black/5 transition-all"
                />
              </div>
              <div className="flex gap-2 shrink-0 overflow-x-auto pb-2 md:pb-0 hide-scrollbar">
                {['All', 'Easy', 'Medium', 'Hard'].map((diff) => (
                  <button
                    key={diff}
                    onClick={() => setSelectedDifficulty(diff)}
                    className={`px-6 py-4 rounded-full text-xs font-bold uppercase tracking-widest transition-all border ${
                      selectedDifficulty === diff
                        ? 'bg-[#132c28] text-white border-[#132c28] shadow-md'
                        : 'bg-white text-black/60 border-black/5 hover:border-black/20 hover:text-black shadow-sm'
                    }`}
                  >
                    {diff}
                  </button>
                ))}
              </div>
            </div>

            {/* Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {loading ? (
                <div className="col-span-full text-center py-12 text-black/40 font-bold uppercase tracking-widest">Loading Challenges...</div>
              ) : filteredChallenges.length === 0 ? (
                <div className="col-span-full text-center py-12 text-black/40 font-bold uppercase tracking-widest border border-dashed border-black/10 rounded-3xl bg-white/50">No challenges found.</div>
              ) : (
                filteredChallenges.map((challenge, index) => (
                  <motion.div
                    key={challenge.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.1 }}
                    className="group bg-white border border-black/5 p-8 rounded-3xl shadow-lg hover:shadow-2xl hover:-translate-y-1 transition-all duration-300 flex flex-col relative"
                  >
                    {/* Free vs Premium Tag */}
                    <div className="absolute -top-3 left-8 flex">
                      {challenge.isPremium ? (
                        <div className="bg-[#FFDF00] text-black text-[10px] font-bold uppercase tracking-widest px-3 py-1.5 rounded-full flex items-center gap-1.5 shadow-md border border-black/5">
                          <Lock size={12} /> Premium ({challenge.cost} CR)
                        </div>
                      ) : (
                        <div className="bg-green-100 text-green-700 text-[10px] font-bold uppercase tracking-widest px-3 py-1.5 rounded-full flex items-center gap-1.5 shadow-sm border border-green-200">
                          <Unlock size={12} /> Free Task
                        </div>
                      )}
                    </div>

                    <div className="flex justify-between items-start mb-6 mt-2">
                      <div className="text-xs font-bold text-black bg-gray-100 rounded-lg px-3 py-1 uppercase tracking-widest">
                        {challenge.company}
                      </div>
                      <div className={`text-xs font-bold px-3 py-1 rounded-lg uppercase tracking-widest bg-gray-50 text-black/60 border border-black/5`}>
                        {challenge.difficulty}
                      </div>
                    </div>

                    <h3 className="text-2xl font-bold tracking-tight mb-3 text-black line-clamp-2">{challenge.title}</h3>
                    
                    <div className="flex flex-wrap gap-2 mb-8">
                      {challenge.tags.map(tag => (
                        <span key={tag} className="text-[10px] font-semibold text-black/60 bg-gray-50 border border-black/5 rounded-md px-2 py-1 uppercase tracking-widest">
                          {tag}
                        </span>
                      ))}
                    </div>

                    <div className="mt-auto pt-6 border-t border-black/5 flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-black/50">
                          <Clock size={14} /> {challenge.duration}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs font-medium text-black/50">
                          <User size={14} /> {challenge.participants}
                        </div>
                      </div>
                      <button 
                        onClick={() => handleStartChallenge(challenge)}
                        className={`px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest transition-all flex items-center gap-2 group-hover:gap-3 ${
                          challenge.isPremium ? 'bg-[#FFDF00] hover:bg-[#ffe533] text-black' : 'bg-black text-[#FAF5EF] hover:bg-black/80'
                        }`}
                      >
                        {challenge.isPremium ? 'Unlock' : 'Start'} <ChevronRight size={14} />
                      </button>
                    </div>
                  </motion.div>
                ))
              )}
            </div>

            {/* Unlock Confirmation Modal */}
            <AnimatePresence>
              {activeModalChallenge && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => setActiveModalChallenge(null)}
                    className="absolute inset-0 bg-[#050505]/40 backdrop-blur-sm"
                  />
                  <motion.div
                    initial={{ scale: 0.95, opacity: 0, y: 20 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    exit={{ scale: 0.95, opacity: 0, y: 20 }}
                    className="bg-white border border-black/5 rounded-[2rem] max-w-md w-full p-8 relative shadow-2xl z-10"
                  >
                    <button
                      onClick={() => setActiveModalChallenge(null)}
                      className="absolute top-6 right-6 text-black/40 hover:text-black transition-colors p-1"
                    >
                      <X size={24} />
                    </button>
                    
                    <div className="w-16 h-16 bg-[#FFDF00] rounded-2xl text-black flex items-center justify-center mb-6 shadow-sm">
                      <Lock size={24} />
                    </div>
                    
                    <h3 className="text-3xl font-bold tracking-tight mb-3">Unlock Challenge</h3>
                    <p className="text-base text-black/60 leading-relaxed mb-8">
                      Unlock <span className="font-bold text-black">{activeModalChallenge.title}</span> by {activeModalChallenge.company} with server-verified credits.
                    </p>

                    <div className="bg-gray-50 border border-black/5 rounded-2xl p-5 flex items-center justify-between mb-8 shadow-inner">
                      <span className="text-black/60 font-semibold text-sm">Unlock Cost:</span>
                      <span className="font-bold text-black flex items-center gap-1.5 text-lg">
                        <Sparkles size={18} className="text-yellow-500" /> {activeModalChallenge.cost} Credits
                      </span>
                    </div>

                    <div className="flex gap-4">
                      <button
                        onClick={() => setActiveModalChallenge(null)}
                        className="w-full border border-black/10 bg-white hover:bg-gray-50 font-bold py-3.5 rounded-xl text-sm transition-all"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={handleConfirmUnlock}
                        disabled={candidateCredits < (activeModalChallenge.cost || 0) || isUnlockingLoading}
                        className="flex-1 bg-[#132c28] hover:bg-[#357b70] disabled:bg-black/20 text-white font-bold py-3.5 rounded-xl text-sm shadow-md transition-all"
                      >
                        {isUnlockingLoading ? 'Verifying...' : 'Confirm'}
                      </button>
                    </div>
                    {candidateCredits < (activeModalChallenge.cost || 0) && (
                      <p className="text-xs text-red-500 font-bold text-center mt-6">
                        Insufficient credits. Purchase a package to continue.
                      </p>
                    )}
                  </motion.div>
                </div>
              )}
            </AnimatePresence>

            <CandidatePricingModal 
              isOpen={isPricingOpen} 
              onClose={() => setIsPricingOpen(false)} 
            />
          </motion.div>
        )}
        {activeTab === 'profile' && (
          <motion.div key="profile" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <UserProfile role="candidate" />
          </motion.div>
        )}
        {activeTab === 'settings' && (
          <motion.div key="settings" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex justify-center w-full min-h-[80vh] items-start pt-8">
            <ClerkUserProfile appearance={{
              elements: {
                rootBox: "w-full max-w-5xl shadow-[4px_4px_0_0_#050505] border border-black dark:border-black rounded-none overflow-hidden",
                card: "shadow-none"
              }
            }} />
          </motion.div>
        )}
      </AnimatePresence>
    </DashboardLayout>
  );
}
