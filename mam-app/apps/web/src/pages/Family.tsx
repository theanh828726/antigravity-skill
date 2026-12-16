import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronRight, Pencil, Plus, Settings } from 'lucide-react';
import { ageLabel, BLOOD_TYPE_LABEL, can, type Child, type Member, type Role } from '@mam/shared';
import { api, errorText } from '../lib/api';
import { useFamily, useStoreVersion } from '../lib/family';
import { useSession } from '../lib/session';
import { ddmmyyyy } from '../lib/format';
import { ChildForm } from '../components/family/ChildForm';
import { InvitePanel } from '../components/family/InvitePanel';
import { Avatar, Badge, Button, Card, Field, Input, Section, Segmented, Sheet, useToast } from '../components/ui';

const ROLE_LABEL: Record<Role, string> = { parent: 'Bố/Mẹ', caregiver: 'Người chăm' };

export function Family() {
  useStoreVersion();
  const { store, familyId, role, userId, members, children, today, sync, selectChild } = useFamily();
  const { me, selectFamily, refresh } = useSession();
  const toast = useToast();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [childSheet, setChildSheet] = useState<{ child: Child | null } | null>(null);
  const [member, setMember] = useState<Member | null>(null);
  const [renaming, setRenaming] = useState(false);
  const manage = can(role, 'manageFamily');

  useEffect(() => {
    if (params.get('them-be') && can(role, 'manageChildren')) {
      setChildSheet({ child: null });
      params.delete('them-be');
      setParams(params, { replace: true });
    }
  }, [params, setParams, role]);

  async function saveChild(c: Child) {
    await store.put('children', c);
    if (!childSheet?.child) selectChild(c.id);
    toast(childSheet?.child ? 'Đã lưu thông tin bé' : `Đã thêm bé ${c.name}`, 'success');
    setChildSheet(null);
  }

  return (
    <div className="pt-2">
      <div className="flex items-center justify-between gap-2 px-1 pt-2">
        <h1 className="text-[22px] font-bold tracking-tight">Gia đình</h1>
        <Link to="/cai-dat" className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-[15px] font-semibold text-leaf-deep hover:bg-leaf-soft">
          <Settings size={18} aria-hidden /> Cài đặt
        </Link>
      </div>

      <Card className="mt-3 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted">Tên gia đình</p>
          <p className="truncate text-[17px] font-semibold">{store.familyName || 'Gia đình'}</p>
        </div>
        {manage && (
          <Button size="sm" variant="secondary" onClick={() => setRenaming(true)} aria-label="Đổi tên gia đình">
            <Pencil size={16} aria-hidden /> Đổi tên
          </Button>
        )}
      </Card>
      {me && me.families.length > 1 && (
        <div className="mt-3">
          <Segmented
            label="Chọn gia đình"
            value={familyId}
            onChange={(id) => {
              selectFamily(id);
              nav('/');
            }}
            options={me.families.map((f) => ({ value: f.id, label: f.name }))}
          />
        </div>
      )}

      <Section title="Các bé" action={can(role, 'manageChildren') ? <Button size="sm" variant="ghost" onClick={() => setChildSheet({ child: null })}><Plus size={18} aria-hidden /> Thêm bé</Button> : undefined}>
        {children.length ? (
          <Card className="divide-y divide-line p-1">
            {children.map((c) => (
              <button key={c.id} disabled={!can(role, 'manageChildren')} onClick={() => setChildSheet({ child: c })} className="flex min-h-16 w-full items-center gap-3 rounded-xl px-3 py-2 text-left enabled:hover:bg-leaf-soft/60">
                <Avatar name={c.name} color={c.color} size={38} />
                <span className="flex-1">
                  <span className="block font-semibold">{c.name}</span>
                  <span className="block text-sm text-muted">
                    {ageLabel(c.birth_date, today)} · sinh {ddmmyyyy(c.birth_date)}
                    {c.blood_type && ` · ${`nhóm máu ${BLOOD_TYPE_LABEL[c.blood_type]}`.replaceAll(' ', '\u00a0')}`}
                  </span>
                  {c.allergies && <span className="block text-sm font-medium text-danger">Dị ứng: {c.allergies}</span>}
                </span>
                {can(role, 'manageChildren') && <ChevronRight size={18} className="text-muted" aria-hidden />}
              </button>
            ))}
          </Card>
        ) : (
          <p className="px-1 text-[15px] text-muted">Chưa có bé nào.</p>
        )}
      </Section>

      <Section title={`Thành viên (${members.length})`}>
        <Card className="divide-y divide-line p-1">
          {members.map((m) => {
            const editable = manage || m.user_id === userId;
            return (
              <button key={m.user_id} disabled={!editable} onClick={() => setMember(m)} className="flex min-h-16 w-full items-center gap-3 rounded-xl px-3 py-2 text-left enabled:hover:bg-leaf-soft/60">
                <Avatar name={m.nickname || m.name} color={m.color} size={38} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">
                    {m.nickname || m.name}
                    {m.user_id === userId && <span className="font-normal text-muted"> (bạn)</span>}
                  </span>
                  <span className="block truncate text-sm text-muted">{m.nickname ? `${m.name} · ` : ''}{m.email}</span>
                </span>
                <Badge tone={m.role === 'parent' ? 'leaf' : 'clay'}>{ROLE_LABEL[m.role]}</Badge>
              </button>
            );
          })}
        </Card>
      </Section>

      {manage && (
        <Section title="Mời người cùng chăm">
          <Card>
            <InvitePanel familyId={familyId} familyName={store.familyName} />
          </Card>
        </Section>
      )}

      <Link to="/bat-dau?moi=1" className="mt-6 flex min-h-12 items-center justify-center gap-2 rounded-full border border-dashed border-line text-[15px] font-semibold text-muted">
        <Plus size={18} aria-hidden /> Tạo gia đình khác
      </Link>

      <Sheet open={!!childSheet} onClose={() => setChildSheet(null)} title={childSheet?.child ? `Sửa thông tin ${childSheet.child.name}` : 'Thêm bé'}>
        {childSheet && <ChildForm familyId={familyId} initial={childSheet.child} submitLabel={childSheet.child ? 'Lưu' : 'Thêm bé'} onSubmit={saveChild} />}
      </Sheet>
      <MemberSheet member={member} onClose={() => setMember(null)} onChanged={async (left) => {
        if (left) {
          await refresh();
          nav('/', { replace: true });
        } else void sync.run();
      }} />
      <RenameSheet open={renaming} onClose={() => setRenaming(false)} />
    </div>
  );
}

