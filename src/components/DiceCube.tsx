"use client";

const DICE_ROT: Record<number, string> = {
  1: "rotateX(0deg) rotateY(0deg)",
  2: "rotateX(0deg) rotateY(180deg)",
  3: "rotateX(0deg) rotateY(-90deg)",
  4: "rotateX(0deg) rotateY(90deg)",
  5: "rotateX(-90deg) rotateY(0deg)",
  6: "rotateX(90deg) rotateY(0deg)",
};

interface DiceStageProps {
  value: number;
  rolling: boolean;
  accentColor: string;
  canRoll: boolean;
  turnName: string;
  statusLabel: string;
  commentaryText: string | null;
  onRoll: () => void;
}

export function DiceCube({
  value,
  rolling,
  accentColor,
  canRoll,
  turnName,
  statusLabel,
  commentaryText,
  onRoll,
}: DiceStageProps) {
  return (
    <div
      className="dice-stage"
      style={{ borderColor: accentColor }}
    >
      <div className="dice-stage-left">
        <span className="dice-turn-tag" style={{ background: accentColor }}>
          {turnName}
        </span>
        <div className="dice-stage-copy">
          {commentaryText ? (
            <span className="dice-commentary-inline" role="status" aria-live="polite">
              {commentaryText}
            </span>
          ) : (
            <span className="dice-status-text">{statusLabel}</span>
          )}
        </div>
      </div>

      <div className="dice-stage-right">
        <button
          type="button"
          className={`dice-halo ${canRoll ? "dice-ready" : ""}`}
          style={{
            boxShadow: `0 0 0 3px ${accentColor}, 0 6px 16px rgba(0,0,0,0.22)`,
          }}
          onClick={onRoll}
          disabled={!canRoll}
          aria-label={canRoll ? "Roll Dice" : statusLabel}
          title={canRoll ? "Tap or press Space to Roll" : statusLabel}
        >
          <div
            className={`dice-cube ${rolling ? "rolling" : ""}`}
            style={{ transform: rolling ? undefined : DICE_ROT[value] || DICE_ROT[1] }}
          >
            <div className="dice-face face-1">
              <span className="pip" />
            </div>
            <div className="dice-face face-2">
              <span className="pip" />
              <span className="pip" />
            </div>
            <div className="dice-face face-3">
              <span className="pip" />
              <span className="pip" />
              <span className="pip" />
            </div>
            <div className="dice-face face-4">
              <span className="pip" />
              <span className="pip" />
              <span className="pip" />
              <span className="pip" />
            </div>
            <div className="dice-face face-5">
              <span className="pip" />
              <span className="pip" />
              <span className="pip" />
              <span className="pip" />
              <span className="pip" />
            </div>
            <div className="dice-face face-6">
              <span className="pip" />
              <span className="pip" />
              <span className="pip" />
              <span className="pip" />
              <span className="pip" />
              <span className="pip" />
            </div>
          </div>
        </button>
        <button
          type="button"
          className="roll-action-btn"
          style={{ background: canRoll ? accentColor : undefined }}
          onClick={onRoll}
          disabled={!canRoll}
        >
          {rolling ? "Rolling..." : canRoll ? "Roll" : "Wait"}
        </button>
      </div>
    </div>
  );
}
