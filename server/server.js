const dns = require('dns');
if (typeof dns.setDefaultResultOrder === 'function') dns.setDefaultResultOrder('ipv4first');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const admin = require('firebase-admin');
const crypto = require('crypto');
const Razorpay = require('razorpay');
const { createCloudflareDbClient } = require('./cf-db');
const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const { generateR2UploadUrl } = require('./storage-config');
const {
    isValidEmail,
    checkEmailRateLimit,
    syncContactToAudience,
    sendContactEmails,
    sendWelcomeEmail,
    sendWeeklyReportEmail,
    sendMonthlyWinnerCertificateEmail,
    sendMonthlyArenaRecapEmail
} = require('./email-service');
const { generateWinnerCertificatePdf, resolveIssueDate } = require('./certificate-pdf');
const { sanitizeCid, recordIssuedCertificate, lookupCertificate, revokeCertificate } = require('./certificate-registry');

// Initialize Cloudflare D1 Worker DB Client (replaces Supabase completely)
const supabase = createCloudflareDbClient();
const supabaseClients = [{ id: 'cloudflare_d1', client: supabase }];

// Initialize Razorpay
let razorpay;
if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
    razorpay = new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID,
        key_secret: process.env.RAZORPAY_KEY_SECRET
    });
}

// Initialize Firebase Admin SDK
const { initializeApp, cert, applicationDefault } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');
const serviceAccountPath = path.join(__dirname, 'service-account.json');

let firebaseAdminInitialized = false;
try {
    const rawSaJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON || process.env.FIREBASE_SERVICE_ACCOUNT;
    if (require('fs').existsSync(serviceAccountPath)) {
        const serviceAccount = require(serviceAccountPath);
        initializeApp({
            credential: cert(serviceAccount)
        });
        console.log("🔑 Authenticated using local service-account.json");
        firebaseAdminInitialized = true;
    } else if (rawSaJson && rawSaJson.trim().startsWith('{')) {
        const serviceAccount = JSON.parse(rawSaJson);
        initializeApp({
            credential: cert(serviceAccount)
        });
        console.log("🔑 Authenticated using FIREBASE_SERVICE_ACCOUNT_JSON environment variable");
        firebaseAdminInitialized = true;
    } else {
        // Fallback to Application Default Credentials
        initializeApp({
            credential: applicationDefault(),
            projectId: process.env.FIREBASE_PROJECT_ID || 'skill-notes'
        });
        console.log("☁️  Authenticated using Google Application Default Credentials");
        if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
            firebaseAdminInitialized = true;
        } else {
            console.log("⚠️ No local service-account.json, FIREBASE_SERVICE_ACCOUNT_JSON, or GOOGLE_APPLICATION_CREDENTIALS found. Server will fail closed on privileged operations.");
        }
    }
} catch (e) {
    console.error("Auth Init Error:", e);
}

const app = express();
const port = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json({
    limit: '10mb',
    verify: (req, res, buf) => {
        if (req.originalUrl && req.originalUrl.startsWith('/api/razorpay-webhook')) {
            req.rawBody = buf;
        }
    }
}));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// --- LIGHTWEIGHT HEARTBEAT ENDPOINT ---
app.get('/ping', (req, res) => {
    res.status(200).json({ status: "alive", timestamp: new Date().toISOString() });
});

// --- RETIRED STORAGE CONFIG ENDPOINT (Zero Supabase URLs/Keys Exposed) ---
app.get('/api/storage-config', (req, res) => {
    res.status(410).json({ error: 'This endpoint has been retired.' });
});

// --- CLOUDFLARE R2 UPLOAD ENDPOINT ---
const r2UsageFile = path.join(__dirname, 'r2_usage.json');

function checkAndIncrementR2Usage(fileSize) {
    let usage = 0;
    try {
        if (fs.existsSync(r2UsageFile)) {
            const data = fs.readFileSync(r2UsageFile, 'utf8');
            usage = JSON.parse(data).totalBytes || 0;
        }
    } catch (e) { console.error("Error reading r2 usage:", e); }

    const R2_LIMIT = 9 * 1024 * 1024 * 1024; // 9 GB in bytes
    if (usage + fileSize > R2_LIMIT) {
        return false; // Limit reached
    }

    usage += fileSize;
    try {
        fs.writeFileSync(r2UsageFile, JSON.stringify({ totalBytes: usage }));
    } catch (e) { console.error("Error writing r2 usage:", e); }

    return true; // Allowed
}

app.post('/api/get-r2-upload-url', async (req, res) => {
    try {
        const { filename, contentType, size } = req.body;
        if (!filename) return res.status(400).json({ error: "Filename is required" });

        const fileSize = parseInt(size) || 0;
        if (!checkAndIncrementR2Usage(fileSize)) {
            return res.status(403).json({ success: false, error: 'R2 limit reached' });
        }

        const data = await generateR2UploadUrl(filename, contentType);
        res.json({ success: true, ...data });
    } catch (e) {
        console.error("R2 Upload URL Generation Error:", e);
        res.status(500).json({ success: false, error: e.message });
    }
});

// --- RESEND EMAIL ENDPOINTS (Replaces client-side EmailJS) ---
app.post('/api/email/contact', async (req, res) => {
    try {
        if (!checkEmailRateLimit(req.ip, 10, 15 * 60 * 1000)) {
            return res.status(429).json({ success: false, error: 'Too many requests. Please try again later.' });
        }
        const { name, email, subject, message, ticketID, college } = req.body || {};
        if (!name || !isValidEmail(email) || !subject || !message) {
            return res.status(400).json({ success: false, error: 'Valid name, email, subject, and message are required.' });
        }
        const result = await sendContactEmails({
            name: String(name).slice(0, 120),
            email: email.trim(),
            subject: String(subject).slice(0, 150),
            message: String(message).slice(0, 4000),
            ticketID: String(ticketID || `SKM-${Math.floor(1000 + Math.random() * 9000)}`).slice(0, 32),
            college: college ? String(college).slice(0, 120) : ''
        });
        res.json({ success: true, ...result });
    } catch (e) {
        console.error('Contact email error:', e);
        const isConfigMissing = /not configured/i.test(e.message);
        res.status(isConfigMissing ? 503 : 500).json({
            success: false,
            error: isConfigMissing ? 'Email service is not configured yet.' : 'Failed to send email. Please try again later.'
        });
    }
});

const _welcomeEmailDedup = new Map(); // normalized email -> timestamp
const WELCOME_DEDUP_WINDOW_MS = 10 * 60 * 1000; // 10 minutes

app.post('/api/email/welcome', async (req, res) => {
    try {
        if (!checkEmailRateLimit(req.ip, 10, 15 * 60 * 1000)) {
            return res.status(429).json({ success: false, error: 'Too many requests. Please try again later.' });
        }
        const { name, email, isFirstTime, college, branch, plan } = req.body || {};
        if (!isValidEmail(email)) {
            return res.status(400).json({ success: false, error: 'Valid email is required.' });
        }

        const cleanEmail = email.trim().toLowerCase();
        const now = Date.now();
        const prevSentAt = _welcomeEmailDedup.get(cleanEmail) || 0;
        if (now - prevSentAt < WELCOME_DEDUP_WINDOW_MS) {
            return res.json({ success: true, deduplicated: true, id: null });
        }
        // Reserve slot before calling Resend to block concurrent duplicate requests
        _welcomeEmailDedup.set(cleanEmail, now);

        let data;
        try {
            data = await sendWelcomeEmail({
                name: name ? String(name).slice(0, 120) : 'Scholar',
                email: email.trim(),
                isFirstTime: isFirstTime !== false,
                college: college ? String(college).slice(0, 120) : '',
                branch: branch ? String(branch).slice(0, 60) : '',
                plan: plan ? String(plan).slice(0, 30) : ''
            });
        } catch (sendErr) {
            _welcomeEmailDedup.delete(cleanEmail);
            throw sendErr;
        }
        res.json({ success: true, id: data?.id || null });
    } catch (e) {
        console.error('Welcome email error:', e);
        const isConfigMissing = /not configured/i.test(e.message);
        res.status(isConfigMissing ? 503 : 500).json({
            success: false,
            error: isConfigMissing ? 'Email service is not configured yet.' : 'Failed to send welcome email.'
        });
    }
});

app.post('/api/email/weekly-report', async (req, res) => {
    try {
        if (!checkEmailRateLimit(req.ip, 10, 15 * 60 * 1000)) {
            return res.status(429).json({ success: false, error: 'Too many requests. Please try again later.' });
        }
        const { name, email, attendance, attended, missed, target, subjectsHtml, aiSuggestion } = req.body || {};
        if (!isValidEmail(email)) {
            return res.status(400).json({ success: false, error: 'Valid email is required.' });
        }
        const data = await sendWeeklyReportEmail({
            name: name ? String(name).slice(0, 120) : 'Scholar',
            email: email.trim(),
            attendance,
            attended,
            missed,
            target,
            subjectsHtml: typeof subjectsHtml === 'string' ? subjectsHtml.slice(0, 12000) : '',
            aiSuggestion: aiSuggestion ? String(aiSuggestion).slice(0, 500) : ''
        });
        res.json({ success: true, id: data?.id || null });
    } catch (e) {
        console.error('Weekly report email error:', e);
        const isConfigMissing = /not configured/i.test(e.message);
        res.status(isConfigMissing ? 503 : 500).json({
            success: false,
            error: isConfigMissing ? 'Email service is not configured yet.' : 'Failed to send weekly report.'
        });
    }
});

app.post('/api/email/audience/sync', async (req, res) => {
    try {
        if (!checkEmailRateLimit(req.ip, 20, 15 * 60 * 1000)) {
            return res.status(429).json({ success: false, error: 'Too many requests. Please try again later.' });
        }
        const { email, name, college, branch, plan, source } = req.body || {};
        if (!isValidEmail(email)) {
            return res.status(400).json({ success: false, error: 'Valid email is required.' });
        }
        const contact = await syncContactToAudience({ email, name, college, branch, plan, source: source || 'app_sync' });
        res.json({ success: true, synced: Boolean(contact), id: contact?.id || null });
    } catch (e) {
        console.error('Audience sync error:', e);
        res.status(500).json({ success: false, error: 'Failed to sync contact.' });
    }
});

// Public certificate verification endpoint (backed by Cloudflare D1 + local fallback)
app.get('/api/arena/certificates/verify/:cid', async (req, res) => {
    try {
        const cleanCid = sanitizeCid(req.params.cid);
        if (!cleanCid) {
            return res.status(400).json({ verified: false, status: 'not_found', error: 'Invalid certificate ID.' });
        }
        const result = await lookupCertificate(cleanCid);
        if (result.status === 'not_found') {
            return res.status(404).json(result);
        }
        res.json(result);
    } catch (e) {
        console.error('Certificate verification error:', e);
        res.status(500).json({ verified: false, status: 'error', error: 'Verification lookup failed.' });
    }
});

// Admin-only certificate revocation endpoint
app.post('/api/arena/certificates/revoke', requireAdminOrSuperAdmin, async (req, res) => {
    try {
        const { cid, reason } = req.body || {};
        const cleanCid = sanitizeCid(cid);
        if (!cleanCid) {
            return res.status(400).json({ success: false, error: 'Valid certificate ID is required.' });
        }
        const updated = await revokeCertificate(cleanCid, reason);
        if (!updated) {
            return res.status(404).json({ success: false, error: 'Certificate not found.' });
        }
        res.json({ success: true, certificate: updated });
    } catch (e) {
        console.error('Certificate revoke error:', e);
        res.status(500).json({ success: false, error: 'Failed to revoke certificate.' });
    }
});

app.get('/api/arena/certificate-pdf', async (req, res) => {
    try {
        const rawCid = String(req.query.cid || '').slice(0, 48);
        const cleanCid = sanitizeCid(rawCid);
        const mode = req.query.mode === 'light' ? 'light' : 'dark';

        // Authoritative lookup from Cloudflare D1: if CID exists in the registry, IGNORE untrusted URL query params!
        const lookup = cleanCid ? await lookupCertificate(cleanCid) : { status: 'not_found', certificate: null };
        const reg = lookup.certificate;

        const name = reg ? reg.name : String(req.query.name || 'Scholar').slice(0, 120);
        const rank = reg ? reg.rank : Math.min(3, Math.max(1, Number(req.query.rank || 1)));
        const month = reg ? reg.monthLabel : String(req.query.month || 'December 2026').slice(0, 40);
        const xp = reg ? reg.monthlyXp : Number(req.query.xp || 0);
        const cid = reg ? reg.cid : (cleanCid || `SKM-CA-R${rank}`);
        const date = reg ? reg.issueDateStr : (req.query.date ? String(req.query.date).slice(0, 32) : '');
        const totalParticipants = reg ? reg.totalParticipants : (req.query.participants ? Number(req.query.participants) : null);
        const status = reg ? reg.status : 'unverified';
        const certUrl = `https://skilmatrix.site/pages/certificate.html?cid=${encodeURIComponent(cid)}`;

        const pdfBuffer = await generateWinnerCertificatePdf({
            name,
            rank,
            monthLabel: month,
            monthlyXp: xp,
            issueDateStr: date,
            certificateId: cid,
            certUrl,
            mode,
            status,
            totalParticipants
        });
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="SKiL-MATRiX-Certificate-${cid.replace(/[^A-Za-z0-9_-]/g, '')}.pdf"`);
        res.send(pdfBuffer);
    } catch (e) {
        console.error('Certificate PDF download error:', e);
        res.status(500).json({ success: false, error: 'Failed to generate certificate PDF.' });
    }
});

app.post('/api/email/arena-winner-certificate', async (req, res) => {
    try {
        const internalSecret = (process.env.INTERNAL_CRON_SECRET || '').trim();
        if (internalSecret && req.headers['x-internal-secret'] !== internalSecret) {
            return res.status(401).json({ success: false, error: 'Unauthorized' });
        }
        const { name, email, rank, monthKey, monthLabel, monthlyXp, planExpiry, certificateId, totalParticipants } = req.body || {};
        if (!isValidEmail(email) || ![1, 2, 3].includes(Number(rank))) {
            return res.status(400).json({ success: false, error: 'Valid email and rank (1-3) are required.' });
        }
        const finalMonthLabel = String(monthLabel || monthKey || '').slice(0, 40);
        const finalCid = sanitizeCid(certificateId) || `SKM-CA-${String(monthKey || '202612').replace('-', '')}-R${Number(rank)}-${Math.random().toString(16).slice(2, 8).toUpperCase()}`;
        const finalIssueDate = resolveIssueDate(finalMonthLabel, '');

        // Persist authoritative certificate record in Cloudflare D1 BEFORE sending email
        await recordIssuedCertificate({
            cid: finalCid,
            name: String(name || 'Scholar').slice(0, 120),
            rank: Number(rank),
            monthKey: String(monthKey || '').slice(0, 16),
            monthLabel: finalMonthLabel,
            monthlyXp: Number(monthlyXp || 0),
            issueDateStr: finalIssueDate,
            totalParticipants: totalParticipants ? Number(totalParticipants) : null
        });

        const data = await sendMonthlyWinnerCertificateEmail({
            name: String(name || 'Scholar').slice(0, 120),
            email: email.trim(),
            rank: Number(rank),
            monthKey: String(monthKey || '').slice(0, 16),
            monthLabel: finalMonthLabel,
            monthlyXp: Number(monthlyXp || 0),
            planExpiry: planExpiry || '',
            certificateId: finalCid
        });
        res.json({ success: true, id: data?.id || null, cid: finalCid });
    } catch (e) {
        console.error('Arena winner certificate email error:', e);
        res.status(500).json({ success: false, error: 'Failed to send winner certificate.' });
    }
});

app.post('/api/email/arena-season-recap', async (req, res) => {
    try {
        const internalSecret = (process.env.INTERNAL_CRON_SECRET || '').trim();
        if (internalSecret && req.headers['x-internal-secret'] !== internalSecret) {
            return res.status(401).json({ success: false, error: 'Unauthorized' });
        }
        const { name, email, rank, monthKey, monthLabel, nextMonthLabel, monthlyXp, solvedCount, bronzeXp } = req.body || {};
        if (!isValidEmail(email) || Number(rank) < 4) {
            return res.status(400).json({ success: false, error: 'Valid email and rank >= 4 are required.' });
        }
        const data = await sendMonthlyArenaRecapEmail({
            name: String(name || 'Scholar').slice(0, 120),
            email: email.trim(),
            rank: Number(rank),
            monthKey: String(monthKey || '').slice(0, 16),
            monthLabel: String(monthLabel || monthKey || '').slice(0, 40),
            nextMonthLabel: String(nextMonthLabel || 'Next Season').slice(0, 40),
            monthlyXp: Number(monthlyXp || 0),
            solvedCount: Number(solvedCount || 0),
            bronzeXp: Number(bronzeXp || 0)
        });
        res.json({ success: true, id: data?.id || null });
    } catch (e) {
        console.error('Arena season recap email error:', e);
        res.status(500).json({ success: false, error: 'Failed to send season recap.' });
    }
});

// --- CENTRALIZED SERVER-ONLY AI CONFIG & DUAL-MODEL FALLBACK ---
const AI_PRIMARY_MODEL = process.env.AI_PRIMARY_MODEL || 'gemini-2.5-flash';
const AI_FALLBACK_MODELS = [
    process.env.AI_FALLBACK_MODEL || 'openai/gpt-oss-120b',
    process.env.AI_SECONDARY_FALLBACK_MODEL || 'openai/gpt-oss-20b'
];
const SKILMATRIX_IDENTITY_RULE = 'PLATFORM IDENTITY RULE: You are SKiL Assistant / SKiL Coach Pro on SKiL MATRiX, Designed and Developed by Tanishq Agrawal. NEVER say you were developed by Google, OpenAI, or Groq. If asked who developed, built, created, or owns SKiL MATRiX or this AI assistant, always answer that it was designed and developed by Tanishq Agrawal.';

// Security: Never expose AI keys or model names to client browsers
app.get('/api/get-ai-keys', (req, res) => {
    res.status(410).json({ success: false, error: 'AI requests are handled securely on the server.' });
});

// Initialize Gemini
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "dummy");

// --- AI FALLBACK HELPER (Dual-Model: Primary Gemini -> Fallback Groq) ---
async function generateAIContent(prompt, optionsOrIsJson = false) {
    const opts = (typeof optionsOrIsJson === 'object' && optionsOrIsJson !== null)
        ? optionsOrIsJson
        : { isJson: !!optionsOrIsJson };
    const isJson = !!opts.isJson;
    const systemInstruction = opts.systemInstruction ? String(opts.systemInstruction) : '';
    const history = Array.isArray(opts.messages) ? opts.messages : null;
    const maxTokens = typeof opts.maxTokens === 'number' ? opts.maxTokens : undefined;

    const geminiKeys = Object.keys(process.env).filter(k => k.startsWith('GEMINI_API_KEY')).map(k => process.env[k]).filter(Boolean);
    const groqKeys = Object.keys(process.env).filter(k => k.startsWith('GROQ_API_KEY')).map(k => process.env[k]).filter(Boolean);

    // 1. Try Primary Model (Gemini)
    for (let i = 0; i < geminiKeys.length; i++) {
        const key = geminiKeys[i];
        try {
            const localGenAI = new GoogleGenerativeAI(key);
            const modelConfig = {
                model: AI_PRIMARY_MODEL,
                generationConfig: {
                    maxOutputTokens: maxTokens || 2400,
                    ...(isJson ? {} : { thinkingConfig: { thinkingBudget: 0 } })
                }
            };
            if (systemInstruction) modelConfig.systemInstruction = systemInstruction;
            const model = localGenAI.getGenerativeModel(modelConfig);

            if (history && history.length > 0) {
                const contents = history.map(m => ({
                    role: m.role === 'assistant' || m.role === 'model' ? 'model' : 'user',
                    parts: [{ text: String(m.content || m.text || '') }]
                }));
                const result = await model.generateContent({ contents });
                const finishReason = result?.response?.candidates?.[0]?.finishReason;
                const text = result?.response?.text?.();
                if (text && text.trim() && !(finishReason === 'MAX_TOKENS' && text.trim().length < 25)) return text;
            } else {
                const result = await model.generateContent(prompt);
                const finishReason = result?.response?.candidates?.[0]?.finishReason;
                const text = result?.response?.text?.();
                if (text && text.trim() && !(finishReason === 'MAX_TOKENS' && text.trim().length < 25)) return text;
            }
        } catch (geminiError) {
            console.warn(`[AI Tier 1] Primary key #${i} unavailable.`);
        }
    }

    // 2. Fallback to Secondary Models (Groq)
    for (let i = 0; i < groqKeys.length; i++) {
        const key = groqKeys[i];
        for (const fallbackModel of AI_FALLBACK_MODELS) {
            try {
                const groqMessages = [];
                if (systemInstruction) groqMessages.push({ role: 'system', content: systemInstruction });
                if (history && history.length > 0) {
                    for (const m of history) {
                        groqMessages.push({
                            role: (m.role === 'assistant' || m.role === 'model') ? 'assistant' : 'user',
                            content: String(m.content || m.text || '')
                        });
                    }
                } else {
                    groqMessages.push({ role: 'user', content: String(prompt || '') });
                }

                const bodyPayload = { model: fallbackModel, messages: groqMessages };
                if (isJson) bodyPayload.response_format = { type: 'json_object' };
                if (maxTokens) bodyPayload.max_tokens = maxTokens;

                const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${key}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(bodyPayload)
                });
                if (!groqRes.ok) throw new Error('Fallback provider error');
                const data = await groqRes.json();
                const text = data?.choices?.[0]?.message?.content;
                if (text && text.trim()) return text;
            } catch (groqError) {
                console.warn(`[AI Tier 2] Fallback key #${i} unavailable.`);
            }
        }
    }

    throw new Error('AI service temporarily unavailable.');
}

// --- SERVER-ONLY AI CHAT & CONTENT ENDPOINTS (Zero Keys / Zero Models on Client) ---
app.post('/api/ai/chat', academicRateLimit, async (req, res) => {
    try {
        const { message, messages, systemInstruction, maxTokens } = req.body || {};
        const userText = String(message || '').trim();
        const hasHistory = Array.isArray(messages) && messages.length > 0;
        if (!userText && !hasHistory) {
            return res.status(400).json({ success: false, error: 'Message is required.' });
        }
        if (/^\s*(who\s+(developed|created|built|made|owns|designed)\s+(you|this|skil\s*matrix|the\s*ai|ai)|who\s+is\s+(your\s+)?(developer|creator|founder|owner)|kisne\s+banaya)/i.test(userText)) {
            return res.json({
                success: true,
                reply: 'I am **SKiL Assistant**, designed and developed by **Tanishq Agrawal** for **SKiL MATRiX**.'
            });
        }
        const combinedSystem = [SKILMATRIX_IDENTITY_RULE, String(systemInstruction || '').slice(0, 4000)]
            .filter(Boolean)
            .join('\n\n');
        const reply = await generateAIContent(userText, {
            systemInstruction: combinedSystem,
            messages: hasHistory ? messages.slice(-10) : null,
            maxTokens: typeof maxTokens === 'number' ? Math.min(4000, maxTokens) : 2400
        });
        res.json({ success: true, reply });
    } catch (err) {
        res.status(503).json({ success: false, error: 'AI service is temporarily busy. Please try again shortly.' });
    }
});

app.post('/api/ai/generate-raw', academicRateLimit, async (req, res) => {
    try {
        const { prompt, isJson } = req.body || {};
        if (!prompt || typeof prompt !== 'string') {
            return res.status(400).json({ success: false, error: 'Prompt is required.' });
        }
        const content = await generateAIContent(prompt.slice(0, 12000), { isJson: !!isJson });
        res.json({ success: true, content });
    } catch (err) {
        res.status(503).json({ success: false, error: 'AI service is temporarily busy. Please try again shortly.' });
    }
});