function MemberSheet({ member, onClose, onChanged }: { member: Member | null; onClose: () => void; onChanged: (left: boolean) => void | Promise<void> }) {
  const { familyId, role, userId } = useFamily();
  const toast = useToast();
  const [nickname, setNickname] = useState('');
  const [memberRole, setMemberRole] = useState<Role>('caregiver');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (!member) return;
    setNickname(member.nickname ?? '');
    setMemberRole(member.role);
    setConfirm(false);
  }, [member]);
  if (!member) return null;
  const self = member.user_id === userId;
  const manage = can(role, 'manageFamily');

  async function save() {
    setBusy(true);
    try {
      await api.patch(`/api/families/${familyId}/members/${member!.user_id}`, { nickname: nickname.trim() || null, ...(manage && memberRole !== member!.role ? { role: memberRole } : {}) });
      toast('Đã lưu', 'success');
      await onChanged(false);
      onClose();
    } catch (e) {
      toast(errorText(e), 'error');
    } finally {
      setBusy(false);
    }
  }
  async function removeMember() {
    setBusy(true);
    try {
      await api.del(`/api/families/${familyId}/members/${member!.user_id}`);
      toast(self ? 'Bạn đã rời gia đình' : `Đã xoá ${member!.nickname || member!.name} khỏi gia đình`, 'success');
      onClose();
      await onChanged(self);
    } catch (e) {
      toast(errorText(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open onClose={onClose} title={member.nickname || member.name} footer={<Button size="lg" loading={busy} onClick={() => void save()}>Lưu</Button>}>
      <div className="flex flex-col gap-5">
        <Field label="Tên gọi trong nhà" hint="Ví dụ: Bà nội, Cô Hoa. Để trống để dùng tên tài khoản.">
          {(id) => <Input id={id} value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={30} placeholder={member.name} />}
        </Field>
        {manage && (
          <div>
            <p className="mb-1.5 text-[15px] font-medium">Vai trò</p>
            <Segmented label="Vai trò" value={memberRole} onChange={setMemberRole} options={[{ value: 'parent', label: 'Bố/Mẹ' }, { value: 'caregiver', label: 'Người chăm' }]} />
          </div>
        )}
        {(manage || self) && (
          <div className="border-t border-line pt-4">
            {confirm ? (
              <div className="flex flex-col gap-2">
                <p className="text-[15px]">{self ? 'Bạn sẽ không xem được dữ liệu của gia đình này nữa.' : 'Người này sẽ không xem được dữ liệu gia đình; các việc đang giao cho họ chuyển về “Chưa giao”.'}</p>
                <Button variant="danger" loading={busy} onClick={() => void removeMember()}>
                  {self ? 'Xác nhận rời gia đình' : 'Xác nhận xoá'}
                </Button>
                <Button variant="ghost" onClick={() => setConfirm(false)}>
                  Huỷ
                </Button>
              </div>
            ) : (
              <Button variant="ghost" className="w-full text-danger" onClick={() => setConfirm(true)}>
                {self ? 'Rời gia đình' : 'Xoá khỏi gia đình'}
              </Button>
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}

function RenameSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { store, familyId, sync } = useFamily();
  const { refresh } = useSession();
  const toast = useToast();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setName(store.familyName);
  }, [open, store]);
  async function save() {
    setBusy(true);
    try {
      await api.patch(`/api/families/${familyId}`, { name });
      await Promise.all([sync.run(), refresh()]);
      toast('Đã đổi tên gia đình', 'success');
      onClose();
    } catch (e) {
      toast(errorText(e), 'error');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet open={open} onClose={onClose} title="Đổi tên gia đình" footer={<Button size="lg" loading={busy} onClick={() => void save()}>Lưu</Button>}>
      <Field label="Tên gia đình">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />}</Field>
    </Sheet>
  );
}
