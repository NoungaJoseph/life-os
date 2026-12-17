import assert from 'node:assert/strict';
import test from 'node:test';
import { renderAchievementCertificatePdf } from './achievement-certificate-pdf';

test('renders a professional achievement certificate as a valid PDF', () => {
  const pdf = renderAchievementCertificatePdf({
    recipient: 'Ada Example', achievement: 'Leave smoking behind', area: 'Health and Wellbeing',
    targetDays: 90, completedDays: 81, percentage: 90, issuedOn: '2026-12-17', certificateId: 'ABC12345-XYZ67890',
  });
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
  assert.ok(pdf.length > 3_000);
});
