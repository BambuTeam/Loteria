"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

interface AnimatedSongStickerProps {
  src: string;
  fallbackEmojis: string;
  isRevealed: boolean;
  alt?: string;
  size?: "projector" | "mobile" | "admin";
  className?: string;
}

/**
 * Reusable WhatsApp-style animated song sticker with:
 * - Elastic spring pop-in when the song changes
 * - Lively floating/tilting sticker loop while guessing
 * - Celebratory pulse on reveal
 * - Graceful automatic fallback to standard emojis via `onError`
 */
export function AnimatedSongSticker({
  src,
  fallbackEmojis,
  isRevealed,
  alt = "Pista de canción",
  size = "projector",
  className,
}: AnimatedSongStickerProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const isAdmin = size === "admin";
  const isMobile = size === "mobile";

  const imgSizeClass =
    size === "projector"
      ? "h-64 w-64 sm:h-80 sm:w-80 object-contain drop-shadow-md"
      : size === "mobile"
        ? "h-36 w-36 object-contain drop-shadow-sm"
        : "h-14 w-14 object-contain";

  const fallbackTextClass =
    size === "projector"
      ? "text-6xl sm:text-8xl leading-tight tracking-wider"
      : size === "mobile"
        ? "text-4xl leading-snug tracking-wider"
        : "text-2xl leading-none tracking-normal";

  return (
    <motion.div
      key={src}
      initial={
        isAdmin
          ? { scale: 0.85, opacity: 0 }
          : { scale: 0.4, rotate: -8, opacity: 0 }
      }
      animate={{ scale: 1, rotate: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 320, damping: 18 }}
      className={cn(
        "relative inline-flex items-center justify-center select-none",
        className
      )}
    >
      {/* Subtle animated sparkles around sticker on projector & mobile */}
      {!isAdmin && (
        <>
          <motion.span
            aria-hidden="true"
            animate={{
              scale: [0.7, 1.25, 0.7],
              opacity: [0.35, 0.95, 0.35],
              rotate: [0, 20, 0],
            }}
            transition={{
              duration: 2.2,
              repeat: Infinity,
              ease: "easeInOut",
            }}
            className={cn(
              "pointer-events-none absolute -top-2 -right-3 text-[#D4AF37]",
              isMobile ? "text-sm" : "text-2xl"
            )}
          >
            ✦
          </motion.span>
          <motion.span
            aria-hidden="true"
            animate={{
              scale: [0.65, 1.15, 0.65],
              opacity: [0.25, 0.85, 0.25],
              rotate: [0, -18, 0],
            }}
            transition={{
              duration: 2.6,
              delay: 0.5,
              repeat: Infinity,
              ease: "easeInOut",
            }}
            className={cn(
              "pointer-events-none absolute -bottom-1 -left-3 text-[#1D4ED8]/70",
              isMobile ? "text-xs" : "text-xl"
            )}
          >
            ✦
          </motion.span>
          {!isMobile && (
            <motion.span
              aria-hidden="true"
              animate={{
                scale: [0.6, 1.2, 0.6],
                opacity: [0.2, 0.8, 0.2],
              }}
              transition={{
                duration: 2.4,
                delay: 1,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              className="pointer-events-none absolute top-4 -left-6 text-lg text-[#C8102E]/65"
            >
              ✦
            </motion.span>
          )}
        </>
      )}

      {/* Continuous WhatsApp-style sticker motion while guessing, celebratory pulse on reveal */}
      <motion.div
        animate={
          isAdmin
            ? { scale: 1, y: 0, rotate: 0 }
            : isRevealed
              ? { scale: [1, 1.12, 1], y: 0, rotate: 0 }
              : {
                  y: [0, -8, 0],
                  rotate: [-1.5, 1.5, -1.5],
                  scale: [1, 1.03, 1],
                }
        }
        transition={
          isAdmin
            ? { duration: 0.2 }
            : isRevealed
              ? { duration: 0.65, ease: [0.22, 1, 0.36, 1] }
              : { repeat: Infinity, duration: 2.6, ease: "easeInOut" }
        }
        className="flex items-center justify-center"
      >
        {!imgFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={alt}
            draggable={false}
            onError={() => setImgFailed(true)}
            className={imgSizeClass}
          />
        ) : (
          <span className={fallbackTextClass}>{fallbackEmojis}</span>
        )}
      </motion.div>
    </motion.div>
  );
}
