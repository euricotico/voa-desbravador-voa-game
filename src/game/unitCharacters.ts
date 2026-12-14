import { ClubUnitName } from './clubUnits';
import { DuckState } from './types';

export interface UnitMascotMeta {
  mascotName: string;
  particleColors: string[];
  outline: string;
}

export const UNIT_MASCOT_META: Record<ClubUnitName, UnitMascotMeta> = {
  Leões: {
    mascotName: 'Leão Dourado',
    particleColors: ['#F59E0B', '#FEF08A', '#B45309', '#FFFFFF'],
    outline: '#451A03',
  },
  Linces: {
    mascotName: 'Lince Ágil',
    particleColors: ['#34D399', '#D6B48C', '#FEF9C3', '#FFFFFF'],
    outline: '#1F2937',
  },
  Leopardos: {
    mascotName: 'Leopardo Veloz',
    particleColors: ['#FBBF24', '#EA580C', '#FEF08A', '#FFFFFF'],
    outline: '#431407',
  },
  Harpias: {
    mascotName: 'Harpia Majestosa',
    particleColors: ['#38BDF8', '#F8FAFC', '#64748B', '#FFFFFF'],
    outline: '#0F172A',
  },
  Águias: {
    mascotName: 'Águia Real',
    particleColors: ['#FACC15', '#FFFFFF', '#92400E', '#60A5FA'],
    outline: '#3B1C06',
  },
  Panteras: {
    mascotName: 'Pantera Noturna',
    particleColors: ['#818CF8', '#FDE047', '#C084FC', '#FFFFFF'],
    outline: '#0F0D2E',
  },
  Diretoria: {
    mascotName: 'Coruja Real',
    particleColors: ['#FACC15', '#DC2626', '#FEF08A', '#FFFFFF'],
    outline: '#450A0A',
  },
  Desenvolvedor: {
    mascotName: 'Falcão Dev',
    particleColors: ['#FACC15', '#38BDF8', '#0F2131', '#FFFFFF'],
    outline: '#091521',
  },
};

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawScarfTail(
  ctx: CanvasRenderingContext2D,
  scarfWave: number,
  outline: string,
  isLeader = false
): void {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-4, 0);
  ctx.quadraticCurveTo(-18, -2 + scarfWave * 0.4, -30, 3 + scarfWave);
  ctx.lineTo(-22, 12 + scarfWave * 0.85);
  ctx.quadraticCurveTo(-12, 9 + scarfWave * 0.3, -2, 7);
  ctx.closePath();
  ctx.fillStyle = isLeader ? '#FEF08A' : '#FDE047';
  ctx.fill();
  ctx.strokeStyle = isLeader ? '#991B1B' : '#DC2626';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Miniature Pathfinder triangle emblem on tail
  ctx.fillStyle = isLeader ? '#991B1B' : '#DC2626';
  ctx.beginPath();
  ctx.moveTo(-21, 4.5 + scarfWave * 0.65);
  ctx.lineTo(-14.5, 4.5 + scarfWave * 0.5);
  ctx.lineTo(-17.8, 9.5 + scarfWave * 0.6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawScarfCollar(
  ctx: CanvasRenderingContext2D,
  outline: string,
  isLeader = false
): void {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-3, 0.5);
  ctx.quadraticCurveTo(7.5, 6.2, 17, -0.2);
  ctx.lineTo(15.8, 5.2);
  ctx.quadraticCurveTo(7.2, 11, -4, 5.2);
  ctx.closePath();
  ctx.fillStyle = isLeader ? '#FEF08A' : '#FDE047';
  ctx.fill();
  ctx.strokeStyle = isLeader ? '#991B1B' : '#DC2626';
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Prendedor
  drawRoundedRectPath(ctx, 8.2, 2.2, 6.2, 5.6, 1.8);
  ctx.fillStyle = isLeader ? '#991B1B' : '#DC2626';
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = '#FDE047';
  ctx.beginPath();
  ctx.moveTo(9.8, 3.6);
  ctx.lineTo(12.8, 3.6);
  ctx.lineTo(11.3, 6.6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawExpressiveEye(
  ctx: CanvasRenderingContext2D,
  ex: number,
  ey: number,
  duck: DuckState,
  outline: string,
  irisColor = '#FFFFFF',
  pupilColor = '#1C1917',
  eyeRadius = 4.6
): void {
  if (duck.isDead) {
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ex, ey, eyeRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(ex - 2.3, ey - 2.3);
    ctx.lineTo(ex + 2.3, ey + 2.3);
    ctx.moveTo(ex + 2.3, ey - 2.3);
    ctx.lineTo(ex - 2.3, ey + 2.3);
    ctx.stroke();
  } else if (duck.isBlinking) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(ex, ey + 0.8, eyeRadius * 0.72, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
  } else {
    ctx.fillStyle = irisColor;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ex, ey, eyeRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const lookY = Math.max(-1.1, Math.min(1.3, duck.vy * 0.003));
    ctx.fillStyle = pupilColor;
    ctx.beginPath();
    ctx.arc(ex + 1.2, ey + lookY, eyeRadius * 0.54, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(ex + 2.0, ey + lookY - 1.1, 1.05, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRaptorBeak(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  mouthOpen: number,
  topColor: string,
  bottomColor: string,
  outline: string
): void {
  ctx.save();
  ctx.translate(x, y);

  // Lower beak
  ctx.save();
  ctx.rotate(mouthOpen);
  ctx.fillStyle = bottomColor;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-1, 0.5);
  ctx.quadraticCurveTo(6, 1.2, 7.5, 3.6);
  ctx.quadraticCurveTo(2.5, 4.5, -1, 3.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Hooked upper raptor beak
  ctx.save();
  ctx.rotate(-mouthOpen * 0.55);
  ctx.fillStyle = topColor;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-2, -4.5);
  ctx.quadraticCurveTo(8, -5.2, 11.8, -0.5);
  ctx.quadraticCurveTo(12.2, 3.4, 8.8, 4.4);
  ctx.quadraticCurveTo(8.2, 1.4, 4.8, 1.2);
  ctx.lineTo(-2, 1.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Beak shine
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath();
  ctx.ellipse(3.6, -2.4, 2.7, 1.0, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

function drawFelineMuzzle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  muzzleColor: string,
  noseColor: string,
  outline: string,
  whiskerColor = outline
): void {
  ctx.save();
  ctx.translate(x, y);

  // Soft protruding muzzle
  ctx.fillStyle = muzzleColor;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(2.5, 1.2, 6.4, 4.6, 0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Triangle cat nose
  ctx.fillStyle = noseColor;
  ctx.beginPath();
  ctx.moveTo(5.6, -1.8);
  ctx.lineTo(9.4, -0.8);
  ctx.lineTo(6.8, 1.3);
  ctx.closePath();
  ctx.fill();

  // Smile line
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(6.8, 1.2);
  ctx.quadraticCurveTo(5.5, 3.6, 2.5, 3.0);
  ctx.stroke();

  // Crisp whiskers
  ctx.strokeStyle = whiskerColor;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(3.5, 0.4);
  ctx.lineTo(-2.5, -0.8);
  ctx.moveTo(3.5, 2.0);
  ctx.lineTo(-2.2, 2.6);
  ctx.stroke();

  ctx.restore();
}

function drawWing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  flapProgress: number,
  time: number,
  fill: string,
  detail: string,
  outline: string,
  rx = 11.2,
  ry = 6.2
): void {
  ctx.save();
  ctx.translate(x, y);
  const wingAngle = -0.15 - flapProgress * 1.18 + Math.sin(time * 9.2) * 0.08;
  ctx.rotate(wingAngle);
  ctx.fillStyle = fill;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.3;
  ctx.beginPath();
  ctx.ellipse(-3.2, 2, rx, ry, -0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Feather lines
  ctx.strokeStyle = detail;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-8.5, 1.5);
  ctx.lineTo(-1.5, 3.4);
  ctx.moveTo(-6.2, -1.2);
  ctx.lineTo(0.2, 0.6);
  ctx.stroke();
  ctx.restore();
}

function drawBirdFeet(
  ctx: CanvasRenderingContext2D,
  flapProgress: number,
  color: string,
  outline: string
): void {
  ctx.save();
  ctx.translate(-7, 13.5);
  ctx.rotate(0.22 + flapProgress * 0.45);
  ctx.fillStyle = color;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-7.5, 4.2);
  ctx.lineTo(-4.5, 6.2);
  ctx.lineTo(-7.2, 8.8);
  ctx.lineTo(1.8, 5.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawFelinePawsAndTail(
  ctx: CanvasRenderingContext2D,
  flapProgress: number,
  time: number,
  bodyColor: string,
  tipColor: string,
  outline: string,
  longTail = true
): void {
  // Tail
  const tailWag = Math.sin(time * 10) * 3;
  ctx.save();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 6.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-16, 6);
  if (longTail) {
    ctx.quadraticCurveTo(-26, 2 + tailWag * 0.5, -29, -5 + tailWag);
  } else {
    ctx.quadraticCurveTo(-23, 3 + tailWag * 0.4, -24, -2 + tailWag * 0.6);
  }
  ctx.stroke();

  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  // Tail tuft / tip
  ctx.fillStyle = tipColor;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  if (longTail) {
    ctx.ellipse(-29.5, -6 + tailWag, 4.2, 2.8, -0.5, 0, Math.PI * 2);
  } else {
    ctx.arc(-24.2, -2.2 + tailWag * 0.6, 2.6, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Hind paw
  ctx.save();
  ctx.translate(-8, 13.5);
  ctx.rotate(0.18 + flapProgress * 0.4);
  ctx.fillStyle = bodyColor;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(-3, 2.5, 5.5, 3.2, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawFelineBody(
  ctx: CanvasRenderingContext2D,
  bodyColor: string,
  bellyColor: string,
  outline: string
): void {
  ctx.fillStyle = bodyColor;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-16, 2);
  ctx.quadraticCurveTo(-22, -2, -19, 8);
  ctx.quadraticCurveTo(-16, 17, -1, 17);
  ctx.quadraticCurveTo(15, 17, 15, 5);
  ctx.quadraticCurveTo(15, -4, 0, -4.5);
  ctx.quadraticCurveTo(-11, -4.5, -16, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = bellyColor;
  ctx.beginPath();
  ctx.ellipse(1.5, 10.2, 10, 5.2, -0.05, 0, Math.PI * 2);
  ctx.fill();
}

function drawLionCharacter(
  ctx: CanvasRenderingContext2D,
  duck: DuckState,
  time: number,
  flapProgress: number,
  scarfWave: number,
  outline: string
): void {
  drawScarfTail(ctx, scarfWave, outline);
  drawFelinePawsAndTail(ctx, flapProgress, time, '#F59E0B', '#92400E', outline, true);
  drawFelineBody(ctx, '#F59E0B', '#FEF3C7', outline);

  // Fluffy scalloped royal mane behind head
  ctx.save();
  ctx.translate(7.5, -7.8);
  ctx.fillStyle = '#B45309';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.3;
  ctx.beginPath();
  const petals = 10;
  for (let i = 0; i < petals; i++) {
    const a1 = (i / petals) * Math.PI * 2;
    const aMid = ((i + 0.5) / petals) * Math.PI * 2;
    const a2 = ((i + 1) / petals) * Math.PI * 2;
    const rIn = 12.6;
    const rOut = 16.8;
    const x1 = Math.cos(a1) * rIn;
    const y1 = Math.sin(a1) * rIn;
    const xm = Math.cos(aMid) * rOut;
    const ym = Math.sin(aMid) * rOut;
    const x2 = Math.cos(a2) * rIn;
    const y2 = Math.sin(a2) * rIn;
    if (i === 0) ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(xm, ym, x2, y2);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Rounded ears tucked into mane
  ctx.fillStyle = '#F59E0B';
  ctx.beginPath();
  ctx.arc(-6, -10.5, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FDE68A';
  ctx.beginPath();
  ctx.arc(-5.6, -10.3, 2.0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Head
  ctx.fillStyle = '#FBBF24';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(8.5, -8, 10.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  drawScarfCollar(ctx, outline);
  drawWing(ctx, -3, 7, flapProgress, time, '#FCD34D', '#B45309', outline, 10.6, 5.8);
  drawFelineMuzzle(ctx, 16, -6.5, '#FEF3C7', '#78350F', outline);
  drawExpressiveEye(ctx, 12.2, -10.6, duck, outline, '#FFFFFF', '#1C1917', 4.4);
}

function drawLynxCharacter(
  ctx: CanvasRenderingContext2D,
  duck: DuckState,
  time: number,
  flapProgress: number,
  scarfWave: number,
  outline: string
): void {
  drawScarfTail(ctx, scarfWave, outline);
  drawFelinePawsAndTail(ctx, flapProgress, time, '#D6B48C', '#1F2937', outline, false);
  drawFelineBody(ctx, '#D6B48C', '#F7EFE5', outline);

  // Subtle lynx back spots
  ctx.fillStyle = 'rgba(120, 90, 60, 0.35)';
  ctx.beginPath();
  ctx.arc(-8, 4, 2.2, 0, Math.PI * 2);
  ctx.arc(-2, 1.5, 1.9, 0, Math.PI * 2);
  ctx.fill();

  // Pointed Lynx Ears with iconic dark tufts!
  ctx.save();
  ctx.fillStyle = '#D6B48C';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.2;
  // Back ear
  ctx.beginPath();
  ctx.moveTo(0, -15);
  ctx.lineTo(-2.5, -24.5);
  ctx.lineTo(6.5, -17.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Dark tuft on back ear
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-2.5, -24.5);
  ctx.lineTo(-4.2, -28.5);
  ctx.stroke();

  // Front ear
  ctx.fillStyle = '#D6B48C';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(7.5, -16.5);
  ctx.lineTo(10.5, -25.8);
  ctx.lineTo(15, -15.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FBCFE8';
  ctx.beginPath();
  ctx.moveTo(9.4, -17.2);
  ctx.lineTo(10.8, -22.2);
  ctx.lineTo(13.2, -16.8);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(10.5, -25.8);
  ctx.lineTo(11.4, -29.8);
  ctx.stroke();
  ctx.restore();

  // Head + fluffy lynx cheek ruff
  ctx.fillStyle = '#DFC09C';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(8.2, -8.2, 11.0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Fluffy cheek tuft
  ctx.fillStyle = '#F7EFE5';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(2, -5.5);
  ctx.lineTo(-3.5, -2.5);
  ctx.lineTo(1.5, -1.5);
  ctx.lineTo(-1.2, 1.5);
  ctx.lineTo(6.5, -1.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  drawScarfCollar(ctx, outline);
  drawWing(ctx, -3, 7, flapProgress, time, '#6EE7B7', '#047857', outline, 10.8, 5.8);
  drawFelineMuzzle(ctx, 16, -6.5, '#F7EFE5', '#374151', outline);
  drawExpressiveEye(ctx, 12.0, -10.8, duck, outline, '#D1FAE5', '#064E3B', 4.5);
}

function drawLeopardCharacter(
  ctx: CanvasRenderingContext2D,
  duck: DuckState,
  time: number,
  flapProgress: number,
  scarfWave: number,
  outline: string
): void {
  drawScarfTail(ctx, scarfWave, outline);
  drawFelinePawsAndTail(ctx, flapProgress, time, '#F59E0B', '#431407', outline, true);
  drawFelineBody(ctx, '#FBBF24', '#FEF3C7', outline);

  // Leopard rosette spots on body
  const spots: [number, number, number][] = [
    [-11, 4.5, 2.5],
    [-4.5, 1.5, 2.3],
    [4.5, 4.2, 2.2],
    [-8, 10.5, 2.0],
  ];
  for (const [sx, sy, sr] of spots) {
    ctx.fillStyle = '#7C2D12';
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#D97706';
    ctx.beginPath();
    ctx.arc(sx, sy, sr * 0.48, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rounded feline ears
  ctx.fillStyle = '#F59E0B';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(1.5, -17, 4.2, 0, Math.PI * 2);
  ctx.arc(11.5, -17.5, 4.0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#431407';
  ctx.beginPath();
  ctx.arc(1.5, -17.6, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Head
  ctx.fillStyle = '#FBBF24';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(8.2, -8, 11.0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Forehead leopard spots
  ctx.fillStyle = '#7C2D12';
  ctx.beginPath();
  ctx.arc(5, -14.2, 1.8, 0, Math.PI * 2);
  ctx.arc(9.5, -15.5, 1.5, 0, Math.PI * 2);
  ctx.arc(2.5, -10.5, 1.7, 0, Math.PI * 2);
  ctx.fill();

  drawScarfCollar(ctx, outline);
  drawWing(ctx, -3, 7, flapProgress, time, '#F59E0B', '#7C2D12', outline, 10.8, 5.8);
  drawFelineMuzzle(ctx, 16, -6.5, '#FEF3C7', '#7C2D12', outline);
  drawExpressiveEye(ctx, 12.2, -10.6, duck, outline, '#FEF08A', '#1C1917', 4.5);
}

function drawHarpyCharacter(
  ctx: CanvasRenderingContext2D,
  duck: DuckState,
  time: number,
  flapProgress: number,
  scarfWave: number,
  outline: string
): void {
  drawScarfTail(ctx, scarfWave, outline);
  drawBirdFeet(ctx, flapProgress, '#F59E0B', outline);

  // Dark slate tail feathers
  ctx.fillStyle = '#334155';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-14, 4);
  ctx.lineTo(-26, 2);
  ctx.lineTo(-24, 9);
  ctx.lineTo(-14, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Harpy Eagle body (powerful charcoal back + white belly)
  ctx.fillStyle = '#334155';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-16, 2);
  ctx.quadraticCurveTo(-22, -3, -19, 7);
  ctx.quadraticCurveTo(-16, 17, -1, 17);
  ctx.quadraticCurveTo(15, 17, 15, 5);
  ctx.quadraticCurveTo(15, -5, 0, -5);
  ctx.quadraticCurveTo(-11, -5, -16, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.ellipse(2, 10.5, 10.5, 5.5, -0.05, 0, Math.PI * 2);
  ctx.fill();

  // Iconic Harpy double-plume crown crest!
  ctx.fillStyle = '#475569';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(0, -14.5);
  ctx.lineTo(-5.5, -24.5);
  ctx.lineTo(4.2, -18.5);
  ctx.lineTo(5.8, -26.5);
  ctx.lineTo(11.8, -17.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Silver-white Harpy head
  ctx.fillStyle = '#E2E8F0';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(8, -8, 11.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Dark harpy mask band around eye
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.ellipse(10.2, -10.5, 6.2, 3.8, -0.1, 0, Math.PI * 2);
  ctx.fill();

  drawScarfCollar(ctx, outline);
  drawWing(ctx, -3, 6.8, flapProgress, time, '#1E293B', '#94A3B8', outline, 12.2, 6.4);

  const mouthOpen = duck.flapTimer > 0.07 && !duck.isDead ? 0.22 : 0;
  drawRaptorBeak(ctx, 17.5, -7.2, mouthOpen, '#475569', '#1E293B', outline);
  drawExpressiveEye(ctx, 11.8, -10.6, duck, outline, '#BAE6FD', '#0F172A', 4.5);
}

function drawEagleCharacter(
  ctx: CanvasRenderingContext2D,
  duck: DuckState,
  time: number,
  flapProgress: number,
  scarfWave: number,
  outline: string
): void {
  drawScarfTail(ctx, scarfWave, outline);
  drawBirdFeet(ctx, flapProgress, '#F59E0B', outline);

  // White eagle tail fan
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-14, 4);
  ctx.lineTo(-27, 1);
  ctx.lineTo(-25, 10);
  ctx.lineTo(-14, 11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Noble brown eagle body
  ctx.fillStyle = '#78350F';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-16, 2);
  ctx.quadraticCurveTo(-22, -3, -19, 7);
  ctx.quadraticCurveTo(-16, 17, -1, 17);
  ctx.quadraticCurveTo(15, 17, 15, 5);
  ctx.quadraticCurveTo(15, -5, 0, -5);
  ctx.quadraticCurveTo(-11, -5, -16, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#B45309';
  ctx.beginPath();
  ctx.ellipse(2, 10.5, 9.8, 5.0, -0.05, 0, Math.PI * 2);
  ctx.fill();

  // Swept white head tuft
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, -15);
  ctx.quadraticCurveTo(3.5, -23.5, 9, -18.5);
  ctx.quadraticCurveTo(12, -21, 13, -16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Snow-white eagle head
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(8, -8, 11.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  drawScarfCollar(ctx, outline);
  drawWing(ctx, -3, 6.8, flapProgress, time, '#92400E', '#FDE68A', outline, 12.4, 6.4);

  const mouthOpen = duck.flapTimer > 0.07 && !duck.isDead ? 0.22 : 0;
  drawRaptorBeak(ctx, 17.5, -7.2, mouthOpen, '#FACC15', '#EA580C', outline);
  drawExpressiveEye(ctx, 11.8, -10.5, duck, outline, '#FEF08A', '#1C1917', 4.6);

  // Determined eagle brow
  if (!duck.isDead && !duck.isBlinking) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(7.4, -14.8);
    ctx.lineTo(15.6, -13.2);
    ctx.stroke();
  }
}

function drawPantherCharacter(
  ctx: CanvasRenderingContext2D,
  duck: DuckState,
  time: number,
  flapProgress: number,
  scarfWave: number,
  outline: string
): void {
  drawScarfTail(ctx, scarfWave, outline);
  drawFelinePawsAndTail(ctx, flapProgress, time, '#1E1B4B', '#4338CA', outline, true);
  drawFelineBody(ctx, '#1E1B4B', '#312E81', outline);

  // Subtle moonlight sheen so Panther stays super crisp on dark night stages!
  ctx.strokeStyle = '#818CF8';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(1, 0, 13, Math.PI * 1.15, Math.PI * 1.75);
  ctx.stroke();

  // Sleek pointed panther ears
  ctx.fillStyle = '#1E1B4B';
  ctx.strokeStyle = '#818CF8';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -15);
  ctx.lineTo(-1, -23.5);
  ctx.lineTo(7, -17);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(8, -16.5);
  ctx.lineTo(11.5, -24.2);
  ctx.lineTo(15.5, -15.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Head with crisp rim contrast
  ctx.fillStyle = '#1E1B4B';
  ctx.strokeStyle = '#6366F1';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(8.2, -8, 11.0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  drawScarfCollar(ctx, outline);
  drawWing(ctx, -3, 7, flapProgress, time, '#312E81', '#A5B4FC', '#0F0D2E', 11.2, 5.8);
  drawFelineMuzzle(ctx, 16, -6.5, '#312E81', '#A5B4FC', '#0F0D2E', '#C7D2FE');
  // Luminous golden panther eye
  drawExpressiveEye(ctx, 12.2, -10.6, duck, '#0F0D2E', '#FDE047', '#0F172A', 4.6);
}

function drawDiretoriaCharacter(
  ctx: CanvasRenderingContext2D,
  duck: DuckState,
  time: number,
  flapProgress: number,
  scarfWave: number,
  outline: string
): void {
  drawScarfTail(ctx, scarfWave, outline, true);
  drawBirdFeet(ctx, flapProgress, '#FACC15', outline);

  // Royal Owl body (deep crimson coat + warm cream feather chest)
  ctx.fillStyle = '#991B1B';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-16, 2);
  ctx.quadraticCurveTo(-22, -3, -19, 8);
  ctx.quadraticCurveTo(-16, 17, -1, 17);
  ctx.quadraticCurveTo(15, 17, 15, 5);
  ctx.quadraticCurveTo(15, -5, 0, -5);
  ctx.quadraticCurveTo(-11, -5, -16, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FEF3C7';
  ctx.beginPath();
  ctx.ellipse(2.5, 10.2, 10.2, 5.6, -0.05, 0, Math.PI * 2);
  ctx.fill();

  // Owl head
  ctx.fillStyle = '#B91C1C';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(8, -8, 11.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Soft cream owl facial disc
  ctx.fillStyle = '#FFFBEB';
  ctx.beginPath();
  ctx.ellipse(11.4, -8.5, 7.6, 7.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Gleaming Golden Royal Crown ("Escolta Real - Diretoria")!
  ctx.save();
  ctx.translate(7.5, -18.5);
  ctx.rotate(-0.08);
  ctx.fillStyle = '#FACC15';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-7.5, 1.5);
  ctx.lineTo(-8.5, -7);
  ctx.lineTo(-3.2, -2.8);
  ctx.lineTo(0, -9.2);
  ctx.lineTo(3.2, -2.8);
  ctx.lineTo(8.5, -7);
  ctx.lineTo(7.5, 1.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Ruby jewel in crown center
  ctx.fillStyle = '#DC2626';
  ctx.beginPath();
  ctx.arc(0, -1.8, 1.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawScarfCollar(ctx, outline, true);
  drawWing(ctx, -3, 6.8, flapProgress, time, '#DC2626', '#FDE047', outline, 11.6, 6.2);

  // Cute golden owl beak
  const mouthOpen = duck.flapTimer > 0.07 && !duck.isDead ? 0.18 : 0;
  drawRaptorBeak(ctx, 16.5, -7.2, mouthOpen, '#FACC15', '#D97706', outline);
  drawExpressiveEye(ctx, 12.2, -10.2, duck, outline, '#FFFFFF', '#1C1917', 4.9);
}

function drawDeveloperCharacter(
  ctx: CanvasRenderingContext2D,
  duck: DuckState,
  time: number,
  flapProgress: number,
  scarfWave: number,
  outline: string
): void {
  drawScarfTail(ctx, scarfWave, outline, true);
  drawBirdFeet(ctx, flapProgress, '#FACC15', outline);

  // Swept Escolta Real gold-and-navy falcon tail feathers
  ctx.fillStyle = '#FACC15';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(-14, 4);
  ctx.lineTo(-27.5, 0.5);
  ctx.lineTo(-24, 9.5);
  ctx.lineTo(-14, 10.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Deep royal navy armored falcon body
  ctx.fillStyle = '#0F2131';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-16, 2);
  ctx.quadraticCurveTo(-22, -3, -19, 7);
  ctx.quadraticCurveTo(-16, 17, -1, 17);
  ctx.quadraticCurveTo(15, 17, 15, 5);
  ctx.quadraticCurveTo(15, -5, 0, -5);
  ctx.quadraticCurveTo(-11, -5, -16, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Gleaming golden Escolta Real chest plate + cyan core accent
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.ellipse(2.5, 10.4, 10.0, 5.2, -0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#38BDF8';
  ctx.beginPath();
  ctx.moveTo(4.5, 7.6);
  ctx.lineTo(8.5, 10.2);
  ctx.lineTo(4.5, 12.8);
  ctx.lineTo(0.5, 10.2);
  ctx.closePath();
  ctx.fill();

  // Swept golden crest plume on crown
  ctx.fillStyle = '#FACC15';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(-0.5, -14.5);
  ctx.lineTo(-6.2, -23.5);
  ctx.lineTo(4.8, -19.2);
  ctx.lineTo(9.2, -25.2);
  ctx.lineTo(13.2, -16.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sleek dark-navy falcon head with gold rim highlight
  ctx.fillStyle = '#16324A';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(8, -8, 11.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Subtle glowing cyan tech headset band behind visor
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(8, -8, 9.6, Math.PI * 1.15, Math.PI * 1.82);
  ctx.stroke();

  drawScarfCollar(ctx, outline, true);
  drawWing(ctx, -3, 6.8, flapProgress, time, '#1E3A5F', '#38BDF8', outline, 12.5, 6.4);

  // Gleaming golden falcon beak
  const mouthOpen = duck.flapTimer > 0.07 && !duck.isDead ? 0.2 : 0;
  drawRaptorBeak(ctx, 17.5, -7.2, mouthOpen, '#FACC15', '#CA8A04', outline);

  // Luminous cyan cyber-visor + expressive eye
  if (!duck.isDead) {
    ctx.save();
    drawRoundedRectPath(ctx, 7.2, -14.6, 10.8, 7.4, 3.2);
    ctx.fillStyle = 'rgba(14, 165, 233, 0.28)';
    ctx.fill();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }
  drawExpressiveEye(ctx, 12.0, -10.6, duck, outline, '#E0F2FE', '#0F172A', 4.4);
}

/**
 * Renders the animated unit mascot wearing the Pathfinder neckerchief.
 * Used both live in the main game canvas and in crisp avatar previews.
 */
export function drawUnitCharacter(
  ctx: CanvasRenderingContext2D,
  unit: ClubUnitName,
  duck: DuckState,
  time: number,
  desbravadorBoost: boolean,
  isTitleMenu = false,
  titleIntroProgress = 1
): void {
  ctx.save();
  ctx.translate(duck.x, duck.y);

  let menuScale = 1;
  if (isTitleMenu) {
    const t = Math.max(0, Math.min(1, titleIntroProgress));
    const fadeAlpha = 1 - Math.pow(1 - t, 2.2);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    const backEase = 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    const introScale = 0.72 + 0.28 * backEase;
    const pulseWave = Math.sin(time * 3.4);
    const breathPulse = 1 + pulseWave * 0.048 * t;
    menuScale = introScale * breathPulse;

    ctx.globalAlpha = fadeAlpha;

    const haloRadius = 31 + (pulseWave * 0.5 + 0.5) * 7;
    const haloAlpha = (0.18 + (pulseWave * 0.5 + 0.5) * 0.12) * fadeAlpha;
    ctx.fillStyle = `rgba(254, 240, 138, ${haloAlpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(0, 1, haloRadius, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.rotate(duck.rotation);
  ctx.scale(duck.squashX * menuScale, duck.squashY * menuScale);

  const meta = UNIT_MASCOT_META[unit] || UNIT_MASCOT_META['Águias'];
  const flapProgress = duck.flapTimer > 0 ? Math.sin((duck.flapTimer / 0.24) * Math.PI) : 0;
  const scarfWave = Math.sin(time * 13) * 3.2;

  if (desbravadorBoost && !duck.isDead) {
    ctx.fillStyle = 'rgba(250, 204, 21, 0.24)';
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.fill();
  }

  switch (unit) {
    case 'Leões':
      drawLionCharacter(ctx, duck, time, flapProgress, scarfWave, meta.outline);
      break;
    case 'Linces':
      drawLynxCharacter(ctx, duck, time, flapProgress, scarfWave, meta.outline);
      break;
    case 'Leopardos':
      drawLeopardCharacter(ctx, duck, time, flapProgress, scarfWave, meta.outline);
      break;
    case 'Harpias':
      drawHarpyCharacter(ctx, duck, time, flapProgress, scarfWave, meta.outline);
      break;
    case 'Panteras':
      drawPantherCharacter(ctx, duck, time, flapProgress, scarfWave, meta.outline);
      break;
    case 'Diretoria':
      drawDiretoriaCharacter(ctx, duck, time, flapProgress, scarfWave, meta.outline);
      break;
    case 'Desenvolvedor':
      drawDeveloperCharacter(ctx, duck, time, flapProgress, scarfWave, meta.outline);
      break;
    case 'Águias':
    default:
      drawEagleCharacter(ctx, duck, time, flapProgress, scarfWave, meta.outline);
      break;
  }

  ctx.restore();
}
