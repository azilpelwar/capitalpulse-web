import { SignIn } from '@clerk/clerk-react';
import { getPalette } from '@/design/tokens';
import { useSystemTheme } from '@/hooks/useSystemTheme';
import { getClerkAppearance } from '@/design/clerkAppearance';
import { AuthLayout } from '@/features/auth/AuthLayout';

const LoginPage = () => {
  const [theme] = useSystemTheme();
  const p = getPalette(theme);

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Your net worth and spending across every currency, in one place."
    >
      <SignIn
        appearance={getClerkAppearance(p)}
        forceRedirectUrl="/overview"
        signUpUrl="/signup"
      />
    </AuthLayout>
  );
};

export default LoginPage;
