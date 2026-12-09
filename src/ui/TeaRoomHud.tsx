import { useEffect, useId, useRef, useState } from 'react';
import {
  Bell,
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
  const ambienceEnabled = useGameStore((s) => s.ambienceEnabled);
  const sfxEnabled = useGameStore((s) => s.sfxEnabled);
  const ambienceVolume = useGameStore((s) => s.ambienceVolume);
  const sfxVolume = useGameStore((s) => s.sfxVolume);
  const motionPaused = useGameStore((s) => s.motionPaused);
  const purrBoostUntil = useGameStore((s) => s.purrBoostUntil);
  const offlineBanner = useGameStore((s) => s.offlineBanner);
  const telemetry = useGameStore((s) => s.telemetry);
  const drawerOpen = useGameStore((s) => s.drawerOpen);

  const buyUpgrade = useGameStore((s) => s.buyUpgrade);
  const setMood = useGameStore((s) => s.setMood);
  const toggleSound = useGameStore((s) => s.toggleSound);
  const toggleAmbience = useGameStore((s) => s.toggleAmbience);
  const toggleSfx = useGameStore((s) => s.toggleSfx);
  const setAmbienceVolume = useGameStore((s) => s.setAmbienceVolume);
  const setSfxVolume = useGameStore((s) => s.setSfxVolume);
  const toggleMotionPaused = useGameStore((s) => s.toggleMotionPaused);
  const setDrawerOpen = useGameStore((s) => s.setDrawerOpen);
  const toggleDrawer = useGameStore((s) => s.toggleDrawer);
  const dismissOfflineBanner = useGameStore((s) => s.dismissOfflineBanner);
  const performCeremony = useGameStore((s) => s.performCeremony);
  const resetSave = useGameStore((s) => s.resetSave);

  const [audioPopoverOpen, setAudioPopoverOpen] = useState(false);
  const [tab, setTab] = useState<TabFilter>('all');
  const [now, setNow] = useState(() => Date.now());
  const dialogRef = useRef<HTMLDialogElement>(null);
  const audioControlRef = useRef<HTMLDivElement>(null);
  const dialogTitleId = useId();
  const audioPopoverId = useId();
  const ambienceSliderId = useId();
  const sfxSliderId = useId();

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

  useEffect(() => {
    if (!audioPopoverOpen) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (audioControlRef.current && !audioControlRef.current.contains(e.target as Node)) {
        setAudioPopoverOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAudioPopoverOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [audioPopoverOpen]);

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
  const anyAudioEnabled = ambienceEnabled || sfxEnabled;
  const anyAudioAudible = (ambienceEnabled && ambienceVolume > 0) || (sfxEnabled && sfxVolume > 0);

  const affordableCount = UPGRADE_DEFS.reduce((count, def) => {
    const level = upgrades[def.id] ?? 0;
    if (level >= def.maxLevel) return count;
    return tea >= getUpgradeCost(def, level) ? count + 1 : count;
  }, 0);

  const visibleUpgrades = UPGRADE_DEFS.filter((u) => tab === 'all' || u.category === tab);

  const openCeremonyDialog = () => {
    setAudioPopoverOpen(false);
    dialogRef.current?.showModal();
  };

  const handleToggleAudioPopover = () => {
    resumeAudioOnGesture();
    setAudioPopoverOpen((open) => !open);
  };

  const handleToggleAllAudio = () => {
    toggleSound();
    resumeAudioOnGesture();
  };

  const handleToggleAmbience = () => {
    toggleAmbience();
    resumeAudioOnGesture();
  };

  const handleToggleSfx = () => {
    toggleSfx();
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
          <div className="audio-control-wrap" ref={audioControlRef}>
            <button
              type="button"
              className={`icon-btn ${anyAudioEnabled ? 'is-active' : ''} ${audioPopoverOpen ? 'is-popover-open' : ''}`}
              onClick={handleToggleAudioPopover}
              aria-expanded={audioPopoverOpen}
              aria-controls={audioPopoverId}
              aria-haspopup="dialog"
              aria-label="Audio settings"
              title="Audio controls"
            >
              {anyAudioAudible ? <Volume2 size={16} /> : <VolumeX size={16} />}
            </button>

            {audioPopoverOpen && (
              <div
                id={audioPopoverId}
                className="hud-card audio-popover"
                role="dialog"
                aria-label="Tea room audio controls"
              >
                <div className="audio-popover-head">
                  <span className="audio-popover-title">Tea Room Audio</span>
                  <button type="button" className="audio-all-btn" onClick={handleToggleAllAudio}>
                    {anyAudioEnabled ? 'Mute all' : 'Enable all'}
                  </button>
                </div>

                <div className={`audio-channel ${ambienceEnabled ? 'is-enabled' : 'is-muted'}`}>
                  <div className="audio-channel-top">
                    <label htmlFor={ambienceSliderId} className="audio-channel-label">
                      <CloudRain size={14} />
                      <span>Ambience</span>
                      <span className="audio-channel-hint">Simmer &amp; rain</span>
                    </label>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={ambienceEnabled}
                      aria-label="Toggle ambient kettle and rain audio"
                      className={`audio-switch ${ambienceEnabled ? 'is-on' : ''}`}
                      onClick={handleToggleAmbience}
                    >
                      <span className="audio-switch-thumb" />
                    </button>
                  </div>
                  <div className="audio-slider-row">
                    <input
                      id={ambienceSliderId}
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={Math.round(ambienceVolume * 100)}
                      onChange={(e) => {
                        resumeAudioOnGesture();
                        setAmbienceVolume(Number(e.target.value) / 100);
                      }}
                      className="audio-slider"
                      aria-label="Ambience volume"
                    />
                    <span className="audio-pct">{Math.round(ambienceVolume * 100)}%</span>
                  </div>
                </div>

                <div className={`audio-channel ${sfxEnabled ? 'is-enabled' : 'is-muted'}`}>
                  <div className="audio-channel-top">
                    <label htmlFor={sfxSliderId} className="audio-channel-label">
                      <Bell size={14} />
                      <span>Chimes &amp; SFX</span>
                      <span className="audio-channel-hint">Drops &amp; kettle</span>
                    </label>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={sfxEnabled}
                      aria-label="Toggle chimes and sound effects"
                      className={`audio-switch ${sfxEnabled ? 'is-on' : ''}`}
                      onClick={handleToggleSfx}
                    >
                      <span className="audio-switch-thumb" />
                    </button>
                  </div>
                  <div className="audio-slider-row">
                    <input
                      id={sfxSliderId}
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={Math.round(sfxVolume * 100)}
                      onChange={(e) => {
                        resumeAudioOnGesture();
                        setSfxVolume(Number(e.target.value) / 100);
                      }}
                      className="audio-slider"
                      aria-label="Chimes and SFX volume"
                    />
                    <span className="audio-pct">{Math.round(sfxVolume * 100)}%</span>
                  </div>
                </div>
              </div>
            )}
          </div>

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
