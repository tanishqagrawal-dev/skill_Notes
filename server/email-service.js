const { Resend } = require('resend');
const { generateWinnerCertificatePdf } = require('./certificate-pdf');

const EMAIL_FROM_SUPPORT = process.env.EMAIL_FROM_SUPPORT || 'SKiL MATRiX Support <support@skilmatrix.site>';
const EMAIL_FROM_TEAM = process.env.EMAIL_FROM_TEAM || 'Team SKiL MATRiX <team@skilmatrix.site>';
const EMAIL_FROM_NOREPLY = process.env.EMAIL_FROM_NOREPLY || 'SKiL MATRiX <noreply@skilmatrix.site>';
const EMAIL_SUPPORT_INBOX = process.env.EMAIL_SUPPORT_INBOX || 'support@skilmatrix.site';

// Resend Dashboard Template IDs / Aliases (set in .env / Render to use Resend Dashboard Templates)
const RESEND_TEMPLATE_CONTACT_ADMIN = (process.env.RESEND_TEMPLATE_CONTACT_ADMIN || '').trim();
const RESEND_TEMPLATE_CONTACT_USER = (process.env.RESEND_TEMPLATE_CONTACT_USER || '').trim();
const RESEND_TEMPLATE_WELCOME = (process.env.RESEND_TEMPLATE_WELCOME || '').trim();
const RESEND_TEMPLATE_WEEKLY = (process.env.RESEND_TEMPLATE_WEEKLY || '').trim();
const RESEND_SEGMENT_ID = (process.env.RESEND_SEGMENT_ID || '').trim();

const BRAND_LOGO_URL = 'https://skilmatrix.site/assets/logo_transparent.png';
const SITE_URL = 'https://skilmatrix.site';

