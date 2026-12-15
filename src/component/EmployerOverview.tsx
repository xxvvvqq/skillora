import { useUser } from "@clerk/clerk-react";
import { motion } from "framer-motion";
import {
  Users,
  Code2,
  CheckCircle,
  Sparkles,
  TrendingUp,
  Clock,
  ArrowRight,
} from "lucide-react";

interface EmployerOverviewProps {
  employerCredits: number;
  totalUnlocked: number;
  onTabChange: (tab: string) => void;
}

export default function EmployerOverview({
  employerCredits,
  totalUnlocked,
  onTabChange,
}: EmployerOverviewProps) {
  const { user } = useUser();
  const challenges = (user?.unsafeMetadata?.challenges as unknown[] | undefined) ?? [];

  const stats = [
    {
      label: "Total Challenges",
      value: challenges.length.toString(),
      icon: Code2,
      trend: challenges.length > 0 ? "Active roles" : "Create one now",
      color: "blue",
    },
    {
      label: "Evaluated Candidates",
      value: "1,204",
      icon: Users,
      trend: "+12% from last month",
      color: "blue",
    },
    {
      label: "Profiles Unlocked",
      value: totalUnlocked.toString(),
      icon: CheckCircle,
      trend: "Contact info revealed",
      color: "blue",
    },
    {
      label: "Credits Remaining",
      value: employerCredits.toString(),
      icon: Sparkles,
      trend: "Current server balance",
      color: "purple",
    },
  ];
  const recentActivity = [
    {
      id: 1,
      candidate: "Alex Johnson",
      action: "completed",
      challenge: "Build a Dashboard UI",
      score: 98,
      time: "2 hours ago",
      status: "success",
    },
    {
      id: 2,
      candidate: "Sarah Chen",
      action: "started",
      challenge: "Implement JWT Auth",
      score: null,
      time: "4 hours ago",
      status: "pending",
    },
    {
      id: 3,
      candidate: "Mike Smith",
      action: "unlocked",
      challenge: "State Management Fix",
      score: 92,
      time: "1 day ago",
      status: "info",
    },
  ];
  const getColorClasses = (color: string) => {
    const map: Record<
      string,
      { bg: string; text: string; gradient: string; border: string }
    > = {
      blue: {
        bg: "bg-blue-50",
        text: "text-blue-600",
        gradient: "from-blue-500/5",
        border: "border-blue-100",
      },
      purple: {
        bg: "bg-purple-50",
        text: "text-purple-600",
        gradient: "from-purple-500/5",
        border: "border-purple-100",
      },
    };
    return map[color] || map.blue;
  };
  return (
    <div className="flex flex-col gap-10 pb-12">
      {" "}
      <div>
        {" "}
        <h1 className="text-3xl font-black tracking-tight bg-transparent uppercase">
          Overview
        </h1>{" "}
        <p className="text-[#050505]/70 mt-1">
          High-level metrics and recent pipeline activity.
        </p>{" "}
      </div>{" "}
      {/* Bento Grid Stats */}{" "}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {" "}
        {stats.map((stat, i) => {
          const Icon = stat.icon;
          const colors = getColorClasses(stat.color);
          return (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              className={`relative overflow-hidden bg-white border border-black/5 p-8 rounded-3xl shadow-lg hover:shadow-xl transition-all duration-300 group`}
            >
              {" "}
              {/* Subtle background gradient glow */}{" "}
              <div
                className={`absolute -top-10 -right-10 w-32 h-32 bg-gradient-to-br ${colors.gradient} to-transparent rounded-full blur-2xl pointer-events-none group-hover:scale-110 transition-transform duration-500`}
              ></div>{" "}
              <div className="flex justify-between items-start mb-6 relative z-10">
                {" "}
                <div className={`p-4 rounded-2xl ${colors.bg}`}>
                  {" "}
                  <Icon size={24} className={colors.text} />{" "}
                </div>{" "}
              </div>{" "}
              <div className="relative z-10">
                {" "}
                <h3 className="text-4xl font-bold tracking-tight mb-2 text-black">
                  {stat.value}
                </h3>{" "}
                <p className="text-xs font-bold tracking-widest uppercase text-black/40 mb-4">
                  {stat.label}
                </p>{" "}
                <div className="text-xs text-black/50 font-semibold flex items-center gap-1.5 pt-4 border-t border-black/5">
                  {" "}
                  <TrendingUp size={14} className={colors.text} /> {stat.trend}{" "}
                </div>{" "}
              </div>{" "}
            </motion.div>
          );
        })}{" "}
      </div>{" "}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {" "}
        {/* Recent Activity Timeline */}{" "}
        <div className="lg:col-span-2 bg-white border border-black/5 rounded-3xl p-8 shadow-lg">
          {" "}
          <div className="flex items-center justify-between mb-8">
            {" "}
            <h2 className="text-2xl font-bold text-black">
              Recent Pipeline Activity
            </h2>{" "}
            <button
              onClick={() => onTabChange("leaderboard")}
              className="text-sm font-semibold text-black/50 hover:text-black flex items-center gap-1 transition-colors"
            >
              {" "}
              View All <ArrowRight size={14} />{" "}
            </button>{" "}
          </div>{" "}
          <div className="flex flex-col gap-6 relative before:absolute before:inset-0 before:ml-[1.4rem] before:-translate-x-px before:h-full before:w-0.5 before:bg-gradient-to-b before:from-gray-200 before:via-gray-100 before:to-transparent">
            {" "}
            {recentActivity.map((activity) => {
              const isSuccess = activity.status === "success";
              const isPending = activity.status === "pending";
              return (
                <div
                  key={activity.id}
                  className="relative flex items-start gap-6 group"
                >
                  {" "}
                  <div
                    className={`flex items-center justify-center w-11 h-11 rounded-2xl border-4 border-white shrink-0 relative z-10 shadow-sm transition-transform group-hover:scale-110 ${
                      isSuccess
                        ? "bg-green-50 text-green-500"
                        : isPending
                          ? "bg-yellow-50 text-yellow-500"
                          : "bg-blue-50 text-blue-500"
                    }`}
                  >
                    {" "}
                    {isSuccess ? (
                      <CheckCircle size={18} />
                    ) : isPending ? (
                      <Clock size={18} />
                    ) : (
                      <Users size={18} />
                    )}{" "}
                  </div>{" "}
                  <div className="flex-1 bg-gray-50 p-5 rounded-2xl border border-black/5 shadow-sm group-hover:border-black/10 transition-colors">
                    {" "}
                    <div className="flex items-center justify-between mb-2">
                      {" "}
                      <div className="text-sm text-black/80">
                        {" "}
                        <span className="font-bold text-black">
                          {activity.candidate}
                        </span>{" "}
                        <span className="text-black/50 mx-1">
                          {activity.action}
                        </span>{" "}
                        <span className="font-bold text-black">{activity.challenge}</span>{" "}
                      </div>{" "}
                      <time className="text-[10px] uppercase tracking-widest font-semibold text-black/40 whitespace-nowrap ml-4">
                        {activity.time}
                      </time>{" "}
                    </div>{" "}
                    {activity.score && (
                      <div className="inline-flex items-center gap-1.5 bg-white border border-black/5 px-3 py-1.5 rounded-lg shadow-sm">
                        {" "}
                        <span className="text-[10px] font-bold text-black/40 uppercase tracking-widest">
                          Score
                        </span>{" "}
                        <span className="text-xs font-bold text-black">
                          {activity.score}/100
                        </span>{" "}
                      </div>
                    )}{" "}
                  </div>{" "}
                </div>
              );
            })}{" "}
          </div>{" "}
        </div>{" "}
        {/* Action / Promo Card (Bento expansion) */}{" "}
        {/* Action / Promo Card (Bento expansion) */}{" "}
        <div className="bg-black rounded-3xl p-10 shadow-2xl text-white flex flex-col justify-between relative overflow-hidden">
          {" "}
          <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none text-[#FFDF00]">
            {" "}
            <Sparkles size={120} />{" "}
          </div>{" "}
          <div>
            {" "}
            <div className="inline-flex items-center gap-2 bg-white/10 px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-widest mb-6">
              {" "}
              <Sparkles size={14} className="text-[#FFDF00]" /> Premium{" "}
            </div>{" "}
            <h3 className="text-3xl font-bold tracking-tight mb-3">
              Unlock Unlimited Talent
            </h3>{" "}
            <p className="text-white/70 text-base leading-relaxed mb-8 max-w-sm">
              {" "}
              Get access to advanced candidate filtering, unlimited profile
              unlocks, and prioritized support with an Enterprise plan.{" "}
            </p>{" "}
          </div>{" "}
          <button
            onClick={() => onTabChange("leaderboard")}
            className="w-full bg-white text-black font-bold py-4 rounded-2xl hover:bg-gray-100 transition-colors shadow-lg"
          >
            {" "}
            Advanced Search{" "}
          </button>{" "}
        </div>{" "}
      </div>{" "}
    </div>
  );
}
