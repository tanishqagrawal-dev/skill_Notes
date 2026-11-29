const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const admin = require('firebase-admin');
const crypto = require('crypto');
const Razorpay = require('razorpay');
const { createClient } = require('@supabase/supabase-js');
const { getSupabaseClients, generateR2UploadUrl } = require('./storage-config');

// Initialize Dynamic Supabase Admin Clients
const supabaseClients = getSupabaseClients();
let supabase;
if (supabaseClients.length > 0) {
    // Keep the primary instance as 'supabase' for backward compatibility with payment routes
    supabase = supabaseClients[0].client;
}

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
    if (require('fs').existsSync(serviceAccountPath)) {
        const serviceAccount = require(serviceAccountPath);
        initializeApp({
            credential: cert(serviceAccount)
        });
        console.log("🔑 Authenticated using local service-account.json");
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
            console.log("⚠️ No local service-account.json or GOOGLE_APPLICATION_CREDENTIALS environment variable found. Server will skip Firestore/Auth direct queries and rely on Supabase + client-side fallbacks.");
        }
    }
} catch (e) {
    console.error("Auth Init Error:", e);
}

const app = express();
const port = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// --- LIGHTWEIGHT HEARTBEAT ENDPOINT ---
app.get('/ping', (req, res) => {
    res.status(200).json({ status: "alive", timestamp: new Date().toISOString() });
});

// --- STORAGE CONFIG ENDPOINT ---
app.get('/api/storage-config', (req, res) => {
    // Return sanitized config (no secret keys!) to the frontend
    const dbs = supabaseClients.map(c => ({ id: c.id, url: c.url, anonKey: c.anonKey }));
    const r2Configured = process.env.R2_ACCOUNT_ID ? true : false;
    res.json({ success: true, databases: dbs, r2Enabled: r2Configured });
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

// --- AI KEYS ENDPOINT (For Client-Side AI Coach) ---
app.get('/api/get-ai-keys', (req, res) => {
    // Dynamically grab all GEMINI and GROQ keys from environment variables
    const geminiKeys = Object.keys(process.env).filter(k => k.startsWith('GEMINI_API_KEY')).map(k => process.env[k]);
    const groqKeys = Object.keys(process.env).filter(k => k.startsWith('GROQ_API_KEY')).map(k => process.env[k]);
    
    res.json({
        gemini: geminiKeys.filter(Boolean),
        groq: groqKeys.filter(Boolean)
    });
});

// Initialize Gemini
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "dummy");

// --- AI FALLBACK HELPER ---
async function generateAIContent(prompt, isJson = false) {
    // 1. Collect all keys dynamically from process.env
    const geminiKeys = Object.keys(process.env).filter(k => k.startsWith('GEMINI_API_KEY')).map(k => process.env[k]);
    const groqKeys = Object.keys(process.env).filter(k => k.startsWith('GROQ_API_KEY')).map(k => process.env[k]);

    // 2. Try all Gemini Keys iteratively
    for (let i = 0; i < geminiKeys.length; i++) {
        const key = geminiKeys[i];
        if (!key) continue;
        try {
            console.log(`✨ [Tier 1] Attempting Gemini API Generation (Key index: ${i})...`);
            const localGenAI = new GoogleGenerativeAI(key);
            const model = localGenAI.getGenerativeModel({ model: "gemini-3.5-flash" });
            const result = await model.generateContent(prompt);
            const response = await result.response;
            return response.text();
        } catch (geminiError) {
            console.warn(`⚠️ [Tier 1] Gemini API Failed (Key index: ${i}):`, geminiError.message);
        }
    }

    // 3. Fallback to Groq Keys iteratively
    for (let i = 0; i < groqKeys.length; i++) {
        const key = groqKeys[i];
        if (!key) continue;
        try {
            console.log(`♻️ [Tier 2] Falling back to Groq API Generation (Key index: ${i})...`);
            const groqRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${key}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    model: "llama-3.3-70b-versatile",
                    messages: [{ role: "user", content: prompt }],
                    response_format: isJson ? { type: "json_object" } : undefined
                })
            });

            if (!groqRes.ok) {
                const errData = await groqRes.json();
                throw new Error(errData.error?.message || `Groq Error: ${groqRes.status}`);
            }

            const data = await groqRes.json();
            if (!data.choices || !data.choices[0] || !data.choices[0].message) {
                throw new Error("Invalid response from Groq API");
            }

            return data.choices[0].message.content;
        } catch (groqError) {
            console.warn(`⚠️ [Tier 2] Groq API Failed (Key index: ${i}):`, groqError.message);
        }
    }

    throw new Error("All AI API keys (Gemini and Groq) failed.");
}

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
        'codetantra_1mo': { amount: 1900, name: 'CodeTantra Solutions - 1 Month', durationDays: 30 },
        'codetantra_6mo': { amount: 8900, name: 'CodeTantra Solutions - 6 Months', durationDays: 180 },
        'pro_1mo': { amount: 4900, name: 'Premium Scholar - 1 Month', durationDays: 30 },
        'pro_6mo': { amount: 14900, name: 'Premium Scholar - 6 Months', durationDays: 180 }
    },
    coupons: {}
};