let resendClient = null;
function getResendClient() {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  if (!apiKey) return null;
  if (!resendClient) {
    resendClient = new Resend(apiKey);
  }
  return resendClient;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/**
 * Simple in-memory per-IP rate limiter to protect Resend free-tier quota.
 */
const rateLimitStore = new Map();
function checkEmailRateLimit(ip, maxRequests = 10, windowMs = 15 * 60 * 1000) {
  const key = ip || 'unknown';
  const now = Date.now();
  const entry = rateLimitStore.get(key);
  if (!entry || now > entry.resetAt) {
    rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) {
    return false;
  }
  entry.count += 1;
  return true;
}

/**
 * Luxury dark-obsidian email shell (table-based for Gmail, Apple Mail & Outlook compatibility).
 */
function wrapLuxuryLayout({
  badge,
  title,
  subtitle,
  preheader,
  bodyHtml,
  badgeColor = '#00F2FF',
  badgeBg = '#131C31',
  badgeBorder = '#2A3A5E',
  accentGradient = 'linear-gradient(90deg,#7B61FF 0%,#00F2FF 55%,#FF2D95 100%)',
  logoSrc = BRAND_LOGO_URL
}) {
  const safeBadge = escapeHtml(badge || 'SKiL MATRiX');
  const safeTitle = escapeHtml(title || 'SKiL MATRiX Notes');
  const safeSubtitle = subtitle ? `<p style="margin:8px 0 0;font-size:14px;color:#94A3B8;line-height:1.5;">${escapeHtml(subtitle)}</p>` : '';
  const safePreheader = escapeHtml(preheader || title || '');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <meta name="color-scheme" content="dark">
  <title>${safeTitle}</title>
</head>
<body style="margin:0;padding:0;background-color:#000000;font-family:'Segoe UI',-apple-system,BlinkMacSystemFont,Roboto,Helvetica,Arial,sans-serif;color:#E4E4E7;-webkit-font-smoothing:antialiased;">
  <!-- Hidden Preheader -->
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${safePreheader}</div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#000000;padding:36px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background-color:#08080C;border:1px solid #1E1E26;border-radius:20px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,0.85);">

          <!-- Top Luxury Gradient Accent -->
          <tr>
            <td style="height:3px;background:${accentGradient};font-size:0;line-height:0;">&nbsp;</td>
          </tr>

          <!-- Brand Header -->
          <tr>
            <td style="padding:30px 32px 24px;background-color:#0A0A0F;border-bottom:1px solid #1A1A22;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td valign="middle">
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="padding-right:12px;" valign="middle">
                          <img src="${logoSrc}" alt="SKiL MATRiX" width="34" height="34" style="display:block;border-radius:8px;border:1px solid #334155;">
                        </td>
                        <td valign="middle">
                          <div style="font-size:16px;font-weight:800;letter-spacing:1.4px;color:#FFFFFF;">SKiL <span style="color:#00F2FF;">MATRiX</span></div>
                          <div style="font-size:10px;letter-spacing:1.8px;text-transform:uppercase;color:#64748B;margin-top:2px;">Intelligence Behind The Talent</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td align="right" valign="middle">
                    <span style="display:inline-block;padding:5px 12px;border-radius:999px;background-color:${badgeBg};border:1px solid ${badgeBorder};color:${badgeColor};font-size:10px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;">
                      ${safeBadge}
                    </span>
                  </td>
                </tr>
              </table>

              <h1 style="margin:24px 0 0;font-size:24px;font-weight:700;line-height:1.3;color:#FFFFFF;letter-spacing:-0.3px;">
                ${safeTitle}
              </h1>
              ${safeSubtitle}
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding:30px 32px;font-size:15px;line-height:1.65;color:#CBD5E1;">
              ${bodyHtml}
            </td>
          </tr>

          <!-- Luxury Footer -->
          <tr>
            <td style="padding:22px 32px;background-color:#070A12;border-top:1px solid #1E293B;text-align:center;">
              <div style="margin-bottom:10px;font-size:12px;font-weight:600;color:#94A3B8;">
                <a href="${SITE_URL}/dashboard" style="color:#CBD5E1;text-decoration:none;margin:0 8px;">Dashboard</a>
                <span style="color:#334155;">•</span>
                <a href="${SITE_URL}/notes" style="color:#CBD5E1;text-decoration:none;margin:0 8px;">Notes Hub</a>
                <span style="color:#334155;">•</span>
                <a href="${SITE_URL}/pages/contact" style="color:#00F2FF;text-decoration:none;margin:0 8px;">Support</a>
              </div>
              <div style="font-size:11px;color:#64748B;line-height:1.6;">
                Crafted with precision for engineering students • <a href="${SITE_URL}" style="color:#7B61FF;text-decoration:none;">skilmatrix.site</a><br>
                Need assistance? Reach us at <a href="mailto:support@skilmatrix.site" style="color:#94A3B8;text-decoration:none;">support@skilmatrix.site</a>
              </div>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function renderButton(label, href) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px auto 8px;">
      <tr>
        <td align="center" style="border-radius:12px;background:linear-gradient(135deg,#7B61FF 0%,#00D4FF 100%);">
          <a href="${href}" style="display:inline-block;padding:14px 30px;font-size:14px;font-weight:700;color:#FFFFFF;text-decoration:none;letter-spacing:0.3px;">
            ${escapeHtml(label)}
          </a>
        </td>
      </tr>
    </table>`;
}

async function sendContactEmails({ name, email, subject, message, ticketID, college }) {
  const resend = getResendClient();
  if (!resend) throw new Error('RESEND_API_KEY is not configured on the server.');

  const safeName = escapeHtml(name);
  const safeEmail = escapeHtml(email);
  const safeSubject = escapeHtml(subject);
  const safeTicket = escapeHtml(ticketID);
  const safeCollege = escapeHtml(college || 'Not Specified');
  const safeMessage = escapeHtml(message).replace(/\n/g, '<br>');

  // 1. Executive Ticket Email to Support Inbox
  const supportHtml = wrapLuxuryLayout({
    badge: 'SUPPORT TICKET',
    title: `New Inquiry: ${subject}`,
    subtitle: `Submitted via SKiL MATRiX Support Hub • Ticket #${ticketID}`,
    preheader: `[#${ticketID}] ${name}: ${subject}`,
    bodyHtml: `
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#111827;border:1px solid #1E293B;border-radius:14px;margin-bottom:20px;">
            <tr>
              <td style="padding:16px 20px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td style="padding:4px 0;font-size:12px;color:#64748B;width:120px;">STUDENT</td>
                    <td style="padding:4px 0;font-size:14px;color:#FFFFFF;font-weight:600;">${safeName}</td>
                  </tr>
                  <tr>
                    <td style="padding:4px 0;font-size:12px;color:#64748B;">EMAIL</td>
                    <td style="padding:4px 0;font-size:14px;color:#00F2FF;">${safeEmail}</td>
                  </tr>
                  <tr>
                    <td style="padding:4px 0;font-size:12px;color:#64748B;">COLLEGE / SEM</td>
                    <td style="padding:4px 0;font-size:14px;color:#CBD5E1;">${safeCollege}</td>
                  </tr>
                  <tr>
                    <td style="padding:4px 0;font-size:12px;color:#64748B;">TICKET ID</td>
                    <td style="padding:4px 0;font-size:14px;color:#7B61FF;font-family:monospace;font-weight:700;">#${safeTicket}</td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>

          <div style="font-size:11px;letter-spacing:1.4px;text-transform:uppercase;color:#64748B;margin-bottom:8px;">Message Details</div>
          <div style="padding:18px 20px;background-color:#070A12;border:1px solid #1E293B;border-left:3px solid #00F2FF;border-radius:10px;color:#F8FAFC;font-size:14px;line-height:1.7;">
            ${safeMessage}
          </div>

          <p style="margin:20px 0 0;font-size:12px;color:#94A3B8;">
            💡 <strong>Tip:</strong> Simply hit <strong>Reply</strong> in Gmail to respond directly to ${safeEmail}.
          </p>
        `
  });

  // 2. Luxury Confirmation Pass to Student
  const userHtml = wrapLuxuryLayout({
    badge: 'PRIORITY SUPPORT',
    title: `We've Got Your Back, ${name}`,
    subtitle: `Your request has been logged with our engineering & academic support team.`,
    preheader: `Ticket #${ticketID} confirmed — we will respond within 24 hours.`,
    bodyHtml: `
          <p style="margin:0 0 18px;">Hi <strong style="color:#FFFFFF;">${safeName}</strong>,</p>
          <p style="margin:0 0 22px;">
            Thank you for reaching out regarding <strong style="color:#FFFFFF;">${safeSubject}</strong>. Our team has received your ticket and will respond directly to this email within <strong style="color:#00F2FF;">24 hours</strong>.
          </p>

          <!-- Luxury Ticket Pass Card -->
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:linear-gradient(135deg,#111827 0%,#131A2E 100%);border:1px solid #2A3A5E;border-radius:14px;margin-bottom:22px;">
            <tr>
              <td style="padding:20px 22px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td>
                      <div style="font-size:10px;letter-spacing:1.6px;text-transform:uppercase;color:#64748B;">Reference Ticket</div>
                      <div style="font-size:22px;font-weight:800;color:#00F2FF;font-family:monospace;margin-top:4px;">#${safeTicket}</div>
                    </td>
                    <td align="right" valign="middle">
                      <span style="display:inline-block;padding:6px 12px;border-radius:999px;background-color:#0F2922;border:1px solid #10B981;color:#34D399;font-size:11px;font-weight:700;">
                        ● RECEIVED
                      </span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>

          <p style="margin:0;font-size:13px;color:#94A3B8;">
            In the meantime, feel free to explore verified notes, PYQs, and study tools on your dashboard.
          </p>

          ${renderButton('Explore Notes Vault →', `${SITE_URL}/notes`)}
        `
  });

  const adminPayload = RESEND_TEMPLATE_CONTACT_ADMIN
    ? {
      from: EMAIL_FROM_SUPPORT,
      to: [EMAIL_SUPPORT_INBOX],
      replyTo: email.trim(),
      subject: `[#${ticketID}] ${subject} — ${name}`,
      template: {
        id: RESEND_TEMPLATE_CONTACT_ADMIN,
        variables: {
          NAME: safeName,
          STUDENT_EMAIL: safeEmail,
          SUBJECT: safeSubject,
          COLLEGE: safeCollege,
          TICKET_ID: safeTicket,
          MESSAGE: safeMessage
        }
      }
    }
    : {
      from: EMAIL_FROM_SUPPORT,
      to: [EMAIL_SUPPORT_INBOX],
      replyTo: email.trim(),
      subject: `[#${ticketID}] ${subject} — ${name}`,
      html: supportHtml
    };

  const userPayload = RESEND_TEMPLATE_CONTACT_USER
    ? {
      from: EMAIL_FROM_SUPPORT,
      to: [email.trim()],
      subject: `Ticket #${ticketID} Confirmed | SKiL MATRiX Support`,
      template: {
        id: RESEND_TEMPLATE_CONTACT_USER,
        variables: {
          NAME: safeName,
          STUDENT_EMAIL: safeEmail,
          SUBJECT: safeSubject,
          COLLEGE: safeCollege,
          TICKET_ID: safeTicket,
          MESSAGE: safeMessage
        }
      }
    }
    : {
      from: EMAIL_FROM_SUPPORT,
      to: [email.trim()],
      subject: `Ticket #${ticketID} Confirmed | SKiL MATRiX Support`,
      html: userHtml
    };

  const [adminRes, userRes] = await Promise.allSettled([
    resend.emails.send(adminPayload),
    resend.emails.send(userPayload),
    syncContactToAudience({ email, name, college, source: 'contact_form' })
  ]);

  if (adminRes.status === 'rejected' && userRes.status === 'rejected') {
    throw adminRes.reason || userRes.reason;
  }

  return {
    adminId: adminRes.status === 'fulfilled' ? adminRes.value?.data?.id : null,
    userId: userRes.status === 'fulfilled' ? userRes.value?.data?.id : null
  };
}

