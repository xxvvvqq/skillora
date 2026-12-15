import { useUser } from '@clerk/clerk-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@clerk/clerk-react';
import { setAccountRole } from '../utils/api';
import toast from 'react-hot-toast';

export default function RoleRouter() {
  const { user, isLoaded } = useUser();
  const { getToken } = useAuth();
  const navigate = useNavigate();
  const [isUpdating, setIsUpdating] = useState(false);

  useEffect(() => {
    if (!isLoaded || !user) return;

    const checkAndRoute = async () => {
      const currentRole = user.unsafeMetadata?.role as string | undefined;
      if (currentRole === 'candidate') {
        setIsUpdating(true);
        try {
          await setAccountRole('candidate', getToken);
          navigate('/candidate', { replace: true });
        } catch (error) {
          console.error('Failed to sync candidate role:', error);
          setIsUpdating(false);
        }
        return;
      }
      if (currentRole === 'employer') {
        setIsUpdating(true);
        try {
          await setAccountRole('employer', getToken);
          navigate('/employer', { replace: true });
        } catch (error) {
          console.error('Failed to sync employer role:', error);
          setIsUpdating(false);
        }
        return;
      }

      const storedIntent = localStorage.getItem('skillora_signup_intent');
      if (storedIntent === 'candidate' || storedIntent === 'employer') {
        setIsUpdating(true);
        try {
          await setAccountRole(storedIntent, getToken);
          await user.update({ unsafeMetadata: { role: storedIntent } });
          localStorage.removeItem('skillora_signup_intent');
          navigate(`/${storedIntent}`, { replace: true });
        } catch (error) {
          toast.error(error instanceof Error ? error.message : 'Could not verify account access.');
          setIsUpdating(false);
        }
      }
    };

    checkAndRoute();
  }, [isLoaded, user, navigate, getToken]);

  const handleRoleSelection = async (role: 'candidate' | 'employer') => {
    if (!user) return;
    setIsUpdating(true);
    try {
      await setAccountRole(role, getToken);
      await user.update({ unsafeMetadata: { role } });
      navigate(`/${role}`, { replace: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not verify account access.');
      setIsUpdating(false);
    }
  };

  if (!isLoaded || isUpdating) {
    return (
      <div className="min-h-screen bg-[#c9e8ec]/40 flex items-center justify-center">
        <Loader2 className="animate-spin text-[#132c28] w-10 h-10" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#c9e8ec]/40 text-[#132c28] flex flex-col items-center justify-center p-6 font-sans">
      <div className="w-full max-w-5xl">
        <div className="text-center mb-12">
          <span className="rounded-full text-xs font-bold uppercase tracking-wider bg-white text-[#132c28] px-4 py-2 inline-block mb-5 border border-[#132c28]/15">
            Select Your Portal
          </span>
          <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-tight text-[#132c28]">
            Choose your path on Skillora
          </h1>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 w-full">
          <button
            type="button"
            onClick={() => handleRoleSelection('candidate')}
            disabled={isUpdating}
            className="group rounded-[10px] border border-[#132c28]/15 bg-white p-10 text-left shadow-[0_16px_48px_rgba(19,44,40,0.08)] hover:border-[#357b70] transition-all duration-150 flex flex-col"
          >
            <span className="inline-flex self-start rounded-full bg-[#c9e8ec] text-[#132c28] px-3.5 py-1 text-xs font-bold uppercase tracking-wider mb-5">
              For Emerging Talent
            </span>
            <h2 className="text-3xl font-bold tracking-tight mb-3 text-[#132c28]">Find Work</h2>
            <p className="text-base text-[#1e1e1e]/75 leading-relaxed mb-10">
              I am emerging talent. I want practical opportunities, clear requirements, and work
              that builds credible experience.
            </p>
            <div className="mt-auto inline-flex items-center rounded-[5px] bg-[#357b70] text-white px-6 py-3 font-bold text-sm group-hover:bg-[#132c28] transition-colors">
              Continue as Talent →
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleRoleSelection('employer')}
            disabled={isUpdating}
            className="group rounded-[10px] border border-[#132c28] bg-[#132c28] text-white p-10 text-left shadow-[0_16px_48px_rgba(19,44,40,0.14)] hover:bg-[#193833] transition-all duration-150 flex flex-col"
          >
            <span className="inline-flex self-start rounded-full bg-[#24472e] text-[#70bf4c] px-3.5 py-1 text-xs font-bold uppercase tracking-wider mb-5">
              For Clients &amp; Businesses
            </span>
            <h2 className="text-3xl font-bold tracking-tight mb-3 text-white">
              Post an Opportunity
            </h2>
            <p className="text-base text-white/80 leading-relaxed mb-10">
              I have a defined task to complete. I want to review applicants and verify delivered
              work with confidence.
            </p>
            <div className="mt-auto inline-flex items-center rounded-[5px] bg-[#70bf4c] text-[#132c28] px-6 py-3 font-bold text-sm group-hover:bg-[#94cf79] transition-colors">
              Continue as Client →
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
