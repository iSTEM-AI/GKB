import React from 'react';
import type { HudSnapshot } from '../game/GoalkeeperEngine';
import type { ShotStyle } from '../game/rules';

interface HudOverlayProps {
  hud: HudSnapshot;
  muted: boolean;
  shotClockBarRef: React.RefObject<HTMLDivElement | null>;
  shotClockTextRef: React.RefObject<HTMLSpanElement | null>;
  shotClockWrapRef: React.RefObject<HTMLDivElement | null>;
  onToggleMute: () => void;
  onPause: () => void;
  onOpenRules: () => void;
  onSelectShotStyle: (style: ShotStyle) => void;
  onDive: (dir: -1 | 1) => void;
  onQuickShot: () => void;
}

function formatMatchClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  muted,
  shotClockBarRef,
  shotClockTextRef,
  shotClockWrapRef,
  onToggleMute,
  onPause,
  onOpenRules,
  onSelectShotStyle,
  onDive,
  onQuickShot,
}) => {
  const isPlayerPossession = hud.possessor === 'player';

  const bannerColors =
    hud.bannerTone === 'goal'
      ? 'bg-amber-400 text-slate-950 border-amber-200'
      : hud.bannerTone === 'foul'
        ? 'bg-red-600 text-white border-red-300'
        : hud.bannerTone === 'save'
          ? 'bg-emerald-500 text-slate-950 border-emerald-200'
          : 'bg-slate-900 text-white border-slate-500';

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-4">
      {/* Top Broadcast Scoreboard & Utility Controls */}
      <div className="flex items-start justify-between gap-2 w-full">
        {/* Compact Scoreboard Strip */}
        <div
          className="flex items-center gap-2 sm:gap-3 px-2.5 sm:px-3.5 py-1.5 rounded-xl border border-slate-600/80 shadow-lg pointer-events-auto"
          style={{ backgroundColor: 'rgba(10, 20, 36, 0.88)' }}
        >
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-5 rounded-sm bg-red-600 inline-block" />
            <div className="leading-tight">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">HK</div>
              <div className="text-xl sm:text-2xl font-black text-white tabular-nums leading-none">
                {hud.playerScore}
              </div>
            </div>
          </div>

          <div className="px-2 py-1 rounded-lg bg-slate-950/90 border border-slate-700 text-center min-w-[68px]">
            <div className="text-[9px] font-extrabold uppercase tracking-wider text-amber-400">
              {hud.isSuddenDeath
                ? `SD R${hud.suddenDeathRound}`
                : hud.mode === 'cup'
                  ? hud.opponent.roundLabel
                  : '2:00'}
            </div>
            <div className="text-sm sm:text-base font-black text-white tabular-nums leading-tight">
              {hud.isSuddenDeath ? 'GOLDEN' : formatMatchClock(hud.matchTimeSec)}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="leading-tight text-right">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                {hud.opponent.district.slice(0, 6)}
              </div>
              <div className="text-xl sm:text-2xl font-black text-white tabular-nums leading-none">
                {hud.aiScore}
              </div>
            </div>
            <span
              className="w-2.5 h-5 rounded-sm inline-block"
              style={{ backgroundColor: `#${hud.opponent.jerseyHex.toString(16).padStart(6, '0')}` }}
            />
          </div>
        </div>

        {/* Top-Right Compact Utility Icon Buttons (>=44px touch targets) */}
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
            className="w-11 h-11 rounded-xl flex items-center justify-center border border-slate-600/80 text-white active:scale-95"
            style={{ backgroundColor: 'rgba(10, 20, 36, 0.88)' }}
          >
            {muted ? (
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
              </svg>
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenRules();
            }}
            aria-label="Official Rules"
            className="w-11 h-11 rounded-xl flex items-center justify-center border border-slate-600/80 text-white font-black text-base active:scale-95"
            style={{ backgroundColor: 'rgba(10, 20, 36, 0.88)' }}
          >
            ?
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pause Match"
            className="w-11 h-11 rounded-xl flex items-center justify-center border border-slate-600/80 text-white active:scale-95"
            style={{ backgroundColor: 'rgba(10, 20, 36, 0.88)' }}
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
              <rect x="6" y="4" width="4" height="16" rx="1" />
              <rect x="14" y="4" width="4" height="16" rx="1" />
            </svg>
          </button>
        </div>
      </div>

      {/* Upper-Perimeter 6-Second Shot Clock & Event Banner (Zero Center Occlusion) */}
      <div className="flex flex-col items-center gap-2 mt-1 mb-auto pt-1">
        <div
          ref={shotClockWrapRef}
          className="w-48 sm:w-56 px-2.5 py-1 rounded-lg border border-slate-700/90 transition-opacity duration-150"
          style={{ backgroundColor: 'rgba(10, 20, 36, 0.85)', opacity: 0 }}
        >
          <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider mb-1">
            <span className="text-slate-300">
              {isPlayerPossession ? 'Your 6s Clock' : 'Opponent 6s'}
            </span>
            <span ref={shotClockTextRef} className="tabular-nums text-amber-400">
              6.0s
            </span>
          </div>
          <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
            <div
              ref={shotClockBarRef}
              className="h-full bg-amber-400 origin-left"
              style={{ transform: 'scaleX(1)' }}
            />
          </div>
        </div>

        {hud.bannerText && (
          <div
            className={`px-3.5 py-1.5 rounded-lg border-2 font-black text-xs sm:text-sm uppercase tracking-wider shadow-lg ${bannerColors}`}
          >
            {hud.bannerText}
          </div>
        )}
      </div>

      {/* Bottom Ergonomic Mobile Thumb Bar */}
      <div className="flex items-end justify-center w-full pb-1">
        {isPlayerPossession ? (
          <div
            className="flex items-center gap-1.5 sm:gap-2 p-1.5 rounded-xl border border-slate-700/90 shadow-xl pointer-events-auto"
            style={{ backgroundColor: 'rgba(10, 20, 36, 0.90)' }}
          >
            {(['volley', 'throw', 'bounce'] as ShotStyle[]).map((style, i) => {
              const active = hud.shotStyle === style;
              return (
                <button
                  key={style}
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectShotStyle(style);
                  }}
                  className={`min-h-[44px] px-3 rounded-lg font-extrabold text-xs uppercase tracking-wide border transition-transform active:scale-95 ${
                    active
                      ? 'bg-amber-400 text-slate-950 border-amber-200'
                      : 'bg-slate-800 text-slate-200 border-slate-700'
                  }`}
                >
                  {style} <span className="hidden sm:inline opacity-60">[{i + 1}]</span>
                </button>
              );
            })}
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onQuickShot();
              }}
              className="min-h-[44px] px-4 rounded-lg bg-red-600 hover:bg-red-500 text-white font-black text-xs uppercase tracking-wider border border-red-400 active:scale-95"
            >
              Shoot
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between w-full max-w-md px-1 pointer-events-none">
            <button
              type="button"
              tabIndex={-1}
              onPointerDown={(e) => {
                e.stopPropagation();
                onDive(-1);
              }}
              aria-label="Dive Left"
              className="min-h-[48px] px-4 rounded-xl border border-slate-600/80 text-white font-black text-xs uppercase tracking-wider shadow-lg pointer-events-auto active:scale-95"
              style={{ backgroundColor: 'rgba(10, 20, 36, 0.86)' }}
            >
              ◀ Dive
            </button>

            <span className="text-[11px] font-bold text-slate-200 hud-text-stroke">
              {hud.reboundAvailable ? 'REBOUND! RUSH & CLEAR!' : 'Drag to Position · Swipe to Dive'}
            </span>

            <button
              type="button"
              tabIndex={-1}
              onPointerDown={(e) => {
                e.stopPropagation();
                onDive(1);
              }}
              aria-label="Dive Right"
              className="min-h-[48px] px-4 rounded-xl border border-slate-600/80 text-white font-black text-xs uppercase tracking-wider shadow-lg pointer-events-auto active:scale-95"
              style={{ backgroundColor: 'rgba(10, 20, 36, 0.86)' }}
            >
              Dive ▶
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
