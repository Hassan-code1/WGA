"use client";

import { useState } from "react";

interface BrandLogoProps {
  className?: string;
}

/**
 * Renders the primary wvmodule brand mark from public/logoWvmodule.svg with an
 * inline geometric waveguide-aperture SVG fallback in CST Steel-Blue and Crimson.
 */
export function BrandLogo({ className = "h-8 w-8" }: BrandLogoProps) {
  const [hasError, setHasError] = useState(false);

  if (hasError) {
    return (
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="wvmodule waveguide aperture logo"
        className={className}
      >
        <rect x="2" y="6" width="32" height="24" rx="3" fill="#0F4C75" stroke="#FFFFFF" strokeWidth="1.5" />
        <rect x="6" y="10" width="24" height="16" rx="1.5" fill="#FFFFFF" fillOpacity="0.12" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="1.2" />
        <path d="M9 18C12 12 15 12 18 18C21 24 24 24 27 18" stroke="#CC1F1F" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="18" cy="18" r="2" fill="#FFFFFF" />
      </svg>
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-white p-0.5 shadow-xs ring-1 ring-black/10 ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logoWvmodule.svg"
        alt="wvmodule logo"
        className="h-full w-full object-contain"
        onError={() => setHasError(true)}
      />
    </span>
  );
}
