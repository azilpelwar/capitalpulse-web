import type { ReactNode } from 'react';
import { SignIn } from '@clerk/clerk-react';
import { getPalette } from '@/design/tokens';
import { useSystemTheme } from '@/hooks/useSystemTheme';
import { getClerkAppearance } from '@/design/clerkAppearance';
import { AuthLayout } from '@/features/auth/AuthLayout';

interface LoginPageProps {
  /** Stand-in for Clerk's sign-in widget. Only the DEV preview (`/dev/app/login`) passes this. */
  authForm?: ReactNode;
}

const LoginPage = ({ authForm }: LoginPageProps = {}) => {
  const [theme] = useSystemTheme();
  const p = getPalette(theme);

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Your net worth and spending across every currency, in one place."
    >
      {authForm ?? (
        <SignIn
          appearance={getClerkAppearance(p)}
          forceRedirectUrl="/overview"
          signUpUrl="/signup"
        />
      )}
    </AuthLayout>
  );
};

export default LoginPage;
