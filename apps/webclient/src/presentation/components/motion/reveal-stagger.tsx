"use client";

import type { ReactNode } from "react";
import { Children, isValidElement, useEffect, useRef, useState } from "react";
import { cn } from "@/presentation/lib/cn";

export type RevealStaggerProps = {
  children: ReactNode;
  className?: string;
  itemClassName?: string;
  staggerMs?: number;
};

/**
 * Sama seperti `<Reveal>`, tapi anak-anaknya muncul berurutan dengan jeda —
 * bagian 1.6 issue.md.
 */
/** `Children.toArray` sudah memberi key stabil pada elemen; teks/angka memakai nilainya sendiri. */
function keyOf(child: ReactNode): string {
  return isValidElement(child) ? String(child.key) : String(child);
}

export function RevealStagger({
  children,
  className,
  itemClassName,
  staggerMs = 100,
}: RevealStaggerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    // threshold rendah + rootMargin negatif di bawah supaya grid tinggi
    // (banyak baris) tetap terpicu begitu mulai masuk viewport, bukan
    // menunggu 20% dari TINGGI TOTAL grid itu sendiri terlihat.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0, rootMargin: "0px 0px -10% 0px" },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={className}>
      {Children.toArray(children).map((child, index) => (
        <div
          key={keyOf(child)}
          className={cn("opacity-0", visible && "animate-reveal-up", itemClassName)}
          style={visible ? { animationDelay: `${index * staggerMs}ms` } : undefined}
        >
          {child}
        </div>
      ))}
    </div>
  );
}
