import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/index.css';
import App from '@/App';
import { env } from '@/config/env';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { ThemedClerkProvider } from '@/design/ThemedClerkProvider';

const clerkPubKey = env.clerkPublishableKey;

const root = createRoot(document.getElementById('root')!);

async function boot(): Promise<void> {
  // DEV-only path so chat UI screenshots and mock streams work without Clerk.
  // Production builds drop this branch.
  if (import.meta.env.DEV && window.location.pathname.startsWith('/dev/chat')) {
    const { DevChatPreview } = await import('@/features/chat/DevChatPreview');
    root.render(
      <StrictMode>
        <ThemeProvider>
          <DevChatPreview />
        </ThemeProvider>
      </StrictMode>,
    );
    return;
  }

  if (import.meta.env.DEV && window.location.pathname.startsWith('/dev/settings')) {
    const { DevSettingsPreview } = await import('@/features/settings/DevSettingsPreview');
    root.render(
      <StrictMode>
        <ThemeProvider>
          <DevSettingsPreview />
        </ThemeProvider>
      </StrictMode>,
    );
    return;
  }

  // DEV-only: the real pages inside the real AppLayout, with fixture data and no Clerk
  // (`/dev/app/overview`, `/dev/app/components`, ...). See docs/UI_REDESIGN_FOUNDATIONS.md.
  if (import.meta.env.DEV && window.location.pathname.startsWith('/dev/app')) {
    const { DevApp } = await import('@/dev/DevApp');
    root.render(
      <StrictMode>
        <ThemeProvider>
          <DevApp />
        </ThemeProvider>
      </StrictMode>,
    );
    return;
  }

  // Checked after the DEV previews above, which run without Clerk.
  if (!clerkPubKey) {
    throw new Error('Missing REACT_APP_CLERK_PUBLISHABLE_KEY');
  }

  root.render(
    <StrictMode>
      <ThemeProvider>
        <ThemedClerkProvider publishableKey={clerkPubKey}>
          <App />
        </ThemedClerkProvider>
      </ThemeProvider>
    </StrictMode>,
  );
}

void boot();
