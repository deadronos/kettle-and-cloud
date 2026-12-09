import { useCallback, useId, type RefObject } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import {
  getAromaMultiplier,
  getAvailableAroma,
  getNextAromaProgress,
  useGameStore,
} from '../game/store';
import { KEEPSAKE_DEFS, formatTea } from '../game/types';
import { useDialogLightDismiss } from './useDialogLightDismiss';

export function CeremonyDialog({ dialogRef }: { dialogRef: RefObject<HTMLDialogElement | null> }) {
  const titleId = useId();

  const lifetimeTea = useGameStore((s) => s.lifetimeTea);
  const ceremoniesHeld = useGameStore((s) => s.ceremoniesHeld);
  const aromaEssence = useGameStore((s) => s.aromaEssence);
  const aromaSpent = useGameStore((s) => s.aromaSpent);
  const keepsakes = useGameStore((s) => s.keepsakes);

  const buyKeepsake = useGameStore((s) => s.buyKeepsake);
  const performCeremony = useGameStore((s) => s.performCeremony);

  const handleClose = useCallback(
    (action: string) => {
      if (action === 'ceremony') {
        performCeremony();
      }
    },
    [performCeremony],
  );

  useDialogLightDismiss(dialogRef, handleClose);

  const aromaProgress = getNextAromaProgress(lifetimeTea, aromaEssence);
  const ceremonyReward = aromaProgress.claimable;
  const aromaPct = Math.round(aromaProgress.progress * 100);
  const aromaMult = getAromaMultiplier(aromaEssence);
  const availableAroma = getAvailableAroma(aromaEssence, aromaSpent);

  return (
    <dialog
      ref={dialogRef}
      className="ceremony-dialog ceremony-wide-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog-header-row">
        <div className="dialog-title-group">
          <Sparkles size={20} className="dialog-title-icon" />
          <h1 id={titleId} className="dialog-title">
            Moonlight Tea Ceremony
          </h1>
        </div>
        <button
          type="button"
          className="icon-btn"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close ceremony dialog"
        >
          <X size={18} />
        </button>
      </div>

      <p className="dialog-lead">
        Distill your room&apos;s fragrance into permanent <strong>Aroma Essence</strong>. Hosting a
        ceremony resets current Tea and shelf upgrades, while preserving your Tea Journal and
        unlocked Keepsakes.
      </p>

      <div className="ledger-grid">
        <div className="ledger-cell">
          <span className="ledger-label">Lifetime Tea</span>
          <strong>{formatTea(lifetimeTea)}</strong>
        </div>
        <div className="ledger-cell">
          <span className="ledger-label">Ceremonies Held</span>
          <strong>{ceremoniesHeld}</strong>
        </div>
        <div className="ledger-cell">
          <span className="ledger-label">Total Aroma</span>
          <strong>
            {aromaEssence} ({aromaMult.toFixed(1)}x)
          </strong>
        </div>
        <div className="ledger-cell highlight">
          <span className="ledger-label">Available / Gain</span>
          <strong>
            {availableAroma} free · +{ceremonyReward} next
          </strong>
        </div>
      </div>

      <div className="dialog-aroma-progress">
        <div className="aroma-progress-head">
          <span className="aroma-progress-label">Progress to Aroma #{aromaProgress.nextTotal}</span>
          <span className="aroma-progress-value">
            {formatTea(lifetimeTea)} / {formatTea(aromaProgress.nextThresholdTea)} Tea ({aromaPct}%)
          </span>
        </div>
        <div
          className="aroma-progress-track"
          role="progressbar"
          aria-label="Progress toward next Moonlight Ceremony Aroma point"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={aromaPct}
        >
          <div className="aroma-progress-fill" style={{ width: `${aromaPct}%` }} />
        </div>
      </div>

      <section className="keepsake-section" aria-label="Ceremony Keepsakes">
        <div className="keepsake-header">
          <h2>Ceremony Keepsakes</h2>
          <span className="aroma-chip">{availableAroma} Aroma to spend</span>
        </div>

        <div className="keepsake-grid">
          {KEEPSAKE_DEFS.map((ks) => {
            const owned = keepsakes.includes(ks.id);
            const canAfford = !owned && availableAroma >= ks.cost;

            return (
              <div key={ks.id} className={`keepsake-card ${owned ? 'is-owned' : ''}`}>
                <div className="keepsake-top">
                  <span className="keepsake-name">{ks.name}</span>
                  {owned ? (
                    <span className="keepsake-owned-pill">
                      <Check size={12} /> Active
                    </span>
                  ) : (
                    <span className="keepsake-cost-pill">{ks.cost} Aroma</span>
                  )}
                </div>
                <p className="keepsake-desc">{ks.description}</p>
                <div className="keepsake-bottom">
                  <span className="keepsake-effect">{ks.effectText}</span>
                  {!owned && (
                    <button
                      type="button"
                      className="btn-keepsake"
                      disabled={!canAfford}
                      onClick={() => buyKeepsake(ks.id)}
                    >
                      Unlock
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <p className="dialog-note">
        {ceremonyReward > 0
          ? `Hosting now grants +${ceremonyReward} Aroma Essence (new multiplier: ${getAromaMultiplier(aromaEssence + ceremonyReward).toFixed(1)}x).`
          : `Brew ${formatTea(aromaProgress.teaRemaining)} more lifetime Tea to distill your next Aroma Essence.`}
      </p>

      <form method="dialog" className="dialog-actions dialog-actions-end">
        <button type="submit" value="cancel" className="btn-secondary" autoFocus>
          Close
        </button>
        <button
          type="submit"
          value="ceremony"
          className="btn-primary"
          disabled={ceremonyReward <= 0}
        >
          Host Ceremony (+{ceremonyReward})
        </button>
      </form>
    </dialog>
  );
}
