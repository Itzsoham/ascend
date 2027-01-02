import { useSyncExternalStore } from 'react';

export type DesignLayout = 'shonen' | 'shonen-darkbar' | 'cyber' | 'classic';
export type ColorPalette = 'crimson' | 'mint' | 'volt' | 'amethyst' | 'oxide' | 'cyan';

export interface AppearanceState {
  design: DesignLayout;
  palette: ColorPalette;
}

const DESIGN_KEY = 'ascend_design_layout_v1';
const PALETTE_KEY = 'ascend_color_palette_v1';

export const DEFAULT_APPEARANCE: AppearanceState = {
  design: 'shonen',
  palette: 'crimson',
};

export const DESIGN_OPTIONS: ReadonlyArray<{
  id: DesignLayout;
  label: string;
  description: string;
}> = [
  {
    id: 'shonen',
    label: 'Shonen Arcade',
    description: '45° angled panels, left accent stripe, Barlow Condensed + Chakra Petch.',
  },
  {
    id: 'shonen-darkbar',
    label: 'Shonen Arcade · Dark Sidebar',
    description: 'Crisp light arcade workspace paired with a persistent dark ink sidebar.',
  },
  {
    id: 'cyber',
    label: 'Cyber Telemetry',
    description: 'Corner-bracket technical grid HUD, Chakra Petch + Space Grotesk.',
  },
  {
    id: 'classic',
    label: 'Classic ASCEND',
    description: 'Original rounded tactical cards, Rajdhani + system UI.',
  },
];

export const PALETTE_OPTIONS: ReadonlyArray<{
  id: ColorPalette;
  label: string;
  primary: string;
  secondary: string;
}> = [
  { id: 'crimson', label: 'Crimson / Ember', primary: '#e11d48', secondary: '#ea580c' },
  { id: 'mint', label: 'Mint / Amber', primary: '#10b981', secondary: '#f59e0b' },
  { id: 'volt', label: 'Volt Gold / Orange', primary: '#facc15', secondary: '#fb923c' },
  { id: 'amethyst', label: 'Amethyst / Coral', primary: '#a855f7', secondary: '#fb7185' },
  { id: 'oxide', label: 'Tungsten / Oxide', primary: '#f97316', secondary: '#a1a1aa' },
  { id: 'cyan', label: 'Midnight Cyan', primary: '#38bdf8', secondary: '#0284c7' },
];

function isValidDesign(val: string | null): val is DesignLayout {
  return val === 'shonen' || val === 'shonen-darkbar' || val === 'cyber' || val === 'classic';
}

function isValidPalette(val: string | null): val is ColorPalette {
  return (
    val === 'crimson' ||
    val === 'mint' ||
    val === 'volt' ||
    val === 'amethyst' ||
    val === 'oxide' ||
    val === 'cyan'
  );
}

function readStoredAppearance(): AppearanceState {
  if (typeof window === 'undefined') return DEFAULT_APPEARANCE;
  try {
    const rawDesign = window.localStorage.getItem(DESIGN_KEY);
    const rawPalette = window.localStorage.getItem(PALETTE_KEY);
    return {
      design: isValidDesign(rawDesign) ? rawDesign : DEFAULT_APPEARANCE.design,
      palette: isValidPalette(rawPalette) ? rawPalette : DEFAULT_APPEARANCE.palette,
    };
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

let currentState: AppearanceState = readStoredAppearance();
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) {
    listener();
  }
}

export function getAppearanceSnapshot(): AppearanceState {
  return currentState;
}

export function setDesignLayout(design: DesignLayout): void {
  currentState = { ...currentState, design };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(DESIGN_KEY, design);
    } catch {
      // Ignore storage write errors safely
    }
  }
  notify();
}

export function setColorPalette(palette: ColorPalette): void {
  currentState = { ...currentState, palette };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(PALETTE_KEY, palette);
    } catch {
      // Ignore storage write errors safely
    }
  }
  notify();
}

export function resetAppearanceDefaults(): void {
  currentState = { ...DEFAULT_APPEARANCE };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(DESIGN_KEY, DEFAULT_APPEARANCE.design);
      window.localStorage.setItem(PALETTE_KEY, DEFAULT_APPEARANCE.palette);
    } catch {
      // Ignore storage write errors safely
    }
  }
  notify();
}

export function useAppearance(): AppearanceState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    getAppearanceSnapshot,
    () => DEFAULT_APPEARANCE
  );
}
