import { Router } from 'express';

function legalLayout(title: string, subtitle: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title} — MY LIFE OS</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #ECEAE3; color: #181B17; margin: 0; padding: 24px 16px; line-height: 1.6; }
    main { max-width: 760px; margin: 0 auto; background: #F8F7F2; border: 1px solid #CFCDC3; border-radius: 12px; padding: 32px; }
    .eyebrow { color: #A9803D; font-size: 12px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; margin-bottom: 6px; }
    h1 { margin: 0 0 8px; font-size: 28px; color: #181B17; }
    .sub { color: #686E65; font-size: 14px; margin: 0 0 24px; padding-bottom: 16px; border-bottom: 1px solid #CFCDC3; }
    h2 { font-size: 18px; margin-top: 24px; margin-bottom: 8px; color: #20241F; }
    ul { padding-left: 20px; }
    li { margin-bottom: 6px; }
    footer { margin-top: 28px; padding-top: 16px; border-top: 1px solid #CFCDC3; font-size: 13px; color: #686E65; }
    a { color: #2F7969; }
  </style>
</head>
<body>
  <main>
    <div class="eyebrow">MY LIFE OS</div>
    <h1>${title}</h1>
    <p class="sub">${subtitle}</p>
    ${bodyHtml}
    <footer>
      <a href="/">Overview</a> &middot; <a href="/privacy">Privacy Policy</a> &middot; <a href="/terms">Terms of Use</a>
    </footer>
  </main>
</body>
</html>`;
}

export function renderHomeHtml(): string {
  return legalLayout(
    'Personal Life Planning & Goal Savings',
    'Android & iOS mobile application (Cameroon · XAF) helping individuals organize daily routines, build lasting habits, and lock savings toward real-life goals.',
    `
    <h2>1. What MY LIFE OS Does</h2>
    <ul>
      <li><strong>Daily planning &amp; check-ins:</strong> Morning priorities, meal planning, calendar event reminders (1 week, 2 days, 1 day before), and 10:00 PM evening rundowns to review today and prepare tomorrow.</li>
      <li><strong>Goals &amp; habits accountability:</strong> Structured annual/monthly/weekly goals, habit streaks, and personal transformation check-ins (including daily quit-habit tracking with streak milestones).</li>
      <li><strong>Budgeting &amp; reports:</strong> Income, expense, and debt tracking with bilingual (English / French) monthly PDF progress reports.</li>
    </ul>

    <h2>2. How Wallet Deposits, Goal-Locked Savings &amp; Withdrawals Work</h2>
    <ul>
      <li><strong>Mobile Money deposits (MTN Mobile Money &amp; Orange Money):</strong> Users top up their personal MY LIFE OS wallet in XAF via MTN Mobile Money or Orange Money. A transparent 3.5% processing fee is added upfront at checkout so 100% of the user&rsquo;s chosen savings amount is credited to their wallet.</li>
      <li><strong>Personal, Goal Vault &amp; non-rotating group/family savings:</strong> Users allocate funds from their wallet into specific savings goals, Goal Vault priorities, or non-rotating Group/Family savings challenges. Funds remain locked strictly for the user&rsquo;s own target amount or group end date and unlock automatically to their wallet when reached. <em>MY LIFE OS does not operate rotating payouts (tontines) or peer lending: every user saves only their own funds.</em></li>
      <li><strong>Free Mobile Money withdrawals (0% fee):</strong> Users can withdraw any available (unlocked) wallet balance directly back to their MTN Mobile Money or Orange Money phone number at 0% withdrawal fee via automated disbursements.</li>
    </ul>

    <h2>3. Security &amp; Compliance</h2>
    <ul>
      <li>Double-entry integer-only XAF wallet ledger with immutable transaction entries, PostgreSQL Row-Level Security (RLS), and server-side webhook status re-verification.</li>
      <li>4-digit hashed app PIN, active device session controls, full in-app JSON data export, and immediate in-app account deletion.</li>
    </ul>

    <h2>4. Résumé en français</h2>
    <p><strong>MY LIFE OS</strong> est une application mobile Android et iOS (Cameroun · FCFA) dédiée à l&rsquo;organisation personnelle, au suivi des objectifs et habitudes, et à l&rsquo;épargne bloquée par objectif. Les utilisateurs alimentent leur portefeuille via <strong>MTN Mobile Money</strong> et <strong>Orange Money</strong> (frais transparents de 3,5&nbsp;% affichés avant validation), épargnent vers leurs propres objectifs personnels, familiaux ou de groupe non rotatifs, et retirent leurs fonds débloqués sans frais (0&nbsp;%) vers leur numéro Mobile Money.</p>
    `,
  );
}

export function renderPrivacyHtml(): string {
  return legalLayout(
    'Privacy Policy / Politique de confidentialité',
    'Effective November 2026 — MY LIFE OS respects your privacy and keeps you in full control of your data.',
    `
    <h2>1. Information We Collect</h2>
    <ul>
      <li><strong>Account information:</strong> Name, email address, phone number, language, timezone, and currency preference.</li>
      <li><strong>Personal planning &amp; life records:</strong> Goals, tasks, habits, evening &amp; morning plans, daily reviews, journal entries, food logs, workout logs, reading sessions, personal transformation reflections, and manual income/expense/budget/debt entries.</li>
      <li><strong>Wallet &amp; savings records:</strong> Internal wallet ledger transactions, Goal Vault allocations, group savings contributions, and payment status metadata needed to reconcile deposits/withdrawals.</li>
      <li><strong>Device security &amp; notifications:</strong> Device identifier/platform for active session management and Expo push tokens (when you explicitly enable notifications). Your 4-digit PIN is hashed securely and never stored in plaintext.</li>
      <li><strong>Optional Android Screen Time permissions:</strong> Only when you enable Screen Time limits on Android, <em>Usage Access</em> reads app usage totals and the <em>Accessibility Service</em> detects only which foreground app package is currently open so it can show your block overlay. It never reads messages, passwords, or screen content.</li>
    </ul>

    <h2>2. How We Use &amp; Protect Your Data</h2>
    <ul>
      <li>All personal tables are protected by PostgreSQL Row-Level Security (RLS), scoped strictly to your authenticated account.</li>
      <li>We never sell your personal data and never display third-party advertising.</li>
      <li>When optional AI coaching is enabled, only summary activity numbers are sent unless you explicitly tap <em>Reflect with AI</em> on an entry.</li>
    </ul>

    <h2>3. Data Export &amp; Account Deletion</h2>
    <p>You stay in control of everything you record:</p>
    <ul>
      <li><strong>Export your data:</strong> Open <strong>Settings &rarr; Export my data</strong> in the app to download a complete JSON copy at any time.</li>
      <li><strong>Delete your account &amp; data:</strong> Open <strong>Settings &rarr; Delete account</strong> inside the app and type <code>DELETE</code>. Your authentication account and all associated database records are permanently removed immediately.</li>
    </ul>

    <h2>4. Résumé en français</h2>
    <p>MY LIFE OS protège vos données personnelles par chiffrement, contrôle d'accès strict (RLS) et code PIN. Vos journaux restent privés, aucune donnée n'est vendue à des tiers, le service d'accessibilité Android (facultatif) lit uniquement l'application active sans jamais lire le contenu de l'écran, et vous pouvez exporter ou supprimer définitivement votre compte depuis <strong>Paramètres</strong> à tout moment.</p>
    `,
  );
}

export function renderTermsHtml(): string {
  return legalLayout(
    'Terms of Use / Conditions d’utilisation',
    'Effective November 2026 — Guidelines for using MY LIFE OS.',
    `
    <h2>1. Personal Productivity &amp; Budgeting Tool</h2>
    <p>MY LIFE OS provides personal goal planning, habit tracking, journaling, monthly visual reports, and manual financial tracking. Financial entries you log manually reflect what you enter.</p>

    <h2>2. Goal Vault &amp; Locked Savings Groups</h2>
    <p>When you opt into Goal Vault or Group Savings locks, you acknowledge the lock rules explained before confirmation (funds remain allocated to their selected goal or group end date according to the rules you accepted).</p>

    <h2>3. No Medical, Legal, or Financial Advice</h2>
    <p>Insights, streak statistics, monthly reports, and optional AI coaching are informational tools only and do not constitute medical, psychological, legal, or licensed financial advice.</p>

    <h2>4. Account Responsibility</h2>
    <p>Keep your password and 4-digit app PIN confidential, and manage signed-in devices from <strong>Profile &rarr; Devices and sessions</strong>. You may stop using the service or delete your account permanently at any time in Settings.</p>
    `,
  );
}

export const legalRouter = Router();

legalRouter.get('/', (_req, res) => {
  res.status(200).type('html').send(renderHomeHtml());
});

legalRouter.get('/privacy', (_req, res) => {
  res.status(200).type('html').send(renderPrivacyHtml());
});

legalRouter.get('/terms', (_req, res) => {
  res.status(200).type('html').send(renderTermsHtml());
});
