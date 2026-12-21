// AI Client Service (100% Server-Only AI — zero keys or models on client)

window.aiConversationHistory = []; // Stores the chat context

const _getAiApiBases = () => {
    const h = window.location.hostname;
    return (h === 'localhost' || h === '127.0.0.1')
        ? ['http://localhost:3000', 'https://skil-matrix-server.onrender.com']
        : ['https://skil-matrix-server.onrender.com'];
};

const _postAiWithFallback = async (path, payload, timeoutMs = 25000) => {
    let lastErr = null;
    for (const base of _getAiApiBases()) {
        try {
            const res = await fetch(`${base}${path}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
                signal: AbortSignal.timeout(timeoutMs)
            });
            return res;
        } catch (err) {
            lastErr = err;
        }
    }
    throw lastErr || new Error('Network error');
};

const _getAiUser = () => {
    try {
        return (window.firebaseServices?.auth?.currentUser)
            || (window.auth && window.auth.currentUser)
            || window.currentUser
            || JSON.parse(localStorage.getItem('auth_user_full') || localStorage.getItem('guest_session') || '{}');
    } catch (_) {
        return {};
    }
};

const _isAiAdmin = (user) => {
    const ADMIN_EMAILS = ['tanishqagrawal1103@gmail.com', 'skilmatrix3@gmail.com'];
    return !!(user && (user.role === 'admin' || user.isAdmin || (user.email && ADMIN_EMAILS.includes(user.email.toLowerCase()))));
};

const _saveAiOutputToD1 = async (uid, type, subject, content) => {
    try {
        const sb = window.skilDb || window.supabase || (await import('./db-client.js?v=1.0').then(m => m.dbClient).catch(() => null));
        if (sb && uid) {
            await sb.from('ai_outputs').insert([{
                id: `ai_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                user_uid: String(uid),
                type: String(type || 'ai_output'),
                subject: String(subject || 'General'),
                content: typeof content === 'string' ? content : JSON.stringify(content)
            }]);
        }
    } catch (_) {}
};

