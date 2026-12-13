import React, { useEffect, useRef } from 'react';
import { drawSpecialtyPatchToContext, SpecialtyBadge } from '../game/desbravadores';

interface SpecialtyPatchIconProps {
  badge: SpecialtyBadge;
  className?: string;
  locked?: boolean;
}

export const SpecialtyPatchIcon: React.FC<SpecialtyPatchIconProps> = ({
  badge,
  className = 'h-11 w-14',
  locked = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.scale(2, 2);
    ctx.translate(36, 30);
    drawSpecialtyPatchToContext(ctx, badge);
    ctx.restore();
  }, [badge]);

  return (
    <canvas
      ref={canvasRef}
      width={144}
      height={120}
      aria-label={`Botton de especialidade ${badge.name}`}
      className={`${className} shrink-0 ${locked ? 'opacity-30 grayscale' : ''}`}
    />
  );
};
