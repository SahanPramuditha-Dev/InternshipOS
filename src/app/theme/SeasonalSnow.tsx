import type { CSSProperties } from "react";

const flakes = Array.from({ length: 58 }, (_, index) => {
  const random = () => Math.random();
  const drift = 18 + random() * 40;
  return {
    id: index,
    style: {
      "--flake-left": `${random() * 100}%`,
      "--flake-size": `${4 + random() * 11}px`,
      "--flake-duration": `${13 + random() * 19}s`,
      "--flake-delay": `${random() * -28}s`,
      "--flake-opacity": `${0.24 + random() * 0.42}`,
      "--flake-drift": `${drift}px`,
      "--flake-drift-mid": `${(random() - 0.5) * 70}px`,
      "--flake-drift-end": `${(random() - 0.5) * 45}px`,
      "--flake-rotation": `${random() * 360}deg`
    } as CSSProperties
  };
});

export function SeasonalSnow() {
  return (
    <div className="seasonal-snow" aria-hidden="true">
      {flakes.map((flake) => <span key={flake.id} style={flake.style} />)}
    </div>
  );
}
