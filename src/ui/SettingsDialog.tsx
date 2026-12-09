import { useCallback, useId, useState, type RefObject } from 'react';
import { Check, Copy, Download, RotateCcw, Settings, Upload, X } from 'lucide-react';
import { useGameStore } from '../game/store';
import { useDialogLightDismiss } from './useDialogLightDismiss';

export function SettingsDialog({ dialogRef }: { dialogRef: RefObject<HTMLDialogElement | null> }) {
  const titleId = useId();
  const exportInputId = useId();
  const importInputId = useId();

  const exportSaveString = useGameStore((s) => s.exportSaveString);
  const importSaveString = useGameStore((s) => s.importSaveString);
  const resetSave = useGameStore((s) => s.resetSave);

  const [exportedText, setExportedText] = useState('');
  const [copied, setCopied] = useState(false);
  const [importText, setImportText] = useState('');
  const [importFeedback, setImportFeedback] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  const handleClose = useCallback(() => {
    setConfirmingReset(false);
    setCopied(false);
    setImportFeedback(null);
    setResetDone(false);
  }, []);

  useDialogLightDismiss(dialogRef, handleClose);

  const handleExport = async () => {
    const saveStr = exportSaveString();
    setExportedText(saveStr);
    setResetDone(false);
    try {
      await navigator.clipboard.writeText(saveStr);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(false);
    }
  };

  const handleImport = () => {
    const result = importSaveString(importText);
    if (result.ok) {
      setImportFeedback({ kind: 'success', text: 'Save imported and tea room restored.' });
      setImportText('');
      setConfirmingReset(false);
      setResetDone(false);
    } else {
      setImportFeedback({ kind: 'error', text: result.error });
    }
  };

  const handleConfirmReset = () => {
    resetSave();
    setConfirmingReset(false);
    setExportedText('');
    setImportFeedback(null);
    setResetDone(true);
  };

  return (
    <dialog
      ref={dialogRef}
      className="ceremony-dialog settings-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog-header-row">
        <div className="dialog-title-group">
          <Settings size={19} className="dialog-title-icon" />
          <h1 id={titleId} className="dialog-title">
            Tea Room Settings
          </h1>
        </div>
        <button
          type="button"
          className="icon-btn"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close settings"
        >
          <X size={18} />
        </button>
      </div>

      <section className="settings-section">
        <div className="settings-section-head">
          <h2>Export Save</h2>
          <button type="button" className="btn-secondary btn-compact" onClick={handleExport}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span>{copied ? 'Copied!' : 'Copy Save String'}</span>
          </button>
        </div>
        <p className="settings-hint">
          Creates a portable save string of your tea, upgrades, journal, and keepsakes.
        </p>
        {exportedText && (
          <div className="export-box">
            <label htmlFor={exportInputId} className="sr-only">
              Exported save string
            </label>
            <input
              id={exportInputId}
              type="text"
              readOnly
              value={exportedText}
              className="save-field"
              onFocus={(e) => e.currentTarget.select()}
            />
          </div>
        )}
      </section>

      <section className="settings-section">
        <label htmlFor={importInputId} className="settings-label">
          <Upload size={14} /> Import Save
        </label>
        <textarea
          id={importInputId}
          rows={3}
          value={importText}
          onChange={(e) => {
            setImportText(e.target.value);
            if (importFeedback) setImportFeedback(null);
          }}
          placeholder="Paste a KAC1:... save string or JSON save here"
          className="save-textarea"
        />
        <div className="settings-import-row">
          <button
            type="button"
            className="btn-primary btn-compact"
            disabled={!importText.trim()}
            onClick={handleImport}
          >
            <Download size={14} />
            <span>Load Save</span>
          </button>
          {importFeedback && (
            <span
              className={`settings-feedback ${importFeedback.kind === 'error' ? 'is-error' : 'is-success'}`}
              role="status"
            >
              {importFeedback.text}
            </span>
          )}
        </div>
      </section>

      <section className="settings-section danger-zone">
        {!confirmingReset ? (
          <div className="danger-row">
            <div>
              <h2>Reset Tea Room</h2>
              <p className="settings-hint">
                Clears all Tea, upgrades, journal records, and ceremony keepsakes.
              </p>
            </div>
            <button
              type="button"
              className="btn-ghost-danger"
              onClick={() => {
                setConfirmingReset(true);
                setResetDone(false);
              }}
            >
              <RotateCcw size={14} /> Reset Tea Room
            </button>
          </div>
        ) : (
          <div className="reset-confirm-box" role="alert">
            <p className="reset-confirm-text">
              Start completely fresh? All current Tea, upgrades, Tea Journal entries, and Aroma
              keepsakes will be erased.
            </p>
            <div className="reset-confirm-actions">
              <button
                type="button"
                className="btn-secondary btn-compact"
                onClick={() => setConfirmingReset(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-danger-solid btn-compact"
                onClick={handleConfirmReset}
              >
                Confirm Reset
              </button>
            </div>
          </div>
        )}
        {resetDone && (
          <span className="settings-feedback is-success" role="status">
            Tea room has been reset to a fresh kettle.
          </span>
        )}
      </section>

      <form method="dialog" className="dialog-actions dialog-actions-end">
        <button type="submit" value="cancel" className="btn-secondary" autoFocus>
          Done
        </button>
      </form>
    </dialog>
  );
}
