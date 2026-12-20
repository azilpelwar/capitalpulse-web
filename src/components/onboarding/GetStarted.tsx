import { Link, useNavigate } from 'react-router-dom';
import { AppIcon } from '@/design/Icons';
import { GET_STARTED_OPTIONS } from '@/components/onboarding/getStartedOptions';
import { IconWell } from '@/design/IconWell';
import { usePalette } from '@/contexts/useTheme';
import { Button } from '@/components/ui/Button';

interface GetStartedProps {
  /** Heading shown above the options. */
  title?: string;
  /** One-line explanation of what this page shows once data exists. */
  description?: string;
}

/**
 * First-run panel for a user with no holdings: what CapitalPulse does and the
 * three ways to get data in. Shown on Overview until the user has holdings.
 */
export function GetStarted({
  title = 'Welcome to CapitalPulse',
  description = 'CapitalPulse adds up everything you own across USD, CAD and INR into one net worth, and shows where your money goes each month. Get started in any of these ways:',
}: GetStartedProps) {
  const navigate = useNavigate();
  const palette = usePalette();

  return (
    <section
      aria-labelledby="get-started-title"
      className="rounded-cp-md border border-cp-border bg-cp-card p-6 sm:p-8"
      data-testid="get-started"
    >
      <h2 id="get-started-title" className="text-xl font-medium text-cp-text tracking-tight">
        {title}
      </h2>
      <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-cp-muted">{description}</p>

      <ol className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
        {GET_STARTED_OPTIONS.map((option) => (
          <li
            key={option.title}
            className="flex flex-col rounded-cp border border-cp-border bg-cp-canvas p-5"
          >
            <IconWell palette={palette} tone="accent" size={40} radius={10}>
              <AppIcon name={option.icon} color={palette.accent} size={20} />
            </IconWell>
            <h3 className="mt-4 text-[15px] font-medium text-cp-text">{option.title}</h3>
            <p className="mt-1 flex-1 text-sm leading-relaxed text-cp-muted">{option.description}</p>
            <div className="mt-4">
              <Button size="sm" variant="secondary" onClick={() => navigate(option.to)}>
                {option.cta}
              </Button>
            </div>
          </li>
        ))}
      </ol>

      <p className="mt-6 text-sm leading-relaxed text-cp-muted">
        Once you have holdings, the Overview shows your total net worth, allocation, performance and
        top holdings, and{' '}
        <Link to="/chat" className="text-cp-accent underline underline-offset-2">
          AI Chat
        </Link>{' '}
        can answer questions about them. You can already ask it general questions, like what a TFSA
        is.
      </p>
    </section>
  );
}

export default GetStarted;
