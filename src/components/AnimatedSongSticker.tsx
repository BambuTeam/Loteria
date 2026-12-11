"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export type StickerSongStatus = "WAITING" | "OPEN" | "BUZZED" | "REVEALED";
export type StickerVariant = "projector" | "player" | "admin";

interface AnimatedSongStickerProps {
  songId: number;
  stickerUrl: string;
  fallbackEmojis: string;
  status: StickerSongStatus;
  variant: StickerVariant;
  expanded?: boolean;
  alt?: string;
  className?: string;
}

const CELEBRATION_STARS = [
  { top: "-8%", left: "6%", color: "text-[#D4AF37]", delay: 0 },
  { top: "-10%", right: "8%", color: "text-[#C8102E]", delay: 0.25 },
  { bottom: "-6%", left: "14%", color: "text-[#1D4ED8]", delay: 0.45 },
  { bottom: "-8%", right: "12%", color: "text-[#D4AF37]", delay: 0.15 },
  { top: "38%", left: "-2%", color: "text-emerald-500", delay: 0.35 },
  { top: "36%", right: "-2%", color: "text-[#1D4ED8]", delay: 0.55 },
] as const;

/**
 * Panoramic (~3:1) WhatsApp-style animated song sticker strip:
 * - Elastic horizontal spring pop-in keyed by `songId`
 * - Organic floating loop + sweeping left-to-right light shimmer while OPEN/BUZZED
 * - Celebratory pulse + festive stars on REVEALED
 * - Safe automatic emoji fallback on `onError`
 */
export function AnimatedSongSticker({
  songId,
  stickerUrl,
  fallbackEmojis,
  status,
  variant,
  expanded = false,
  alt,
  className,
}: AnimatedSongStickerProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [songId, stickerUrl]);

  const isAdmin = variant === "admin";
  const isPlayer = variant === "player";
  const isActiveGuessing = status === "OPEN" || status === "BUZZED";
  const isRevealed = status === "REVEALED";

  const containerSizeClass =
    variant === "projector"
      ? expanded
        ? isRevealed
          ? "w-full max-w-[1320px] h-40 md:h-48 max-h-[28vh]"
          : "w-full max-w-[1520px] h-52 md:h-64 xl:h-72 max-h-[42vh]"
        : isRevealed
          ? "w-full max-w-4xl h-36 md:h-44 max-h-[24vh]"
          : "w-full max-w-5xl h-48 md:h-56 max-h-[36vh]"
      : variant === "player"
        ? "w-full max-w-sm aspect-[3/1]"
        : "w-36 aspect-[3/1]";

  const fallbackTextClass =
    variant === "projector"
      ? "text-6xl sm:text-8xl leading-tight tracking-wider"
      : variant === "player"
        ? "text-4xl leading-snug tracking-wider"
        : "text-xl leading-none tracking-normal";

  return (
    <motion.div
      key={songId}
      initial={
        isAdmin
          ? { scale: 0.9, opacity: 0 }
          : { scale: 0.65, y: 24, opacity: 0 }
      }
      animate={{ scale: 1, y: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 300, damping: 20 }}
      className={cn(
        "relative mx-auto flex items-center justify-center select-none",
        containerSizeClass,
        className
      )}
    >
      {/* Subtle festive particles around strip when REVEALED (projector & player) */}
      {!isAdmin && isRevealed && (
        <>
          {CELEBRATION_STARS.map((star, idx) => (
            <motion.span
              key={idx}
              aria-hidden="true"
              initial={{ scale: 0, opacity: 0 }}
              animate={{
                scale: [0.6, 1.35, 0.75],
                opacity: [0.35, 1, 0.4],
                rotate: [0, 22, -12, 0],
              }}
              transition={{
                duration: 1.9,
                delay: star.delay,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              style={{
                top: "top" in star ? star.top : undefined,
                bottom: "bottom" in star ? star.bottom : undefined,
                left: "left" in star ? star.left : undefined,
                right: "right" in star ? star.right : undefined,
              }}
              className={cn(
                "pointer-events-none absolute z-20",
                star.color,
                isPlayer ? "text-sm" : "text-2xl"
              )}
            >
              ✦
            </motion.span>
          ))}
        </>
      )}

      {/* Organic WhatsApp-style floating motion while active; celebratory pulse on REVEALED */}
      <motion.div
        animate={
          isAdmin
            ? { y: 0, rotate: 0, scale: 1 }
            : isRevealed
              ? { scale: [1, 1.07, 1], y: 0, rotate: 0 }
              : isActiveGuessing
                ? {
                    y: [0, -7, 0],
                    rotate: [-0.8, 0.8, -0.8],
                    scale: [1, 1.02, 1],
                  }
                : {
                    y: [0, -3, 0],
                    rotate: 0,
                    scale: 1,
                  }
        }
        transition={
          isAdmin
            ? { duration: 0.2 }
            : isRevealed
              ? { duration: 0.65, ease: [0.22, 1, 0.36, 1] }
              : isActiveGuessing
                ? { duration: 2.8, repeat: Infinity, ease: "easeInOut" }
                : { duration: 3.4, repeat: Infinity, ease: "easeInOut" }
        }
        className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-2xl"
      >
        {!imgFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={stickerUrl}
            alt={alt ?? `Pista canción #${songId}`}
            draggable={false}
            onError={() => setImgFailed(true)}
            className={cn(
              "h-full w-full object-contain",
              isAdmin
                ? "drop-shadow-[0_3px_6px_rgba(0,0,0,0.12)]"
                : "drop-shadow-[0_10px_20px_rgba(0,0,0,0.18)]"
            )}
          />
        ) : (
          <span className={fallbackTextClass}>{fallbackEmojis}</span>
        )}

        {/* Left-to-right light shimmer encouraging players to read the clue strip */}
        {!isAdmin && isActiveGuessing && (
          <motion.div
            aria-hidden="true"
            initial={{ x: "-130%" }}
            animate={{ x: "160%" }}
            transition={{
              duration: 2.8,
              repeat: Infinity,
              repeatDelay: 1.4,
              ease: "easeInOut",
            }}
            className="pointer-events-none absolute inset-y-0 left-0 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/45 to-transparent"
          />
        )}
      </motion.div>
    </motion.div>
  );
}
