export interface DesbravadorIdeal {
  id: 'voto' | 'alvo' | 'objetivo';
  title: string;
  text: string;
  durationMs: number;
}

export const DESBRAVADOR_LEMA = 'O amor de Cristo me motiva';

export const DESBRAVADOR_IDEAIS: DesbravadorIdeal[] = [
  {
    id: 'voto',
    title: 'Voto do Desbravador',
    text: 'Pela graça de Deus, serei puro, bondoso e leal. Guardarei a lei do desbravador. Serei servo de Deus e amigo de todos.',
    durationMs: 8000,
  },
  {
    id: 'alvo',
    title: 'Alvo do Desbravador',
    text: 'A mensagem do advento a todo o mundo em minha geração',
    durationMs: 6500,
  },
  {
    id: 'objetivo',
    title: 'Objetivo do Desbravador',
    text: 'Salvar do pecado e guiar no serviço',
    durationMs: 6500,
  },
];

export type SpecialtyId =
  | 'acampamento'
  | 'astronomia'
  | 'primeiros_socorros'
  | 'natacao'
  | 'nos_amarras'
  | 'fogueira'
  | 'ciclismo'
  | 'musica';

export interface SpecialtyBadge {
  id: SpecialtyId;
  name: string;
  area: string;
  caption: string;
  bgColor: string;
  borderColor: string;
  accentColor: string;
}

export const SPECIALTY_BADGES: SpecialtyBadge[] = [
  {
    id: 'acampamento',
    name: 'Acampamento',
    area: 'Atividades Recreativas',
    caption: 'Sempre pronto para montar barraca e explorar a natureza!',
    bgColor: '#DCFCE7',
    borderColor: '#15803D',
    accentColor: '#F59E0B',
  },
  {
    id: 'astronomia',
    name: 'Astronomia',
    area: 'Estudo da Natureza',
    caption: 'Contemplando as estrelas e as maravilhas da criação!',
    bgColor: '#E0E7FF',
    borderColor: '#1E3A8A',
    accentColor: '#FACC15',
  },
  {
    id: 'primeiros_socorros',
    name: 'Primeiros Socorros',
    area: 'Saúde e Ciência',
    caption: 'Preparado para cuidar, socorrer e ajudar o próximo!',
    bgColor: '#FEE2E2',
    borderColor: '#DC2626',
    accentColor: '#DC2626',
  },
  {
    id: 'natacao',
    name: 'Natação',
    area: 'Atividades Recreativas',
    caption: 'Nadando com segurança e coragem em qualquer lago!',
    bgColor: '#CFFAFE',
    borderColor: '#0E7490',
    accentColor: '#0284C7',
  },
  {
    id: 'nos_amarras',
    name: 'Nós e Amarras',
    area: 'Atividades Recreativas',
    caption: 'Firme nos nós, nas amarras e na amizade do clube!',
    bgColor: '#FEF3C7',
    borderColor: '#B45309',
    accentColor: '#92400E',
  },
  {
    id: 'fogueira',
    name: 'Fogueiras e Cozinha',
    area: 'Atividades Recreativas',
    caption: 'Calor, comunhão e boas histórias ao redor do fogo!',
    bgColor: '#FFEDD5',
    borderColor: '#C2410C',
    accentColor: '#EA580C',
  },
  {
    id: 'ciclismo',
    name: 'Ciclismo',
    area: 'Atividades Recreativas',
    caption: 'Pedalando com equilíbrio, saúde e disposição!',
    bgColor: '#D1FAE5',
    borderColor: '#047857',
    accentColor: '#0F172A',
  },
  {
    id: 'musica',
    name: 'Música',
    area: 'Artes e Habilidades',
    caption: 'Louvando com alegria em cada passo da jornada!',
    bgColor: '#F3E8FF',
    borderColor: '#6D28D9',
    accentColor: '#7C3AED',
  },
];

export function getSpecialtyBadge(id: SpecialtyId): SpecialtyBadge {
  return SPECIALTY_BADGES.find((b) => b.id === id) || SPECIALTY_BADGES[0];
}

