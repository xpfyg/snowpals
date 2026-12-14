export interface Rect {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Surfaces {
  windows: Rect[];
  bar: Rect | null;
  fullscreen: boolean;
}

export interface CursorPos {
  x: number;
  y: number;
}

export type Intensity = "small" | "medium" | "large";

export interface Settings {
  paused: boolean;
  intensity: Intensity;
  critters: boolean;
  festive: boolean;
  prop_cards: boolean;
  music: boolean;
  autostart: boolean;
}

export type PileKind = "window" | "bar" | "ground";

export interface DroppedFlake {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}
