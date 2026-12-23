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
function wrapLuxuryLayout({ badge, title, subtitle, preheader, bodyHtml }) {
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
            <td style="height:3px;background:linear-gradient(90deg,#7B61FF 0%,#00F2FF 55%,#FF2D95 100%);font-size:0;line-height:0;">&nbsp;</td>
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
                          <img src="${BRAND_LOGO_URL}" alt="SKiL MATRiX" width="34" height="34" style="display:block;border-radius:8px;border:1px solid #334155;">
                        </td>
                        <td valign="middle">
                          <div style="font-size:16px;font-weight:800;letter-spacing:1.4px;color:#FFFFFF;">SKiL <span style="color:#00F2FF;">MATRiX</span></div>
                          <div style="font-size:10px;letter-spacing:1.8px;text-transform:uppercase;color:#64748B;margin-top:2px;">Intelligence Behind The Talent</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td align="right" valign="middle">
                    <span style="display:inline-block;padding:5px 12px;border-radius:999px;background-color:#131C31;border:1px solid #2A3A5E;color:#00F2FF;font-size:10px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;">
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
    syncContactToAudience({ email, name, college, branch, plan, source: isFirstTime ? 'signup' : 'login' }).catch(() => {});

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

async function sendMonthlyWinnerCertificateEmail({ name, email, rank, monthKey, monthLabel, monthlyXp, planExpiry, certificateId }) {
    const resend = getResendClient();
    if (!resend) throw new Error('RESEND_API_KEY is not configured on the server.');

    const safeName = escapeHtml(name || 'Scholar');
    const safeEmail = escapeHtml(email);
    const numRank = Number(rank) || 1;
    const safeMonth = escapeHtml(monthLabel || monthKey || 'Monthly Season');
    const safeXp = escapeHtml(Number(monthlyXp || 0).toLocaleString());
    const rawSeed = `${name || ''}|${email}|${monthKey || ''}|${numRank}`;
    let hVal = 0x811c9dc5;
    for (let hi = 0; hi < rawSeed.length; hi++) {
        hVal ^= rawSeed.charCodeAt(hi);
        hVal = Math.imul(hVal, 0x01000193);
    }
    const uniqSuffix = (hVal >>> 0).toString(16).toUpperCase().padStart(8, '0').slice(0, 6);
    const safeCid = escapeHtml(certificateId || `SKM-CA-${String(monthKey || '202612').replace('-', '')}-R${numRank}-${uniqSuffix}`);
    const issueDateStr = escapeHtml(new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }));
    const expiryDateStr = planExpiry
        ? escapeHtml(new Date(planExpiry).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }))
        : '30 Days';

    const rankMeta = numRank === 1
        ? { title: 'FIRST PLACE · CHAMPION', medal: '🥇', accent: '#FBBF24', border: '#92400E', badgeBg: '#271C07', glow: '#F59E0B' }
        : (numRank === 2
            ? { title: 'SECOND PLACE · SILVER MEDALIST', medal: '🥈', accent: '#E2E8F0', border: '#475569', badgeBg: '#1E293B', glow: '#94A3B8' }
            : { title: 'THIRD PLACE · BRONZE MEDALIST', medal: '🥉', accent: '#FB923C', border: '#9A3412', badgeBg: '#2A1408', glow: '#EA580C' });

    const certUrl = `${SITE_URL}/pages/certificate.html?name=${encodeURIComponent(name || 'Scholar')}&email=${encodeURIComponent(email)}&rank=${numRank}&month=${encodeURIComponent(monthLabel || monthKey || '')}&xp=${encodeURIComponent(monthlyXp || 0)}&cid=${encodeURIComponent(safeCid)}&date=${encodeURIComponent(issueDateStr)}`;

    const html = wrapLuxuryLayout({
        badge: `RANK #${numRank} WINNER`,
        title: `Congratulations, ${name || 'Scholar'}!`,
        subtitle: `You finished #${numRank} on the SKiL MATRiX Coding Arena Monthly Leaderboard (${monthLabel || monthKey}).`,
        preheader: `Official SKiL MATRiX Certificate (${safeCid}) + 1 Month Free Premium Scholar unlocked!`,
        bodyHtml: `
          <p style="margin:0 0 18px;">Hi <strong style="color:#FFFFFF;">${safeName}</strong>,</p>
          <p style="margin:0 0 22px;">
            Your consistency in the <strong style="color:#FFFFFF;">SKiL MATRiX Coding Arena</strong> earned you <strong style="color:${rankMeta.accent};">Rank #${numRank}</strong> for <strong style="color:#FFFFFF;">${safeMonth}</strong>. Your <strong style="color:#34D399;">1 Month Free Premium Scholar</strong> pass is now active (valid until <strong style="color:#FFFFFF;">${expiryDateStr}</strong>).
          </p>

          <!-- LUXURY EMBEDDED CERTIFICATE CARD -->
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:linear-gradient(155deg,#0B0E17 0%,#06080E 100%);border:2px solid ${rankMeta.border};border-radius:16px;overflow:hidden;margin-bottom:24px;">
            <tr>
              <td style="height:4px;background:linear-gradient(90deg,${rankMeta.accent},#00F2FF,${rankMeta.accent});font-size:0;line-height:0;">&nbsp;</td>
            </tr>
            <tr>
              <td style="padding:26px 24px;text-align:center;">
                <div style="font-size:10px;letter-spacing:2.4px;text-transform:uppercase;color:#94A3B8;font-weight:700;margin-bottom:4px;">
                  ISSUED BY SKiL MATRiX · OFFICIAL CREDENTIAL
                </div>
                <div style="font-size:20px;font-weight:800;letter-spacing:1.4px;color:#FFFFFF;margin-bottom:14px;">
                  CERTIFICATE OF ACHIEVEMENT
                </div>

                <div style="display:inline-block;padding:5px 14px;border-radius:999px;background-color:${rankMeta.badgeBg};border:1px solid ${rankMeta.accent};color:${rankMeta.accent};font-size:11px;font-weight:800;letter-spacing:1.3px;margin-bottom:18px;">
                  ${rankMeta.medal} ${rankMeta.title}
                </div>

                <div style="font-size:11px;letter-spacing:1.4px;text-transform:uppercase;color:#94A3B8;margin-bottom:6px;">Proudly Presented To</div>
                <div style="font-size:28px;font-weight:800;color:#FFFFFF;font-family:Georgia,'Times New Roman',serif;letter-spacing:-0.2px;margin-bottom:4px;">
                  ${safeName}
                </div>
                <div style="font-size:12px;color:#64748B;margin-bottom:18px;">${safeEmail}</div>

                <div style="font-size:13px;color:#CBD5E1;line-height:1.65;max-width:450px;margin:0 auto 20px;">
                  Secured <strong style="color:${rankMeta.accent};">Rank #${numRank}</strong> in the <strong style="color:#FFFFFF;">SKiL MATRiX Coding Arena (${safeMonth})</strong> with <strong style="color:#34D399;">${safeXp} Monthly XP</strong>, demonstrating verified algorithmic excellence.
                </div>

                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#0A0D16;border:1px solid #1E293B;border-radius:10px;margin-bottom:16px;">
                  <tr>
                    <td style="padding:10px 12px;text-align:center;border-right:1px solid #1E293B;">
                      <div style="font-size:9px;letter-spacing:1.2px;text-transform:uppercase;color:#64748B;">Issued By</div>
                      <div style="font-size:12px;font-weight:700;color:#FFFFFF;margin-top:2px;">SKiL MATRiX</div>
                    </td>
                    <td style="padding:10px 12px;text-align:center;border-right:1px solid #1E293B;">
                      <div style="font-size:9px;letter-spacing:1.2px;text-transform:uppercase;color:#64748B;">Issue Date</div>
                      <div style="font-size:12px;font-weight:700;color:#FFFFFF;margin-top:2px;">${issueDateStr}</div>
                    </td>
                    <td style="padding:10px 12px;text-align:center;">
                      <div style="font-size:9px;letter-spacing:1.2px;text-transform:uppercase;color:#64748B;">Certificate ID</div>
                      <div style="font-size:11px;font-weight:700;color:#00F2FF;font-family:monospace;margin-top:2px;">${safeCid}</div>
                    </td>
                  </tr>
                </table>

                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #1E293B;padding-top:12px;">
                  <tr>
                    <td align="left" valign="bottom" style="padding-top:10px;">
                      <div style="font-size:12px;font-weight:700;color:#FFFFFF;">Issued by SKiL MATRiX</div>
                      <div style="font-size:10px;color:#64748B;letter-spacing:0.6px;">Official Coding &amp; Academic Authority</div>
                    </td>
                    <td align="right" valign="bottom" style="padding-top:10px;">
                      <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:${rankMeta.badgeBg};border:1px solid ${rankMeta.accent};color:${rankMeta.accent};font-size:10px;font-weight:700;">
                        ✓ VERIFIED BY SKiL MATRiX
                      </span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>

          ${renderButton('View & Print Official Certificate →', certUrl)}
        `
    });

    let attachments = [];
    try {
        const pdfBuffer = await generateWinnerCertificatePdf({
            name: name || 'Scholar',
            email: email.trim(),
            rank: numRank,
            monthLabel: monthLabel || monthKey || 'Monthly Season',
            monthlyXp: Number(monthlyXp || 0),
            issueDateStr,
            certificateId: safeCid,
            certUrl
        });
        attachments = [{
            filename: `SKiL-MATRiX-Certificate-${safeCid}.pdf`,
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
        subject: `🏆 Rank #${numRank} Certificate & Free Premium Unlocked | SKiL MATRiX (${monthLabel || monthKey})`,
        html,
        ...(attachments.length > 0 ? { attachments } : {})
    });

    if (error) throw new Error(error.message || 'Resend failed to send winner certificate email');
    return data;
}

module.exports = {
    isValidEmail,
    checkEmailRateLimit,
    syncContactToAudience,
    sendContactEmails,
    sendWelcomeEmail,
    sendWeeklyReportEmail,
    sendMonthlyWinnerCertificateEmail
};
