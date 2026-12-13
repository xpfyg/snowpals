export interface MusicTrack {
  file: string;
  title: string;
}

/**
 * 4 built-in CC-BY 4.0 Christmas tracks from SnowTale (Kevin MacLeod, incompetech.com).
 */
export const TRACK_LIST: readonly MusicTrack[] = [
  { file: "/music/we-wish-you.mp3", title: "We Wish You a Merry Christmas" },
  { file: "/music/jingle-bells.mp3", title: "Jingle Bells · 铃儿响叮当" },
  { file: "/music/silent-night.mp3", title: "Silent Night · 平安夜" },
  { file: "/music/sugar-plum.mp3", title: "Dance of the Sugar Plum Fairies · 糖梅仙子舞曲" },
];

export type ChimeKind = "gift" | "card" | "santa";

export class HolidayAudioController {
  private audio: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private currentIndex = 0;
  private wantPlay = false;
  private retryArmed = false;

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof window === "undefined" || typeof Audio === "undefined") return null;
    if (this.audio) return this.audio;
    const el = new Audio(TRACK_LIST[this.currentIndex].file);
    el.volume = 0.42;
    el.preload = "auto";
    el.addEventListener("ended", () => {
      this.advanceTrack(true);
    });
    el.addEventListener("error", () => {
      if (this.wantPlay) {
        this.advanceTrack(true);
      }
    });
    this.audio = el;
    return el;
  }

  private tryPlay(): void {
    const el = this.ensureAudio();
    if (!el || !this.wantPlay) return;
    const p = el.play();
    if (p && typeof p.catch === "function") {
      p.catch(() => {
        if (!this.retryArmed && typeof window !== "undefined") {
          this.retryArmed = true;
          const retry = (): void => {
            this.retryArmed = false;
            if (this.wantPlay) {
              void this.audio?.play().catch(() => {});
            }
          };
          window.addEventListener("pointerdown", retry, { once: true });
        }
      });
    }
  }

  private advanceTrack(autoPlay: boolean): void {
    this.currentIndex = (this.currentIndex + 1) % TRACK_LIST.length;
    const el = this.ensureAudio();
    if (!el) return;
    el.src = TRACK_LIST[this.currentIndex].file;
    el.currentTime = 0;
    if (autoPlay && this.wantPlay) {
      this.tryPlay();
    }
  }

  sync(musicEnabled: boolean, suppressed: boolean): void {
    const next = musicEnabled && !suppressed;
    this.wantPlay = next;
    const el = this.ensureAudio();
    if (!el) return;
    if (next) {
      if (el.paused) {
        this.tryPlay();
      }
    } else if (!el.paused) {
      el.pause();
    }
  }

  nextTrack(): void {
    this.advanceTrack(this.wantPlay);
  }

  isPlaying(): boolean {
    return this.wantPlay;
  }

  /** Soft SnowTale-style bell chime synthesized via Web Audio API (no extra audio files). */
  playChime(kind: ChimeKind): void {
    if (!this.wantPlay || typeof window === "undefined") return;
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    try {
      if (!this.audioCtx) {
        this.audioCtx = new Ctx();
      }
      const ctx = this.audioCtx;
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime + 0.01;
      const notes: readonly [number, number, number][] =
        kind === "santa"
          ? [
              [0.0, 0.36, 523.25],
              [0.12, 0.36, 659.25],
              [0.24, 0.42, 783.99],
              [0.36, 0.55, 1046.5],
              [0.52, 0.65, 1318.51],
            ]
          : kind === "gift"
            ? [
                [0.0, 0.28, 659.25],
                [0.1, 0.32, 783.99],
                [0.2, 0.48, 1046.5],
              ]
            : [
                [0.0, 0.24, 783.99],
                [0.09, 0.36, 1174.66],
              ];

      for (const [offset, dur, freq] of notes) {
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + offset);
        overtone.type = "triangle";
        overtone.frequency.setValueAtTime(freq * 2.01, now + offset);

        const overtoneGain = ctx.createGain();
        overtoneGain.gain.setValueAtTime(0.22, now + offset);

        gain.gain.setValueAtTime(0.0001, now + offset);
        gain.gain.linearRampToValueAtTime(0.055, now + offset + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);

        osc.connect(gain);
        overtone.connect(overtoneGain);
        overtoneGain.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + offset);
        overtone.start(now + offset);
        osc.stop(now + offset + dur + 0.02);
        overtone.stop(now + offset + dur + 0.02);
      }
    } catch {
      // Optional sound effect
    }
  }
}
