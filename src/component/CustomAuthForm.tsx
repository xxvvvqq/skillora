import { SignIn, SignUp } from '@clerk/clerk-react';

interface CustomAuthFormProps {
  type: 'signin' | 'signup';
  routingPath: string;
  role?: string;
  redirectUrl?: string;
}

export default function CustomAuthForm({ type, redirectUrl = '/' }: CustomAuthFormProps) {
  const commonAppearance = {
    elements: {
      rootBox: 'w-full',
      card: 'bg-transparent shadow-none w-full p-2 sm:p-4',
      headerTitle: 'text-xl font-bold tracking-tight text-[#132c28]',
      headerSubtitle: 'text-[#1e1e1e]/70 font-medium text-sm',
      socialButtonsBlockButton:
        'border border-[#132c28]/25 hover:bg-[#c9e8ec]/40 text-[#132c28] font-semibold rounded-[5px] py-3 transition-colors',
      socialButtonsBlockButtonText: 'font-semibold',
      dividerLine: 'bg-[#132c28]/15',
      dividerText: 'text-[#1e1e1e]/60 font-semibold uppercase tracking-wider text-xs',
      formFieldLabelRow: 'flex justify-between items-baseline [&>span]:hidden',
      formFieldLabel: 'text-[#132c28] font-semibold text-sm',
      formFieldInput:
        'bg-white border border-[#132c28]/35 rounded-[5px] p-3 text-[#1e1e1e] focus:ring-2 focus:ring-[#357b70]/25 focus:border-[#357b70] transition-colors',
      formButtonPrimary:
        'bg-[#357b70] hover:bg-[#132c28] text-white font-bold rounded-[5px] py-3.5 transition-colors',
      footerActionText: 'text-[#1e1e1e]/70 font-medium',
      footerActionLink: 'text-[#357b70] font-bold underline',
      identityPreviewText: 'text-[#132c28] font-semibold',
      identityPreviewEditButtonIcon: 'text-[#132c28]/70 hover:text-[#132c28]',
    },
  };

  return (
    <div className="w-full max-w-md mx-auto">
      <div className="bg-white rounded-[10px] p-1">
        {type === 'signin' ? (
          <SignIn
            routing="virtual"
            fallbackRedirectUrl={redirectUrl}
            appearance={commonAppearance}
          />
        ) : (
          <SignUp
            routing="virtual"
            fallbackRedirectUrl={redirectUrl}
            appearance={commonAppearance}
          />
        )}
      </div>
    </div>
  );
}
