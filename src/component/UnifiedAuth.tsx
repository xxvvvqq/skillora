import { ArrowLeft, BriefcaseBusiness, UserRound } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import CustomAuthForm from './CustomAuthForm';
import { useEffect, useState } from 'react';

export default function UnifiedAuth() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const mode = searchParams.get('mode') === 'signup' ? 'signup' : 'signin';
  const queryIntent = searchParams.get('intent');

  const [localIntent, setLocalIntent] = useState<string | null>(
    () => localStorage.getItem('skillora_signup_intent')
  );

  const activeIntent = queryIntent || localIntent;

  useEffect(() => {
    if (queryIntent) {
      localStorage.setItem('skillora_signup_intent', queryIntent);
    }
  }, [queryIntent]);

  const handleRoleSelect = (role: 'candidate' | 'employer') => {
    localStorage.setItem('skillora_signup_intent', role);
    setLocalIntent(role);
  };

  const showRoleSelection = mode === 'signup' && !activeIntent;

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center relative bg-[#c9e8ec]/45 p-4 sm:p-6">
      {/* Top Bar */}
      <div className="w-full max-w-lg mb-5 flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            if (showRoleSelection) {
              navigate('/');
            } else if (mode === 'signup' && localIntent && !queryIntent) {
              localStorage.removeItem('skillora_signup_intent');
              setLocalIntent(null);
            } else {
              navigate('/');
            }
          }}
          className="inline-flex items-center gap-2 rounded-[5px] text-sm font-bold text-[#132c28] bg-white px-4 py-2.5 border border-[#132c28]/20 hover:border-[#132c28] transition-colors"
        >
          <ArrowLeft size={16} /> Back
        </button>

        <Link to="/" className="text-lg font-extrabold tracking-tight text-[#132c28]">
          Skillora
        </Link>
      </div>

      {/* Centered Auth Card */}
      <div className="w-full max-w-lg bg-white border border-[#132c28]/15 p-6 sm:p-10 rounded-[10px] shadow-[0_16px_48px_rgba(19,44,40,0.12)] flex flex-col items-center">
        <div className="w-11 h-11 rounded-[5px] bg-[#132c28] flex items-center justify-center text-white font-extrabold text-lg mb-5">
          S
        </div>

        {showRoleSelection ? (
          <div className="w-full flex flex-col items-center">
            <span className="inline-flex rounded-full bg-[#c9e8ec] text-[#132c28] px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider mb-3">
              Create your account
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#132c28] mb-2 text-center">
              How will you use Skillora?
            </h1>
            <p className="text-[#1e1e1e]/70 text-sm mb-7 text-center">
              Choose the experience tailored to your goals.
            </p>

            <div className="flex flex-col gap-4 w-full">
              <button
                type="button"
                onClick={() => handleRoleSelect('candidate')}
                className="w-full bg-white border border-[#132c28]/20 rounded-[10px] p-6 flex flex-col items-start hover:border-[#357b70] hover:bg-[#c9e8ec]/25 transition-all text-left"
              >
                <UserRound className="w-7 h-7 mb-3 text-[#357b70]" />
                <h2 className="font-bold text-xl text-[#132c28] mb-1">Find opportunities</h2>
                <p className="text-sm text-[#1e1e1e]/75">
                  Apply for practical work, build experience, and grow your portfolio.
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleRoleSelect('employer')}
                className="w-full bg-white border border-[#132c28]/20 rounded-[10px] p-6 flex flex-col items-start hover:border-[#357b70] hover:bg-[#c9e8ec]/25 transition-all text-left"
              >
                <BriefcaseBusiness className="w-7 h-7 mb-3 text-[#357b70]" />
                <h2 className="font-bold text-xl text-[#132c28] mb-1">Post opportunities</h2>
                <p className="text-sm text-[#1e1e1e]/75">
                  Find emerging talent and get clearly defined work completed.
                </p>
              </button>
            </div>

            <div className="mt-8 pt-6 border-t border-[#132c28]/15 w-full text-center">
              <p className="text-sm text-[#1e1e1e]/70">Already have an account?</p>
              <button
                type="button"
                onClick={() => navigate('/auth?mode=signin')}
                className="mt-3 px-6 py-2.5 rounded-[5px] border border-[#132c28] font-bold text-sm text-[#132c28] hover:bg-[#c9e8ec]/40 transition-colors"
              >
                Sign In
              </button>
            </div>
          </div>
        ) : (
          <div className="w-full flex flex-col items-center">
            <div className="mb-6 text-center w-full">
              <span className="inline-flex rounded-full bg-[#c9e8ec] text-[#132c28] px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider mb-3">
                {mode === 'signin' ? 'Account Access' : `${activeIntent || 'Skillora'} Onboarding`}
              </span>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#132c28]">
                {mode === 'signin'
                  ? 'Welcome back to Skillora'
                  : `Create your ${activeIntent || ''} account`}
              </h1>
            </div>

            <CustomAuthForm type={mode} routingPath="/auth" redirectUrl="/dashboard" />

            <div className="mt-6 pt-6 border-t border-[#132c28]/15 w-full text-center">
              <p className="text-sm text-[#1e1e1e]/70">
                {mode === 'signin' ? "Don't have an account?" : 'Already have an account?'}
              </p>
              <button
                type="button"
                onClick={() => {
                  if (mode === 'signin') {
                    navigate('/auth?mode=signup');
                  } else {
                    navigate('/auth?mode=signin');
                  }
                }}
                className="mt-3 px-6 py-2.5 rounded-[5px] border border-[#132c28] font-bold text-sm text-[#132c28] hover:bg-[#c9e8ec]/40 transition-colors"
              >
                {mode === 'signin' ? 'Create Account' : 'Sign In'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
