import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useT } from '../lib/i18n';
import { Button, ErrorBox, Modal, PinInput, Textarea } from './ui';

export type NoteMode = 'none' | 'optional' | 'required';

/** Confirms a sensitive action with the user's 6-digit PIN (and an optional/required note). */
export function PinModal({ open, onClose, title, desc, confirmLabel, danger, noteMode = 'none', onConfirm }: {
  open: boolean; onClose: () => void; title: string; desc?: string; confirmLabel: string; danger?: boolean;
  noteMode?: NoteMode; onConfirm: (pin: string, note: string) => Promise<void>;
}) {
  const t = useT();
  const { me } = useAuth();
  const [pin, setPin] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) { setPin(''); setNote(''); setErr(''); setBusy(false); }
  }, [open]);

  const ready = pin.length === 6 && (noteMode !== 'required' || note.trim().length > 0);

  async function go() {
    setBusy(true); setErr('');
    try {
      await onConfirm(pin, note.trim());
    } catch (e: any) {
      setErr(e.message);
      setPin('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={() => !busy && onClose()} title={title}
      footer={<>
        <Button variant="secondary" onClick={onClose} disabled={busy}>{t('Cancel')}</Button>
        <Button variant={danger ? 'danger' : 'primary'} className={danger ? '!bg-red-600 !text-white !ring-0 hover:!bg-red-700' : ''} loading={busy} disabled={!ready || !me?.hasPin} onClick={go}>{confirmLabel}</Button>
      </>}>
      <div className="space-y-4">
        {desc && <p className="text-sm text-slate-600">{desc}</p>}
        {noteMode !== 'none' && (
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium text-slate-700">
              {t('Note')} {noteMode === 'required' ? <span className="text-red-500">*</span> : <span className="font-normal text-slate-400">({t('optional')})</span>}
            </span>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000}
              placeholder={noteMode === 'required' ? t('Explain the reason so the requester can act on it') : t('Add a comment (optional)')} />
          </label>
        )}
        {!me?.hasPin ? (
          <div className="rounded-xl bg-amber-50 p-3.5 text-sm text-amber-900 ring-1 ring-amber-200">
            {t('You have not set up a PIN yet.')} <Link to="/profile" className="font-semibold underline">{t('Set up PIN')}</Link>
          </div>
        ) : (
          <div>
            <p className="mb-2.5 flex items-center justify-center gap-1.5 text-[13px] font-medium text-slate-700"><ShieldCheck className="size-4 text-brand-600" /> {t('Enter your 6-digit PIN to confirm')}</p>
            <PinInput value={pin} onChange={setPin} autoFocus disabled={busy} />
          </div>
        )}
        {err && <ErrorBox message={err} />}
      </div>
    </Modal>
  );
}
