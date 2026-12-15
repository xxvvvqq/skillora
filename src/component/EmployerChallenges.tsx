import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Users,
  ArrowRight,
  Play,
  Edit2,
  Sparkles,
  X,
  Briefcase,
  UploadCloud,
  Lock,
  FileText,
} from "lucide-react";
import toast from "react-hot-toast";
import { useAuth, useUser } from "@clerk/clerk-react";
import { useNavigate } from "react-router-dom";
import { authenticatedFetch } from "../utils/api";

interface Challenge {
  id: string;
  title: string;
  category: string;
  company: string;
  difficulty: string;
  points: number;
  description: string;
  duration: string;
  tags: string[];
  reward: string;
  participants: number;
  requirements: string[];
  files: { name: string; content?: string; url?: string }[];
  passingScore: number;
  isPremium: boolean;
  cost: number;
  status: string;
  avgScore: number;
}

export default function EmployerChallenges() {
  const { user } = useUser();
  const { getToken } = useAuth();
  const navigate = useNavigate();
  const [challenges, setChallenges] = useState<Challenge[]>([]);

  useEffect(() => {
    if (user) {
      // Fetch directly from Backend to avoid 8kb Clerk metadata limits
      authenticatedFetch("/api/employer/challenges", getToken)
        .then((res) => {
          if (!res.ok) throw new Error(`Could not load challenges (${res.status})`);
          return res.json() as Promise<Challenge[]>;
        })
        .then(setChallenges)
        .catch(err => console.error("Failed to fetch employer challenges:", err));
    }
  }, [user, getToken]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form State
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState("Accounting");
  const [newDescription, setNewDescription] = useState("");
  const [newDuration, setNewDuration] = useState("1h");
  const [newTools, setNewTools] = useState("");
  const [newPassingScore, setNewPassingScore] = useState("80");
  const [isPremiumTask, setIsPremiumTask] = useState(false);
  const [premiumCost, setPremiumCost] = useState("1");
  const [fileAttached, setFileAttached] = useState(false);

  const handleCreate = async () => {
    if (!newTitle.trim()) {
      toast.error("Please enter a challenge title");
      return;
    }
    if (!newDescription.trim()) {
      toast.error("Please enter a challenge description");
      return;
    }
    setIsCreating(true);

    try {
      let payloadToSave: Challenge;
      const existingChallenge = challenges.find((challenge) => challenge.id === editingId);

      if (editingId) {
        // Edit existing
        payloadToSave = {
          id: editingId,
          title: newTitle,
          category: newCategory,
          company: user?.fullName || "Skillora Employer",
          difficulty: existingChallenge?.difficulty || "Medium",
          points: existingChallenge?.points || 100,
          description: newDescription,
          duration: newDuration,
          tags: newTools ? newTools.split(",").map((t) => t.trim()) : [],
          reward: existingChallenge?.reward || "",
          participants: existingChallenge?.participants || 0,
          requirements: existingChallenge?.requirements || [],
          files: existingChallenge?.files || [],
          passingScore: parseInt(newPassingScore),
          isPremium: isPremiumTask,
          cost: parseInt(premiumCost),
          status: existingChallenge?.status || "Draft",
          avgScore: existingChallenge?.avgScore || 0,
        };
      } else {
        // Create new
        payloadToSave = {
          id: `chal-${Date.now()}`,
          title: newTitle,
          category: newCategory,
          company: user?.fullName || "Skillora Employer",
          difficulty: "Medium",
          points: 100,
          description: newDescription,
          duration: newDuration,
          tags: newTools ? newTools.split(",").map((t) => t.trim()) : [],
          reward: "",
          requirements: [],
          files: [],
          passingScore: parseInt(newPassingScore),
          isPremium: isPremiumTask,
          cost: parseInt(premiumCost),
          status: "Draft",
          participants: 0,
          avgScore: 0,
        };
      }

      const response = await authenticatedFetch(
        editingId
          ? `/api/challenges/${editingId}`
          : "/api/challenges",
        getToken,
        {
          method: editingId ? "PUT" : "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payloadToSave),
        },
      );

      if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.detail || `Could not save challenge (${response.status})`);
      }

      // Update local state directly to show it instantly
      setChallenges(prev => {
        if (editingId) {
          return prev.map(c => c.id === editingId ? payloadToSave : c);
        }
        return [...prev, payloadToSave];
      });
      toast.success(editingId ? "Challenge updated successfully!" : "Challenge drafted successfully!");
      setIsModalOpen(false);

      // Reset Form
      setNewTitle("");
      setNewCategory("Accounting");
      setNewDescription("");
      setNewDuration("1h");
      setNewTools("");
      setNewPassingScore("80");
      setIsPremiumTask(false);
      setPremiumCost("1");
      setFileAttached(false);
      setEditingId(null);
    } catch (err) {
      console.error("Failed to save challenge:", err);
      toast.error(err instanceof Error ? err.message : "Failed to save challenge.");
    } finally {
      setIsCreating(false);
    }
  };

  const handleAction = async (action: "publish" | "edit" | "view", challenge: Challenge) => {
    if (action === "publish") {
      try {
        const response = await authenticatedFetch(
          `/api/challenges/${challenge.id}/publish`,
          getToken,
          { method: "POST" }
        );
        if (!response.ok) throw new Error("Failed to publish challenge");
        setChallenges((previous) =>
          previous.map((item) =>
            item.id === challenge.id ? { ...item, status: "Active" } : item
          )
        );
        toast.success(`"${challenge.title}" is now live! Candidates can take it.`);
      } catch (error) {
        console.error("Failed to publish challenge:", error);
        toast.error("Could not publish challenge. Please try again.");
      }
    } else if (action === "edit") {
      setEditingId(challenge.id);
      setNewTitle(challenge.title || "");
      setNewCategory(challenge.category || "Accounting");
      setNewDescription(challenge.description || "");
      setNewDuration(challenge.duration || "1h");
      setNewTools(challenge.tags ? challenge.tags.join(", ") : "");
      setNewPassingScore(challenge.passingScore?.toString() || "80");
      setIsPremiumTask(challenge.isPremium || false);
      setPremiumCost(challenge.cost?.toString() || "1");
      setIsModalOpen(true);
    } else if (action === "view") {
      toast.success(`Loading preview for "${challenge.title}"...`);
      setTimeout(() => navigate(`/sandbox/${challenge.id}`), 800);
    }
  };

  return (
    <div className="flex flex-col gap-10 pb-12">
      <div className="flex flex-col md:flex-row md:justify-between md:items-end gap-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight bg-transparent uppercase">
            My Challenges
          </h1>
          <p className="text-black/60 mt-1">
            Manage the verified tests you've created for candidates.
          </p>
        </div>
        <button
          onClick={() => setIsModalOpen(true)}
          className="bg-blue-600 text-white font-bold text-sm px-6 py-3.5 rounded-2xl shadow-lg hover:shadow-xl hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] transition-all flex items-center gap-2 justify-center"
        >
          <Sparkles size={18} /> Create Challenge
        </button>
      </div>

      <div className="bg-white dark:bg-gray-900 border border-black/5 dark:border-white/5 rounded-3xl overflow-hidden shadow-lg">
        {/* Table Header (Desktop) */}
        <div className="hidden md:grid grid-cols-12 gap-4 p-6 border-b border-black/5 dark:border-white/5 bg-gray-50/50 dark:bg-gray-800/50 text-xs font-bold uppercase tracking-widest text-black/60 dark:text-white/60">
          <div className="col-span-5">Challenge Name</div>
          <div className="col-span-2 text-center">Status</div>
          <div className="col-span-2 text-center">Candidates</div>
          <div className="col-span-1 text-center">Avg Score</div>
          <div className="col-span-2 text-right">Actions</div>
        </div>

        {/* List Items */}
        <div className="flex flex-col divide-y divide-black/5 dark:divide-white/5">
          <AnimatePresence>
            {challenges.map((challenge, i) => (
              <motion.div
                key={challenge.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ delay: i * 0.05 }}
                className="grid grid-cols-1 md:grid-cols-12 gap-4 p-6 items-center hover:bg-gray-50/50 dark:hover:bg-gray-800/50 transition-colors group"
              >
                {/* Name & Category */}
                <div className="col-span-1 md:col-span-5 flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-white dark:bg-gray-800 flex items-center justify-center border border-black/5 dark:border-white/5 shadow-sm shrink-0 group-hover:scale-105 group-hover:shadow-md transition-all">
                    <Briefcase size={20} className="text-blue-500" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold bg-transparent mb-1 group-hover:text-blue-600 transition-colors">
                      {challenge.title}
                    </h3>
                    <div className="text-xs font-bold uppercase tracking-widest text-gray-400">
                      {challenge.category}
                    </div>
                  </div>
                </div>

                {/* Status */}
                <div className="col-span-1 md:col-span-2 flex md:justify-center">
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-widest ${
                      challenge.status === "Active"
                        ? "bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400"
                        : challenge.status === "Draft"
                          ? "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400"
                          : "bg-gray-100 text-black/60 dark:bg-white/5 dark:text-white/60"
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        challenge.status === "Active"
                          ? "bg-blue-500"
                          : challenge.status === "Draft"
                            ? "bg-amber-500"
                            : "bg-gray-400"
                      }`}
                    ></span>
                    {challenge.status}
                  </span>
                </div>

                {/* Stats */}
                <div className="col-span-1 md:col-span-3 grid grid-cols-2 md:grid-cols-3 gap-4 md:gap-0 items-center">
                  <div className="md:col-span-2 flex flex-col md:items-center">
                    <span className="text-gray-400 text-[10px] font-bold uppercase tracking-widest md:hidden mb-1">
                      Candidates
                    </span>
                    <span className="font-bold bg-transparent flex items-center gap-1.5 text-sm">
                      <Users size={14} className="text-black/40" />{" "}
                      {challenge.participants || 0}
                    </span>
                  </div>
                  <div className="md:col-span-1 flex flex-col md:items-center">
                    <span className="text-gray-400 text-[10px] font-bold uppercase tracking-widest md:hidden mb-1">
                      Avg Score
                    </span>
                    <span className="font-bold bg-transparent text-sm">
                      {challenge.avgScore}
                      <span className="text-gray-400 font-medium">/100</span>
                    </span>
                  </div>
                </div>

                {/* Actions */}
                <div className="col-span-1 md:col-span-2 flex items-center justify-end gap-2 mt-4 md:mt-0">
                  <button
                    onClick={() => handleAction("edit", challenge)}
                    className="p-2.5 text-gray-400 hover:text-black dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/5 rounded-xl transition-colors"
                  >
                    <Edit2 size={16} />
                  </button>
                  <button
                    onClick={() => handleAction("publish", challenge)}
                    className="p-2.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/10 rounded-xl transition-colors"
                  >
                    <Play size={16} />
                  </button>
                  <button
                    onClick={() => handleAction("view", challenge)}
                    className="flex items-center gap-2 px-4 py-2 text-xs font-bold bg-gray-50 dark:bg-white/5 hover:bg-gray-100 dark:hover:bg-white/10 rounded-xl transition-colors ml-2"
                  >
                    View <ArrowRight size={14} />
                  </button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>

      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsModalOpen(false)}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 20 }}
              className="relative bg-white dark:bg-gray-900 border border-black/5 dark:border-white/5 rounded-[2rem] p-8 md:p-10 w-full max-w-3xl max-h-[90vh] overflow-y-auto no-scrollbar shadow-2xl"
            >
              <button
                onClick={() => setIsModalOpen(false)}
                className="absolute top-6 right-6 text-black/40 hover:text-black dark:hover:text-white transition-colors"
              >
                <X size={24} />
              </button>

              <div className="flex items-center gap-4 mb-8 border-b border-black/5 dark:border-white/5 pb-6">
                <div className="w-14 h-14 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center shrink-0">
                  <Sparkles size={28} />
                </div>
                <div>
                  <h2 className="text-3xl font-bold bg-transparent tracking-tight text-black dark:text-white">
                    Draft Challenge
                  </h2>
                  <p className="text-xs font-semibold text-black/60 dark:text-white/60 uppercase tracking-widest mt-1">
                    Configure your verified assessment
                  </p>
                </div>
              </div>

              <div className="space-y-6">
                {/* Row 1: Title & Category */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-xs font-bold text-black dark:text-white uppercase tracking-widest mb-2">
                      Challenge Title
                    </label>
                    <input
                      type="text"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="e.g., Q3 Financial Reconciliation"
                      className="w-full bg-white dark:bg-gray-800 text-black dark:text-white border border-black/10 dark:border-white/10 rounded-xl px-4 py-3.5 text-sm font-semibold shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all placeholder:text-black/30 dark:placeholder:text-white/30"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-black dark:text-white uppercase tracking-widest mb-2">
                      Professional Category
                    </label>
                    <select
                      value={newCategory}
                      onChange={(e) => setNewCategory(e.target.value)}
                      className="w-full bg-white dark:bg-gray-800 text-black dark:text-white border border-black/10 dark:border-white/10 rounded-xl px-4 py-3.5 text-sm font-semibold shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all appearance-none cursor-pointer"
                    >
                      <option>Accounting</option>
                      <option>Legal</option>
                      <option>Engineering</option>
                      <option>Marketing</option>
                      <option>Design</option>
                      <option>Sales</option>
                      <option>Human Resources</option>
                      <option>Product Management</option>
                      <option>Customer Support</option>
                      <option>Healthcare</option>
                      <option>Education</option>
                      <option>IT Operations</option>
                      <option>Writing & Editing</option>
                    </select>
                  </div>
                </div>

                {/* Row 2: Description */}
                <div>
                  <label className="block text-xs font-bold text-black dark:text-white uppercase tracking-widest mb-2">
                    Challenge Brief / Description
                  </label>
                  <textarea
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder="Provide full instructions for the candidate..."
                    rows={4}
                    className="w-full bg-white dark:bg-gray-800 text-black dark:text-white border border-black/10 dark:border-white/10 rounded-xl px-4 py-3.5 text-sm font-semibold shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all resize-none placeholder:text-black/30 dark:placeholder:text-white/30"
                  />
                </div>

                {/* Row 3: Tools & Metrics */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="md:col-span-1">
                    <label className="block text-xs font-bold text-black dark:text-white uppercase tracking-widest mb-2">
                      Time Limit
                    </label>
                    <select
                      value={newDuration}
                      onChange={(e) => setNewDuration(e.target.value)}
                      className="w-full bg-white dark:bg-gray-800 text-black dark:text-white border border-black/10 dark:border-white/10 rounded-xl px-4 py-3.5 text-sm font-semibold shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all appearance-none cursor-pointer"
                    >
                      <option>1h</option>
                      <option>2h</option>
                      <option>4h</option>
                      <option>8h</option>
                      <option>12h</option>
                      <option>24h</option>
                      <option>48h</option>
                      <option>1 Week</option>
                    </select>
                  </div>
                  <div className="md:col-span-1">
                    <label className="block text-xs font-bold text-black dark:text-white uppercase tracking-widest mb-2">
                      Passing Score
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={newPassingScore}
                        onChange={(e) => setNewPassingScore(e.target.value)}
                        className="w-full bg-white dark:bg-gray-800 text-black dark:text-white border border-black/10 dark:border-white/10 rounded-xl px-4 py-3.5 text-sm font-semibold shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all pr-12"
                      />
                      <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-black/40 dark:text-white/50">
                        / 100
                      </span>
                    </div>
                  </div>
                  <div className="md:col-span-1">
                    <label className="block text-xs font-bold text-black dark:text-white uppercase tracking-widest mb-2">
                      Required Tools
                    </label>
                    <input
                      type="text"
                      value={newTools}
                      onChange={(e) => setNewTools(e.target.value)}
                      placeholder="e.g. Excel, Figma"
                      className="w-full bg-white dark:bg-gray-800 text-black dark:text-white border border-black/10 dark:border-white/10 rounded-xl px-4 py-3.5 text-sm font-semibold shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all placeholder:text-black/30 dark:placeholder:text-white/30"
                    />
                  </div>
                </div>

                {/* Row 4: File Upload (Mock) */}
                <div>
                  <label className="block text-xs font-bold text-black dark:text-white uppercase tracking-widest mb-2">
                    Attachments (Context / Datasets)
                  </label>
                  <button
                    onClick={() => setFileAttached(!fileAttached)}
                    className={`w-full flex flex-col items-center justify-center p-8 border-2 border-dashed rounded-2xl transition-all ${
                      fileAttached
                        ? "border-blue-500 bg-blue-50"
                        : "border-black/10 dark:border-white/20 bg-gray-50 dark:bg-transparent/5 hover:bg-gray-100"
                    }`}
                  >
                    {fileAttached ? (
                      <>
                        <FileText size={32} className="text-blue-500 mb-2" />
                        <span className="text-sm font-bold uppercase tracking-widest text-blue-600">
                          dataset_q3_final.csv attached
                        </span>
                        <span className="text-xs font-medium text-blue-500/70 mt-1">
                          Click to remove
                        </span>
                      </>
                    ) : (
                      <>
                        <UploadCloud
                          size={32}
                          className="text-black/40 dark:text-white/40 mb-2"
                        />
                        <span className="text-sm font-bold text-black/70 dark:text-white/60">
                          Upload files or drag and drop
                        </span>
                        <span className="text-xs font-medium text-black/40 dark:text-white/40 mt-1">
                          PDF, CSV, ZIP up to 50MB
                        </span>
                      </>
                    )}
                  </button>
                </div>

                {/* Row 5: Premium Economy Integration */}
                <div className="bg-yellow-50 p-6 rounded-3xl border border-yellow-200 shadow-sm">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div>
                      <div className="flex items-center gap-2 mb-1.5">
                        <Lock size={18} className="text-yellow-700" />
                        <h4 className="text-sm font-bold text-yellow-800">
                          Make this a Premium Task?
                        </h4>
                      </div>
                      <p className="text-sm text-yellow-700/80 leading-relaxed max-w-lg">
                        Require candidates to spend their Premium Credits to
                        attempt this challenge. Excellent for filtering only the
                        most serious applicants.
                      </p>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isPremiumTask}
                          onChange={() => setIsPremiumTask(!isPremiumTask)}
                          className="sr-only peer"
                        />
                        <div className="w-14 h-8 bg-black/10 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[4px] after:left-[4px] after:bg-white after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-blue-600 shadow-inner"></div>
                      </label>

                      {isPremiumTask && (
                        <div className="flex items-center gap-2 bg-white rounded-xl border border-black/10 px-3 py-2 shadow-sm">
                          <span className="text-xs font-bold text-black/60 uppercase tracking-wider">
                            Cost:
                          </span>
                          <input
                            type="number"
                            min="1"
                            max="10"
                            value={premiumCost}
                            onChange={(e) => setPremiumCost(e.target.value)}
                            className="w-10 bg-transparent text-black text-center font-bold focus:outline-none"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex gap-4 pt-6 mt-2 border-t border-black/5 dark:border-white/5">
                  <button
                    onClick={() => setIsModalOpen(false)}
                    className="flex-1 bg-gray-50 hover:bg-gray-100 dark:bg-white/5 dark:hover:bg-white/10 text-black dark:text-white font-bold py-3.5 rounded-xl transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleCreate}
                    disabled={isCreating}
                    className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-70 text-white font-bold py-3.5 rounded-xl flex items-center justify-center gap-2 transition-all shadow-md active:scale-[0.98]"
                  >
                    {isCreating ? "Validating..." : "Publish Challenge"}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
