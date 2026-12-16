import { Link } from 'react-router-dom';
import { ArrowLeft, Printer } from 'lucide-react';
import { ageLabel, BLOOD_TYPE_LABEL, buildVaccineBook, VACCINE_DISCLAIMER, VACCINE_STATUS_LABEL } from '@mam/shared';
import { useFamily, useStoreVersion } from '../lib/family';
import { cm, ddmmyyyy, kg } from '../lib/format';
import { Button } from '../components/ui';

/** Sổ tiêm chủng khổ A4 để in hoặc lưu PDF */
export function VaccinePrint() {
  useStoreVersion();
  const { store, child, today } = useFamily();
  if (!child) return null;
  const plan = buildVaccineBook(child.birth_date, store.all('child_vaccinations').filter((v) => v.child_id === child.id), today);

  return (
    <div className="mx-auto max-w-[210mm] bg-white px-6 py-6 text-[13px] text-black print:p-0">
      <div className="mb-5 flex items-center justify-between print:hidden">
        <Link to="/tiem-chung" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-leaf-deep">
          <ArrowLeft size={20} aria-hidden /> Quay lại
        </Link>
        <Button onClick={() => window.print()}>
          <Printer size={18} aria-hidden /> In / Lưu PDF
        </Button>
      </div>
      <header className="flex items-start justify-between border-b-2 border-black pb-3">
        <div>
          <h1 className="text-xl font-bold">Sổ tiêm chủng</h1>
          <p className="mt-1">
            Bé: <b>{child.name}</b> · Ngày sinh: {ddmmyyyy(child.birth_date)} · {ageLabel(child.birth_date, today)}
            {child.birth_weight_g ? ` · Cân nặng lúc sinh: ${kg(child.birth_weight_g)}` : ''}
            {child.birth_length_mm ? ` · Chiều dài lúc sinh: ${cm(child.birth_length_mm)}` : ''}
            {child.blood_type ? ` · Nhóm máu: ${BLOOD_TYPE_LABEL[child.blood_type]}` : ''}
          </p>
          {child.allergies && (
            <p className="mt-1">
              <b>Dị ứng:</b> {child.allergies}
            </p>
          )}
        </div>
        <div className="text-right">
          <p className="font-semibold">Mầm</p>
          <p>In ngày {ddmmyyyy(today)}</p>
        </div>
      </header>
      <div className="mt-4 overflow-x-auto print:overflow-visible">
      <table className="w-full min-w-[640px] border-collapse print:min-w-0">
        <thead>
          <tr className="text-left">
            {['Mốc tuổi', 'Mũi tiêm', 'Ngày', 'Trạng thái', 'Vắc xin · Lô · Nơi tiêm', 'Ghi chú'].map((h) => (
              <th key={h} scope="col" className="border border-gray-400 bg-gray-100 px-2 py-1.5 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {plan.map((p) => (
            <tr key={p.key} className="break-inside-avoid align-top">
              <td className="border border-gray-400 px-2 py-1.5 whitespace-nowrap">{p.group}</td>
              <td className="border border-gray-400 px-2 py-1.5">{p.title}</td>
              <td className="border border-gray-400 px-2 py-1.5 whitespace-nowrap tabular">{ddmmyyyy(p.date)}</td>
              <td className="border border-gray-400 px-2 py-1.5 whitespace-nowrap">{VACCINE_STATUS_LABEL[p.status]}</td>
              <td className="border border-gray-400 px-2 py-1.5">{[p.record.vaccine_brand, p.record.lot_no, p.record.place].filter(Boolean).join(' · ')}</td>
              <td className="border border-gray-400 px-2 py-1.5">{p.record.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      <footer className="mt-4 text-[11px] text-gray-700">
        <p>{VACCINE_DISCLAIMER}</p>
        <p>Sổ do gia đình tự nhập từ sổ tiêm chủng của bé. Ngày của lịch hẹn là ngày dự kiến.</p>
      </footer>
    </div>
  );
}
