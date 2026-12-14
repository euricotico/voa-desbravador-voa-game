import React, { useEffect, useRef } from 'react';
import { ClubUnitName, getClubUnitInfo } from '../game/clubUnits';
import { drawUnitCharacter } from '../game/unitCharacters';
import { DuckState } from '../game/types';

interface UnitMascotAvatarProps {
  unit: ClubUnitName;
  size?: number;
  className?: string;
}

const PREVIEW_DUCK: DuckState = {
  x: 0,
  y: 0,
  vy: 0,
  rotation: -0.05,
  flapTimer: 0.14,
  squashX: 1,
  squashY: 1,
  blinkTimer: 2,
  isBlinking: false,
  isDead: false,
};

export const UnitMascotAvatar: React.FC<UnitMascotAvatarProps> = React.memo(
  ({ unit, size = 40, className = '' }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const unitInfo = getClubUnitInfo(unit);

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.scale(dpr, dpr);
      const drawScale = size / 66;
      ctx.translate(size * 0.52, size * 0.56);
      ctx.scale(drawScale, drawScale);
      drawUnitCharacter(ctx, unit, PREVIEW_DUCK, 0.3, false, false, 1);
      ctx.restore();
    }, [size, unit]);

    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 ${className}`}
        style={{
          width: size,
          height: size,
          backgroundColor: unitInfo.bgColor,
          borderColor: unitInfo.borderColor,
        }}
        aria-hidden="true"
      >
        <canvas
          ref={canvasRef}
          style={{ width: size, height: size }}
          className="block"
        />
      </span>
    );
  }
);

UnitMascotAvatar.displayName = 'UnitMascotAvatar';