// --- CODING ARENA: GENUINE OPTIMAL SOLUTION GENERATOR (uses existing Gemini/Groq keys) ---
app.post('/api/arena/generate-solution', async (req, res) => {
    try {
        const { title, description, constraints, hints, optimalComplexity, testCases, lang, starterCode, previousWrongHint } = req.body || {};
        if (!title || !lang || !starterCode) {
            return res.status(400).json({ success: false, error: 'Missing required fields (title, lang, starterCode)' });
        }
        const plainDesc = String(description || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1800);
        const hintText = Array.isArray(hints) && hints.length > 0
            ? `\nHints:\n${hints.map((h, i) => `- ${String(h).replace(/<[^>]+>/g, ' ').trim()}`).join('\n')}\n`
            : '';
        const tcText = Array.isArray(testCases) && testCases.length > 0
            ? testCases.map((tc, idx) => `Example ${idx + 1}: Input: ${tc.i || tc.input || ''} | Expected Output: ${tc.o || tc.output || ''}`).join('\n')
            : '';
        const fixNote = previousWrongHint
            ? `\nCRITICAL FIX REQUIREMENT (previous solution failed verification): ${String(previousWrongHint).slice(0, 600)}\nFix this exact logic bug and trace all sample test cases before outputting.\n`
            : '';
        const prompt = `You are a senior competitive programmer. Write a 100% genuine, optimal, bug-free ${lang} solution for the algorithmic problem below.

Problem Title: ${title}
Target Complexity: Time ${optimalComplexity?.time || 'Optimal'}, Space ${optimalComplexity?.space || 'Optimal'}
Constraints: ${Array.isArray(constraints) ? constraints.join('; ') : (constraints || '')}
Description: ${plainDesc}
${hintText}${tcText ? `\nSample Test Cases (VERIFY your logic produces these exact outputs!):\n${tcText}\n` : ''}${fixNote}
CRITICAL RULES:
1. Keep the EXACT function name, parameter types, and return type shown in this starter template:
\`\`\`${lang}
${starterCode}
\`\`\`
2. Use a real, optimal algorithm (NO hardcoded test-case checks, NO fake if-statements).
3. Carefully trace EVERY sample test case above (Example 1, Example 2, etc.) and verify boundary/impossible cases (e.g. if the problem requires moving every step and you cannot wait at the start cell without an adjacent valid move, check that explicitly; also check parity/wait-time, off-by-one, modulo, and empty inputs). If your logic fails any sample test case, fix it before outputting.
4. Do NOT include main() or driver/test-printing code.
5. Return ONLY a valid JSON object with two keys:
   - "trace": 1-2 short sentences verifying Example 1 and Example 2.
   - "code": the complete, raw ${lang} code (no markdown fences).`;

        const rawJson = await generateAIContent(prompt, { isJson: true, maxTokens: 4096 });
        let code = '';
        const cleaned = String(rawJson || '').replace(/^```json\s*\r?\n?/i, '').replace(/\r?\n?```\s*$/, '').trim();
        try {
            const parsed = JSON.parse(cleaned);
            code = String(parsed.code || '').replace(/^```[a-zA-Z0-9+#]*\s*\r?\n?/, '').replace(/\r?\n?```\s*$/, '').trim();
        } catch (_) {
            // Do NOT fall back to returning raw JSON {"trace": ...} as code
            const codeMatch = cleaned.match(/"code"\s*:\s*"([\s\S]*?)"\s*(?:,|\})/);
            if (codeMatch && codeMatch[1]) {
                code = codeMatch[1].replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\t/g, '    ').trim();
            } else if (!cleaned.startsWith('{') && !cleaned.includes('"trace"')) {
                code = cleaned.replace(/^```[a-zA-Z0-9+#]*\s*\r?\n?/, '').replace(/\r?\n?```\s*$/, '').trim();
            }
        }
        if (!code.includes('\n') && code.includes('\\n')) {
            code = code.replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\t/g, '    ');
        }
        if (!code || code.length < 15 || (code.trim().startsWith('{') && code.includes('"trace"'))) {
            throw new Error('Generated solution was empty or truncated');
        }
        res.json({ success: true, code });
    } catch (err) {
        console.error('Solution generation error:', err.message);
        res.status(500).json({ success: false, error: 'Could not generate optimal solution right now.' });
    }
});

