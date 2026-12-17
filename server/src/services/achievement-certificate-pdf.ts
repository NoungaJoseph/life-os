import { PdfDocument } from './pdf-writer';

export interface AchievementCertificate {
  recipient: string;
  achievement: string;
  area: string;
  targetDays: number;
  completedDays: number;
  percentage: number;
  issuedOn: string;
  certificateId: string;
}

export function renderAchievementCertificatePdf(c: AchievementCertificate): Buffer {
  const pdf = new PdfDocument();
  pdf.rect(18, 18, 559, 806, { fill: '#F8FAFC', stroke: '#0F766E', lineWidth: 3 });
  pdf.rect(30, 30, 535, 782, { stroke: '#C9A24B', lineWidth: 1.4 });
  pdf.circle(297.5, 135, 48, { fill: '#CCFBF1', stroke: '#0F766E', lineWidth: 2 });
  pdf.circle(297.5, 135, 37, { stroke: '#C9A24B', lineWidth: 2 });
  pdf.text('MY', 297.5, 127, { size: 16, font: 'bold', color: '#0F766E', align: 'center' });
  pdf.text('LIFE OS', 297.5, 147, { size: 10, font: 'bold', color: '#0F766E', align: 'center' });
  pdf.text('CERTIFICATE OF ACHIEVEMENT', 297.5, 225, { size: 25, font: 'serif', color: '#0F172A', align: 'center' });
  pdf.line(150, 246, 445, 246, '#C9A24B', 1.5);
  pdf.text('PROUDLY PRESENTED TO', 297.5, 285, { size: 10, font: 'bold', color: '#64748B', align: 'center' });
  pdf.text(c.recipient || 'MY LIFE OS MEMBER', 297.5, 335, { size: 28, font: 'serif', color: '#0F766E', align: 'center' });
  pdf.line(105, 354, 490, 354, '#CBD5E1', 1);
  pdf.wrappedText(`For demonstrating outstanding commitment and completing ${c.percentage}% of the personal transformation goal`, 110, 397, 375,
    { size: 13, color: '#334155', lineHeight: 21, maxLines: 3 });
  pdf.text(c.achievement, 297.5, 480, { size: 20, font: 'bold', color: '#0F172A', align: 'center' });
  pdf.text(c.area, 297.5, 510, { size: 11, color: '#64748B', align: 'center' });
  pdf.rect(115, 555, 365, 78, { fill: '#ECFDF5', stroke: '#99F6E4', lineWidth: 1 });
  pdf.text(`${c.completedDays} OF ${c.targetDays} DAYS COMPLETED`, 297.5, 588, { size: 16, font: 'bold', color: '#0F766E', align: 'center' });
  pdf.text('Consistency. Courage. Personal growth.', 297.5, 613, { size: 10, color: '#475569', align: 'center' });
  pdf.line(82, 714, 225, 714, '#64748B', 1);
  pdf.line(370, 714, 513, 714, '#64748B', 1);
  pdf.text(c.issuedOn, 153.5, 735, { size: 10, color: '#334155', align: 'center' });
  pdf.text('MY LIFE OS', 441.5, 735, { size: 10, font: 'bold', color: '#334155', align: 'center' });
  pdf.text('DATE ISSUED', 153.5, 753, { size: 8, color: '#94A3B8', align: 'center' });
  pdf.text('VERIFIED ACHIEVEMENT', 441.5, 753, { size: 8, color: '#94A3B8', align: 'center' });
  pdf.text(`Certificate ID: ${c.certificateId}`, 297.5, 790, { size: 8, color: '#94A3B8', align: 'center' });
  return pdf.toBuffer();
}
