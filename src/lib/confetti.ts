import confetti from "canvas-confetti";

export function fireWinnerConfetti(intensity: "projector" | "mobile" = "projector") {
  if (typeof window === "undefined") return;

  const colors = ["#10B981", "#0F172A", "#F59E0B", "#3B82F6", "#EC4899"];

  if (intensity === "mobile") {
    confetti({
      particleCount: 70,
      spread: 75,
      origin: { y: 0.65 },
      colors,
      disableForReducedMotion: true,
    });
    setTimeout(() => {
      confetti({
        particleCount: 45,
        spread: 90,
        origin: { y: 0.5 },
        colors,
        disableForReducedMotion: true,
      });
    }, 320);
    return;
  }

  // Projector multi-burst celebration
  const end = Date.now() + 2600;
  const frame = () => {
    confetti({
      particleCount: 5,
      angle: 60,
      spread: 55,
      origin: { x: 0, y: 0.68 },
      colors,
      disableForReducedMotion: true,
    });
    confetti({
      particleCount: 5,
      angle: 120,
      spread: 55,
      origin: { x: 1, y: 0.68 },
      colors,
      disableForReducedMotion: true,
    });
    if (Date.now() < end) {
      requestAnimationFrame(frame);
    }
  };
  frame();
}
