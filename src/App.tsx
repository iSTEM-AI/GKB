import { useCallback, useEffect, useRef, useState } from 'react';
import { HudOverlay } from './components/HudOverlay';
import { RulesModal } from './components/RulesModal';
import { GameOverModal, PauseModal } from './components/StatusModals';
import { TitleOverlay } from './components/TitleOverlay';
import { GoalkeeperEngine, type HudSnapshot } from './game/GoalkeeperEngine';
import { MATCH_DURATION_SEC, SHOT_CLOCK_SEC, type MatchMode, type ShotStyle } from './game/rules';
import { HK_CUP_OPPONENTS, loadCareerStats, saveCareerStats, type CareerStats } from './game/tournament';

const INITIAL_HUD: HudSnapshot = {
  screen: 'title',
  mode: 'cup',
  roundIdx: 0,
  opponent: HK_CUP_OPPONENTS[0],
  phase: 'kickoff',
  playerScore: 0,
  aiScore: 0,
  matchTimeSec: MATCH_DURATION_SEC,
  possessor: 'player',
  shotClockSec: SHOT_CLOCK_SEC,
  shotStyle: 'volley',
  reboundAvailable: false,
  isSuddenDeath: false,
  suddenDeathRound: 1,
  bannerText: null,
  bannerTone: 'info',
  playerSaves: 0,
  playerShots: 0,
  aiSaves: 0,
  matchResult: null,
  aimingActive: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GoalkeeperEngine | null>(null);
  const shotClockBarRef = useRef<HTMLDivElement | null>(null);
  const shotClockTextRef = useRef<HTMLSpanElement | null>(null);
  const shotClockWrapRef = useRef<HTMLDivElement | null>(null);
  const recordedMatchRef = useRef(false);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [mode, setMode] = useState<MatchMode>('cup');
  const [selectedRound, setSelectedRound] = useState<number>(0);
  const [muted, setMuted] = useState<boolean>(false);
  const [rulesOpen, setRulesOpen] = useState<boolean>(false);
  const [career, setCareer] = useState<CareerStats>(() => loadCareerStats());

  const handleStart = useCallback(
    (overrideRound?: number) => {
      const roundToPlay = typeof overrideRound === 'number' ? overrideRound : selectedRound;
      recordedMatchRef.current = false;
      setRulesOpen(false);
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      engineRef.current?.startMatch(mode, roundToPlay);
    },
    [mode, selectedRound],
  );

  // Sync document.body.dataset.state for testability & shell hygiene
  useEffect(() => {
    document.body.dataset.state = hud.screen;
  }, [hud.screen]);

  // Persist career progression once per match finish
  useEffect(() => {
    if (hud.screen === 'gameover' && !recordedMatchRef.current && hud.matchResult) {
      recordedMatchRef.current = true;
      setCareer((prev) => {
        const won = hud.matchResult === 'win';
        const nextRoundUnlocked =
          hud.mode === 'cup' && won
            ? Math.min(HK_CUP_OPPONENTS.length - 1, Math.max(prev.highestRoundIdx, hud.roundIdx + 1))
            : prev.highestRoundIdx;
        const wonCup = hud.mode === 'cup' && won && hud.roundIdx === HK_CUP_OPPONENTS.length - 1;
        const updated: CareerStats = {
          cupsWon: prev.cupsWon + (wonCup ? 1 : 0),
          matchesPlayed: prev.matchesPlayed + 1,
          matchesWon: prev.matchesWon + (won ? 1 : 0),
          goalsScored: prev.goalsScored + hud.playerScore,
          savesMade: prev.savesMade + hud.playerSaves,
          highestRoundIdx: nextRoundUnlocked,
        };
        saveCareerStats(updated);
        return updated;
      });
    }
  }, [hud]);

  // Initialize Three.js Engine once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new GoalkeeperEngine(
      container,
      (snapshot) => setHud(snapshot),
      (fraction, seconds, visible, owner) => {
        const wrap = shotClockWrapRef.current;
        const bar = shotClockBarRef.current;
        const text = shotClockTextRef.current;
        if (!wrap || !bar || !text) return;

        wrap.style.opacity = visible ? '1' : '0';
        if (visible) {
          bar.style.transform = `scaleX(${Math.max(0, Math.min(1, fraction))})`;
          const urgent = seconds <= 2.0;
          bar.style.backgroundColor = urgent
            ? '#ef4444'
            : owner === 'player'
              ? '#facc15'
              : '#38bdf8';
          text.textContent = `${seconds.toFixed(1)}s`;
          text.style.color = urgent ? '#f87171' : owner === 'player' ? '#facc15' : '#7dd3fc';
        }
      },
    );
    engineRef.current = engine;

    // Support ?autostart=1
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startMatch('cup', 0);
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Global keyboard shortcuts (Enter/Space on Title, P/Esc for Pause, M for Mute)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyM' && !e.repeat) {
        setMuted((prev) => {
          const next = !prev;
          engineRef.current?.setMuted(next);
          return next;
        });
        return;
      }

      if (rulesOpen) {
        if (e.code === 'Escape') setRulesOpen(false);
        return;
      }

      if (hud.screen === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStart();
        }
      } else if (hud.screen === 'playing') {
        if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
          e.preventDefault();
          engineRef.current?.pauseMatch();
        }
      } else if (hud.screen === 'paused') {
        if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
          e.preventDefault();
          engineRef.current?.resumeMatch();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hud.screen, rulesOpen, handleStart]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      engineRef.current?.setMuted(next);
      return next;
    });
  }, []);

  const handleOpenRules = useCallback(() => {
    if (hud.screen === 'playing') {
      engineRef.current?.pauseMatch();
    }
    setRulesOpen(true);
  }, [hud.screen]);

  const handleSelectShotStyle = useCallback((style: ShotStyle) => {
    engineRef.current?.setShotStyle(style);
  }, []);

  const handleDive = useCallback((dir: -1 | 1) => {
    engineRef.current?.triggerDiveButton(dir);
  }, []);

  const handleQuickShot = useCallback(() => {
    engineRef.current?.triggerQuickShotButton();
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0b1524]">
      {/* Isolated WebGL Mount Container */}
      <div
        ref={mountRef}
        data-testid="game-canvas-container"
        className="absolute inset-0 w-full h-full"
      />

      {hud.screen === 'title' && (
        <TitleOverlay
          mode={mode}
          selectedRound={selectedRound}
          career={career}
          onSelectMode={setMode}
          onSelectRound={setSelectedRound}
          onStart={() => handleStart()}
          onOpenRules={handleOpenRules}
        />
      )}

      {(hud.screen === 'playing' || hud.screen === 'paused') && (
        <HudOverlay
          hud={hud}
          muted={muted}
          shotClockBarRef={shotClockBarRef}
          shotClockTextRef={shotClockTextRef}
          shotClockWrapRef={shotClockWrapRef}
          onToggleMute={handleToggleMute}
          onPause={() => engineRef.current?.pauseMatch()}
          onOpenRules={handleOpenRules}
          onSelectShotStyle={handleSelectShotStyle}
          onDive={handleDive}
          onQuickShot={handleQuickShot}
        />
      )}

      {hud.screen === 'paused' && !rulesOpen && (
        <PauseModal
          onResume={() => engineRef.current?.resumeMatch()}
          onRestart={() => handleStart(hud.roundIdx)}
          onOpenRules={handleOpenRules}
          onTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {hud.screen === 'gameover' && (
        <GameOverModal
          hud={hud}
          onPlayAgain={() => handleStart(hud.roundIdx)}
          onNextRound={() => {
            const next = Math.min(HK_CUP_OPPONENTS.length - 1, hud.roundIdx + 1);
            setSelectedRound(next);
            handleStart(next);
          }}
          onTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {rulesOpen && <RulesModal onClose={() => setRulesOpen(false)} />}
    </main>
  );
}
