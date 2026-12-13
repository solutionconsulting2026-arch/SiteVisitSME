import React from 'react';

interface StickyBarProps {
  children: React.ReactNode;
}

export function StickyBar({ children }: StickyBarProps) {
  return (
    <div className="sm:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-line bg-surface/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
      <div className="flex items-center gap-2.5">{children}</div>
    </div>
  );
}
