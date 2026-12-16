import { canEditLog, LOG_LABEL, type CareLog } from '@mam/shared';
import { ChevronRight } from 'lucide-react';
import { useFamily } from '../../lib/family';
import { hhmm } from '../../lib/format';
import { TypeIcon } from '../icons';
import { cx } from '../ui';
import { logSummary } from './QuickLogSheet';

/** Một dòng nhật ký; bấm để sửa nếu có quyền */
export function LogRow({ log, onEdit }: { log: CareLog; onEdit: (l: CareLog) => void }) {
  const { role, userId, memberOf } = useFamily();
  const editable = canEditLog(role, userId, log);
  const by = memberOf(log.created_by);
  const body = (
    <>
      <TypeIcon type={log.type} size={18} />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{LOG_LABEL[log.type]}</span>
        <span className="block truncate text-sm text-muted">
          {logSummary(log)}
          {log.note ? ` · ${log.note}` : ''}
        </span>
      </span>
      <span className="flex flex-col items-end gap-0.5">
        <span className="tabular text-[15px] font-medium">{hhmm(log.started_at)}</span>
        {by && <span className="max-w-24 truncate text-xs text-muted">{by.nickname || by.name}</span>}
      </span>
      {editable && <ChevronRight size={18} className="text-muted" aria-hidden />}
    </>
  );
  const cls = 'flex min-h-16 w-full items-center gap-3 px-3 py-2 text-left';
  return editable ? (
    <button className={cx(cls, 'rounded-2xl hover:bg-leaf-soft/60')} onClick={() => onEdit(log)} aria-label={`Sửa ${LOG_LABEL[log.type]} lúc ${hhmm(log.started_at)}`}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}
