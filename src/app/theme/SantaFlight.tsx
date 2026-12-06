"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { SantaFlight as SantaCore, type SantaFlightOptions } from "./santaCore";

export interface SantaFlightProps extends SantaFlightOptions {
  /** Height of the flight lane. Default "45vh". */
  height?: string;
  /** Distance from the top of the viewport / parent. Default 0. */
  top?: string | number;
  /** "fixed" floats over the whole page, "absolute" stays inside a relative parent. */
  position?: "fixed" | "absolute";
  zIndex?: number;
  className?: string;
  style?: CSSProperties;
}

/**
 * Drop-in overlay: <SantaFlight /> anywhere in your layout.
 * It never captures clicks (pointer-events: none) and is hidden from screen readers.
 */
export default function SantaFlight({
  height = "45vh",
  top = 0,
  position = "fixed",
  zIndex = 40,
  className,
  style,
  duration,
  scale,
  pause,
  initialDelay,
  loop,
  direction,
  respectReducedMotion,
  onPass,
}: SantaFlightProps) {
  const ref = useRef<HTMLDivElement>(null);
  const onPassRef = useRef(onPass);
  onPassRef.current = onPass;

  useEffect(() => {
    if (!ref.current) return;
    const santa = new SantaCore(ref.current, {
      duration,
      scale,
      pause,
      initialDelay,
      loop,
      direction,
      respectReducedMotion,
      onPass: (n) => onPassRef.current?.(n),
    });
    return () => santa.destroy();
  }, [duration, scale, pause, initialDelay, loop, direction, respectReducedMotion]);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={className}
      style={{
        position,
        left: 0,
        right: 0,
        top,
        height,
        zIndex,
        pointerEvents: "none",
        overflow: "hidden",
        ...style,
      }}
    />
  );
}