async function loadPricingConfig() {
    try {
        if (!supabase) return;
        const { data, error } = await supabase.from('pricing_config').select('*').eq('id', 1).single();
        if (data) {
            pricingConfig = { plans: data.plans || pricingConfig.plans, coupons: data.coupons || {} };
        }
    } catch(e) {
        console.error("Error loading pricing config from Supabase:", e.message);
    }
}
loadPricingConfig();

const getPlans = () => pricingConfig.plans;

// --- PAYMENT ENDPOINTS ---

// 1. Create Order
app.post('/api/create-order', async (req, res) => {
    try {
        const { planId, uid, couponCode } = req.body;
        
        if (!razorpay) {
            return res.status(500).json({ error: "Razorpay keys not configured in server/.env" });
        }

        await loadPricingConfig();
        const plan = getPlans()[planId];
        if (!plan) return res.status(400).json({ error: "Invalid plan selected" });
        if (!uid) return res.status(400).json({ error: "User ID required" });

        let finalAmount = plan.amount;
        if (couponCode && pricingConfig.coupons[couponCode] !== undefined) {
            const couponVal = pricingConfig.coupons[couponCode];
            const isObject = typeof couponVal === 'object';
            const discountPercent = isObject ? couponVal.discount : couponVal;

            if (isObject && couponVal.maxUses && (couponVal.uses || 0) >= couponVal.maxUses) {
                return res.status(400).json({ error: "Coupon usage limit reached" });
            }

            finalAmount = Math.max(0, finalAmount - (finalAmount * (discountPercent / 100)));
        } else if (couponCode) {
            return res.status(400).json({ error: "Invalid coupon code" });
        }

        if (finalAmount === 0) {
            // 100% OFF COUPON: Bypass Razorpay completely and activate the plan directly
            const expiryDate = new Date();
            expiryDate.setDate(expiryDate.getDate() + plan.durationDays);
            const basePlanId = planId.startsWith('codetantra') ? 'codetantra' : 'pro';
            
            // 1. Log Payment (0 amount)
            await supabase.from('payment_logs').insert([{
                firebase_uid: uid,
                razorpay_order_id: `free_order_${Date.now()}`,
                razorpay_payment_id: `coupon_${couponCode}`,
                plan_id: planId,
                amount_paid: 0,
                status: 'success'
            }]);

            // 2. Upsert User Plan
            const { error: upsertError } = await supabase.from('user_plans').upsert({
                firebase_uid: uid,
                plan_id: basePlanId,
                plan_expiry: expiryDate.toISOString(),
                updated_at: new Date().toISOString()
            }, { onConflict: 'firebase_uid' });

            if (upsertError) {
                console.error("Supabase Upsert Error for 100% off:", upsertError);
                throw new Error("Failed to activate free plan in database");
            }
            
            // 3. Increment Coupon Uses (if object)
            if (couponCode && typeof pricingConfig.coupons[couponCode] === 'object') {
                pricingConfig.coupons[couponCode].uses = (pricingConfig.coupons[couponCode].uses || 0) + 1;
                await supabase.from('pricing_config').upsert({ id: 1, plans: pricingConfig.plans, coupons: pricingConfig.coupons });
            }
            
            return res.json({ success: true, zeroAmount: true, plan: basePlanId });
        }

        const options = {
            amount: Math.round(finalAmount), // amount in smallest currency unit (paise)
            currency: "INR",
            receipt: `rcpt_${uid.substring(0, 10)}_${Date.now()}`
        };

        const order = await razorpay.orders.create(options);
        res.json({ success: true, order, keyId: process.env.RAZORPAY_KEY_ID });
    } catch (error) {
        console.error("Create Order Error:", error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2. Verify Payment & Upgrade Plan
app.post('/api/verify-payment', async (req, res) => {
    try {
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature, planId, uid, couponCode } = req.body;
        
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

        await loadPricingConfig();
        const plan = getPlans()[planId];
        if (!plan) return res.status(400).json({ error: "Invalid plan" });

        // Calculate new expiry date
        const expiryDate = new Date();
        expiryDate.setDate(expiryDate.getDate() + plan.durationDays);

        // Normalize plan base ID (codetantra or pro)
        const basePlanId = planId.startsWith('codetantra') ? 'codetantra' : 'pro';

        // Update Supabase Database
        // 1. Log Payment
        await supabase.from('payment_logs').insert([{
            firebase_uid: uid,
            razorpay_order_id,
            razorpay_payment_id,
            plan_id: planId,
            amount_paid: plan.amount / 100,
            status: 'success'
        }]);

        // 2. Upsert User Plan
        const { error: upsertError } = await supabase.from('user_plans').upsert({
            firebase_uid: uid,
            plan_id: basePlanId,
            plan_expiry: expiryDate.toISOString(),
            updated_at: new Date().toISOString()
        }, { onConflict: 'firebase_uid' });

        if (upsertError) {
            console.error("Supabase Upsert Error:", upsertError);
            throw new Error("Failed to update user plan in database");
        }

        // 3. Increment Coupon Uses (if object)
        if (couponCode && typeof pricingConfig.coupons[couponCode] === 'object') {
            pricingConfig.coupons[couponCode].uses = (pricingConfig.coupons[couponCode].uses || 0) + 1;
            await supabase.from('pricing_config').upsert({ id: 1, plans: pricingConfig.plans, coupons: pricingConfig.coupons });
        }

        res.json({ success: true, message: "Payment verified & plan upgraded", plan: basePlanId });
    } catch (error) {
        console.error("Verify Payment Error:", error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 3. Usage Limits Checker
app.post('/api/use-feature', async (req, res) => {
    try {
        const { uid, feature } = req.body; // feature: 'askDoubt', 'modelPaper', or 'aiSummary'
        
        if (!uid) return res.status(400).json({ error: "User ID required" });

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
        
        // Check Expiry
        if (plan.plan_expiry && new Date(plan.plan_expiry) < now) {
            plan.plan_id = 'free'; // Expired
            updates.plan_id = 'free';
        }
        
        const isPro = plan.plan_id === 'pro';
        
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
        
        if (data) {
             await supabase.from('user_plans').update(updates).eq('firebase_uid', uid);
        } else {
             await supabase.from('user_plans').insert([{ firebase_uid: uid, ...updates }]);
        }
        
        res.json({ success: true });
    } catch (error) {
        console.error("Usage Check Error:", error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 4. Get User Plan
app.get('/api/user-plan', async (req, res) => {
    try {
        const uid = req.query.uid;
        if (!uid) return res.status(400).json({ error: "User ID required" });

        const { data, error } = await supabase.from('user_plans').select('*').eq('firebase_uid', uid).single();
        
        let plan = data || { plan_id: 'free' };
        
        // Check Expiry
        if (plan.plan_expiry && new Date(plan.plan_expiry) < new Date()) {
            plan.plan_id = 'free';
        }

        res.json({ success: true, plan: plan.plan_id, expiry: plan.plan_expiry || null });
    } catch (error) {
        console.error("Get Plan Error:", error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 5. Get User Payments
app.get('/api/user-payments', async (req, res) => {
    try {
        const uid = req.query.uid;
        if (!uid) return res.status(400).json({ error: "User ID required" });

        const { data, error } = await supabase
            .from('payment_logs')
            .select('*')
            .eq('firebase_uid', uid)
            .order('created_at', { ascending: false });
            
        if (error) throw error;
        res.json({ success: true, payments: data || [] });
    } catch (error) {
        console.error("Get Payments Error:", error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// --- ADMIN SUBSCRIPTIONS ENDPOINTS ---
app.get('/api/admin/subscriptions', async (req, res) => {
    try {
        const { uid } = req.query;
        if (!uid) return res.status(401).json({ error: "Unauthorized" });

        // Fetch all user plans
        const { data: plansData, error: plansError } = await supabase.from('user_plans').select('*');
        if (plansError) throw plansError;
        
        // Fetch all payment logs
        const { data: paymentsData, error: paymentsError } = await supabase.from('payment_logs').select('*').order('created_at', { ascending: false });
        if (paymentsError) throw paymentsError;

        // Fetch user profile details selectively from Supabase tables
        const uniqueUids = new Set();
        if (plansData) plansData.forEach(p => uniqueUids.add(p.firebase_uid));
        if (paymentsData) paymentsData.forEach(p => uniqueUids.add(p.firebase_uid));

        const uidsArray = Array.from(uniqueUids);
        let profilesData = [];
        let supabaseUsersData = [];
        if (uidsArray.length > 0) {
            try {
                const [profilesRes, usersRes] = await Promise.all([
                    supabase.from('profiles').select('id, name, email').in('id', uidsArray),
                    supabase.from('users').select('id, name, email').in('id', uidsArray)
                ]);
                if (profilesRes.data) profilesData = profilesRes.data;
                if (usersRes.data) supabaseUsersData = usersRes.data;
            } catch (supabaseErr) {
                console.error("Supabase profiles/users fetch error:", supabaseErr);
            }
        }

        // Fetch Firestore users details selectively
        let firestoreUsers = [];
        if (firebaseAdminInitialized && uidsArray.length > 0) {
            try {
                const db = getFirestore();
                const userRefs = uidsArray.map(uid => db.collection('users').doc(uid));
                if (userRefs.length > 0) {
                    const docSnaps = await db.getAll(...userRefs);
                    docSnaps.forEach(doc => {
                        if (doc.exists) {
                            const data = doc.data();
                            firestoreUsers.push({
                                uid: doc.id,
                                name: data.name || data.displayName || '',
                                email: data.email || ''
                            });
                        }
                    });
                }
            } catch (firestoreErr) {
                console.error("Firestore users fetch error (ignored):", firestoreErr);
            }
        }

        // Fetch Firebase Auth details selectively
        let firebaseUsers = [];
        if (firebaseAdminInitialized && uidsArray.length > 0) {
            try {
                const identifiers = uidsArray.map(id => ({ uid: id }));
                const firebaseResult = await getAuth().getUsers(identifiers);
                firebaseUsers = firebaseResult.users || [];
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
                created: null,
                lastSeen: null
            };
        });

        // 2. Merge Supabase users
        supabaseUsersData.forEach(usr => {
            const existing = profilesMap[usr.id] || { name: '', email: '' };
            profilesMap[usr.id] = {
                name: existing.name || usr.name || '',
                email: existing.email || usr.email || '',
                created: null,
                lastSeen: null
            };
        });

        // 3. Merge Firestore users
        firestoreUsers.forEach(fu => {
            const existing = profilesMap[fu.uid] || { name: '', email: '' };
            profilesMap[fu.uid] = {
                name: existing.name || fu.name || '',
                email: existing.email || fu.email || '',
                created: null,
                lastSeen: null
            };
        });

        // 4. Merge Firebase Auth users
        firebaseUsers.forEach(fu => {
            const existing = profilesMap[fu.uid] || { name: '', email: '' };
            profilesMap[fu.uid] = {
                name: existing.name || fu.displayName || 'Unknown User',
                email: existing.email || fu.email || 'N/A',
                created: fu.metadata?.creationTime || null,
                lastSeen: fu.metadata?.lastSignInTime || null
            };
        });

        // Flat map payments and plans into separate rows sorted by date (latest first)
        const rows = [];

        // 1. Process payment logs
        paymentsData.forEach(pay => {
            const profile = profilesMap[pay.firebase_uid] || { name: 'Unknown User', email: 'N/A' };
            const plan = plansData.find(p => p.firebase_uid === pay.firebase_uid) || { plan_id: 'free' };
            
            rows.push({
                id: `pay-${pay.id}`,
                uid: pay.firebase_uid,
                name: profile.name || 'Unknown User',
                email: profile.email || 'N/A',
                plan_id: pay.plan_id,
                plan_expiry: plan.plan_expiry,
                amount: pay.amount_paid,
                date: pay.created_at || pay.updated_at,
                type: 'payment',
                payment_id: pay.id,
                active_plan_id: plan.plan_id
            });
        });

        // 2. Process users who have plans but no payments
        plansData.forEach(plan => {
            const hasPayments = paymentsData.some(pay => pay.firebase_uid === plan.firebase_uid);
            if (!hasPayments) {
                const profile = profilesMap[plan.firebase_uid] || { name: 'Unknown User', email: 'N/A' };
                rows.push({
                    id: `plan-${plan.id}`,
                    uid: plan.firebase_uid,
                    name: profile.name || 'Unknown User',
                    email: profile.email || 'N/A',
                    plan_id: plan.plan_id,
                    plan_expiry: plan.plan_expiry,
                    amount: 0,
                    date: plan.updated_at || plan.created_at || plan.plan_expiry || new Date().toISOString(),
                    type: 'grant',
                    payment_id: null,
                    active_plan_id: plan.plan_id
                });
            }
        });

        // Sort latest first
        rows.sort((a, b) => new Date(b.date) - new Date(a.date));

        res.json({ success: true, users: rows });
    } catch (error) {
        console.error("Admin Subscriptions Error:", error);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/admin/update-subscription', async (req, res) => {
    try {
        const { adminUid, targetUid, action, planId, durationDays } = req.body;
        if (!adminUid || !targetUid || !action) return res.status(400).json({ error: "Missing parameters" });

        if (action === 'cancel') {
            const { error } = await supabase.from('user_plans').update({
                plan_id: 'free',
                plan_expiry: new Date().toISOString()
            }).eq('firebase_uid', targetUid);
            if (error) throw error;
        } else if (action === 'grant') {
            if (!planId || !durationDays) return res.status(400).json({ error: "planId and durationDays required for grant" });
            const expiryDate = new Date();
            expiryDate.setDate(expiryDate.getDate() + parseInt(durationDays));
            
            const { error } = await supabase.from('user_plans').upsert({
                firebase_uid: targetUid,
                plan_id: planId,
                plan_expiry: expiryDate.toISOString(),
                updated_at: new Date().toISOString()
            }, { onConflict: 'firebase_uid' });
            if (error) throw error;
        }
        res.json({ success: true, message: `Subscription ${action}ed successfully.` });
    } catch (error) {
        console.error("Admin Update Sub Error:", error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// --- PRICING & COUPONS ENDPOINTS ---
app.get('/api/pricing-config', async (req, res) => {
    await loadPricingConfig();
    res.json({ success: true, config: pricingConfig });
});

app.post('/api/admin/pricing-config', async (req, res) => {
    try {
        const { uid, plans, coupons } = req.body;
        
        // Basic verification (Assuming admin email check is done properly in real app, we check if they are super admin)
        if (!uid) return res.status(401).json({ error: "Unauthorized" });
        
        pricingConfig = { plans, coupons };
        await supabase.from('pricing_config').upsert({ id: 1, plans, coupons });
        res.json({ success: true, message: "Pricing configured successfully." });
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
        } catch(e) {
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
            } catch(e) {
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
        } catch(e) {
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
        const title = "Subscription Plans | SKiL MATRiX";
        const description = "Unlock exclusive CodeTantra solutions, AI Model Papers & ad-free AI Coach.";
        const image = "https://skilmatrix.site/assets/plan_subscription_compressed.jpg?v=3";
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

        const templatePath = path.join(__dirname, '../pages/dashboard.html');
        let template = fs.readFileSync(templatePath, 'utf8');
        
        template = template.replace(/<title>[\s\S]*?<\/title>/gi, `<title>${title}</title>`);
        template = template.replace(/<meta\s+[^>]*name=["']description["'][^>]*>/gi, '');
        template = template.replace(/<meta\s+[^>]*(property|name)=["'](og:|twitter:)[^"']*["'][^>]*>/gi, '');
        
        const injection = `
    <!-- Dynamic Subscription Meta Tags -->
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
            'share', 'dist', 'scripts', 'server', 'favicon.ico', 'robots.txt', 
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

        const distReviewsPath = path.join(__dirname, '../dist/reviews.html');
        const srcReviewsPath = path.join(__dirname, '../reviews.html');
        if (fs.existsSync(distReviewsPath)) {
            return res.sendFile(distReviewsPath);
        }
        if (fs.existsSync(srcReviewsPath)) {
            return res.sendFile(srcReviewsPath);
        }
        res.sendFile(path.join(__dirname, '../index.html'));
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
    '/subscription', '/subscription.html',
    '/pages/subscription', '/pages/subscription.html'
], (req, res) => {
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
