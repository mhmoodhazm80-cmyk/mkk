export type GameId =
  | 'snake'
  | 'bricks'
  | 'space'
  | 'dash'
  | 'dodge'
  | 'g2048'
  | 'tetris'
  | 'virus'
  | 'memory'
  | 'tycoon';

export interface TycoonState {
  money: number;
  totalEarned: number;
  clickLevel: number;
  techs: number;
  solderStations: number;
  nvmeLabs: number;
  serverFarms: number;
  prestigeLevel: number;
}

export interface ArcadeProgress {
  coins: number;
  highScores: Record<GameId, number>;
  gamesPlayed: Record<GameId, number>;
  upgrades: {
    coinBoost: number;
    snakeShield: number;
    brickPaddle: number;
    spaceGuns: number;
    dashJump: number;
    dodgeSlow: number;
    virusTime: number;
  };
  tycoon: TycoonState;
}

export interface GameMeta {
  id: GameId;
  title: string;
  subtitle: string;
  tag: string;
  controlsHint: string;
  accent: string;
}
