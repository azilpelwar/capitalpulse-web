import { apiRequest } from '@/lib/api/client';
import type { HoldingInput, PortfolioResponse, SparklinesResponse } from '@/types/portfolio';

export const portfolioService = {
  async getPortfolio(): Promise<PortfolioResponse | undefined> {
    return apiRequest<PortfolioResponse>('/portfolio', {
      fallbackMessage: 'Failed to fetch portfolio',
      parseErrorBody: false,
    });
  },

  /** Closes of every security held, for the one-year price lines (weekly points beyond 90 days). One request for the whole portfolio. */
  async getSparklines(days = 365): Promise<SparklinesResponse | undefined> {
    return apiRequest<SparklinesResponse>(`/portfolio/sparklines?days=${days}`, {
      fallbackMessage: 'Failed to fetch price history',
      parseErrorBody: false,
    });
  },

  async addHolding(holdingData: HoldingInput): Promise<PortfolioResponse | undefined> {
    return apiRequest<PortfolioResponse>('/portfolio', {
      method: 'POST',
      body: holdingData,
      fallbackMessage: 'Failed to add holding',
      parseErrorBody: false,
    });
  },

  async updateHolding(
    symbol: string,
    updateData: Partial<HoldingInput>,
  ): Promise<PortfolioResponse | undefined> {
    return apiRequest<PortfolioResponse>(`/portfolio/${symbol}`, {
      method: 'PUT',
      body: updateData,
      fallbackMessage: 'Failed to update holding',
      parseErrorBody: false,
    });
  },

  /** Set the sector of a holding no sector list covers; null clears it. */
  async setHoldingSector(symbol: string, sector: string | null): Promise<PortfolioResponse | undefined> {
    return apiRequest<PortfolioResponse>(`/portfolio/${symbol}`, {
      method: 'PUT',
      body: { sector },
      fallbackMessage: 'Failed to set the sector',
      parseErrorBody: false,
    });
  },

  async deleteHolding(symbol: string): Promise<PortfolioResponse | undefined> {
    return apiRequest<PortfolioResponse>(`/portfolio/${symbol}`, {
      method: 'DELETE',
      fallbackMessage: 'Failed to delete holding',
      parseErrorBody: false,
    });
  },
};
