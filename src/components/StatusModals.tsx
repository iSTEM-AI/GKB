import React from 'react';
import type { HudSnapshot } from '../game/GoalkeeperEngine';
import { computeMatchPoints } from '../game/rules';
import { HK_CUP_OPPONENTS } from '../game/tournament';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onOpenRules: () => void;
  onTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  onResume,
  onRestart,
  onOpenRules,
  onTitle,
}) => {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(6, 12, 22, 0.78)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Match Paused"
    >
      <div
        className="w-full max-w-xs rounded-2xl border border-slate-700 p-5 shadow-2xl text-center"
        style={{ backgroundColor: '#0e1a2e' }}
      >
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-400 mb-1">
          Referee Time-Out
        </div>
        <h2 className="text-2xl font-black text-white mb-4">Match Paused</h2>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="min-h-[48px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm uppercase tracking-wider"
          >
            Resume Match
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="min-h-[46px] rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm uppercase border border-slate-600"
          >
            Restart Match
          </button>
          <button
            type="button"
            onClick={onOpenRules}
            className="min-h-[46px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm uppercase border border-slate-700"
          >
            Official Rules
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-400 font-bold text-xs uppercase border border-slate-800"
          >
            Exit to Title
          </button>
        </div>
      </div>
    </div>
  );
};

interface GameOverModalProps {
  hud: HudSnapshot;
  onPlayAgain: () => void;
  onNextRound: () => void;
  onTitle: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  hud,
  onPlayAgain,
  onNextRound,
  onTitle,
}) => {
  const isWin = hud.matchResult === 'win';
  const isDraw = hud.matchResult === 'draw';
  const hasNextRound =
    hud.mode === 'cup' && isWin && hud.roundIdx < HK_CUP_OPPONENTS.length - 1;
  const isChampion =
    hud.mode === 'cup' && isWin && hud.roundIdx === HK_CUP_OPPONENTS.length - 1;

  const pts = computeMatchPoints(hud.playerScore, hud.aiScore);

  const headline = isChampion
    ? 'HK 2027 Champion!'
    : isWin
      ? 'Victory!'
      : isDraw
        ? 'Full-Time Draw'
        : 'Defeat';

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(6, 12, 22, 0.82)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Full Time Result"
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-slate-700 p-5 shadow-2xl text-center"
        style={{ backgroundColor: '#0e1a2e' }}
      >
        <div
          className={`text-[11px] font-extrabold uppercase tracking-wider mb-1 ${
            isWin ? 'text-amber-400' : isDraw ? 'text-sky-400' : 'text-red-400'
          }`}
        >
          {hud.mode === 'cup' ? hud.opponent.roundLabel : 'Exhibition Full-Time'}
          {hud.isSuddenDeath ? ` · Sudden Death Rd ${hud.suddenDeathRound}` : ''}
        </div>

        <h2 className="text-3xl font-black text-white mb-1">{headline}</h2>
        <p className="text-xs text-slate-400 mb-4">vs {hud.opponent.clubName}</p>

        {/* Final Score Box */}
        <div className="flex items-center justify-center gap-5 py-3 px-4 rounded-xl bg-slate-900 border border-slate-800 mb-4">
          <div>
            <div className="text-[11px] font-bold text-red-400 uppercase">HK You</div>
            <div className="text-4xl font-black text-white tabular-nums">{hud.playerScore}</div>
          </div>
          <div className="text-xl font-black text-slate-500">-</div>
          <div>
            <div className="text-[11px] font-bold text-sky-400 uppercase">
              {hud.opponent.district.slice(0, 8)}
            </div>
            <div className="text-4xl font-black text-white tabular-nums">{hud.aiScore}</div>
          </div>
        </div>

        {/* 3 Mastery / Match Stat Tiles */}
        <div className="grid grid-cols-3 gap-2 mb-5">
          <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
            <div className="text-[10px] font-bold uppercase text-slate-400">Saves</div>
            <div className="text-lg font-black text-white tabular-nums">{hud.playerSaves}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
            <div className="text-[10px] font-bold uppercase text-slate-400">Shots</div>
            <div className="text-lg font-black text-white tabular-nums">{hud.playerShots}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
            <div className="text-[10px] font-bold uppercase text-slate-400">Points</div>
            <div className="text-lg font-black text-amber-400 tabular-nums">{pts}</div>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          {hasNextRound ? (
            <button
              type="button"
              data-start="true"
              onClick={onNextRound}
              className="min-h-[48px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm uppercase tracking-wider"
            >
              Next: {HK_CUP_OPPONENTS[hud.roundIdx + 1].roundLabel}
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onPlayAgain}
              className="min-h-[48px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm uppercase tracking-wider"
            >
              {isChampion ? 'Defend HK Title' : 'Play Again'}
            </button>
          )}
          <button
            type="button"
            onClick={onTitle}
            className="min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs uppercase border border-slate-700"
          >
            Tournament Menu
          </button>
        </div>
      </div>
    </div>
  );
};