async function syncContactToAudience({ email, name, college, branch, plan, source }) {
  const resend = getResendClient();
  if (!resend || !isValidEmail(email)) return null;

  const cleanName = String(name || '').trim();
  const nameParts = cleanName ? cleanName.split(/\s+/) : [];
  const firstName = nameParts[0] || undefined;
  const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : undefined;

  const payload = {
    email: email.trim().toLowerCase(),
    firstName,
    lastName,
    unsubscribed: false
  };
  if (RESEND_SEGMENT_ID) {
    payload.segments = [{ id: RESEND_SEGMENT_ID }];
  }

  const properties = {};
  if (college && college !== 'N/A' && college !== 'Not Specified') properties.college = String(college).slice(0, 100);
  if (branch) properties.branch = String(branch).slice(0, 60);
  if (plan) properties.plan = String(plan).slice(0, 30);
  if (source) properties.source = String(source).slice(0, 40);

  try {
    const res = await resend.contacts.create(
      Object.keys(properties).length > 0 ? { ...payload, properties } : payload
    );
    // If custom properties aren't defined in Resend Dashboard yet, retry with basic fields so contact is still saved
    if (res?.error && Object.keys(properties).length > 0) {
      const retryRes = await resend.contacts.create(payload);
      return retryRes?.data || null;
    }
    return res?.data || null;
  } catch (err) {
    console.warn('Resend Audience sync skipped:', err?.message || err);
    return null;
  }
}

async function sendWelcomeEmail({ name, email, isFirstTime = true, college = '', branch = '', plan = '' }) {
  const resend = getResendClient();
  if (!resend) throw new Error('RESEND_API_KEY is not configured on the server.');

  const safeName = escapeHtml(name || 'Scholar');
  const title = isFirstTime
    ? `Welcome to SKiL MATRiX, ${name || 'Scholar'}`
    : `Welcome Back, ${name || 'Scholar'}`;
  const subtitle = isFirstTime
    ? 'Intelligence Behind the Talent — your academic workspace is ready.'
    : 'Your notes, attendance tracker, and AI study tools are synced.';

  const html = wrapLuxuryLayout({
    badge: isFirstTime ? 'VIP ACCESS' : 'WELCOME BACK',
    title,
    subtitle,
    preheader: isFirstTime
      ? 'Your SKiL MATRiX account is ready — explore verified notes, PYQs & AI tools.'
      : 'Welcome back to SKiL MATRiX Notes — jump straight back into your dashboard.',
    bodyHtml: `
          <p style="margin:0 0 18px;">Hi <strong style="color:#FFFFFF;">${safeName}</strong>,</p>
          <p style="margin:0 0 22px;">
            ${isFirstTime
        ? 'Welcome to <strong style="color:#FFFFFF;">SKiL MATRiX Notes</strong> — built to give engineering students an unfair academic advantage without the clutter.'
        : 'Great to see you again! Everything in your workspace is synced and waiting for you.'}
          </p>

          <!-- 3 Luxury Feature Cards -->
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:10px;">
            <tr>
              <td style="padding:14px 18px;background-color:#111827;border:1px solid #1E293B;border-radius:12px;">
                <div style="font-size:13px;font-weight:700;color:#00F2FF;">⚡ Verified Unit-Wise Notes & PYQs</div>
                <div style="font-size:13px;color:#94A3B8;margin-top:3px;">Curated, exam-ready PDFs and previous year papers organized by branch and semester.</div>
              </td>
            </tr>
            <tr><td style="height:10px;font-size:0;">&nbsp;</td></tr>
            <tr>
              <td style="padding:14px 18px;background-color:#111827;border:1px solid #1E293B;border-radius:12px;">
                <div style="font-size:13px;font-weight:700;color:#7B61FF;">📊 Attendance Pro & CGPA Analyzer</div>
                <div style="font-size:13px;color:#94A3B8;margin-top:3px;">Smart bunk-margin calculator, target alerts, and weekly intelligence briefs.</div>
              </td>
            </tr>
            <tr><td style="height:10px;font-size:0;">&nbsp;</td></tr>
            <tr>
              <td style="padding:14px 18px;background-color:#111827;border:1px solid #1E293B;border-radius:12px;">
                <div style="font-size:13px;font-weight:700;color:#FF2D95;">🧠 AI Study Coach & Coding Arena</div>
                <div style="font-size:13px;color:#94A3B8;margin-top:3px;">Instant concept breakdowns, practice problems, and productivity timers.</div>
              </td>
            </tr>
          </table>

          ${renderButton('Launch Your Dashboard →', `${SITE_URL}/pages/dashboard.html`)}
        `
  });

  const welcomePayload = RESEND_TEMPLATE_WELCOME
    ? {
      from: EMAIL_FROM_TEAM,
      to: [email.trim()],
      bcc: [EMAIL_SUPPORT_INBOX],
      replyTo: EMAIL_SUPPORT_INBOX,
      subject: isFirstTime
        ? `Welcome to SKiL MATRiX, ${name || 'Scholar'}`
        : `Welcome Back to SKiL MATRiX`,
      template: {
        id: RESEND_TEMPLATE_WELCOME,
        variables: {
          NAME: safeName,
          HEADLINE: escapeHtml(title),
          SUBTITLE: escapeHtml(subtitle),
          BADGE_TEXT: isFirstTime ? 'MEMBER ACCESS' : 'WELCOME BACK',
          INTRO_TEXT: isFirstTime
            ? 'You have joined a focused academic workspace built to help you study faster, track attendance effortlessly, and stay ahead every semester.'
            : 'Great to see you again. Your saved notes, attendance insights, and AI study tools are ready whenever you are.'
        }
      }
    }
    : {
      from: EMAIL_FROM_TEAM,
      to: [email.trim()],
      bcc: [EMAIL_SUPPORT_INBOX],
      replyTo: EMAIL_SUPPORT_INBOX,
      subject: isFirstTime
        ? `Welcome to SKiL MATRiX, ${name || 'Scholar'} ⚡`
        : `Welcome Back to SKiL MATRiX 👋`,
      html
    };

  const { data, error } = await resend.emails.send(welcomePayload);

  // Non-blocking sync to Resend Audience so Broadcasts & Automations stay up to date
  syncContactToAudience({ email, name, college, branch, plan, source: isFirstTime ? 'signup' : 'login' }).catch(() => { });

  if (error) throw new Error(error.message || 'Resend failed to send welcome email');
  return data;
}

