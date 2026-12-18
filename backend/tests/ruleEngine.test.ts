import { describe, expect, it } from 'vitest';
import {
  calculateAcademicScore,
  calculateAchievementScore,
  calculateApplicationCompleteness,
  calculateFinancialNeedScore,
  assignStudentSegments,
} from '../src/modules/rule-engine/rules.js';

describe('Rule-based scholarship intelligence', () => {
  it('scores academic boundaries and applies bounded backlog deductions', () => {
    expect(calculateAcademicScore({ cgpa: 9 }, { active_backlogs: 0, historical_backlogs: 0, attendance_percentage: 75 }, []).score).toBe(30);
    expect(calculateAcademicScore({ cgpa: 8 }, null, []).score).toBe(25);
    expect(calculateAcademicScore({ cgpa: 4 }, { active_backlogs: 2, historical_backlogs: 3, attendance_percentage: 50 }, []).score).toBe(0);
  });

  it('uses percentage when CGPA is unavailable', () => {
    expect(calculateAcademicScore({ percentage: 90 }, null, []).score).toBe(30);
  });

  it('scores financial need and per-capita adjustments', () => {
    expect(calculateFinancialNeedScore({ annual_family_income: 90000 }, { family_members_count: 5 }).score).toBeGreaterThanOrEqual(25);
    expect(calculateFinancialNeedScore({ annual_family_income: 600000 }, null).score).toBe(5);
  });

  it('deduplicates achievements and caps the category at 15', () => {
    const result = calculateAchievementScore([
      { title: 'Coding', achievement_level: 'National', verification_status: 'verified' },
      { title: 'Coding', achievement_level: 'National', verification_status: 'verified' },
      { title: 'Sports', achievement_level: 'International', verification_status: 'verified' },
    ]);
    expect(result.score).toBe(15);
  });

  it('handles document completeness states', () => {
    expect(calculateApplicationCompleteness(['marksheet'], [{ document_type: 'marksheet', verification_status: 'verified' }]).score).toBe(10);
    expect(calculateApplicationCompleteness(['marksheet', 'income_certificate'], [{ document_type: 'marksheet', verification_status: 'pending' }]).score).toBe(4);
    expect(calculateApplicationCompleteness(['marksheet'], []).score).toBe(0);
  });

  it('allows multiple segment memberships and leaves unmatched students unclassified', () => {
    const segmented = assignStudentSegments({
      student_id: '1',
      student_name: 'Test',
      student: { cgpa: 9.2, annual_family_income: 200000, percentage: null },
      additional: { active_backlogs: 0, attendance_percentage: 80, family_members_count: 5 },
      semesters: [{ semester_number: 1, cgpa: 7 }, { semester_number: 2, cgpa: 8 }],
      achievements: [{ title: 'Science', achievement_level: 'State', verification_status: 'verified' }],
    });
    expect(segmented.matching_segments).toContain('High Academic Performers');
    expect(segmented.matching_segments).toContain('Financially Needy Students');
    expect(segmented.matching_segments).toContain('Achievement-Oriented Students');

    const unclassified = assignStudentSegments({
      student_id: '2',
      student_name: 'No Match',
      student: { cgpa: 5, annual_family_income: 900000 },
      additional: { active_backlogs: 2, attendance_percentage: 60, family_members_count: 4 },
      semesters: [],
      achievements: [],
    });
    expect(unclassified.primary_segment).toBe('Unclassified');
  });
});
