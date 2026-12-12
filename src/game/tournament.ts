export interface OpponentProfile {
  id: string;
  roundLabel: string;
  clubName: string;
  keeperName: string;
  district: string;
  jerseyHex: number;
  accentHex: number;
  difficulty: number; // 0.38 .. 0.92
  reactionDelay: number; // seconds
  diveSpeed: number;
  shotPower: number;
  shotCurveBias: number;
}

export const HK_CUP_OPPONENTS: OpponentProfile[] = [
  {
    id: 'round-16',
    roundLabel: 'Round of 16',
    clubName: 'Wan Chai Tigers',
    keeperName: 'Ho Wing-Kit',
    district: 'Wan Chai',
    jerseyHex: 0x1d4ed8,
    accentHex: 0xfacc15,
    difficulty: 0.44,
    reactionDelay: 0.24,
    diveSpeed: 6.8,
    shotPower: 0.72,
    shotCurveBias: 0.35,
  },
  {
    id: 'quarterfinal',
    roundLabel: 'Quarterfinal',
    clubName: 'Shatin Guardians',
    keeperName: 'Cheung Tsz-Fung',
    district: 'Sha Tin',
    jerseyHex: 0x047857,
    accentHex: 0xa7f3d0,
    difficulty: 0.62,
    reactionDelay: 0.18,
    diveSpeed: 7.8,
    shotPower: 0.81,
    shotCurveBias: 0.55,
  },
  {
    id: 'semifinal',
    roundLabel: 'Semifinal',
    clubName: 'Kowloon City Wall',
    keeperName: 'Leung Ka-Ho',
    district: 'Kowloon City',
    jerseyHex: 0x6d28d9,
    accentHex: 0xf472b6,
    difficulty: 0.78,
    reactionDelay: 0.13,
    diveSpeed: 8.6,
    shotPower: 0.89,
    shotCurveBias: 0.72,
  },
  {
    id: 'final',
    roundLabel: 'HK 2027 Final',
    clubName: 'Victoria Harbour Aces',
    keeperName: 'Kwok Yat-Long',
    district: 'Central & Western',
    jerseyHex: 0x0f172a,
    accentHex: 0x38bdf8,
    difficulty: 0.91,
    reactionDelay: 0.09,
    diveSpeed: 9.4,
    shotPower: 0.96,
    shotCurveBias: 0.88,
  },
];

export interface CareerStats {
  cupsWon: number;
  matchesPlayed: number;
  matchesWon: number;
  goalsScored: number;
  savesMade: number;
  highestRoundIdx: number;
}

const STORAGE_KEY = 'gk_battle_hk_2027_v1';

export function loadCareerStats(): CareerStats {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        cupsWon: 0,
        matchesPlayed: 0,
        matchesWon: 0,
        goalsScored: 0,
        savesMade: 0,
        highestRoundIdx: 0,
      };
    }
    const parsed = JSON.parse(raw) as Partial<CareerStats>;
    return {
      cupsWon: Number(parsed.cupsWon) || 0,
      matchesPlayed: Number(parsed.matchesPlayed) || 0,
      matchesWon: Number(parsed.matchesWon) || 0,
      goalsScored: Number(parsed.goalsScored) || 0,
      savesMade: Number(parsed.savesMade) || 0,
      highestRoundIdx: Number(parsed.highestRoundIdx) || 0,
    };
  } catch {
    return {
      cupsWon: 0,
      matchesPlayed: 0,
      matchesWon: 0,
      goalsScored: 0,
      savesMade: 0,
      highestRoundIdx: 0,
    };
  }
}

export function saveCareerStats(stats: CareerStats): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors
  }
}
