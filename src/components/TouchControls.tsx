import React, { useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';

interface TouchControlsProps {
  onMove: (x: number, y: number) => void;
  onJump: () => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({ onMove, onJump }) => {
  const padRef = useRef<HTMLDivElement>(null);
  const [knobPos, setKnobPos] = useState({ x: 0, y: 0 });
  const activePointerId = useRef<number | null>(null);

  const maxRadius = 40;

  const updateStick = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnobPos({ x: dx, y: dy });
    onMove(dx / maxRadius, dy / maxRadius);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerId.current = e.pointerId;
    updateStick(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    activePointerId.current = null;
    setKnobPos({ x: 0, y: 0 });
    onMove(0, 0);
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-20 flex items-end justify-between px-5 sm:px-8">
      {/* Virtual Joystick */}
      <div
        ref={padRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        aria-label="Joystick Gerak"
        className="pointer-events-auto touch-control relative flex h-32 w-32 items-center justify-center rounded-full border-2 border-white/70 bg-slate-900/45 shadow-lg"
      >
        <div className="h-20 w-20 rounded-full border border-white/25" />
        <div
          style={{ transform: `translate(${knobPos.x}px, ${knobPos.y}px)` }}
          className="absolute h-14 w-14 rounded-full border-2 border-white bg-amber-400 shadow-md transition-transform duration-75"
        />
      </div>

      {/* Jump Button */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.stopPropagation();
          onJump();
        }}
        aria-label="Lompat"
        className="pointer-events-auto touch-control flex h-20 w-20 flex-col items-center justify-center gap-0.5 rounded-full border-2 border-white bg-emerald-500 text-white shadow-lg active:scale-95 active:bg-emerald-600"
      >
        <ArrowUp className="h-7 w-7 stroke-[2.75]" />
        <span className="font-display text-xs font-bold tracking-wide">LOMPAT</span>
      </button>
    </div>
  );
};
