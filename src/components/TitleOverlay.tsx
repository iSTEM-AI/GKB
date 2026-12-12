import React from 'react';
import type { MatchMode } from '../game/rules';
import { HK_CUP_OPPONENTS, type CareerStats } from '../game/tournament';

interface TitleOverlayProps {
  mode: MatchMode;
  selectedRound: number;
  career: CareerStats;
  onSelectMode: (mode: MatchMode) => void;
  onSelectRound: (roundIdx: number) => void;
  onStart: () => void;
  onOpenRules: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  mode,
  selectedRound,
  career,
  onSelectMode,
  onSelectRound,
  onStart,
  onOpenRules,
}) => {
  const activeOpponent = HK_CUP_OPPONENTS[selectedRound] ?? HK_CUP_OPPONENTS[0];

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-8 pointer-events-none">
      {/* Top Safe Region: Tournament Emblem & Title Lockup */}
      <div className="flex flex-col items-center sm:items-start text-center sm:text-left pt-1 sm:pt-2 pointer-events-auto max-w-md mx-auto sm:mx-0 w-full">
        {/* Custom Inline SVG Hong Kong 2027 Goalkeeper Battle Shield */}
        <svg
          viewBox="0 0 280 120"
          className="w-56 sm:w-64 h-auto drop-shadow-[0_6px_18px_rgba(0,0,0,0.65)]"
          aria-label="Goalkeeper Battle 2027 Hong Kong Region Emblem"
        >
          <defs>
            <linearGradient id="hkShieldGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#162944" />
              <stop offset="100%" stopColor="#091322" />
            </linearGradient>
            <linearGradient id="hkGoldGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
          </defs>
          {/* Shield Crest */}
          <path
            d="M140 6 L174 16 L172 48 C172 68 156 80 140 88 C124 80 108 68 108 48 L106 16 Z"
            fill="url(#hkShieldGrad)"
            stroke="url(#hkGoldGrad)"
            strokeWidth="3"
          />
          {/* Crimson HK Pitch Accent */}
          <path
            d="M113 22 L167 22 L166 47 C166 63 153 73 140 80 C127 73 114 63 114 47 Z"
            fill="#b91c1c"
            opacity="0.92"
          />
          {/* Soccer Ball & Gloves Silhouette */}
          <circle cx="140" cy="45" r="13" fill="#f8fafc" stroke="#0f172a" strokeWidth="2" />
          <polygon points="140,36 146,41 144,48 136,48 134,41" fill="#0f172a" />
          <path d="M120 44 L128 38 L128 53 L120 50 Z" fill="#ffffff" stroke="#0f172a" strokeWidth="1.5" />
          <path d="M160 44 L152 38 L152 53 L160 50 Z" fill="#ffffff" stroke="#0f172a" strokeWidth="1.5" />
          {/* 2027 Banner Ribbon */}
          <rect x="44" y="88" width="192" height="24" rx="5" fill="#0f172a" stroke="#facc15" strokeWidth="2" />
          <text
            x="140"
            y="104"
            textAnchor="middle"
            fill="#facc15"
            fontSize="11.5"
            fontWeight="900"
            letterSpacing="1.6"
          >
            HK REGION · 2027
          </text>
        </svg>

        <h1 className="mt-1 text-3xl sm:text-4xl font-black tracking-tight uppercase text-white hud-text-stroke leading-none">
          Goalkeeper Battle
        </h1>
      </div>

      {/* Bottom Compact Start Card */}
      <div className="flex flex-col items-center sm:items-start w-full max-w-sm mx-auto sm:mx-0 pb-1 sm:pb-2 gap-2.5">
        <div
          className="w-full rounded-xl p-3.5 sm:p-4 border border-slate-700/80 shadow-2xl pointer-events-auto"
          style={{ backgroundColor: 'rgba(10, 20, 36, 0.90)' }}
        >
          {/* Mode Switch */}
          <div className="grid grid-cols-2 gap-2 mb-3">
            <button
              type="button"
              onClick={() => onSelectMode('cup')}
              className={`min-h-[44px] rounded-lg font-bold text-sm transition-transform active:scale-95 border ${
                mode === 'cup'
                  ? 'bg-red-600 text-white border-red-400'
                  : 'bg-slate-800/90 text-slate-300 border-slate-700 hover:bg-slate-800'
              }`}
            >
              HK 2027 Cup
            </button>
            <button
              type="button"
              onClick={() => onSelectMode('exhibition')}
              className={`min-h-[44px] rounded-lg font-bold text-sm transition-transform active:scale-95 border ${
                mode === 'exhibition'
                  ? 'bg-red-600 text-white border-red-400'
                  : 'bg-slate-800/90 text-slate-300 border-slate-700 hover:bg-slate-800'
              }`}
            >
              Exhibition
            </button>
          </div>

          {/* Opponent / Round Selector */}
          <div className="mb-3">
            <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-slate-400 font-bold mb-1.5">
              <span>{mode === 'cup' ? 'Knockout Stage' : 'Opponent Club'}</span>
              <span className="tabular-nums text-amber-400">
                Cups: {career.cupsWon} · Wins: {career.matchesWon}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 mb-2">
              {HK_CUP_OPPONENTS.map((opp, idx) => {
                const locked = mode === 'cup' && idx > career.highestRoundIdx;
                const active = selectedRound === idx;
                return (
                  <button
                    key={opp.id}
                    type="button"
                    disabled={locked}
                    onClick={() => onSelectRound(idx)}
                    aria-label={`${opp.roundLabel}: ${opp.clubName}`}
                    className={`min-h-[40px] rounded-lg text-xs font-extrabold border transition-transform active:scale-95 ${
                      active
                        ? 'bg-amber-400 text-slate-950 border-amber-200'
                        : locked
                          ? 'bg-slate-900/70 text-slate-600 border-slate-800 cursor-not-allowed'
                          : 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700'
                    }`}
                  >
                    {idx === 0 ? 'R16' : idx === 1 ? 'QF' : idx === 2 ? 'SF' : 'FIN'}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between px-2.5 py-2 rounded-lg bg-slate-900/90 border border-slate-800 text-xs">
              <div>
                <div className="font-extrabold text-white">{activeOpponent.clubName}</div>
                <div className="text-slate-400">GK {activeOpponent.keeperName} · {activeOpponent.district}</div>
              </div>
              <div className="text-right font-bold text-amber-400 uppercase text-[11px]">
                {activeOpponent.roundLabel}
              </div>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex gap-2">
            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="flex-1 min-h-[50px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-base tracking-wide uppercase shadow-lg transition-transform active:scale-95"
            >
              Kick Off Match
            </button>
            <button
              type="button"
              onClick={onOpenRules}
              aria-label="Official Rules"
              className="min-w-[54px] min-h-[50px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold text-xs uppercase border border-slate-600 transition-transform active:scale-95"
            >
              Rules
            </button>
          </div>
        </div>

        {/* Single flat control hint line */}
        <p className="text-xs font-semibold text-slate-200 tracking-wide text-center hud-text-stroke">
          Swipe to Dive &amp; Shoot · Drag or WASD + Space · Esc Pause
        </p>
      </div>
    </div>
  );
};
