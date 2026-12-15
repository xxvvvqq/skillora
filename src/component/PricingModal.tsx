import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { useAuth, useUser } from "@clerk/clerk-react";
import {
  X,
  Sparkles,
  CheckCircle2,
  ShieldCheck,
  CreditCard,
} from "lucide-react";
import toast from "react-hot-toast";
import { apiUrl, authenticatedFetch } from "../utils/api";

interface PricingTier {
  id: string;
  name: string;
  price_label: string;
  amount_naira: number;
  credits: number;
  description: string;
  features: string[];
  popular: boolean;
  purchases_enabled: boolean;
}

interface PricingModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function PricingModal({
  isOpen,
  onClose,
}: PricingModalProps) {
  const { getToken } = useAuth();
  const { user } = useUser();
  const [tiers, setTiers] = useState<PricingTier[]>([]);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(true);
  const [processingTier, setProcessingTier] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    fetch(apiUrl("/api/pricing-tiers"))
      .then((res) => {
        if (!res.ok) throw new Error("Could not pull backend products");
        return res.json();
      })
      .then((data) => {
        setTiers(data);
        setIsLoadingCatalog(false);
      })
      .catch(() => {
        setTiers([]);
        toast.error("Could not load pricing. Please try again later.");
        setIsLoadingCatalog(false);
      });
  }, [isOpen]);

  const startPayment = async (tierId: string) => {
    const email = user?.primaryEmailAddress?.emailAddress;
    if (!email) {
      toast.error("Add a verified email address to your account before purchasing.");
      return;
    }

    setProcessingTier(tierId);
    try {
      const response = await authenticatedFetch("/api/payments/initialize", getToken, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tier_id: tierId, email }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(result?.detail || `Could not start payment (${response.status})`);
      }
      if (typeof result?.authorization_url !== "string") {
        throw new Error("Payment provider did not return a checkout URL.");
      }
      window.location.assign(result.authorization_url);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not start payment.");
      setProcessingTier(null);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 bg-black/40 backdrop-blur-sm"
      />

      <motion.div
        initial={{ scale: 0.96, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.96, opacity: 0, y: 20 }}
        className="bg-white border border-black/5 rounded-[2rem] max-w-5xl w-full p-8 md:p-12 relative shadow-2xl z-10 my-8"
      >
        <button
          onClick={onClose}
          className="absolute top-6 right-6 text-black/40 hover:text-black transition-colors"
        >
          <X size={24} />
        </button>

        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-1.5 text-xs text-blue-700 font-bold uppercase tracking-widest bg-blue-100 px-4 py-1.5 rounded-full shadow-sm">
            <Sparkles size={12} /> Production Ecosystem
          </div>
          <h2 className="text-4xl md:text-5xl font-bold tracking-tight mt-6 text-black">
            Fuel Your Sourcing Pipeline
          </h2>
          <p className="text-base text-black/60 mt-4 max-w-lg mx-auto">
            Dynamic tier structures loaded straight from your persistent
            database engine.
          </p>
          {tiers.length > 0 && !tiers[0].purchases_enabled && (
            <p role="status" className="text-sm font-semibold text-amber-700 mt-4">
              Purchases are disabled until billing and profile data are ready for production.
            </p>
          )}
        </div>

        {isLoadingCatalog ? (
          <div className="text-center py-20 text-sm font-bold text-black/60 animate-pulse tracking-widest uppercase">
            Fetching Live Database Pricing Matrix...
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-stretch">
            {tiers.map((tier) => (
              <div
                key={tier.id}
                className={`bg-white border p-8 rounded-3xl flex flex-col justify-between relative transition-all shadow-lg hover:shadow-xl duration-300 ${
                  tier.popular
                    ? "border-blue-400 ring-2 ring-blue-400/20"
                    : "border-black/5"
                }`}
              >
                {tier.popular && (
                  <span className="absolute -top-4 left-1/2 -translate-x-1/2 bg-blue-600 text-white text-[10px] font-bold uppercase tracking-widest px-4 py-1.5 rounded-full shadow-md">
                    Recommended Pack
                  </span>
                )}

                <div>
                  <div className="text-lg font-bold text-black/60">
                    {tier.name}
                  </div>
                  <div className="flex items-baseline gap-1 mt-3">
                    <span className="text-4xl font-bold tracking-tight text-black">
                      {tier.price_label}
                    </span>
                  </div>
                  <div className="mt-4 text-xs font-bold uppercase text-black bg-gray-100 rounded-lg px-3 py-1.5 inline-block">
                    Provides {tier.credits} Candidate Unlocks
                  </div>
                  <p className="text-sm text-black/60 mt-6 leading-relaxed border-b border-black/5 pb-6">
                    {tier.description}
                  </p>

                  <ul className="space-y-4 mt-6">
                    {tier.features.map((feat, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-3 text-sm font-medium text-black/80"
                      >
                        <CheckCircle2
                          size={18}
                          className="text-blue-500 shrink-0 mt-0.5"
                        />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => startPayment(tier.id)}
                  disabled={processingTier !== null || !tier.purchases_enabled}
                  className={`w-full mt-8 py-3.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:bg-gray-300 disabled:text-gray-600 disabled:cursor-not-allowed ${
                    tier.popular
                      ? "bg-blue-600 hover:bg-blue-700 text-white"
                      : "bg-black hover:bg-black/80 text-white"
                  }`}
                >
                  <CreditCard size={18} />
                  {processingTier === tier.id
                    ? "Starting secure checkout..."
                    : tier.purchases_enabled
                      ? `Purchase ${tier.name}`
                      : "Purchases unavailable"}
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="mt-10 text-center border-t border-black/5 pt-8 flex items-center justify-center gap-2 text-xs font-semibold text-black/50 uppercase">
          <ShieldCheck size={16} className="text-blue-500" />
          Payments are verified by Skillora before credits are added to your account.
        </div>
      </motion.div>
    </div>
  );
}