// Draws a crisp Pathfinder Honor patch ("botton de especialidade") onto a 2D canvas
// Centered at (0,0) with radius ~ 30px (used once per badge to populate offscreen sprite cache)
export function drawSpecialtyPatchToContext(
  ctx: CanvasRenderingContext2D,
  badge: SpecialtyBadge
): void {
  // Classic oval/shield honor patch shape with stitched border
  ctx.save();

  // Outer drop rim
  ctx.fillStyle = badge.borderColor;
  ctx.beginPath();
  ctx.ellipse(0, 0, 31, 25, 0, 0, Math.PI * 2);
  ctx.fill();

  // Inner fabric field
  ctx.fillStyle = badge.bgColor;
  ctx.beginPath();
  ctx.ellipse(0, 0, 26.5, 20.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle stitched ring inside border
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.ellipse(0, 0, 28.5, 22.5, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Crisp emblem artwork for each specialty
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (badge.id) {
    case 'acampamento': {
      // Pine tree left + bright A-frame tent center-right
      ctx.fillStyle = '#15803D';
      ctx.beginPath();
      ctx.moveTo(-14, 9);
      ctx.lineTo(-9, -6);
      ctx.lineTo(-4, 9);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#F59E0B';
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-6, 10);
      ctx.lineTo(5, -10);
      ctx.lineTo(16, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Tent dark door opening
      ctx.fillStyle = '#451A03';
      ctx.beginPath();
      ctx.moveTo(2, 10);
      ctx.lineTo(5, 0);
      ctx.lineTo(8, 10);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'astronomia': {
      // Deep night inner oval + golden crescent moon & stars
      ctx.fillStyle = '#1E1B4B';
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 16, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(-4, 0, 9, 0.35, Math.PI * 1.85);
      ctx.arc(0, -1, 7, Math.PI * 1.75, 0.45, true);
      ctx.closePath();
      ctx.fill();

      // Twinkling stars
      ctx.fillStyle = '#FFFFFF';
      const stars: Array<[number, number, number]> = [
        [9, -6, 2.3],
        [13, 2, 1.8],
        [6, 6, 1.6],
      ];
      for (const [sx, sy, sr] of stars) {
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'primeiros_socorros': {
      // Bold red medical cross
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(-4.5, -12, 9, 24);
      ctx.fillRect(-12, -4.5, 24, 9);
      break;
    }

    case 'natacao': {
      // Layered water waves + swimmer sun drop
      ctx.strokeStyle = '#0284C7';
      ctx.lineWidth = 3.2;
      for (const wy of [-3, 5]) {
        ctx.beginPath();
        ctx.moveTo(-16, wy);
        ctx.quadraticCurveTo(-10, wy - 5, -4, wy);
        ctx.quadraticCurveTo(2, wy + 5, 8, wy);
        ctx.quadraticCurveTo(13, wy - 4, 16, wy);
        ctx.stroke();
      }
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(0, -10, 4.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'nos_amarras': {
      // Classic scout figure-8 rope knot
      ctx.strokeStyle = '#92400E';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(-7, 0, 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#D97706';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.arc(7, 0, 7, 0, Math.PI * 2);
      ctx.stroke();
      // Rope ends
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-16, 7);
      ctx.lineTo(-11, 4);
      ctx.moveTo(11, -4);
      ctx.lineTo(16, -7);
      ctx.stroke();
      break;
    }

    case 'fogueira': {
      // Crossed logs
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-12, 11);
      ctx.lineTo(12, 5);
      ctx.moveTo(-12, 5);
      ctx.lineTo(12, 11);
      ctx.stroke();

      // Outer orange flame
      ctx.fillStyle = '#EA580C';
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.quadraticCurveTo(11, -2, 8, 7);
      ctx.quadraticCurveTo(0, 10, -8, 7);
      ctx.quadraticCurveTo(-11, -2, 0, -13);
      ctx.closePath();
      ctx.fill();

      // Inner bright yellow flame
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.quadraticCurveTo(5, 1, 4, 6);
      ctx.quadraticCurveTo(0, 8, -4, 6);
      ctx.quadraticCurveTo(-5, 1, 0, -5);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'ciclismo': {
      // Two crisp wheels + frame
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(-10, 5, 6.5, 0, Math.PI * 2);
      ctx.arc(10, 5, 6.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#059669';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-10, 5);
      ctx.lineTo(-2, -6);
      ctx.lineTo(8, -6);
      ctx.lineTo(10, 5);
      ctx.moveTo(-2, -6);
      ctx.lineTo(1, 5);
      ctx.lineTo(8, -6);
      ctx.stroke();
      break;
    }

    case 'musica': {
      // Paired eighth notes
      ctx.fillStyle = '#6D28D9';
      ctx.strokeStyle = '#6D28D9';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-4, 7);
      ctx.lineTo(-4, -9);
      ctx.lineTo(10, -12);
      ctx.lineTo(10, 4);
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(-7, 7, 4.5, 3.2, -0.3, 0, Math.PI * 2);
      ctx.ellipse(7, 4, 4.5, 3.2, -0.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }

  ctx.restore();
}
