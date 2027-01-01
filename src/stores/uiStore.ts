import { create } from 'zustand';

import type { RankTier } from '@/domain/types';

export interface LevelUpBanner {
  id: string;
  previousLevel: number;
  newLevel: number;
  previousRank: RankTier;
  newRank: RankTier;
  rankedUp: boolean;
}

interface UiState {
  mobileNavOpen: boolean;
  levelUpBanner: LevelUpBanner | null;
  quickCreateHabitOpen: boolean;
  quickCreateQuestOpen: boolean;
  setMobileNavOpen: (open: boolean) => void;
  showLevelUpBanner: (banner: LevelUpBanner) => void;
  dismissLevelUpBanner: () => void;
  setQuickCreateHabitOpen: (open: boolean) => void;
  setQuickCreateQuestOpen: (open: boolean) => void;
}

export const useUiStore = create<UiState>((set) => ({
  mobileNavOpen: false,
  levelUpBanner: null,
  quickCreateHabitOpen: false,
  quickCreateQuestOpen: false,
  setMobileNavOpen: (open) => set({ mobileNavOpen: open }),
  showLevelUpBanner: (banner) => set({ levelUpBanner: banner }),
  dismissLevelUpBanner: () => set({ levelUpBanner: null }),
  setQuickCreateHabitOpen: (open) => set({ quickCreateHabitOpen: open }),
  setQuickCreateQuestOpen: (open) => set({ quickCreateQuestOpen: open }),
}));
