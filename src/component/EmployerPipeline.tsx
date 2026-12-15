import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ShieldCheck,
  Mail,
  Phone,
  Code2,
  Users,
  MoreHorizontal,
  MessageSquare,
  ArrowRight,
} from "lucide-react";
import SubmissionViewer from "./SubmissionViewer";
import toast from "react-hot-toast";
import { useAuth } from "@clerk/clerk-react";
import { authenticatedFetch } from "../utils/api";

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

interface EmployerPipelineProps {
  candidates: Candidate[];
  unlockedProfiles: Record<string, UnlockedInfo>;
}

export default function EmployerPipeline({
  candidates,
  unlockedProfiles,
}: EmployerPipelineProps) {
  const { getToken } = useAuth();
  const unlockedCandidates = candidates.filter((c) => unlockedProfiles[c.id]);

  const [stages, setStages] = useState<Record<string, string[]>>({
    Shortlisted: [],
    Interviewing: [],
    "Offer Extended": [],
    Hired: [],
  });

  useEffect(() => {
    const newStages: Record<string, string[]> = {
      Shortlisted: [],
      Interviewing: [],
      "Offer Extended": [],
      Hired: [],
    };

    candidates.forEach((c) => {
      const info = unlockedProfiles[c.id];
      if (info) {
        const stage = info.stage || "Shortlisted";
        if (newStages[stage]) {
          newStages[stage].push(c.id);
        } else {
          newStages["Shortlisted"].push(c.id);
        }
      }
    });
    setTimeout(() => {
      setStages(newStages);
    }, 0);
  }, [unlockedProfiles, candidates]);

  const [activeCandidateId, setActiveCandidateId] = useState<string | null>(
    null,
  );

  const moveCandidate = async (candidateId: string, toStage: string) => {
    try {
      const response = await authenticatedFetch(`/api/unlocks/${candidateId}/stage`, getToken, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage: toStage }),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.detail || `Could not update pipeline stage (${response.status})`);
      }

      setStages((prev) => {
        const newStages = { ...prev };
        Object.keys(newStages).forEach((key) => {
          newStages[key] = newStages[key].filter((id) => id !== candidateId);
        });
        newStages[toStage].push(candidateId);
        return newStages;
      });
    } catch (error) {
      console.error("Failed to update pipeline stage:", error);
      toast.error(error instanceof Error ? error.message : "Could not update pipeline stage.");
    }
  };

  const getCandidate = (id: string) => candidates.find((c) => c.id === id);
  const activeCandidate = activeCandidateId
    ? getCandidate(activeCandidateId)
    : null;

  return (
    <div className="flex flex-col gap-10 min-h-[70vh] pb-12">
      <div>
        <h1 className="text-3xl font-black tracking-tight uppercase">
          Pipeline
        </h1>
        <p className="text-[#050505]/70 mt-1">
          Manage your unlocked candidates through the hiring process.
        </p>
      </div>

      {unlockedCandidates.length === 0 ? (
        <div className="flex-1 border-2 border-dashed border-black/10 rounded-3xl flex flex-col items-center justify-center p-12 text-center bg-gray-50">
          <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center mb-6 shadow-sm">
            <Users size={32} className="text-black/40" />
          </div>
          <h3 className="text-xl font-bold mb-2 text-black">
            No Candidates Unlocked Yet
          </h3>
          <p className="text-black/60 max-w-sm mb-6 text-sm">
            Head over to the Talent Pool to unlock candidates and start building
            your pipeline.
          </p>
        </div>
      ) : (
        <div className="flex gap-6 overflow-x-auto pb-8 snap-x no-scrollbar -mx-6 px-6">
          {Object.entries(stages).map(([stageName, candidateIds]) => (
            <div
              key={stageName}
              className="min-w-[340px] max-w-[340px] flex flex-col snap-start shrink-0"
            >
              {/* Column Header */}
              <div className="flex items-center justify-between mb-4 sticky top-0 z-10 bg-white/80 backdrop-blur-md py-3 px-1 border-b border-black/5">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      stageName === "Shortlisted"
                        ? "bg-blue-500 shadow-sm shadow-blue-500/20"
                        : stageName === "Interviewing"
                          ? "bg-amber-500 shadow-sm shadow-amber-500/20"
                          : stageName === "Offer Extended"
                            ? "bg-purple-500 shadow-sm shadow-purple-500/20"
                            : "bg-blue-500 shadow-sm shadow-blue-500/20"
                    }`}
                  ></span>
                  <h3 className="font-bold text-sm tracking-wider text-black">
                    {stageName}
                  </h3>
                  <span className="text-xs font-bold text-black/60 bg-gray-100 px-2.5 py-0.5 rounded-full shadow-inner ml-1">
                    {candidateIds.length}
                  </span>
                </div>
                <button className="text-black/40 hover:text-black hover:bg-gray-100 p-1 rounded-lg transition-colors">
                  <MoreHorizontal size={16} />
                </button>
              </div>

              {/* Column Body */}
              <div className="flex flex-col gap-4 min-h-[500px] bg-gray-50/50 rounded-3xl p-3 border border-black/5 shadow-inner">
                {candidateIds.map((id, index) => {
                  const candidate = getCandidate(id);
                  if (!candidate) return null;
                  const info = unlockedProfiles[id];

                  return (
                    <motion.div
                      key={id}
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: index * 0.05 }}
                      className="bg-white border border-black/5 p-5 rounded-2xl shadow-sm hover:shadow-lg hover:-translate-y-1 cursor-grab active:cursor-grabbing group transition-all"
                    >
                      <div className="flex items-start justify-between mb-4">
                        <div className="flex gap-3">
                          <div className="w-12 h-12 bg-blue-50 flex items-center justify-center text-blue-600 font-bold text-lg shrink-0 rounded-xl shadow-sm">
                            {candidate.name.charAt(0)}
                          </div>
                          <div>
                            <div className="font-bold flex items-center gap-1.5 text-[15px] text-black">
                              {candidate.name}{" "}
                              <ShieldCheck
                                size={16}
                                className="text-blue-500"
                              />
                            </div>
                            <div className="text-[10px] uppercase tracking-widest font-bold text-black/40 mt-1">
                              {candidate.category}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2.5 mb-5 bg-gray-50 p-3.5 rounded-xl border border-black/5">
                        <div className="text-xs text-black/70 font-medium flex items-center gap-2">
                          <Mail size={14} className="text-blue-500" />{" "}
                          {info.email}
                        </div>
                        <div className="text-xs text-black/70 font-medium flex items-center gap-2">
                          <Phone size={14} className="text-blue-500" />{" "}
                          {info.phone}
                        </div>
                      </div>

                      <div className="flex items-center justify-between mt-auto">
                        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gray-50 rounded-lg">
                          <span className="text-[10px] uppercase tracking-widest font-bold text-black/40">
                            Score
                          </span>
                          <span className="text-xs font-bold text-black">
                            {candidate.score}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <button className="w-9 h-9 bg-white border border-black/5 rounded-xl flex items-center justify-center text-black/50 hover:text-black hover:bg-gray-50 shadow-sm transition-colors">
                            <MessageSquare size={16} />
                          </button>
                          <button
                            onClick={() => setActiveCandidateId(candidate.id)}
                            className="w-9 h-9 bg-white border border-black/5 rounded-xl flex items-center justify-center text-black/50 hover:text-black hover:bg-gray-50 shadow-sm transition-colors"
                          >
                            <Code2 size={16} />
                          </button>

                          <div className="relative bg-blue-50 hover:bg-blue-100 text-blue-600 transition-colors w-9 h-9 flex items-center justify-center rounded-xl">
                            <select
                              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                              onChange={(e) =>
                                moveCandidate(candidate.id, e.target.value)
                              }
                              value={stageName}
                            >
                              {Object.keys(stages).map((s) => (
                                <option key={s} value={s}>
                                  {s}
                                </option>
                              ))}
                            </select>
                            <ArrowRight size={16} />
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      <AnimatePresence>
        {activeCandidate && (
          <SubmissionViewer
            candidate={activeCandidate}
            onClose={() => setActiveCandidateId(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
