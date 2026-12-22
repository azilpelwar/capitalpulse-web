import type { Dispatch, SetStateAction } from 'react';

/** Page state the landing sections share. Colours come from the `cp-*` Tailwind tokens, not from props. */
export interface LandingChromeProps {
  mounted: boolean;
  openFaqIndex: number | null;
  setOpenFaqIndex: Dispatch<SetStateAction<number | null>>;
  handleJoinWaitlist: () => void;
  scrollToHow: () => void;
}
