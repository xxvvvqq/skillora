import { useEffect, useState } from "react";
import { useAuth } from "@clerk/clerk-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { authenticatedFetch } from "../utils/api";

type PaymentResult = {
  status: "paid" | "pending" | "failed";
  role: "candidate" | "employer";
  balance: number;
};

export default function PaymentReturn() {
  const { getToken, isLoaded, isSignedIn } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const reference = searchParams.get("reference") || searchParams.get("trxref");
  const [attempt, setAttempt] = useState(0);
  const [message, setMessage] = useState("Verifying your payment...");
  const [result, setResult] = useState<PaymentResult | null>(null);

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn || !reference) return;

    let active = true;
    authenticatedFetch(
      `/api/payments/verify?reference=${encodeURIComponent(reference)}`,
      getToken,
    )
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(data?.detail || `Payment verification failed (${response.status})`);
        }
        return data as PaymentResult;
      })
      .then((payment) => {
        if (active) {
          setResult(payment);
          setMessage(
            payment.status === "paid"
              ? `Payment verified. Your balance is ${payment.balance} credits.`
              : payment.status === "failed"
                ? "The payment was not completed."
                : "Payment is not confirmed yet. You can check again shortly.",
          );
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setResult(null);
          setMessage(error instanceof Error ? error.message : "Could not verify payment.");
        }
      });

    return () => {
      active = false;
    };
  }, [attempt, getToken, isLoaded, isSignedIn, reference]);

  const displayMessage = !isLoaded
    ? "Loading your session..."
    : !isSignedIn
      ? "Sign in to verify and receive your payment credits."
      : !reference
        ? "No payment reference was provided."
        : message;

  const continueToDashboard = () => {
    if (result?.status === "paid") {
      navigate(result.role === "employer" ? "/employer" : "/candidate", {
        replace: true,
      });
    } else {
      navigate("/dashboard", { replace: true });
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#FAF5EF] p-6">
      <section className="w-full max-w-lg rounded-3xl bg-white p-8 text-center shadow-xl">
        <h1 className="text-2xl font-bold text-black">Payment status</h1>
        <p role="status" className="mt-4 text-sm leading-6 text-black/70">
          {displayMessage}
        </p>
        <div className="mt-8 flex justify-center gap-3">
          {result?.status === "pending" && (
            <button
              type="button"
              onClick={() => setAttempt((current) => current + 1)}
              className="rounded-xl bg-black px-5 py-3 text-sm font-bold text-white"
            >
              Check again
            </button>
          )}
          {(result?.status === "paid" || result?.status === "failed") && (
            <button
              type="button"
              onClick={continueToDashboard}
              className="rounded-xl bg-black px-5 py-3 text-sm font-bold text-white"
            >
              Continue to dashboard
            </button>
          )}
        </div>
      </section>
    </main>
  );
}