async function sendWeeklyReportEmail({ name, email, attendance, attended, missed, target, subjectsHtml, aiSuggestion }) {
  const resend = getResendClient();
  if (!resend) throw new Error('RESEND_API_KEY is not configured on the server.');

  const safeName = escapeHtml(name || 'Scholar');
  const numericAtt = parseFloat(attendance) || 0;
  const numericTarget = parseFloat(target) || 75;
  const isOnTrack = numericAtt >= numericTarget;
  const statusColor = isOnTrack ? '#34D399' : '#FB7185';
  const statusText = isOnTrack ? 'ON TRACK' : 'NEEDS ATTENTION';

  const safeAttendance = escapeHtml(attendance ?? '0');
  const safeAttended = escapeHtml(attended ?? 0);
  const safeMissed = escapeHtml(missed ?? 0);
  const safeTarget = escapeHtml(target ?? 75);
  const safeSuggestion = escapeHtml(aiSuggestion || 'Maintain your consistency across all core subjects.');

  const html = wrapLuxuryLayout({
    badge: 'WEEKLY BRIEF',
    title: `Attendance Intelligence: ${safeAttendance}%`,
    subtitle: `Personalized weekly summary for ${name || 'Scholar'}`,
    preheader: `Your overall attendance is ${safeAttendance}% (Target: ${safeTarget}%).`,
    bodyHtml: `
          <p style="margin:0 0 18px;">Hi <strong style="color:#FFFFFF;">${safeName}</strong>,</p>

          <!-- Executive KPI Banner -->
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:linear-gradient(135deg,#111827 0%,#171D34 100%);border:1px solid #2A3A5E;border-radius:16px;margin-bottom:22px;">
            <tr>
              <td style="padding:22px 24px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td valign="middle">
                      <div style="font-size:10px;letter-spacing:1.6px;text-transform:uppercase;color:#64748B;">Overall Attendance</div>
                      <div style="font-size:34px;font-weight:800;color:#00F2FF;line-height:1.15;margin-top:4px;">${safeAttendance}%</div>
                      <div style="font-size:12px;color:${statusColor};font-weight:700;margin-top:6px;">● ${statusText} (Target: ${safeTarget}%)</div>
                    </td>
                    <td align="right" valign="middle">
                      <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                        <tr>
                          <td style="padding:6px 12px;background-color:#0F2922;border:1px solid #10B981;border-radius:8px;font-size:12px;color:#34D399;font-weight:600;text-align:right;">
                            ✓ Attended: <strong>${safeAttended}</strong>
                          </td>
                        </tr>
                        <tr><td style="height:8px;font-size:0;">&nbsp;</td></tr>
                        <tr>
                          <td style="padding:6px 12px;background-color:#2A121B;border:1px solid #F43F5E;border-radius:8px;font-size:12px;color:#FB7185;font-weight:600;text-align:right;">
                            ✕ Missed: <strong>${safeMissed}</strong>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>

          <!-- Subject Breakdown -->
          <div style="font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#64748B;margin-bottom:10px;">Subject Breakdown</div>
          <div style="margin-bottom:20px;">
            ${subjectsHtml || '<div style="color:#64748B;font-size:13px;">No subject data recorded this week.</div>'}
          </div>

          <!-- AI Strategist Callout -->
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#0D1526;border:1px solid #1E293B;border-left:3px solid #7B61FF;border-radius:10px;">
            <tr>
              <td style="padding:14px 18px;">
                <div style="font-size:11px;letter-spacing:1.3px;text-transform:uppercase;color:#7B61FF;font-weight:700;margin-bottom:4px;">🧠 AI Strategist Insight</div>
                <div style="font-size:13px;color:#E2E8F0;line-height:1.5;">${safeSuggestion}</div>
              </td>
            </tr>
          </table>

          ${renderButton('Open Attendance Pro →', `${SITE_URL}/pages/dashboard.html`)}
        `
  });

  const weeklyPayload = RESEND_TEMPLATE_WEEKLY
    ? {
      from: EMAIL_FROM_NOREPLY,
      to: [email.trim()],
      subject: `Weekly Attendance Brief: ${safeAttendance}% | SKiL MATRiX`,
      template: {
        id: RESEND_TEMPLATE_WEEKLY,
        variables: {
          NAME: safeName,
          ATTENDANCE: safeAttendance,
          TARGET: safeTarget,
          ATTENDED: safeAttended,
          MISSED: safeMissed,
          STATUS_TEXT: statusText,
          STATUS_COLOR: statusColor,
          SUBJECTS_HTML: subjectsHtml || '<div style="color:#64748B;font-size:13px;">No subject data recorded this week.</div>',
          AI_SUGGESTION: safeSuggestion
        }
      }
    }
    : {
      from: EMAIL_FROM_NOREPLY,
      to: [email.trim()],
      subject: `Weekly Attendance Brief: ${safeAttendance}% | SKiL MATRiX`,
      html
    };

  const { data, error } = await resend.emails.send(weeklyPayload);

  if (error) throw new Error(error.message || 'Resend failed to send weekly report');
  return data;
}

