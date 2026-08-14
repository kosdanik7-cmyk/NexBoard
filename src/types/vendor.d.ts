declare const module: any;

declare module "canvas-confetti" {
  type ConfettiOptions = {
    particleCount?: number;
    spread?: number;
    origin?: { x?: number; y?: number };
    colors?: string[];
    scalar?: number;
    startVelocity?: number;
    gravity?: number;
    ticks?: number;
    zIndex?: number;
  };

  export default function confetti(options?: ConfettiOptions): Promise<null> | null;
}
