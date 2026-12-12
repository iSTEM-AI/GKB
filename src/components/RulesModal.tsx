import React from 'react';

interface RulesModalProps {
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = ({ onClose }) => {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(6, 12, 22, 0.82)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Official Goalkeeper Battle Rules"
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-700 p-5 shadow-2xl max-h-[86vh] overflow-y-auto"
        style={{ backgroundColor: '#0e1a2e' }}
      >
        <div className="flex items-center justify-between mb-3">
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-400">
              Hong Kong Region 2027
            </div>
            <h2 className="text-xl font-black text-white">Official Battle Normative</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Rules"
            className="w-10 h-10 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold border border-slate-600"
          >
            ✕
          </button>
        </div>

        <ul className="space-y-2.5 text-sm text-slate-200 leading-snug">
          <li className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-800">
            <strong className="text-amber-400">Pitch &amp; Zones (16m × 20m):</strong> Each keeper defends a 7-a-side goal inside a 5m <em>Defense &amp; Shooting Area</em>, separated by two 5m <em>Reject Areas</em>.
          </li>
          <li className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-800">
            <strong className="text-amber-400">2-Minute Regulation:</strong> Matches last 2:00. Clock stops on referee whistles, 11m penalties, and goal resets.
          </li>
          <li className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-800">
            <strong className="text-amber-400">6-Second Shot Clock:</strong> Goalkeepers may not hold the ball for more than 6 seconds. Exceeding 6s concedes an <strong>11m Penalty Kick</strong>!
          </li>
          <li className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-800">
            <strong className="text-amber-400">Reject &amp; Rebound Play:</strong> When a shot rebounds off the opposing keeper or goalpost, rush forward into the Reject Area to strike a follow-up! Out-of-bounds rebounds award possession to the opposing keeper.
          </li>
          <li className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-800">
            <strong className="text-amber-400">Knockout Draws:</strong> Ties in the HK 2027 Cup go straight to <em>Sudden Death</em> alternate shots until one keeper scores and saves!
          </li>
        </ul>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full min-h-[46px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm uppercase tracking-wider"
        >
          Got It
        </button>
      </div>
    </div>
  );
};
