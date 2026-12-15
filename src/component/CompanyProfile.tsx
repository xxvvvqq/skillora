import { useState, useEffect } from "react";
import {
  MapPin,
  Globe,
  Users,
  ArrowRight,
  Edit2,
  X,
  Check,
  Heart,
  Coffee,
  Laptop,
  Camera,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth, useUser } from "@clerk/clerk-react";
import toast from "react-hot-toast";
import { authenticatedFetch } from "../utils/api";
import { safeExternalUrl } from "../utils/safeUrl";
import { isValidProfileImage } from "../utils/fileValidation";

import { useNavigate } from "react-router-dom";

export default function CompanyProfile({}: { onEditProfile?: () => void }) {
  const { user } = useUser();
  const { getToken } = useAuth();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<any>(null);
  const [challenges, setChallenges] = useState<any[]>([]);
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isUploadingImage, setIsUploadingImage] = useState(false);

  // Edit State
  const [editForm, setEditForm] = useState({
    name: "",
    tagline: "",
    location: "",
    website: "",
    employees: "",
    about: "",
    techStack: "",
    founded: "",
    funding: "",
    industry: "",
  });

  useEffect(() => {
    if (!user) return;
    let active = true;
    const accountProfile = (user.unsafeMetadata?.companyProfile as any) || {};
    const initialProfile = {
      name: accountProfile.name || user.fullName || "",
      tagline: accountProfile.tagline || "",
      location: accountProfile.location || "",
      website: accountProfile.website || "",
      employees: accountProfile.employees || "",
      about: accountProfile.about || "",
      techStack: Array.isArray(accountProfile.techStack) ? accountProfile.techStack : [],
      founded: accountProfile.founded || "2020",
      funding: accountProfile.funding || "Series A",
      industry: accountProfile.industry || "SaaS",
    };

    const setLoadedProfile = (companyData: typeof initialProfile) => {
      setProfile(companyData);
      setEditForm({
        ...companyData,
        techStack: companyData.techStack.join(", "),
      });
    };

    const loadProfile = async () => {
      setLoading(true);
      try {
        const response = await authenticatedFetch(
          `/api/profile/${encodeURIComponent(user.id)}`,
          getToken,
        );
        if (response.status === 404) {
          setLoadedProfile(initialProfile);
          if (Object.keys(accountProfile).length > 0) {
            const migration = await authenticatedFetch("/api/profile", getToken, {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ ...initialProfile, employer_id: user.id }),
            });
            if (!migration.ok) {
              throw new Error(`Could not migrate your saved company profile (${migration.status})`);
            }
          }
        } else {
          if (!response.ok) throw new Error(`Could not load company profile (${response.status})`);
          const companyData = await response.json();
          setLoadedProfile({
            ...initialProfile,
            ...companyData,
            techStack: Array.isArray(companyData.techStack) ? companyData.techStack : [],
          });
        }

        const loadedChallenges = (user.unsafeMetadata?.challenges as any[]) || [];
        if (active) setChallenges(loadedChallenges.filter((c) => c.status === "Active"));
      } catch (error) {
        console.error("Failed to load company profile:", error);
        toast.error(error instanceof Error ? error.message : "Could not load company profile.");
        if (active) setLoadedProfile(initialProfile);
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadProfile();
    return () => {
      active = false;
    };
  }, [user, getToken]);

  const handleSave = async () => {
    if (!user) {
      toast.error("Sign in before saving your company profile.");
      return;
    }

    try {
      const payload = {
        ...editForm,
        techStack: editForm.techStack
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      };

      const response = await authenticatedFetch("/api/profile", getToken, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, employer_id: user.id }),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.detail || `Could not save company profile (${response.status})`);
      }

      setProfile(payload);
      setIsEditing(false);
      toast.success("Profile updated");
    } catch (err) {
      console.error("Failed to save company profile:", err);
      toast.error(err instanceof Error ? err.message : "Error saving profile.");
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!isValidProfileImage(file)) {
      toast.error("Choose a PNG, JPEG, or WebP image up to 5 MB.");
      e.target.value = "";
      return;
    }

    try {
      setIsUploadingImage(true);
      await user?.setProfileImage({ file });
      toast.success("Profile picture updated!");
    } catch (error) {
      console.error(error);
      toast.error("Failed to update picture");
    } finally {
      setIsUploadingImage(false);
    }
  };

  if (loading)
    return (
      <div className="py-24 text-center text-gray-500 font-medium">
        Loading profile...
      </div>
    );

  const perks = [
    {
      icon: <Heart size={20} />,
      title: "Health Insurance",
      desc: "100% covered premiums",
    },
    {
      icon: <Laptop size={20} />,
      title: "Remote First",
      desc: "Work from anywhere",
    },
    {
      icon: <Coffee size={20} />,
      title: "Unlimited PTO",
      desc: "Take the time you need",
    },
  ];
  const websiteUrl = safeExternalUrl(profile?.website);

  return (
    <div className="flex flex-col w-full pb-24 max-w-4xl mx-auto pt-16 px-6 font-sans bg-white dark:bg-[#0a0a0a]">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row gap-8 items-start mb-12">
        <div className="relative shrink-0 group">
          {user?.imageUrl ? (
            <img
              src={user.imageUrl}
              alt="Company Profile"
              className={`w-28 h-28 md:w-32 md:h-32 rounded-full object-cover border border-gray-200 dark:border-gray-800 ${
                isEditing ? "group-hover:opacity-50 transition-opacity" : ""
              } ${isUploadingImage ? "opacity-50 animate-pulse" : ""}`}
            />
          ) : (
            <div
              className={`w-28 h-28 md:w-32 md:h-32 rounded-full border border-gray-200 dark:border-gray-800 flex items-center justify-center bg-gray-50 dark:bg-[#111] text-2xl font-medium text-gray-400 ${
                isEditing ? "group-hover:opacity-50 transition-opacity" : ""
              } ${isUploadingImage ? "opacity-50 animate-pulse" : ""}`}
            >
              {profile?.name ? profile.name.charAt(0) : "C"}
            </div>
          )}

          {isEditing && (
            <label className="absolute inset-0 flex items-center justify-center bg-black/40 rounded-full opacity-0 group-hover:opacity-100 cursor-pointer transition-opacity">
              <Camera size={24} className="text-white" />
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handleImageUpload}
                disabled={isUploadingImage}
              />
            </label>
          )}
        </div>

        <div className="flex-1 w-full pt-2">
          {isEditing ? (
            <div className="flex flex-col gap-3">
              <input
                type="text"
                value={editForm.name}
                onChange={(e) =>
                  setEditForm({ ...editForm, name: e.target.value })
                }
                placeholder="Company Name"
                className="text-2xl font-medium text-gray-900 dark:text-white bg-transparent border-b border-gray-200 dark:border-gray-800 focus:outline-none focus:border-gray-400 px-1 py-1"
              />
              <input
                type="text"
                value={editForm.tagline}
                onChange={(e) =>
                  setEditForm({ ...editForm, tagline: e.target.value })
                }
                placeholder="Tagline"
                className="text-base text-gray-500 bg-transparent border-b border-gray-200 dark:border-gray-800 focus:outline-none focus:border-gray-400 px-1 py-1"
              />
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-2">
              <div>
                <h1 className="text-3xl font-medium text-gray-900 dark:text-white tracking-tight mb-1">
                  {profile?.name}
                </h1>
                <p className="text-gray-500 text-base">{profile?.tagline}</p>
              </div>
              <button
                onClick={() => setIsEditing(true)}
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-600 dark:text-gray-300 bg-white dark:bg-[#0a0a0a] border border-gray-200 dark:border-gray-800 rounded-full hover:bg-gray-50 dark:hover:bg-white/5 transition-colors shrink-0"
              >
                <Edit2 size={14} />
                Edit Profile
              </button>
            </div>
          )}

          {/* Quick Info Bar */}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 mt-6 text-sm text-gray-500 bg-gray-50 dark:bg-[#111] px-4 py-3 rounded-xl border border-gray-100 dark:border-gray-800">
            <div className="flex flex-col">
              <span className="text-[10px] uppercase tracking-wider text-gray-400">
                Industry
              </span>
              <span className="font-medium text-gray-700 dark:text-gray-300">
                {profile?.industry || editForm.industry}
              </span>
            </div>
            <div className="w-[1px] h-6 bg-gray-200 dark:bg-gray-700" />
            <div className="flex flex-col">
              <span className="text-[10px] uppercase tracking-wider text-gray-400">
                Founded
              </span>
              <span className="font-medium text-gray-700 dark:text-gray-300">
                {profile?.founded || editForm.founded}
              </span>
            </div>
            <div className="w-[1px] h-6 bg-gray-200 dark:bg-gray-700" />
            <div className="flex flex-col">
              <span className="text-[10px] uppercase tracking-wider text-gray-400">
                Funding
              </span>
              <span className="font-medium text-gray-700 dark:text-gray-300">
                {profile?.funding || editForm.funding}
              </span>
            </div>
          </div>

          {/* Contact & Location */}
          <div className="flex flex-wrap gap-x-8 gap-y-4 mt-6 text-sm text-gray-500">
            {isEditing ? (
              <>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <MapPin size={16} className="text-gray-400 shrink-0" />
                  <input
                    type="text"
                    value={editForm.location}
                    onChange={(e) =>
                      setEditForm({ ...editForm, location: e.target.value })
                    }
                    placeholder="Location"
                    className="bg-transparent border-b border-gray-200 dark:border-gray-800 focus:outline-none focus:border-gray-400 py-1"
                  />
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <Globe size={16} className="text-gray-400 shrink-0" />
                  <input
                    type="text"
                    value={editForm.website}
                    onChange={(e) =>
                      setEditForm({ ...editForm, website: e.target.value })
                    }
                    placeholder="Website (e.g., example.com)"
                    className="bg-transparent border-b border-gray-200 dark:border-gray-800 focus:outline-none focus:border-gray-400 py-1"
                  />
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <Users size={16} className="text-gray-400 shrink-0" />
                  <input
                    type="text"
                    value={editForm.employees}
                    onChange={(e) =>
                      setEditForm({ ...editForm, employees: e.target.value })
                    }
                    placeholder="e.g., 50-100"
                    className="bg-transparent border-b border-gray-200 dark:border-gray-800 focus:outline-none focus:border-gray-400 py-1 w-24"
                  />
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <MapPin size={16} className="text-gray-400" />
                  {profile?.location || "No location provided"}
                </div>
                {websiteUrl && (
                  <div className="flex items-center gap-2">
                    <Globe size={16} className="text-gray-400" />
                    <a
                      href={websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-gray-900 dark:hover:text-white transition-colors"
                    >
                      {profile.website.replace(/^https?:\/\//, "")}
                    </a>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <Users size={16} className="text-gray-400" />
                  {profile?.employees || "No size provided"}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <hr className="border-gray-100 dark:border-gray-800 mb-10" />

      {/* Main Content Sections */}
      <div className="flex flex-col gap-16">
        {/* About Section */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-medium text-gray-900 dark:text-white uppercase tracking-wider">
              About Us
            </h2>
          </div>
          {isEditing ? (
            <textarea
              value={editForm.about}
              onChange={(e) =>
                setEditForm({ ...editForm, about: e.target.value })
              }
              placeholder="Tell us about your company..."
              className="w-full min-h-[120px] p-4 text-sm bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-gray-800 rounded-xl focus:outline-none focus:ring-1 focus:ring-gray-300 resize-none"
            />
          ) : (
            <p className="text-gray-600 dark:text-gray-400 text-sm md:text-base leading-relaxed whitespace-pre-wrap max-w-3xl">
              {profile?.about || "No description provided."}
            </p>
          )}
        </section>

        {/* Perks & Benefits */}
        <section>
          <h2 className="text-base font-medium text-gray-900 dark:text-white uppercase tracking-wider mb-6">
            Perks & Benefits
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {perks.map((perk, i) => (
              <div
                key={i}
                className="flex flex-col gap-2 p-5 border border-gray-100 dark:border-gray-800 rounded-2xl bg-gray-50/50 dark:bg-[#111]"
              >
                <div className="w-10 h-10 rounded-full bg-white dark:bg-[#0a0a0a] border border-gray-200 dark:border-gray-700 flex items-center justify-center text-gray-600 dark:text-gray-300 shadow-sm mb-2">
                  {perk.icon}
                </div>
                <h3 className="font-medium text-sm text-gray-900 dark:text-white">
                  {perk.title}
                </h3>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  {perk.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Tech Stack */}
        <section>
          <h2 className="text-base font-medium text-gray-900 dark:text-white uppercase tracking-wider mb-4">
            Tech Stack
          </h2>
          {isEditing ? (
            <div>
              <input
                type="text"
                value={editForm.techStack}
                onChange={(e) =>
                  setEditForm({ ...editForm, techStack: e.target.value })
                }
                placeholder="React, TypeScript, AWS..."
                className="w-full p-3 text-sm bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-gray-800 rounded-xl focus:outline-none focus:ring-1 focus:ring-gray-300"
              />
              <p className="text-xs text-gray-400 mt-2 ml-1">
                Separate values with commas
              </p>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {profile?.techStack?.length > 0 ? (
                profile.techStack.map((tech: string) => (
                  <span
                    key={tech}
                    className="px-3 py-1.5 bg-white dark:bg-[#0a0a0a] border border-gray-200 dark:border-gray-800 rounded-lg text-sm text-gray-600 dark:text-gray-300 shadow-sm"
                  >
                    {tech}
                  </span>
                ))
              ) : (
                <span className="text-gray-400 text-sm">
                  No tech stack listed.
                </span>
              )}
            </div>
          )}
        </section>

        {/* Active Challenges */}
        {!isEditing && (
          <section>
            <h2 className="text-base font-medium text-gray-900 dark:text-white uppercase tracking-wider mb-6">
              Open Roles & Challenges
            </h2>
            <div className="flex flex-col gap-4 max-w-3xl">
              {challenges.length === 0 ? (
                <div className="py-6 text-sm text-gray-500">
                  No active challenges right now.
                </div>
              ) : (
                challenges.map((challenge, i) => (
                  <div
                    key={i}
                    className="flex flex-col sm:flex-row sm:items-center justify-between p-5 rounded-2xl border border-gray-200 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-600 transition-colors group cursor-pointer bg-gray-50/30 dark:bg-[#111]"
                  >
                    <div className="flex flex-col mb-4 sm:mb-0">
                      <h3 className="font-medium text-gray-900 dark:text-white text-base group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                        {challenge.title}
                      </h3>
                      <div className="flex items-center gap-3 mt-2 text-xs text-gray-500">
                        <span className="uppercase tracking-wider font-medium">
                          {challenge.difficulty}
                        </span>
                        <span className="w-1 h-1 rounded-full bg-gray-300 dark:bg-gray-600" />
                        <span>{challenge.category}</span>
                        <span className="w-1 h-1 rounded-full bg-gray-300 dark:bg-gray-600" />
                        <span className="font-medium text-gray-700 dark:text-gray-300">
                          {"$120k - $150k"}
                        </span>
                      </div>
                    </div>
                    <button 
                      onClick={() => {
                        toast.success("Opening Role Preview...");
                        setTimeout(() => navigate(`/sandbox/${challenge.id}`), 800);
                      }}
                      className="flex items-center justify-center gap-2 text-sm text-gray-600 dark:text-gray-300 bg-white dark:bg-[#0a0a0a] border border-gray-200 dark:border-gray-700 px-4 py-2 rounded-lg group-hover:border-gray-400 dark:group-hover:border-gray-500 transition-colors"
                    >
                      View Role <ArrowRight size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
        )}
      </div>

      {/* Floating Save Actions when editing */}
      <AnimatePresence>
        {isEditing && (
          <motion.div
            initial={{ y: 50, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 50, opacity: 0 }}
            className="fixed bottom-8 left-1/2 -translate-x-1/2 flex items-center gap-3 p-2 bg-white dark:bg-[#111] border border-gray-200 dark:border-gray-800 rounded-full shadow-lg z-50"
          >
            <button
              onClick={() => {
                setIsEditing(false);
                setEditForm({
                  name: profile?.name || "",
                  tagline: profile?.tagline || "",
                  location: profile?.location || "",
                  website: profile?.website || "",
                  employees: profile?.employees || "",
                  about: profile?.about || "",
                  techStack: profile?.techStack
                    ? profile.techStack.join(", ")
                    : "",
                  founded: profile?.founded || "2020",
                  funding: profile?.funding || "Series A",
                  industry: profile?.industry || "SaaS",
                });
              }}
              className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/10 rounded-full transition-colors"
            >
              <X size={14} /> Cancel
            </button>
            <button
              onClick={handleSave}
              className="flex items-center gap-1.5 px-6 py-2 text-sm font-medium bg-gray-900 text-white dark:bg-white dark:text-black rounded-full hover:bg-gray-800 dark:hover:bg-gray-200 transition-colors"
            >
              <Check size={14} /> Save Profile
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
