import { useEffect, useId, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CloudRain,
  Coffee,
  Flame,
  Leaf,
  Moon,
  Pause,
  Play,
  Sparkles,
  Sun,
  Sunrise,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { resumeAudioOnGesture } from '../game/audio';
import { getAromaMultiplier, getNextAromaProgress, useGameStore } from '../game/store';
import {
  UPGRADE_DEFS,
  formatTea,
  getUpgradeCost,
  type RoomMood,
  type UpgradeDef,
} from '../game/types';

type TabFilter = 'all' | UpgradeDef['category'];

export function TeaRoomHud() {
  const tea = useGameStore((s) => s.tea);
  const lifetimeTea = useGameStore((s) => s.lifetimeTea);
  const totalCupsBrewed = useGameStore((s) => s.totalCupsBrewed);
  const ceremoniesHeld = useGameStore((s) => s.ceremoniesHeld);
  const aromaEssence = useGameStore((s) => s.aromaEssence);
  const upgrades = useGameStore((s) => s.upgrades);
  const mood = useGameStore((s) => s.mood);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const motionPaused = useGameStore((s) => s.motionPaused);
  const purrBoostUntil = useGameStore((s) => s.purrBoostUntil);
  const offlineBanner = useGameStore((s) => s.offlineBanner);
  const telemetry = useGameStore((s) => s.telemetry);
  const drawerOpen = useGameStore((s) => s.drawerOpen);

  const buyUpgrade = useGameStore((s) => s.buyUpgrade);
  const setMood = useGameStore((s) => s.setMood);
  const toggleSound = useGameStore((s) => s.toggleSound);
  const toggleMotionPaused = useGameStore((s) => s.toggleMotionPaused);
  const setDrawerOpen = useGameStore((s) => s.setDrawerOpen);
  const toggleDrawer = useGameStore((s) => s.toggleDrawer);
  const dismissOfflineBanner = useGameStore((s) => s.dismissOfflineBanner);
  const performCeremony = useGameStore((s) => s.performCeremony);
  const resetSave = useGameStore((s) => s.resetSave);

  const [tab, setTab] = useState<TabFilter>('all');
  const [now, setNow] = useState(() => Date.now());
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogTitleId = useId();

  useEffect(() => {
    const mql = window.matchMedia('(min-width: 1080px)');
    const handleChange = (e: MediaQueryListEvent) => setDrawerOpen(e.matches);
    mql.addEventListener('change', handleChange);
    return () => mql.removeEventListener('change', handleChange);
  }, [setDrawerOpen]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  // Fallback light-dismiss for browsers without native dialog closedBy support
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      const action = dialog.returnValue;
      dialog.returnValue = '';
      if (action === 'ceremony') {
        performCeremony();
      } else if (action === 'reset') {
        resetSave();
      }
    };
    dialog.addEventListener('close', handleClose);

    if ('closedBy' in HTMLDialogElement.prototype) {
      return () => {
        dialog.removeEventListener('close', handleClose);
      };
    }

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);

    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, [performCeremony, resetSave]);

  const aromaProgress = getNextAromaProgress(lifetimeTea, aromaEssence);
  const ceremonyReward = aromaProgress.claimable;
  const aromaPct = Math.round(aromaProgress.progress * 100);
  const aromaMult = getAromaMultiplier(aromaEssence);
  const purrRemaining = Math.max(0, Math.ceil((purrBoostUntil - now) / 1000));

  const affordableCount = UPGRADE_DEFS.reduce((count, def) => {
    const level = upgrades[def.id] ?? 0;
    if (level >= def.maxLevel) return count;
    return tea >= getUpgradeCost(def, level) ? count + 1 : count;
  }, 0);

  const visibleUpgrades = UPGRADE_DEFS.filter((u) => tab === 'all' || u.category === tab);

  const openCeremonyDialog = () => {
    dialogRef.current?.showModal();
  };

  const handleToggleSound = () => {
    toggleSound();
    resumeAudioOnGesture();
  };

  return (
    <div className={`hud-root mood-${mood}`}>
      {/* Top-Left: Tea Balance & Living Flow Chain */}
      <header className="hud-card brand-card">
        <div className="brand-header">
          <div>
            <p className="eyebrow">Cozy Tea Room</p>
            <h1 className="brand-title">Kettle &amp; Cloud</h1>
          </div>
          {aromaEssence > 0 && (
            <span className="essence-pill" title="Permanent Aroma Essence Multiplier">
              <Sparkles size={13} />
              {aromaMult.toFixed(1)}x Aroma
            </span>
          )}
        </div>

        <div className="tea-balance-row">
          <div className="tea-count">
            <Coffee size={22} className="tea-icon" />
            <span>{formatTea(tea)}</span>
            <span className="tea-unit">Tea</span>
          </div>
          <div className="tea-rate">
            <span>+{telemetry.teaPerSec.toFixed(1)}/s</span>
            <span className="cups-sub">{totalCupsBrewed.toLocaleString()} cups</span>
          </div>
        </div>

        <div className="flow-ribbon" aria-label="Live tea room economy flow">
          <span className="flow-step">
            <Flame size={13} /> {telemetry.steamPerMin}/m
          </span>
          <span className="flow-arrow" aria-hidden="true">
            →
          </span>
          <span className="flow-step">
            <CloudRain size={13} /> {telemetry.rainPerMin}/m
          </span>
          <span className="flow-arrow" aria-hidden="true">
            →
          </span>
          <span className="flow-step">
            <Leaf size={13} /> {telemetry.leavesPerMin}/m
          </span>
        </div>

        <div className="aroma-progress">
          <div className="aroma-progress-head">
            <span className="aroma-progress-label">
              {ceremonyReward > 0
                ? `Aroma Ready (+${ceremonyReward}) · Next +${ceremonyReward + 1}`
                : 'Next Aroma'}
            </span>
            <span className="aroma-progress-value">
              {formatTea(lifetimeTea)} / {formatTea(aromaProgress.nextThresholdTea)}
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
      </header>

      {/* Top-Right: Mood, Audio, Motion Pause, Ceremony Modal */}
      <div className="top-controls">
        <div className="hud-card mood-bar" role="group" aria-label="Lighting mood">
          {(
            [
              ['morning', 'Morning light', Sunrise],
              ['golden', 'Golden hour', Sun],
              ['twilight', 'Twilight', Moon],
            ] as [RoomMood, string, typeof Sun][]
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              className={`icon-btn ${mood === key ? 'is-active' : ''}`}
              onClick={() => setMood(key)}
              aria-label={label}
              title={label}
            >
              <Icon size={16} />
            </button>
          ))}
        </div>

        <div className="hud-card action-bar">
          <button
            type="button"
            className={`icon-btn ${soundEnabled ? 'is-active' : ''}`}
            onClick={handleToggleSound}
            aria-label={soundEnabled ? 'Mute tea room audio' : 'Enable tea room audio'}
            title={soundEnabled ? 'Mute chimes' : 'Enable cozy chimes'}
          >
            {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={toggleMotionPaused}
            aria-label={motionPaused ? 'Play room animation' : 'Pause room animation'}
            title={motionPaused ? 'Play' : 'Pause'}
          >
            {motionPaused ? <Play size={16} /> : <Pause size={16} />}
          </button>

          <button
            type="button"
            className={`ceremony-btn ${ceremonyReward > 0 ? 'is-ready' : ''}`}
            onClick={openCeremonyDialog}
            title={
              ceremonyReward > 0
                ? `Moonlight Ceremony ready (+${ceremonyReward} Aroma)`
                : `${formatTea(aromaProgress.teaRemaining)} Tea to next Aroma`
            }
          >
            <Sparkles size={15} />
            <span>Ceremony</span>
            {ceremonyReward > 0 && (
              <span className="ceremony-ready-badge" aria-hidden="true">
                +{ceremonyReward}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Bottom-Left: Subtle Interaction Hints & Offline Welcome */}
      <div className="bottom-left-stack">
        {purrRemaining > 0 && (
          <div className="hud-card purr-pill">
            <Sparkles size={14} />
            <span>Cozy Purr Boost · 1.5x speed ({purrRemaining}s)</span>
          </div>
        )}

        {offlineBanner && (
          <div className="hud-card offline-toast">
            <div>
              <strong>Welcome back!</strong> Your kettle simmered for{' '}
              {Math.max(1, Math.round(offlineBanner.seconds / 60))}m and brewed{' '}
              <strong>+{formatTea(offlineBanner.earned)} Tea</strong>.
            </div>
            <button type="button" className="toast-close" onClick={dismissOfflineBanner}>
              Sip
            </button>
          </div>
        )}

        <div className="hud-card hint-pill">
          Drag to orbit · Click kettles, clouds, herbs, or teapot to gently help
        </div>
      </div>

      {/* Right Collapsible Upgrade Drawer */}
      <aside className={`upgrade-drawer ${drawerOpen ? 'is-open' : 'is-closed'}`}>
        <button
          type="button"
          className={`drawer-toggle ${!drawerOpen && affordableCount > 0 ? 'has-affordable' : ''}`}
          onClick={toggleDrawer}
          aria-label={
            drawerOpen
              ? 'Hide tea room upgrades'
              : affordableCount > 0
                ? `Show tea room upgrades (${affordableCount} affordable)`
                : 'Show tea room upgrades'
          }
          title={
            drawerOpen
              ? 'Collapse shelf'
              : affordableCount > 0
                ? `Open shelf (${affordableCount} upgrade${affordableCount === 1 ? '' : 's'} affordable)`
                : 'Open shelf'
          }
        >
          {drawerOpen ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          {!drawerOpen && affordableCount > 0 && (
            <span className="drawer-badge" aria-hidden="true">
              {affordableCount}
            </span>
          )}
        </button>

        <div className="hud-card drawer-panel">
          <div className="drawer-head">
            <h2>Tea Room Shelf</h2>
            <div className="tab-row" role="tablist" aria-label="Upgrade categories">
              {(
                [
                  ['all', 'All'],
                  ['kettle', 'Kettle'],
                  ['cloud', 'Cloud'],
                  ['herb', 'Herbs'],
                  ['room', 'Room'],
                ] as [TabFilter, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  className={`tab-pill ${tab === key ? 'is-active' : ''}`}
                  onClick={() => setTab(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="upgrade-list">
            {visibleUpgrades.map((def) => {
              const level = upgrades[def.id] ?? 0;
              const maxed = level >= def.maxLevel;
              const cost = getUpgradeCost(def, level);
              const canAfford = !maxed && tea >= cost;

              return (
                <button
                  key={def.id}
                  type="button"
                  className={`upgrade-card ${canAfford ? 'can-afford' : ''} ${maxed ? 'is-maxed' : ''}`}
                  disabled={!canAfford}
                  onClick={() => {
                    resumeAudioOnGesture();
                    buyUpgrade(def.id);
                  }}
                >
                  <div className="upgrade-top">
                    <span className="upgrade-name">{def.name}</span>
                    <span className="upgrade-lvl">
                      {maxed ? 'MAX' : `Lv ${level}/${def.maxLevel}`}
                    </span>
                  </div>
                  <p className="upgrade-desc">{def.description}</p>
                  <div className="upgrade-bottom">
                    <span className="upgrade-effect">{def.effectText}</span>
                    {!maxed && <span className="upgrade-cost">{formatTea(cost)} Tea</span>}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </aside>

      {/* Native Modal Dialog: Moonlight Tea Ceremony (Prestige) & Ledger */}
      <dialog
        ref={dialogRef}
        className="ceremony-dialog"
        aria-labelledby={dialogTitleId}
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <h1 id={dialogTitleId} className="dialog-title">
          Moonlight Tea Ceremony
        </h1>
        <p className="dialog-lead">
          Gather the lingering fragrance of your tea room into permanent{' '}
          <strong>Aroma Essence</strong>. Hosting a ceremony resets your current Tea and shelf
          upgrades, while infusing every future brew with deeper warmth and golden steam.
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
            <span className="ledger-label">Current Aroma</span>
            <strong>
              {aromaEssence} ({aromaMult.toFixed(1)}x)
            </strong>
          </div>
          <div className="ledger-cell highlight">
            <span className="ledger-label">Essence on Ceremony</span>
            <strong>+{ceremonyReward} Aroma</strong>
          </div>
        </div>

        <div className="dialog-aroma-progress">
          <div className="aroma-progress-head">
            <span className="aroma-progress-label">
              Progress to Aroma #{aromaProgress.nextTotal}
            </span>
            <span className="aroma-progress-value">
              {formatTea(lifetimeTea)} / {formatTea(aromaProgress.nextThresholdTea)} Tea ({aromaPct}
              %)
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

        <p className="dialog-note">
          {ceremonyReward > 0
            ? `Hosting now grants +${ceremonyReward} Aroma Essence (new multiplier: ${getAromaMultiplier(aromaEssence + ceremonyReward).toFixed(1)}x).`
            : `Brew ${formatTea(aromaProgress.teaRemaining)} more lifetime Tea to distill your next Aroma Essence.`}
        </p>

        <form method="dialog" className="dialog-actions">
          <button type="submit" value="reset" className="btn-ghost-danger">
            Reset Save
          </button>
          <div className="dialog-actions-right">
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
          </div>
        </form>
      </dialog>
    </div>
  );
}
