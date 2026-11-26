import type { PoolClient } from 'pg';
import { localMonthSql, localYearMonth } from './tz.js';

type Db = Pick<PoolClient, 'query'>;

export interface BudgetLineIn { categoryId: number | null; amount: number; vatRate: number }
export interface BudgetRow {
  categoryId: number;
  categoryName: string;
  categoryNameVi: string | null;
  budget: number | null;      // null = chưa lập ngân sách => không kiểm soát
  actual: number;             // đã duyệt + đã chi trong tháng
  pending: number;            // đang chờ duyệt (cam kết)
  thisRequest: number;
  remaining: number | null;   // budget - actual - pending (chưa tính phiếu này)
  projected: number | null;   // actual + pending + thisRequest
  utilization: number | null; // projected / budget
  exceeded: boolean;
  block: boolean;
  blocked: boolean;           // exceeded && block
}

const lineTotal = (l: BudgetLineIn) => Math.round(l.amount * (1 + l.vatRate / 100));

/**
 * So sánh các dòng của một phiếu với ngân sách tháng của (công ty, phòng ban, hạng mục).
 * Tháng tính theo thời điểm gửi (hoặc hiện tại với phiếu chưa gửi).
 */
export async function budgetStatus(db: Db, o: {
  companyId: number; departmentId: number | null; lines: BudgetLineIn[]; excludeId?: number | null; at?: Date | string | null;
}): Promise<BudgetRow[]> {
  if (!o.departmentId) return [];
  const at = o.at ? new Date(o.at) : new Date();
  const { year, month } = localYearMonth(at);

  const byCat = new Map<number, number>();
  for (const l of o.lines) {
    if (!l.categoryId) continue;
    byCat.set(l.categoryId, (byCat.get(l.categoryId) ?? 0) + lineTotal(l));
  }
  if (!byCat.size) return [];

  const rows = (await db.query(
    `SELECT ec.id AS category_id, ec.name, ec.name_vi, b.amount AS budget, COALESCE(b.block_on_exceed, FALSE) AS block,
            COALESCE(u.actual, 0) AS actual, COALESCE(u.pending, 0) AS pending
       FROM expense_categories ec
       LEFT JOIN budgets b ON b.company_id=$1 AND b.department_id=$2 AND b.category_id=ec.id AND b.year=$4 AND b.month=$5
       LEFT JOIN LATERAL (
         SELECT sum(round(l.amount * (1 + l.vat_rate/100))) FILTER (WHERE pr.status IN ('approved','paid')) AS actual,
                sum(round(l.amount * (1 + l.vat_rate/100))) FILTER (WHERE pr.status = 'pending') AS pending
           FROM request_lines l JOIN payment_requests pr ON pr.id=l.request_id
          WHERE l.category_id=ec.id AND pr.company_id=$1 AND pr.department_id=$2
            AND pr.status IN ('pending','approved','paid')
            AND ${localMonthSql('pr.submitted_at')} = make_date($4,$5,1)
            AND ($6::int IS NULL OR pr.id <> $6)
       ) u ON TRUE
      WHERE ec.id = ANY($3)`,
    [o.companyId, o.departmentId, [...byCat.keys()], year, month, o.excludeId ?? null],
  )).rows as any[];

  return rows.map((r) => {
    const budget = r.budget === null ? null : Number(r.budget);
    const actual = Number(r.actual);
    const pending = Number(r.pending);
    const thisRequest = byCat.get(r.category_id) ?? 0;
    const projected = budget === null ? null : actual + pending + thisRequest;
    const exceeded = budget !== null && projected! > budget;
    return {
      categoryId: r.category_id, categoryName: r.name, categoryNameVi: r.name_vi,
      budget, actual, pending, thisRequest,
      remaining: budget === null ? null : budget - actual - pending,
      projected, utilization: budget ? projected! / budget : null,
      exceeded, block: !!r.block, blocked: exceeded && !!r.block,
    };
  });
}