function buildMonthlyWinnerCertificateEmail({
  name,
  email = '',
  rank = 1,
  monthKey = '',
  monthLabel = '',
  monthlyXp = 0,
  planExpiry = '',
  certificateId = '',
  solvedCount = null,
  logoSrc = BRAND_LOGO_URL,
  qrSrc = null
}) {
  const safeName = escapeHtml(name || 'Scholar');
  const numRank = Math.min(3, Math.max(1, Number(rank) || 1));
  const safeMonth = escapeHtml(monthLabel || monthKey || 'Monthly Season');
  const safeXp = escapeHtml(Number(monthlyXp || 0).toLocaleString('en-IN'));
  const rawSeed = `${name || ''}|${email}|${monthKey || ''}|${numRank}`;
  let hVal = 0x811c9dc5;
  for (let hi = 0; hi < rawSeed.length; hi++) {
    hVal ^= rawSeed.charCodeAt(hi);
    hVal = Math.imul(hVal, 0x01000193);
  }
  const uniqSuffix = (hVal >>> 0).toString(16).toUpperCase().padStart(8, '0').slice(0, 6);
  const safeCid = escapeHtml(certificateId || `SKM-CA-${String(monthKey || '202612').replace('-', '')}-R${numRank}-${uniqSuffix}`);

  const mk = String(monthKey || '').match(/^(\d{4})-(\d{2})$/);
  const issueDateObj = mk ? new Date(Number(mk[1]), Number(mk[2]), 1) : new Date();
  const issueYear = issueDateObj.getFullYear();
  const issueMonth = issueDateObj.getMonth() + 1;
  const issueDateStr = escapeHtml(issueDateObj.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }));
  const expiryDateStr = planExpiry
    ? escapeHtml(new Date(planExpiry).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }))
    : '30 Days';

  const rankMeta = numRank === 1
    ? {
      title: 'RANK #1 · FIRST PLACE GOLD', shortTitle: 'FIRST PLACE · GOLD', metal: 'GOLD', medal: '🥇',
      accent: '#FBBF24', border: '#92400E', badgeBg: '#271C07', glow: '#FDE047',
      // Exact v4 certificate inner colors (matches PDF & certificate.html 1:1)
      certAccent: '#C9A86A', certGlow: '#ECD5A0', certSoft: '#1B160C'
    }
    : (numRank === 2
      ? {
        title: 'RANK #2 · SECOND PLACE SILVER', shortTitle: 'SECOND PLACE · SILVER', metal: 'SILVER', medal: '🥈',
        accent: '#CBD5E1', border: '#475569', badgeBg: '#1E293B', glow: '#F1F5F9',
        certAccent: '#B8C0CC', certGlow: '#E5E9F0', certSoft: '#17191E'
      }
      : {
        title: 'RANK #3 · THIRD PLACE BRONZE', shortTitle: 'THIRD PLACE · BRONZE', metal: 'BRONZE', medal: '🥉',
        accent: '#FB923C', border: '#9A3412', badgeBg: '#2A1408', glow: '#FDBA74',
        certAccent: '#C48358', certGlow: '#E8B896', certSoft: '#1D140E'
      });

  const certUrl = `${SITE_URL}/pages/certificate.html?cid=${encodeURIComponent(safeCid)}`;
  const lightCertUrl = `${certUrl}&mode=light`;
  const arenaUrl = `${SITE_URL}/coding-arena`;
  const finalQrSrc = qrSrc || `https://api.qrserver.com/v1/create-qr-code/?size=110x110&data=${encodeURIComponent(certUrl)}`;
  const linkedinCertName = `Coding Arena Monthly Championship — Rank #${numRank} ${rankMeta.metal} (${monthLabel || monthKey || 'Season'})`;
  const linkedInUrl = `https://www.linkedin.com/profile/add?startTask=CERTIFICATION_NAME&name=${encodeURIComponent(linkedinCertName)}&organizationName=${encodeURIComponent('SKiL MATRiX')}&issueYear=${issueYear}&issueMonth=${issueMonth}&certId=${encodeURIComponent(safeCid)}&certUrl=${encodeURIComponent(certUrl)}`;

  const cohortPill = `#${numRank} ${rankMeta.metal}`;
  const thirdStatLabel = solvedCount != null ? 'Solved' : 'Award Tier';
  const thirdStatValue = solvedCount != null
    ? `${escapeHtml(Number(solvedCount))} Problems`
    : rankMeta.metal;

  const subject = `${rankMeta.medal} Rank #${numRank} ${rankMeta.metal.charAt(0) + rankMeta.metal.slice(1).toLowerCase()} — ${monthLabel || monthKey} | SKiL MATRiX`;

  const html = wrapLuxuryLayout({
    badge: `RANK #${numRank} ${rankMeta.metal}`,
    badgeColor: numRank === 1 ? '#FBBF24' : rankMeta.glow,
    badgeBg: rankMeta.badgeBg,
    badgeBorder: numRank === 1 ? '#FBBF24' : rankMeta.accent,
    accentGradient: 'linear-gradient(90deg,#7B61FF 0%,#00F2FF 55%,#FF2D95 100%)',
    logoSrc,
    title: `Congratulations, ${name || 'Scholar'}!`,
    subtitle: `You finished Rank #${numRank} (${rankMeta.metal}) on the SKiL MATRiX Coding Arena Monthly Leaderboard (${monthLabel || monthKey}).`,
    preheader: `Your verified certificate PDF + 1 Month Free Premium Scholar are ready.`,
    bodyHtml: `
          <p style="margin:0 0 18px;color:#C8C2B8;">Hi <strong style="color:#F5F1EB;">${safeName}</strong>,</p>
          <p style="margin:0 0 20px;color:#C8C2B8;line-height:1.6;">
            Your consistency paid off — you secured <strong style="color:${numRank === 1 ? '#FBBF24' : rankMeta.glow};">Rank #${numRank} (${rankMeta.metal})</strong> in <strong style="color:#F5F1EB;">${safeMonth}</strong>. Your verified PDF certificate is attached below and your <strong style="color:#34D399;">1 Month Free Premium Scholar</strong> pass is now active.
          </p>

          <!-- 3-STAT SEASON SNAPSHOT -->
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:22px;border-collapse:separate;border-spacing:8px 0;">
            <tr>
              <td width="33%" style="background:#131211;border:1px solid #262421;border-radius:10px;padding:12px 10px;text-align:center;">
                <div style="font-size:8.5px;letter-spacing:1.4px;text-transform:uppercase;color:#8E8C88;font-weight:700;">Season Rank</div>
                <div style="font-size:15px;font-weight:800;color:${rankMeta.glow};margin-top:4px;">${cohortPill}</div>
              </td>
              <td width="33%" style="background:#131211;border:1px solid #262421;border-radius:10px;padding:12px 10px;text-align:center;">
                <div style="font-size:8.5px;letter-spacing:1.4px;text-transform:uppercase;color:#8E8C88;font-weight:700;">Monthly XP</div>
                <div style="font-size:15px;font-weight:800;color:#F5F1EB;margin-top:4px;">${safeXp} XP</div>
              </td>
              <td width="33%" style="background:#131211;border:1px solid #262421;border-radius:10px;padding:12px 10px;text-align:center;">
                <div style="font-size:8.5px;letter-spacing:1.4px;text-transform:uppercase;color:#8E8C88;font-weight:700;">${thirdStatLabel}</div>
                <div style="font-size:15px;font-weight:800;color:#F5F1EB;margin-top:4px;">${thirdStatValue}</div>
              </td>
            </tr>
          </table>

          <!-- NEW v4 CERTIFICATE REPLICA (WITH EXACT ORIGINAL BORDER UI) -->
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:linear-gradient(155deg,#0B0E17 0%,#06080E 100%);border:2px solid ${rankMeta.border};border-radius:16px;overflow:hidden;margin-bottom:22px;">
            <tr>
              <td style="height:4px;background:linear-gradient(90deg,${rankMeta.accent},#00F2FF,${rankMeta.accent});font-size:0;line-height:0;">&nbsp;</td>
            </tr>
            <tr>
              <td style="padding:20px 20px 18px;">

                <!-- Top Row: Corners + Logo + Rank Pill -->
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-bottom:1px solid #22201D;padding-bottom:12px;margin-bottom:16px;">
                  <tr>
                    <td valign="middle">
                      <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                        <tr>
                          <td style="padding-right:8px;" valign="middle">
                            <img src="${logoSrc}" alt="SKiL MATRiX" width="28" height="28" style="display:block;border-radius:6px;border:1px solid #2E2B26;background:#171614;">
                          </td>
                          <td valign="middle">
                            <div style="font-size:12px;font-weight:800;color:#F5F1EB;letter-spacing:0.3px;">SKiL <span style="color:${rankMeta.certAccent};">MATRiX</span></div>
                            <div style="font-size:6.8px;letter-spacing:1.1px;color:#8E8C88;text-transform:uppercase;font-weight:700;">Coding Arena · skilmatrix.site</div>
                          </td>
                        </tr>
                      </table>
                    </td>
                    <td align="right" valign="middle">
                      <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:${rankMeta.certSoft};border:1px solid ${rankMeta.certAccent};color:${rankMeta.certGlow};font-size:7.5px;font-weight:700;letter-spacing:0.8px;text-transform:uppercase;">
                        ${rankMeta.title}
                      </span>
                    </td>
                  </tr>
                </table>

                <!-- Center Hero -->
                <div style="text-align:center;padding:4px 6px 14px;">
                  <div style="font-family:Georgia,'Times New Roman',serif;font-size:19px;font-weight:700;letter-spacing:1.8px;color:#F5F1EB;text-transform:uppercase;line-height:1.2;">
                    Certificate of Achievement
                  </div>
                  <div style="font-size:7.8px;font-weight:700;letter-spacing:2px;color:${rankMeta.certGlow};text-transform:uppercase;margin-top:6px;margin-bottom:14px;">
                    Coding Arena Monthly Championship
                  </div>

                  <div style="font-size:7.5px;letter-spacing:1.8px;color:#8E8C88;text-transform:uppercase;margin-bottom:5px;">
                    Proudly Presented To
                  </div>
                  <div style="font-family:Georgia,'Times New Roman',serif;font-size:27px;font-weight:700;color:#F5F1EB;line-height:1.15;margin-bottom:8px;">
                    ${safeName}
                  </div>

                  <!-- Diamond Hairline Rule -->
                  <table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto 12px;width:190px;">
                    <tr>
                      <td style="border-bottom:1px solid ${rankMeta.certAccent};height:4px;font-size:0;line-height:0;">&nbsp;</td>
                      <td width="16" align="center" style="font-size:8px;color:${rankMeta.certAccent};line-height:1;">◆</td>
                      <td style="border-bottom:1px solid ${rankMeta.certAccent};height:4px;font-size:0;line-height:0;">&nbsp;</td>
                    </tr>
                  </table>

                  <div style="font-size:9.6px;color:#C8C2B8;line-height:1.58;max-width:450px;margin:0 auto 15px;">
                    For securing <strong style="color:${rankMeta.certGlow};">Rank #${numRank} (${rankMeta.metal})</strong> in the <strong style="color:#F5F1EB;">SKiL MATRiX Coding Arena — ${safeMonth}</strong> with <strong style="color:${rankMeta.certGlow};">${safeXp} Monthly XP</strong>, demonstrating excellence in Data Structures, Algorithms, and Competitive Problem Solving.
                  </div>

                  <!-- 3 Metadata Pills -->
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;border-spacing:6px 0;margin-bottom:6px;">
                    <tr>
                      <td width="33%" style="background:#161514;border:1px solid #2A2825;border-radius:7px;padding:7px 6px;text-align:center;">
                        <div style="font-size:6.8px;letter-spacing:1.2px;text-transform:uppercase;color:#8E8C88;font-weight:700;">Season</div>
                        <div style="font-size:9.5px;font-weight:700;color:#F5F1EB;margin-top:2px;">${safeMonth}</div>
                      </td>
                      <td width="33%" style="background:#161514;border:1px solid #2A2825;border-radius:7px;padding:7px 6px;text-align:center;">
                        <div style="font-size:6.8px;letter-spacing:1.2px;text-transform:uppercase;color:#8E8C88;font-weight:700;">Issue Date</div>
                        <div style="font-size:9.5px;font-weight:700;color:#F5F1EB;margin-top:2px;">${issueDateStr}</div>
                      </td>
                      <td width="34%" style="background:#161514;border:1px solid #2A2825;border-radius:7px;padding:7px 6px;text-align:center;">
                        <div style="font-size:6.8px;letter-spacing:1.2px;text-transform:uppercase;color:#8E8C88;font-weight:700;">Certificate ID</div>
                        <div style="font-size:8.4px;font-weight:700;color:${rankMeta.certGlow};font-family:monospace;margin-top:2px;">${safeCid}</div>
                      </td>
                    </tr>
                  </table>
                </div>

                <!-- 3-Anchor Certificate Footer -->
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #22201D;padding-top:12px;">
                  <tr>
                    <!-- Left: Digitally Verified Lockup -->
                    <td width="38%" align="left" valign="middle" style="padding-top:6px;">
                      <div style="font-size:6.2px;font-weight:700;color:${rankMeta.certGlow};letter-spacing:0.8px;text-transform:uppercase;">● Digitally Verified Credential</div>
                      <div style="font-family:Georgia,'Times New Roman',serif;font-size:13px;font-weight:700;color:#F5F1EB;margin-top:2px;">SKiL MATRiX</div>
                      <div style="width:104px;height:1px;background:${rankMeta.certAccent};opacity:0.75;margin:4px 0;"></div>
                      <div style="font-size:6.8px;color:#C8C2B8;font-weight:700;">Coding Arena Issuing Authority</div>
                      <div style="font-size:6.3px;color:#8E8C88;font-family:monospace;margin-top:1px;">Signed ${issueDateStr} · Ref ${safeCid.slice(-6)}</div>
                    </td>

                    <!-- Center: Double-Ring Medallion -->
                    <td width="24%" align="center" valign="middle" style="padding-top:6px;">
                      <div style="display:inline-block;width:54px;height:54px;border-radius:50%;border:1.5px solid ${rankMeta.certAccent};background:${rankMeta.certSoft};text-align:center;line-height:1;box-shadow:inset 0 0 0 3px #0B0E17,inset 0 0 0 4px ${rankMeta.certGlow};">
                        <div style="font-family:Georgia,'Times New Roman',serif;font-size:12px;font-weight:700;color:${rankMeta.certGlow};padding-top:12px;">#${numRank}</div>
                        <div style="font-size:6px;font-weight:800;letter-spacing:1px;color:#F5F1EB;margin-top:2px;">${rankMeta.metal}</div>
                        <div style="font-size:5px;letter-spacing:0.8px;color:#8E8C88;margin-top:1px;">VERIFIED</div>
                      </div>
                    </td>

                    <!-- Right: QR Verification Block -->
                    <td width="38%" align="right" valign="middle" style="padding-top:6px;">
                      <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="right">
                        <tr>
                          <td align="right" valign="middle" style="padding-right:7px;">
                            <div style="font-size:5.8px;letter-spacing:0.7px;text-transform:uppercase;color:#8E8C88;font-weight:700;">Credential Verification</div>
                            <div style="font-size:7.2px;color:#F5F1EB;font-weight:700;margin-top:1px;">Scan QR to verify</div>
                            <div style="font-size:5.9px;color:${rankMeta.certGlow};font-family:monospace;margin-top:1px;">${safeCid}</div>
                            <div style="font-size:5.8px;color:#8E8C88;margin-top:1px;">skilmatrix.site</div>
                          </td>
                          <td valign="middle">
                            <img src="${finalQrSrc}" alt="Verify QR" width="46" height="46" style="display:block;border-radius:6px;background:#FFFFFF;padding:3px;border:1px solid ${rankMeta.certAccent};">
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>

              </td>
            </tr>
          </table>

          <!-- UPGRADED EXECUTIVE DUAL CTA BAR -->
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:2px 0 20px;">
            <tr>
              <td align="center">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td style="padding:0 5px;">
                      <a href="${certUrl}" target="_blank" style="display:inline-block;padding:11px 22px;background:linear-gradient(135deg,${rankMeta.certGlow} 0%,${rankMeta.certAccent} 100%);color:#0A0A0A;font-size:12.5px;font-weight:800;letter-spacing:0.25px;text-decoration:none;border-radius:9px;box-shadow:0 4px 14px rgba(0,0,0,0.35);">
                        View &amp; Verify Certificate →
                      </a>
                    </td>
                    <td style="padding:0 5px;">
                      <a href="${linkedInUrl}" target="_blank" style="display:inline-block;padding:10px 18px;background:#0F172A;color:#F5F1EB;font-size:12.5px;font-weight:700;letter-spacing:0.2px;text-decoration:none;border-radius:9px;border:1px solid #2A3F5F;">
                        <span style="display:inline-block;background:#0A66C2;color:#FFFFFF;font-size:9.5px;font-weight:900;padding:1.5px 5px;border-radius:3px;margin-right:7px;font-family:Arial,sans-serif;line-height:1.1;vertical-align:middle;">in</span>Add to LinkedIn
                      </a>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding-top:9px;">
                <span style="font-size:11px;color:#8E8C88;">
                  Printing for your resume? <a href="${lightCertUrl}" target="_blank" style="color:${rankMeta.certGlow};text-decoration:none;border-bottom:1px solid ${rankMeta.border};padding-bottom:1px;">Open Printable Version →</a>
                </span>
              </td>
            </tr>
          </table>

          <!-- COMPACT ACTIVE PASS STRIP -->
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#0F1117;border:1px solid #1E293B;border-radius:12px;overflow:hidden;margin-bottom:18px;">
            <tr>
              <td style="height:2px;background:linear-gradient(90deg,#34D399 0%,${rankMeta.accent} 55%,#00F2FF 100%);font-size:0;line-height:0;">&nbsp;</td>
            </tr>
            <tr>
              <td style="padding:13px 16px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td align="left" valign="middle">
                      <span style="display:inline-block;padding:2px 8px;border-radius:999px;background:rgba(52,211,153,0.12);border:1px solid rgba(52,211,153,0.4);color:#34D399;font-size:8px;font-weight:800;letter-spacing:0.9px;text-transform:uppercase;margin-right:8px;">● Active Pass</span>
                      <strong style="font-size:13px;color:#F5F1EB;">1 Month Free Premium Scholar</strong>
                    </td>
                    <td align="right" valign="middle" style="font-size:10px;color:#8E8C88;white-space:nowrap;">
                      Until <strong style="color:#F5F1EB;">${expiryDateStr}</strong>
                    </td>
                  </tr>
                </table>
                <div style="font-size:11px;color:#94A3B8;margin:8px 0 10px;line-height:1.5;">
                  <span style="color:#34D399;font-weight:700;">✓</span> Company Questions &nbsp;·&nbsp;
                  <span style="color:#34D399;font-weight:700;">✓</span> Full Notes &amp; PYQs &nbsp;·&nbsp;
                  <span style="color:#34D399;font-weight:700;">✓</span> No card required
                </div>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #1E293B;">
                  <tr>
                    <td align="left" valign="middle" style="padding-top:9px;font-size:11px;color:#8E8C88;">
                      New season started today.
                    </td>
                    <td align="right" valign="middle" style="padding-top:9px;">
                      <a href="${arenaUrl}" target="_blank" style="display:inline-block;padding:5px 12px;background:${rankMeta.badgeBg};border:1px solid ${rankMeta.border};color:${rankMeta.glow};font-size:11px;font-weight:700;text-decoration:none;border-radius:7px;">
                        Defend Rank #${numRank} →
                      </a>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>

          <p style="margin:0;font-size:11.5px;color:#8E8C88;line-height:1.6;text-align:center;">
            Your official <strong style="color:#F5F1EB;">PDF certificate</strong> is attached below. Share it on LinkedIn and tag <strong style="color:${rankMeta.glow};">SKiL MATRiX</strong> to be featured.
          </p>
        `
  });

  return {
    subject,
    html,
    safeCid,
    issueDateStr,
    certUrl,
    linkedInUrl,
    numRank
  };
}

