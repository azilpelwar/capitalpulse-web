import type { ReactNode } from 'react';
import { SignUp } from '@clerk/clerk-react';
import { getPalette } from '@/design/tokens';
import { useSystemTheme } from '@/hooks/useSystemTheme';
import { getClerkAppearance } from '@/design/clerkAppearance';
import { AuthLayout } from '@/features/auth/AuthLayout';

interface SignupPageProps {
  /** Stand-in for Clerk's sign-up widget. Only the DEV preview (`/dev/app/signup`) passes this. */
  authForm?: ReactNode;
}

const SignupPage = ({ authForm }: SignupPageProps = {}) => {
  const [theme] = useSystemTheme();
  const p = getPalette(theme);

  return (
    <AuthLayout
      title="Create account"
      subtitle="Start tracking your household portfolio in one place."
      highlightsMarginBottom={20}
      footer={
        <p
          style={{
            textAlign: 'center',
            fontSize: 13,
            lineHeight: 1.55,
            color: p.textSecondary,
          }}
        >
          By signing up, you agree to our Terms of Service.
        </p>
      }
    >
      {authForm ?? (
        <SignUp
          appearance={getClerkAppearance(p)}
          forceRedirectUrl="/overview"
          signInUrl="/login"
        />
      )}
    </AuthLayout>
  );
};

export default SignupPage;
