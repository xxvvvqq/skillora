/** * File: EmployerDashboard.tsx * Description: This file is part of the Skillora project frontend. * It contains the implementation for EmployerDashboard. * Added as requested to provide basic documentation for every code file. */ import {
  useState,
  useEffect,
} from "react";
import { motion, AnimatePresence } from "framer-motion";
import PricingModal from "./PricingModal";
import {
  Search,
  ShieldCheck,
  Zap,
  Lock,
  Unlock,
  Mail,
  Phone,
  X,
  Sparkles,
} from "lucide-react";
import toast from "react-hot-toast";
import { useAuth } from "@clerk/clerk-react";
import DashboardLayout from "./DashboardLayout";
import CompanyProfile from "./CompanyProfile";
import { UserProfile as ClerkUserProfile } from "@clerk/clerk-react";
import EmployerOverview from "./EmployerOverview";
import EmployerChallenges from "./EmployerChallenges";
import { authenticatedFetch } from "../utils/api";
import EmployerPipeline from "./EmployerPipeline";
interface Candidate {
  id: string;
  name: string;
  category: string;
  task: string;
  score: number;
  badge: string;
  status: string;
}
interface UnlockedInfo {
  email: string;
  phone: string;
  stage?: string;
}
export default function EmployerDashboard() {
  const { getToken } = useAuth();
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [loading, setLoading] = useState(true);
  const [isPricingOpen, setIsPricingOpen] =
    useState(false); /* Business State Mechanics  */
  const [employerCredits, setEmployerCredits] = useState(0);
  const [activeModalCandidate, setActiveModalCandidate] =
    useState<Candidate | null>(null);
  const [unlockedProfiles, setUnlockedProfiles] = useState<
    Record<string, UnlockedInfo>
  >({});
  const [isUnlockingLoading, setIsUnlockingLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("overview");
  useEffect(() => {
    authenticatedFetch("/api/leaderboard", getToken)
      .then((res) => {
        if (!res.ok) throw new Error("Backend unavailable");
        return res.json();
      })
      .then((data) => {
        setCandidates(data);
        setLoading(false);
      })
      .catch((err) => {
        console.error("Backend connection failed:", err);
        setCandidates([]);
        setLoading(false);
      });
    authenticatedFetch("/api/unlocks", getToken)
      .then((res) => {
        if (!res.ok) throw new Error(`Could not load unlocked profiles (${res.status})`);
        return res.json();
      })
      .then((data) => setUnlockedProfiles(data))
      .catch((err) => {
        console.error("Failed to fetch unlocked profiles", err);
        toast.error("Could not load unlocked profiles.");
      });
    authenticatedFetch("/api/account/credits", getToken)
      .then(async (response) => {
        if (!response.ok) throw new Error(`Could not load credit balance (${response.status})`);
        return response.json();
      })
      .then((data) => setEmployerCredits(data.balance))
      .catch((error: unknown) => {
        console.error("Failed to load employer credit balance:", error);
        toast.error(error instanceof Error ? error.message : "Could not load credit balance.");
      });
  }, [getToken]);
  const handleConfirmUnlock = async () => {
    if (!activeModalCandidate) return;
    setIsUnlockingLoading(true);
    try {
      const response = await authenticatedFetch("/api/unlock", getToken, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidate_id: activeModalCandidate.id }),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.detail || error?.error || `Unlock request failed (${response.status})`);
      }
      const data = await response.json();
      setEmployerCredits(data.balance);
      setUnlockedProfiles((prev) => ({
        ...prev,
        [activeModalCandidate.id]: {
          email: data.email,
          phone: data.phone,
          stage: data.stage,
        },
      }));
      toast.success(`Unlocked ${activeModalCandidate.name}'s profile!`);
      setActiveModalCandidate(null);
    } catch (err) {
      console.error("Failed to unlock candidate profile:", err);
      toast.error(err instanceof Error ? err.message : "Could not unlock candidate profile.");
    } finally {
      setIsUnlockingLoading(false);
    }
  };
  const filteredCandidates = candidates.filter((candidate) => {
    const matchesSearch =
      candidate.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      candidate.task.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory =
      selectedCategory === "All" || candidate.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });
  return (
    <DashboardLayout
      role="employer"
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      {" "}
      <AnimatePresence mode="wait">
        {" "}
        {activeTab === "overview" && (
          <motion.div
            key="overview"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            {" "}
            <EmployerOverview
              employerCredits={employerCredits}
              totalUnlocked={Object.keys(unlockedProfiles).length}
              onTabChange={setActiveTab}
            />{" "}
          </motion.div>
        )}{" "}
        {activeTab === "challenges" && (
          <motion.div
            key="challenges"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            {" "}
            <EmployerChallenges />{" "}
          </motion.div>
        )}{" "}
        {activeTab === "pipeline" && (
          <motion.div
            key="pipeline"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            {" "}
            <EmployerPipeline
              candidates={candidates}
              unlockedProfiles={unlockedProfiles}
            />{" "}
          </motion.div>
        )}{" "}
        {activeTab === "profile" && (
          <CompanyProfile
            key="profile"
            onEditProfile={() => setActiveTab("settings")}
          />
        )}{" "}
        {activeTab === "settings" && (
          <motion.div
            key="settings"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex justify-center w-full min-h-[80vh] items-start pt-8"
          >
            {" "}
              <ClerkUserProfile
                appearance={{
                  elements: {
                    rootBox:
                      "w-full max-w-5xl shadow-xl border border-black/5 rounded-3xl overflow-hidden",
                    card: "shadow-none bg-white",
                  },
                }}
              />{" "}
          </motion.div>
        )}{" "}
        {activeTab === "leaderboard" && (
          <motion.div
            key="leaderboard"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="relative"
          >
            {" "}
            {/* Upper Control Strip */}{" "}
            <div className="max-w-6xl mx-auto mb-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
              {" "}
              <div>
                {" "}
                <div className="flex items-center gap-2 text-black/60 font-semibold tracking-widest text-xs uppercase mb-3">
                  {" "}
                  <Zap size={16} /> Skillora Talent Pool{" "}
                </div>{" "}
                <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-black">
                  {" "}
                  Verified Performance Leaderboard{" "}
                </h1>{" "}
                <p className="text-black/60 mt-4 text-base max-w-xl leading-relaxed">
                  {" "}
                  Skip the CV screening. Hire straight from live, verified
                  software mini-challenge results.{" "}
                </p>{" "}
              </div>{" "}
              {/* Credit System Tracker Widget */}{" "}
              <div className="bg-white border border-black/5 rounded-3xl p-5 flex gap-6 items-center shadow-lg shrink-0">
                {" "}
                <div>
                  {" "}
                  <div className="text-xs text-black/40 uppercase font-bold tracking-widest mb-1">
                    Your Access Balance
                  </div>{" "}
                  <div className="text-2xl font-bold text-black flex items-center gap-2">
                    {" "}
                    <Sparkles size={20} className="text-yellow-500" />{" "}
                    {employerCredits} Credits{" "}
                  </div>{" "}
                </div>{" "}
                <div className="w-px bg-black/5 h-12"></div>{" "}
                <button
                  onClick={() => setIsPricingOpen(true)}
                  className="bg-black hover:bg-black/80 text-[#FFDF00] text-xs font-bold uppercase tracking-widest px-6 py-3 rounded-2xl transition-all"
                >
                  {" "}
                  Buy Credits{" "}
                </button>{" "}
              </div>{" "}
            </div>{" "}
            {/* Filter Control Section */}{" "}
            <div className="max-w-7xl mx-auto mb-10 flex flex-col md:flex-row gap-6 items-center justify-between">
              {" "}
              {/* Premium Search Bar */}{" "}
              <div className="relative w-full md:max-w-md group">
                {" "}
                <div className="absolute inset-y-0 left-0 pl-6 flex items-center pointer-events-none">
                  {" "}
                  <Search
                    className="text-gray-400 group-focus-within:text-black transition-colors"
                    size={20}
                  />{" "}
                </div>{" "}
                <input
                  type="text"
                  placeholder="Search candidates or tasks..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full bg-white border border-black/5 rounded-full pl-14 pr-6 py-4 text-sm font-medium shadow-sm focus:outline-none focus:border-black/20 focus:ring-4 focus:ring-black/5 transition-all placeholder:text-gray-400"
                />{" "}
              </div>{" "}
              {/* Category Pills */}{" "}
              <div className="flex flex-wrap gap-2 justify-center md:justify-end overflow-x-auto pb-2 md:pb-0 hide-scrollbar">
                {" "}
                {[
                  "All",
                  "Engineering",
                  "Accounting",
                  "Legal",
                  "Marketing",
                  "Design",
                  "Sales",
                  "HR",
                  "Product",
                  "Support",
                  "IT",
                  "Writing",
                ].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-5 py-2.5 rounded-full text-xs font-bold tracking-widest uppercase transition-all border ${
                      selectedCategory === cat
                        ? "bg-black text-[#FFDF00] border-black shadow-md"
                        : "bg-white text-black/60 border-black/5 hover:border-black/20 hover:text-black shadow-sm"
                    }`}
                  >
                    {" "}
                    {cat}{" "}
                  </button>
                ))}{" "}
              </div>{" "}
            </div>{" "}
            {/* Core Candidate Directory Grid */}{" "}
            <div className="max-w-7xl mx-auto">
              {" "}
              {loading ? (
                <div className="text-center py-12 text-[#050505]/70 bg-transparent dark:bg-[#111827] rounded-none border border-black dark:border-black">
                  Connecting to pipeline...
                </div>
              ) : filteredCandidates.length === 0 ? (
                <div className="text-center py-12 text-[#050505]/70 bg-transparent dark:bg-[#111827] rounded-none border border-black dark:border-black">
                  No candidates found.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                  {" "}
                  {filteredCandidates.map((candidate, index) => {
                    const isUnlocked = unlockedProfiles[candidate.id];
                    return (
                      <motion.div
                        key={candidate.id}
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: index * 0.05 }}
                        className="bg-white border border-black/5 rounded-3xl overflow-hidden shadow-lg hover:shadow-2xl hover:-translate-y-1 transition-all duration-300 group flex flex-col relative"
                      >
                        {" "}
                        {/* Top Gradient Banner */}{" "}
                        <div className="h-20 bg-gradient-to-r from-gray-50 to-gray-100 group-hover:from-blue-50 group-hover:to-purple-50 transition-colors border-b border-black/5 relative">
                          {" "}
                          <div className="absolute top-4 right-4 flex flex-col items-end">
                            {" "}
                            <div className="text-xs font-bold text-black bg-white shadow-sm border border-black/5 px-2.5 py-1 rounded-full flex items-baseline gap-0.5">
                              {" "}
                              {candidate.score}
                              <span className="text-[10px] text-black/40">
                                /100
                              </span>{" "}
                            </div>{" "}
                          </div>{" "}
                        </div>{" "}
                        {/* Avatar */}{" "}
                        <div className="px-6 relative flex justify-between items-end -mt-10 mb-4">
                          {" "}
                          <div className="relative">
                            {" "}
                            <div className="w-20 h-20 rounded-2xl bg-gradient-to-tr from-slate-900 to-black flex items-center justify-center text-white font-black text-3xl shadow-lg border-4 border-white">
                              {" "}
                              {candidate.name.charAt(0)}{" "}
                            </div>{" "}
                            <div className="absolute -bottom-2 -right-2 w-7 h-7 bg-black rounded-full border-2 border-white flex items-center justify-center text-[#FFDF00] font-bold text-xs shadow-md">
                              {" "}
                              #{index + 1}{" "}
                            </div>{" "}
                          </div>{" "}
                        </div>{" "}
                        {/* Candidate Info */}{" "}
                        <div className="px-6 flex-1 flex flex-col">
                          {" "}
                          <div className="font-bold text-2xl text-black flex items-center gap-2 tracking-tight mb-2">
                            {" "}
                            {candidate.name}{" "}
                            <ShieldCheck size={18} className="text-blue-500" />{" "}
                          </div>{" "}
                          <div className="mt-1 flex flex-wrap gap-2 mb-4">
                            {" "}
                            <span className="text-[10px] font-bold text-black/60 bg-gray-50 border border-black/5 uppercase tracking-widest px-2.5 py-1 rounded-md">
                              {" "}
                              {candidate.category}{" "}
                            </span>{" "}
                            <span className="text-[10px] font-bold text-blue-600 bg-blue-50 border border-blue-100 px-2.5 py-1 rounded-md">
                              {" "}
                              {candidate.badge}{" "}
                            </span>{" "}
                          </div>{" "}
                          <div className="mt-2 bg-gray-50 p-4 rounded-2xl border border-black/5 mb-6 flex-1 shadow-inner">
                            {" "}
                            <div className="text-[10px] font-bold uppercase tracking-widest text-black/40 mb-1.5">
                              Recent Challenge
                            </div>{" "}
                            <div className="text-sm font-semibold text-black line-clamp-2">
                              {candidate.task}
                            </div>{" "}
                          </div>{" "}
                        </div>{" "}
                        {/* Action Area */}{" "}
                        <div className="px-6 pb-6 mt-auto">
                          {" "}
                          {isUnlocked ? (
                            <div className="flex flex-col gap-2 bg-green-50 border border-green-100 p-4 rounded-2xl">
                              {" "}
                              <div className="flex items-center gap-2 text-xs font-semibold text-green-800 ">
                                {" "}
                                <Mail
                                  size={14}
                                  className="text-green-600"
                                />{" "}
                                {isUnlocked.email}{" "}
                              </div>{" "}
                              <div className="flex items-center gap-2 text-xs font-semibold text-green-800 ">
                                {" "}
                                <Phone
                                  size={14}
                                  className="text-green-600"
                                />{" "}
                                {isUnlocked.phone}{" "}
                              </div>{" "}
                            </div>
                          ) : (
                            <button
                              onClick={() => setActiveModalCandidate(candidate)}
                              className="w-full flex items-center justify-center gap-2 bg-black hover:bg-black/80 text-[#FFDF00] py-3.5 rounded-2xl text-sm font-bold transition-all shadow-md"
                            >
                              {" "}
                              <Lock size={16} /> Unlock Profile{" "}
                            </button>
                          )}{" "}
                        </div>{" "}
                      </motion.div>
                    );
                  })}{" "}
                </div>
              )}{" "}
            </div>{" "}
            {/* Elegant Unlock Confirmation Modal Context Block */}{" "}
            <AnimatePresence>
              {" "}
              {activeModalCandidate && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                  {" "}
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => setActiveModalCandidate(null)}
                    className="absolute inset-0 bg-black/40 backdrop-blur-sm"
                  />{" "}
                  <motion.div
                    initial={{ scale: 0.95, opacity: 0, y: 20 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    exit={{ scale: 0.95, opacity: 0, y: 20 }}
                    className="bg-white border border-black/5 rounded-[2rem] max-w-md w-full p-8 relative shadow-2xl z-10"
                  >
                    {" "}
                    <button
                      onClick={() => setActiveModalCandidate(null)}
                      className="absolute top-6 right-6 text-black/40 hover:text-black transition-colors"
                    >
                      {" "}
                      <X size={24} />{" "}
                    </button>{" "}
                    <div className="w-16 h-16 rounded-2xl bg-[#FFDF00] text-black flex items-center justify-center mb-6 shadow-sm">
                      {" "}
                      <Unlock size={28} />{" "}
                    </div>{" "}
                    <h3 className="text-3xl font-bold tracking-tight mb-3">
                      Unlock Candidate Credentials
                    </h3>{" "}
                    <p className="text-base text-black/60 leading-relaxed mb-6">
                      {" "}
                      You are unlocking full contact information for{" "}
                      <strong className="text-black font-bold">
                        {activeModalCandidate.name}
                      </strong>
                      . This candidate achieved a verified execution score of{" "}
                      <span className="text-black font-bold">
                        {activeModalCandidate.score}/100
                      </span>
                      .{" "}
                    </p>{" "}
                    <div className="mb-8 bg-gray-50 border border-black/5 p-5 rounded-2xl flex items-center justify-between shadow-inner">
                      {" "}
                      <span className="text-black/60 font-semibold text-sm">
                        Transaction Cost:
                      </span>{" "}
                      <span className="font-bold text-black flex items-center gap-1.5 text-lg">
                        {" "}
                        <Sparkles size={18} className="text-yellow-500" /> 1
                        Credit{" "}
                      </span>{" "}
                    </div>{" "}
                    <div className="flex gap-4">
                      {" "}
                      <button
                        onClick={() => setActiveModalCandidate(null)}
                        className="flex-1 border border-black/10 bg-white hover:bg-gray-50 font-bold py-3.5 rounded-xl text-sm transition-all"
                      >
                        {" "}
                        Cancel{" "}
                      </button>{" "}
                      <button
                        onClick={handleConfirmUnlock}
                        disabled={employerCredits <= 0 || isUnlockingLoading}
                        className="flex-1 bg-black hover:bg-black/80 disabled:bg-black/20 text-[#FFDF00] font-bold py-3.5 rounded-xl text-sm shadow-md transition-all"
                      >
                        {" "}
                        {isUnlockingLoading
                          ? "Authorizing..."
                          : "Confirm Unlock"}{" "}
                      </button>{" "}
                    </div>{" "}
                    {employerCredits <= 0 && (
                      <p className="text-xs text-red-500 font-bold text-center mt-6">
                        {" "}
                        Insufficient account balance. Please purchase additional
                        workspace credits.{" "}
                      </p>
                    )}{" "}
                  </motion.div>{" "}
                </div>
              )}{" "}
            </AnimatePresence>{" "}
            <PricingModal
              isOpen={isPricingOpen}
              onClose={() => setIsPricingOpen(false)}
            />{" "}
          </motion.div>
        )}{" "}
      </AnimatePresence>{" "}
    </DashboardLayout>
  );
}