window.aiClient = {
    isServerAvailable: async () => {
        return true;
    },

    askDoubt: async (question) => {
        if (typeof gtag === 'function') {
            gtag('event', 'ai_doubt_asked', {
                question_length: (question || '').length
            });
        }

        // Add user message to history
        window.aiConversationHistory.push({ role: "user", text: question });

        let aiReply = "I couldn't generate a response.";

        const lowerQ = question.toLowerCase().trim();
        let predefinedAnswer = null;

        if (lowerQ === "hi" || lowerQ === "hii" || lowerQ.includes("hello") || lowerQ === "hey" || lowerQ.includes("good morning") || lowerQ.includes("good evening") || lowerQ.includes("good afternoon")) {
            predefinedAnswer = "Hello there! I'm your SKiL Matrix AI Coach PRO. How can I assist you with your engineering studies today?";
        } else if (lowerQ.includes("who are you") || lowerQ.includes("what are you doing") || lowerQ.includes("what are you")) {
            predefinedAnswer = "I am SKiL Matrix AI Coach PRO, an advanced engineering mentor. I'm currently standing by to help you clear your doubts and understand complex concepts.";
        } else if (lowerQ.includes("how are you")) {
            predefinedAnswer = "I'm functioning perfectly and ready to help you learn! What topic are we tackling today?";
        } else if (lowerQ.includes("what can you do") || lowerQ.includes("help") || lowerQ.includes("your capabilities")) {
            predefinedAnswer = "I can help you understand engineering concepts, explain complex algorithms, generate study plans, and provide model past-year question (PYQ) papers. Just ask me a question!";
        } else if (lowerQ.includes("thank you") || lowerQ.includes("thanks") || lowerQ === "ty") {
            predefinedAnswer = "You're very welcome! If you have any more questions, feel free to ask. Happy learning!";
        } else if (lowerQ.includes("who created you") || lowerQ.includes("who made you") || lowerQ.includes("your creator") || lowerQ.includes("who is your developer") || lowerQ.includes("who programmed you")) {
            predefinedAnswer = "I was developed and programmed by **Tanishq Agrawal** to serve as an intelligent, responsive engineering mentor and study companion for the SKiL Matrix platform.";
        } else if (lowerQ.includes("are you a robot") || lowerQ.includes("are you human") || lowerQ.includes("are you an ai")) {
            predefinedAnswer = "I am an AI, specifically designed by the **SKiL Matrix Team** to act as a 24/7 personal engineering mentor!";
        } else if (lowerQ.includes("skil matrix") || lowerQ.includes("what is skil matrix") || lowerQ.includes("about skil matrix")) {
            predefinedAnswer = "**SKiL Matrix** is an advanced educational platform designed by the **SKiL Matrix Team** to streamline your academic journey. It features comprehensive notes sharing, an intelligent AI Coaching system, attendance tracking, and competitive coding arenas to help students excel in engineering!";
        } else if (lowerQ.includes("founder of skil matrix") || lowerQ.includes("founders of skil matrix") || lowerQ.includes("who are the founders") || lowerQ.includes("who is the founder")) {
            predefinedAnswer = "The founders of the SKiL Matrix platform are **Tanishq Agrawal**, **Yash Jain**, and **Anoop Verma**.";
        } else if (lowerQ.includes("bye") || lowerQ.includes("goodbye") || lowerQ.includes("see you")) {
            predefinedAnswer = "Goodbye! Keep up the great work with your studies, and I'll be here whenever you need me.";
        } else if (lowerQ.includes("joke") || lowerQ.includes("funny")) {
            predefinedAnswer = "Why do programmers prefer dark mode?\n\nBecause light attracts bugs! 🐛😄\nNow, how can I help you with your studies?";
        }

        if (predefinedAnswer) {
            window.aiConversationHistory.push({ role: "model", text: predefinedAnswer });
            if (window.aiConversationHistory.length > 20) {
                window.aiConversationHistory = window.aiConversationHistory.slice(-20);
            }
            return predefinedAnswer;
        }


        try {
            const user = _getAiUser();
            const isAdmin = _isAiAdmin(user);

            // Admins bypass usage limits completely
            if (!isAdmin && user && (user.uid || user.id)) {
                const uid = user.uid || user.id;
                try {
                    const limitRes = await _postAiWithFallback('/api/use-feature', { uid, feature: 'askDoubt' }, 10000);
                    if (!limitRes.ok) {
                        const errorData = await limitRes.json().catch(() => ({}));
                        if (errorData.error && errorData.error.toLowerCase().includes('limit')) {
                            throw new Error(errorData.error);
                        }
                    }
                } catch (limitErr) {
                    if (limitErr.message && limitErr.message.toLowerCase().includes('limit')) throw limitErr;
                    console.warn("Backend feature limiter bypassed:", limitErr.message);
                }
            }

            // Route AI Coach strictly through server-only dual-model endpoint (zero keys/models on client)
            const candidateBases = _getAiApiBases();

            let safeMessages = [];
            for (const msg of window.aiConversationHistory.slice(-8)) {
                const r = msg.role === "user" ? "user" : "assistant";
                if (safeMessages.length === 0) {
                    if (r === "user") safeMessages.push({ role: "user", content: msg.text });
                } else if (safeMessages[safeMessages.length - 1].role !== r) {
                    safeMessages.push({ role: r, content: msg.text });
                }
            }
            if (safeMessages.length === 0 || safeMessages[safeMessages.length - 1].role !== "user") {
                safeMessages.push({ role: "user", content: question });
            }

            const systemPrompt = "You are SKiL Coach Pro, an expert engineering mentor. Always give structured, well-formatted answers using markdown. Use **bold** for key terms and headings. Use bullet points or numbered lists to explain concepts point-by-point. Answer ONLY the current question — do NOT add code, programs, or implementations unless the user explicitly asks for code. Use a table ONLY for comparisons (e.g. 'difference between X and Y'). Avoid unnecessary filler. For math, use LaTeX wrapped in $ or $$.";

            let success = false;
            for (const base of candidateBases) {
                try {
                    const res = await fetch(`${base}/api/ai/chat`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            message: question,
                            messages: safeMessages,
                            systemInstruction: systemPrompt
                        }),
                        signal: AbortSignal.timeout(25000)
                    });
                    if (res.ok) {
                        const data = await res.json();
                        const replyTxt = String(data?.reply || '').trim();
                        if (data && data.success && replyTxt && (replyTxt.length >= 16 || question.trim().length <= 6)) {
                            aiReply = data.reply;
                            success = true;
                            break;
                        }
                    }
                } catch (_) {}
            }

            if (!success) {
                throw new Error("AI service is temporarily busy. Please try again shortly.");
            }

            // Save AI response to history
            window.aiConversationHistory.push({ role: "model", text: aiReply });
            if (window.aiConversationHistory.length > 20) {
                window.aiConversationHistory = window.aiConversationHistory.slice(-20);
            }
            return aiReply;

        } catch (error) {
            console.error("AI Client Request Failed:", error);
            window.aiConversationHistory.pop(); // Remove the user message
            if (error.message && (error.message.includes("limit") || error.message.includes("login") || error.message.includes("PRO") || error.message.includes("Scholar"))) {
                return `⚠️ ${error.message}`;
            }
            return "Our AI servers are currently experiencing unusually high traffic. Please try asking your question again in a few moments!";
        }
    },

    generateModelPaper: async (data) => {
        try {
            const user = _getAiUser();
            const uid = user?.uid || user?.id;
            if (!uid) throw new Error("Please login to use AI features.");

            // Check and consume credit via backend (admins bypass)
            if (!_isAiAdmin(user)) {
                const limitRes = await _postAiWithFallback('/api/use-feature', { uid, feature: 'modelPaper' }, 10000);
                if (!limitRes.ok) {
                    const errorData = await limitRes.json().catch(() => ({}));
                    throw new Error(errorData.error || "You have reached your limit for Model Papers.");
                }
            }

            const prompt = `Create a structured university Model Question Paper for "${data.subject}" based on:\nSyllabus: ${data.syllabus || "Standard University Syllabus"}\nPYQs: ${data.pyqs || "Standard exam pattern"}\nFormat clearly with Section A, Section B, Section C, marks distribution, and exam-grade questions.`;
            const aiRes = await _postAiWithFallback('/api/ai/generate-raw', { prompt, isJson: false }, 35000);
            const aiData = await aiRes.json().catch(() => ({}));
            if (!aiRes.ok || !aiData.success || !aiData.content) {
                throw new Error(aiData.error || "AI generation failed.");
            }
            const paperContent = aiData.content;

            await _saveAiOutputToD1(uid, "model_paper", data.subject, paperContent);

            const { db, collection, addDoc } = window.firebaseServices || {};
            if (db && collection && addDoc) {
                addDoc(collection(db, "ai_outputs"), {
                    type: "model_paper",
                    userId: uid,
                    subject: data.subject,
                    content: paperContent,
                    createdAt: new Date()
                }).catch(() => {});
            }

            return { success: true, content: paperContent };
        } catch (error) {
            console.error("AI Model Paper Error:", error);
            throw new Error(error.message || "AI generation failed.");
        }
    },

    generateStudyPlan: async (data) => {
        try {
            const user = _getAiUser();
            const uid = user?.uid || user?.id;
            if (!uid) throw new Error("Please login to use AI features.");

            // AI Study Plan is FREE and UNLIMITED
            const prompt = `Create a practical day-by-day exam study strategy for "${data.subject}".\nDays Left: ${data.daysLeft || 7}\nWeak Topics: ${data.weakTopics || "Not specified"}\nUse clean markdown headings, bullet points, daily milestones, and revision blocks.`;
            const aiRes = await _postAiWithFallback('/api/ai/chat', {
                message: prompt,
                systemInstruction: "You are an expert academic exam strategist. Produce a clear, actionable day-by-day study plan in clean markdown.",
                maxTokens: 1400
            }, 30000);
            const aiData = await aiRes.json().catch(() => ({}));
            if (!aiRes.ok || !aiData.success || !aiData.reply) {
                throw new Error(aiData.error || "Study plan generation failed.");
            }
            const strategyContent = aiData.reply;

            await _saveAiOutputToD1(uid, "exam_strategy", data.subject, strategyContent);

            const { db, collection, addDoc } = window.firebaseServices || {};
            if (db && collection && addDoc) {
                addDoc(collection(db, "ai_outputs"), {
                    type: "exam_strategy",
                    userId: uid,
                    subject: data.subject,
                    content: strategyContent,
                    createdAt: new Date()
                }).catch(() => {});
            }

            return strategyContent;
        } catch (error) {
            console.error("AI Planner Error:", error);
            throw new Error("Our servers are currently experiencing high traffic. Please try again in a few minutes.");
        }
    }
};