async function sendMonthlyWinnerCertificateEmail({
  name,
  email,
  rank,
  monthKey,
  monthLabel,
  monthlyXp,
  planExpiry,
  certificateId,
  totalParticipants = null,
  solvedCount = null
}) {
  const resend = getResendClient();
  if (!resend) throw new Error('RESEND_API_KEY is not configured on the server.');

  const built = buildMonthlyWinnerCertificateEmail({
    name,
    email,
    rank,
    monthKey,
    monthLabel,
    monthlyXp,
    planExpiry,
    certificateId,
    totalParticipants,
    solvedCount
  });

  let attachments = [];
  try {
    const pdfBuffer = await generateWinnerCertificatePdf({
      name: name || 'Scholar',
      rank: built.numRank,
      monthLabel: monthLabel || monthKey || 'Monthly Season',
      monthlyXp: Number(monthlyXp || 0),
      issueDateStr: built.issueDateStr,
      certificateId: built.safeCid,
      certUrl: built.certUrl,
      mode: 'dark'
    });
    attachments = [{
      filename: `SKiL-MATRiX-Certificate-${built.safeCid}.pdf`,
      content: pdfBuffer
    }];
  } catch (pdfErr) {
    console.warn('Certificate PDF generation skipped:', pdfErr?.message || pdfErr);
  }

  const bccList = Array.from(new Set([
    'skilmatrix3@gmail.com',
    EMAIL_SUPPORT_INBOX
  ].filter(addr => addr && addr.toLowerCase() !== email.trim().toLowerCase())));

  const { data, error } = await resend.emails.send({
    from: EMAIL_FROM_TEAM,
    to: [email.trim()],
    ...(bccList.length > 0 ? { bcc: bccList } : {}),
    replyTo: EMAIL_SUPPORT_INBOX,
    subject: built.subject,
    html: built.html,
    ...(attachments.length > 0 ? { attachments } : {})
  });

  if (error) throw new Error(error.message || 'Resend failed to send winner certificate email');
  return data;
}

