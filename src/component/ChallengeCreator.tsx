/** * File: ChallengeCreator.tsx * Description: This file is part of the Skillora project frontend. * It contains the implementation for ChallengeCreator. * Added as requested to provide basic documentation for every code file. */ import React, {
  useState,
} from "react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import {
  FilePlus2,
  ListPlus,
  Terminal,
  CheckCircle,
  Sparkles,
  ArrowLeft,
} from "lucide-react";
import { UploadDropzone } from "../utils/uploadthing";
import "@uploadthing/react/styles.css";
import { useAuth, useUser } from "@clerk/clerk-react";
import toast from "react-hot-toast";
import { authenticatedFetch } from "../utils/api";

export default function ChallengeCreator() {
  const { user } = useUser();
  const { getToken } = useAuth();
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Go Backend");
  const [difficulty, setDifficulty] = useState("Intermediate");
  const [points, setPoints] = useState(100);
  const [description, setDescription] =
    useState(""); /* Requirement array tracking hooks  */
  const [requirements, setRequirements] = useState<string[]>([""]);
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] =
    useState(
      false,
    ); /* File attachment state (Now powered by UploadThing URLs)  */
  const [files, setFiles] = useState<{ name: string; url: string }[]>([]);
  const handleRemoveFile = (index: number) => {
    setFiles(files.filter((_, i) => i !== index));
  };
  const handleAddRequirementField = () => {
    setRequirements([...requirements, ""]);
  };
  const handleRequirementChange = (index: number, value: string) => {
    const updated = [...requirements];
    updated[index] = value;
    setRequirements(updated);
  };
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true); /* Filter out empty lines prior to packaging json  */
    const filteredRequirements = requirements.filter(
      (req) => req.trim() !== "",
    );
    const payload = {
      id: `chal-${Date.now()}`,
      title,
      category,
      company: user?.fullName || "Skillora Employer",
      difficulty,
      points: Number(points),
      description,
      requirements: filteredRequirements,
      files,
      status: "Active",
      participants: 0,
      avgScore: 0,
      duration: "1h",
      passingScore: 80,
      tags: [category],
    };
    
    setIsSaving(true);
    
    // BACKEND POST REQUEST
    try {
      const response = await authenticatedFetch("/api/challenges", getToken, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      
      if (!response.ok) {
        toast.error("Backend rejected the challenge or is offline.");
        setIsSaving(false);
        return;
      }

      setIsSaved(true); /* Reset form fields cleanly  */
      setTitle("");
      setDescription("");
      setRequirements([""]);
    } catch (e) {
      console.error("Failed to POST challenge to backend:", e);
      toast.error("Failed to connect to the backend server.");
    } finally {
      setIsSaving(false);
    }
  };
  return (
    <div className="min-h-screen bg-transparent dark:bg-[#0b0f19] bg-transparent p-6 md:p-12 flex justify-center items-start relative">
      {/* Back Button */}
      <button
        onClick={() => navigate(-1)}
        className="absolute top-6 left-6 md:top-8 md:left-8 z-50 flex items-center gap-2 text-sm font-bold text-[#050505] hover:text-blue-500 transition-colors bg-transparent px-4 py-2 rounded-none border border-black shadow-[2px_2px_0_0_#050505] hover:shadow-[4px_4px_0_0_#050505]"
      >
        <ArrowLeft size={16} /> Back
      </button>
      <div className="max-w-3xl w-full bg-transparent dark:bg-[#111827] border border-black dark:border-black rounded-none shadow-[4px_4px_0_0_#050505] overflow-hidden p-6 md:p-8 mt-12 md:mt-0">
        {" "}
        {/* Card Header Context */}{" "}
        <div className="border-b border-black dark:border-black pb-5 mb-6 flex items-center justify-between">
          {" "}
          <div>
            {" "}
            <div className="flex items-center gap-1.5 text-xs text-blue-400 font-bold uppercase tracking-wider">
              {" "}
              <Sparkles size={12} /> Creator Studio{" "}
            </div>{" "}
            <h1 className="text-2xl font-black bg-transparent mt-1 tracking-tight">
              Deploy Fresh Mini-Challenge
            </h1>{" "}
            <p className="text-xs text-[#050505]/80 mt-1">
              Design automated evaluation parameters to evaluate student talent
              tracks.
            </p>{" "}
          </div>{" "}
          <div className="p-3 bg-blue-950/40 border border-blue-900/40 rounded-none text-blue-400 hidden sm:block">
            {" "}
            <FilePlus2 size={24} />{" "}
          </div>{" "}
        </div>{" "}
        {isSaved ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="text-center py-12 flex flex-col items-center"
          >
            {" "}
            <div className="w-12 h-12 rounded-none bg-blue-950 border border-blue-500/30 text-blue-400 flex items-center justify-center mb-4 shadow animate-bounce">
              {" "}
              <CheckCircle size={24} />{" "}
            </div>{" "}
            <h2 className="text-lg font-bold bg-transparent">
              Challenge Broadcasted Live
            </h2>{" "}
            <p className="text-sm text-[#050505]/80 max-w-sm mt-1.5">
              The evaluation framework has been cataloged into the platform
              engine repository. Candidates can now compile solutions live.
            </p>{" "}
            <button
              onClick={() => setIsSaved(false)}
              className="mt-6 bg-transparent dark:bg-[#1f2937] border border-black dark:border-black hover:bg-gray-800 text-gray-200 text-xs font-bold px-4 py-2 rounded-none transition-colors"
            >
              {" "}
              Create Another Task{" "}
            </button>{" "}
          </motion.div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            {" "}
            {/* Input Row 1: Title */}{" "}
            <div className="space-y-2">
              {" "}
              <label className="text-xs font-bold text-[#050505]/80 uppercase tracking-wider block">
                Task Challenge Title
              </label>{" "}
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Build a High-Throughput Redis Proxy Layer"
                className="w-full bg-transparent dark:bg-[#1f2937] border border-black dark:border-black rounded-none px-4 py-2.5 text-sm bg-transparent focus:outline-none focus:border-blue-500 placeholder-gray-600"
              />{" "}
            </div>{" "}
            {/* Input Row 2: Metadata Split Configuration Grid */}{" "}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {" "}
              <div className="space-y-2">
                {" "}
                <label className="text-xs font-bold text-[#050505]/80 uppercase tracking-wider block">
                  Track Category
                </label>{" "}
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full bg-transparent dark:bg-[#1f2937] border border-black dark:border-black rounded-none px-3 py-2.5 text-sm bg-transparent focus:outline-none focus:border-blue-500"
                >
                  {" "}
                  <option value="Go Backend">Go Backend</option>{" "}
                  <option value="React Frontend">React Frontend</option>{" "}
                  <option value="UI/UX Design">UI/UX Design</option>{" "}
                </select>{" "}
              </div>{" "}
              <div className="space-y-2">
                {" "}
                <label className="text-xs font-bold text-[#050505]/80 uppercase tracking-wider block">
                  Target Difficulty
                </label>{" "}
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className="w-full bg-transparent dark:bg-[#1f2937] border border-black dark:border-black rounded-none px-3 py-2.5 text-sm bg-transparent focus:outline-none focus:border-blue-500"
                >
                  {" "}
                  <option value="Beginner">Beginner</option>{" "}
                  <option value="Intermediate">Intermediate</option>{" "}
                  <option value="Advanced">Advanced</option>{" "}
                </select>{" "}
              </div>{" "}
              <div className="space-y-2">
                {" "}
                <label className="text-xs font-bold text-[#050505]/80 uppercase tracking-wider block">
                  Max Score Value (Points)
                </label>{" "}
                <input
                  type="number"
                  min={10}
                  max={200}
                  value={points}
                  onChange={(e) => setPoints(Number(e.target.value))}
                  className="w-full bg-transparent dark:bg-[#1f2937] border border-black dark:border-black rounded-none px-4 py-2 text-sm bg-transparent focus:outline-none focus:border-blue-500"
                />{" "}
              </div>{" "}
            </div>{" "}
            {/* Input Row 3: Technical Context Block Description */}{" "}
            <div className="space-y-2">
              {" "}
              <label className="text-xs font-bold text-[#050505]/80 uppercase tracking-wider block">
                Task Context Specification
              </label>{" "}
              <textarea
                rows={4}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Explain the production problem scenario candidates must resolve using their code codebase layout vectors..."
                className="w-full bg-transparent dark:bg-[#1f2937] border border-black dark:border-black rounded-none px-4 py-2.5 text-sm bg-transparent focus:outline-none focus:border-blue-500 placeholder-gray-600 resize-none leading-relaxed"
              />{" "}
            </div>{" "}
            {/* Input Row: Attached Files (Powered by UploadThing) */}{" "}
            <div className="space-y-2">
              {" "}
              <label className="text-xs font-bold text-[#050505]/80 uppercase tracking-wider block">
                Attached Files (Cloud Upload)
              </label>{" "}
              <div className="mt-2 bg-transparent dark:bg-[#1f2937] border border-dashed border-black dark:border-black rounded-none p-4 overflow-hidden">
                {" "}
                <UploadDropzone
                  endpoint="challengeAttachment"
                  headers={async () => {
                    const token = await getToken();
                    if (!token) {
                      throw new Error("Please sign in again before uploading.");
                    }
                    return { Authorization: `Bearer ${token}` };
                  }}
                  onClientUploadComplete={(res) => {
                    if (res) {
                      const newFiles = res.map((r) => ({
                        name: r.name,
                        url: r.url,
                      }));
                      setFiles((prev) => [...prev, ...newFiles]);
                    }
                  }}
                  onUploadError={(error: Error) => {
                    alert(`Upload failed: ${error.message}`);
                  }}
                />{" "}
              </div>{" "}
              {files.length > 0 && (
                <div className="mt-2 space-y-1">
                  {" "}
                  {files.map((file, index) => (
                    <div
                      key={index}
                      className="flex items-center justify-between bg-[#151d2a] border border-black dark:border-black rounded-none px-3 py-1.5 text-xs text-[#050505]/80 "
                    >
                      {" "}
                      <span className="truncate max-w-xs">
                        {file.name}
                      </span>{" "}
                      <button
                        type="button"
                        onClick={() => handleRemoveFile(index)}
                        className="text-[#050505]/70 hover:text-rose-400 transition-colors"
                      >
                        {" "}
                        Remove{" "}
                      </button>{" "}
                    </div>
                  ))}{" "}
                </div>
              )}{" "}
            </div>{" "}
            {/* Input Row 4: Dynamic Acceptance Criteria Loops */}{" "}
            <div className="space-y-3">
              {" "}
              <div className="flex items-center justify-between">
                {" "}
                <label className="text-xs font-bold text-[#050505]/80 uppercase tracking-wider flex items-center gap-1.5">
                  {" "}
                  <Terminal size={14} className="text-blue-400" /> Automated
                  Acceptance Criteria Verification{" "}
                </label>{" "}
                <button
                  type="button"
                  onClick={handleAddRequirementField}
                  className="text-xs text-blue-400 hover:text-blue-300 font-semibold flex items-center gap-1"
                >
                  {" "}
                  <ListPlus size={14} /> Add Line Criteria{" "}
                </button>{" "}
              </div>{" "}
              <div className="space-y-2.5">
                {" "}
                {requirements.map((req, index) => (
                  <input
                    key={index}
                    type="text"
                    required
                    value={req}
                    onChange={(e) =>
                      handleRequirementChange(index, e.target.value)
                    }
                    placeholder={`Criteria Statement Vector #${
                      index + 1
                    } (e.g., Run benchmark sweeps without leakage)`}
                    className="w-full bg-[#151d2a] border border-black dark:border-black rounded-none px-4 py-2 text-xs text-[#050505]/80 focus:outline-none focus:border-blue-500 placeholder-gray-600"
                  />
                ))}{" "}
              </div>{" "}
            </div>{" "}
            {/* Form Submission Button Trigger Container */}{" "}
            <div className="pt-4 border-t border-black dark:border-black mt-6">
              {" "}
              <button
                type="submit"
                disabled={isSaving}
                className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800/40 bg-transparent font-bold py-3 rounded-none text-sm shadow-[4px_4px_0_0_#050505] transition-colors"
              >
                {" "}
                {isSaving
                  ? "Compiling Matrix Model Schema..."
                  : "Deploy Live Performance Challenge"}{" "}
              </button>{" "}
            </div>{" "}
          </form>
        )}{" "}
      </div>{" "}
    </div>
  );
}
