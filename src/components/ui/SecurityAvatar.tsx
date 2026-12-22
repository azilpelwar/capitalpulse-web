import { Logo } from '@/design/Logo';

interface SecurityAvatarProps {
  symbol: string | undefined;
  /** Company logo URL from the API; the letter tile shows when it is missing or fails to load. */
  logoUrl?: string | null;
  className?: string;
}

/** Security logo for tables: the shared `Logo` at 36px, keyed by the ticker symbol. */
const SecurityAvatar = ({ symbol, logoUrl, className = '' }: SecurityAvatarProps) => (
  <Logo src={logoUrl} name={symbol} size="lg" className={className} />
);

export default SecurityAvatar;
