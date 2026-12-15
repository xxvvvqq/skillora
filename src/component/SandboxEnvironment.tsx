import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Editor } from '@monaco-editor/react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, Clock, Play, Send, ChevronLeft, ShieldAlert } from 'lucide-react';
import { useAuth } from '@clerk/clerk-react';
import { authenticatedFetch } from '../utils/api';

interface ChallengeAccess {
  id: string;
  title: string;
  description: string;
  tags: string[];
  duration: string;
  requirements: string[];
}

function parseTime(timeStr: string) {
  if (timeStr === "30m") return 1800;
  if (timeStr === "1h") return 3600;
  if (timeStr === "2h") return 7200;
  return 3600;
}

export default function SandboxEnvironment() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { getToken } = useAuth();
  const [challenge, setChallenge] = useState<ChallengeAccess | null>(null);
  const [loadedChallengeId, setLoadedChallengeId] = useState<string | null>(null);
  const [challengeLoadError, setChallengeLoadError] = useState('');

  const [code, setCode] = useState('// Write your solution here...\n');
  const [warnings, setWarnings] = useState(0);
  const [showWarningModal, setShowWarningModal] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [timeLeft, setTimeLeft] = useState(3600);
  const [terminalOutput, setTerminalOutput] = useState<string[]>(['Sandbox initialized. Ready for execution.']);

  useEffect(() => {
    if (!id) return;

    let active = true;
    authenticatedFetch(
      `/api/challenges/${encodeURIComponent(id)}/access`,
      getToken,
    )
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(data?.detail || `Could not load challenge (${response.status})`);
        }
        return data as ChallengeAccess;
      })
      .then((data) => {
        if (active) {
          setChallenge(data);
          setTimeLeft(parseTime(data.duration));
          setChallengeLoadError('');
          setLoadedChallengeId(id);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setChallengeLoadError(
            error instanceof Error ? error.message : "Could not load challenge.",
          );
          setLoadedChallengeId(id);
        }
      });

    return () => {
      active = false;
    };
  }, [getToken, id]);

  const challengeTitle = challenge?.title || "Challenge";

  const forceSubmit = useCallback(() => {
    setIsSubmitted(true);
    setShowWarningModal(false);
    // In a real app, we would send the code to the backend here.
  }, []);

  const triggerCheatWarning = useCallback(() => {
    if (warnings === 0) {
      setWarnings(1);
      setShowWarningModal(true);
    } else if (warnings >= 1) {
      forceSubmit();
    }
  }, [forceSubmit, warnings]);

  // Anti-Cheat: Focus Tracking
  useEffect(() => {
    if (isSubmitted || loadedChallengeId !== id || !challenge) return;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        triggerCheatWarning();
      }
    };

    const handleWindowBlur = () => {
      triggerCheatWarning();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleWindowBlur);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleWindowBlur);
    };
  }, [challenge, id, isSubmitted, loadedChallengeId, triggerCheatWarning]);

  // Anti-Cheat: Prevent Paste
  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    setTerminalOutput(prev => [...prev, '> [SYSTEM BLOCK]: Copy-pasting code is strictly prohibited in this environment.']);
  };

  // Timer
  useEffect(() => {
    if (loadedChallengeId !== id || !challenge) return;
    if (isSubmitted || timeLeft <= 0) return;
    const timer = setInterval(() => {
      setTimeLeft(prev => prev - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [timeLeft, isSubmitted, loadedChallengeId, id, challenge]);

  useEffect(() => {
    if (loadedChallengeId !== id || !challenge || isSubmitted || timeLeft > 0) return;
    const timer = window.setTimeout(forceSubmit, 0);
    return () => window.clearTimeout(timer);
  }, [challenge, forceSubmit, id, isSubmitted, loadedChallengeId, timeLeft]);

  const formatTime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const runCode = () => {
    setTerminalOutput(prev => [...prev, '> Running code...', 'Output: Hello World!', 'Execution finished in 0.04s']);
  };

  if (isSubmitted) {
    return (
      <div className="min-h-screen bg-[#FAF5EF] text-[#050505] flex flex-col items-center justify-center p-8">
        <div className="border-4 border-black p-12 text-center shadow-[12px_12px_0_0_#050505] bg-white max-w-xl">
          <ShieldAlert className="w-20 h-20 mx-auto mb-6 text-black" strokeWidth={1.5} />
          <h1 className="text-4xl font-black uppercase tracking-tighter mb-4">Assessment Concluded</h1>
          <p className="font-bold uppercase tracking-widest text-sm text-[#050505]/70 mb-8 leading-relaxed">
            {warnings > 1 
              ? "Your assessment was automatically submitted due to repeated tab switching or loss of focus." 
              : "Your assessment has been submitted successfully for evaluation."}
          </p>
          <button 
            onClick={() => {
              navigate('/candidate');
            }}
            className="bg-black text-[#FAF5EF] font-black uppercase tracking-widest px-8 py-4 hover:bg-blue-600 transition-colors"
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (!id) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF5EF] p-6 text-black">
        <p role="alert">Challenge not found.</p>
      </div>
    );
  }

  if (loadedChallengeId !== id) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF5EF] text-black">
        <p role="status">Loading challenge...</p>
      </div>
    );
  }

  if (challengeLoadError || !challenge) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF5EF] p-6 text-black">
        <div className="max-w-md rounded-3xl bg-white p-8 text-center shadow-xl">
          <h1 className="text-xl font-bold">Challenge unavailable</h1>
          <p role="alert" className="mt-3 text-sm text-black/60">{challengeLoadError}</p>
          <button
            type="button"
            onClick={() => navigate('/candidate')}
            className="mt-6 rounded-xl bg-black px-5 py-3 text-sm font-bold text-white"
          >
            Return to challenges
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-[#050505] text-[#FAF5EF] overflow-hidden selection:bg-blue-500 selection:text-white font-sans" onPasteCapture={handlePaste}>
      
      {/* Top Navbar */}
      <div className="h-16 shrink-0 border-b-2 border-white/10 flex items-center justify-between px-6 bg-[#050505]">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => {
              navigate('/candidate');
            }} 
            className="hover:text-blue-500 transition-colors"
          >
            <ChevronLeft size={24} />
          </button>
          <div className="font-black uppercase tracking-widest text-sm">
            <span className="text-blue-500">Skillora</span> / Sandbox / {challengeTitle}
          </div>
        </div>

        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2 font-black uppercase tracking-widest text-xs border border-white/20 px-4 py-2">
            <Clock size={14} className={timeLeft < 300 ? "text-red-500 animate-pulse" : "text-white"} /> 
            <span className={timeLeft < 300 ? "text-red-500" : ""}>{formatTime(timeLeft)}</span>
          </div>
          
          <button onClick={forceSubmit} className="bg-white text-black font-black uppercase tracking-widest text-xs px-6 py-2 hover:bg-blue-500 hover:text-white transition-colors flex items-center gap-2">
            <Send size={14} /> Submit
          </button>
        </div>
      </div>

      {/* Main Split Interface */}
      <div className="flex-1 flex overflow-hidden">
        
        {/* Left Pane: Instructions */}
        <div className="w-[40%] flex flex-col border-r-2 border-white/10 bg-[#0A0A0A] overflow-y-auto">
          <div className="p-8">
            <h2 className="text-3xl font-black uppercase tracking-tight mb-4 leading-none">{challengeTitle}</h2>
            <div className="flex gap-2 mb-8 flex-wrap">
              {challenge.tags.map((tag: string, i: number) => (
                <span key={i} className="text-[10px] font-bold border border-white/20 px-2 py-1 uppercase tracking-widest">{tag}</span>
              ))}
            </div>

            <div className="prose prose-invert prose-p:font-bold prose-p:text-sm prose-p:leading-loose prose-h3:font-black prose-h3:uppercase prose-h3:tracking-widest">
              <h3>Task Overview</h3>
              <p>{challenge.description}</p>
              
              <h3 className="mt-8">Requirements</h3>
              <ul>
                {challenge.requirements.map((requirement, index) => (
                  <li key={`${challenge.id}-requirement-${index}`}>{requirement}</li>
                ))}
              </ul>

              <h3 className="mt-8">Constraints</h3>
              <ul>
                <li>Time limit: {challenge.duration || "60 minutes"}</li>
              </ul>
            </div>
          </div>
        </div>

        {/* Right Pane: Editor & Terminal */}
        <div className="w-[60%] flex flex-col bg-[#050505]">
          
          {/* Editor Header */}
          <div className="h-10 border-b-2 border-white/10 flex items-center justify-between px-4 bg-[#111]">
            <div className="text-[10px] font-black uppercase tracking-widest text-white/50">main.go</div>
            <button onClick={runCode} className="text-[10px] font-black uppercase tracking-widest text-black bg-blue-500 px-3 py-1 hover:bg-blue-400 transition-colors flex items-center gap-1">
              <Play size={12} fill="currentColor" /> Run Code
            </button>
          </div>

          {/* Monaco Editor */}
          <div className="flex-1 relative">
            <Editor
              height="100%"
              defaultLanguage="go"
              theme="vs-dark"
              value={code}
              onChange={(value) => setCode(value || '')}
              options={{
                minimap: { enabled: false },
                fontSize: 14,
                fontFamily: 'monospace',
                lineHeight: 1.6,
                padding: { top: 16 },
                scrollBeyondLastLine: false,
                smoothScrolling: true,
                cursorBlinking: "smooth",
              }}
            />
          </div>

          {/* Terminal / Output Console */}
          <div className="h-48 shrink-0 border-t-2 border-white/10 flex flex-col bg-[#0A0A0A]">
            <div className="h-8 border-b border-white/5 flex items-center px-4 bg-[#111]">
              <div className="text-[10px] font-black uppercase tracking-widest text-white/50">Execution Logs</div>
            </div>
            <div className="flex-1 p-4 overflow-y-auto font-mono text-xs text-white/70 space-y-1">
              {terminalOutput.map((line, i) => (
                <div key={i} className={line.includes('SYSTEM BLOCK') ? 'text-red-500 font-bold' : ''}>{line}</div>
              ))}
            </div>
          </div>

        </div>
      </div>

      {/* Anti-Cheat Modal */}
      <AnimatePresence>
        {showWarningModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="bg-[#FAF5EF] text-[#050505] p-10 max-w-lg border-4 border-red-500 shadow-[12px_12px_0_0_#ef4444]"
            >
              <div className="flex items-center gap-4 mb-6">
                <AlertTriangle className="text-red-500 w-12 h-12" strokeWidth={2} />
                <h2 className="text-3xl font-black uppercase tracking-tighter text-red-500">Security Warning</h2>
              </div>
              <p className="font-bold text-sm mb-6 leading-relaxed">
                You have navigated away from the testing environment. This is a strict violation of the assessment rules. 
              </p>
              <p className="font-black uppercase tracking-widest text-xs bg-red-100 text-red-600 p-4 border-l-4 border-red-500 mb-8">
                Strike 1 of 1. If you leave this window again, your assessment will be immediately terminated and submitted in its current state.
              </p>
              <button 
                onClick={() => setShowWarningModal(false)}
                className="w-full bg-red-500 text-white font-black uppercase tracking-widest py-4 hover:bg-red-600 transition-colors"
              >
                I Understand, Return to Test
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
