import { useEffect, useState } from "react";
import { useAuth, useUser } from "@clerk/clerk-react";
import {
  Mail,
  Briefcase,
  Award,
  ShieldCheck,
  MapPin,
  Code2,
  Sparkles,
  Star,
  Globe,
  Lock,
  Edit2,
  Link,
  Calendar,
  GraduationCap,
  Camera,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import toast from "react-hot-toast";
import ProfileOnboarding from "./ProfileOnboarding";
import { safeExternalUrl } from "../utils/safeUrl";
import { isValidProfileImage } from "../utils/fileValidation";
import { authenticatedFetch } from "../utils/api";

interface UserProfileProps {
  role: "candidate" | "employer";
}

interface ActivityItem {
  title: string;
  time: string;
  description: string;
}

const BADGE_DICTIONARY = [
  {
    id: "react-mastery",
    name: "React Mastery",
    description: "Complete 5 React challenges with >90% score.",
    icon: <Code2 size={20} />,
  },
  {
    id: "go-expert",
    name: "Go Expert",
    description: "Complete 5 Go challenges with >90% score.",
    icon: <Award size={20} />,
  },
  {
    id: "top-5-percent",
    name: "Top 5% Global",
    description: "Reach the top 5% of the global leaderboard.",
    icon: <Star size={20} />,
  },
  {
    id: "10-day-streak",
    name: "10-Day Streak",
    description: "Submit a challenge solution 10 days in a row.",
    icon: <Sparkles size={20} />,
  },
];

const MOCK_EXPERIENCE = [
  {
    id: 1,
    role: "Senior Frontend Engineer",
    company: "TechFlow Inc.",
    date: "2022 - Present",
    description:
      "Lead the frontend team to build high-performance React applications. Mentored junior engineers.",
  },
  {
    id: 2,
    role: "Software Engineer",
    company: "Innovate Labs",
    date: "2019 - 2022",
    description:
      "Developed core features for the main SaaS product using TypeScript and Node.js.",
  },
];

const MOCK_EDUCATION = [
  {
    id: 1,
    degree: "B.S. Computer Science",
    school: "University of Technology",
    date: "2015 - 2019",
  },
];

export default function UserProfile({ role }: UserProfileProps) {
  const { user } = useUser();
  const { getToken } = useAuth();
  const [activeTab, setActiveTab] = useState("Overview");
  const [isEditing, setIsEditing] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [creditBalance, setCreditBalance] = useState<number | null>(null);
  const isCandidate = role === "candidate";

  useEffect(() => {
    authenticatedFetch("/api/account/credits", getToken)
      .then(async (response) => {
        if (!response.ok) throw new Error(`Could not load credit balance (${response.status})`);
        return response.json();
      })
      .then((data) => setCreditBalance(data.balance))
      .catch((error: unknown) => {
        console.error("Failed to load profile credit balance:", error);
        toast.error(error instanceof Error ? error.message : "Could not load credit balance.");
      });
  }, [getToken]);

  const title =
    (user?.unsafeMetadata?.title as string) ||
    (isCandidate ? "Candidate" : "Employer");
  const location =
    (user?.unsafeMetadata?.location as string) || "Add your location";
  const bio =
    (user?.unsafeMetadata?.bio as string) || "Add a bio to your profile";
  const experienceLevel =
    (user?.unsafeMetadata?.experienceLevel as string) || "";
  const workType = (user?.unsafeMetadata?.workType as string) || "";
  const portfolioUrl = (user?.unsafeMetadata?.portfolioUrl as string) || "";
  const safePortfolioUrl = safeExternalUrl(portfolioUrl);
  const skills = (user?.unsafeMetadata?.skills as string[]) || [
    "React",
    "TypeScript",
    "Node.js",
    "GraphQL",
    "Tailwind CSS",
  ];

  const candidateStats = [
    {
      label: "Completed Tasks",
      value: (user?.unsafeMetadata?.completedTasks as string) || "0",
    },
    { label: "Total XP", value: (user?.unsafeMetadata?.xp as string) || "0" },
    {
      label: "Global Rank",
      value: (user?.unsafeMetadata?.rank as string) || "Unranked",
    },
  ];

  const employerStats = [
    {
      label: "Active Tasks",
      value: (user?.unsafeMetadata?.activeTasks as string) || "0",
    },
    {
      label: "Total Submissions",
      value: (user?.unsafeMetadata?.submissions as string) || "0",
    },
    {
      label: "Unlock Credits",
      value: creditBalance === null ? "—" : creditBalance.toString(),
    },
  ];

  const stats = isCandidate ? candidateStats : employerStats;
  const activityLog = (user?.unsafeMetadata?.activity as ActivityItem[] | undefined) ?? [
    {
      title: "Completed 'Advanced React Hooks'",
      time: "2 hours ago",
      description: "Scored 98% in the technical assessment.",
    },
    {
      title: "Earned 'React Mastery' Badge",
      time: "1 day ago",
      description: "Completed 5 React challenges with top scores.",
    },
    {
      title: "Submitted 'Go Concurrency' challenge",
      time: "3 days ago",
      description: "Ranked in the top 10% of submissions.",
    },
  ];
  const earnedBadges = (user?.unsafeMetadata?.badges as string[]) || [
    "react-mastery",
  ];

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

  return (
    <div className="flex flex-col w-full pb-24 gap-12 max-w-4xl mx-auto pt-16 px-6 font-sans bg-white dark:bg-[#0a0a0a]">
      <ProfileOnboarding
        isOpen={isEditing}
        onClose={() => setIsEditing(false)}
      />

      {/* Header Section (Minimalist) */}
      <div className="flex flex-col md:flex-row gap-8 items-start">
        <div className="relative shrink-0 group">
          <img
            src={
              user?.imageUrl ||
              `https://ui-avatars.com/api/?name=${
                user?.fullName || "User"
              }&background=050505&color=fff`
            }
            alt="Profile"
            className={`w-28 h-28 md:w-32 md:h-32 rounded-full object-cover border border-gray-200 dark:border-gray-800 ${
              isEditing ? "group-hover:opacity-50 transition-opacity" : ""
            } ${isUploadingImage ? "opacity-50 animate-pulse" : ""}`}
          />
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

        <div className="flex-1 flex flex-col pt-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-2">
            <h1 className="text-3xl font-medium text-gray-900 dark:text-white flex items-center gap-2 tracking-tight">
              {user?.fullName || "Anonymous User"}
              {isCandidate && (
                <ShieldCheck size={24} className="text-blue-500 shrink-0" />
              )}
            </h1>
            <button
              onClick={() => setIsEditing(true)}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-600 dark:text-gray-300 bg-white dark:bg-[#0a0a0a] border border-gray-200 dark:border-gray-800 rounded-full hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
            >
              <Edit2 size={14} />
              Edit Profile
            </button>
          </div>

          <div className="text-gray-500 dark:text-gray-400 text-sm mb-4">
            {title}
          </div>

          <p className="text-gray-700 dark:text-gray-300 text-base leading-relaxed mb-6 max-w-2xl">
            {bio}
          </p>

          <div className="flex flex-wrap gap-x-6 gap-y-3 text-sm text-gray-500 dark:text-gray-400 mb-6">
            <div className="flex items-center gap-2">
              <MapPin size={16} className="text-gray-400" />
              {location}
            </div>
            <div className="flex items-center gap-2">
              <Mail size={16} className="text-gray-400" />
              {user?.primaryEmailAddress?.emailAddress || "No Email"}
            </div>
            {safePortfolioUrl && (
              <div className="flex items-center gap-2">
                <Globe size={16} className="text-gray-400" />
                <a
                  href={safePortfolioUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-gray-900 dark:hover:text-white transition-colors"
                >
                  {portfolioUrl.replace(/^https?:\/\//, "")}
                </a>
              </div>
            )}
            <div className="flex items-center gap-2">
              <Briefcase size={16} className="text-gray-400" />
              {experienceLevel
                ? `${experienceLevel} • ${workType}`
                : isCandidate
                  ? "Open to roles"
                  : "Acme Corp"}
            </div>
          </div>

          {/* Social Links */}
          <div className="flex items-center gap-3">
            <a
              href="#"
              className="p-2 border border-gray-200 dark:border-gray-800 rounded-full text-gray-500 hover:text-gray-900 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
            >
              <Link size={18} />
            </a>
            <a
              href="#"
              className="p-2 border border-gray-200 dark:border-gray-800 rounded-full text-gray-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-500/10 transition-colors"
            >
              <Link size={18} />
            </a>
          </div>
        </div>
      </div>

      {/* Quick Stats Grid */}
      <div className="grid grid-cols-3 gap-6 py-8 border-y border-gray-100 dark:border-gray-800">
        {stats.map((stat, i) => (
          <div key={i} className="flex flex-col gap-1">
            <span className="text-gray-400 dark:text-gray-500 text-xs font-medium uppercase tracking-wider">
              {stat.label}
            </span>
            <span className="font-semibold text-2xl text-gray-900 dark:text-white">
              {stat.value}
            </span>
          </div>
        ))}
      </div>

      {/* Main Content */}
      <div className="flex flex-col md:flex-row gap-12">
        {/* Left Column (Main Tabs) */}
        <div className="flex-1 flex flex-col">
          {/* Tabs */}
          <div className="flex items-center gap-8 border-b border-gray-100 dark:border-gray-800 mb-8">
            {["Overview", "Activity", "Badges"].map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`pb-3 text-sm font-medium transition-colors relative ${
                  activeTab === tab
                    ? "text-gray-900 dark:text-white"
                    : "text-gray-500 hover:text-gray-900 dark:hover:text-white"
                }`}
              >
                {tab}
                {activeTab === tab && (
                  <div className="absolute bottom-0 left-0 right-0 h-[1px] bg-gray-900 dark:bg-white" />
                )}
              </button>
            ))}
          </div>

          {/* Content Area */}
          <div className="min-h-[400px]">
            <AnimatePresence mode="wait">
              {/* OVERVIEW TAB */}
              {activeTab === "Overview" && (
                <motion.div
                  key="overview"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="flex flex-col gap-12"
                >
                  <section className="flex flex-col gap-6">
                    <h3 className="text-sm font-medium text-gray-900 dark:text-white uppercase tracking-wider">
                      Experience
                    </h3>
                    <div className="flex flex-col gap-6 relative before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-[1px] before:bg-gray-100 dark:before:bg-gray-800">
                      {MOCK_EXPERIENCE.map((exp) => (
                        <div
                          key={exp.id}
                          className="relative flex items-start gap-6 pl-10 group"
                        >
                          <div className="absolute left-0 top-1 w-[22px] h-[22px] rounded-full bg-white dark:bg-[#0a0a0a] border-2 border-gray-200 dark:border-gray-700 flex items-center justify-center group-hover:border-blue-500 transition-colors" />
                          <div className="flex flex-col flex-1">
                            <div className="font-medium text-gray-900 dark:text-white">
                              {exp.role}
                            </div>
                            <div className="text-sm text-blue-600 dark:text-blue-400 mb-2">
                              {exp.company}
                            </div>
                            <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 mb-2">
                              <Calendar size={14} /> {exp.date}
                            </div>
                            <p className="text-sm text-gray-600 dark:text-gray-400">
                              {exp.description}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section className="flex flex-col gap-6">
                    <h3 className="text-sm font-medium text-gray-900 dark:text-white uppercase tracking-wider">
                      Education
                    </h3>
                    <div className="flex flex-col gap-6 relative before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-[1px] before:bg-gray-100 dark:before:bg-gray-800">
                      {MOCK_EDUCATION.map((edu) => (
                        <div
                          key={edu.id}
                          className="relative flex items-start gap-6 pl-10 group"
                        >
                          <div className="absolute left-0 top-1 w-[22px] h-[22px] rounded-full bg-white dark:bg-[#0a0a0a] border-2 border-gray-200 dark:border-gray-700 flex items-center justify-center group-hover:border-blue-500 transition-colors" />
                          <div className="flex flex-col flex-1">
                            <div className="font-medium text-gray-900 dark:text-white">
                              {edu.degree}
                            </div>
                            <div className="text-sm text-gray-600 dark:text-gray-400 mb-2 flex items-center gap-2">
                              <GraduationCap size={14} /> {edu.school}
                            </div>
                            <div className="text-xs text-gray-500 dark:text-gray-400">
                              {edu.date}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                </motion.div>
              )}

              {/* ACTIVITY TAB */}
              {activeTab === "Activity" && (
                <motion.div
                  key="activity"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="flex flex-col gap-8"
                >
                  <div className="flex flex-col divide-y divide-gray-100 dark:divide-gray-800">
                    {activityLog.map((activity, idx) => (
                      <div
                        key={idx}
                        className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 py-6 first:pt-0 last:pb-0 group"
                      >
                        <div className="flex flex-col">
                          <h4 className="font-medium text-gray-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                            {activity.title}
                          </h4>
                          <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">
                            {activity.description}
                          </p>
                        </div>
                        <div className="text-xs text-gray-400 whitespace-nowrap bg-gray-50 dark:bg-white/5 px-2.5 py-1 rounded-md">
                          {activity.time}
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}

              {/* BADGES TAB */}
              {activeTab === "Badges" && (
                <motion.div
                  key="badges"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="flex flex-col gap-8"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    {BADGE_DICTIONARY.map((badge) => {
                      const isEarned = earnedBadges.includes(badge.id);
                      return (
                        <div
                          key={badge.id}
                          className={`flex gap-4 p-5 rounded-xl border ${
                            isEarned
                              ? "border-gray-200 dark:border-gray-800 bg-white dark:bg-[#0a0a0a]"
                              : "border-transparent bg-gray-50 dark:bg-white/5 opacity-60 grayscale"
                          }`}
                        >
                          <div
                            className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${
                              isEarned
                                ? "bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400"
                                : "bg-gray-200 dark:bg-white/10 text-gray-400"
                            }`}
                          >
                            {badge.icon}
                          </div>

                          <div className="flex flex-col">
                            <div className="flex items-center gap-2 mb-1">
                              <h3
                                className={`font-medium text-sm ${
                                  isEarned
                                    ? "text-gray-900 dark:text-white"
                                    : "text-gray-500"
                                }`}
                              >
                                {badge.name}
                              </h3>
                              {!isEarned && (
                                <Lock size={12} className="text-gray-400" />
                              )}
                            </div>
                            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                              {badge.description}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Right Sidebar (Skills) */}
        <div className="w-full md:w-64 shrink-0 flex flex-col gap-8">
          <section className="bg-gray-50 dark:bg-[#111] border border-gray-100 dark:border-gray-800 rounded-2xl p-6">
            <h3 className="text-sm font-medium text-gray-900 dark:text-white uppercase tracking-wider mb-4">
              Top Skills
            </h3>
            <div className="flex flex-wrap gap-2">
              {skills.map((skill) => (
                <span
                  key={skill}
                  className="px-3 py-1.5 bg-white dark:bg-[#0a0a0a] border border-gray-200 dark:border-gray-800 rounded-lg text-sm text-gray-600 dark:text-gray-300 shadow-sm"
                >
                  {skill}
                </span>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