function buildMonthlyArenaRecapEmail({
  name,
  email = '',
  rank = 4,
  monthKey = '',
  monthLabel = '',
  nextMonthLabel = 'Next Season',
  monthlyXp = 0,
  solvedCount = 0,
  bronzeXp = 0,
  logoSrc = BRAND_LOGO_URL
}) {
  const safeName = escapeHtml(name || 'Scholar');
  const numRank = Math.max(4, Number(rank) || 4);
  const safeMonth = escapeHtml(monthLabel || monthKey || 'Monthly Season');
  const safeNextMonth = escapeHtml(nextMonthLabel || 'Next Season');
  const xpNum = Math.max(0, Number(monthlyXp || 0));
  const safeXp = escapeHtml(xpNum.toLocaleString('en-IN'));
  const solvedNum = Math.max(0, Number(solvedCount || 0));
  const bronzeNum = Math.max(xpNum, Number(bronzeXp || 0));
  const gapXp = Math.max(0, bronzeNum - xpNum);
  const pct = bronzeNum > 0 ? Math.min(99, Math.max(5, Math.round((xpNum / bronzeNum) * 100))) : 5;
  const estProblems = Math.max(1, Math.ceil(gapXp / 35));
  const shortMonth = safeMonth.split(' ')[0] || safeMonth;
  const shortNextMonth = safeNextMonth.split(' ')[0] || safeNextMonth;

  const arenaUrl = `${SITE_URL}/coding-arena`;
  const leaderboardUrl = `${SITE_URL}/pages/leaderboard.html`;

  const subject = `Your ${monthLabel || monthKey} Arena Summary — #${numRank} (${xpNum.toLocaleString('en-IN')} XP)`;

  const thresholdBlock = bronzeNum > 0 && gapXp > 0
    ? `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:linear-gradient(155deg,#0B0E17 0%,#06080E 100%);border:1px solid #1E293B;border-radius:12px;overflow:hidden;margin-bottom:18px;">
        <tr>
          <td style="height:2px;background:linear-gradient(90deg,#7B61FF 0%,#00F2FF 55%,#FBBF24 100%);font-size:0;line-height:0;">&nbsp;</td>
        </tr>
        <tr>
          <td style="padding:16px 18px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:8px;">
              <tr>
                <td align="left" style="font-size:9.5px;letter-spacing:1.3px;text-transform:uppercase;color:#94A3B8;font-weight:700;">Podium Reward Threshold</td>
                <td align="right" style="font-size:11.5px;font-weight:700;color:#FBBF24;">${gapXp.toLocaleString('en-IN')} XP away (${pct}%)</td>
              </tr>
            </table>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#161C2C;border-radius:999px;overflow:hidden;height:7px;margin-bottom:10px;">
              <tr>
                <td width="${pct}%" style="background:linear-gradient(90deg,#7B61FF,#00F2FF,#FBBF24);height:7px;border-radius:999px;font-size:0;line-height:0;">&nbsp;</td>
                <td width="${100 - pct}%" style="height:7px;font-size:0;line-height:0;">&nbsp;</td>
              </tr>
            </table>
            <div style="font-size:12px;color:#94A3B8;line-height:1.55;">
              Roughly <strong style="color:#FFFFFF;">${estProblems} additional Medium problem${estProblems === 1 ? '' : 's'}</strong> would have placed you inside the Top 3 reward tier — earning a <strong style="color:#FBBF24;">verified certificate + 1 Month Free Premium Scholar</strong>.
            </div>
          </td>
        </tr>
      </table>`
    : '';

  const html = wrapLuxuryLayout({
    badge: `${shortMonth.toUpperCase()} RECAP`,
    logoSrc,
    title: `Your ${monthLabel || monthKey} Arena Summary`,
    subtitle: `A snapshot of your consistency this month — and your fresh start for ${nextMonthLabel}.`,
    preheader: `You finished #${numRank} with ${xpNum.toLocaleString('en-IN')} XP. ${nextMonthLabel} resets everyone to 0 XP today.`,
    bodyHtml: `
      <p style="margin:0 0 14px;">Hi <strong style="color:#FFFFFF;">${safeName}</strong>,</p>
      <p style="margin:0 0 20px;">
        Thank you for showing up and practicing in the <strong style="color:#FFFFFF;">SKiL MATRiX Coding Arena</strong> this month. You closed ${shortMonth} at <strong style="color:#00F2FF;">Rank #${numRank}</strong> with <strong style="color:#34D399;">${safeXp} Monthly XP</strong> — putting you firmly ahead of the curve going into the new season.
      </p>

      <!-- 3-Stat Personal Snapshot -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:18px;border-collapse:separate;border-spacing:8px 0;">
        <tr>
          <td width="33%" style="background:#0B0E17;border:1px solid #1E293B;border-radius:10px;padding:12px 10px;text-align:center;">
            <div style="font-size:8.5px;letter-spacing:1.3px;text-transform:uppercase;color:#94A3B8;font-weight:700;">Final Rank</div>
            <div style="font-size:18px;font-weight:800;color:#00F2FF;margin-top:4px;">#${numRank}</div>
          </td>
          <td width="33%" style="background:#0B0E17;border:1px solid #1E293B;border-radius:10px;padding:12px 10px;text-align:center;">
            <div style="font-size:8.5px;letter-spacing:1.3px;text-transform:uppercase;color:#94A3B8;font-weight:700;">Monthly XP</div>
            <div style="font-size:18px;font-weight:800;color:#34D399;margin-top:4px;">${safeXp} XP</div>
          </td>
          <td width="33%" style="background:#0B0E17;border:1px solid #1E293B;border-radius:10px;padding:12px 10px;text-align:center;">
            <div style="font-size:8.5px;letter-spacing:1.3px;text-transform:uppercase;color:#94A3B8;font-weight:700;">Solved</div>
            <div style="font-size:18px;font-weight:800;color:#FFFFFF;margin-top:4px;">${solvedNum} Problem${solvedNum === 1 ? '' : 's'}</div>
          </td>
        </tr>
      </table>

      ${thresholdBlock}

      <!-- Compact Starting Plan -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#0B0E17;border:1px solid #1E293B;border-radius:12px;overflow:hidden;margin-bottom:22px;">
        <tr>
          <td style="padding:11px 16px;border-bottom:1px solid #1E293B;font-size:9px;letter-spacing:1.4px;text-transform:uppercase;color:#94A3B8;font-weight:700;">
            Your ${safeNextMonth} Starting Plan
          </td>
        </tr>
        <tr>
          <td style="padding:10px 16px;border-bottom:1px solid #151B28;font-size:12px;color:#CBD5E1;">
            <strong style="color:#FFFFFF;">01 · Fresh Reset</strong> &nbsp;—&nbsp; Every coder starts at 0 XP today. Build an early lead.
          </td>
        </tr>
        <tr>
          <td style="padding:10px 16px;border-bottom:1px solid #151B28;font-size:12px;color:#CBD5E1;">
            <strong style="color:#FFFFFF;">02 · Daily Problem</strong> &nbsp;—&nbsp; Lock in streak bonuses with one consistent solve a day.
          </td>
        </tr>
        <tr>
          <td style="padding:10px 16px;font-size:12px;color:#CBD5E1;">
            <strong style="color:#FFFFFF;">03 · Monthly Contest</strong> &nbsp;—&nbsp; 5 curated challenges with high-value bonus XP.
          </td>
        </tr>
      </table>

      <!-- Distinct Dual CTAs -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 18px;">
        <tr>
          <td align="center">
            <a href="${arenaUrl}" target="_blank" style="display:inline-block;padding:12px 24px;background:linear-gradient(135deg,#7B61FF 0%,#00F2FF 100%);color:#FFFFFF;font-size:13px;font-weight:700;text-decoration:none;border-radius:9px;margin:4px 6px;">
              Start ${shortNextMonth} Season →
            </a>
            <a href="${leaderboardUrl}" target="_blank" style="display:inline-block;padding:11px 20px;background:#0F172A;color:#E2E8F0;border:1px solid #2A3A5E;font-size:13px;font-weight:700;text-decoration:none;border-radius:9px;margin:4px 6px;">
              View Leaderboard
            </a>
          </td>
        </tr>
      </table>

      <p style="margin:0;font-size:11.5px;color:#64748B;line-height:1.6;text-align:center;">
        Keep solving — consistent practice beats cramming every time. We'll send your next summary at the close of ${shortNextMonth}.
      </p>
    `
  });

  return { subject, html, numRank };
}

async function sendMonthlyArenaRecapEmail(payload) {
  const resend = getResendClient();
  if (!resend) throw new Error('RESEND_API_KEY is not configured on the server.');
  const built = buildMonthlyArenaRecapEmail(payload);
  const { data, error } = await resend.emails.send({
    from: EMAIL_FROM_TEAM,
    to: [String(payload.email || '').trim()],
    replyTo: EMAIL_SUPPORT_INBOX,
    subject: built.subject,
    html: built.html
  });
  if (error) throw new Error(error.message || 'Resend failed to send season recap email');
  return data;
}

module.exports = {
  isValidEmail,
  checkEmailRateLimit,
  syncContactToAudience,
  sendContactEmails,
  sendWelcomeEmail,
  sendWeeklyReportEmail,
  sendMonthlyWinnerCertificateEmail,
  buildMonthlyWinnerCertificateEmail,
  sendMonthlyArenaRecapEmail,
  buildMonthlyArenaRecapEmail
};
