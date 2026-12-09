import { useId, useState, type RefObject } from 'react';
import { Award, BookOpen, CheckCircle2, Lock, Sparkles, X } from 'lucide-react';
import { useGameStore } from '../game/store';
import {
  HERB_DEFS,
  HERB_TASTING_NOTES,
  MILESTONE_DEFS,
  formatTea,
  getMilestoneBonuses,
} from '../game/types';
import { useDialogLightDismiss } from './useDialogLightDismiss';

type JournalTab = 'blends' | 'milestones' | 'ledger';

export function TeaJournalDialog({
  dialogRef,
}: {
  dialogRef: RefObject<HTMLDialogElement | null>;
}) {
  const [activeTab, setActiveTab] = useState<JournalTab>('blends');
  const titleId = useId();

  const lifetimeTea = useGameStore((s) => s.lifetimeTea);
  const totalCupsBrewed = useGameStore((s) => s.totalCupsBrewed);
  const ceremoniesHeld = useGameStore((s) => s.ceremoniesHeld);
  const stats = useGameStore((s) => s.stats);
  const discoveredHerbs = useGameStore((s) => s.discoveredHerbs);

  useDialogLightDismiss(dialogRef);

  const milestoneCtx = { stats, discoveredHerbs, ceremoniesHeld };
  const bonuses = getMilestoneBonuses(milestoneCtx);
  const discoveredCount = HERB_DEFS.filter((h) => (discoveredHerbs[h.kind] ?? 0) > 0).length;

  const bonusSummaryParts: string[] = [];
  if (bonuses.teaValueMult > 1) {
    bonusSummaryParts.push(`+${Math.round((bonuses.teaValueMult - 1) * 100)}% brew value`);
  }
  if (bonuses.steamRateMult > 1) {
    bonusSummaryParts.push(`+${Math.round((bonuses.steamRateMult - 1) * 100)}% steam rate`);
  }
  if (bonuses.purrDurationBonusSec > 0) {
    bonusSummaryParts.push(`+${bonuses.purrDurationBonusSec}s Purr Boost`);
  }

  return (
    <dialog
      ref={dialogRef}
      className="ceremony-dialog journal-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog-header-row">
        <div className="dialog-title-group">
          <BookOpen size={20} className="dialog-title-icon" />
          <h1 id={titleId} className="dialog-title">
            Tea Journal
          </h1>
        </div>
        <button
          type="button"
          className="icon-btn"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close tea journal"
        >
          <X size={18} />
        </button>
      </div>

      <div className="journal-bonus-banner">
        <Sparkles size={14} />
        <span>
          {bonusSummaryParts.length > 0
            ? `Active Cozy Bonuses (${bonuses.unlockedIds.length}/${MILESTONE_DEFS.length}): ${bonusSummaryParts.join(' · ')}`
            : `Unlock milestones (${bonuses.unlockedIds.length}/${MILESTONE_DEFS.length}) to earn permanent cozy bonuses.`}
        </span>
      </div>

      <div className="tab-row journal-tabs" role="tablist" aria-label="Tea journal sections">
        {(
          [
            ['blends', `Tea Blends (${discoveredCount}/${HERB_DEFS.length})`],
            ['milestones', `Milestones (${bonuses.unlockedIds.length}/${MILESTONE_DEFS.length})`],
            ['ledger', 'Lifetime Stats'],
          ] as [JournalTab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={activeTab === key}
            className={`tab-pill ${activeTab === key ? 'is-active' : ''}`}
            onClick={() => setActiveTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="dialog-scroll-body">
        {activeTab === 'blends' && (
          <div className="journal-list">
            {HERB_DEFS.map((herb) => {
              const harvests = discoveredHerbs[herb.kind] ?? 0;
              const discovered = harvests > 0;
              return (
                <div
                  key={herb.kind}
                  className={`journal-item ${discovered ? 'is-unlocked' : 'is-locked'}`}
                >
                  <div className="journal-item-head">
                    <div className="blend-title-row">
                      <span
                        className="herb-swatch"
                        style={{
                          background: `linear-gradient(135deg, ${herb.leafColor}, ${herb.blossomColor})`,
                        }}
                        aria-hidden="true"
                      />
                      <span className="journal-item-name">{herb.name}</span>
                    </div>
                    <span className={`journal-badge ${discovered ? 'is-complete' : ''}`}>
                      {discovered ? (
                        <>
                          <CheckCircle2 size={12} /> {harvests.toLocaleString()} steeped
                        </>
                      ) : (
                        <>
                          <Lock size={12} /> Undiscovered
                        </>
                      )}
                    </span>
                  </div>
                  <p className="journal-item-desc">
                    {discovered
                      ? HERB_TASTING_NOTES[herb.kind]
                      : 'Unlock this planter on the Tea Room Shelf and brew a leaf to log its tasting notes.'}
                  </p>
                  <span className="journal-item-meta">
                    Base steep value: {herb.baseTeaValue} Tea
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {activeTab === 'milestones' && (
          <div className="journal-list">
            {MILESTONE_DEFS.map((m) => {
              const progress = Math.min(m.target, m.getProgress(milestoneCtx));
              const unlocked = progress >= m.target;
              const pct = Math.min(100, Math.round((progress / m.target) * 100));

              return (
                <div key={m.id} className={`journal-item ${unlocked ? 'is-unlocked' : ''}`}>
                  <div className="journal-item-head">
                    <span className="journal-item-name">
                      <Award size={14} className="inline-icon" /> {m.title}
                    </span>
                    <span className={`journal-badge ${unlocked ? 'is-complete' : ''}`}>
                      {unlocked ? 'Unlocked' : `${progress.toLocaleString()} / ${m.target}`}
                    </span>
                  </div>
                  <p className="journal-item-desc">{m.description}</p>
                  <div className="progress-track" aria-hidden="true">
                    <div className="progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="journal-bonus-tag">{m.bonusText}</span>
                </div>
              );
            })}
          </div>
        )}

        {activeTab === 'ledger' && (
          <div className="ledger-grid">
            {[
              ['Lifetime Tea', formatTea(lifetimeTea)],
              ['Cups Brewed', totalCupsBrewed.toLocaleString()],
              ['Raindrops Caught', stats.raindropsCaught.toLocaleString()],
              ['Golden Drops', stats.goldenDropsCaught.toLocaleString()],
              ['Clouds Booped', stats.cloudsBooped.toLocaleString()],
              ['Kettle Stokes', stats.kettleStokes.toLocaleString()],
              ['Herbs Harvested', stats.herbsHarvested.toLocaleString()],
              ['Teapot Stirs', stats.teapotStirs.toLocaleString()],
              ['Cat Pets', stats.catPets.toLocaleString()],
              ['Ceremonies Held', ceremoniesHeld.toLocaleString()],
            ].map(([label, val]) => (
              <div key={label} className="ledger-cell">
                <span className="ledger-label">{label}</span>
                <strong>{val}</strong>
              </div>
            ))}
          </div>
        )}
      </div>

      <form method="dialog" className="dialog-actions dialog-actions-end">
        <button type="submit" value="cancel" className="btn-secondary" autoFocus>
          Close
        </button>
      </form>
    </dialog>
  );
}
