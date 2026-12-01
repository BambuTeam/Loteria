"use client";

import Image from "next/image";
import { cn } from "@/lib/utils";
import type { LoteriaCard } from "@/types/game";

interface CardVisualProps {
  card: LoteriaCard;
  size?: "xs" | "sm" | "md" | "lg" | "projector";
  priority?: boolean;
  className?: string;
}

const dimensionMap: Record<
  NonNullable<CardVisualProps["size"]>,
  { px: number; box: string }
> = {
  xs: { px: 64, box: "h-8 w-8" },
  sm: { px: 96, box: "h-12 w-12" },
  md: { px: 160, box: "h-14 w-14 sm:h-16 sm:w-16" },
  lg: { px: 256, box: "h-24 w-24" },
  projector: { px: 384, box: "h-44 w-44 sm:h-52 sm:w-52" },
};

export function CardVisual({
  card,
  size = "md",
  priority = false,
  className,
}: CardVisualProps) {
  const { px, box } = dimensionMap[size];

  return (
    <div
      className={cn(
        "relative flex shrink-0 items-center justify-center select-none",
        box,
        className
      )}
    >
      <Image
        src={card.imagen}
        alt={card.nombre}
        width={px}
        height={px}
        sizes={`${px}px`}
        priority={priority}
        draggable={false}
        className="h-full w-full object-contain drop-shadow-sm"
      />
    </div>
  );
}