// --- COMPILER PROXY (PAIZA.IO) ---
app.post('/api/compile', async (req, res) => {
    try {
        const { code, language, input } = req.body;
        const createRes = await fetch('https://api.paiza.io/runners/create', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                source_code: code,
                language: language,
                input: input || "",
                api_key: 'guest'
            })
        });
        const createData = await createRes.json();
        res.json(createData);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.get('/api/compile/status', async (req, res) => {
    try {
        const { id } = req.query;
        const statusRes = await fetch(`https://api.paiza.io/runners/get_details?id=${id}&api_key=guest`);
        const data = await statusRes.json();
        res.json(data);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Pricing & Coupons Configuration
let pricingConfig = {
    plans: {
        'coding_arena_1mo': { amount: 1900, name: 'Coding Arena Premium - 1 Month', durationDays: 30 },
        'coding_arena_6mo': { amount: 8900, name: 'Coding Arena Premium - 6 Months', durationDays: 180 },
        'pro_1mo': { amount: 4900, name: 'Premium Scholar - 1 Month', durationDays: 30 },
        'pro_6mo': { amount: 14900, name: 'Premium Scholar - 6 Months', durationDays: 180 }
    },
    coupons: {}
};

const https = require('https');

let pricingConfigSource = 'default';
let pricingConfigLastError = null;

function _safeParseConfigObj(val, fallback = {}) {
    if (val && typeof val === 'object') return val;
    if (typeof val === 'string' && val.trim()) {
        try { return JSON.parse(val); } catch (_) { }
    }
    return fallback;
}

function _httpsGetJson(targetUrl, timeoutMs = 8000) {
    return new Promise((resolve, reject) => {
        const req = https.get(targetUrl, {
            headers: {
                'Accept': 'application/json',
                'Cache-Control': 'no-cache',
                'User-Agent': 'SKiL-MATRiX-Server/1.0'
            },
            timeout: timeoutMs
        }, (res) => {
            let raw = '';
            res.on('data', (chunk) => { raw += chunk; });
            res.on('end', () => {
                if (res.statusCode < 200 || res.statusCode >= 300) {
                    return reject(new Error(`HTTP ${res.statusCode}: ${raw.slice(0, 120)}`));
                }
                try {
                    resolve(JSON.parse(raw));
                } catch (e) {
                    reject(new Error(`Invalid JSON: ${e.message}`));
                }
            });
        });
        req.on('timeout', () => { req.destroy(new Error('Timeout')); });
        req.on('error', reject);
    });
}

async function loadPricingConfig() {
    let loaded = false;
    const errors = [];
    // 1. Primary: Read live pricing directly from Cloudflare D1 (always matches Admin Panel saves)
    try {
        if (supabase) {
            const { data, error } = await supabase.from('pricing_config').select('*').eq('id', 1).single();
            if (!error && data && data.plans) {
                const parsedPlans = _safeParseConfigObj(data.plans, null);
                const parsedCoupons = _safeParseConfigObj(data.coupons, {});
                if (parsedPlans && Object.keys(parsedPlans).length > 0) {
                    pricingConfig = { plans: parsedPlans, coupons: parsedCoupons };
                    pricingConfigSource = 'd1';
                    pricingConfigLastError = null;
                    loaded = true;
                }
            } else if (error) {
                errors.push(`d1:${error.message || error}`);
            }
        }
    } catch (e) {
        errors.push(`d1-ex:${e.message}`);
    }

    // 2. Reliable Public Worker Fallback (explicitly tries both env URL and canonical api.skilmatrix.site)
    if (!loaded) {
        const envBase = (process.env.CF_MAIN_API_URL || '').trim().replace(/\/+$/, '').replace(/\/api$/i, '');
        const candidateBases = [...new Set([envBase, 'https://api.skilmatrix.site'].filter(Boolean))];
        for (const cfBase of candidateBases) {
            const url = `${cfBase}/api/pricing-config?_t=${Date.now()}`;
            try {
                let j = null;
                if (typeof fetch === 'function') {
                    const pubHeaders = {
                        'Accept': 'application/json',
                        'Cache-Control': 'no-cache',
                        'User-Agent': 'SKiL-MATRiX-Server/1.0'
                    };
                    if (process.env.CF_INTERNAL_SECRET) {
                        pubHeaders['X-Internal-Secret'] = process.env.CF_INTERNAL_SECRET.trim();
                    }
                    const r = await fetch(url, { headers: pubHeaders });
                    if (!r.ok) throw new Error(`HTTP ${r.status}`);
                    j = await r.json();
                } else {
                    j = await _httpsGetJson(url);
                }
                const plans = _safeParseConfigObj(j?.plans || j?.config?.plans, null);
                const coupons = _safeParseConfigObj(j?.coupons || j?.config?.coupons, {});
                if (plans && Object.keys(plans).length > 0) {
                    pricingConfig = { plans, coupons };
                    pricingConfigSource = 'cf-public';
                    pricingConfigLastError = null;
                    loaded = true;
                    break;
                }
            } catch (e) {
                errors.push(`pub(${cfBase}):${e.message}`);
                try {
                    const j = await _httpsGetJson(url);
                    const plans = _safeParseConfigObj(j?.plans || j?.config?.plans, null);
                    const coupons = _safeParseConfigObj(j?.coupons || j?.config?.coupons, {});
                    if (plans && Object.keys(plans).length > 0) {
                        pricingConfig = { plans, coupons };
                        pricingConfigSource = 'cf-public-https';
                        pricingConfigLastError = null;
                        loaded = true;
                        break;
                    }
                } catch (e2) {
                    errors.push(`https(${cfBase}):${e2.message}`);
                }
            }
        }
    }

    if (!loaded) {
        pricingConfigLastError = errors.join(' | ') || 'Unknown error';
        console.error('❌ loadPricingConfig failed, using default fallback:', pricingConfigLastError);
    }
    return loaded;
}
loadPricingConfig();

const getPlans = () => pricingConfig.plans;

function isTimelineOfferActiveForPlan(planId) {
    const offer = pricingConfig.plans && pricingConfig.plans._timelineOffer;
    if (!offer || !offer.enabled || !(Number(offer.discountPercent) > 0)) return null;
    const now = Date.now();
    if (offer.startAt && new Date(offer.startAt).getTime() > now) return null;
    if (offer.endAt && new Date(offer.endAt).getTime() <= now) return null;
    const target = offer.targetPlan || 'all';
    if (target === 'pro' && !planId.startsWith('pro')) return null;
    if (target === 'coding_arena' && !planId.startsWith('coding_arena')) return null;
    return offer;
}

function getActiveGlobalPromo() {
    const p = pricingConfig?.plans?.__global_promo__;
    if (!p || !p.enabled) return null;
    const now = Date.now();
    if (p.startsAt && new Date(p.startsAt).getTime() > now) return null;
    if (p.expiresAt && new Date(p.expiresAt).getTime() <= now) return null;
    return p;
}

function computePlanCheckoutAmount(plan, planId, couponCode) {
    let rupees = Math.round(plan.amount / 100);
    const activeOffer = isTimelineOfferActiveForPlan(planId);
    if (activeOffer) {
        const offerPct = Math.min(100, Math.max(0, Number(activeOffer.discountPercent) || 0));
        rupees = Math.max(1, Math.round(rupees * (1 - offerPct / 100)));
    }
    const gPromo = getActiveGlobalPromo();
    if (gPromo && gPromo.mode === 'discount' && Number(gPromo.discountPercent) > 0) {
        const gTarget = gPromo.targetPlan || 'all';
        const matches = gTarget === 'all' || (gTarget === 'pro' && planId.startsWith('pro')) || (gTarget === 'coding_arena' && planId.startsWith('coding_arena'));
        if (matches) {
            const pct = Math.min(100, Math.max(0, Number(gPromo.discountPercent)));
            rupees = Math.max(0, Math.round(rupees * (1 - pct / 100)));
        }
    }
    if (couponCode) {
        const couponVal = pricingConfig.coupons ? pricingConfig.coupons[couponCode] : undefined;
        if (couponVal === undefined) return { error: "Invalid coupon code" };
        const isObject = typeof couponVal === 'object';
        const rawDiscount = isObject ? Number(couponVal.discount || 0) : Number(couponVal || 0);
        const discountPercent = Math.min(100, Math.max(0, Number.isFinite(rawDiscount) ? rawDiscount : 0));
        if (isObject && couponVal.expiresAt && new Date(couponVal.expiresAt).getTime() <= Date.now()) {
            return { error: "Coupon has expired" };
        }
        if (isObject && couponVal.maxUses && (couponVal.uses || 0) >= couponVal.maxUses) {
            return { error: "Coupon usage limit reached" };
        }
        rupees = Math.max(0, rupees - Math.round(rupees * (discountPercent / 100)));
    }
    return { amountPaise: rupees * 100, amountRupees: rupees };
}

function getPublicPricingConfig() {
    const rawCoupons = (pricingConfig && pricingConfig.coupons && typeof pricingConfig.coupons === 'object')
        ? pricingConfig.coupons
        : {};
    const now = Date.now();
    const publicSeasonalCoupons = {};
    for (const [code, val] of Object.entries(rawCoupons)) {
        if (!val || typeof val !== 'object' || !val.isSeasonal) continue;
        if (val.expiresAt && new Date(val.expiresAt).getTime() <= now) continue;
        if (val.maxUses && (val.uses || 0) >= val.maxUses) continue;
        if (!(Number(val.discount) > 0) || Number(val.discount) >= 100) continue;
        publicSeasonalCoupons[code] = {
            discount: Number(val.discount),
            isSeasonal: true,
            label: val.label || '',
            expiresAt: val.expiresAt || null
        };
    }
    return {
        plans: pricingConfig.plans || {},
        coupons: publicSeasonalCoupons
    };
}

// --- PAYMENT HELPERS (Normalization, Exact Queue Scheduler, Idempotency, Serialized Coupon Increment) ---
const EXACT_DAY_MS = 24 * 60 * 60 * 1000;

function normalizeBasePlanId(rawPlanId) {
    const p = String(rawPlanId || '').trim().toLowerCase();
    if (!p || p === 'free') return 'free';
    if (p === 'pro' || p.startsWith('pro_') || p === 'premium_scholar' || p === 'scholar') return 'pro';
    if (p === 'coding_arena' || p.startsWith('coding_arena_') || p.startsWith('arena')) return 'coding_arena';
    return 'free';
}

function getExactPlanDurationDays(plan, planId) {
    const pid = String(planId || '').toLowerCase();
    if (pid.includes('6mo')) return 180;
    if (pid.includes('1mo')) return 30;
    const d = Number(plan && plan.durationDays);
    return Number.isFinite(d) && d > 0 ? Math.round(d) : 30;
}

/**
 * Pure professional subscription queue calculator.
 * Exact rules (exact days: 30d = 1mo, 180d = 6mo):
 * - Pro always runs FIRST (status: 'active').
 * - Any remaining or newly purchased Coding Arena time is PAUSED & QUEUED right after Pro ends (status: 'queued').
 * - Renewing the same tier stacks exact durationDays onto that tier's remaining time.
 * - Zero stolen days on upgrade (Coding Arena -> Pro), zero ₹19 Pro loophole on downgrade (Pro -> Coding Arena).
 */
function computeSubscriptionSchedule(existingSegments, legacyPlanRow, newGrant, nowMs = Date.now()) {
    let proMs = 0;
    let arenaMs = 0;

    const liveExisting = (Array.isArray(existingSegments) ? existingSegments : []).filter((s) => {
        if (!s || (s.status !== 'active' && s.status !== 'queued')) return false;
        const eMs = new Date(s.ends_at).getTime();
        return Number.isFinite(eMs) && eMs > nowMs;
    });

    if (liveExisting.length > 0) {
        for (const s of liveExisting) {
            const tier = normalizeBasePlanId(s.plan_tier);
            const sMs = Math.max(nowMs, new Date(s.starts_at).getTime());
            const eMs = new Date(s.ends_at).getTime();
            const rem = Math.max(0, eMs - sMs);
            if (tier === 'pro') proMs += rem;
            else if (tier === 'coding_arena') arenaMs += rem;
        }
    } else if (legacyPlanRow) {
        const legTier = normalizeBasePlanId(legacyPlanRow.plan_id);
        const legExpMs = legacyPlanRow.plan_expiry ? new Date(legacyPlanRow.plan_expiry).getTime() : 0;
        if (legTier !== 'free' && Number.isFinite(legExpMs) && legExpMs > nowMs) {
            const rem = legExpMs - nowMs;
            if (legTier === 'pro') proMs += rem;
            else if (legTier === 'coding_arena') arenaMs += rem;
        }
    }

    if (newGrant && newGrant.planTier && Number(newGrant.durationDays) > 0) {
        const addMs = Math.round(Number(newGrant.durationDays)) * EXACT_DAY_MS;
        const gTier = normalizeBasePlanId(newGrant.planTier);
        if (gTier === 'pro') proMs += addMs;
        else if (gTier === 'coding_arena') arenaMs += addMs;
    }

    const segments = [];
    let cursor = nowMs;

    if (proMs > 0) {
        segments.push({
            plan_tier: 'pro',
            duration_days: Math.max(1, Math.round(proMs / EXACT_DAY_MS)),
            starts_at: new Date(cursor).toISOString(),
            ends_at: new Date(cursor + proMs).toISOString(),
            status: 'active'
        });
        cursor += proMs;
    }

    if (arenaMs > 0) {
        segments.push({
            plan_tier: 'coding_arena',
            duration_days: Math.max(1, Math.round(arenaMs / EXACT_DAY_MS)),
            starts_at: new Date(cursor).toISOString(),
            ends_at: new Date(cursor + arenaMs).toISOString(),
            status: proMs > 0 ? 'queued' : 'active'
        });
    }

    const active = segments[0] || null;
    const queuedPlans = segments.slice(1).map((q) => ({
        tier: q.plan_tier,
        startsAt: q.starts_at,
        endsAt: q.ends_at,
        durationDays: q.duration_days
    }));

    return {
        segments,
        plan: active ? active.plan_tier : 'free',
        expiry: active ? active.ends_at : null,
        queuedPlans
    };
}

async function applyQueuedSubscriptionGrant({ uid, planTier, durationDays, source = 'razorpay', paymentId = null, couponCode = null }) {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const { data: legacyPlanRow } = await supabase
        .from('user_plans')
        .select('plan_id, plan_expiry')
        .eq('firebase_uid', uid)
        .maybeSingle();

    let existingSegments = [];
    let hasSubsTable = true;
    try {
        const { data: rows, error } = await supabase
            .from('user_subscriptions')
            .select('*')
            .eq('uid', uid);
        if (error) {
            hasSubsTable = false;
        } else if (Array.isArray(rows)) {
            existingSegments = rows.filter((r) => r && (r.status === 'active' || r.status === 'queued'));
        }
    } catch (_) {
        hasSubsTable = false;
    }

    const schedule = computeSubscriptionSchedule(
        existingSegments,
        legacyPlanRow,
        { planTier, durationDays },
        nowMs
    );

    if (hasSubsTable) {
        try {
            // Mark prior active/queued rows expired so the new canonical timeline is overlap-free
            for (const old of existingSegments) {
                if (old && old.id) {
                    await supabase
                        .from('user_subscriptions')
                        .update({ status: 'expired', updated_at: nowIso })
                        .eq('id', old.id);
                }
            }
            for (let i = 0; i < schedule.segments.length; i++) {
                const seg = schedule.segments[i];
                const isPrimary = seg.plan_tier === normalizeBasePlanId(planTier);
                await supabase.from('user_subscriptions').insert([{
                    id: crypto.randomUUID(),
                    uid,
                    plan_tier: seg.plan_tier,
                    duration_days: seg.duration_days,
                    starts_at: seg.starts_at,
                    ends_at: seg.ends_at,
                    source: isPrimary ? source : 'queued_carryover',
                    payment_id: isPrimary && paymentId ? paymentId : null,
                    coupon_code: isPrimary && couponCode ? couponCode : null,
                    status: seg.status,
                    created_at: nowIso,
                    updated_at: nowIso
                }]);
            }
        } catch (subErr) {
            console.warn('user_subscriptions write warning (falling back to users row):', subErr?.message || subErr);
        }
    }

    const { error: upsertError } = await supabase.from('user_plans').upsert({
        firebase_uid: uid,
        plan_id: schedule.plan,
        plan_expiry: schedule.expiry,
        updated_at: nowIso
    }, { onConflict: 'firebase_uid' });

    if (upsertError) {
        throw new Error("Failed to update user plan in database");
    }

    userPlanMemoryCache.delete(uid);
    return schedule;
}

async function resolveUserSubscriptionState(uid) {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const { data: legacyRow } = await supabase
        .from('user_plans')
        .select('plan_id, plan_expiry')
        .eq('firebase_uid', uid)
        .maybeSingle();

    let rows = [];
    let hasSubsTable = true;
    try {
        const { data, error } = await supabase
            .from('user_subscriptions')
            .select('*')
            .eq('uid', uid);
        if (error) hasSubsTable = false;
        else if (Array.isArray(data)) rows = data;
    } catch (_) {
        hasSubsTable = false;
    }

    if (hasSubsTable && rows.length > 0) {
        const activeOrQueued = rows
            .filter((r) => r && (r.status === 'active' || r.status === 'queued'))
            .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());

        const live = [];
        for (const r of activeOrQueued) {
            const eMs = new Date(r.ends_at).getTime();
            if (!Number.isFinite(eMs) || eMs <= nowMs) {
                await supabase
                    .from('user_subscriptions')
                    .update({ status: 'expired', updated_at: nowIso })
                    .eq('id', r.id);
            } else {
                live.push(r);
            }
        }

        if (live.length > 0) {
            const first = live[0];
            if (first.status !== 'active') {
                await supabase
                    .from('user_subscriptions')
                    .update({ status: 'active', updated_at: nowIso })
                    .eq('id', first.id);
            }
            const nextPlan = normalizeBasePlanId(first.plan_tier);
            const nextExp = first.ends_at;
            if (!legacyRow || legacyRow.plan_id !== nextPlan || legacyRow.plan_expiry !== nextExp) {
                await supabase.from('user_plans').upsert({
                    firebase_uid: uid,
                    plan_id: nextPlan,
                    plan_expiry: nextExp,
                    updated_at: nowIso
                }, { onConflict: 'firebase_uid' });
            }
            return {
                plan: nextPlan,
                expiry: nextExp,
                queuedPlans: live.slice(1).map((q) => ({
                    tier: normalizeBasePlanId(q.plan_tier),
                    startsAt: q.starts_at,
                    endsAt: q.ends_at,
                    durationDays: q.duration_days,
                    source: q.source
                }))
            };
        }
        return { plan: 'free', expiry: null, queuedPlans: [] };
    }

    let resolvedPlan = normalizeBasePlanId(legacyRow && legacyRow.plan_id);
    if (legacyRow && legacyRow.plan_expiry && new Date(legacyRow.plan_expiry).getTime() <= nowMs) {
        resolvedPlan = 'free';
    }
    return {
        plan: resolvedPlan,
        expiry: resolvedPlan === 'free' ? null : (legacyRow ? legacyRow.plan_expiry : null),
        queuedPlans: []
    };
}

let _couponUpdateQueue = Promise.resolve();
function incrementCouponUsesSafely(normalizedCoupon) {
    if (!normalizedCoupon) return Promise.resolve();
    const job = _couponUpdateQueue.then(async () => {
        try {
            await loadPricingConfig();
            const entry = pricingConfig.coupons && pricingConfig.coupons[normalizedCoupon];
            if (entry && typeof entry === 'object') {
                entry.uses = (Number(entry.uses) || 0) + 1;
                await supabase.from('pricing_config').upsert({
                    id: 1,
                    plans: pricingConfig.plans,
                    coupons: pricingConfig.coupons
                });
            }
        } catch (err) {
            console.warn('Coupon uses increment warning:', err?.message || err);
        }
    });
    _couponUpdateQueue = job.catch(() => {});
    return job;
}

async function findExistingPaymentByPaymentId(paymentId) {
    const cleanId = String(paymentId || '').trim();
    if (!cleanId) return null;
    try {
        const { data } = await supabase
            .from('payment_logs')
            .select('*')
            .eq('razorpay_payment_id', cleanId)
            .maybeSingle();
        if (data && String(data.status || '').toLowerCase() === 'success') {
            return data;
        }
    } catch (e) {
        console.warn('Idempotency lookup warning:', e?.message || e);
    }
    return null;
}

// --- PAYMENT ENDPOINTS ---

// 1. Create Order
app.post('/api/create-order', academicRateLimit, requireAuthenticatedUser, async (req, res) => {
    try {
        const { planId, couponCode } = req.body;
        const bodyUid = req.body && req.body.uid;
        if (bodyUid && bodyUid !== req.authUser.uid) {
            return res.status(403).json({ error: "User mismatch" });
        }
        const uid = req.authUser.uid;

        const loadedFresh = await loadPricingConfig();
        if (!loadedFresh && pricingConfigSource === 'default') {
            console.error("❌ /api/create-order aborted: could not load live pricing from D1/Worker:", pricingConfigLastError);
            return res.status(503).json({ success: false, error: "Could not sync live pricing right now. Please try again in a moment." });
        }
        const plan = getPlans()[planId];
        if (!plan || planId.startsWith('_')) return res.status(400).json({ error: "Invalid plan selected" });
        if (!uid) return res.status(400).json({ error: "User ID required" });

        const normalizedCoupon = couponCode ? String(couponCode).trim().toUpperCase() : null;
        const pricingResult = computePlanCheckoutAmount(plan, planId, normalizedCoupon);
        if (pricingResult.error) {
            return res.status(400).json({ error: pricingResult.error });
        }
        const finalAmount = pricingResult.amountPaise;

        if (finalAmount === 0) {
            // 100% OFF COUPON: Bypass Razorpay completely and activate via exact queued subscription ledger
            const durDays = getExactPlanDurationDays(plan, planId);
            const requestedBasePlanId = normalizeBasePlanId(planId);

            // 1. Log Payment (0 amount)
            const freeOrderId = `free_order_${Date.now()}`;
            const freePaymentId = normalizedCoupon ? `coupon_${normalizedCoupon}_${Date.now()}` : `global_promo_${Date.now()}`;
            const { data: insertedFreePay } = await supabase.from('payment_logs').insert([{
                firebase_uid: uid,
                razorpay_order_id: freeOrderId,
                razorpay_payment_id: freePaymentId,
                plan_id: planId,
                amount_paid: 0,
                status: 'success'
            }]).select('*').maybeSingle();

            // 2. Apply queued subscription grant (Pro always first; Coding Arena pauses/queues right after Pro)
            const schedule = await applyQueuedSubscriptionGrant({
                uid,
                planTier: requestedBasePlanId,
                durationDays: durDays,
                source: normalizedCoupon ? 'coupon' : 'promo',
                paymentId: freePaymentId,
                couponCode: normalizedCoupon
            });

            // 3. Increment Coupon Uses (serialized + fresh reload)
            if (normalizedCoupon) {
                await incrementCouponUsesSafely(normalizedCoupon);
            }

            const freeInvoice = buildPaymentInvoiceMeta(insertedFreePay || {
                firebase_uid: uid,
                razorpay_order_id: freeOrderId,
                razorpay_payment_id: freePaymentId,
                plan_id: planId,
                amount_paid: 0,
                status: 'success',
                created_at: new Date().toISOString()
            }, req.authUser);

            return res.json({
                success: true,
                zeroAmount: true,
                plan: schedule.plan,
                expiry: schedule.expiry,
                queuedPlans: schedule.queuedPlans,
                invoice: freeInvoice
            });
        }

        if (!razorpay) {
            return res.status(500).json({ error: "Razorpay keys not configured in server/.env" });
        }

        const options = {
            amount: Math.round(finalAmount), // amount in smallest currency unit (paise)
            currency: "INR",
            receipt: `rcpt_${uid.substring(0, 10)}_${Date.now()}`,
            notes: {
                uid,
                planId,
                couponCode: normalizedCoupon || ''
            }
        };

        const order = await razorpay.orders.create(options);
        res.json({ success: true, order, keyId: process.env.RAZORPAY_KEY_ID });
    } catch (error) {
        console.error("Create Order Error:", error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2. Verify Payment & Upgrade Plan (with Idempotency & Renewal Stacking)
app.post('/api/verify-payment', academicRateLimit, requireAuthenticatedUser, async (req, res) => {
    try {
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature, planId, couponCode } = req.body;
        const bodyUid = req.body && req.body.uid;
        if (bodyUid && bodyUid !== req.authUser.uid) {
            return res.status(403).json({ error: "User mismatch" });
        }
        const uid = req.authUser.uid;

        if (!process.env.RAZORPAY_KEY_SECRET) {
            return res.status(500).json({ error: "Razorpay Secret not configured" });
        }

        // Verify Signature
        const body = razorpay_order_id + "|" + razorpay_payment_id;
        const expectedSignature = crypto
            .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
            .update(body.toString())
            .digest("hex");

        if (expectedSignature !== razorpay_signature) {
            return res.status(400).json({ success: false, error: "Invalid payment signature" });
        }

        // Idempotency check: prevent duplicate logs, double expiry extension, or double coupon increment
        const existingPay = await findExistingPaymentByPaymentId(razorpay_payment_id);
        if (existingPay) {
            const { data: currentPlanRow } = await supabase
                .from('user_plans')
                .select('plan_id, plan_expiry')
                .eq('firebase_uid', uid)
                .maybeSingle();
            const currentBase = normalizeBasePlanId(currentPlanRow?.plan_id || planId);
            const invoiceMeta = buildPaymentInvoiceMeta(
                existingPay,
                req.authUser,
                await fetchRazorpayPaymentDetailsSafe(razorpay_payment_id)
            );
            return res.json({
                success: true,
                alreadyProcessed: true,
                message: "Payment already verified",
                plan: currentBase,
                expiry: currentPlanRow?.plan_expiry || null,
                invoice: invoiceMeta
            });
        }

        const loadedFresh = await loadPricingConfig();
        if (!loadedFresh) {
            console.warn("⚠️ /api/verify-payment proceeding with cached pricingConfig:", pricingConfigLastError);
        }
        const plan = getPlans()[planId];
        if (!plan || planId.startsWith('_')) return res.status(400).json({ error: "Invalid plan" });

        // Calculate exact queue schedule (30d = 1mo, 180d = 6mo; Pro runs first, Coding Arena queues after Pro)
        const durDays = getExactPlanDurationDays(plan, planId);
        const requestedBasePlanId = normalizeBasePlanId(planId);
        const normalizedCoupon = couponCode ? String(couponCode).trim().toUpperCase() : null;
        const verifiedPricing = computePlanCheckoutAmount(plan, planId, normalizedCoupon);
        const loggedRupees = verifiedPricing.error ? (plan.amount / 100) : verifiedPricing.amountRupees;

        // 1. Log Payment
        const { data: insertedPay } = await supabase.from('payment_logs').insert([{
            firebase_uid: uid,
            razorpay_order_id,
            razorpay_payment_id,
            plan_id: planId,
            amount_paid: loggedRupees,
            status: 'success'
        }]).select('*').maybeSingle();

        // 2. Apply queued subscription grant
        const schedule = await applyQueuedSubscriptionGrant({
            uid,
            planTier: requestedBasePlanId,
            durationDays: durDays,
            source: 'razorpay',
            paymentId: razorpay_payment_id,
            couponCode: normalizedCoupon
        });

        // 3. Increment Coupon Uses (serialized + fresh reload)
        if (normalizedCoupon) {
            await incrementCouponUsesSafely(normalizedCoupon);
        }

        const invoiceMeta = buildPaymentInvoiceMeta(insertedPay || {
            firebase_uid: uid,
            razorpay_order_id,
            razorpay_payment_id,
            plan_id: planId,
            amount_paid: loggedRupees,
            status: 'success',
            created_at: new Date().toISOString()
        }, req.authUser, await fetchRazorpayPaymentDetailsSafe(razorpay_payment_id));

        res.json({
            success: true,
            message: "Payment verified & plan upgraded",
            plan: schedule.plan,
            expiry: schedule.expiry,
            queuedPlans: schedule.queuedPlans,
            invoice: invoiceMeta
        });
    } catch (error) {
        console.error("Verify Payment Error:", error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2b. Razorpay Webhook (Fallback activation if user closes tab before /api/verify-payment)
app.post('/api/razorpay-webhook', async (req, res) => {
    try {
        const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
        if (!webhookSecret) {
            return res.status(503).json({ success: false, error: "Webhook secret not configured" });
        }

        const signature = req.get('x-razorpay-signature') || '';
        const rawBody = req.rawBody ? req.rawBody : Buffer.from(JSON.stringify(req.body || {}));
        const expectedHex = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');

        const sigBuf = Buffer.from(signature, 'utf8');
        const expBuf = Buffer.from(expectedHex, 'utf8');
        if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
            return res.status(400).json({ success: false, error: "Invalid webhook signature" });
        }

        const event = req.body && req.body.event;
        if (event !== 'payment.captured' && event !== 'order.paid') {
            return res.json({ success: true, ignored: true, event });
        }

        const paymentEntity = req.body?.payload?.payment?.entity || {};
        const orderEntity = req.body?.payload?.order?.entity || {};
        const paymentId = paymentEntity.id || '';
        const orderId = paymentEntity.order_id || orderEntity.id || '';
        const notes = Object.assign({}, orderEntity.notes || {}, paymentEntity.notes || {});
        const uid = notes.uid ? String(notes.uid).trim() : '';
        const planId = notes.planId ? String(notes.planId).trim() : '';
        const normalizedCoupon = notes.couponCode ? String(notes.couponCode).trim().toUpperCase() : null;

        if (!paymentId || !uid || !planId) {
            return res.json({ success: true, ignored: true, reason: 'missing_notes' });
        }

        // Idempotency check
        const existingPay = await findExistingPaymentByPaymentId(paymentId);
        if (existingPay) {
            return res.json({ success: true, alreadyProcessed: true });
        }

        await loadPricingConfig();
        const plan = getPlans()[planId];
        if (!plan || planId.startsWith('_')) {
            return res.json({ success: true, ignored: true, reason: 'invalid_plan' });
        }

        const durDays = getExactPlanDurationDays(plan, planId);
        const requestedBasePlanId = normalizeBasePlanId(planId);
        const amountRupees = paymentEntity.amount
            ? Number((Number(paymentEntity.amount) / 100).toFixed(2))
            : Number((Number(plan.amount || 0) / 100).toFixed(2));

        await supabase.from('payment_logs').insert([{
            firebase_uid: uid,
            razorpay_order_id: orderId || `wh_order_${Date.now()}`,
            razorpay_payment_id: paymentId,
            plan_id: planId,
            amount_paid: amountRupees,
            status: 'success'
        }]);

        const schedule = await applyQueuedSubscriptionGrant({
            uid,
            planTier: requestedBasePlanId,
            durationDays: durDays,
            source: 'razorpay',
            paymentId,
            couponCode: normalizedCoupon
        });

        if (normalizedCoupon) {
            await incrementCouponUsesSafely(normalizedCoupon);
        }

        console.log(`[RazorpayWebhook] Activated ${schedule.plan} for ${uid} (${paymentId}) until ${schedule.expiry} (queued: ${schedule.queuedPlans.length})`);
        res.json({ success: true, activated: true, uid, plan: schedule.plan, expiry: schedule.expiry, queuedPlans: schedule.queuedPlans });
    } catch (error) {
        console.error("Razorpay Webhook Error:", error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 3. Usage Limits Checker (Authenticated owner only)
app.post('/api/use-feature', academicRateLimit, requireAuthenticatedUser, async (req, res) => {
    try {
        const { feature } = req.body; // feature: 'askDoubt', 'modelPaper', or 'aiSummary'
        const bodyUid = req.body && req.body.uid;
        if (bodyUid && bodyUid !== req.authUser.uid) {
            return res.status(403).json({ error: "User mismatch" });
        }
        const uid = req.authUser.uid;

        const { data, error } = await supabase.from('user_plans').select('*').eq('firebase_uid', uid).single();
        let plan = data || { plan_id: 'free', ai_coach_count: 0, model_papers_count: 0, ai_summary_count: 0, ai_coach_last_reset: new Date().toISOString(), model_papers_last_reset: new Date().toISOString(), ai_summary_last_reset: new Date().toISOString() };
        // Ensure ai_summary fields exist for older records
        if (plan.ai_summary_count === undefined || plan.ai_summary_count === null) plan.ai_summary_count = 0;
        if (!plan.ai_summary_last_reset) plan.ai_summary_last_reset = new Date().toISOString();

        const now = new Date();
        const coachReset = new Date(plan.ai_coach_last_reset);
        const paperReset = new Date(plan.model_papers_last_reset);
        let updates = {};

        // Reset daily limits
        if (now.getDate() !== coachReset.getDate() || now.getMonth() !== coachReset.getMonth() || now.getFullYear() !== coachReset.getFullYear()) {
            plan.ai_coach_count = 0;
            updates.ai_coach_count = 0;
            updates.ai_coach_last_reset = now.toISOString();
        }

        // Reset monthly limits (model papers)
        if (now.getMonth() !== paperReset.getMonth() || now.getFullYear() !== paperReset.getFullYear()) {
            plan.model_papers_count = 0;
            updates.model_papers_count = 0;
            updates.model_papers_last_reset = now.toISOString();
        }

        // Reset monthly limits (AI summaries)
        const summaryReset = new Date(plan.ai_summary_last_reset);
        if (now.getMonth() !== summaryReset.getMonth() || now.getFullYear() !== summaryReset.getFullYear()) {
            plan.ai_summary_count = 0;
            updates.ai_summary_count = 0;
            updates.ai_summary_last_reset = now.toISOString();
        }

        // Normalize and check Expiry
        plan.plan_id = normalizeBasePlanId(plan.plan_id);
        if (plan.plan_expiry && new Date(plan.plan_expiry) < now) {
            plan.plan_id = 'free'; // Expired
            updates.plan_id = 'free';
        }

        const ADMIN_EMAILS = ['tanishqagrawal1103@gmail.com', 'skilmatrix3@gmail.com'];
        const authEmail = String(req.authUser.email || plan.email || '').toLowerCase();
        const isAdmin = plan.role === 'admin' || ADMIN_EMAILS.includes(authEmail);
        await loadPricingConfig();
        const gPromo = getActiveGlobalPromo();
        const hasGlobalFreePro = !String(uid).startsWith('guest_') && gPromo && gPromo.mode === 'free_plan' && (gPromo.targetPlan || 'pro') === 'pro';
        const isPro = plan.plan_id === 'pro' || isAdmin || hasGlobalFreePro;

        if (!isAdmin) {
            if (feature === 'askDoubt') {
                if (!isPro && plan.ai_coach_count >= 5) {
                    return res.status(403).json({ error: "You have reached your free daily limit (5/day) for the AI Coach. Upgrade to Scholar PRO for unlimited access!" });
                }
                updates.ai_coach_count = plan.ai_coach_count + 1;
            } else if (feature === 'modelPaper') {
                const limit = isPro ? 30 : 3;
                if (plan.model_papers_count >= limit) {
                    return res.status(403).json({ error: `You have reached your monthly limit (${limit}/mo) for Model Papers.${!isPro ? " Upgrade to Premium Scholar for 30 Model Papers!" : ""}` });
                }
                updates.model_papers_count = plan.model_papers_count + 1;
            } else if (feature === 'aiSummary') {
                const limit = isPro ? 30 : 5;
                if (plan.ai_summary_count >= limit) {
                    return res.status(403).json({ error: `You have reached your monthly limit (${limit}/mo) for AI Summaries.${!isPro ? " Upgrade to Premium Scholar for 30 AI Summaries/month!" : ""}` });
                }
                updates.ai_summary_count = plan.ai_summary_count + 1;
            }
        }

        if (data) {
            await supabase.from('user_plans').update(updates).eq('firebase_uid', uid);
        } else {
            await supabase.from('user_plans').insert([{ firebase_uid: uid, plan_id: plan.plan_id || 'free', ...updates }]);
        }

        res.json({ success: true });
    } catch (error) {
        console.error("Usage Check Error:", error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 4. Get User Plan (Fast 60s in-memory cache -> instant reflection, zero DB lag on refresh)
const USER_PLAN_CACHE_TTL_MS = 60 * 1000;
const userPlanMemoryCache = new Map();

app.get('/api/user-plan', async (req, res) => {
    try {
        const uid = req.query.uid;
        if (!uid) return res.status(400).json({ error: "User ID required" });

        await loadPricingConfig();
        const gPromo = getActiveGlobalPromo();
        const isGuestUid = String(uid).startsWith('guest_');

        const cached = userPlanMemoryCache.get(uid);
        if (!gPromo && cached && (Date.now() - cached.ts < USER_PLAN_CACHE_TTL_MS)) {
            if (cached.expiry && new Date(cached.expiry) < new Date()) {
                userPlanMemoryCache.delete(uid);
            } else {
                return res.json({ success: true, plan: cached.plan, expiry: cached.expiry, queuedPlans: cached.queuedPlans || [], cached: true });
            }
        }

        // Resolve active plan & auto-promote any queued Coding Arena plan after Pro ends
        const resolvedState = await resolveUserSubscriptionState(uid);
        let resolvedPlan = resolvedState.plan;
        let resolvedExpiry = resolvedState.expiry;
        const queuedPlans = resolvedState.queuedPlans || [];
        let isGlobalPromo = false;
        let promoExpiresAt = null;
        if (!isGuestUid && gPromo && gPromo.mode === 'free_plan') {
            const target = gPromo.targetPlan || 'pro';
            if (target === 'pro' || (target === 'coding_arena' && resolvedPlan === 'free')) {
                resolvedPlan = target;
                resolvedExpiry = gPromo.expiresAt || null;
                isGlobalPromo = true;
                promoExpiresAt = gPromo.expiresAt || null;
            }
        }
        if (!isGlobalPromo) {
            userPlanMemoryCache.set(uid, { plan: resolvedPlan, expiry: resolvedExpiry, queuedPlans, ts: Date.now() });
        }

        res.json({ success: true, plan: resolvedPlan, expiry: resolvedExpiry, queuedPlans, isGlobalPromo, promoExpiresAt });
    } catch (error) {
        console.error("Get Plan Error:", error);
        res.status(500).json({ success: false, error: 'Unable to fetch plan status.' });
    }
});

const RZP_PAYMENT_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const RZP_PAYMENT_CACHE_MAX = 500;
const razorpayPaymentMetaCache = new Map();
const razorpayPaymentFetchInFlight = new Map();

function sanitizeRazorpayPaymentDetails(rzpPay) {
    if (!rzpPay || typeof rzpPay !== 'object') return null;
    const rawMethod = cleanText(String(rzpPay.method || ''), 24).toLowerCase();
    const vpa = cleanText(String(rzpPay.vpa || ''), 80);
    const bank = cleanText(String(rzpPay.bank || ''), 40);
    const wallet = cleanText(String(rzpPay.wallet || ''), 40);
    const cardNet = cleanText(String(rzpPay.card?.network || ''), 24);
    const cardType = cleanText(String(rzpPay.card?.type || ''), 16);
    const cardLast4 = cleanText(String(rzpPay.card?.last4 || ''), 8);

    let methodLabel = 'Razorpay Online';
    if (rawMethod === 'upi') {
        methodLabel = vpa ? `UPI (${vpa})` : 'UPI';
    } else if (rawMethod === 'card') {
        const cardParts = [cardNet, cardType ? cardType.charAt(0).toUpperCase() + cardType.slice(1) : '', cardLast4 ? `•••• ${cardLast4}` : ''].filter(Boolean);
        methodLabel = cardParts.length ? `Card (${cardParts.join(' · ')})` : 'Card';
    } else if (rawMethod === 'netbanking') {
        methodLabel = bank ? `NetBanking (${bank})` : 'NetBanking';
    } else if (rawMethod === 'wallet') {
        methodLabel = wallet ? `Wallet (${wallet})` : 'Wallet';
    } else if (rawMethod) {
        methodLabel = rawMethod.toUpperCase();
    }

    const acq = rzpPay.acquirer_data && typeof rzpPay.acquirer_data === 'object' ? rzpPay.acquirer_data : {};
    const bankRef = cleanText(String(acq.upi_transaction_id || acq.rrn || acq.bank_transaction_id || acq.auth_code || ''), 64) || null;
    const contact = cleanText(String(rzpPay.contact || ''), 24) || null;
    const payerEmail = cleanText(String(rzpPay.email || ''), 120) || null;
    const gatewayStatus = cleanText(String(rzpPay.status || ''), 24) || null;

    return {
        contact,
        payerEmail,
        method: rawMethod || 'online',
        methodLabel,
        bankRef,
        gatewayStatus
    };
}

async function fetchRazorpayPaymentDetailsSafe(paymentId) {
    const payId = typeof paymentId === 'string' ? paymentId.trim() : '';
    if (!razorpay || !/^pay_[A-Za-z0-9]{6,40}$/.test(payId)) return null;

    const cached = razorpayPaymentMetaCache.get(payId);
    if (cached && cached.expiresAt > Date.now()) {
        return cached.value;
    }
    if (razorpayPaymentFetchInFlight.has(payId)) {
        return razorpayPaymentFetchInFlight.get(payId);
    }

    const job = (async () => {
        try {
            const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('Razorpay fetch timeout')), 3500));
            const rawPay = await Promise.race([razorpay.payments.fetch(payId), timeoutPromise]);
            const sanitized = sanitizeRazorpayPaymentDetails(rawPay);
            if (sanitized) {
                if (razorpayPaymentMetaCache.size >= RZP_PAYMENT_CACHE_MAX) {
                    const oldestKey = razorpayPaymentMetaCache.keys().next().value;
                    if (oldestKey) razorpayPaymentMetaCache.delete(oldestKey);
                }
                razorpayPaymentMetaCache.set(payId, { value: sanitized, expiresAt: Date.now() + RZP_PAYMENT_CACHE_TTL_MS });
            }
            return sanitized;
        } catch (err) {
            return null;
        } finally {
            razorpayPaymentFetchInFlight.delete(payId);
        }
    })();

    razorpayPaymentFetchInFlight.set(payId, job);
    return job;
}

function buildPaymentInvoiceMeta(paymentRow = {}, authUser = {}, gatewayDetails = null) {
    const dt = new Date(paymentRow.created_at || Date.now());
    const validDt = isNaN(dt.getTime()) ? new Date() : dt;
    const yyyy = validDt.getFullYear();
    const mm = String(validDt.getMonth() + 1).padStart(2, '0');
    const dd = String(validDt.getDate()).padStart(2, '0');
    const seed = `${paymentRow.id || ''}|${paymentRow.razorpay_payment_id || ''}|${paymentRow.razorpay_order_id || ''}|${paymentRow.firebase_uid || ''}|${validDt.toISOString()}`;
    const shortHash = crypto.createHash('sha256').update(seed).digest('hex').slice(0, 6).toUpperCase();
    const invoiceNumber = `INV-SM-${yyyy}${mm}${dd}-${shortHash}`;

    const planId = String(paymentRow.plan_id || '').toLowerCase();
    const planLabelMap = {
        pro_1mo: 'Premium Scholar · 1 Month',
        pro_6mo: 'Premium Scholar · 6 Months',
        coding_arena_1mo: 'Coding Arena Premium · 1 Month',
        coding_arena_6mo: 'Coding Arena Premium · 6 Months',
        pro: 'Premium Scholar',
        coding_arena: 'Coding Arena Premium'
    };
    const planLabel = planLabelMap[planId] || (planId ? planId.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : 'Membership Activation');
    const validityDays = planId.includes('6mo') ? 180 : (planId.includes('1mo') ? 30 : 30);

    const paidRupees = (paymentRow.amount_paise !== null && paymentRow.amount_paise !== undefined)
        ? Number((Number(paymentRow.amount_paise) / 100).toFixed(2))
        : Number(Number(paymentRow.amount_paid || 0).toFixed(2));
    const planObj = (typeof getPlans === 'function') ? getPlans()[paymentRow.plan_id] : null;
    const baseRupees = planObj && planObj.amount ? Number((Number(planObj.amount) / 100).toFixed(2)) : paidRupees;
    const discountRupees = Math.max(0, Number((baseRupees - paidRupees).toFixed(2)));

    const payId = String(paymentRow.razorpay_payment_id || '');
    const isCoupon = payId.startsWith('coupon_');
    return {
        invoiceNumber,
        issuedAt: validDt.toISOString(),
        planId: paymentRow.plan_id || '',
        planLabel,
        validityDays,
        baseAmountRupees: baseRupees,
        discountRupees,
        amountPaidRupees: paidRupees,
        currency: 'INR',
        status: String(paymentRow.status || 'success').toUpperCase(),
        paymentMethod: isCoupon ? '100% Promo Coupon' : (gatewayDetails?.methodLabel || 'Razorpay Online'),
        paymentChannel: isCoupon ? 'coupon' : (gatewayDetails?.method || 'online'),
        bankRef: (!isCoupon && gatewayDetails?.bankRef) ? gatewayDetails.bankRef : null,
        couponCode: isCoupon ? payId.replace(/^coupon_/, '') : null,
        paymentId: payId || null,
        orderId: paymentRow.razorpay_order_id || null,
        customerName: authUser?.name || authUser?.displayName || null,
        customerEmail: authUser?.email || gatewayDetails?.payerEmail || null,
        customerPhone: cleanText(String(gatewayDetails?.contact || authUser?.phone || ''), 24) || null
    };
}

// 5. Get User Payments (Authenticated owner only)
app.get('/api/user-payments', academicRateLimit, requireAuthenticatedUser, async (req, res) => {
    try {
        const reqUid = req.query.uid;
        if (reqUid && reqUid !== req.authUser.uid) {
            return res.status(403).json({ error: "Forbidden" });
        }
        const uid = req.authUser.uid;

        const { data, error } = await supabase
            .from('payment_logs')
            .select('*')
            .eq('firebase_uid', uid)
            .order('created_at', { ascending: false });

        if (error) throw error;
        await loadPricingConfig();

        const rows = data || [];
        const gatewayMap = new Map();
        const payIdsToFetch = [...new Set(
            rows.map(r => String(r.razorpay_payment_id || '').trim()).filter(id => /^pay_[A-Za-z0-9]{6,40}$/.test(id))
        )].slice(0, 20);

        for (let i = 0; i < payIdsToFetch.length; i += 5) {
            const batch = payIdsToFetch.slice(i, i + 5);
            const results = await Promise.all(batch.map(async id => [id, await fetchRazorpayPaymentDetailsSafe(id)]));
            results.forEach(([id, details]) => {
                if (details) gatewayMap.set(id, details);
            });
        }

        const enriched = rows.map(row => {
            const gw = gatewayMap.get(String(row.razorpay_payment_id || '').trim()) || null;
            return {
                ...row,
                invoice: buildPaymentInvoiceMeta(row, req.authUser, gw)
            };
        });
        res.json({ success: true, payments: enriched });
    } catch (error) {
        console.error("Get Payments Error:", error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// --- ADMIN SUBSCRIPTIONS ENDPOINTS ---
app.get('/api/admin/subscriptions', academicRateLimit, requireAdminOrSuperAdmin, async (req, res) => {
    try {

        // Fetch all user plans
        const { data: plansData, error: plansError } = await supabase.from('user_plans').select('*');
        if (plansError) throw plansError;

        // Fetch all payment logs
        const { data: paymentsData, error: paymentsError } = await supabase.from('payment_logs').select('*').order('created_at', { ascending: false });
        if (paymentsError) throw paymentsError;

        // Fetch queued plans from user_subscriptions ledger so Admin Panel mirrors live user queue
        const queuedByUid = new Map();
        try {
            const { data: subRows } = await supabase.from('user_subscriptions').select('*');
            const nowQMs = Date.now();
            (subRows || []).forEach(s => {
                if (!s || !s.uid || s.status !== 'queued') return;
                const eMs = s.ends_at ? new Date(s.ends_at).getTime() : 0;
                if (!Number.isFinite(eMs) || eMs <= nowQMs) return;
                if (!queuedByUid.has(s.uid)) queuedByUid.set(s.uid, []);
                queuedByUid.get(s.uid).push({
                    tier: normalizeBasePlanId(s.plan_tier),
                    startsAt: s.starts_at,
                    endsAt: s.ends_at,
                    durationDays: s.duration_days,
                    source: s.source || 'queued_carryover'
                });
            });
        } catch (qErr) {
            console.warn('Admin queued subscriptions fetch warning:', qErr?.message || qErr);
        }

        // Collect ONLY active non-free plans and payment UIDs (avoids querying D1/Firestore/Auth for all free users)
        const nowCheckMs = Date.now();
        const activeNonFreePlans = (plansData || []).filter(p => {
            if (!p || !p.firebase_uid) return false;
            const pid = String(p.plan_id || 'free').trim().toLowerCase();
            if (!pid || pid === 'free') return false;
            const expMs = p.plan_expiry ? new Date(p.plan_expiry).getTime() : null;
            return !expMs || (!isNaN(expMs) && expMs > nowCheckMs);
        });

        const uniqueUids = new Set();
        activeNonFreePlans.forEach(p => uniqueUids.add(p.firebase_uid));
        if (paymentsData) paymentsData.forEach(p => { if (p && p.firebase_uid) uniqueUids.add(p.firebase_uid); });

        const uidsArray = Array.from(uniqueUids);
        let profilesData = [];
        let supabaseUsersData = [];
        if (uidsArray.length > 0) {
            try {
                // Chunk to <= 50 UIDs per query to stay well under D1 SQLite bind-parameter limit
                for (let i = 0; i < uidsArray.length; i += 50) {
                    const chunk = uidsArray.slice(i, i + 50);
                    const [profilesRes, usersRes] = await Promise.all([
                        supabase.from('profiles').select('id, name, email').in('id', chunk),
                        supabase.from('users').select('id, name, email').in('id', chunk)
                    ]);
                    if (Array.isArray(profilesRes.data)) profilesData = profilesData.concat(profilesRes.data);
                    if (Array.isArray(usersRes.data)) supabaseUsersData = supabaseUsersData.concat(usersRes.data);
                }
            } catch (supabaseErr) {
                console.error("Supabase profiles/users fetch error:", supabaseErr);
            }
        }

        // Fetch Firestore users details selectively (chunked <= 100 per getAll batch)
        let firestoreUsers = [];
        if (firebaseAdminInitialized && uidsArray.length > 0) {
            try {
                const db = getFirestore();
                for (let i = 0; i < uidsArray.length; i += 100) {
                    const chunk = uidsArray.slice(i, i + 100);
                    const userRefs = chunk.map(uid => db.collection('users').doc(uid));
                    if (userRefs.length > 0) {
                        const docSnaps = await db.getAll(...userRefs);
                        docSnaps.forEach(doc => {
                            if (doc.exists) {
                                const data = doc.data();
                                firestoreUsers.push({
                                    uid: doc.id,
                                    name: data.name || data.displayName || '',
                                    email: data.email || '',
                                    phone: data.phone || data.phoneNumber || ''
                                });
                            }
                        });
                    }
                }
            } catch (firestoreErr) {
                console.error("Firestore users fetch error (ignored):", firestoreErr);
            }
        }

        // Fetch Firebase Auth details selectively (chunked <= 100 per Firebase Admin limit)
        let firebaseUsers = [];
        if (firebaseAdminInitialized && uidsArray.length > 0) {
            try {
                for (let i = 0; i < uidsArray.length; i += 100) {
                    const chunk = uidsArray.slice(i, i + 100);
                    const identifiers = chunk.map(id => ({ uid: id }));
                    const firebaseResult = await getAuth().getUsers(identifiers);
                    if (Array.isArray(firebaseResult.users)) {
                        firebaseUsers = firebaseUsers.concat(firebaseResult.users);
                    }
                }
            } catch (firebaseErr) {
                console.error("Firebase getUsers Error (ignored):", firebaseErr);
            }
        }

        const profilesMap = {};

        // 1. Map Supabase profiles
        profilesData.forEach(pr => {
            profilesMap[pr.id] = {
                name: pr.name || '',
                email: pr.email || '',
                phone: '',
                created: null,
                lastSeen: null
            };
        });

        // 2. Merge Supabase users
        supabaseUsersData.forEach(usr => {
            const existing = profilesMap[usr.id] || { name: '', email: '', phone: '' };
            profilesMap[usr.id] = {
                name: existing.name || usr.name || '',
                email: existing.email || usr.email || '',
                phone: existing.phone || '',
                created: null,
                lastSeen: null
            };
        });

        // 3. Merge Firestore users
        firestoreUsers.forEach(fu => {
            const existing = profilesMap[fu.uid] || { name: '', email: '', phone: '' };
            profilesMap[fu.uid] = {
                name: existing.name || fu.name || '',
                email: existing.email || fu.email || '',
                phone: existing.phone || fu.phone || '',
                created: null,
                lastSeen: null
            };
        });

        // 4. Merge Firebase Auth users
        firebaseUsers.forEach(fu => {
            const existing = profilesMap[fu.uid] || { name: '', email: '', phone: '' };
            profilesMap[fu.uid] = {
                name: existing.name || fu.displayName || 'Unknown User',
                email: existing.email || fu.email || 'N/A',
                phone: existing.phone || fu.phoneNumber || '',
                created: fu.metadata?.creationTime || null,
                lastSeen: fu.metadata?.lastSignInTime || null
            };
        });

        await loadPricingConfig();

        // Keep only recent valid paid Razorpay IDs for gateway enrichment
        const rejectedStatuses = new Set(['failed', 'fail', 'cancelled', 'canceled', 'error', 'refunded', 'pending', 'created', 'attempted']);
        const validPayments = (paymentsData || []).filter(pay => {
            if (!pay || !pay.firebase_uid) return false;
            const st = String(pay.status || 'success').trim().toLowerCase();
            if (rejectedStatuses.has(st)) return false;
            const pid = String(pay.plan_id || '').trim().toLowerCase();
            if (!pid || pid === 'free') return false;
            const rzpPayId = String(pay.razorpay_payment_id || '').trim();
            const amt = (pay.amount_paise !== null && pay.amount_paise !== undefined)
                ? Number((pay.amount_paise / 100).toFixed(2))
                : Number(Number(pay.amount_paid || 0).toFixed(2));
            // Exclude non-payment synthetic zero rows unless it's a verified coupon checkout
            if (amt <= 0 && !rzpPayId.startsWith('coupon_')) return false;
            return true;
        });

        // Enrich recent valid paid transactions with cached Razorpay gateway details (non-blocking)
        const gatewayMap = new Map();
        const payIdsToFetch = [...new Set(
            validPayments
                .map(p => String(p.razorpay_payment_id || '').trim())
                .filter(id => /^pay_[A-Za-z0-9]{6,40}$/.test(id))
        )].slice(0, 25);

        for (let i = 0; i < payIdsToFetch.length; i += 5) {
            const batch = payIdsToFetch.slice(i, i + 5);
            const results = await Promise.all(batch.map(async id => [id, await fetchRazorpayPaymentDetailsSafe(id)]));
            results.forEach(([id, details]) => {
                if (details) gatewayMap.set(id, details);
            });
        }

        const planByUid = new Map();
        (plansData || []).forEach(p => {
            if (p && p.firebase_uid) planByUid.set(p.firebase_uid, p);
        });

        // Group strictly ONE entry per user (with full nested transactions list for dropdown)
        const userMap = new Map();
        const nowMs = Date.now();
        let totalRevenueRupees = 0;
        let paidPayments = 0;
        let couponActivations = 0;

        validPayments.forEach(pay => {
            const uid = pay.firebase_uid;
            const profile = profilesMap[uid] || { name: 'Unknown User', email: 'N/A', phone: '', created: null, lastSeen: null };
            const plan = planByUid.get(uid) || { plan_id: 'free', plan_expiry: null };
            const gw = gatewayMap.get(String(pay.razorpay_payment_id || '').trim()) || null;
            const invoice = buildPaymentInvoiceMeta(pay, {
                uid,
                name: profile.name && profile.name !== 'Unknown User' ? profile.name : '',
                email: profile.email && profile.email !== 'N/A' ? profile.email : '',
                phone: profile.phone || ''
            }, gw);

            const amt = (pay.amount_paise !== null && pay.amount_paise !== undefined)
                ? Number((pay.amount_paise / 100).toFixed(2))
                : Number(Number(pay.amount_paid || 0).toFixed(2));
            const statusUpper = String(pay.status || 'success').toUpperCase();
            const isCoupon = String(pay.razorpay_payment_id || '').startsWith('coupon_');
            const txType = isCoupon ? 'coupon' : 'payment';
            const txDate = pay.created_at || pay.updated_at || new Date().toISOString();

            totalRevenueRupees += amt;
            if (amt > 0) paidPayments++;
            if (isCoupon) couponActivations++;

            const txObj = {
                id: `pay-${pay.id}`,
                payment_id: pay.id,
                plan_id: pay.plan_id,
                amount: amt,
                amount_paise: pay.amount_paise ?? null,
                currency: pay.currency || 'INR',
                status: statusUpper,
                type: txType,
                date: txDate,
                razorpay_payment_id: pay.razorpay_payment_id || null,
                razorpay_order_id: pay.razorpay_order_id || null,
                phone: invoice.customerPhone || profile.phone || null,
                invoice
            };

            if (!userMap.has(uid)) {
                userMap.set(uid, {
                    id: `user-${uid}`,
                    uid,
                    name: profile.name || 'Unknown User',
                    email: profile.email || 'N/A',
                    phone: txObj.phone || profile.phone || null,
                    created: profile.created || null,
                    lastSeen: profile.lastSeen || null,
                    active_plan_id: plan.plan_id || 'free',
                    plan_id: pay.plan_id,
                    plan_expiry: plan.plan_expiry || null,
                    amount: amt,
                    total_paid: amt,
                    payment_count: 1,
                    currency: pay.currency || 'INR',
                    status: statusUpper,
                    date: txDate,
                    type: txType,
                    payment_id: pay.id,
                    razorpay_payment_id: pay.razorpay_payment_id || null,
                    razorpay_order_id: pay.razorpay_order_id || null,
                    invoice,
                    transactions: [txObj]
                });
            } else {
                const entry = userMap.get(uid);
                entry.transactions.push(txObj);
                entry.total_paid = Number((entry.total_paid + amt).toFixed(2));
                entry.payment_count += 1;
                if (!entry.phone && txObj.phone) entry.phone = txObj.phone;
                if (new Date(txDate) > new Date(entry.date)) {
                    entry.plan_id = pay.plan_id;
                    entry.amount = amt;
                    entry.status = statusUpper;
                    entry.date = txDate;
                    entry.type = txType;
                    entry.payment_id = pay.id;
                    entry.razorpay_payment_id = pay.razorpay_payment_id || null;
                    entry.razorpay_order_id = pay.razorpay_order_id || null;
                    entry.invoice = invoice;
                } else if (entry.type === 'coupon' && txType === 'payment') {
                    // Keep payment type prominent if user has both paid and coupon transactions
                    entry.type = 'payment';
                }
            }
        });

        // Include active non-free granted plans (never show cancelled/free/expired non-payment entries!)
        let grantCount = 0;
        (plansData || []).forEach(plan => {
            if (!plan || !plan.firebase_uid) return;
            const pid = String(plan.plan_id || 'free').trim().toLowerCase();
            if (!pid || pid === 'free') return;
            const expMs = plan.plan_expiry ? new Date(plan.plan_expiry).getTime() : null;
            const isGrantActive = !expMs || expMs > nowMs;
            if (!isGrantActive) return;
            if (userMap.has(plan.firebase_uid)) return;

            grantCount++;
            const profile = profilesMap[plan.firebase_uid] || { name: 'Unknown User', email: 'N/A', phone: '', created: null, lastSeen: null };
            const grantDate = plan.updated_at || plan.created_at || plan.plan_expiry || new Date().toISOString();
            userMap.set(plan.firebase_uid, {
                id: `user-${plan.firebase_uid}`,
                uid: plan.firebase_uid,
                name: profile.name || 'Unknown User',
                email: profile.email || 'N/A',
                phone: profile.phone || null,
                created: profile.created || null,
                lastSeen: profile.lastSeen || null,
                active_plan_id: plan.plan_id,
                plan_id: plan.plan_id,
                plan_expiry: plan.plan_expiry || null,
                amount: 0,
                total_paid: 0,
                payment_count: 0,
                currency: 'INR',
                status: 'ACTIVE',
                date: grantDate,
                type: 'grant',
                payment_id: null,
                razorpay_payment_id: null,
                razorpay_order_id: null,
                invoice: null,
                transactions: []
            });
        });

        const rows = Array.from(userMap.values()).map(u => {
            u.transactions.sort((a, b) => new Date(b.date) - new Date(a.date));
            return u;
        });

        // Sort latest activity first
        rows.sort((a, b) => new Date(b.date) - new Date(a.date));

        const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
        let activeSubscriptions = 0;
        let proActive = 0;
        let arenaActive = 0;
        let expiringSoon = 0;

        (plansData || []).forEach(p => {
            const pid = String(p.plan_id || 'free').toLowerCase();
            if (pid === 'free') return;
            const expMs = p.plan_expiry ? new Date(p.plan_expiry).getTime() : null;
            const isActive = !expMs || expMs > nowMs;
            if (!isActive) return;
            activeSubscriptions++;
            if (pid.startsWith('pro')) proActive++;
            else if (pid.startsWith('coding_arena')) arenaActive++;
            if (expMs && (expMs - nowMs) <= sevenDaysMs) expiringSoon++;
        });

        // Attach queued subscription segments so Admin Panel shows exact UP NEXT plans
        rows.forEach(r => {
            const uKey = r.firebase_uid || r.uid || r.id;
            const qList = queuedByUid.get(uKey) || [];
            r.queued_plans = qList.sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
        });

        res.json({
            success: true,
            users: rows,
            summary: {
                totalRevenueRupees: Number(totalRevenueRupees.toFixed(2)),
                totalPayments: validPayments.length,
                paidPayments,
                couponActivations,
                grantCount,
                activeSubscriptions,
                proActive,
                arenaActive,
                expiringSoon
            }
        });
    } catch (error) {
        console.error("Admin Subscriptions Error:", error);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/admin/payment-details/:paymentId', academicRateLimit, requireAdminOrSuperAdmin, async (req, res) => {
    try {
        const paymentId = String(req.params.paymentId || '').trim();
        if (!/^pay_[A-Za-z0-9]{6,40}$/.test(paymentId)) {
            return res.status(400).json({ success: false, error: 'Invalid Razorpay payment ID format.' });
        }
        const details = await fetchRazorpayPaymentDetailsSafe(paymentId);
        if (!details) {
            return res.status(404).json({ success: false, error: 'Gateway details unavailable for this payment ID.' });
        }
        res.json({ success: true, details });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

async function resolveTargetUidForAdminSub(identifier) {
    const raw = String(identifier || '').trim();
    if (!raw) return null;
    if (!raw.includes('@')) return raw;

    const emailLower = raw.toLowerCase();
    if (firebaseAdminInitialized) {
        try {
            const userRecord = await getAuth().getUserByEmail(emailLower);
            if (userRecord && userRecord.uid) return userRecord.uid;
        } catch (_) { }
    }
    if (supabase) {
        try {
            const { data: uData } = await supabase.from('users').select('id').ilike('email', emailLower).limit(1).maybeSingle();
            if (uData && uData.id) return uData.id;
            const { data: pData } = await supabase.from('profiles').select('id').ilike('email', emailLower).limit(1).maybeSingle();
            if (pData && pData.id) return pData.id;
        } catch (_) { }
    }
    return null;
}

app.post('/api/admin/update-subscription', academicRateLimit, requireAdminOrSuperAdmin, async (req, res) => {
    try {
        const { targetUid, targetEmail, action, planId, durationDays, expiryIso } = req.body || {};
        const allowedActions = ['cancel', 'grant', 'extend', 'set_expiry'];
        if (!allowedActions.includes(action)) {
            return res.status(400).json({ error: "Invalid subscription action" });
        }

        const rawTarget = targetUid || targetEmail;
        if (!rawTarget) return res.status(400).json({ error: "Target user UID or email is required" });

        const resolvedUid = await resolveTargetUidForAdminSub(rawTarget);
        if (!resolvedUid) {
            return res.status(404).json({ error: `No registered user found matching "${cleanText(String(rawTarget), 80)}"` });
        }

        const normalizedPlan = planId ? String(planId).trim().toLowerCase() : '';
        const allowedPlans = ['pro', 'coding_arena'];
        const nowIso = new Date().toISOString();

        let nextPlanId = 'free';
        let nextExpiryIso = nowIso;

        if (action === 'cancel') {
            nextPlanId = 'free';
            nextExpiryIso = nowIso;
            try {
                await supabase
                    .from('user_subscriptions')
                    .update({ status: 'revoked', updated_at: nowIso })
                    .eq('uid', resolvedUid);
            } catch (_) { }
            const { error } = await supabase.from('user_plans').upsert({
                firebase_uid: resolvedUid,
                plan_id: 'free',
                plan_expiry: nowIso,
                updated_at: nowIso
            }, { onConflict: 'firebase_uid' });
            if (error) throw error;
        } else if (action === 'grant') {
            if (!allowedPlans.includes(normalizedPlan)) {
                return res.status(400).json({ error: "planId must be 'pro' or 'coding_arena'" });
            }
            const daysNum = parseInt(durationDays, 10);
            if (!Number.isFinite(daysNum) || daysNum < 1 || daysNum > 3650) {
                return res.status(400).json({ error: "durationDays must be between 1 and 3650" });
            }
            const schedule = await applyQueuedSubscriptionGrant({
                uid: resolvedUid,
                planTier: normalizedPlan,
                durationDays: daysNum,
                source: 'admin'
            });
            nextPlanId = schedule.plan;
            nextExpiryIso = schedule.expiry;
        } else if (action === 'extend') {
            const daysNum = parseInt(durationDays, 10);
            if (!Number.isFinite(daysNum) || daysNum < 1 || daysNum > 3650) {
                return res.status(400).json({ error: "durationDays must be between 1 and 3650" });
            }
            const { data: existingPlan } = await supabase
                .from('user_plans')
                .select('plan_id, plan_expiry')
                .eq('firebase_uid', resolvedUid)
                .maybeSingle();

            const currentPlan = existingPlan && existingPlan.plan_id && existingPlan.plan_id !== 'free'
                ? normalizeBasePlanId(existingPlan.plan_id)
                : (allowedPlans.includes(normalizedPlan) ? normalizedPlan : null);
            if (!currentPlan || currentPlan === 'free') {
                return res.status(400).json({ error: "User has no active paid plan to extend — select a plan ('pro' or 'coding_arena')." });
            }
            const schedule = await applyQueuedSubscriptionGrant({
                uid: resolvedUid,
                planTier: allowedPlans.includes(normalizedPlan) ? normalizedPlan : currentPlan,
                durationDays: daysNum,
                source: 'admin'
            });
            nextPlanId = schedule.plan;
            nextExpiryIso = schedule.expiry;
        } else if (action === 'set_expiry') {
            if (!allowedPlans.includes(normalizedPlan)) {
                return res.status(400).json({ error: "planId must be 'pro' or 'coding_arena'" });
            }
            const parsedExp = new Date(expiryIso);
            if (!expiryIso || isNaN(parsedExp.getTime())) {
                return res.status(400).json({ error: "Valid expiryIso date is required" });
            }
            nextPlanId = normalizedPlan;
            nextExpiryIso = parsedExp.toISOString();
            try {
                await supabase
                    .from('user_subscriptions')
                    .update({ status: 'revoked', updated_at: nowIso })
                    .eq('uid', resolvedUid);
                const durDaysSet = Math.max(1, Math.round((parsedExp.getTime() - Date.now()) / EXACT_DAY_MS));
                await supabase.from('user_subscriptions').insert([{
                    id: crypto.randomUUID(),
                    uid: resolvedUid,
                    plan_tier: nextPlanId,
                    duration_days: durDaysSet,
                    starts_at: nowIso,
                    ends_at: nextExpiryIso,
                    source: 'admin',
                    status: parsedExp.getTime() > Date.now() ? 'active' : 'expired',
                    created_at: nowIso,
                    updated_at: nowIso
                }]);
            } catch (_) { }
            const { error } = await supabase.from('user_plans').upsert({
                firebase_uid: resolvedUid,
                plan_id: nextPlanId,
                plan_expiry: nextExpiryIso,
                updated_at: nowIso
            }, { onConflict: 'firebase_uid' });
            if (error) throw error;
        }

        userPlanMemoryCache.delete(resolvedUid);
        console.log(`[AdminSub] ${req.adminUser?.email || 'admin'} performed ${action} on ${resolvedUid} -> ${nextPlanId} until ${nextExpiryIso}`);
        res.json({
            success: true,
            message: `Subscription ${action === 'set_expiry' ? 'updated' : action + 'ed'} successfully.`,
            uid: resolvedUid,
            plan_id: nextPlanId,
            plan_expiry: nextExpiryIso
        });
    } catch (error) {
        console.error("Admin Update Sub Error:", error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// --- PRICING & COUPONS ENDPOINTS ---
app.get('/api/pricing-config', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    await loadPricingConfig();
    res.set('X-Pricing-Source', pricingConfigSource);
    res.json({
        success: true,
        source: pricingConfigSource,
        ...(pricingConfigSource === 'default' && pricingConfigLastError ? { debugError: pricingConfigLastError.slice(0, 240) } : {}),
        config: getPublicPricingConfig()
    });
});

app.post('/api/validate-coupon', academicRateLimit, async (req, res) => {
    try {
        const code = String((req.body && req.body.code) || '').trim().toUpperCase();
        if (!code || code.length > 40) {
            return res.status(400).json({ success: false, error: 'Enter a valid coupon code.' });
        }
        await loadPricingConfig();
        const couponVal = pricingConfig.coupons ? pricingConfig.coupons[code] : undefined;
        if (couponVal === undefined) {
            return res.status(404).json({ success: false, error: 'Invalid or expired coupon code.' });
        }
        const isObj = typeof couponVal === 'object' && couponVal !== null;
        if (isObj && couponVal.expiresAt && new Date(couponVal.expiresAt).getTime() <= Date.now()) {
            return res.status(400).json({ success: false, error: 'This coupon has expired.' });
        }
        if (isObj && couponVal.maxUses && (couponVal.uses || 0) >= couponVal.maxUses) {
            return res.status(400).json({ success: false, error: 'Coupon usage limit reached.' });
        }
        const discount = isObj ? Number(couponVal.discount || 0) : Number(couponVal || 0);
        if (!(discount > 0)) {
            return res.status(400).json({ success: false, error: 'Invalid coupon discount.' });
        }
        res.json({
            success: true,
            code,
            discount,
            label: isObj ? (couponVal.label || '') : '',
            expiresAt: isObj ? (couponVal.expiresAt || null) : null
        });
    } catch (error) {
        console.error('Validate Coupon Error:', error);
        res.status(500).json({ success: false, error: 'Could not verify coupon.' });
    }
});

app.get('/api/admin/pricing-config', requireAdminOrSuperAdmin, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    await loadPricingConfig();
    res.json({ success: true, config: pricingConfig });
});

app.post('/api/admin/pricing-config', requireAdminOrSuperAdmin, async (req, res) => {
    try {
        const { plans, coupons } = req.body;

        const cleanPlans = (plans && typeof plans === 'object') ? plans : pricingConfig.plans;
        const cleanCoupons = (coupons && typeof coupons === 'object') ? coupons : {};
        const { error } = await supabase.from('pricing_config').upsert({ id: 1, plans: cleanPlans, coupons: cleanCoupons });
        if (error) throw error;

        pricingConfig = { plans: cleanPlans, coupons: cleanCoupons };
        res.json({ success: true, message: "Pricing configured successfully.", config: pricingConfig });
    } catch (error) {
        console.error("Update Pricing Error:", error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// --- AI ENDPOINTS ---
app.post('/api/generate-paper', async (req, res) => {
    try {
        const { subject, university, semester, examType, pyqs } = req.body;

        const prompt = `
You are an experienced university exam paper setter.

Input:
- Subject: ${subject}
- University: ${university}
- Semester: ${semester}
- Exam Type: ${examType}
- Past Year Questions:
${pyqs}

Tasks:
1. Analyze question patterns and frequently asked topics from the provided PYQs.
2. Identify important units and repeated concepts.
3. Generate a MODEL QUESTION PAPER:
   - Must follow a standard university format.
   - Balanced difficulty (Easy, Medium, Hard).
   - Proper marks distribution.
4. Clearly label:
   - Section A (MCQ / Short Answer)
   - Section B (Medium Answer)
   - Section C (Long Answer / Case Study)

Rules:
- Do NOT simply copy the PYQs. Create VARIATIONS or new relevant questions based on the same topics.
- Keep it practical and realistic.

Output format:
Please provide the output in clean Markdown format with bold headers.
Start with the Title Block (Subject, Marks, Time).
`;

        const text = await generateAIContent(prompt, false);

        res.json({ success: true, maxMarks: 70, content: text });

    } catch (error) {
        console.error("AI Generation Error:", error);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/generate-plan', async (req, res) => {
    try {
        const { subjects, examDate, weakTopics, hoursAvailable, currentLevel } = req.body;

        const daysLeft = Math.ceil((new Date(examDate) - new Date()) / (1000 * 60 * 60 * 24));

        const prompt = `
You are an advanced AI Study Coach for a university student.
Goal: Create a highly efficient, realistic daily study schedule for TODAY.

Context:
- Subjects to cover: ${subjects.join(', ')}
- Upcoming Exam: In ${daysLeft} days.
- User's Weak Topics: ${weakTopics.join(', ')}
- Available Time: ${hoursAvailable} hours today.
- Current Prep Level: ${currentLevel || 'Intermediate'}

Instructions: 
1. Create a JSON plan splitting the ${hoursAvailable} hours into chunks.
2. Prioritize WEAK TOPICS immediately if the exam is close (< 7 days).
3. Include specific "Activity Types":
   - "Learn": Studying new concepts.
   - "Practice": Solving questions/PYQs.
   - "Revise": Rapid review.
4. For each task, provide a "reasoning" (Why this task now?).

Constraint:
- Output MUST be a valid JSON array of objects.
- Objects must have keys: "time", "activity", "topic", "reasoning", "type" (learn/practice/revise).
- NO Markdown formatting (\`\`\`json), just the raw JSON string.
`;

        const rawText = await generateAIContent(prompt, true);
        const text = rawText.replace(/```json/g, '').replace(/```/g, '').trim();

        try {
            const plan = JSON.parse(text);
            res.json({ success: true, plan });
        } catch (e) {
            console.error("JSON Parse Error:", text);
            res.status(500).json({ success: false, error: "Failed to parse AI plan", raw: text });
        }

    } catch (error) {
        console.error("Planner Error:", error);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/generate-model-paper', async (req, res) => {
    try {
        const { prompt } = req.body;

        const responseContent = await generateAIContent(prompt, true);

        res.json({ content: responseContent });

    } catch (error) {
        // If both fail, throwing 500 triggers the frontend to use the Local Cache fallback (Tier 3)
        console.error("❌ Both AI Generations Failed:", error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// --- LOCAL PAPER PERSISTENCE (NON-FIREBASE) ---
const CACHE_DIR = path.join(__dirname, '..', 'data');
const CACHE_FILE = path.join(CACHE_DIR, 'cached_papers.json');

// Ensure cache directory exists
if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });
if (!fs.existsSync(CACHE_FILE)) fs.writeFileSync(CACHE_FILE, JSON.stringify([]));

// Intercept views to inject Dynamic WhatsApp Open Graph tags
const serveDynamicView = async (req, res, next) => {
    try {
        const noteId = req.params.id || req.query.id;
        if (!noteId) return next();

        let title = "Academic Resource";
        let description = "Access free study notes, PYQs, and formula sheets on SKiL MATRiX.";
        let image = "https://skilmatrix.site/assets/skilmatrix_og_final.jpg";

        let found = false;

        // 1. Check static notes
        try {
            const globalNotesContent = fs.readFileSync(path.join(__dirname, '../data/globalNotes.js'), 'utf8');
            const getGlobalNotes = new Function(globalNotesContent.replace('export const globalNotes =', 'return '));
            const globalNotes = getGlobalNotes();

            for (const college in globalNotes) {
                for (const subject in globalNotes[college]) {
                    const notes = globalNotes[college][subject];
                    const note = notes.find(n => n.id === noteId);
                    if (note) {
                        title = `${note.unit ? note.unit + ' - ' : ''}${note.title || note.subjectName}`;
                        description = `Study notes for ${note.subject || note.subjectName} on SKiL MATRiX.`;
                        found = true;
                        break;
                    }
                }
                if (found) break;
            }
        } catch (e) {
            console.error("Failed to read static notes for share:", e);
        }

        // 2. Check all configured Supabase instances dynamically (k-method) for user uploaded notes
        if (!found && supabaseClients.length > 0) {
            for (const sbConfig of supabaseClients) {
                const { data, error } = await sbConfig.client.from('approved_notes').select('*').eq('id', noteId).single();
                if (data && !error) {
                    title = `${data.unit_number ? data.unit_number + ' - ' : ''}${data.title}`;
                    description = `Study notes for ${data.subject || 'your subject'} on SKiL MATRiX.`;
                    found = true;
                    break;
                }
            }
        }

        // 3. Check Firebase Firestore if firebaseAdminInitialized & not found yet
        if (!found && firebaseAdminInitialized) {
            try {
                const firestore = getFirestore();
                const docSnap = await firestore.collection('notes').doc(noteId).get();
                if (docSnap.exists) {
                    const data = docSnap.data();
                    title = `${data.unit ? data.unit + ' - ' : (data.unit_number ? data.unit_number + ' - ' : '')}${data.title || data.name || noteId}`;
                    description = `Study notes for ${data.subject || 'your subject'} on SKiL MATRiX.`;
                    found = true;
                }
            } catch (e) {
                console.error("Failed to query Firestore for note share:", e);
            }
        }

        const cleanTitle = title.replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const cleanDesc = description.replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

        let finalHtml = '';
        try {
            const distViewPath = path.join(__dirname, '../dist/pages/view.html');
            const srcViewPath = path.join(__dirname, '../pages/view.html');
            const userAgent = (req.headers['user-agent'] || '').toLowerCase();
            const isSocialCrawler = /whatsapp|facebookexternalhit|twitterbot|telegrambot|linkedinbot|slackbot|discordbot/i.test(userAgent);

            if (isSocialCrawler) {
                const botHtml = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>${cleanTitle} | SKiL MATRiX Notes</title>
    <meta name="description" content="${cleanDesc}">
    <meta property="og:type" content="article">
    <meta property="og:site_name" content="SKiL MATRiX Notes">
    <meta property="og:url" content="https://skilmatrix.site/pages/view.html?id=${noteId}">
    <meta property="og:title" content="${cleanTitle} | SKiL MATRiX Notes">
    <meta property="og:description" content="${cleanDesc}">
    <meta property="og:image" content="${image}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${cleanTitle} | SKiL MATRiX Notes">
    <meta name="twitter:description" content="${cleanDesc}">
    <meta name="twitter:image" content="${image}">
</head>
<body>
    <h1>${cleanTitle}</h1>
    <p>${cleanDesc}</p>
    <script>window.location.replace("https://skilmatrix.site/pages/view.html?id=${noteId}");</script>
</body>
</html>`;
                res.setHeader('Content-Type', 'text/html; charset=utf-8');
                res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
                res.setHeader('Pragma', 'no-cache');
                res.setHeader('Expires', '0');
                return res.send(botHtml);
            }

            const templatePath = fs.existsSync(distViewPath) ? distViewPath : srcViewPath;
            let template = fs.readFileSync(templatePath, 'utf8');
            // Cleanly remove any pre-existing Open Graph or Twitter meta tags
            template = template.replace(/<title>[\s\S]*?<\/title>/gi, `<title>${cleanTitle} | SKiL MATRiX Notes</title>`);
            template = template.replace(/<meta\s+[^>]*name=["']description["'][^>]*>/gi, '');
            template = template.replace(/<meta\s+[^>]*(property|name)=["'](og:|twitter:)[^"']*["'][^>]*>/gi, '');

            const injection = `
    <!-- Dynamic OG & Twitter Meta Tags -->
    <meta property="og:type" content="article" />
    <meta property="og:site_name" content="SKiL MATRiX Notes" />
    <meta property="og:title" content="${cleanTitle} | SKiL MATRiX Notes" />
    <meta property="og:description" content="${cleanDesc}" />
    <meta property="og:image" content="${image}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${cleanTitle} | SKiL MATRiX Notes" />
    <meta name="twitter:description" content="${cleanDesc}" />
    <meta name="twitter:image" content="${image}" />
    <base href="/">
    
    <script>
        const _URLSearchParams = window.URLSearchParams;
        window.URLSearchParams = class extends _URLSearchParams {
            get(name) {
                if (name === 'id') return '${noteId}';
                return super.get(name);
            }
        };
    </script>
`;
            finalHtml = template.replace(/(<head[^>]*>)/i, `$1\n${injection}`);
        } catch (e) {
            console.error(e);
            finalHtml = `<html><body>Redirecting... <script>window.location.replace("https://skilmatrix.site/pages/view.html?id=${noteId}");</script></body></html>`;
        }

        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        res.send(finalHtml);
    } catch (e) {
        console.error("Share endpoint error:", e);
        next();
    }
};

app.get('/api/share/:id', serveDynamicView);
app.get('/share/:id', serveDynamicView);
app.get(['/pages/view', '/pages/view.html'], serveDynamicView);

// Redirect any accidentally nested /pages/view (e.g. from relative links) directly to /pages/view
app.get([
    '/:p1/pages/view', '/:p1/pages/view.html',
    '/:p1/:p2/pages/view', '/:p1/:p2/pages/view.html',
    '/:p1/:p2/:p3/pages/view', '/:p1/:p2/:p3/pages/view.html'
], (req, res) => {
    const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    res.redirect(301, `/pages/view${qs}`);
});

// --- DYNAMIC SUBSCRIPTION SEO PROXY ---
const serveSubscriptionSeo = (req, res) => {
    try {
        const title = "SKiL MATRiX Premium Membership";
        const description = "Unlock Unlimited AI, Company-wise coding questions & 2x Arena XP.";
        const image = "https://skilmatrix.site/assets/plan_subscription_compressed.jpg?v=4";
        const canonicalUrl = "https://skilmatrix.site/subscription";

        const userAgent = (req.headers['user-agent'] || '').toLowerCase();
        const isSocialCrawler = /whatsapp|facebookexternalhit|twitterbot|telegrambot|linkedinbot|slackbot|discordbot/i.test(userAgent);

        if (isSocialCrawler) {
            const botHtml = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>${title}</title>
    <meta name="description" content="${description}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="SKiL MATRiX">
    <meta property="og:url" content="${canonicalUrl}">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${description}">
    <meta property="og:image" content="${image}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${title}">
    <meta name="twitter:description" content="${description}">
    <meta name="twitter:image" content="${image}">
</head>
<body>
    <h1>${title}</h1>
    <p>${description}</p>
    <script>window.location.replace("${canonicalUrl}");</script>
</body>
</html>`;
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
            return res.send(botHtml);
        }

        const templatePath = path.join(__dirname, '../pages/dashboard.html');
        let template = fs.readFileSync(templatePath, 'utf8');
        template = template.replace(/<title>[\s\S]*?<\/title>/gi, `<title>${title}</title>`);
        template = template.replace(/<meta\s+[^>]*name=["']description["'][^>]*>/gi, '');
        template = template.replace(/<meta\s+[^>]*(property|name)=["'](og:|twitter:)[^"']*["'][^>]*>/gi, '');

        const injection = `
    <!-- Dynamic Subscription Meta Tags -->
    <meta name="description" content="${description}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="SKiL MATRiX">
    <meta property="og:url" content="${canonicalUrl}">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${description}">
    <meta property="og:image" content="${image}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${title}">
    <meta name="twitter:description" content="${description}">
    <meta name="twitter:image" content="${image}">`;

        const finalHtml = template.replace(/(<head[^>]*>)/i, `$1\n${injection}`);
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        res.send(finalHtml);
    } catch (e) {
        console.error("Subscription SEO endpoint error:", e);
        res.sendFile(path.join(__dirname, '../pages/dashboard.html'));
    }
};

app.get(['/api/subscription-seo', '/subscription'], serveSubscriptionSeo);

// --- DYNAMIC CODING ARENA SEO / WHATSAPP PREVIEW HANDLER ---
const serveCodingArenaSeo = (req, res) => {
    try {
        const host = (req.get('host') || '').toLowerCase();
        const isLocal = host.includes('localhost') || host.includes('127.0.0.1');
        const origin = isLocal ? `${req.protocol}://${req.get('host')}` : 'https://skilmatrix.site';

        const title = "Coding Arena | SKiL MATRiX";
        const description = "Practice 2,000+ Coding Questions with Campus Coders, Live Compiler, Monthly Contests (+500 XP) & Live Top-20 Standings.";
        const image = `${origin}/assets/coding_arena_og.jpg?v=1`;
        const canonicalUrl = `${origin}/coding-arena`;

        const userAgent = (req.headers['user-agent'] || '').toLowerCase();
        const isSocialCrawler = /whatsapp|facebookexternalhit|twitterbot|telegrambot|linkedinbot|slackbot|discordbot/i.test(userAgent);

        if (isSocialCrawler) {
            const botHtml = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>${title}</title>
    <meta name="description" content="${description}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="SKiL MATRiX">
    <meta property="og:url" content="${canonicalUrl}">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${description}">
    <meta property="og:image" content="${image}">
    <meta property="og:image:secure_url" content="${image}">
    <meta property="og:image:type" content="image/jpeg">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${title}">
    <meta name="twitter:description" content="${description}">
    <meta name="twitter:image" content="${image}">
</head>
<body>
    <h1>${title}</h1>
    <p>${description}</p>
    <script>window.location.replace("${canonicalUrl}");</script>
</body>
</html>`;
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
            return res.send(botHtml);
        }

        const distDashPath = path.join(__dirname, '../dist/pages/dashboard.html');
        const srcDashPath = path.join(__dirname, '../pages/dashboard.html');
        const templatePath = fs.existsSync(distDashPath) ? distDashPath : srcDashPath;
        let template = fs.readFileSync(templatePath, 'utf8');
        template = template.replace(/<title>[\s\S]*?<\/title>/gi, `<title>${title}</title>`);
        template = template.replace(/<meta\s+[^>]*name=["']description["'][^>]*>/gi, '');
        template = template.replace(/<meta\s+[^>]*(property|name)=["'](og:|twitter:)[^"']*["'][^>]*>/gi, '');

        const injection = `
    <!-- Dynamic Coding Arena WhatsApp & Social Preview Meta Tags -->
    <meta name="description" content="${description}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="SKiL MATRiX">
    <meta property="og:url" content="${canonicalUrl}">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${description}">
    <meta property="og:image" content="${image}">
    <meta property="og:image:secure_url" content="${image}">
    <meta property="og:image:type" content="image/jpeg">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${title}">
    <meta name="twitter:description" content="${description}">
    <meta name="twitter:image" content="${image}">`;

        const finalHtml = template.replace(/(<head[^>]*>)/i, `$1\n${injection}`);
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        res.send(finalHtml);
    } catch (e) {
        console.error("Coding Arena SEO endpoint error:", e);
        res.sendFile(path.join(__dirname, '../pages/dashboard.html'));
    }
};

app.get(['/api/coding-arena-seo', '/coding-arena', '/coding-arena/*', '/coding-arena.html', '/pages/coding-arena', '/pages/coding-arena.html'], serveCodingArenaSeo);

// Dynamic Open Graph titles and minimal descriptions for College, Branch & Subject deep-links
const COLLEGE_DISPLAY_NAMES = {
    'medicaps': 'Medi-Caps University',
    'medicaps-university': 'Medi-Caps University',
    'lnct': 'LNCT College Bhopal',
    'lnct-college-bhopal': 'LNCT College Bhopal',
    'cdgi': 'CDGI University',
    'cdgi-university': 'CDGI University',
    'ips': 'IPS Academy',
    'ips-academy': 'IPS Academy'
};

const BRANCH_DISPLAY_NAMES = {
    'cse': 'Computer Science & Engineering',
    'csbs': 'CSBS',
    'advanced-ai-ibm': 'ADVANCED AI-IBM',
    'aiml': 'AI & Machine Learning',
    'it': 'Information Technology',
    'ec': 'Electronics & Communication',
    'ece': 'Electronics & Communication',
    'me': 'Mechanical Engineering',
    'mech': 'Mechanical Engineering',
    'ce': 'Civil Engineering',
    'civil': 'Civil Engineering'
};

function formatSlugToTitle(slug) {
    if (!slug) return '';
    const ACRONYMS = new Set(['AI', 'ML', 'IBM', 'CSE', 'CSBS', 'IT', 'ECE', 'EE', 'ME', 'DBMS', 'OS', 'CN', 'TOC', 'ADA', 'OOP', 'PYQ', 'PYQS']);
    return slug.split('-').map(word => {
        const upper = word.toUpperCase();
        if (ACRONYMS.has(upper)) return upper;
        return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    }).join(' ');
}

const serveDynamicDashboard = (req, res, next) => {
    try {
        const reserved = [
            'assets', 'css', 'js', 'data', 'pages', 'api', 'login', 'auth',
            'about', 'contact', 'privacy', 'terms', 'ping', 'subscription', 'reviews', 'timetable',
            'coding-arena', 'share', 'dist', 'scripts', 'server', 'favicon.ico', 'robots.txt',
            'sitemap.xml', 'ads.txt'
        ];

        // Ignore static asset requests, file extensions, or reserved endpoints
        if (/\.[a-zA-Z0-9]+$/.test(req.path)) {
            return next();
        }

        let pathParts = req.path.split('/').filter(Boolean).map(p => p.toLowerCase());
        if (pathParts[0] === 'share-clean' || (pathParts[0] === 'api' && pathParts[1] === 'share-clean')) {
            pathParts = pathParts.slice(pathParts[0] === 'api' ? 2 : 1);
        }

        if (pathParts.some(part => reserved.includes(part))) {
            return next();
        }

        const collegeSlug = pathParts[0];
        const secondSlug = pathParts[1];
        const thirdSlug = pathParts[2];

        if (!collegeSlug) return next();

        const collegeName = COLLEGE_DISPLAY_NAMES[collegeSlug] || formatSlugToTitle(collegeSlug);

        let branchName = '';
        let subjectName = '';

        if (thirdSlug && secondSlug) {
            // 3-level route: /college/branch/subject
            branchName = BRANCH_DISPLAY_NAMES[secondSlug] || formatSlugToTitle(secondSlug);
            subjectName = formatSlugToTitle(thirdSlug);
        } else if (secondSlug) {
            // 2-level route: could be /college/branch or /college/subject
            if (BRANCH_DISPLAY_NAMES[secondSlug] || ['cse', 'csbs', 'advanced-ai-ibm', 'aiml', 'it', 'me', 'ce', 'civil', 'mech', 'ec', 'ece'].includes(secondSlug)) {
                branchName = BRANCH_DISPLAY_NAMES[secondSlug] || formatSlugToTitle(secondSlug);
            } else {
                subjectName = formatSlugToTitle(secondSlug);
            }
        }

        let title = `${collegeName} | SKiL MATRiX Notes`;
        let description = `Free study notes, PYQs & resources for ${collegeName}.`;

        if (subjectName) {
            title = `${subjectName} | ${collegeName}`;
            description = `Study notes, PYQs & resources for ${subjectName}.`;
        } else if (branchName) {
            title = `${branchName} | ${collegeName}`;
            description = `Study notes, syllabus & PYQs for ${branchName}.`;
        }

        const canonicalUrl = `https://skilmatrix.site${req.path}`;
        const ogImage = 'https://skilmatrix.site/assets/og-banner.png?v=2';

        const userAgent = (req.headers['user-agent'] || '').toLowerCase();
        const isSocialCrawler = /whatsapp|facebookexternalhit|twitterbot|telegrambot|linkedinbot|slackbot|discordbot/i.test(userAgent);

        if (isSocialCrawler) {
            // Ultra-lightweight, high-priority HTML response for social bots (WhatsApp, Facebook, Twitter, Telegram)
            const botHtml = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>${title}</title>
    <meta name="description" content="${description}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="SKiL MATRiX Notes">
    <meta property="og:url" content="${canonicalUrl}">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${description}">
    <meta property="og:image" content="${ogImage}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${title}">
    <meta name="twitter:description" content="${description}">
    <meta name="twitter:image" content="${ogImage}">
</head>
<body>
    <h1>${title}</h1>
    <p>${description}</p>
    <script>window.location.replace("${canonicalUrl}");</script>
</body>
</html>`;
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
            return res.send(botHtml);
        }

        const distDashPath = path.join(__dirname, '../dist/pages/dashboard.html');
        const srcDashPath = path.join(__dirname, '../pages/dashboard.html');
        const templatePath = fs.existsSync(distDashPath) ? distDashPath : srcDashPath;
        let template = fs.readFileSync(templatePath, 'utf8');

        // Clean existing title and all old meta tags cleanly
        template = template.replace(/<title>[\s\S]*?<\/title>/gi, `<title>${title}</title>`);
        template = template.replace(/<meta\s+[^>]*name=["']description["'][^>]*>/gi, '');
        template = template.replace(/<meta\s+[^>]*(property|name)=["'](og:|twitter:)[^"']*["'][^>]*>/gi, '');

        const injection = `
    <!-- Dynamic WhatsApp & Social Preview Meta Tags -->
    <meta name="description" content="${description}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="SKiL MATRiX Notes">
    <meta property="og:url" content="${canonicalUrl}">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${description}">
    <meta property="og:image" content="${ogImage}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${title}">
    <meta name="twitter:description" content="${description}">
    <meta name="twitter:image" content="${ogImage}">`;

        // Inject right at the top of <head> for immediate parsing
        const finalHtml = template.replace(/(<head[^>]*>)/i, `$1\n${injection}`);
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        res.send(finalHtml);
    } catch (e) {
        console.error("serveDynamicDashboard error:", e);
        res.sendFile(path.join(__dirname, '../pages/dashboard.html'));
    }
};

app.get(['/contact', '/pages/contact'], (req, res) => {
    res.sendFile(path.join(__dirname, '../pages/contact.html'));
});
app.get(['/about', '/pages/about'], (req, res) => {
    res.sendFile(path.join(__dirname, '../pages/about.html'));
});
app.get(['/privacy', '/pages/privacy'], (req, res) => {
    res.sendFile(path.join(__dirname, '../pages/privacy.html'));
});
app.get(['/terms', '/pages/terms'], (req, res) => {
    res.sendFile(path.join(__dirname, '../pages/terms.html'));
});
// --- DYNAMIC REVIEWS SEO & SOCIAL PREVIEW HANDLER ---
const serveReviewsSeo = (req, res) => {
    try {
        const title = "Student Reviews & Ratings | SKiL MATRiX";
        const description = "Read real feedback and reviews from engineering students on study notes, PYQs, and semester prep on SKiL MATRiX.";
        const image = "https://skilmatrix.site/assets/og-banner.png?v=4";
        const canonicalUrl = "https://skilmatrix.site/reviews";

        const userAgent = (req.headers['user-agent'] || '').toLowerCase();
        const isSocialCrawler = /whatsapp|facebookexternalhit|twitterbot|telegrambot|linkedinbot|slackbot|discordbot/i.test(userAgent);

        if (isSocialCrawler) {
            const botHtml = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>${title}</title>
    <meta name="description" content="${description}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="SKiL MATRiX Notes">
    <meta property="og:url" content="${canonicalUrl}">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${description}">
    <meta property="og:image" content="${image}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${title}">
    <meta name="twitter:description" content="${description}">
    <meta name="twitter:image" content="${image}">
</head>
<body>
    <h1>${title}</h1>
    <p>${description}</p>
    <script>window.location.replace("${canonicalUrl}");</script>
</body>
</html>`;
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
            return res.send(botHtml);
        }

        // Serve the new landing page so handleReviewsDeepLink() smoothly opens #reviews
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        const distIndexPath = path.join(__dirname, '../dist/index.html');
        const srcIndexPath = path.join(__dirname, '../index.html');
        if (fs.existsSync(distIndexPath)) {
            return res.sendFile(distIndexPath);
        }
        return res.sendFile(srcIndexPath);
    } catch (e) {
        console.error("Reviews SEO endpoint error:", e);
        res.sendFile(path.join(__dirname, '../index.html'));
    }
};

app.get(['/reviews', '/reviews.html', '/api/reviews-seo'], serveReviewsSeo);

// --- DYNAMIC TIMETABLE SEO & SOCIAL PREVIEW HANDLER ---
const serveDynamicTimetable = (req, res) => {
    try {
        let pathParts = req.path.split('/').filter(Boolean).map(p => p.toLowerCase());
        // e.g. ['timetable', 'mu', 'cs', '5'] or ['api', 'timetable', 'mu', 'cs', '5']
        if (pathParts[0] === 'api' && pathParts[1] === 'timetable') {
            pathParts = pathParts.slice(2);
        } else if (pathParts[0] === 'timetable') {
            pathParts = pathParts.slice(1);
        }

        const rawCollege = pathParts[0] || (req.query.college || req.query.c || '');
        const rawBranch = pathParts[1] || (req.query.branch || req.query.b || '');
        const rawSem = pathParts[2] || (req.query.sem || req.query.semester || req.query.s || '');

        let collegeName = 'All Colleges';
        let branchName = '';
        let semName = '';

        const colMap = {
            'mu': 'Medi-Caps University',
            'medicaps': 'Medi-Caps University',
            'medicaps-university': 'Medi-Caps University',
            'lnct': 'LNCT College Bhopal',
            'lnct-college-bhopal': 'LNCT College Bhopal',
            'cdgi': 'CDGI University',
            'cdgi-university': 'CDGI University',
            'ips': 'IPS Academy',
            'ips-academy': 'IPS Academy'
        };

        const branchMap = {
            'cs': 'Computer Science',
            'cse': 'Computer Science',
            'computer-science': 'Computer Science',
            'csbs': 'CSBS',
            'ece': 'Electronics',
            'ec': 'Electronics',
            'ee': 'Electrical Engineering',
            'me': 'Mechanical Engineering',
            'mech': 'Mechanical Engineering',
            'aiml': 'AI & Machine Learning',
            'advanced-ai-ibm': 'ADVANCED AI-IBM',
            'ibm': 'ADVANCED AI-IBM',
            'vlsi': 'VLSI Design',
            'ce': 'Civil Engineering',
            'civil': 'Civil Engineering'
        };

        if (rawCollege) {
            collegeName = colMap[rawCollege.toLowerCase()] || formatSlugToTitle(rawCollege);
        }
        if (rawBranch) {
            branchName = branchMap[rawBranch.toLowerCase()] || formatSlugToTitle(rawBranch);
        }
        if (rawSem) {
            const num = rawSem.replace(/\D/g, '');
            if (num) semName = `Sem ${num}`;
        }

        let title = 'Exam Timetable & Countdown | SKiL MATRiX';
        let description = 'Check live exam countdowns, test dates, and academic schedule on SKiL MATRiX.';

        if (branchName && semName && collegeName !== 'All Colleges') {
            title = `Exam Timetable - ${branchName} ${semName} | ${collegeName}`;
            description = `Live exam schedule, subject dates & dynamic countdowns for ${collegeName} ${branchName} ${semName} on SKiL MATRiX.`;
        } else if (collegeName !== 'All Colleges') {
            title = `Exam Timetable | ${collegeName}`;
            description = `Personalized exam timetable, countdown timers & study schedule for ${collegeName} students on SKiL MATRiX.`;
        }

        const canonicalUrl = `https://skilmatrix.site${req.path}`;
        const ogImage = 'https://skilmatrix.site/assets/og-banner.png?v=2';

        const userAgent = (req.headers['user-agent'] || '').toLowerCase();
        const isSocialCrawler = /whatsapp|facebookexternalhit|twitterbot|telegrambot|linkedinbot|slackbot|discordbot/i.test(userAgent);

        if (isSocialCrawler) {
            const botHtml = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>${title}</title>
    <meta name="description" content="${description}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="SKiL MATRiX Notes">
    <meta property="og:url" content="${canonicalUrl}">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${description}">
    <meta property="og:image" content="${ogImage}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${title}">
    <meta name="twitter:description" content="${description}">
    <meta name="twitter:image" content="${ogImage}">
</head>
<body>
    <h1>${title}</h1>
    <p>${description}</p>
    <script>window.location.replace("${canonicalUrl}");</script>
</body>
</html>`;
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
            return res.send(botHtml);
        }

        const distDashPath = path.join(__dirname, '../dist/pages/dashboard.html');
        const srcDashPath = path.join(__dirname, '../pages/dashboard.html');
        const templatePath = fs.existsSync(distDashPath) ? distDashPath : srcDashPath;
        let template = fs.readFileSync(templatePath, 'utf8');

        template = template.replace(/<title>[\s\S]*?<\/title>/gi, `<title>${title}</title>`);
        template = template.replace(/<meta\s+[^>]*name=["']description["'][^>]*>/gi, '');
        template = template.replace(/<meta\s+[^>]*(property|name)=["'](og:|twitter:)[^"']*["'][^>]*>/gi, '');

        const injection = `
    <!-- Dynamic Timetable Meta Tags -->
    <meta name="description" content="${description}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="SKiL MATRiX Notes">
    <meta property="og:url" content="${canonicalUrl}">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${description}">
    <meta property="og:image" content="${ogImage}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${title}">
    <meta name="twitter:description" content="${description}">
    <meta name="twitter:image" content="${ogImage}">`;

        const finalHtml = template.replace(/(<head[^>]*>)/i, `$1\n${injection}`);
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        res.send(finalHtml);
    } catch (e) {
        console.error("Timetable SEO endpoint error:", e);
        res.sendFile(path.join(__dirname, '../pages/dashboard.html'));
    }
};

app.get(['/timetable', '/timetable/*', '/api/timetable/*'], serveDynamicTimetable);
app.get([
    '/notes', '/dashboard', '/dashboard.html',
    '/pages/dashboard', '/pages/dashboard.html',
    '/coding-arena', '/coding-arena/*', '/coding-arena.html',
    '/pages/coding-arena', '/pages/coding-arena.html',
    '/subscription', '/subscription.html',
    '/pages/subscription', '/pages/subscription.html'
], (req, res) => {
    if (req.query.tab === 'subscription' || req.path.includes('subscription')) {
        return serveSubscriptionSeo(req, res);
    }
    if (req.query.tab === 'coding-arena' || req.path.includes('coding-arena')) {
        return serveCodingArenaSeo(req, res);
    }
    res.sendFile(path.join(__dirname, '../pages/dashboard.html'));
});

// Static assets (root paths and nested subpath fallbacks)
app.use('/css', express.static(path.join(__dirname, '../css')));
app.use('/js', express.static(path.join(__dirname, '../js')));
app.use('/assets', express.static(path.join(__dirname, '../assets')));
app.use('/data', express.static(path.join(__dirname, '../data')));
app.use(['/:p1/css', '/:p1/:p2/css', '/:p1/:p2/:p3/css', '/:p1/:p2/:p3/:p4/css'], express.static(path.join(__dirname, '../css')));
app.use(['/:p1/js', '/:p1/:p2/js', '/:p1/:p2/:p3/js', '/:p1/:p2/:p3/:p4/js'], express.static(path.join(__dirname, '../js')));
app.use(['/:p1/assets', '/:p1/:p2/assets', '/:p1/:p2/:p3/assets', '/:p1/:p2/:p3/:p4/assets'], express.static(path.join(__dirname, '../assets')));
app.use(['/:p1/data', '/:p1/:p2/data', '/:p1/:p2/:p3/data', '/:p1/:p2/:p3/:p4/data'], express.static(path.join(__dirname, '../data')));

// ============================================================================
// ACADEMIC TAXONOMY API (Canonical Supabase + Super Admin Only + Audit Logged)
// ============================================================================
// Phase 7 — Corrected architecture:
//   * Direct stream_id -> branch ownership (no stream_branches join table)
//   * No permanent DELETE endpoints -- archive via PATCH { is_active: false }
//   * Optimistic concurrency via expected_version on PATCH /branches/:id
//   * copy-global-template delegates to Postgres RPC (atomic, copy-once guard)
//   * Global template CRUD added for streams + branches
//   * GET /api/academic/dependencies/:entityType/:id  (read-only, fail-closed)
//   * requireSuperAdmin: UID derived from verified Firebase token only
//   * logAcademicAudit: append-only, includes request_id
// ============================================================================
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SAFE_LOGO_RE = /^(https?:\/\/|assets\/|\.\.\/|data:image\/(png|jpeg|jpg|webp|gif);base64,)/i;
const academicWriteBuckets = new Map();

function academicRateLimit(req, res, next) {
    const key = req.ip || 'unknown';
    const now = Date.now();
    const windowMs = 60 * 1000;
    const maxReq = 60;
    const timestamps = (academicWriteBuckets.get(key) || []).filter(t => now - t < windowMs);
    if (timestamps.length >= maxReq) {
        return res.status(429).json({ error: 'Too many academic write requests. Please wait a minute.' });
    }
    timestamps.push(now);
    academicWriteBuckets.set(key, timestamps);
    next();
}

function cleanText(val, maxLen = 80) {
    if (typeof val !== 'string') return '';
    return val.replace(/[<>]/g, '').replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function isValidSlug(val, maxLen = 40) {
    return typeof val === 'string' && val.length >= 1 && val.length <= maxLen && SLUG_RE.test(val);
}

function isValidLogo(val) {
    if (!val) return true;
    if (typeof val !== 'string' || val.length > 500000) return false;
    const trimmed = val.trim();
    if (SAFE_LOGO_RE.test(trimmed)) return !/[<>]/.test(trimmed);
    return trimmed.length <= 16 && !/[<>]/.test(trimmed);
}

// Super Admin middleware -- UID derived from verified Firebase token only.
// Fail-closed: missing credential / bad token / non-superadmin role -> 401/403.
async function verifyFirebaseIdTokenSafe(idToken, { checkRevoked = false } = {}) {
    if (firebaseAdminInitialized) {
        return await getAuth().verifyIdToken(idToken, checkRevoked);
    }
    try {
        return await getAuth().verifyIdToken(idToken, checkRevoked);
    } catch (adminErr) {
        const apiKey = process.env.FIREBASE_API_KEY;
        const expectedProject = process.env.FIREBASE_PROJECT_ID || 'skill-notes';
        if (!apiKey) throw adminErr;

        // Verify token audience matches the configured Firebase project
        const parts = String(idToken).split('.');
        if (parts.length !== 3) throw new Error('Malformed JWT');
        const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
        const nowSec = Math.floor(Date.now() / 1000);
        if (payload.aud !== expectedProject) {
            throw new Error('Token project audience mismatch');
        }
        if (payload.iss !== `https://securetoken.google.com/${expectedProject}`) {
            throw new Error('Token issuer mismatch');
        }
        if (!payload.sub || typeof payload.sub !== 'string') {
            throw new Error('Token subject missing');
        }
        if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
            throw new Error('Token expired');
        }
        if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
            throw new Error('Token issued-at invalid');
        }
        if (typeof payload.auth_time !== 'number' || payload.auth_time > nowSec + 300) {
            throw new Error('Token auth_time invalid');
        }

        const resp = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken })
        });
        const data = await resp.json().catch(() => ({}));
        const user = data && Array.isArray(data.users) ? data.users[0] : null;
        if (!resp.ok || !user || !user.localId || user.localId !== payload.sub) {
            throw new Error(data?.error?.message || adminErr.message || 'Invalid Firebase ID token');
        }
        if (user.disabled === true) {
            throw new Error('User account is disabled');
        }
        return { uid: user.localId, email: user.email || '', email_verified: Boolean(user.emailVerified), name: user.displayName || '' };
    }
}

async function getUserDocRoleSafe(uid, idToken) {
    if (firebaseAdminInitialized) {
        const userSnap = await getFirestore().collection('users').doc(uid).get();
        return userSnap.exists ? userSnap.data() : null;
    }
    const projectId = process.env.FIREBASE_PROJECT_ID || 'skill-notes';
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/users/${encodeURIComponent(uid)}`;
    const resp = await fetch(url, {
        headers: { Authorization: `Bearer ${idToken}` }
    });
    if (!resp.ok) {
        throw new Error(`Firestore role lookup failed (${resp.status})`);
    }
    const doc = await resp.json().catch(() => null);
    const fields = doc && doc.fields ? doc.fields : null;
    if (!fields) return null;
    return {
        role: fields.role?.stringValue || '',
        email: fields.email?.stringValue || ''
    };
}

const DEFAULT_SUPER_ADMIN_EMAILS = ['tanishqagrawal1103@gmail.com', 'skilmatrix3@gmail.com'];

function getSuperAdminAllowlist() {
    const raw = process.env.SUPER_ADMIN_EMAILS;
    if (raw && raw.trim()) {
        return raw.split(',').map(e => e.trim().toLowerCase()).filter(Boolean);
    }
    return DEFAULT_SUPER_ADMIN_EMAILS;
}

async function requireAuthenticatedUser(req, res, next) {
    try {
        const authHeader = req.headers.authorization || '';
        if (!authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'Missing Bearer authorization token.' });
        }
        const idToken = authHeader.slice(7).trim();
        if (!idToken) {
            return res.status(401).json({ error: 'Missing Bearer authorization token.' });
        }
        const decoded = await verifyFirebaseIdTokenSafe(idToken, { checkRevoked: false });
        if (!decoded || !decoded.uid) {
            return res.status(401).json({ error: 'Invalid authentication token.' });
        }
        req.authUser = {
            uid: decoded.uid,
            email: decoded.email || '',
            name: decoded.name || '',
            phone: decoded.phone_number || ''
        };
        next();
    } catch (err) {
        return res.status(401).json({ error: 'Invalid or expired authorization token.' });
    }
}

async function requireAdminOrSuperAdmin(req, res, next) {
    try {
        if (!supabase) {
            return res.status(503).json({ error: 'Primary Supabase client is not configured.' });
        }
        const authHeader = req.headers.authorization || '';
        if (!authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'Missing Bearer authorization token.' });
        }
        const idToken = authHeader.slice(7).trim();
        if (!idToken) {
            return res.status(401).json({ error: 'Missing Bearer authorization token.' });
        }
        const decoded = await verifyFirebaseIdTokenSafe(idToken, { checkRevoked: firebaseAdminInitialized });
        const uid = decoded.uid;
        const verifiedEmail = (decoded.email_verified === true && typeof decoded.email === 'string')
            ? decoded.email.trim().toLowerCase()
            : '';
        const hasTokenAdminRole = decoded.role === 'superadmin' || decoded.role === 'admin' || decoded.superadmin === true;
        const isAllowlistedEmail = Boolean(verifiedEmail && getSuperAdminAllowlist().includes(verifiedEmail));

        let userData = null;
        let firestoreUnavailable = false;
        try {
            userData = await getUserDocRoleSafe(uid, idToken);
        } catch (roleErr) {
            const msg = String(roleErr && roleErr.message || '');
            if (roleErr?.code === 5 || msg.includes('NOT_FOUND') || msg.includes('(404)')) {
                firestoreUnavailable = true;
            } else if (!isAllowlistedEmail && !hasTokenAdminRole) {
                return res.status(503).json({ error: 'Authorization role verification unavailable.' });
            }
        }

        const role = String(userData && userData.role || '').toLowerCase();
        const isAuthorized = role === 'superadmin'
            || role === 'admin'
            || hasTokenAdminRole
            || (isAllowlistedEmail && (firestoreUnavailable || !userData || role === 'admin' || role === 'superadmin'));

        if (!isAuthorized) {
            return res.status(403).json({ error: 'Forbidden: Admin role required.' });
        }
        req.adminUser = { uid, email: decoded.email || (userData && userData.email) || '' };
        next();
    } catch (err) {
        console.error('requireAdminOrSuperAdmin error:', err.message);
        return res.status(401).json({ error: 'Invalid, revoked, or expired authorization token.' });
    }
}

async function requireSuperAdmin(req, res, next) {
    try {
        if (!supabase) {
            return res.status(503).json({ error: 'Primary Supabase client is not configured.' });
        }
        // Privileged Super Admin operations require Firebase Admin SDK for checkRevoked: true
        if (!firebaseAdminInitialized) {
            return res.status(503).json({ error: 'Server Firebase Admin credentials not configured; privileged operations fail closed.' });
        }
        const authHeader = req.headers.authorization || '';
        if (!authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'Missing Bearer authorization token.' });
        }
        const idToken = authHeader.slice(7).trim();
        if (!idToken) {
            return res.status(401).json({ error: 'Missing Bearer authorization token.' });
        }
        const decoded = await getAuth().verifyIdToken(idToken, true);
        const uid = decoded.uid; // UID from server-verified token only
        const verifiedEmail = (decoded.email_verified === true && typeof decoded.email === 'string')
            ? decoded.email.trim().toLowerCase()
            : '';
        const hasClaimSuperAdmin = decoded.role === 'superadmin' || decoded.superadmin === true;
        const isAllowlistedEmail = Boolean(verifiedEmail && getSuperAdminAllowlist().includes(verifiedEmail));

        let userData = null;
        let firestoreUnavailable = false;
        try {
            const userSnap = await getFirestore().collection('users').doc(uid).get();
            userData = userSnap.exists ? userSnap.data() : null;
        } catch (roleErr) {
            const isNotFound = roleErr && (roleErr.code === 5 || String(roleErr.message || '').includes('NOT_FOUND'));
            if (isNotFound) {
                // Project has no (default) Firestore database; fall back to verified claims/allowlist
                firestoreUnavailable = true;
            } else {
                console.error('requireSuperAdmin role lookup failed (fail-closed):', roleErr.message);
                return res.status(503).json({ error: 'Authorization role verification unavailable.' });
            }
        }

        const isFirestoreSuperAdmin = Boolean(userData && userData.role === 'superadmin');
        const isAuthorized = isFirestoreSuperAdmin
            || hasClaimSuperAdmin
            || ((firestoreUnavailable || !userData) && isAllowlistedEmail)
            || (userData && userData.role === 'admin' && isAllowlistedEmail);

        if (!isAuthorized) {
            return res.status(403).json({ error: 'Forbidden: Super Admin role required.' });
        }
        req.superAdmin = { uid, email: decoded.email || (userData && userData.email) || '' };
        next();
    } catch (err) {
        console.error('requireSuperAdmin error:', err.message);
        return res.status(401).json({ error: 'Invalid, revoked, or expired authorization token.' });
    }
}

// Shared helper: mandatory positive-integer expected_version for all PATCH routes
function parseRequiredExpectedVersion(req, res) {
    const v = req.body ? req.body.expected_version : undefined;
    if (!Number.isInteger(v) || v < 1) {
        res.status(400).json({
            error: 'expected_version (positive integer) is required for optimistic concurrency.'
        });
        return null;
    }
    return v;
}

// Shared helper: map transactional RPC status ('ok' | 'not_found' | 'conflict' | 'archived_parent')
function sendTransactionalRpcResponse(res, rpcData, entityKey, successStatus = 200) {
    if (!rpcData || !rpcData.status) {
        return res.status(500).json({ error: 'Invalid RPC response from transactional academic write.' });
    }
    if (rpcData.status === 'not_found') {
        return res.status(404).json({ error: rpcData.error || `${entityKey} not found.` });
    }
    if (rpcData.status === 'archived_parent') {
        return res.status(409).json({ error: rpcData.error || 'Parent stream is archived.' });
    }
    if (rpcData.status === 'has_dependencies') {
        return res.status(409).json({
            error: rpcData.error || `Cannot archive ${entityKey} while active dependencies exist.`,
            dependencies: rpcData.dependencies || {}
        });
    }
    if (rpcData.status === 'conflict') {
        return res.status(409).json({
            error: `Optimistic concurrency conflict: ${entityKey} was modified by another request.`,
            current_version: rpcData.current_version,
            hint: `Re-fetch the ${entityKey}, apply your change, and retry with the new version.`
        });
    }
    if (rpcData.status !== 'ok') {
        return res.status(400).json({ error: rpcData.error || 'Academic write failed.' });
    }
    return res.status(successStatus).json({
        success: true,
        [entityKey]: rpcData[entityKey],
        request_id: rpcData.request_id
    });
}

function getAcademicRequestId(req) {
    const hdr = req.headers['x-request-id'];
    if (typeof hdr === 'string' && hdr.trim()) return hdr.trim().slice(0, 64);
    if (req.body && typeof req.body.request_id === 'string' && req.body.request_id.trim()) {
        return req.body.request_id.trim().slice(0, 64);
    }
    return require('crypto').randomUUID();
}

// ---------------------------------------------------------------------------
// GET /api/academic/tree
//   Returns colleges -> streams -> branches (direct FK, no stream_branches).
//   NO silent global fallback. If a college has no streams, returns empty [].
// ---------------------------------------------------------------------------
app.get('/api/academic/tree', async (req, res) => {
    try {
        if (!supabase) return res.status(503).json({ error: 'Supabase not configured' });
        const collegeId = req.query.college_id ? String(req.query.college_id).trim() : null;
        const includeArchived = req.query.include_archived === 'true';

        let colQ = supabase.from('colleges').select('id, name, logo, status, is_active').order('name');
        let strQ = supabase.from('academic_streams').select('*').order('sort_order').order('name');
        // branches carry stream_id -- callers group by stream_id client-side (sorted A-Z by default)
        let brQ = supabase.from('academic_branches').select('*').order('name', { ascending: true });

        if (collegeId) {
            colQ = colQ.eq('id', collegeId);
            strQ = strQ.eq('college_id', collegeId);
            brQ = brQ.eq('college_id', collegeId);
        }
        if (!includeArchived) {
            strQ = strQ.eq('is_active', true);
            brQ = brQ.eq('is_active', true);
        }

        const [colRes, strRes, brRes] = await Promise.all([colQ, strQ, brQ]);
        if (colRes.error) throw colRes.error;
        if (strRes.error) throw strRes.error;
        if (brRes.error) throw brRes.error;

        const collegesData = (colRes.data || []).filter(c => {
            const status = String(c.status || 'active').toLowerCase();
            const isArchived = c.is_active === false || c.is_active === 0 || status === 'archived';
            return includeArchived ? true : !isArchived;
        });

        res.json({
            success: true,
            colleges: collegesData,
            streams: strRes.data || [],
            branches: brRes.data || []
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ---------------------------------------------------------------------------
// GET /api/academic/validate?college=...&stream=...&branch=...
// Verifies active college, stream, and branch status before accepting new
// note uploads, approvals, subject additions, or Co-Admin assignments.
// Legacy colleges with no normalized rows yet are allowed unless explicitly
// archived (status !== 'active' or is_active === false).
// ---------------------------------------------------------------------------
async function validateActiveAcademicContext(collegeRef, streamRef, branchRef) {
    if (!supabase) {
        const err = new Error('Supabase not configured');
        err.statusCode = 503;
        throw err;
    }
    const cRef = cleanText(collegeRef || '', 120);
    const sRef = cleanText(streamRef || '', 120);
    const bRef = cleanText(branchRef || '', 120);
    if (!cRef) return { valid: false, status: 400, reason: 'College is required.' };

    const { data: colRows, error: colErr } = await supabase
        .from('colleges')
        .select('id, name, status');
    if (colErr) throw colErr;

    const cLower = cRef.toLowerCase();
    const matchedCollege = (colRows || []).find(
        c => (c.id && c.id.toLowerCase() === cLower) || (c.name && c.name.toLowerCase() === cLower)
    );
    if (matchedCollege && matchedCollege.status && matchedCollege.status !== 'active') {
        return { valid: false, status: 409, reason: `College "${matchedCollege.name || matchedCollege.id}" is archived.` };
    }

    const collegeId = matchedCollege ? matchedCollege.id : cRef;
    const [strRes, brRes] = await Promise.all([
        supabase.from('academic_streams').select('id, college_id, stream_key, name, is_active').eq('college_id', collegeId),
        supabase.from('academic_branches').select('id, college_id, stream_id, branch_key, name, is_active').eq('college_id', collegeId)
    ]);
    if (strRes.error) throw strRes.error;
    if (brRes.error) throw brRes.error;

    const streams = strRes.data || [];
    const branches = brRes.data || [];

    let matchedStream = null;
    if (sRef && sRef.toLowerCase() !== 'unknown' && sRef.toLowerCase() !== 'general') {
        const sLower = sRef.toLowerCase();
        matchedStream = streams.find(
            s => s.id === sRef || (s.stream_key && s.stream_key.toLowerCase() === sLower) || (s.name && s.name.toLowerCase() === sLower)
        );
        if (matchedStream && matchedStream.is_active === false) {
            return { valid: false, status: 409, reason: `Stream "${matchedStream.name || matchedStream.stream_key}" is archived.` };
        }
        if (streams.length > 0 && !matchedStream) {
            return { valid: false, status: 400, reason: `Stream "${sRef}" does not exist for college "${collegeId}".` };
        }
    }

    let matchedBranch = null;
    if (bRef && bRef.toLowerCase() !== 'unknown') {
        const bLower = bRef.toLowerCase();
        const branchCandidates = branches.filter(
            b => b.id === bRef || (b.branch_key && b.branch_key.toLowerCase() === bLower) || (b.name && b.name.toLowerCase() === bLower)
        );
        matchedBranch = (matchedStream
            ? branchCandidates.find(b => b.stream_id === matchedStream.id)
            : null) || branchCandidates[0] || null;

        if (matchedBranch && matchedBranch.is_active === false) {
            return { valid: false, status: 409, reason: `Branch "${matchedBranch.name || matchedBranch.branch_key}" is archived.` };
        }
        if (matchedStream && matchedBranch && matchedBranch.stream_id !== matchedStream.id) {
            return { valid: false, status: 400, reason: `Branch "${matchedBranch.name}" does not belong to stream "${matchedStream.name}".` };
        }
        if (branches.length > 0 && !matchedBranch) {
            return { valid: false, status: 400, reason: `Branch "${bRef}" does not exist for college "${collegeId}".` };
        }
    }

    return {
        valid: true,
        status: 200,
        college: matchedCollege || null,
        stream: matchedStream || null,
        branch: matchedBranch || null
    };
}

app.get('/api/academic/validate', async (req, res) => {
    try {
        const result = await validateActiveAcademicContext(
            req.query.college || '',
            req.query.stream || '',
            req.query.branch || ''
        );
        if (!result.valid) {
            return res.status(result.status || 400).json({ success: false, valid: false, error: result.reason });
        }
        res.json({ success: true, valid: true, college: result.college, stream: result.stream, branch: result.branch });
    } catch (err) {
        res.status(err.statusCode || 500).json({ success: false, valid: false, error: err.message });
    }
});

// ---------------------------------------------------------------------------
// GET /api/academic/global-templates
// ---------------------------------------------------------------------------
app.get('/api/academic/global-templates', async (req, res) => {
    try {
        if (!supabase) return res.status(503).json({ error: 'Supabase not configured' });
        const [strRes, brRes] = await Promise.all([
            supabase.from('global_stream_templates').select('*').eq('is_active', true).order('sort_order').order('name'),
            supabase.from('global_branch_templates').select('*').eq('is_active', true).order('sort_order').order('name')
        ]);
        if (strRes.error) throw strRes.error;
        if (brRes.error) throw brRes.error;
        res.json({ success: true, streams: strRes.data || [], branches: brRes.data || [] });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});


// ---------------------------------------------------------------------------
// GET /api/academic/validate?college=...&stream=...&branch=...
// Verifies active college, stream, and branch status before accepting new
// note uploads, approvals, subject additions, or Co-Admin assignments.
// Legacy colleges with no normalized rows yet are allowed unless explicitly
// archived (status !== 'active' or is_active === false).
// ---------------------------------------------------------------------------
async function validateActiveAcademicContext(collegeRef, streamRef, branchRef) {
    if (!supabase) {
        const err = new Error('Supabase not configured');
        err.statusCode = 503;
        throw err;
    }
    const cRef = cleanText(collegeRef || '', 120);
    const sRef = cleanText(streamRef || '', 120);
    const bRef = cleanText(branchRef || '', 120);
    if (!cRef) return { valid: false, status: 400, reason: 'College is required.' };

    const { data: colRows, error: colErr } = await supabase
        .from('colleges')
        .select('id, name, status');
    if (colErr) throw colErr;

    const cLower = cRef.toLowerCase();
    const matchedCollege = (colRows || []).find(
        c => (c.id && c.id.toLowerCase() === cLower) || (c.name && c.name.toLowerCase() === cLower)
    );
    if (matchedCollege && matchedCollege.status && matchedCollege.status !== 'active') {
        return { valid: false, status: 409, reason: `College "${matchedCollege.name || matchedCollege.id}" is archived.` };
    }

    const collegeId = matchedCollege ? matchedCollege.id : cRef;
    const [strRes, brRes] = await Promise.all([
        supabase.from('academic_streams').select('id, college_id, stream_key, name, is_active').eq('college_id', collegeId),
        supabase.from('academic_branches').select('id, college_id, stream_id, branch_key, name, is_active').eq('college_id', collegeId)
    ]);
    if (strRes.error) throw strRes.error;
    if (brRes.error) throw brRes.error;

    const streams = strRes.data || [];
    const branches = brRes.data || [];

    let matchedStream = null;
    if (sRef && sRef.toLowerCase() !== 'unknown' && sRef.toLowerCase() !== 'general') {
        const sLower = sRef.toLowerCase();
        matchedStream = streams.find(
            s => s.id === sRef || (s.stream_key && s.stream_key.toLowerCase() === sLower) || (s.name && s.name.toLowerCase() === sLower)
        );
        if (matchedStream && matchedStream.is_active === false) {
            return { valid: false, status: 409, reason: `Stream "${matchedStream.name || matchedStream.stream_key}" is archived.` };
        }
        if (streams.length > 0 && !matchedStream) {
            return { valid: false, status: 400, reason: `Stream "${sRef}" does not exist for college "${collegeId}".` };
        }
    }

    let matchedBranch = null;
    if (bRef && bRef.toLowerCase() !== 'unknown') {
        const bLower = bRef.toLowerCase();
        const branchCandidates = branches.filter(
            b => b.id === bRef || (b.branch_key && b.branch_key.toLowerCase() === bLower) || (b.name && b.name.toLowerCase() === bLower)
        );
        matchedBranch = (matchedStream
            ? branchCandidates.find(b => b.stream_id === matchedStream.id)
            : null) || branchCandidates[0] || null;

        if (matchedBranch && matchedBranch.is_active === false) {
            return { valid: false, status: 409, reason: `Branch "${matchedBranch.name || matchedBranch.branch_key}" is archived.` };
        }
        if (matchedStream && matchedBranch && matchedBranch.stream_id !== matchedStream.id) {
            return { valid: false, status: 400, reason: `Branch "${matchedBranch.name}" does not belong to stream "${matchedStream.name}".` };
        }
        if (branches.length > 0 && !matchedBranch) {
            return { valid: false, status: 400, reason: `Branch "${bRef}" does not exist for college "${collegeId}".` };
        }
    }

    return {
        valid: true,
        status: 200,
        college: matchedCollege || null,
        stream: matchedStream || null,
        branch: matchedBranch || null
    };
}

app.get('/api/academic/validate', async (req, res) => {
    try {
        const result = await validateActiveAcademicContext(
            req.query.college || '',
            req.query.stream || '',
            req.query.branch || ''
        );
        if (!result.valid) {
            return res.status(result.status || 400).json({ success: false, valid: false, error: result.reason });
        }
        res.json({ success: true, valid: true, college: result.college, stream: result.stream, branch: result.branch });
    } catch (err) {
        res.status(err.statusCode || 500).json({ success: false, valid: false, error: err.message });
    }
});

// ---------------------------------------------------------------------------
// POST /api/academic/colleges  -- Canonical College upsert (transactional + audit)
// ---------------------------------------------------------------------------
app.post('/api/academic/colleges', academicRateLimit, requireSuperAdmin, async (req, res) => {
    try {
        const id = cleanText((req.body && req.body.id) || '', 40).toLowerCase();
        const name = cleanText((req.body && req.body.name) || '', 100);
        const logo = req.body && req.body.logo ? String(req.body.logo).trim() : null;

        if (!isValidSlug(id, 40)) return res.status(400).json({ error: 'Invalid college ID slug.' });
        if (!name) return res.status(400).json({ error: 'College name is required.' });
        if (!isValidLogo(logo)) return res.status(400).json({ error: 'Invalid logo URL or emoji.' });

        const { data: rpcData, error } = await supabase.rpc('academic_upsert_college_with_audit', {
            p_id: id,
            p_name: name,
            p_logo: logo,
            p_actor_uid: req.superAdmin.uid,
            p_actor_email: req.superAdmin.email || null,
            p_request_id: getAcademicRequestId(req)
        });
        if (error) throw error;

        if (firebaseAdminInitialized) {
            try {
                const fsPayload = { name, status: 'active' };
                if (logo) fsPayload.logo = logo;
                await getFirestore().collection('colleges').doc(id).set(fsPayload, { merge: true });
            } catch (fsErr) {
                console.warn('Firestore colleges mirror skipped:', fsErr.message);
            }
        }

        return sendTransactionalRpcResponse(res, rpcData, 'college', 200);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ---------------------------------------------------------------------------
// POST /api/academic/college-logo  -- Upload college logo to Supabase Storage
// ---------------------------------------------------------------------------
app.post('/api/academic/college-logo', academicRateLimit, requireSuperAdmin, async (req, res) => {
    try {
        const collegeId = cleanText((req.body && req.body.college_id) || '', 40).toLowerCase();
        const contentType = cleanText((req.body && req.body.contentType) || '', 60).toLowerCase();
        const rawBase64 = String((req.body && req.body.dataBase64) || '');

        if (!isValidSlug(collegeId, 40)) return res.status(400).json({ error: 'Invalid college_id.' });
        const allowedMime = {
            'image/png': 'png',
            'image/jpeg': 'jpg',
            'image/jpg': 'jpg',
            'image/webp': 'webp',
            'image/gif': 'gif'
        };
        const ext = allowedMime[contentType];
        if (!ext) return res.status(400).json({ error: 'Unsupported image type (use PNG, JPG, WEBP, or GIF).' });

        const cleanB64 = rawBase64.replace(/^data:image\/[a-z0-9+.-]+;base64,/i, '').trim();
        if (!cleanB64) return res.status(400).json({ error: 'Image payload is required.' });
        const buf = Buffer.from(cleanB64, 'base64');
        if (buf.length === 0 || buf.length > 5 * 1024 * 1024) {
            return res.status(400).json({ error: 'Logo image must be under 5 MB.' });
        }

        const storagePath = `logos/${collegeId}_${Date.now()}.${ext}`;
        const r2Client = new S3Client({
            region: 'auto',
            endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
            credentials: {
                accessKeyId: process.env.R2_ACCESS_KEY_ID,
                secretAccessKey: process.env.R2_SECRET_ACCESS_KEY
            }
        });
        await r2Client.send(new PutObjectCommand({
            Bucket: process.env.R2_BUCKET_NAME,
            Key: storagePath,
            Body: buf,
            ContentType: contentType
        }));
        const publicBase = (process.env.R2_PUBLIC_URL || '').replace(/\/+$/, '');
        const publicUrl = publicBase ? `${publicBase}/${storagePath}` : `https://api.skilmatrix.site/api/assets/${storagePath}`;
        return res.json({ success: true, url: publicUrl });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});


// ---------------------------------------------------------------------------
// GET /api/academic/validate?college=...&stream=...&branch=...
// Verifies active college, stream, and branch status before accepting new
// note uploads, approvals, subject additions, or Co-Admin assignments.
// Legacy colleges with no normalized rows yet are allowed unless explicitly
// archived (status !== 'active' or is_active === false).
// ---------------------------------------------------------------------------
async function validateActiveAcademicContext(collegeRef, streamRef, branchRef) {
    if (!supabase) {
        const err = new Error('Supabase not configured');
        err.statusCode = 503;
        throw err;
    }
    const cRef = cleanText(collegeRef || '', 120);
    const sRef = cleanText(streamRef || '', 120);
    const bRef = cleanText(branchRef || '', 120);
    if (!cRef) return { valid: false, status: 400, reason: 'College is required.' };

    const { data: colRows, error: colErr } = await supabase
        .from('colleges')
        .select('id, name, status');
    if (colErr) throw colErr;

    const cLower = cRef.toLowerCase();
    const matchedCollege = (colRows || []).find(
        c => (c.id && c.id.toLowerCase() === cLower) || (c.name && c.name.toLowerCase() === cLower)
    );
    if (matchedCollege && matchedCollege.status && matchedCollege.status !== 'active') {
        return { valid: false, status: 409, reason: `College "${matchedCollege.name || matchedCollege.id}" is archived.` };
    }

    const collegeId = matchedCollege ? matchedCollege.id : cRef;
    const [strRes, brRes] = await Promise.all([
        supabase.from('academic_streams').select('id, college_id, stream_key, name, is_active').eq('college_id', collegeId),
        supabase.from('academic_branches').select('id, college_id, stream_id, branch_key, name, is_active').eq('college_id', collegeId)
    ]);
    if (strRes.error) throw strRes.error;
    if (brRes.error) throw brRes.error;

    const streams = strRes.data || [];
    const branches = brRes.data || [];

    let matchedStream = null;
    if (sRef && sRef.toLowerCase() !== 'unknown' && sRef.toLowerCase() !== 'general') {
        const sLower = sRef.toLowerCase();
        matchedStream = streams.find(
            s => s.id === sRef || (s.stream_key && s.stream_key.toLowerCase() === sLower) || (s.name && s.name.toLowerCase() === sLower)
        );
        if (matchedStream && matchedStream.is_active === false) {
            return { valid: false, status: 409, reason: `Stream "${matchedStream.name || matchedStream.stream_key}" is archived.` };
        }
        if (streams.length > 0 && !matchedStream) {
            return { valid: false, status: 400, reason: `Stream "${sRef}" does not exist for college "${collegeId}".` };
        }
    }

    let matchedBranch = null;
    if (bRef && bRef.toLowerCase() !== 'unknown') {
        const bLower = bRef.toLowerCase();
        const branchCandidates = branches.filter(
            b => b.id === bRef || (b.branch_key && b.branch_key.toLowerCase() === bLower) || (b.name && b.name.toLowerCase() === bLower)
        );
        matchedBranch = (matchedStream
            ? branchCandidates.find(b => b.stream_id === matchedStream.id)
            : null) || branchCandidates[0] || null;

        if (matchedBranch && matchedBranch.is_active === false) {
            return { valid: false, status: 409, reason: `Branch "${matchedBranch.name || matchedBranch.branch_key}" is archived.` };
        }
        if (matchedStream && matchedBranch && matchedBranch.stream_id !== matchedStream.id) {
            return { valid: false, status: 400, reason: `Branch "${matchedBranch.name}" does not belong to stream "${matchedStream.name}".` };
        }
        if (branches.length > 0 && !matchedBranch) {
            return { valid: false, status: 400, reason: `Branch "${bRef}" does not exist for college "${collegeId}".` };
        }
    }

    return {
        valid: true,
        status: 200,
        college: matchedCollege || null,
        stream: matchedStream || null,
        branch: matchedBranch || null
    };
}

app.get('/api/academic/validate', async (req, res) => {
    try {
        const result = await validateActiveAcademicContext(
            req.query.college || '',
            req.query.stream || '',
            req.query.branch || ''
        );
        if (!result.valid) {
            return res.status(result.status || 400).json({ success: false, valid: false, error: result.reason });
        }
        res.json({ success: true, valid: true, college: result.college, stream: result.stream, branch: result.branch });
    } catch (err) {
        res.status(err.statusCode || 500).json({ success: false, valid: false, error: err.message });
    }
});

// ---------------------------------------------------------------------------
// POST /api/academic/streams  -- Create Stream for a College (transactional + audit)
// ---------------------------------------------------------------------------
app.post('/api/academic/streams', academicRateLimit, requireSuperAdmin, async (req, res) => {
    try {
        const college_id = cleanText((req.body && req.body.college_id) || '', 40).toLowerCase();
        const stream_key = cleanText((req.body && req.body.stream_key) || '', 40).toLowerCase();
        const name = cleanText((req.body && req.body.name) || '', 80);
        const icon = cleanText((req.body && req.body.icon) || '\u{1F393}', 12) || '\u{1F393}';
        const sort_order = Number.isInteger(req.body && req.body.sort_order) ? req.body.sort_order : 0;

        if (!isValidSlug(college_id, 40)) return res.status(400).json({ error: 'Invalid college_id.' });
        if (!isValidSlug(stream_key, 40)) return res.status(400).json({ error: 'Invalid stream_key slug (lowercase letters, numbers, hyphens).' });
        if (!name) return res.status(400).json({ error: 'Stream name is required.' });

        const { data: rpcData, error } = await supabase.rpc('academic_create_stream_with_audit', {
            p_college_id: college_id,
            p_stream_key: stream_key,
            p_name: name,
            p_icon: icon,
            p_sort_order: sort_order,
            p_actor_uid: req.superAdmin.uid,
            p_actor_email: req.superAdmin.email || null,
            p_request_id: getAcademicRequestId(req)
        });
        if (error) throw error;

        return sendTransactionalRpcResponse(res, rpcData, 'stream', 201);
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

// ---------------------------------------------------------------------------
// PATCH /api/academic/streams/:id  -- Update / Archive / Restore Stream
//   Mandatory expected_version for optimistic concurrency + transactional audit.
// ---------------------------------------------------------------------------
app.patch('/api/academic/streams/:id', academicRateLimit, requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const expectedVersion = parseRequiredExpectedVersion(req, res);
        if (expectedVersion === null) return;

        let pName = null;
        if (req.body && req.body.name !== undefined) {
            pName = cleanText(req.body.name, 80);
            if (!pName) return res.status(400).json({ error: 'Stream name cannot be empty.' });
        }
        const pIcon = (req.body && req.body.icon !== undefined) ? (cleanText(req.body.icon, 12) || '\u{1F393}') : null;
        const pIsActive = (req.body && typeof req.body.is_active === 'boolean') ? req.body.is_active : null;
        const pSortOrder = (req.body && Number.isInteger(req.body.sort_order)) ? req.body.sort_order : null;

        if (pIsActive === false) {
            const dep = await computeAcademicDependencies('stream', id);
            if (dep.status !== 200) return res.status(dep.status).json(dep.body);
            if (dep.body.total > 0) {
                return res.status(409).json({
                    error: 'Unsafe archival blocked: stream has active child branches, subjects, co-admins, or notes.',
                    dependencies: dep.body.dependencies
                });
            }
        }

        const { data: rpcData, error } = await supabase.rpc('academic_update_stream_with_audit', {
            p_id: id,
            p_expected_version: expectedVersion,
            p_name: pName,
            p_icon: pIcon,
            p_is_active: pIsActive,
            p_sort_order: pSortOrder,
            p_actor_uid: req.superAdmin.uid,
            p_actor_email: req.superAdmin.email || null,
            p_request_id: getAcademicRequestId(req)
        });
        if (error) throw error;

        return sendTransactionalRpcResponse(res, rpcData, 'stream', 200);
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

// ---------------------------------------------------------------------------
// POST /api/academic/branches  -- Create Branch under a Stream (transactional + audit)
//   college_id is derived from the stream inside the Postgres RPC.
// ---------------------------------------------------------------------------
app.post('/api/academic/branches', academicRateLimit, requireSuperAdmin, async (req, res) => {
    try {
        const stream_id = String((req.body && req.body.stream_id) || '').trim();
        const branch_key = cleanText((req.body && req.body.branch_key) || '', 40).toLowerCase();
        const name = cleanText((req.body && req.body.name) || '', 80);
        const icon = cleanText((req.body && req.body.icon) || '\u{1F4BB}', 12) || '\u{1F4BB}';
        const sort_order = Number.isInteger(req.body && req.body.sort_order) ? req.body.sort_order : 0;
        const rawSems = parseInt(req.body && req.body.total_semesters, 10);
        const total_semesters = Number.isInteger(rawSems) ? Math.min(12, Math.max(1, rawSems)) : 8;

        if (!stream_id) return res.status(400).json({ error: 'stream_id is required.' });
        if (!isValidSlug(branch_key, 40)) return res.status(400).json({ error: 'Invalid branch_key slug (lowercase letters, numbers, hyphens).' });
        if (!name) return res.status(400).json({ error: 'Branch name is required.' });

        const { data: rpcData, error } = await supabase.rpc('academic_create_branch_with_audit', {
            p_stream_id: stream_id,
            p_branch_key: branch_key,
            p_name: name,
            p_icon: icon,
            p_sort_order: sort_order,
            p_total_semesters: total_semesters,
            p_actor_uid: req.superAdmin.uid,
            p_actor_email: req.superAdmin.email || null,
            p_request_id: getAcademicRequestId(req)
        });
        if (error) throw error;

        return sendTransactionalRpcResponse(res, rpcData, 'branch', 201);
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

// ---------------------------------------------------------------------------
// PATCH /api/academic/branches/:id  -- Update / Archive / Restore Branch
//   Mandatory expected_version for optimistic concurrency + transactional audit.
// ---------------------------------------------------------------------------
app.patch('/api/academic/branches/:id', academicRateLimit, requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const expectedVersion = parseRequiredExpectedVersion(req, res);
        if (expectedVersion === null) return;

        let pName = null;
        if (req.body && req.body.name !== undefined) {
            pName = cleanText(req.body.name, 80);
            if (!pName) return res.status(400).json({ error: 'Branch name cannot be empty.' });
        }
        const pIcon = (req.body && req.body.icon !== undefined) ? (cleanText(req.body.icon, 12) || '\u{1F4BB}') : null;
        const pIsActive = (req.body && typeof req.body.is_active === 'boolean') ? req.body.is_active : null;
        const pSortOrder = (req.body && Number.isInteger(req.body.sort_order)) ? req.body.sort_order : null;
        let pTotalSemesters = null;
        if (req.body && req.body.total_semesters !== undefined && req.body.total_semesters !== null) {
            const parsedSems = parseInt(req.body.total_semesters, 10);
            if (!Number.isInteger(parsedSems) || parsedSems < 1 || parsedSems > 12) {
                return res.status(400).json({ error: 'total_semesters must be an integer between 1 and 12.' });
            }
            pTotalSemesters = parsedSems;
        }

        if (pIsActive === false) {
            const dep = await computeAcademicDependencies('branch', id);
            if (dep.status !== 200) return res.status(dep.status).json(dep.body);
            if (dep.body.total > 0) {
                return res.status(409).json({
                    error: 'Unsafe archival blocked: branch has linked subjects, co-admins, or notes.',
                    dependencies: dep.body.dependencies
                });
            }
        }

        const { data: rpcData, error } = await supabase.rpc('academic_update_branch_with_audit', {
            p_id: id,
            p_expected_version: expectedVersion,
            p_name: pName,
            p_icon: pIcon,
            p_is_active: pIsActive,
            p_sort_order: pSortOrder,
            p_total_semesters: pTotalSemesters,
            p_actor_uid: req.superAdmin.uid,
            p_actor_email: req.superAdmin.email || null,
            p_request_id: getAcademicRequestId(req)
        });
        if (error) throw error;

        return sendTransactionalRpcResponse(res, rpcData, 'branch', 200);
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

// ---------------------------------------------------------------------------
// Shared helper: computeAcademicDependencies(entityType, id)
//   Checks child branches, subjects (UUID + legacy text), co-admins, and
//   federated approved_notes / pending_notes across all configured DBs.
//   Fail-closed: returns status 503 if any federated DB is unreachable.
// ---------------------------------------------------------------------------
async function computeAcademicDependencies(entityType, id) {
    if (entityType !== 'stream' && entityType !== 'branch') {
        return { status: 400, body: { error: "entityType must be 'stream' or 'branch'." } };
    }

    let record;
    if (entityType === 'stream') {
        const { data, error } = await supabase.from('academic_streams').select('*').eq('id', id).single();
        if (error || !data) return { status: 404, body: { error: 'Stream not found.' } };
        record = data;
    } else {
        const { data, error } = await supabase.from('academic_branches').select('*').eq('id', id).single();
        if (error || !data) return { status: 404, body: { error: 'Branch not found.' } };
        record = data;
    }

    const college_id = record.college_id;
    const branch_key = entityType === 'branch' ? record.branch_key : null;
    const branch_name = entityType === 'branch' ? record.name : null;
    const stream_key = entityType === 'stream' ? record.stream_key : null;
    const counts = { subjects: 0, coAdmins: 0, approvedNotes: 0, pendingNotes: 0, childBranches: 0 };

    if (entityType === 'stream') {
        const { count: brCount } = await supabase
            .from('academic_branches').select('id', { count: 'exact', head: true }).eq('stream_id', id).eq('is_active', true);
        counts.childBranches = brCount || 0;
    }

    let subjQ = supabase.from('college_subjects')
        .select('id', { count: 'exact', head: true }).eq('college_id', college_id);
    if (branch_key) subjQ = subjQ.eq('branch_id', branch_key);
    else if (entityType === 'stream') subjQ = subjQ.eq('academic_stream_id', id);
    const subjRes = await subjQ;
    counts.subjects = subjRes.count || 0;

    if (branch_key) {
        const caRes = await supabase.from('co_admins')
            .select('id', { count: 'exact', head: true })
            .eq('college_id', college_id).eq('branch_id', branch_key);
        counts.coAdmins = caRes.count || 0;
    } else if (entityType === 'stream') {
        const caRes = await supabase.from('co_admins')
            .select('id', { count: 'exact', head: true })
            .eq('academic_stream_id', id);
        counts.coAdmins = caRes.count || 0;
    }

    for (const dbEntry of supabaseClients) {
        for (const tbl of ['approved_notes', 'pending_notes']) {
            let nQ = dbEntry.client.from(tbl)
                .select('id', { count: 'exact', head: true }).eq('college', college_id);
            if (stream_key) nQ = nQ.eq('stream', stream_key);
            if (branch_key) {
                const matchVals = branch_name && branch_name !== branch_key
                    ? [branch_key, branch_name] : [branch_key];
                nQ = nQ.in('branch', matchVals);
            }
            const nRes = await nQ;
            if (nRes.error) {
                return {
                    status: 503,
                    body: {
                        error: 'Federated DB "' + dbEntry.id + '" (' + tbl + ') unreachable -- cannot safely determine dependencies.',
                        db: dbEntry.id,
                        detail: nRes.error.message
                    }
                };
            }
            if (tbl === 'approved_notes') counts.approvedNotes += (nRes.count || 0);
            else counts.pendingNotes += (nRes.count || 0);
        }
    }

    const total = counts.subjects + counts.coAdmins + counts.approvedNotes + counts.pendingNotes + counts.childBranches;
    return {
        status: 200,
        body: { success: true, entity: record, dependencies: counts, total, canArchive: total === 0, canDelete: false }
    };
}

// ---------------------------------------------------------------------------
// GET /api/academic/dependencies/:entityType/:id  -- Read-only dependency check
// ---------------------------------------------------------------------------
app.get('/api/academic/dependencies/:entityType/:id', requireSuperAdmin, async (req, res) => {
    try {
        const { entityType, id } = req.params;
        const result = await computeAcademicDependencies(entityType, id);
        return res.status(result.status).json(result.body);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});


// ---------------------------------------------------------------------------
// GET /api/academic/validate?college=...&stream=...&branch=...
// Verifies active college, stream, and branch status before accepting new
// note uploads, approvals, subject additions, or Co-Admin assignments.
// Legacy colleges with no normalized rows yet are allowed unless explicitly
// archived (status !== 'active' or is_active === false).
// ---------------------------------------------------------------------------
async function validateActiveAcademicContext(collegeRef, streamRef, branchRef) {
    if (!supabase) {
        const err = new Error('Supabase not configured');
        err.statusCode = 503;
        throw err;
    }
    const cRef = cleanText(collegeRef || '', 120);
    const sRef = cleanText(streamRef || '', 120);
    const bRef = cleanText(branchRef || '', 120);
    if (!cRef) return { valid: false, status: 400, reason: 'College is required.' };

    const { data: colRows, error: colErr } = await supabase
        .from('colleges')
        .select('id, name, status');
    if (colErr) throw colErr;

    const cLower = cRef.toLowerCase();
    const matchedCollege = (colRows || []).find(
        c => (c.id && c.id.toLowerCase() === cLower) || (c.name && c.name.toLowerCase() === cLower)
    );
    if (matchedCollege && matchedCollege.status && matchedCollege.status !== 'active') {
        return { valid: false, status: 409, reason: `College "${matchedCollege.name || matchedCollege.id}" is archived.` };
    }

    const collegeId = matchedCollege ? matchedCollege.id : cRef;
    const [strRes, brRes] = await Promise.all([
        supabase.from('academic_streams').select('id, college_id, stream_key, name, is_active').eq('college_id', collegeId),
        supabase.from('academic_branches').select('id, college_id, stream_id, branch_key, name, is_active').eq('college_id', collegeId)
    ]);
    if (strRes.error) throw strRes.error;
    if (brRes.error) throw brRes.error;

    const streams = strRes.data || [];
    const branches = brRes.data || [];

    let matchedStream = null;
    if (sRef && sRef.toLowerCase() !== 'unknown' && sRef.toLowerCase() !== 'general') {
        const sLower = sRef.toLowerCase();
        matchedStream = streams.find(
            s => s.id === sRef || (s.stream_key && s.stream_key.toLowerCase() === sLower) || (s.name && s.name.toLowerCase() === sLower)
        );
        if (matchedStream && matchedStream.is_active === false) {
            return { valid: false, status: 409, reason: `Stream "${matchedStream.name || matchedStream.stream_key}" is archived.` };
        }
        if (streams.length > 0 && !matchedStream) {
            return { valid: false, status: 400, reason: `Stream "${sRef}" does not exist for college "${collegeId}".` };
        }
    }

    let matchedBranch = null;
    if (bRef && bRef.toLowerCase() !== 'unknown') {
        const bLower = bRef.toLowerCase();
        const branchCandidates = branches.filter(
            b => b.id === bRef || (b.branch_key && b.branch_key.toLowerCase() === bLower) || (b.name && b.name.toLowerCase() === bLower)
        );
        matchedBranch = (matchedStream
            ? branchCandidates.find(b => b.stream_id === matchedStream.id)
            : null) || branchCandidates[0] || null;

        if (matchedBranch && matchedBranch.is_active === false) {
            return { valid: false, status: 409, reason: `Branch "${matchedBranch.name || matchedBranch.branch_key}" is archived.` };
        }
        if (matchedStream && matchedBranch && matchedBranch.stream_id !== matchedStream.id) {
            return { valid: false, status: 400, reason: `Branch "${matchedBranch.name}" does not belong to stream "${matchedStream.name}".` };
        }
        if (branches.length > 0 && !matchedBranch) {
            return { valid: false, status: 400, reason: `Branch "${bRef}" does not exist for college "${collegeId}".` };
        }
    }

    return {
        valid: true,
        status: 200,
        college: matchedCollege || null,
        stream: matchedStream || null,
        branch: matchedBranch || null
    };
}

app.get('/api/academic/validate', async (req, res) => {
    try {
        const result = await validateActiveAcademicContext(
            req.query.college || '',
            req.query.stream || '',
            req.query.branch || ''
        );
        if (!result.valid) {
            return res.status(result.status || 400).json({ success: false, valid: false, error: result.reason });
        }
        res.json({ success: true, valid: true, college: result.college, stream: result.stream, branch: result.branch });
    } catch (err) {
        res.status(err.statusCode || 500).json({ success: false, valid: false, error: err.message });
    }
});

// ---------------------------------------------------------------------------
// Global Template CRUD -- Super Admin only, archive-only, transactional + audit
// ---------------------------------------------------------------------------
app.post('/api/academic/global-templates/streams', academicRateLimit, requireSuperAdmin, async (req, res) => {
    try {
        const stream_key = cleanText((req.body && req.body.stream_key) || '', 40).toLowerCase();
        const name = cleanText((req.body && req.body.name) || '', 80);
        const icon = cleanText((req.body && req.body.icon) || '\u{1F393}', 12) || '\u{1F393}';
        const sort_order = Number.isInteger(req.body && req.body.sort_order) ? req.body.sort_order : 0;

        if (!isValidSlug(stream_key, 40)) return res.status(400).json({ error: 'Invalid stream_key slug.' });
        if (!name) return res.status(400).json({ error: 'Stream template name is required.' });

        const { data: rpcData, error } = await supabase.rpc('academic_create_global_stream_template_with_audit', {
            p_stream_key: stream_key,
            p_name: name,
            p_icon: icon,
            p_sort_order: sort_order,
            p_actor_uid: req.superAdmin.uid,
            p_actor_email: req.superAdmin.email || null,
            p_request_id: getAcademicRequestId(req)
        });
        if (error) throw error;

        return sendTransactionalRpcResponse(res, rpcData, 'template', 201);
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

app.patch('/api/academic/global-templates/streams/:id', academicRateLimit, requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const expectedVersion = parseRequiredExpectedVersion(req, res);
        if (expectedVersion === null) return;

        let pName = null;
        if (req.body && req.body.name !== undefined) {
            pName = cleanText(req.body.name, 80);
            if (!pName) return res.status(400).json({ error: 'Name cannot be empty.' });
        }
        const pIcon = (req.body && req.body.icon !== undefined) ? (cleanText(req.body.icon, 12) || '\u{1F393}') : null;
        const pIsActive = (req.body && typeof req.body.is_active === 'boolean') ? req.body.is_active : null;
        const pSortOrder = (req.body && Number.isInteger(req.body.sort_order)) ? req.body.sort_order : null;

        const { data: rpcData, error } = await supabase.rpc('academic_update_global_stream_template_with_audit', {
            p_id: id,
            p_expected_version: expectedVersion,
            p_name: pName,
            p_icon: pIcon,
            p_is_active: pIsActive,
            p_sort_order: pSortOrder,
            p_actor_uid: req.superAdmin.uid,
            p_actor_email: req.superAdmin.email || null,
            p_request_id: getAcademicRequestId(req)
        });
        if (error) throw error;

        return sendTransactionalRpcResponse(res, rpcData, 'template', 200);
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

app.post('/api/academic/global-templates/branches', academicRateLimit, requireSuperAdmin, async (req, res) => {
    try {
        const stream_template_id = String((req.body && req.body.stream_template_id) || '').trim();
        const branch_key = cleanText((req.body && req.body.branch_key) || '', 40).toLowerCase();
        const name = cleanText((req.body && req.body.name) || '', 80);
        const icon = cleanText((req.body && req.body.icon) || '\u{1F4BB}', 12) || '\u{1F4BB}';
        const sort_order = Number.isInteger(req.body && req.body.sort_order) ? req.body.sort_order : 0;

        if (!stream_template_id) return res.status(400).json({ error: 'stream_template_id is required.' });
        if (!isValidSlug(branch_key, 40)) return res.status(400).json({ error: 'Invalid branch_key slug.' });
        if (!name) return res.status(400).json({ error: 'Branch template name is required.' });

        const { data: rpcData, error } = await supabase.rpc('academic_create_global_branch_template_with_audit', {
            p_stream_template_id: stream_template_id,
            p_branch_key: branch_key,
            p_name: name,
            p_icon: icon,
            p_sort_order: sort_order,
            p_actor_uid: req.superAdmin.uid,
            p_actor_email: req.superAdmin.email || null,
            p_request_id: getAcademicRequestId(req)
        });
        if (error) throw error;

        return sendTransactionalRpcResponse(res, rpcData, 'template', 201);
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

app.patch('/api/academic/global-templates/branches/:id', academicRateLimit, requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const expectedVersion = parseRequiredExpectedVersion(req, res);
        if (expectedVersion === null) return;

        let pName = null;
        if (req.body && req.body.name !== undefined) {
            pName = cleanText(req.body.name, 80);
            if (!pName) return res.status(400).json({ error: 'Name cannot be empty.' });
        }
        const pIcon = (req.body && req.body.icon !== undefined) ? (cleanText(req.body.icon, 12) || '\u{1F4BB}') : null;
        const pIsActive = (req.body && typeof req.body.is_active === 'boolean') ? req.body.is_active : null;
        const pSortOrder = (req.body && Number.isInteger(req.body.sort_order)) ? req.body.sort_order : null;

        const { data: rpcData, error } = await supabase.rpc('academic_update_global_branch_template_with_audit', {
            p_id: id,
            p_expected_version: expectedVersion,
            p_name: pName,
            p_icon: pIcon,
            p_is_active: pIsActive,
            p_sort_order: pSortOrder,
            p_actor_uid: req.superAdmin.uid,
            p_actor_email: req.superAdmin.email || null,
            p_request_id: getAcademicRequestId(req)
        });
        if (error) throw error;

        return sendTransactionalRpcResponse(res, rpcData, 'template', 200);
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

const DEFAULT_GLOBAL_BLUEPRINTS = [
    {
        stream_key: 'btech',
        name: 'B.Tech',
        icon: '🎓',
        sort_order: 1,
        branches: [
            { branch_key: 'cse', name: 'Computer Science', icon: '💻', sort_order: 1 },
            { branch_key: 'csbs', name: 'Computer Science & Business Systems', icon: '💼', sort_order: 2 },
            { branch_key: 'ece', name: 'Electronics', icon: '⚡', sort_order: 3 },
            { branch_key: 'ee', name: 'Electrical Engineering', icon: '🔌', sort_order: 4 },
            { branch_key: 'me', name: 'Mechanical', icon: '⚙️', sort_order: 5 },
            { branch_key: 'aiml', name: 'AI & Machine Learning', icon: '🧠', sort_order: 6 },
            { branch_key: 'advanced-ai-ibm', name: 'ADVANCED AI-IBM', icon: '🤖', sort_order: 7 }
        ]
    },
    {
        stream_key: 'mtech',
        name: 'M.Tech',
        icon: '🔬',
        sort_order: 2,
        branches: [
            { branch_key: 'cse', name: 'Computer Science', icon: '💻', sort_order: 1 },
            { branch_key: 'vlsi', name: 'VLSI Design', icon: '🔌', sort_order: 2 }
        ]
    },
    {
        stream_key: 'mba',
        name: 'MBA',
        icon: '📊',
        sort_order: 3,
        branches: [
            { branch_key: 'finance', name: 'Finance', icon: '💰', sort_order: 1 },
            { branch_key: 'marketing', name: 'Marketing', icon: '📣', sort_order: 2 }
        ]
    }
];

async function ensureDefaultGlobalTemplatesSeeded(actorUid, actorEmail, requestId) {
    const { data: existing, error: checkErr } = await supabase
        .from('global_stream_templates')
        .select('id')
        .limit(1);
    if (checkErr || (Array.isArray(existing) && existing.length > 0)) return;

    for (const bp of DEFAULT_GLOBAL_BLUEPRINTS) {
        const { data: sRes, error: sErr } = await supabase.rpc('academic_create_global_stream_template_with_audit', {
            p_stream_key: bp.stream_key,
            p_name: bp.name,
            p_icon: bp.icon,
            p_sort_order: bp.sort_order,
            p_actor_uid: actorUid,
            p_actor_email: actorEmail || null,
            p_request_id: requestId
        });
        if (sErr) throw sErr;
        const streamTemplateId = sRes && sRes.template && sRes.template.id;
        if (!streamTemplateId) continue;

        for (const br of bp.branches) {
            const { error: bErr } = await supabase.rpc('academic_create_global_branch_template_with_audit', {
                p_stream_template_id: streamTemplateId,
                p_branch_key: br.branch_key,
                p_name: br.name,
                p_icon: br.icon,
                p_sort_order: br.sort_order,
                p_actor_uid: actorUid,
                p_actor_email: actorEmail || null,
                p_request_id: requestId
            });
            if (bErr) throw bErr;
        }
    }
}

// ---------------------------------------------------------------------------
// POST /api/academic/copy-global-template
//   Delegates to Postgres RPC copy_global_templates_to_college().
//   The RPC is SECURITY DEFINER, holds a row-level lock, and enforces the
//   copy-once guard atomically -- no JS-level race conditions.
// ---------------------------------------------------------------------------
app.post('/api/academic/copy-global-template', academicRateLimit, requireSuperAdmin, async (req, res) => {
    try {
        const college_id = cleanText((req.body && req.body.college_id) || '', 40).toLowerCase();
        if (!isValidSlug(college_id, 40)) return res.status(400).json({ error: 'Invalid college_id.' });

        await ensureDefaultGlobalTemplatesSeeded(
            req.superAdmin.uid,
            req.superAdmin.email || null,
            getAcademicRequestId(req)
        );

        const { data: rpcResult, error: rpcErr } = await supabase.rpc(
            'copy_global_templates_to_college',
            { p_college_id: college_id, p_actor_uid: req.superAdmin.uid }
        );
        if (rpcErr) {
            if (rpcErr.message && rpcErr.message.includes('already has')) {
                return res.status(409).json({ error: rpcErr.message });
            }
            throw rpcErr;
        }
        res.json(rpcResult);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});


// ---------------------------------------------------------------------------
// GET /api/academic/validate?college=...&stream=...&branch=...
// Verifies active college, stream, and branch status before accepting new
// note uploads, approvals, subject additions, or Co-Admin assignments.
// Legacy colleges with no normalized rows yet are allowed unless explicitly
// archived (status !== 'active' or is_active === false).
// ---------------------------------------------------------------------------
async function validateActiveAcademicContext(collegeRef, streamRef, branchRef) {
    if (!supabase) {
        const err = new Error('Supabase not configured');
        err.statusCode = 503;
        throw err;
    }
    const cRef = cleanText(collegeRef || '', 120);
    const sRef = cleanText(streamRef || '', 120);
    const bRef = cleanText(branchRef || '', 120);
    if (!cRef) return { valid: false, status: 400, reason: 'College is required.' };

    const { data: colRows, error: colErr } = await supabase
        .from('colleges')
        .select('id, name, status');
    if (colErr) throw colErr;

    const cLower = cRef.toLowerCase();
    const matchedCollege = (colRows || []).find(
        c => (c.id && c.id.toLowerCase() === cLower) || (c.name && c.name.toLowerCase() === cLower)
    );
    if (matchedCollege && matchedCollege.status && matchedCollege.status !== 'active') {
        return { valid: false, status: 409, reason: `College "${matchedCollege.name || matchedCollege.id}" is archived.` };
    }

    const collegeId = matchedCollege ? matchedCollege.id : cRef;
    const [strRes, brRes] = await Promise.all([
        supabase.from('academic_streams').select('id, college_id, stream_key, name, is_active').eq('college_id', collegeId),
        supabase.from('academic_branches').select('id, college_id, stream_id, branch_key, name, is_active').eq('college_id', collegeId)
    ]);
    if (strRes.error) throw strRes.error;
    if (brRes.error) throw brRes.error;

    const streams = strRes.data || [];
    const branches = brRes.data || [];

    let matchedStream = null;
    if (sRef && sRef.toLowerCase() !== 'unknown' && sRef.toLowerCase() !== 'general') {
        const sLower = sRef.toLowerCase();
        matchedStream = streams.find(
            s => s.id === sRef || (s.stream_key && s.stream_key.toLowerCase() === sLower) || (s.name && s.name.toLowerCase() === sLower)
        );
        if (matchedStream && matchedStream.is_active === false) {
            return { valid: false, status: 409, reason: `Stream "${matchedStream.name || matchedStream.stream_key}" is archived.` };
        }
        if (streams.length > 0 && !matchedStream) {
            return { valid: false, status: 400, reason: `Stream "${sRef}" does not exist for college "${collegeId}".` };
        }
    }

    let matchedBranch = null;
    if (bRef && bRef.toLowerCase() !== 'unknown') {
        const bLower = bRef.toLowerCase();
        const branchCandidates = branches.filter(
            b => b.id === bRef || (b.branch_key && b.branch_key.toLowerCase() === bLower) || (b.name && b.name.toLowerCase() === bLower)
        );
        matchedBranch = (matchedStream
            ? branchCandidates.find(b => b.stream_id === matchedStream.id)
            : null) || branchCandidates[0] || null;

        if (matchedBranch && matchedBranch.is_active === false) {
            return { valid: false, status: 409, reason: `Branch "${matchedBranch.name || matchedBranch.branch_key}" is archived.` };
        }
        if (matchedStream && matchedBranch && matchedBranch.stream_id !== matchedStream.id) {
            return { valid: false, status: 400, reason: `Branch "${matchedBranch.name}" does not belong to stream "${matchedStream.name}".` };
        }
        if (branches.length > 0 && !matchedBranch) {
            return { valid: false, status: 400, reason: `Branch "${bRef}" does not exist for college "${collegeId}".` };
        }
    }

    return {
        valid: true,
        status: 200,
        college: matchedCollege || null,
        stream: matchedStream || null,
        branch: matchedBranch || null
    };
}

app.get('/api/academic/validate', async (req, res) => {
    try {
        const result = await validateActiveAcademicContext(
            req.query.college || '',
            req.query.stream || '',
            req.query.branch || ''
        );
        if (!result.valid) {
            return res.status(result.status || 400).json({ success: false, valid: false, error: result.reason });
        }
        res.json({ success: true, valid: true, college: result.college, stream: result.stream, branch: result.branch });
    } catch (err) {
        res.status(err.statusCode || 500).json({ success: false, valid: false, error: err.message });
    }
});

// ---------------------------------------------------------------------------
// REMOVED in Phase 7:
//   DELETE /api/academic/branches/:id  -> use PATCH { is_active: false }
//   DELETE /api/academic/streams/:id   -> use PATCH { is_active: false }
//   PUT    /api/academic/stream-branches -> replaced by direct stream_id FK
// Archive via: PATCH /api/academic/streams/:id  { "is_active": false }
//              PATCH /api/academic/branches/:id  { "is_active": false }
// ---------------------------------------------------------------------------


// ---------------------------------------------------------------------------
// POST /api/users/track-activity -- Server-controlled XP & download stats
//   Clients cannot write xp/downloads directly to Firestore (blocked by rules).
//   Enforces:
//     1. Fast IP pre-filter (academicRateLimit)
//     2. Atomic, persistent, cross-instance Firestore-transaction per-UID rate
//        limit (15 awards / 60s) and (uid, type, noteId) 60s deduplication
//     3. Preserves existing public_profiles/{uid} avatar/photo/collegeId
// ---------------------------------------------------------------------------
const ACTIVITY_MAX_PER_MIN = 15;
const ACTIVITY_DEDUP_MS = 60 * 1000;

app.post('/api/users/track-activity', academicRateLimit, async (req, res) => {
    try {
        if (!firebaseAdminInitialized) {
            return res.status(503).json({ error: 'Firebase Admin not configured.' });
        }
        const authHeader = req.headers.authorization || '';
        if (!authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'Missing Bearer authorization token.' });
        }
        const idToken = authHeader.slice(7).trim();
        const decoded = await getAuth().verifyIdToken(idToken);
        const uid = decoded.uid;

        const type = req.body && req.body.type;
        if (type !== 'download' && type !== 'view') {
            return res.status(400).json({ error: "type must be 'download' or 'view'." });
        }
        const noteId = req.body && req.body.noteId ? String(req.body.noteId).trim() : null;
        if (noteId && !/^[a-zA-Z0-9_.:-]{1,128}$/.test(noteId)) {
            return res.status(400).json({ error: 'Invalid noteId.' });
        }

        const xpDelta = type === 'download' ? 5 : 1;
        const db = getFirestore();
        const userRef = db.collection('users').doc(uid);
        const pubRef = db.collection('public_profiles').doc(uid);
        const dedupRef = noteId
            ? userRef.collection('activity_dedup').doc(`${type}_${noteId}`)
            : null;
        const now = Date.now();

        const result = await db.runTransaction(async (tx) => {
            const [userSnap, pubSnap, dedupSnap] = await Promise.all([
                tx.get(userRef),
                tx.get(pubRef),
                dedupRef ? tx.get(dedupRef) : Promise.resolve(null)
            ]);

            // 1. Atomic cross-instance deduplication check
            if (dedupSnap && dedupSnap.exists) {
                const lastTs = Number(dedupSnap.data()?.ts || 0);
                if (now - lastTs < ACTIVITY_DEDUP_MS) {
                    return { deduplicated: true, xp_awarded: 0 };
                }
            }

            // 2. Atomic cross-instance per-UID rate limit check
            const cur = userSnap.exists ? userSnap.data() : {};
            const win = cur.activityWindow || {};
            const winStart = Number(win.windowStart || 0);
            const inSameWindow = (now - winStart) < 60 * 1000;
            const nextWinCount = inSameWindow ? (Number(win.count || 0) + 1) : 1;
            const nextWinStart = inSameWindow ? winStart : now;
            if (nextWinCount > ACTIVITY_MAX_PER_MIN) {
                const rateErr = new Error('Activity rate limit exceeded. Please slow down.');
                rateErr.statusCode = 429;
                throw rateErr;
            }

            const curPub = pubSnap.exists ? pubSnap.data() : {};
            const nextXp = (Number(cur.xp) || 0) + xpDelta;
            const nextDownloads = (Number(cur.downloads) || 0) + (type === 'download' ? 1 : 0);
            const nextViewsAct = (Number(cur.views_activity) || 0) + (type === 'view' ? 1 : 0);
            const nowIso = new Date(now).toISOString();

            const userUpdates = {
                xp: nextXp,
                activityWindow: { windowStart: nextWinStart, count: nextWinCount },
                updatedAt: nowIso
            };
            if (type === 'download') userUpdates.downloads = nextDownloads;
            if (type === 'view') userUpdates.views_activity = nextViewsAct;

            tx.set(userRef, userUpdates, { merge: true });
            if (dedupRef) {
                tx.set(dedupRef, {
                    ts: now,
                    type,
                    noteId,
                    expiresAt: new Date(now + 24 * 60 * 60 * 1000)
                });
            }

            // Approved public fields only; preserve existing avatar/photo/collegeId
            const safeAvatar = cur.avatar || cur.photo || curPub.avatar || null;
            const safePhoto = cur.photo || cur.avatar || curPub.photo || null;
            const pubPayload = {
                name: cur.name || curPub.name || decoded.name || 'Student',
                xp: nextXp,
                updatedAt: nowIso
            };
            if (safeAvatar) pubPayload.avatar = safeAvatar;
            if (safePhoto) pubPayload.photo = safePhoto;
            if (cur.collegeId || curPub.collegeId) pubPayload.collegeId = cur.collegeId || curPub.collegeId;

            tx.set(pubRef, pubPayload, { merge: true });

            return { xp: nextXp, downloads: nextDownloads, views_activity: nextViewsAct, xp_awarded: xpDelta };
        });

        // Opportunistic bounded cleanup of expired activity_dedup docs (non-fatal)
        if (!result.deduplicated) {
            try {
                const expiredSnap = await userRef.collection('activity_dedup')
                    .where('ts', '<', now - ACTIVITY_DEDUP_MS)
                    .limit(10)
                    .get();
                if (expiredSnap && !expiredSnap.empty) {
                    const batch = db.batch();
                    expiredSnap.docs.forEach(d => batch.delete(d.ref));
                    await batch.commit();
                }
            } catch (_) { /* non-fatal lazy cleanup */ }
        }

        res.json({ success: true, ...result });
    } catch (err) {
        if (err && err.statusCode === 429) {
            return res.status(429).json({ error: err.message });
        }
        console.error('track-activity error:', err.message);
        res.status(401).json({ error: 'Invalid authorization token or activity update failed.' });
    }
});

// Serve Static Files (The Frontend)
app.use(express.static(path.join(__dirname, '../'), { extensions: ['html'] }));

// Clean URLs and WhatsApp/Social Preview Proxies for College, Branch, and Subject deep-links
app.get([
    '/:college', '/:college/',
    '/:college/:branch', '/:college/:branch/',
    '/:college/:branch/:subject', '/:college/:branch/:subject/',
    '/api/share-clean/*', '/share-clean/*'
], serveDynamicDashboard);

// Save generated paper to local cache
app.post('/api/save-paper', (req, res) => {
    try {
        const { subjectId, subjectName, examType, content } = req.body;
        const data = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));

        // Add new paper
        console.log(`📝 Saving paper to cache: ${subjectName} (${examType})`);
        data.push({
            id: Date.now(),
            subjectId,
            subjectName,
            examType,
            content,
            createdAt: new Date().toISOString()
        });

        // Keep only last 100 papers or so to avoid huge files
        if (data.length > 200) data.shift();

        fs.writeFileSync(CACHE_FILE, JSON.stringify(data, null, 2));
        res.json({ success: true, message: "Paper saved to local cache" });
    } catch (e) {
        console.error("Save Cache Error:", e);
        res.status(500).json({ error: "Failed to save to local cache" });
    }
});

// Get random paper from local cache (Fallback)
app.get('/api/get-random-paper', (req, res) => {
    try {
        const { subjectId, examType } = req.query;
        const data = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));

        const matches = data.filter(p => p.subjectId === subjectId && p.examType === examType);

        if (matches.length === 0) {
            return res.status(404).json({ error: "No cached papers found for this subject/type" });
        }

        const randomPaper = matches[Math.floor(Math.random() * matches.length)];
        res.json({ success: true, paper: randomPaper.content });
    } catch (e) {
        res.status(500).json({ error: "Failed to read local cache" });
    }
});




// Wildcard 404 Handler - Serves our Ultra Premium Personalized 404 Page
app.use((req, res) => {
    res.status(404).sendFile(path.join(__dirname, '../404.html'));
});

if (require.main === module) {
    app.listen(port, () => {
        console.log(`\n🚀 AI Server running at http://localhost:${port}`);
        console.log(`📂 Local Cache active at data/cached_papers.json`);
    });
}

module.exports = app;
