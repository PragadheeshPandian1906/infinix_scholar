import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { analyzeScholarshipGap, evaluateEligibility } from '../src/services/eligibilityService.js';
import { computeApplicationRisk } from '../src/services/notificationService.js';
import { computeProfileCompletion } from '../src/services/profileService.js';
import { getScholarshipRecommendations } from '../src/services/recommendationService.js';
import { ScholarshipRecord } from '../src/types/domain.js';

const sampleScholarship: ScholarshipRecord = {
  id: '11111111-1111-4111-8111-111111111101',
  name: 'ABC Merit Scholarship',
  provider: 'Demo Foundation',
  description: 'STEM merit scholarship',
  category: 'Merit-Based',
  award_amount: 50000,
  award_currency: 'INR',
  eligibility_criteria: {},
  min_cgpa: 8.0,
  min_percentage: 80,
  max_family_income: 300000,
  eligible_courses: ['B.Tech', 'Computer Science'],
  eligible_states: ['Tamil Nadu'],
  eligible_academic_years: [2, 3, 4],
  required_documents: ['income_certificate', 'marksheet', 'identity_proof'],
  opening_date: '2026-10-01',
  deadline: '2099-12-31',
  official_url: 'https://example.org',
  application_steps: 'Apply online',
  is_active: true,
  is_demo: true,
  data_source: 'demo_sample',
};

describe('Deterministic Eligibility Engine', () => {
  it('returns eligible when all criteria pass', () => {
    const res = evaluateEligibility(
      {
        cgpa: 9.2,
        annual_family_income: 250000,
        degree: 'B.Tech',
        department: 'Computer Science',
        state: 'Tamil Nadu',
        current_year: 3,
      },
      sampleScholarship,
      new Date('2026-12-01'),
    );
    expect(res.status).toBe('eligible');
    expect(res.failedReasons).toHaveLength(0);
    expect(res.missingProfileFields).toHaveLength(0);
  });

  it('returns not_eligible when CGPA or income fails', () => {
    const res = evaluateEligibility(
      {
        cgpa: 7.2,
        annual_family_income: 450000,
        degree: 'B.Tech',
        department: 'Computer Science',
        state: 'Tamil Nadu',
        current_year: 3,
      },
      sampleScholarship,
      new Date('2026-12-01'),
    );
    expect(res.status).toBe('not_eligible');
    expect(res.failedReasons.length).toBeGreaterThanOrEqual(2);
  });

  it('returns incomplete instead of assuming eligibility when fields are missing', () => {
    const res = evaluateEligibility(
      {
        cgpa: 9.0,
        degree: 'B.Tech',
        department: 'Computer Science',
        state: 'Tamil Nadu',
        current_year: 3,
      },
      sampleScholarship,
      new Date('2026-12-01'),
    );
    expect(res.status).toBe('incomplete');
    expect(res.missingProfileFields).toContain('annual_family_income');
  });
});

describe('Scholarship Gap Analyzer', () => {
  it('identifies missing documents and missing profile fields without suggesting falsification', () => {
    const gap = analyzeScholarshipGap(
      {
        cgpa: 8.8,
        degree: 'B.Tech',
        department: 'Computer Science',
        state: 'Tamil Nadu',
        current_year: 3,
      },
      sampleScholarship,
      ['marksheet'],
    );
    expect(gap.eligibilityStatus).toBe('incomplete');
    expect(gap.missingProfileFields).toContain('annual_family_income');
    expect(gap.missingDocuments).toEqual(['income_certificate', 'identity_proof']);
    expect(gap.nextSteps.length).toBeGreaterThan(0);
  });
});

describe('Profile Completion & Risk Indicator', () => {
  it('computes profile completion accurately', () => {
    const empty = computeProfileCompletion('', null, null);
    expect(empty).toBe(0);
    const partial = computeProfileCompletion('Ananya', '9876543210', {
      state: 'Tamil Nadu',
      degree: 'B.Tech',
      cgpa: 9.1,
    });
    expect(partial).toBeGreaterThan(20);
    expect(partial).toBeLessThan(100);
  });

  it('flags high risk when deadline is near and required documents are missing', () => {
    const soon = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    const risk = computeApplicationRisk({
      deadline: soon,
      requiredDocuments: ['income_certificate', 'marksheet'],
      attachedDocumentTypes: ['marksheet'],
      profileCompletion: 65,
    });
    expect(risk.riskLevel).toBe('high');
  });
});

describe('Recommendation Fallback & Route Protection', () => {
  it('ranks eligible scholarships above ineligible ones via backend fallback when ML is offline', async () => {
    const ineligibleSch: ScholarshipRecord = {
      ...sampleScholarship,
      id: '22222222-2222-4222-8222-222222222202',
      name: 'Other State Grant',
      eligible_states: ['Kerala'],
    };
    const res = await getScholarshipRecommendations(
      'Ananya',
      {
        cgpa: 9.1,
        annual_family_income: 200000,
        degree: 'B.Tech',
        department: 'Computer Science',
        state: 'Tamil Nadu',
        current_year: 3,
      },
      [ineligibleSch, sampleScholarship],
      ['marksheet'],
    );
    expect(res.recommendations).toHaveLength(2);
    expect(res.recommendations[0].scholarship_id).toBe(sampleScholarship.id);
    expect(res.recommendations[0].eligibility_status).toBe('eligible');
  });

  it('blocks unauthenticated access to protected routes', async () => {
    const app = createApp();
    const res1 = await request(app).get('/api/profile');
    expect(res1.status).toBe(401);

    const res2 = await request(app).get('/api/admin/overview');
    expect(res2.status).toBe(401);

    const res3 = await request(app).post('/api/applications/draft').send({});
    expect(res3.status).toBe(401);
  });
});
