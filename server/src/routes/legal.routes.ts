import { Router } from 'express';

function legalLayout(title: string, subtitle: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title} — MY LIFE OS</title>
<style>
body{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;background:#ECEAE3;color:#181B17;margin:0;padding:24px 16px;line-height:1.65}main{max-width:820px;margin:0 auto;background:#F8F7F2;border:1px solid #CFCDC3;border-radius:14px;padding:clamp(24px,5vw,42px)}.eyebrow{color:#A9803D;font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;margin:0 0 8px}h1{margin:0 0 8px;font-size:clamp(28px,5vw,38px);color:#181B17}.sub{color:#686E65;font-size:14px;margin:0 0 24px;padding-bottom:16px;border-bottom:1px solid #CFCDC3}h2{font-size:19px;margin:28px 0 8px;color:#20241F}p,li{color:#4e5a50}ul,ol{padding-left:22px}li{margin-bottom:7px}a{color:#2F7969}footer{margin-top:32px;padding-top:16px;border-top:1px solid #CFCDC3;font-size:13px;color:#686E65}
</style></head><body><main><p class="eyebrow">MY LIFE OS</p><h1>${title}</h1><p class="sub">${subtitle}</p>${bodyHtml}<footer><a href="/">Overview</a> · <a href="/privacy">Privacy Policy</a> · <a href="/terms">Terms of Use</a> · <a href="/delete-account">Delete account</a> · <a href="mailto:support@usefixam.com">Support</a></footer></main></body></html>`;
}

export function renderHomeHtml(): string {
  return legalLayout('Personal Life Planning & Goal Savings', 'MY LIFE OS helps people organize goals, routines, personal finances, and personal growth.', `
    <h2>1. Plan and reflect</h2><p>Set goals, build habits, plan tasks and events, journal, and review progress across life areas. Optional AI coaching can help break goals into steps or reflect on an entry you choose.</p>
    <h2>2. Track money and savings</h2><p>Record budgets, income, expenses, and debts. Where enabled, use wallet and goal or group savings features. Review transaction amounts, fees, provider details, and lock terms shown in the app before confirming a payment.</p>
    <h2>3. Security and account controls</h2><p>App records use authenticated access controls, a hashed app PIN, and active-device session management. You can export your records in Settings and <a href="/delete-account">request account deletion</a>.</p>
    <h2>4. Legal and support</h2><p>Read our <a href="/privacy">Privacy Policy</a> and <a href="/terms">Terms of Use</a>, or contact <a href="mailto:support@usefixam.com">support@usefixam.com</a>.</p>
  `);
}

export function renderPrivacyHtml(): string {
  return legalLayout('Privacy Policy', 'Last updated December 17, 2026. This policy explains what MY LIFE OS collects, how it is used, shared, and retained.', `
    <p>MY LIFE OS is the name of the service. For privacy questions or requests, contact <a href="mailto:support@usefixam.com">support@usefixam.com</a> or call <a href="tel:+237682803006">+237 682 803 006</a>. You can <a href="/delete-account">request account deletion</a> at any time.</p>
    <h2>1. Information we collect</h2>
    <ul>
      <li><strong>Account and profile:</strong> email, name, phone number if provided, account identifier, language, time zone, currency, and preferences. Supabase provides authentication.</li>
      <li><strong>Information you enter:</strong> goals, tasks, habits, schedules, journal entries, check-ins, meal and workout records, reading notes, reminders, and other planning information you choose to save.</li>
      <li><strong>Money and payment records:</strong> budgets, income and expenses, debts, wallet and savings transactions, Mobile Money phone number, amount, provider, transaction reference, and payment status when you use money features. We do not collect your Mobile Money PIN or account password.</li>
      <li><strong>Device and security:</strong> device identifier, name, platform, session information, and push token. Your app PIN is stored as a hash, not readable digits.</li>
      <li><strong>Optional Android Screen Time:</strong> if enabled, Usage Access reads app identifiers and foreground-use duration to calculate daily minutes and apply limits. Selected app identifiers, labels, limits, and usage totals may sync to your account. The accessibility service detects foreground app changes for blocking; it does not read screen text, messages, or passwords.</li>
      <li><strong>Technical information:</strong> request times and service logs used to operate, secure, and troubleshoot the service. Hosting providers may process network details such as IP address.</li>
    </ul>
    <h2>2. How we use information</h2>
    <p>We use information to provide your account and planning tools, save and display records, calculate progress and reports, operate payments you initiate, send reminders you enable, secure the service, answer support requests, and meet legal obligations. We do not sell personal information or use third-party advertising SDKs to target ads.</p>
    <h2>3. Optional AI features</h2>
    <p>When enabled, AI requests are sent from our server to Groq. Coaching may include your prompt and relevant summaries such as display name, goal and habit titles, progress, task totals, and life-balance scores. Goal breakdown sends the goal details you provide. Journal text and mood are sent only when you choose AI reflection for that entry. You can use the app without AI features.</p>
    <h2>4. Service providers and sharing</h2>
    <ul><li>Supabase provides authentication and database services; Render hosts the API.</li><li>Groq processes prompts and relevant context when you use enabled AI features.</li><li>Expo delivers push notifications when enabled.</li><li>Payment and Mobile Money providers receive details needed to process or reconcile transactions you initiate.</li></ul>
    <p>Members of a group or family savings feature may see your membership and contribution information according to that feature's settings. We may disclose information when required by law or to protect users, the service, or handle disputes.</p>
    <h2>5. Security, retention, and deletion</h2>
    <p>We use authentication, access controls, row-level database policies for app records, encrypted connections, and hashed PINs to help protect information. Account information is kept while your account is active. You can export records in Settings and delete your account in Settings or through our <a href="/delete-account">account-deletion page</a>. We delete account data after verifying and completing a request, except for limited transaction, security, dispute, or accounting records that must or may be retained under applicable law or payment-provider requirements. Retained information is restricted to those purposes and kept only as long as needed. Information may remain temporarily in encrypted backups or provider logs until normal rotation.</p>
    <h2>6. Your choices and rights</h2>
    <p>You can edit profile information, turn off notifications, decline optional Android permissions, and avoid optional AI features. You may request access, correction, export, or deletion by contacting support. We may verify your identity before completing a request. Available rights depend on the laws where you live.</p>
    <h2>7. Age</h2>
    <p>MY LIFE OS is intended for people aged 13 and older. We do not knowingly collect personal information from children under 13. Contact support if you believe a child under 13 provided information. Users under the age of legal adulthood should involve a parent or guardian where required by local law; payment features may have additional age and provider requirements.</p>
    <h2>8. Changes</h2><p>We may update this policy when the service or applicable requirements change. We will post updates here and revise the date above.</p>
  `);
}

export function renderTermsHtml(): string {
  return legalLayout('Terms of Use', 'Last updated December 17, 2026. These terms apply to the MY LIFE OS website, mobile application, and related services.', `
    <h2>1. Eligibility and your account</h2><p>You must be at least 13 years old to use MY LIFE OS. If you are under the age of legal adulthood where you live, involve a parent or guardian when required by law. Payment features may have additional age, identity, and provider requirements. Provide accurate account information and keep your login details and app PIN private.</p>
    <h2>2. The service</h2><p>MY LIFE OS provides personal planning, goal, habit, journaling, wellbeing routine, report, budgeting, and optional AI tools. Features may change or be unavailable at times. Information entered into manual financial tracking reflects your own entries.</p>
    <h2>3. Money, payments, and savings</h2><p>Review the amount, fees, provider, destination, and savings lock shown in the app before confirming a transaction. Fees and available providers may change. Wallet and savings features are subject to the rules presented in the app and applicable provider terms. Funds allocated to a goal or group may be restricted until the displayed release conditions are met. MY LIFE OS does not promise interest or investment returns and does not provide loans or investment advice. Payment settlement and availability depend on third-party providers and mobile network operators.</p>
    <h2>4. Your content and acceptable use</h2><p>You retain rights in information you enter. You give MY LIFE OS permission to host and process it as needed to provide and secure the features you use, as described in the <a href="/privacy">Privacy Policy</a>. Do not use the service unlawfully, interfere with security, or attempt to access another person's account or data. Keep private information out of group spaces unless you are comfortable sharing it with those members.</p>
    <h2>5. Informational tools</h2><p>AI responses, insights, reminders, reports, and budgeting tools may be incomplete or inaccurate. They are not medical, mental-health, legal, tax, or licensed financial advice and do not replace a qualified professional. You decide whether to act on suggestions.</p>
    <h2>6. Third-party providers</h2><p>The service relies on providers for hosting, authentication, notifications, AI, and payments. Their services may be subject to separate terms and privacy policies. MY LIFE OS is not responsible for third-party services outside our control.</p>
    <h2>7. Suspension and account deletion</h2><p>You may stop using the service and request account deletion through Settings or our <a href="/delete-account">account-deletion page</a>. We may suspend access to protect users, comply with law, or address misuse. Deletion does not reverse completed payments or remove records we are required to retain.</p>
    <h2>8. Disclaimers and liability</h2><p>To the extent permitted by law, the service is provided on an as-available basis. We do not guarantee uninterrupted operation or error-free reports or AI responses. Nothing in these terms limits rights or remedies that cannot legally be limited in your location.</p>
    <h2>9. Changes and contact</h2><p>We may update these terms as the service changes. We will post updates here and revise the date above. Questions? Contact <a href="mailto:support@usefixam.com">support@usefixam.com</a> or <a href="tel:+237682803006">+237 682 803 006</a>.</p>
  `);
}

export function renderDeleteAccountHtml(): string {
  return legalLayout('Delete your MY LIFE OS account', 'Last updated December 17, 2026. Request deletion in the app or by email.', `
    <h2>Delete in the app</h2><ol><li>Open MY LIFE OS and sign in.</li><li>Open <strong>Settings</strong> and find <strong>Your data</strong>.</li><li>Type <code>DELETE</code> in the delete-account section and confirm.</li></ol>
    <h2>Request deletion by email</h2><p>If you cannot sign in or no longer have the app, send a request from the email address registered to your account. Include your account email and, optionally, the phone number on the account so we can verify the request. Do not send your password, app PIN, or Mobile Money PIN.</p>
    <p><a href="mailto:support@usefixam.com?subject=MY%20LIFE%20OS%20account%20deletion%20request">Email support to request account deletion</a></p>
    <h2>Data retained</h2><p>We delete account and personal planning data after verifying and completing the request. Limited transaction, security, accounting, or dispute records may be retained for the period required by applicable law or payment-provider requirements. Backups and provider logs may persist until normal rotation.</p>
    <p>Questions: <a href="mailto:support@usefixam.com">support@usefixam.com</a> · <a href="tel:+237682803006">+237 682 803 006</a></p>
  `);
}

export const legalRouter = Router();
legalRouter.get('/', (_req, res) => res.status(200).type('html').send(renderHomeHtml()));
legalRouter.get('/privacy', (_req, res) => res.status(200).type('html').send(renderPrivacyHtml()));
legalRouter.get('/terms', (_req, res) => res.status(200).type('html').send(renderTermsHtml()));
legalRouter.get('/delete-account', (_req, res) => res.status(200).type('html').send(renderDeleteAccountHtml()));
