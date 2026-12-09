'use client';

import React from 'react';

interface ShinyTextProps {
  text: string;
  className?: string;
}

export function ShinyText({ text, className = '' }: ShinyTextProps) {
  return (
    <span
      className={`inline-block bg-[linear-gradient(110deg,#9ca3af,45%,#ffffff,55%,#9ca3af)] bg-[length:220%_100%] bg-clip-text text-transparent animate-[shine_4s_linear_infinite] motion-reduce:animate-none ${className}`}
    >
      {text}
    </span>
  );
}
