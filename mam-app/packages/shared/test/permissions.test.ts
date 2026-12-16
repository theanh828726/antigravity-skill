import { describe, expect, it } from 'vitest';
import { canEditLog, can } from '../src/permissions';

describe('quyền', () => {
  it('parent sửa mọi bản ghi, caregiver chỉ bản ghi của mình', () => {
    expect(canEditLog('parent', 1, { created_by: 2 })).toBe(true);
    expect(canEditLog('caregiver', 2, { created_by: 2 })).toBe(true);
    expect(canEditLog('caregiver', 2, { created_by: 1 })).toBe(false);
  });
  it('ma trận quyền theo spec mục 5', () => {
    expect(can('caregiver', 'manageTasks')).toBe(false);
    expect(can('caregiver', 'markTaskDone')).toBe(true);
    expect(can('caregiver', 'editVaccines')).toBe(false);
    expect(can('caregiver', 'manageFamily')).toBe(false);
    expect(can('parent', 'editVaccines')).toBe(true);
  });
});
