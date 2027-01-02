import { codingProblems } from './data/coding-problems.js';
window.caCodingProblems = codingProblems;

// ── Coding Arena Cloudflare D1 Client (0% Supabase) ──────────────────────────
window.CA_CLOUDFLARE_API = window.CA_CLOUDFLARE_API || 'https://arena-api.skilmatrix.site';
async function caCloudFetch(path, options = {}) {
    const base = (window.CA_CLOUDFLARE_API || 'https://arena-api.skilmatrix.site').trim().replace(/\/$/, '');
    if (!base) return null;
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (options.requireAuth !== false) {
        try {
            let fbUser = window.firebaseServices?.auth?.currentUser || null;
            if (!fbUser) {
                const { auth } = await import('./firebase-config.js?v=6.0');
                fbUser = auth?.currentUser || null;
            }
            if (fbUser) {
                const token = await fbUser.getIdToken();
                if (token) headers['Authorization'] = `Bearer ${token}`;
            }
        } catch (_) {}
    }
    const res = await fetch(`${base}${path}`, { ...options, headers });
    if (!res.ok) {
        throw new Error(res.status === 401
            ? 'Please sign in with your account to continue.'
            : 'Service is temporarily unavailable. Please try again shortly.');
    }
    return await res.json();
}

window.addEventListener('user-profile-updated', () => {
    window._caUserStatsCache = null;
    window._caLastUserFetchAt = 0;
    window._caLbFetchedAt = 0;
    window.caLeaderboardData = null;
});

window.caLoadingHTML = `
<div class="skm-chakra-loader" role="status" aria-live="polite" style="min-height: 55vh; width: 100%; padding: 3rem 1.5rem;">
    <div class="skm-turbine-mini" aria-hidden="true">
        <svg class="skm-turbine-rotor" viewBox="0 0 100 100">
            <defs>
                <linearGradient id="caBladeGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#94a3b8" />
                    <stop offset="55%" stop-color="#475569" />
                    <stop offset="100%" stop-color="#1e293b" />
                </linearGradient>
            </defs>
            <g transform="translate(50,50)">
                <path d="M 0,-8 C 5,-20 13,-32 9,-43 C 4,-42 0,-38 -3,-30 C -6,-22 -4,-13 0,-8 Z" fill="url(#caBladeGrad)" />
                <path d="M 0,-8 C 5,-20 13,-32 9,-43 C 4,-42 0,-38 -3,-30 C -6,-22 -4,-13 0,-8 Z" fill="url(#caBladeGrad)" transform="rotate(30)" />
                <path d="M 0,-8 C 5,-20 13,-32 9,-43 C 4,-42 0,-38 -3,-30 C -6,-22 -4,-13 0,-8 Z" fill="url(#caBladeGrad)" transform="rotate(60)" />
                <path d="M 0,-8 C 5,-20 13,-32 9,-43 C 4,-42 0,-38 -3,-30 C -6,-22 -4,-13 0,-8 Z" fill="url(#caBladeGrad)" transform="rotate(90)" />
                <path d="M 0,-8 C 5,-20 13,-32 9,-43 C 4,-42 0,-38 -3,-30 C -6,-22 -4,-13 0,-8 Z" fill="url(#caBladeGrad)" transform="rotate(120)" />
                <path d="M 0,-8 C 5,-20 13,-32 9,-43 C 4,-42 0,-38 -3,-30 C -6,-22 -4,-13 0,-8 Z" fill="url(#caBladeGrad)" transform="rotate(150)" />
                <path d="M 0,-8 C 5,-20 13,-32 9,-43 C 4,-42 0,-38 -3,-30 C -6,-22 -4,-13 0,-8 Z" fill="url(#caBladeGrad)" transform="rotate(180)" />
                <path d="M 0,-8 C 5,-20 13,-32 9,-43 C 4,-42 0,-38 -3,-30 C -6,-22 -4,-13 0,-8 Z" fill="url(#caBladeGrad)" transform="rotate(210)" />
                <path d="M 0,-8 C 5,-20 13,-32 9,-43 C 4,-42 0,-38 -3,-30 C -6,-22 -4,-13 0,-8 Z" fill="url(#caBladeGrad)" transform="rotate(240)" />
                <path d="M 0,-8 C 5,-20 13,-32 9,-43 C 4,-42 0,-38 -3,-30 C -6,-22 -4,-13 0,-8 Z" fill="url(#caBladeGrad)" transform="rotate(270)" />
                <path d="M 0,-8 C 5,-20 13,-32 9,-43 C 4,-42 0,-38 -3,-30 C -6,-22 -4,-13 0,-8 Z" fill="url(#caBladeGrad)" transform="rotate(300)" />
                <path d="M 0,-8 C 5,-20 13,-32 9,-43 C 4,-42 0,-38 -3,-30 C -6,-22 -4,-13 0,-8 Z" fill="url(#caBladeGrad)" transform="rotate(330)" />
            </g>
        </svg>
        <div class="skm-turbine-hub"></div>
    </div>
    <span class="skm-chakra-label">Loading<span class="skm-wave-dots"><span>.</span><span>.</span><span>.</span></span></span>
</div>
`;

// --- LEETCODE & GFG ENRICHMENT ---
const CA_CATEGORIES = ["Arrays & Hashing", "Two Pointers", "Sliding Window", "Stack & Queue", "Binary Search", "Linked List", "Trees & Graphs", "Dynamic Programming", "Greedy & Math", "Bit Manipulation", "String Algorithms", "Heaps & Priority Queue", "Trie & Prefix Tree", "Backtracking & Recursion", "Advanced Graphs & Union-Find"];
const CA_COMPANIES = [
    "Google",
    "Amazon",
    "Microsoft",
    "Meta",
    "Uber",
    "Oracle",
    "Apple",
    "Goldman Sachs",
    "TCS",
    "Zoho",
    "Infosys",
    "Salesforce",
    "IBM",
    "LinkedIn",
    "Adobe",
    "NVIDIA",
    "Walmart Labs",
    "Accenture",
    "Visa",
    "Flipkart",
    "PayPal",
    "Phonepe",
    "De Shaw",
    "Cisco",
    "Servicenow",
    "JPMorgan Chase",
    "Nutanix",
    "Morgan Stanley",
    "Qualcomm",
    "Expedia",
    "Samsung",
    "Intuit",
    "Palo Alto Networks",
    "Atlassian",
    "SAP",
    "Deloitte",
    "Cognizant",
    "Swiggy",
    "Wipro",
    "HCLTech",
    "Capgemini"
];
const CA_TOPIC_ICONS = {
    "Arrays & Hashing": "fa-layer-group",
    "Two Pointers": "fa-hand-pointer",
    "Sliding Window": "fa-table-columns",
    "Stack & Queue": "fa-bars-staggered",
    "Binary Search": "fa-magnifying-glass-chart",
    "Linked List": "fa-link",
    "Trees & Graphs": "fa-diagram-project",
    "Dynamic Programming": "fa-brain",
    "Greedy & Math": "fa-calculator",
    "Bit Manipulation": "fa-microchip",
    "String Algorithms": "fa-font",
    "Heaps & Priority Queue": "fa-sort-amount-up",
    "Trie & Prefix Tree": "fa-folder-tree",
    "Backtracking & Recursion": "fa-arrow-rotate-left",
    "Advanced Graphs & Union-Find": "fa-project-diagram"
};

const COMPANY_DOMAINS = {
    "Google": "google.com",
    "Amazon": "amazon.com",
    "Microsoft": "microsoft.com",
    "Meta": "meta.com",
    "Apple": "apple.com",
    "Netflix": "netflix.com",
    "Uber": "uber.com",
    "Adobe": "adobe.com",
    "Bloomberg": "bloomberg.com",
    "Goldman Sachs": "goldmansachs.com",
    "Flipkart": "flipkart.com",
    "Salesforce": "salesforce.com",
    "Atlassian": "atlassian.com",
    "Oracle": "oracle.com",
    "Cisco": "cisco.com",
    "Paytm": "paytm.com",
    "Zomato": "zomato.com",
    "Swiggy": "swiggy.com",
    "LinkedIn": "linkedin.com",
    "Stripe": "stripe.com",
    "PayPal": "paypal.com",
    "TCS": "tcs.com",
    "Infosys": "infosys.com",
    "Wipro": "wipro.com",
    "Cognizant": "cognizant.com",
    "Accenture": "accenture.com",
    "HCLTech": "hcltech.com",
    "Capgemini": "capgemini.com",
    "Zoho": "zoho.com",
    "IBM": "ibm.com",
    "Ibm": "ibm.com",
    "NVIDIA": "nvidia.com",
    "Walmart Labs": "walmart.com",
    "Visa": "visa.com",
    "Phonepe": "phonepe.com",
    "De Shaw": "deshaw.com",
    "Citadel": "citadel.com",
    "Servicenow": "servicenow.com",
    "JPMorgan Chase": "jpmorganchase.com",
    "Nutanix": "nutanix.com",
    "Morgan Stanley": "morganstanley.com",
    "Qualcomm": "qualcomm.com",
    "Expedia": "expedia.com",
    "Samsung": "samsung.com",
    "Intuit": "intuit.com",
    "Palo Alto Networks": "paloaltonetworks.com",
    "Epam Systems": "epam.com",
    "SAP": "sap.com",
    "Arista Networks": "arista.com",
    "Deloitte": "deloitte.com",
    "Josh Technology": "joshtechnologygroup.com"
};

const COMPANY_LOGOS = {
    "Google": { icon: "fa-brands fa-google", color: "#60A5FA", bg: "rgba(66, 133, 244, 0.14)", border: "rgba(66, 133, 244, 0.32)" },
    "Amazon": { icon: "fa-brands fa-amazon", color: "#FF9900", bg: "rgba(255, 153, 0, 0.14)", border: "rgba(255, 153, 0, 0.32)" },
    "Microsoft": { icon: "fa-brands fa-microsoft", color: "#38BDF8", bg: "rgba(0, 164, 239, 0.14)", border: "rgba(0, 164, 239, 0.32)" },
    "Meta": { icon: "fa-brands fa-meta", color: "#3B82F6", bg: "rgba(59, 130, 246, 0.14)", border: "rgba(59, 130, 246, 0.32)" },
    "Apple": { icon: "fa-brands fa-apple", color: "#F4F4F5", bg: "rgba(244, 244, 245, 0.1)", border: "rgba(244, 244, 245, 0.25)" },
    "Netflix": { icon: "fa-solid fa-n", color: "#EF4444", bg: "rgba(229, 9, 20, 0.14)", border: "rgba(229, 9, 20, 0.32)" },
    "Uber": { icon: "fa-brands fa-uber", color: "#F4F4F5", bg: "rgba(255, 255, 255, 0.1)", border: "rgba(255, 255, 255, 0.24)" },
    "Adobe": { icon: "fa-solid fa-a", color: "#F87171", bg: "rgba(255, 0, 0, 0.14)", border: "rgba(255, 0, 0, 0.32)" },
    "Bloomberg": { icon: "fa-solid fa-chart-line", color: "#60A5FA", bg: "rgba(59, 130, 246, 0.14)", border: "rgba(59, 130, 246, 0.32)" },
    "Goldman Sachs": { icon: "fa-solid fa-vault", color: "#93C5FD", bg: "rgba(147, 197, 253, 0.14)", border: "rgba(147, 197, 253, 0.32)" },
    "Flipkart": { icon: "fa-solid fa-bag-shopping", color: "#FACC15", bg: "rgba(234, 179, 8, 0.14)", border: "rgba(234, 179, 8, 0.32)" },
    "Salesforce": { icon: "fa-brands fa-salesforce", color: "#38BDF8", bg: "rgba(0, 161, 224, 0.14)", border: "rgba(0, 161, 224, 0.32)" },
    "Atlassian": { icon: "fa-brands fa-atlassian", color: "#3B82F6", bg: "rgba(59, 130, 246, 0.14)", border: "rgba(59, 130, 246, 0.32)" },
    "Oracle": { icon: "fa-solid fa-database", color: "#F87171", bg: "rgba(248, 113, 113, 0.14)", border: "rgba(248, 113, 113, 0.32)" },
    "Cisco": { icon: "fa-solid fa-network-wired", color: "#38BDF8", bg: "rgba(56, 189, 248, 0.14)", border: "rgba(56, 189, 248, 0.32)" },
    "Paytm": { icon: "fa-solid fa-wallet", color: "#38BDF8", bg: "rgba(0, 185, 241, 0.14)", border: "rgba(0, 185, 241, 0.32)" },
    "Zomato": { icon: "fa-solid fa-utensils", color: "#FB7185", bg: "rgba(244, 63, 94, 0.14)", border: "rgba(244, 63, 94, 0.32)" },
    "Swiggy": { icon: "fa-solid fa-motorcycle", color: "#FB923C", bg: "rgba(251, 146, 60, 0.14)", border: "rgba(251, 146, 60, 0.32)" },
    "LinkedIn": { icon: "fa-brands fa-linkedin", color: "#38BDF8", bg: "rgba(56, 189, 248, 0.14)", border: "rgba(56, 189, 248, 0.32)" },
    "Stripe": { icon: "fa-brands fa-stripe-s", color: "#A78BFA", bg: "rgba(167, 139, 250, 0.14)", border: "rgba(167, 139, 250, 0.32)" },
    "PayPal": { icon: "fa-brands fa-paypal", color: "#60A5FA", bg: "rgba(96, 165, 250, 0.14)", border: "rgba(96, 165, 250, 0.32)" },
    "TCS": { icon: "fa-solid fa-laptop-code", color: "#60A5FA", bg: "rgba(96, 165, 250, 0.14)", border: "rgba(96, 165, 250, 0.32)" },
    "Infosys": { icon: "fa-solid fa-network-wired", color: "#38BDF8", bg: "rgba(56, 189, 248, 0.14)", border: "rgba(56, 189, 248, 0.32)" },
    "Wipro": { icon: "fa-solid fa-circle-nodes", color: "#818CF8", bg: "rgba(129, 140, 248, 0.14)", border: "rgba(129, 140, 248, 0.32)" },
    "Cognizant": { icon: "fa-solid fa-code-branch", color: "#60A5FA", bg: "rgba(96, 165, 250, 0.14)", border: "rgba(96, 165, 250, 0.32)" },
    "Accenture": { icon: "fa-solid fa-chevron-right", color: "#C084FC", bg: "rgba(192, 132, 252, 0.14)", border: "rgba(192, 132, 252, 0.32)" },
    "HCLTech": { icon: "fa-solid fa-server", color: "#38BDF8", bg: "rgba(56, 189, 248, 0.14)", border: "rgba(56, 189, 248, 0.32)" },
    "Capgemini": { icon: "fa-solid fa-globe", color: "#38BDF8", bg: "rgba(56, 189, 248, 0.14)", border: "rgba(56, 189, 248, 0.32)" },
    "Zoho": { icon: "fa-solid fa-puzzle-piece", color: "#FBBF24", bg: "rgba(251, 191, 36, 0.14)", border: "rgba(251, 191, 36, 0.32)" },
    "IBM": { icon: "fa-solid fa-server", color: "#60A5FA", bg: "rgba(96, 165, 250, 0.14)", border: "rgba(96, 165, 250, 0.32)" },
    "Ibm": { icon: "fa-solid fa-server", color: "#60A5FA", bg: "rgba(96, 165, 250, 0.14)", border: "rgba(96, 165, 250, 0.32)" },
    "NVIDIA": { icon: "fa-solid fa-microchip", color: "#84CC16", bg: "rgba(132, 204, 22, 0.14)", border: "rgba(132, 204, 22, 0.32)" },
    "Walmart Labs": { icon: "fa-solid fa-store", color: "#FACC15", bg: "rgba(250, 204, 21, 0.14)", border: "rgba(250, 204, 21, 0.32)" },
    "Visa": { icon: "fa-solid fa-credit-card", color: "#818CF8", bg: "rgba(129, 140, 248, 0.14)", border: "rgba(129, 140, 248, 0.32)" },
    "Phonepe": { icon: "fa-solid fa-mobile-screen", color: "#C084FC", bg: "rgba(192, 132, 252, 0.14)", border: "rgba(192, 132, 252, 0.32)" },
    "De Shaw": { icon: "fa-solid fa-building-columns", color: "#2DD4BF", bg: "rgba(45, 212, 191, 0.14)", border: "rgba(45, 212, 191, 0.32)" },
    "Citadel": { icon: "fa-solid fa-tower-observation", color: "#38BDF8", bg: "rgba(56, 189, 248, 0.14)", border: "rgba(56, 189, 248, 0.32)" },
    "Servicenow": { icon: "fa-solid fa-gears", color: "#34D399", bg: "rgba(52, 211, 153, 0.14)", border: "rgba(52, 211, 153, 0.32)" },
    "JPMorgan Chase": { icon: "fa-solid fa-building-columns", color: "#D4A574", bg: "rgba(212, 165, 116, 0.14)", border: "rgba(212, 165, 116, 0.32)" },
    "Nutanix": { icon: "fa-solid fa-cloud-meatball", color: "#60A5FA", bg: "rgba(96, 165, 250, 0.14)", border: "rgba(96, 165, 250, 0.32)" },
    "Morgan Stanley": { icon: "fa-solid fa-building-columns", color: "#60A5FA", bg: "rgba(96, 165, 250, 0.14)", border: "rgba(96, 165, 250, 0.32)" },
    "Qualcomm": { icon: "fa-solid fa-microchip", color: "#818CF8", bg: "rgba(129, 140, 248, 0.14)", border: "rgba(129, 140, 248, 0.32)" },
    "Expedia": { icon: "fa-solid fa-plane-departure", color: "#FBBF24", bg: "rgba(251, 191, 36, 0.14)", border: "rgba(251, 191, 36, 0.32)" },
    "Samsung": { icon: "fa-solid fa-mobile", color: "#60A5FA", bg: "rgba(96, 165, 250, 0.14)", border: "rgba(96, 165, 250, 0.32)" },
    "Intuit": { icon: "fa-solid fa-calculator", color: "#818CF8", bg: "rgba(129, 140, 248, 0.14)", border: "rgba(129, 140, 248, 0.32)" },
    "Palo Alto Networks": { icon: "fa-solid fa-shield-halved", color: "#FB923C", bg: "rgba(251, 146, 60, 0.14)", border: "rgba(251, 146, 60, 0.32)" },
    "Epam Systems": { icon: "fa-solid fa-laptop-code", color: "#A3E635", bg: "rgba(163, 230, 53, 0.14)", border: "rgba(163, 230, 53, 0.32)" },
    "SAP": { icon: "fa-solid fa-database", color: "#38BDF8", bg: "rgba(56, 189, 248, 0.14)", border: "rgba(56, 189, 248, 0.32)" },
    "Arista Networks": { icon: "fa-solid fa-network-wired", color: "#38BDF8", bg: "rgba(56, 189, 248, 0.14)", border: "rgba(56, 189, 248, 0.32)" },
    "Deloitte": { icon: "fa-solid fa-square-check", color: "#A3E635", bg: "rgba(163, 230, 53, 0.14)", border: "rgba(163, 230, 53, 0.32)" },
    "Josh Technology": { icon: "fa-solid fa-laptop-code", color: "#2DD4BF", bg: "rgba(45, 212, 191, 0.14)", border: "rgba(45, 212, 191, 0.32)" }
};

function getCaDarkBrandSvg(c, size) {
    const k = (c || '').toLowerCase();
    if (k === 'google') {
        return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block;"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>`;
    }
    if (k === 'microsoft') {
        return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block;"><rect x="2" y="2" width="9.2" height="9.2" rx="1" fill="#F25022"/><rect x="12.8" y="2" width="9.2" height="9.2" rx="1" fill="#7FBA00"/><rect x="2" y="12.8" width="9.2" height="9.2" rx="1" fill="#00A4EF"/><rect x="12.8" y="12.8" width="9.2" height="9.2" rx="1" fill="#FFB900"/></svg>`;
    }
    if (k === 'amazon') {
        return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block;"><path d="M15.4 13.7c-.2.1-.5.2-.7.1-.9-.7-1.1-1.1-1.6-1.8-1.5 1.5-2.6 2-4.6 2-2.3 0-4.2-1.4-4.2-4.3 0-2.2 1.2-3.7 2.9-4.5 1.5-.7 3.6-.8 5.2-1v-.4c0-.7.1-1.5-.3-2.1-.4-.6-1.1-.8-1.8-.8-1.2 0-2.3.6-2.5 1.9-.1.3-.3.5-.5.5l-2.9-.3c-.3-.1-.5-.3-.4-.6C4.7 1.3 7.5.4 10.1.4c1.3 0 3.1.4 4.1 1.4 1.3 1.2 1.2 2.9 1.2 4.7v4.2c0 1.3.5 1.8 1 2.5.2.3.2.6 0 .8-.6.5-1.5 1.3-2 1.7zm-3-5.9v-.5c-1.8 0-3.7.4-3.7 2.5 0 1.1.6 1.8 1.5 1.8.7 0 1.4-.4 1.8-1.1.4-.8.4-1.5.4-2.7z" fill="#F4F4F5"/><path d="M19.8 18.2c-2.6 1.9-6.3 2.9-9.5 2.9-4.5 0-8.6-1.7-11.6-4.4-.2-.2 0-.5.3-.3 3.3 1.9 7.4 3.1 11.6 3.1 2.8 0 6-.6 8.9-1.8.4-.2.8.3.3.5z" fill="#FF9900"/><path d="M20.9 17c-.3-.4-2.2-.2-3-.1-.3 0-.3-.2-.1-.4 1.5-1 3.9-.7 4.2-.4.3.4-.1 2.8-1.5 3.9-.2.2-.4.1-.3-.2.3-.7.9-2.4.7-2.8z" fill="#FF9900"/></svg>`;
    }
    if (k === 'meta') {
        return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block;"><path d="M6.8 6.2c-2.6 0-4.8 3-4.8 6.5 0 2.7 1.3 4.5 3.2 4.5 1.5 0 2.7-1 4.4-3.7l1.3-2.1 1.1 1.9c1.6 2.7 2.9 3.9 4.5 3.9 2 0 3.5-1.7 3.5-4.6 0-3.4-2.1-6.4-4.7-6.4-1.7 0-3.1 1.1-4.3 3.1-.4.6-.7 1.2-1 1.8-.4-.7-.8-1.4-1.3-2.1-1.2-1.8-2.5-2.8-4.2-2.8zm0 2.2c.9 0 1.8.8 2.8 2.4l1.1 1.8-1.1 1.8c-1.3 2.2-2.2 2.9-3.1 2.9-.9 0-1.6-.9-1.6-2.5 0-2.4 1.2-4.4 2.9-4.4zm10.6 0c1.6 0 2.7 2.1 2.7 4.4 0 1.6-.7 2.5-1.7 2.5-.9 0-1.8-.8-3.2-3.1l-1-1.7.9-1.6c.9-1.5 1.7-2.5 2.3-2.5z" fill="#38BDF8"/></svg>`;
    }
    if (k === 'apple') {
        return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block;"><path d="M16.5 12.6c0-2.1 1.7-3.1 1.8-3.2-1-1.4-2.5-1.6-3-1.6-1.3-.1-2.5.8-3.2.8-.7 0-1.7-.7-2.8-.7-1.4 0-2.8.8-3.5 2.1-1.5 2.6-.4 6.5 1.1 8.6.7 1 1.6 2.2 2.7 2.1 1.1 0 1.5-.7 2.8-.7s1.7.7 2.8.7c1.2 0 1.9-1 2.6-2.1.8-1.2 1.2-2.4 1.2-2.4-.1-.1-2.5-1-2.5-3.5zM14.4 6.4c.6-.7 1-1.7.9-2.7-.9 0-1.9.6-2.5 1.3-.6.6-1.1 1.7-.9 2.6 1 .1 2-.5 2.5-1.2z" fill="#F4F4F5"/></svg>`;
    }
    if (k === 'netflix') {
        return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block;"><path d="M5.5 3h3.3l6.4 17.5V3H18.5v18h-3.2L8.8 3.6V21H5.5V3z" fill="#E50914"/></svg>`;
    }
    if (k === 'adobe') {
        return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block;"><path d="M14.5 3H21v18L14.5 3zM9.5 3H3v18L9.5 3zM12 9.7L16.3 20h-2.8l-1.3-3.2H9.1L12 9.7z" fill="#EF4444"/></svg>`;
    }
    if (k === 'tcs') {
        return `<span style="font-family:'JetBrains Mono',monospace;font-weight:800;font-size:${Math.max(8, Math.round(size * 0.56))}px;color:#60A5FA;letter-spacing:-0.5px;line-height:1;">TCS</span>`;
    }
    if (k === 'hcltech') {
        return `<span style="font-family:'JetBrains Mono',monospace;font-weight:800;font-size:${Math.max(8, Math.round(size * 0.52))}px;color:#38BDF8;letter-spacing:-0.5px;line-height:1;">HCL</span>`;
    }
    if (k === 'ibm') {
        return `<span style="font-family:'JetBrains Mono',monospace;font-weight:800;font-size:${Math.max(8, Math.round(size * 0.56))}px;color:#60A5FA;letter-spacing:-0.4px;line-height:1;">IBM</span>`;
    }
    if (k === 'sap') {
        return `<span style="font-family:'JetBrains Mono',monospace;font-weight:800;font-size:${Math.max(8, Math.round(size * 0.56))}px;color:#38BDF8;letter-spacing:-0.4px;line-height:1;">SAP</span>`;
    }
    return null;
}

const COMPANY_PRIORITY_ORDER = [
    "Amazon", "Google", "Microsoft", "Meta", "Apple", "Bloomberg", "Netflix", "Uber",
    "Goldman Sachs", "Adobe", "Salesforce", "LinkedIn", "NVIDIA",
    "Oracle", "Cisco", "JPMorgan Chase", "Morgan Stanley", "De Shaw", "Citadel",
    "Stripe", "PayPal", "Walmart Labs", "Flipkart", "Swiggy",
    "Zomato", "Paytm", "Phonepe", "Atlassian", "Palantir", "Nutanix",
    "Palo Alto Networks", "Databricks",
    "Samsung", "Intuit", "Expedia", "SAP",
    "Intel", "AMD", "Zoho", "IBM", "TCS", "Infosys", "Wipro", "Cognizant",
    "Accenture", "HCLTech", "Capgemini", "Deloitte"
];

const COMPANY_PRIORITY_MAP = {};
COMPANY_PRIORITY_ORDER.forEach((c, idx) => {
    COMPANY_PRIORITY_MAP[c.toLowerCase()] = COMPANY_PRIORITY_ORDER.length - idx;
});

window.sortCaCompanies = function(comps) {
    if (!comps || !Array.isArray(comps)) return [];
    return [...comps].sort((a, b) => {
        const pA = COMPANY_PRIORITY_MAP[a.toLowerCase()] || 0;
        const pB = COMPANY_PRIORITY_MAP[b.toLowerCase()] || 0;
        if (pA !== pB) return pB - pA;
        return a.localeCompare(b);
    });
};

window.getCaCompanyLogoHtml = function(c, size = 16, isBadge = false) {
    const logoMeta = COMPANY_LOGOS[c] || { icon: "fa-solid fa-building", color: "#94A3B8" };
    const customSvg = getCaDarkBrandSvg(c, size);
    const iconHtml = customSvg || `<i class="${logoMeta.icon}" style="color: ${logoMeta.color}; font-size: ${Math.max(11, Math.round(size * 0.92))}px; display: inline-flex; align-items: center; justify-content: center; width: ${size}px; height: ${size}px; flex-shrink: 0;"></i>`;
    if (isBadge) {
        return `<span style="background: rgba(255,255,255,0.06); color: #f4f4f5; border: 1px solid rgba(255,255,255,0.12); padding: 4px 11px; border-radius: 100px; font-size: 0.78rem; font-weight: 600; display: inline-flex; align-items: center; gap: 6px;">${iconHtml}<span>${c}</span></span>`;
    }
    return iconHtml;
};

window.caRedirectToSubscription = function() {
    if (window.renderTabContent) {
        window.renderTabContent('subscription');
        setTimeout(() => {
            if (window.subSelectPlan) {
                window.subSelectPlan('pro');
            }
        }, 100);
    } else {
        window.location.search = '?tab=subscription';
    }
};

window.checkCaIsPremium = function() {
    const now = Date.now();
    const isExp = (exp) => Boolean(exp && Number.isFinite(new Date(exp).getTime()) && new Date(exp).getTime() <= now);
    const normalizeArenaPlan = (p) => {
        const s = String(p || '').trim().toLowerCase();
        if (s === 'pro' || s.startsWith('pro_') || s === 'premium_scholar' || s === 'scholar') return 'pro';
        if (s === 'coding_arena' || s.startsWith('coding_arena_') || s.startsWith('arena')) return 'coding_arena';
        return null;
    };
    const activeNorm = normalizeArenaPlan(window._activeUserPlan);
    if (activeNorm) {
        if (!isExp(window._activeUserExpiry)) {
            window._activeUserPlan = activeNorm;
            return true;
        }
        window._activeUserPlan = 'free';
        window._activeUserExpiry = null;
    }
    const cu = window.currentUser;
    if (cu) {
        const cuRole = String(cu.role || '').toLowerCase();
        const cuEmail = String(cu.email || '').toLowerCase();
        if (cuRole === 'admin' || cuRole === 'superadmin' || cuEmail === 'skilmatrix3@gmail.com' || cuEmail === 'tanishqagrawal1103@gmail.com') {
            return true;
        }
        const cuNorm = normalizeArenaPlan(cu.plan || cu.plan_id);
        if ((cuNorm || cu.isPremium) && !isExp(cu.planExpiry || cu.plan_expiry)) {
            window._activeUserPlan = cuNorm || 'pro';
            window._activeUserExpiry = cu.planExpiry || cu.plan_expiry || null;
            return true;
        }
    }
    try {
        const u = JSON.parse(localStorage.getItem('auth_user_full'));
        if (u && (u.role === 'admin' || u.role === 'superadmin')) {
            return true;
        }
        const uNorm = normalizeArenaPlan(u && (u.plan || u.plan_id));
        if (u && (uNorm || u.role === 'pro' || u.isPremium)) {
            if (isExp(u.planExpiry || u.plan_expiry)) return false;
            window._activeUserPlan = uNorm || 'pro'; // Sync back normalized plan
            window._activeUserExpiry = u.planExpiry || u.plan_expiry || null;
            return true;
        }
    } catch(e) {}
    return false;
};

// Re-render Coding Arena automatically when plan finishes hydrating asynchronously (e.g. on /coding-arena direct load)
if (!window._caPlanUpdateListenerBound) {
    window._caPlanUpdateListenerBound = true;
    window.addEventListener('user-plan-updated', (e) => {
        const nextPlan = e?.detail?.plan;
        const nextExpiry = e?.detail?.expiry ?? null;
        if (nextPlan) {
            const s = String(nextPlan).trim().toLowerCase();
            window._activeUserPlan = (s === 'pro' || s.startsWith('pro_') || s === 'premium_scholar' || s === 'scholar')
                ? 'pro'
                : ((s === 'coding_arena' || s.startsWith('coding_arena_') || s.startsWith('arena')) ? 'coding_arena' : 'free');
            window._activeUserExpiry = nextExpiry;
        }
        const inArena = window.location.pathname.includes('coding-arena')
            || Boolean(document.getElementById('ca-problem-list-view'))
            || Boolean(document.getElementById('ca-container'));
        if (inArena && window.caFilterTab === 'companies' && window.checkCaIsPremium() && typeof window.openCodingArena === 'function') {
            window.openCodingArena();
        }
    });
}

codingProblems.forEach((p, index) => {
    if (!p.category) {
        p.category = CA_CATEGORIES[index % CA_CATEGORIES.length];
    }
});

window.caFilterTab = window.caFilterTab || 'practice';
window.caFilterCategory = window.caFilterCategory || 'All';
window.caFilterCompany = window.caFilterCompany || 'All';
window.caFilterDifficulty = window.caFilterDifficulty || 'All';
window.caFilterStatus = window.caFilterStatus || 'All';
window.caSearchQuery = window.caSearchQuery || '';
window.caPage = window.caPage || 1;
window.caPerPage = window.caPerPage || 200;
window.caSortBy = window.caSortBy || 'Newest';
window.caBookmarks = JSON.parse(localStorage.getItem('ca_bookmarks') || '[]');

const CA_LEETCODE_SVG = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" style="display:inline-block;vertical-align:middle;flex-shrink:0;"><defs><clipPath id="ca-lc-c"><polygon points="12.73,4.67 24,4.67 24,11.5 9.13,11.5 9.13,8.114"/><rect x="9.8" y="17.5" width="14.2" height="6.5"/></clipPath></defs><path fill="#D4D4D8" d="M13.483 0a1.374 1.374 0 0 0-.961.438L7.116 6.226l-3.854 4.126a5.266 5.266 0 0 0-1.209 2.104 5.35 5.35 0 0 0-.125.513 5.527 5.527 0 0 0 .062 2.362 5.83 5.83 0 0 0 .349 1.017 5.938 5.938 0 0 0 1.271 1.818l4.277 4.193.039.038c2.248 2.165 5.852 2.133 8.063-.074l2.396-2.392c.54-.54.54-1.414.003-1.955a1.378 1.378 0 0 0-1.951-.003l-2.396 2.392a3.021 3.021 0 0 1-4.205.038l-.02-.019-4.276-4.193c-.652-.64-.972-1.469-.948-2.263a2.68 2.68 0 0 1 .066-.523 2.545 2.545 0 0 1 .619-1.164L9.13 8.114c1.058-1.134 3.204-1.27 4.43-.278l3.501 2.831c.593.48 1.461.387 1.94-.207a1.384 1.384 0 0 0-.207-1.943l-3.5-2.831c-.8-.647-1.766-1.045-2.774-1.202l2.015-2.158A1.384 1.384 0 0 0 13.483 0z"/><path fill="#FFA116" clip-path="url(#ca-lc-c)" d="M13.483 0a1.374 1.374 0 0 0-.961.438L7.116 6.226l-3.854 4.126a5.266 5.266 0 0 0-1.209 2.104 5.35 5.35 0 0 0-.125.513 5.527 5.527 0 0 0 .062 2.362 5.83 5.83 0 0 0 .349 1.017 5.938 5.938 0 0 0 1.271 1.818l4.277 4.193.039.038c2.248 2.165 5.852 2.133 8.063-.074l2.396-2.392c.54-.54.54-1.414.003-1.955a1.378 1.378 0 0 0-1.951-.003l-2.396 2.392a3.021 3.021 0 0 1-4.205.038l-.02-.019-4.276-4.193c-.652-.64-.972-1.469-.948-2.263a2.68 2.68 0 0 1 .066-.523 2.545 2.545 0 0 1 .619-1.164L9.13 8.114c1.058-1.134 3.204-1.27 4.43-.278l3.501 2.831c.593.48 1.461.387 1.94-.207a1.384 1.384 0 0 0-.207-1.943l-3.5-2.831c-.8-.647-1.766-1.045-2.774-1.202l2.015-2.158A1.384 1.384 0 0 0 13.483 0z"/><path fill="#3B82F6" d="M10.617 12.815a1.38 1.38 0 0 0-1.38 1.382 1.38 1.38 0 0 0 1.38 1.382H20.79a1.38 1.38 0 0 0 1.38-1.382 1.38 1.38 0 0 0-1.38-1.382z"/></svg>`;

window.getCaLeetCodeUrl = function(problem) {
    if (!problem) return 'https://leetcode.com/problemset/';
    const explicit = String(problem.lcSlug || problem.slug || '').trim();
    if (explicit) return `https://leetcode.com/problems/${explicit}/`;
    const slug = String(problem.title || '')
        .toLowerCase()
        .replace(/&/g, ' and ')
        .replace(/\+/g, ' plus ')
        .replace(/[^a-z0-9\s-]/g, '')
        .trim()
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-');
    return slug ? `https://leetcode.com/problems/${slug}/` : 'https://leetcode.com/problemset/';
};

window._caSupportTickets = window._caSupportTickets || [];

window.caSwitchSupportTab = function(tab) {
    const newPane = document.getElementById('ca-sup-pane-new');
    const histPane = document.getElementById('ca-sup-pane-history');
    const tabNew = document.getElementById('ca-sup-tab-new');
    const tabHist = document.getElementById('ca-sup-tab-history');
    if (!newPane || !histPane || !tabNew || !tabHist) return;
    if (tab === 'history') {
        newPane.style.display = 'none';
        histPane.style.display = 'block';
        tabNew.style.color = '#71717a';
        tabNew.style.borderBottomColor = 'transparent';
        tabHist.style.color = '#ffffff';
        tabHist.style.borderBottomColor = '#fbbf24';
        window.loadCaSupportHistory();
    } else {
        histPane.style.display = 'none';
        newPane.style.display = 'block';
        tabHist.style.color = '#71717a';
        tabHist.style.borderBottomColor = 'transparent';
        tabNew.style.color = '#ffffff';
        tabNew.style.borderBottomColor = '#fbbf24';
    }
};

window.loadCaSupportHistory = async function() {
    const listEl = document.getElementById('ca-sup-history-list');
    if (!listEl) return;
    const uid = window.currentUser?.uid || window.currentUser?.id || 'guest';
    const localKey = 'ca_support_tickets_' + uid;
    let localTickets = [];
    try { localTickets = JSON.parse(localStorage.getItem(localKey) || '[]'); } catch (_) {}

    const renderTickets = (items) => {
        const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        if (!items || items.length === 0) {
            listEl.innerHTML = `<div style="text-align:center;padding:28px 12px;color:#71717a;font-size:12.5px;">You haven't created any support tickets yet.</div>`;
            return;
        }
        listEl.innerHTML = items.map(t => {
            const dt = t.created_at ? new Date(t.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Just now';
            return `
              <div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.09);border-radius:11px;padding:12px 14px;margin-bottom:9px;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:5px;">
                  <span style="font-family:'JetBrains Mono',monospace;font-size:11.5px;font-weight:800;color:#00f2ff;">#${esc(t.id)}</span>
                  <span style="font-size:10.5px;color:#71717a;font-weight:600;">${dt}</span>
                </div>
                <div style="font-size:12.5px;font-weight:700;color:#f4f4f5;margin-bottom:3px;">${esc(t.subject)}</div>
                ${t.problem_ref ? `<div style="font-size:11px;color:#fbbf24;margin-bottom:4px;"><i class="fa-solid fa-code" style="margin-right:4px;"></i>${esc(t.problem_ref)}</div>` : ''}
                <div style="font-size:11.5px;color:#94a3b8;line-height:1.45;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">${esc(t.message)}</div>
              </div>
            `;
        }).join('');
    };

    if (localTickets.length > 0) renderTickets(localTickets);
    else listEl.innerHTML = `<div style="text-align:center;padding:24px;color:#71717a;font-size:12px;">Loading your tickets...</div>`;

    try {
        const res = await caCloudFetch('/api/arena/support', { method: 'GET' });
        if (res && res.success && Array.isArray(res.tickets)) {
            const byId = new Map();
            res.tickets.forEach(t => byId.set(t.id, t));
            localTickets.forEach(t => { if (!byId.has(t.id)) byId.set(t.id, t); });
            const merged = Array.from(byId.values()).sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
            window._caSupportTickets = merged;
            try { localStorage.setItem(localKey, JSON.stringify(merged.slice(0, 30))); } catch (_) {}
            renderTickets(merged);
        }
    } catch (_) {}
};

window.openCaSupportModal = function(problemContext) {
    const old = document.getElementById('ca-support-modal');
    if (old) old.remove();
    const u = window.currentUser || {};
    const defaultName = u.name || u.displayName || u.user_metadata?.full_name || '';
    const defaultEmail = u.email || '';

    let ctxText = problemContext ? String(problemContext).trim() : '';
    if (!ctxText && window.caActiveProblemIndex !== null && window.caActiveProblemIndex !== -1 && typeof codingProblems !== 'undefined') {
        const activeProb = codingProblems[window.caActiveProblemIndex];
        if (activeProb) ctxText = `${activeProb.id ? `#${activeProb.id} · ` : ''}${activeProb.title || ''}`;
    }
    const defaultSubject = ctxText ? `Problem Issue: ${ctxText}` : '';
    const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    const modal = document.createElement('div');
    modal.id = 'ca-support-modal';
    modal.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(3,5,10,0.84);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:16px;';
    modal.innerHTML = `
      <div style="width:100%;max-width:500px;max-height:90vh;display:flex;flex-direction:column;background:linear-gradient(155deg,#131620 0%,#090b10 100%);border:1px solid rgba(255,255,255,0.16);border-radius:18px;padding:22px 24px;box-shadow:0 28px 80px rgba(0,0,0,0.88);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <div style="display:flex;align-items:center;gap:10px;color:#ffffff;font-weight:800;font-size:16px;">
            <span style="width:30px;height:30px;border-radius:9px;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.14);display:inline-flex;align-items:center;justify-content:center;color:#fbbf24;"><i class="fa-solid fa-headset" style="font-size:13px;"></i></span>
            <span>Coding Arena Support</span>
          </div>
          <button type="button" onclick="document.getElementById('ca-support-modal').remove()" style="background:transparent;border:none;color:#71717a;font-size:20px;cursor:pointer;line-height:1;">&times;</button>
        </div>

        <div style="display:flex;gap:18px;border-bottom:1px solid rgba(255,255,255,0.08);margin-bottom:14px;">
          <button id="ca-sup-tab-new" type="button" onclick="window.caSwitchSupportTab('new')" style="background:transparent;border:none;border-bottom:2px solid #fbbf24;color:#ffffff;font-size:12.5px;font-weight:700;padding:0 2px 9px;cursor:pointer;">New Ticket</button>
          <button id="ca-sup-tab-history" type="button" onclick="window.caSwitchSupportTab('history')" style="background:transparent;border:none;border-bottom:2px solid transparent;color:#71717a;font-size:12.5px;font-weight:700;padding:0 2px 9px;cursor:pointer;">My Tickets (History)</button>
        </div>

        <div id="ca-sup-pane-new" style="overflow-y:auto;">
          <p style="margin:0 0 12px;font-size:12px;color:#94a3b8;line-height:1.5;">Facing a bug, test case mismatch, XP/Leaderboard issue, or Redeem Store query? Raise a ticket below and you'll receive an instant confirmation email with your Ticket ID.</p>
          <form id="ca-support-form" onsubmit="window.submitCaSupportQuery(event)" style="display:flex;flex-direction:column;gap:10px;">
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <input id="ca-sup-name" type="text" required value="${esc(defaultName)}" placeholder="Your Name" style="background:#07080c;border:1px solid rgba(255,255,255,0.14);border-radius:9px;padding:9px 12px;color:#ffffff;font-size:12.5px;outline:none;" />
              <input id="ca-sup-email" type="email" required value="${esc(defaultEmail)}" placeholder="Your Email" style="background:#07080c;border:1px solid rgba(255,255,255,0.14);border-radius:9px;padding:9px 12px;color:#ffffff;font-size:12.5px;outline:none;" />
            </div>
            ${ctxText ? `
              <div style="display:flex;align-items:center;gap:8px;background:rgba(251,191,36,0.08);border:1px solid rgba(251,191,36,0.28);border-radius:9px;padding:8px 12px;">
                <i class="fa-solid fa-code" style="color:#fbbf24;font-size:12px;"></i>
                <span style="font-size:11.5px;color:#cbd5e1;">Problem:</span>
                <input id="ca-sup-prob" type="text" readonly value="${esc(ctxText)}" style="flex:1;background:transparent;border:none;color:#fbbf24;font-weight:700;font-size:12px;outline:none;" />
              </div>
            ` : `<input id="ca-sup-prob" type="hidden" value="" />`}
            <select id="ca-sup-cat" style="background:#07080c;border:1px solid rgba(255,255,255,0.14);border-radius:9px;padding:9px 12px;color:#e4e4e7;font-size:12.5px;outline:none;">
              <option value="Problem / Test Case Issue" ${ctxText ? 'selected' : ''}>Problem / Test Case Issue</option>
              <option value="XP / Leaderboard Doubt">XP / Leaderboard Doubt</option>
              <option value="Redeem Store / Subscription">Redeem Store / Subscription</option>
              <option value="General Coding Arena Support" ${!ctxText ? 'selected' : ''}>General Coding Arena Support</option>
            </select>
            <input id="ca-sup-subject" type="text" required value="${esc(defaultSubject)}" placeholder="Subject (e.g. Wrong test case output / XP issue)" style="background:#07080c;border:1px solid rgba(255,255,255,0.14);border-radius:9px;padding:9px 12px;color:#ffffff;font-size:12.5px;outline:none;" />
            <textarea id="ca-sup-msg" required rows="4" placeholder="Describe the issue in detail (expected vs actual output, steps to reproduce, etc.)..." style="background:#07080c;border:1px solid rgba(255,255,255,0.14);border-radius:9px;padding:10px 12px;color:#ffffff;font-size:12.5px;outline:none;resize:vertical;font-family:inherit;"></textarea>
            <div id="ca-sup-status" style="font-size:12px;min-height:16px;"></div>
            <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:2px;">
              <button type="button" onclick="document.getElementById('ca-support-modal').remove()" style="padding:9px 15px;border-radius:9px;border:1px solid rgba(255,255,255,0.14);background:transparent;color:#a1a1aa;font-size:12.5px;font-weight:600;cursor:pointer;">Cancel</button>
              <button id="ca-sup-submit-btn" type="submit" style="padding:9px 18px;border-radius:9px;border:1px solid rgba(255,255,255,0.75);background:linear-gradient(180deg,#ffffff 0%,#d4d4d8 100%);color:#09090b;font-size:12.5px;font-weight:800;cursor:pointer;">Send Ticket →</button>
            </div>
          </form>
        </div>

        <div id="ca-sup-pane-history" style="display:none;overflow-y:auto;max-height:56vh;">
          <div id="ca-sup-history-list"></div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
};

window.submitCaSupportQuery = async function(e) {
    if (e) e.preventDefault();
    const btn = document.getElementById('ca-sup-submit-btn');
    const statusEl = document.getElementById('ca-sup-status');
    const name = (document.getElementById('ca-sup-name')?.value || '').trim();
    const email = (document.getElementById('ca-sup-email')?.value || '').trim();
    const problemRef = (document.getElementById('ca-sup-prob')?.value || '').trim();
    const cat = (document.getElementById('ca-sup-cat')?.value || 'General Coding Arena Support').trim();
    const subjectRaw = (document.getElementById('ca-sup-subject')?.value || '').trim();
    const msgRaw = (document.getElementById('ca-sup-msg')?.value || '').trim();
    if (!name || !email || !msgRaw) return;

    if (btn) { btn.disabled = true; btn.textContent = 'Sending...'; }
    if (statusEl) statusEl.innerHTML = '';

    const ticketID = `SKM-${Math.floor(1000 + Math.random() * 9000)}`;
    const subject = `[${cat}] ${subjectRaw}`;
    const college = window.currentUser?.user_metadata?.college || window.currentUser?.college || '';
    const fullMessage = `${msgRaw}${problemRef ? `\n\n🧩 Problem: ${problemRef}` : ''}\n\n💻 Source: Coding Arena Support\n🌐 URL: ${window.location.href}${college ? `\n🎓 College: ${college}` : ''}`;

    const withTimeout = (promise, ms) => Promise.race([
        promise,
        new Promise(resolve => setTimeout(() => resolve({ _timeout: true }), ms))
    ]);

    const d1Task = caCloudFetch('/api/arena/support', {
        method: 'POST',
        body: JSON.stringify({ ticketID, name, email, category: cat, problemRef, subject, message: msgRaw })
    }).catch(() => null);

    const emailTask = (async () => {
        const endpoints = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
            ? ['/api/email/contact', 'https://skil-matrix-server.onrender.com/api/email/contact']
            : ['https://skil-matrix-server.onrender.com/api/email/contact'];
        for (const ep of endpoints) {
            try {
                const ctrl = new AbortController();
                const tId = setTimeout(() => ctrl.abort(), 4500);
                const res = await fetch(ep, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    signal: ctrl.signal,
                    body: JSON.stringify({ name, email, subject, message: fullMessage, ticketID, college: college || 'Coding Arena' })
                });
                clearTimeout(tId);
                const data = await res.json().catch(() => null);
                if (res.ok && data?.success) return true;
            } catch (_) {}
        }
        return false;
    })();

    const fsTask = (async () => {
        try {
            const fs = window.firebaseServices;
            if (fs && fs.db && typeof fs.addDoc === 'function' && typeof fs.collection === 'function') {
                await withTimeout(fs.addDoc(fs.collection(fs.db, 'support_queries'), {
                    name,
                    email,
                    subject,
                    college: college || '',
                    referenceUrl: window.location.href,
                    message: fullMessage,
                    ticketID,
                    status: 'pending',
                    createdAt: (typeof fs.serverTimestamp === 'function') ? fs.serverTimestamp() : new Date().toISOString()
                }), 3000);
                return true;
            }
        } catch (_) {}
        return false;
    })();

    const [d1Res, emailOk, fsOk] = await Promise.all([
        withTimeout(d1Task, 4500),
        withTimeout(emailTask, 5000),
        fsTask
    ]);

    const d1Ok = !!(d1Res && d1Res.success);
    if (!d1Ok && !emailOk && !fsOk) {
        if (statusEl) statusEl.innerHTML = `<span style="color:#f87171;">Network issue — please try again in a moment.</span>`;
        if (btn) { btn.disabled = false; btn.textContent = 'Send Ticket →'; }
        return;
    }

    const uid = window.currentUser?.uid || window.currentUser?.id || 'guest';
    const localKey = 'ca_support_tickets_' + uid;
    try {
        const cur = JSON.parse(localStorage.getItem(localKey) || '[]');
        cur.unshift({
            id: ticketID,
            name,
            email,
            category: cat,
            problem_ref: problemRef,
            subject,
            message: msgRaw,
            status: 'pending',
            created_at: new Date().toISOString()
        });
        localStorage.setItem(localKey, JSON.stringify(cur.slice(0, 30)));
    } catch (_) {}

    const form = document.getElementById('ca-support-form');
    if (form) {
        form.innerHTML = `
          <div style="background:rgba(16,185,129,0.08);border:1px solid rgba(52,211,153,0.35);border-radius:12px;padding:18px;text-align:center;">
            <div style="color:#34d399;font-size:15px;font-weight:800;margin-bottom:6px;">✓ Support Ticket Logged</div>
            <div style="font-size:12px;color:#cbd5e1;margin-bottom:10px;">Ticket ID: <strong style="color:#ffffff;font-family:'JetBrains Mono',monospace;">#${ticketID}</strong></div>
            <div style="font-size:12px;color:#94a3b8;line-height:1.5;margin-bottom:14px;">${emailOk ? `A confirmation email has been sent to <strong style="color:#e2e8f0;">${email}</strong>.` : `Your ticket has been saved and forwarded to the support team.`}</div>
            <div style="display:flex;justify-content:center;gap:8px;">
              <button type="button" onclick="window.caSwitchSupportTab('history')" style="padding:8px 14px;border-radius:9px;border:1px solid rgba(255,255,255,0.2);background:rgba(255,255,255,0.06);color:#ffffff;font-size:12px;font-weight:700;cursor:pointer;">View My Tickets</button>
              <button type="button" onclick="document.getElementById('ca-support-modal').remove()" style="padding:8px 18px;border-radius:9px;border:1px solid rgba(255,255,255,0.65);background:#ffffff;color:#09090b;font-size:12px;font-weight:800;cursor:pointer;">Done</button>
            </div>
          </div>
        `;
    }
};

window.setCaFilterTab = function(tab) {
    window.caFilterTab = tab;
    if (tab !== 'practice') {
        window.caFilterStatus = 'All';
        window.caFilterCategory = 'All';
        window.caFilterCompany = 'All';
    }
    window.caPage = 1;
    if (tab === 'redeem' && window.fetchCaRedeemStatus) {
        window.fetchCaRedeemStatus().catch(() => {});
    }
    if (window.renderTabContent) window.renderTabContent('coding-arena');
};

window.caRedeemState = window.caRedeemState || {
    loading: false,
    totalXp: 0,
    spentXp: 0,
    availableXp: 0,
    catalog: [
        { id: 'ca_30d', title: '1 Month Pro Pass', planId: 'pro_1mo', days: 30, cost: 4500 },
        { id: 'ca_90d', title: '3 Months Semester Pass', planId: 'pro_1mo', days: 90, cost: 9500 },
        { id: 'ca_180d', title: '6 Months Elite Pass', planId: 'pro_6mo', days: 180, cost: 16000 }
    ],
    history: []
};

window.launchCaPartyPopper = function() {
    const existing = document.getElementById('ca-party-popper-canvas');
    if (existing) existing.remove();
    const canvas = document.createElement('canvas');
    canvas.id = 'ca-party-popper-canvas';
    canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:100000;';
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    const colors = ['#fbbf24', '#38bdf8', '#34d399', '#f472b6', '#a78bfa', '#ffffff'];
    const pieces = [];
    const spawnBurst = (ox, oy, dirX) => {
        for (let i = 0; i < 65; i++) {
            const angle = (dirX === 0 ? -Math.PI / 2 : (dirX > 0 ? -Math.PI / 4 : -3 * Math.PI / 4)) + (Math.random() - 0.5) * 1.1;
            const speed = 7 + Math.random() * 11;
            pieces.push({
                x: ox,
                y: oy,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 2,
                w: 6 + Math.random() * 6,
                h: 4 + Math.random() * 5,
                rot: Math.random() * Math.PI * 2,
                vRot: (Math.random() - 0.5) * 0.25,
                color: colors[i % colors.length],
                alpha: 1
            });
        }
    };
    spawnBurst(canvas.width * 0.12, canvas.height * 0.78, 1);
    spawnBurst(canvas.width * 0.88, canvas.height * 0.78, -1);
    spawnBurst(canvas.width * 0.5, canvas.height * 0.55, 0);

    let frame = 0;
    const tick = () => {
        frame++;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        let alive = 0;
        for (const p of pieces) {
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.26;
            p.vx *= 0.99;
            p.rot += p.vRot;
            if (frame > 95) p.alpha = Math.max(0, p.alpha - 0.02);
            if (p.alpha > 0 && p.y < canvas.height + 30) {
                alive++;
                ctx.save();
                ctx.globalAlpha = p.alpha;
                ctx.translate(p.x, p.y);
                ctx.rotate(p.rot);
                ctx.fillStyle = p.color;
                ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
                ctx.restore();
            }
        }
        if (alive > 0 && frame < 180) {
            requestAnimationFrame(tick);
        } else {
            canvas.remove();
        }
    };
    requestAnimationFrame(tick);
};

window.showCaVoucherUnlockedModal = function(res) {
    const old = document.getElementById('ca-voucher-modal');
    if (old) old.remove();
    const expStr = res.planExpiry ? new Date(res.planExpiry).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : `${res.reward?.days || 7} Days`;
    const planLabel = (res.planId === 'pro_1mo' || res.planId === 'pro_6mo' || res.planId === 'premium_scholar') ? 'Premium Scholar' : 'Coding Arena Premium';
    const modal = document.createElement('div');
    modal.id = 'ca-voucher-modal';
    modal.style.cssText = 'position:fixed;inset:0;z-index:99998;background:rgba(3,5,10,0.82);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:16px;';
    modal.innerHTML = `
      <div style="width:100%;max-width:440px;background:linear-gradient(155deg,#111524 0%,#090b12 100%);border:1.5px solid rgba(251,191,36,0.5);border-radius:18px;padding:28px 24px;text-align:center;box-shadow:0 28px 80px rgba(0,0,0,0.85), 0 0 50px rgba(251,191,36,0.16);position:relative;">
        <div style="font-size:44px;line-height:1;margin-bottom:10px;">🎉</div>
        <div style="display:inline-block;padding:4px 12px;border-radius:999px;background:rgba(52,211,153,0.14);border:1px solid rgba(52,211,153,0.4);color:#34d399;font-size:11px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;margin-bottom:12px;">Voucher Unlocked &amp; Activated</div>
        <h3 style="margin:0 0 6px;font-size:21px;font-weight:800;color:#ffffff;">${res.reward?.title || planLabel}</h3>
        <p style="margin:0 0 18px;font-size:13px;color:#94a3b8;line-height:1.55;">Your <strong style="color:#fbbf24;">${planLabel}</strong> subscription is now active until <strong style="color:#ffffff;">${expStr}</strong>!</p>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:18px;">
          <div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:10px;">
            <div style="font-size:10px;color:#64748b;text-transform:uppercase;font-weight:700;">Receipt ID</div>
            <div style="font-size:12px;color:#38bdf8;font-family:'JetBrains Mono',monospace;font-weight:700;margin-top:3px;">${res.receiptId || 'SKM-RDM'}</div>
          </div>
          <div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:10px;">
            <div style="font-size:10px;color:#64748b;text-transform:uppercase;font-weight:700;">Remaining Balance</div>
            <div style="font-size:12px;color:#fbbf24;font-family:'JetBrains Mono',monospace;font-weight:700;margin-top:3px;">${Number(res.availableXp || 0).toLocaleString()} Pts</div>
          </div>
        </div>
        <button type="button" onclick="document.getElementById('ca-voucher-modal').remove()" style="width:100%;padding:11px 18px;border-radius:10px;border:none;background:linear-gradient(135deg,#fbbf24,#d97706);color:#09090b;font-weight:800;font-size:13.5px;cursor:pointer;">Awesome, Let's Code! →</button>
      </div>
    `;
    document.body.appendChild(modal);
};

window.fetchCaRedeemStatus = async function() {
    if (typeof caCloudFetch !== 'function') return;
    window.caRedeemState.loading = true;
    try {
        const res = await caCloudFetch('/api/arena/redeem-status', { method: 'GET' });
        if (res && res.success) {
            window.caRedeemState = {
                loading: false,
                totalXp: Number(res.totalXp || 0),
                spentXp: Number(res.spentXp || 0),
                availableXp: Number(res.availableXp || 0),
                catalog: Array.isArray(res.catalog) && res.catalog.length ? res.catalog : window.caRedeemState.catalog,
                history: Array.isArray(res.history) ? res.history : []
            };
            if (window.caFilterTab === 'redeem' && window.renderTabContent) {
                window.renderTabContent('coding-arena');
            }
        }
    } catch (e) {
        window.caRedeemState.loading = false;
    }
};

window.redeemCaVoucher = async function(rewardId) {
    const btn = document.getElementById('ca-redeem-btn-' + rewardId);
    const origHtml = btn ? btn.innerHTML : '';
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Activating...';
    }
    try {
        const res = await caCloudFetch('/api/arena/redeem', {
            method: 'POST',
            body: JSON.stringify({ rewardId })
        });
        if (!res || !res.success) {
            throw new Error(res?.error || 'Could not redeem voucher.');
        }
        window.caRedeemState.totalXp = Number(res.totalXp || 0);
        window.caRedeemState.spentXp = Number(res.spentXp || 0);
        window.caRedeemState.availableXp = Number(res.availableXp || 0);
        if (window.currentUser) {
            window.currentUser.plan_id = res.planId;
            window.currentUser.plan_status = 'active';
            window.currentUser.plan_expiry = res.planExpiry;
        }
        if (window.caFilterTab === 'redeem') {
            window.caRedeemState.history.unshift({
                id: res.receiptId,
                reward_id: rewardId,
                reward_title: res.reward?.title || rewardId,
                plan_id: res.planId,
                duration_days: res.reward?.days || 7,
                cost_xp: res.reward?.cost || 0,
                plan_expiry: res.planExpiry,
                created_at: new Date().toISOString()
            });
        }
        if (window.renderTabContent) window.renderTabContent('coding-arena');
        window.launchCaPartyPopper();
        window.showCaVoucherUnlockedModal(res);
        window.fetchCaRedeemStatus().catch(() => {});
    } catch (err) {
        alert(err?.message || 'Unable to redeem voucher right now.');
    } finally {
        const liveBtn = document.getElementById('ca-redeem-btn-' + rewardId);
        if (liveBtn && liveBtn.innerHTML.includes('Activating...')) {
            liveBtn.disabled = false;
            liveBtn.innerHTML = origHtml || 'Redeem Voucher →';
        }
    }
};
window.openCaSubmissions = function() {
    window.caFilterTab = 'practice';
    window.caFilterStatus = 'Solved';
    window.caFilterCategory = 'All';
    window.caFilterCompany = 'All';
    window.caPage = 1;
    if (window.renderTabContent) window.renderTabContent('coding-arena');
};
window.setCaFilterCategory = function(cat) {
    window.caFilterCategory = cat;
    window.caFilterCompany = 'All';
    window.caFilterStatus = 'All';
    window.caSortBy = 'Newest';
    window.caFilterTab = 'practice';
    window.caPage = 1;
    if (window.renderTabContent) window.renderTabContent('coding-arena');
};
window.setCaFilterCompany = function(comp) {
    if (comp !== 'All' && !window.checkCaIsPremium()) {
        alert("Company-wise filtering is a Coding Arena Premium / Premium Scholar feature. Please upgrade to unlock!");
        window.caRedirectToSubscription();
        return;
    }
    window.caFilterCompany = comp;
    window.caSortBy = 'Newest';
    window.caFilterTab = 'practice';
    window.caPage = 1;
    if (window.renderTabContent) window.renderTabContent('coding-arena');
};
window.setCaFilterDifficulty = function(diff) {
    window.caFilterDifficulty = diff;
    window.caPage = 1;
    if (window.renderTabContent) window.renderTabContent('coding-arena');
};
window.setCaFilterStatus = function(status) {
    window.caFilterStatus = status;
    window.caPage = 1;
    if (window.renderTabContent) window.renderTabContent('coding-arena');
};
window.setCaSortBy = function(sort) {
    window.caSortBy = sort;
    window.caPage = 1;
    const tbody = document.getElementById('ca-problems-table-body');
    if (tbody && window.getCaProblemsTableHTML) tbody.innerHTML = window.getCaProblemsTableHTML();
};
window.caCompanySortBy = window.caCompanySortBy || 'az';
window.setCaCompanySortBy = function(sort) {
    window.caCompanySortBy = sort;
    const grid = document.getElementById('ca-companies-grid');
    if (grid && window.getCaCompaniesGridHTML) {
        grid.innerHTML = window.getCaCompaniesGridHTML();
    } else if (window.renderTabContent) {
        window.renderTabContent('coding-arena');
    }
};
window.caCategoriesOpen = window.caCategoriesOpen !== false;
window.toggleCaCategories = function() {
    window.caCategoriesOpen = !window.caCategoriesOpen;
    const list = document.getElementById('ca-categories-list');
    const chevron = document.getElementById('ca-categories-chevron');
    if (list) list.style.display = window.caCategoriesOpen ? 'flex' : 'none';
    if (chevron) chevron.style.transform = window.caCategoriesOpen ? 'rotate(0deg)' : 'rotate(-90deg)';
};
window.setCaPage = function(page) {
    window.caPage = page;
    const tbody = document.getElementById('ca-problems-table-body');
    if (tbody && window.getCaProblemsTableHTML) tbody.innerHTML = window.getCaProblemsTableHTML();
};
window.setCaPerPage = function(perPage) {
    window.caPerPage = parseInt(perPage, 10) || 200;
    window.caPage = 1;
    const tbody = document.getElementById('ca-problems-table-body');
    if (tbody && window.getCaProblemsTableHTML) tbody.innerHTML = window.getCaProblemsTableHTML();
};
window.caToggleBookmark = function(id, event) {
    if (event) event.stopPropagation();
    let idx = window.caBookmarks.indexOf(id);
    if (idx > -1) window.caBookmarks.splice(idx, 1);
    else window.caBookmarks.push(id);
    localStorage.setItem('ca_bookmarks', JSON.stringify(window.caBookmarks));
    try {
        caCloudFetch('/api/arena/sync-state', {
            method: 'POST',
            body: JSON.stringify({ bookmarks: window.caBookmarks })
        }).catch(() => {});
    } catch(e) {}
    const tbody = document.getElementById('ca-problems-table-body');
    if (tbody && window.getCaProblemsTableHTML) tbody.innerHTML = window.getCaProblemsTableHTML();
};
window.caToggleBookmarkFilter = function() {
    window.caFilterStatus = window.caFilterStatus === 'Bookmarked' ? 'All' : 'Bookmarked';
    window.caFilterCategory = 'All';
    window.caFilterCompany = 'All';
    window.caFilterTab = 'practice';
    window.caPage = 1;
    if (window.renderTabContent) window.renderTabContent('coding-arena');
};
window.resetCaFilters = function() {
    window.caFilterTab = 'practice';
    window.caFilterCategory = 'All';
    window.caFilterCompany = 'All';
    window.caFilterDifficulty = 'All';
    window.caFilterStatus = 'All';
    window.caSearchQuery = '';
    window.caSortBy = 'Newest';
    window.caPage = 1;
    const searchInput = document.getElementById('ca-search-input');
    if (searchInput) searchInput.value = '';
    if (window.renderTabContent) window.renderTabContent('coding-arena');
};
window.onCaSearchInput = function(val) {
    window.caSearchQuery = (val || '').toLowerCase();
    window.caPage = 1;
    clearTimeout(window._caSearchDebounceTimer);
    const applyFilter = () => {
        const tbody = document.getElementById('ca-problems-table-body');
        if (tbody && window.getCaProblemsTableHTML) {
            tbody.innerHTML = window.getCaProblemsTableHTML();
        }
    };
    if (!window.caSearchQuery) {
        applyFilter();
    } else {
        window._caSearchDebounceTimer = setTimeout(applyFilter, 120);
    }
};

window.isProblemSolved = function(idx) {
    const solvedArr = window.caSolvedProblems || [];
    return solvedArr.includes(idx);
};

// ── Monthly Contest Deterministic State + Cloud/Local Persistence ───────────
window.CA_CONTEST_XP_DIST = [30, 30, 50, 90, 100];
window.CA_CONTEST_BONUS_XP = 200;

function caGetMonthKey(d = new Date()) {
    return `${d.getFullYear()}-${d.getMonth() + 1}`;
}

function caMulberry32(seed) {
    let a = seed >>> 0;
    return function() {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function caHashSeed(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

function caDeterministicPick(pool, count, rng) {
    const arr = [...pool];
    const picked = [];
    for (let i = 0; i < count && arr.length > 0; i++) {
        const idx = Math.floor(rng() * arr.length);
        picked.push(arr.splice(idx, 1)[0]);
    }
    return picked;
}

function caResolveContestProblems(ids) {
    if (!Array.isArray(ids) || typeof codingProblems === 'undefined') return [];
    const byId = new Map();
    codingProblems.forEach((p, idx) => {
        byId.set(p.id || (idx + 1), { ...p, _idx: idx });
    });
    return ids.map(id => byId.get(id)).filter(Boolean);
}

async function caPersistContestStateToCloud(stateObj) {
    try {
        if (!window.currentUser?.id) return;
        await caCloudFetch('/api/arena/sync-state', {
            method: 'POST',
            body: JSON.stringify({ contest_state: stateObj })
        });
    } catch (e) {
        console.warn('Contest cloud save warning:', e);
    }
}

function caSaveContestStateLocal(myId, stateObj) {
    try {
        const mk = stateObj.monthKey;
        localStorage.setItem(`ca_contest_state_${myId}`, JSON.stringify(stateObj));
        localStorage.setItem(`ca_contest_${myId}_${mk}`, JSON.stringify({ _v: 2, ids: stateObj.ids }));
        localStorage.setItem(`ca_contest_done_${myId}_${mk}`, JSON.stringify(stateObj.done || {}));
        if (stateObj.bonus) localStorage.setItem(`ca_contest_bonus_${myId}_${mk}`, '1');
    } catch (e) {}
}

function caInitMonthlyContestState(myId, userStats) {
    const monthKey = caGetMonthKey();
    let cloudState = null;
    if (userStats && Array.isArray(userStats.badges)) {
        const found = userStats.badges.find(b => b && typeof b === 'object' && b._caContest && b.monthKey === monthKey);
        if (found && Array.isArray(found.ids) && found.ids.length === 5) cloudState = found;
    }

    let localIds = null;
    let localDone = {};
    let localBonus = false;
    try {
        const compact = JSON.parse(localStorage.getItem(`ca_contest_state_${myId}`) || 'null');
        if (compact && compact.monthKey === monthKey) {
            if (Array.isArray(compact.ids) && compact.ids.length === 5) localIds = compact.ids;
            if (compact.done && typeof compact.done === 'object') localDone = { ...compact.done };
            if (compact.bonus) localBonus = true;
        }
        const legIdsRaw = JSON.parse(localStorage.getItem(`ca_contest_${myId}_${monthKey}`) || 'null');
        if (!localIds && legIdsRaw) {
            if (Array.isArray(legIdsRaw.ids) && legIdsRaw.ids.length === 5) localIds = legIdsRaw.ids;
            else if (Array.isArray(legIdsRaw) && legIdsRaw.length === 5) localIds = legIdsRaw.map((p, i) => p.id || (p._idx + 1));
        }
        const legDone = JSON.parse(localStorage.getItem(`ca_contest_done_${myId}_${monthKey}`) || '{}');
        if (legDone && typeof legDone === 'object') localDone = { ...localDone, ...legDone };
        if (localStorage.getItem(`ca_contest_bonus_${myId}_${monthKey}`)) localBonus = true;
    } catch (e) {}

    let finalIds = (cloudState && caResolveContestProblems(cloudState.ids).length === 5)
        ? cloudState.ids
        : ((localIds && caResolveContestProblems(localIds).length === 5) ? localIds : null);

    let needsCloudSync = false;
    if (!finalIds) {
        const sortedAll = codingProblems.map((p, i) => ({ id: p.id || (i + 1), difficulty: p.difficulty, _idx: i }))
            .sort((a, b) => a.id - b.id);
        const easyPool = sortedAll.filter(p => p.difficulty === 'Easy');
        const medPool = sortedAll.filter(p => p.difficulty === 'Medium');
        const hardPool = sortedAll.filter(p => p.difficulty === 'Hard');
        const vhardPool = sortedAll.filter(p => p.difficulty === 'Mega Hard' || p.difficulty === 'Very Hard');
        const fbHard = hardPool.length ? hardPool : medPool;
        const fbVH = vhardPool.length ? vhardPool : fbHard;

        const rng = caMulberry32(caHashSeed(`${myId}::${monthKey}`));
        const ePick = caDeterministicPick(easyPool, 2, rng);
        const mPick = caDeterministicPick(medPool, 1, rng);
        const hPick = caDeterministicPick(fbHard, 1, rng);
        const vPick = caDeterministicPick(fbVH.filter(p => !hPick.some(h => h.id === p.id)), 1, rng);
        finalIds = [...ePick, ...mPick, ...hPick, ...vPick].slice(0, 5).map(p => p.id);
        needsCloudSync = true;
    }

    const mergedDone = { ...(cloudState?.done || {}), ...localDone };
    const mergedBonus = !!(cloudState?.bonus || localBonus);
    if (!cloudState || JSON.stringify(cloudState.done || {}) !== JSON.stringify(mergedDone) || !!cloudState.bonus !== mergedBonus) {
        needsCloudSync = true;
    }

    const stateObj = { _caContest: true, monthKey, ids: finalIds, done: mergedDone, bonus: mergedBonus };
    caSaveContestStateLocal(myId, stateObj);
    if (needsCloudSync) {
        caPersistContestStateToCloud(stateObj);
    }
    window._caMonthlyContest = stateObj;
    return stateObj;
}

function syncCodingStatsToMainDb(xp, streak, level) {
    try {
        const uid = window.currentUser?.uid || window.currentUser?.id;
        const sb = window.skilDb || window.supabase;
        if (!uid || !sb) return;
        const payload = {};
        if (typeof xp === 'number' && Number.isFinite(xp)) payload.coding_xp = xp;
        if (typeof streak === 'number' && Number.isFinite(streak)) payload.coding_streak = streak;
        if (typeof level === 'number' && Number.isFinite(level)) payload.current_coding_level = level;
        if (Object.keys(payload).length === 0) return;
        sb.from('users').update(payload).eq('uid', uid).then(() => {}).catch(() => {});
    } catch (_) {}
}

// Award XP without changing level or streak (used for contest XP)
window.awardCodingXP = async function(amount, reason) {
    try {
        let finalAmount = amount;
        let finalReason = reason;
        if (window.checkCaIsPremium()) {
            finalAmount = amount * 2;
            finalReason = `${reason} (2x Premium Scholar Multiplier)`;
        }
        const currentKnownXp = Number(window.currentUser?.coding_xp || 0);
        const cloudRes = await caCloudFetch('/api/arena/sync-state', {
            method: 'POST',
            body: JSON.stringify({ addXp: finalAmount, minXp: currentKnownXp })
        }).catch(() => null);
        if (window.currentUser) {
            const newXp = (cloudRes && typeof cloudRes.xp === 'number')
                ? Math.max(cloudRes.xp, currentKnownXp + finalAmount)
                : (currentKnownXp + finalAmount);
            window.currentUser.coding_xp = newXp;
            if (window._caUserStatsCache?.userStats) {
                window._caUserStatsCache.userStats.coding_xp = newXp;
            }
            syncCodingStatsToMainDb(newXp);
            try { localStorage.setItem('auth_user_full', JSON.stringify(window.currentUser)); } catch(_) {}
        }
        window._caLastUserFetchAt = 0;
        if (window.fetchCaLeaderboard) await window.fetchCaLeaderboard(true);
        if (window.showToast) window.showToast(`+${finalAmount} XP — ${finalReason}`);
        console.log(`[Contest XP] +${finalAmount} — ${finalReason}`);
        return finalAmount;
    } catch(e) {
        console.warn('awardCodingXP error', e);
        return amount;
    }
};

window.caMarkContestSolved = async function(qi, opts = {}) {
    const myId = window.currentUser?.id || 'me';
    const monthKey = caGetMonthKey();
    const state = (window._caMonthlyContest && window._caMonthlyContest.monthKey === monthKey)
        ? window._caMonthlyContest
        : caInitMonthlyContestState(myId, null);

    if (state.done && state.done[qi]) {
        return { baseXp: 0, finalXp: 0, bonusAwarded: false, allDone: Object.keys(state.done).length >= 5, alreadySolved: true };
    }

    state.done = state.done || {};
    state.done[qi] = true;

    const baseXp = window.CA_CONTEST_XP_DIST[qi] || 30;
    const solvedCount = [0, 1, 2, 3, 4].filter(idx => !!state.done[idx]).length;
    const allDone = solvedCount >= 5;
    let bonusAwarded = false;
    let totalBase = baseXp;
    if (allDone && !state.bonus) {
        state.bonus = true;
        bonusAwarded = true;
        totalBase += window.CA_CONTEST_BONUS_XP;
    }

    window._caMonthlyContest = state;
    caSaveContestStateLocal(myId, state);
    await caPersistContestStateToCloud(state);

    let finalXp = window.checkCaIsPremium() ? totalBase * 2 : totalBase;
    if (window.awardCodingXP) {
        const reason = bonusAwarded
            ? `Contest Q${qi + 1} + Completion Bonus!`
            : `Contest Q${qi + 1} solved`;
        finalXp = await window.awardCodingXP(totalBase, reason);
    }

    if (!opts.skipTabReload && window.caActiveProblemIndex === null && window.renderTabContent) {
        window.renderTabContent('coding-arena');
    }
    return { baseXp: totalBase, finalXp, bonusAwarded, allDone, alreadySolved: false };
};

window.getCaProblemsTableHTML = function() {
    const currentLevel = window.caCurrentLevel || 1;
    const todayIdx = window.caTodayIdx || 0;
    const isDoneToday = window.caIsDoneToday || false;

    let filtered = codingProblems.map((p, i) => ({ ...p, originalIndex: i }));

    if (window.caFilterCategory && window.caFilterCategory !== 'All') {
        filtered = filtered.filter(p => p.category === window.caFilterCategory);
    }
    if (window.caFilterCompany && window.caFilterCompany !== 'All') {
        filtered = filtered.filter(p => (p.companies || []).some(c => c.toLowerCase() === window.caFilterCompany.toLowerCase()));
    }
    if (window.caFilterDifficulty && window.caFilterDifficulty !== 'All') {
        if (window.caFilterDifficulty === 'Very Hard' || window.caFilterDifficulty === 'Mega Hard') {
            filtered = filtered.filter(p => p.difficulty === 'Very Hard' || p.difficulty === 'Mega Hard');
        } else {
            filtered = filtered.filter(p => p.difficulty === window.caFilterDifficulty);
        }
    }
    if (window.caFilterStatus && window.caFilterStatus !== 'All') {
        if (window.caFilterStatus === 'Solved') {
            filtered = filtered.filter(p => window.isProblemSolved(p.originalIndex));
        } else if (window.caFilterStatus === 'Unsolved') {
            filtered = filtered.filter(p => !window.isProblemSolved(p.originalIndex));
        } else if (window.caFilterStatus === 'Bookmarked') {
            filtered = filtered.filter(p => window.caBookmarks.includes(p.id || (p.originalIndex + 1)));
        }
    }
    if (window.caSearchQuery) {
        const q = window.caSearchQuery;
        filtered = filtered.filter(p => 
            p.title.toLowerCase().includes(q) || 
            (p.category && p.category.toLowerCase().includes(q)) || 
            (p.companies && p.companies.some(c => c.toLowerCase().includes(q))) ||
            (`#${p.id || (p.originalIndex + 1)}`).includes(q)
        );
    }

    // Sort
    if (window.caSortBy === 'Oldest') {
        filtered.reverse();
    } else if (window.caSortBy === 'DiffAsc' || window.caSortBy === 'DiffDesc') {
        const order = { 'Easy': 1, 'Medium': 2, 'Hard': 3, 'Mega Hard': 4, 'Very Hard': 4 };
        filtered.sort((a, b) => {
            const va = order[a.difficulty] || 2;
            const vb = order[b.difficulty] || 2;
            if (va !== vb) {
                return window.caSortBy === 'DiffAsc' ? va - vb : vb - va;
            }
            return (a.id || (a.originalIndex + 1)) - (b.id || (b.originalIndex + 1));
        });
    }

    const totalCount = filtered.length;
    if (totalCount === 0) {
        return `<div style="padding: 4.5rem 2rem; text-align: center; color: #71717a; font-size: 0.98rem; background: #0b0d11; border-radius: 14px; border: 1px solid rgba(255,255,255,0.07);">
            <i class="fa-solid fa-magnifying-glass" style="font-size: 2.2rem; margin-bottom: 1rem; opacity: 0.4; color: #a1a1aa;"></i><br>
            No algorithmic challenges match your selected filters.<br>
            <button onclick="window.resetCaFilters()" style="margin-top: 1.25rem; padding: 8px 20px; background: #f4f4f5; border: none; color: #09090b; border-radius: 8px; font-weight: 700; font-size: 0.84rem; cursor: pointer; box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4); transition: opacity 0.2s;" onmouseover="this.style.opacity='0.88'" onmouseout="this.style.opacity='1'">Reset All Filters</button>
        </div>`;
    }

    const perPage = window.caPerPage || 10;
    const totalPages = Math.ceil(totalCount / perPage) || 1;
    const currentPage = Math.min(Math.max(1, window.caPage || 1), totalPages);
    window.caPage = currentPage;
    const startIdx = (currentPage - 1) * perPage;
    const pageProblems = filtered.slice(startIdx, startIdx + perPage);

    const rowsHtml = pageProblems.map(p => {
        const i = p.originalIndex;
        const isSolved = window.isProblemSolved(i);
        const isToday = i === todayIdx;
        const probId = p.id || (i + 1);
        const isBookmarked = window.caBookmarks.includes(probId);

        // Difficulty styling
        let diffBadge = '';
        if (p.difficulty === 'Easy') diffBadge = `<span style="color: #34d399; background: rgba(16, 185, 129, 0.1); padding: 3px 9px; border-radius: 6px; font-size: 0.68rem; font-weight: 600; border: 1px solid rgba(16, 185, 129, 0.24);">Easy</span>`;
        else if (p.difficulty === 'Medium') diffBadge = `<span style="color: #fbbf24; background: rgba(245, 158, 11, 0.1); padding: 3px 9px; border-radius: 6px; font-size: 0.68rem; font-weight: 600; border: 1px solid rgba(245, 158, 11, 0.24);">Medium</span>`;
        else if (p.difficulty === 'Very Hard' || p.difficulty === 'Mega Hard') diffBadge = `<span style="color: #fb7185; background: rgba(244, 63, 94, 0.12); padding: 3px 9px; border-radius: 6px; font-size: 0.68rem; font-weight: 600; border: 1px solid rgba(244, 63, 94, 0.28);">Very Hard</span>`;
        else diffBadge = `<span style="color: #f87171; background: rgba(239, 68, 68, 0.1); padding: 3px 9px; border-radius: 6px; font-size: 0.68rem; font-weight: 600; border: 1px solid rgba(239, 68, 68, 0.24);">Hard</span>`;

        // Topics badges (up to 2)
        const topicList = (p.category ? [p.category.split('&')[0].trim()] : ['Array']);
        if (p.category && p.category.includes('&')) topicList.push(p.category.split('&')[1].trim());
        const topicsHtml = topicList.map(t => `<span style="background: rgba(255,255,255,0.045); color: #cbd5e1; padding: 3px 8px; border-radius: 5px; font-size: 0.65rem; margin-right: 5px; border: 1px solid rgba(255,255,255,0.08); font-weight: 500; white-space: nowrap;">${t}</span>`).join('');

        // Companies cleanly aligned boxes with actual original logos
        const isPremium = window.checkCaIsPremium();
        let compHtml = '';
        if (isPremium) {
            const rawComps = p.companies || [];
            const compList = window.sortCaCompanies ? window.sortCaCompanies(rawComps) : rawComps;
            const displayLimit = 5;
            const toDisplay = compList.slice(0, displayLimit);
            const compIconsHtml = toDisplay.map((c) => {
                return `<div title="${c}" style="width: 26px; height: 26px; border-radius: 7px; background: #14171f; border: 1px solid rgba(255,255,255,0.1); display: flex; align-items: center; justify-content: center; box-shadow: inset 0 1px 0 rgba(255,255,255,0.05), 0 2px 6px rgba(0,0,0,0.45); padding: 4px; flex-shrink: 0;">${window.getCaCompanyLogoHtml(c, 15)}</div>`;
            }).join('');
            
            let extraHtml = '';
            if (compList.length > displayLimit) {
                extraHtml = `<span style="font-size: 0.7rem; color: #d4d4d8; font-weight: 600; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.12); padding: 2px 7px; border-radius: 5px; flex-shrink: 0; white-space: nowrap;">+${compList.length - displayLimit} more</span>`;
            }
            compHtml = `<div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">${compIconsHtml}${extraHtml}</div>`;
        } else {
            compHtml = `<div onclick="event.stopPropagation(); window.caRedirectToSubscription()" style="display: inline-flex; align-items: center; gap: 6px; color: #fbbf24; font-size: 0.72rem; font-weight: 700; background: rgba(245, 158, 11, 0.1); border: 1px solid rgba(245, 158, 11, 0.28); padding: 3px 9px; border-radius: 6px; cursor: pointer; transition: all 0.2s;" onmouseover="this.style.background='rgba(245, 158, 11, 0.2)'" onmouseout="this.style.background='rgba(245, 158, 11, 0.1)'"><i class="fa-solid fa-lock" style="font-size:0.65rem;"></i> Unlock</div>`;
        }

        // Acceptance and Frequency (verified dataset metrics; no fake index math)
        const acceptance = (p.acceptance !== undefined && p.acceptance !== null) ? Number(p.acceptance).toFixed(1) + '%' : '—';
        const freqType = p.frequency || ((p.companies && p.companies.length >= 18) ? 'High' : ((p.companies && p.companies.length >= 6) ? 'Medium' : 'Low'));
        let freqBadge = '';
        if (freqType === 'High') freqBadge = `<span style="color: #f87171; background: rgba(239, 68, 68, 0.08); border: 1px solid rgba(239, 68, 68, 0.24); padding: 2px 8px; border-radius: 5px; font-size: 0.65rem; font-weight: 600;">High</span>`;
        else if (freqType === 'Medium') freqBadge = `<span style="color: #fbbf24; background: rgba(245, 158, 11, 0.08); border: 1px solid rgba(245, 158, 11, 0.24); padding: 2px 8px; border-radius: 5px; font-size: 0.65rem; font-weight: 600;">Medium</span>`;
        else freqBadge = `<span style="color: #34d399; background: rgba(16, 185, 129, 0.08); border: 1px solid rgba(16, 185, 129, 0.24); padding: 2px 8px; border-radius: 5px; font-size: 0.65rem; font-weight: 600;">Low</span>`;

        const lcProblemUrl = window.getCaLeetCodeUrl(p);

        return `
        <div onclick="window.startSpecificProblem(${i})" class="ca-table-row" style="display: grid; grid-template-columns: 44px minmax(190px, 2.5fr) 90px minmax(130px, 1.2fr) minmax(170px, 1.5fr) 95px 86px 74px 36px; gap: 12px; padding: 12px 20px; align-items: center; border-bottom: 1px solid rgba(255,255,255,0.045); cursor: pointer; transition: background 0.16s ease; color: #e4e4f7;">
            <div style="font-family: 'JetBrains Mono', monospace; color: #52525b; font-weight: 600; font-size: 0.78rem;">${probId}</div>
            <div style="font-weight: 600; font-size: 0.86rem; color: #f4f4f5; display: flex; align-items: center; gap: 8px; overflow: hidden;">
                <span style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: ${isToday ? '#fbbf24' : '#f4f4f5'};" title="${p.title}">${p.title}</span>
                ${isToday ? `<span title="Today's Daily Problem" style="font-size:0.8rem;">🔥</span>` : ''}
                ${isSolved ? `<span style="color: #10b981; font-size: 0.74rem;" title="Solved"><i class="fa-solid fa-circle-check"></i></span>` : ''}
            </div>
            <div>${diffBadge}</div>
            <div class="ca-hide-md" style="display: flex; align-items: center; overflow: hidden;">${topicsHtml}</div>
            <div class="ca-hide-md">${compHtml}</div>
            <div class="ca-hide-md" style="color: #a1a1aa; font-size: 0.76rem; font-family: 'JetBrains Mono', monospace;">${acceptance}</div>
            <div class="ca-hide-md">${freqBadge}</div>
            <div class="ca-hide-md" style="text-align: center;" onclick="event.stopPropagation();">
                <a href="${lcProblemUrl}" target="_blank" rel="noopener noreferrer" title="Solve on LeetCode" style="display:inline-flex;align-items:center;justify-content:center;gap:3px;padding:4px 6px;border-radius:6px;background:transparent;text-decoration:none;transition:transform 0.16s ease, opacity 0.16s ease;opacity:0.9;" onmouseover="this.style.transform='scale(1.12)';this.style.opacity='1'" onmouseout="this.style.transform='scale(1)';this.style.opacity='0.9'">${CA_LEETCODE_SVG}</a>
            </div>
            <div style="text-align: right;" onclick="window.caToggleBookmark(${probId}, event)">
                <i class="${isBookmarked ? 'fa-solid fa-bookmark' : 'fa-regular fa-bookmark'}" style="color: ${isBookmarked ? '#f59e0b' : '#52525b'}; font-size: 0.88rem; transition: 0.2s;"></i>
            </div>
        </div>`;
    }).join('');

    const displayTotal = filtered.length;
    const endIdx = Math.min(startIdx + perPage, totalCount);
    const paginationHtml = `
    <div style="display: flex; justify-content: space-between; align-items: center; padding: 14px 20px; background: #0e1015; border-top: 1px solid rgba(255, 255, 255, 0.06); flex-wrap: wrap; gap: 12px; font-size: 0.82rem; color: #71717a;">
        <div>Showing <span style="color:#d4d4d8;font-weight:600;">${startIdx + 1}</span> to <span style="color:#d4d4d8;font-weight:600;">${endIdx}</span> of <span style="color:#d4d4d8;font-weight:600;">${displayTotal}</span> problems</div>
        <div style="display: flex; gap: 6px; align-items: center;">
            <button onclick="window.setCaPage(${currentPage - 1})" ${currentPage <= 1 ? 'disabled style="opacity:0.3;cursor:not-allowed;"' : 'style="cursor:pointer;"'} class="ca-page-btn">&lt;</button>
            ${Array.from({length: Math.min(10, totalPages)}, (_, k) => {
                let pNum = k + 1;
                if (totalPages > 10 && currentPage > 5) pNum = currentPage - 5 + k;
                if (pNum > totalPages) return '';
                return `<button onclick="window.setCaPage(${pNum})" class="ca-page-btn ${pNum === currentPage ? 'active' : ''}">${pNum}</button>`;
            }).join('')}
            ${totalPages > 10 && currentPage + 4 < totalPages ? `<span style="color:#52525b;padding:0 4px;">...</span><button onclick="window.setCaPage(${totalPages})" class="ca-page-btn">${totalPages}</button>` : ''}
            <button onclick="window.setCaPage(${currentPage + 1})" ${currentPage >= totalPages ? 'disabled style="opacity:0.3;cursor:not-allowed;"' : 'style="cursor:pointer;"'} class="ca-page-btn">&gt;</button>
        </div>
        <div style="display: flex; align-items: center; gap: 8px;">
            <span>Problems per page:</span>
            <select onchange="window.setCaPerPage(this.value)" style="background: #14171f; border: 1px solid rgba(255,255,255,0.12); color: #f4f4f5; padding: 5px 10px; border-radius: 7px; outline: none; font-size: 0.78rem; cursor: pointer;">
                <option value="50" ${perPage === 50 ? 'selected' : ''}>50</option>
                <option value="100" ${perPage === 100 ? 'selected' : ''}>100</option>
                <option value="200" ${perPage === 200 ? 'selected' : ''}>200</option>
                <option value="500" ${perPage === 500 ? 'selected' : ''}>500</option>
                <option value="${codingProblems.length}" ${perPage >= codingProblems.length ? 'selected' : ''}>All (2585)</option>
            </select>
        </div>
    </div>`;

    return `
    <div style="background: #0b0d11; border: 1px solid rgba(255,255,255,0.08); border-radius: 14px; overflow: hidden; box-shadow: 0 18px 45px rgba(0,0,0,0.55); display: flex; flex-direction: column; flex: 1; min-height: 0; width: 100%;">
        <!-- TABLE HEADER -->
        <div style="display: grid; grid-template-columns: 44px minmax(190px, 2.5fr) 90px minmax(130px, 1.2fr) minmax(170px, 1.5fr) 95px 86px 74px 36px; gap: 12px; padding: 11px 20px; background: #101319; color: #71717a; font-size: 0.64rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.9px; border-bottom: 1px solid rgba(255,255,255,0.07); align-items: center; flex-shrink: 0;">
            <div>#</div>
            <div>Problem</div>
            <div>Difficulty</div>
            <div class="ca-hide-md">Topics</div>
            <div class="ca-hide-md">Companies</div>
            <div class="ca-hide-md">Acceptance</div>
            <div class="ca-hide-md">Frequency</div>
            <div class="ca-hide-md" style="text-align: center;">LeetCode</div>
            <div style="text-align: right;"><i class="fa-regular fa-bookmark"></i></div>
        </div>
        <!-- TABLE ROWS -->
        <div style="display: flex; flex-direction: column; flex: 1; min-height: 0; overflow-y: auto;">
            ${rowsHtml}
        </div>
        <!-- PAGINATION FOOTER -->
        <div style="flex-shrink: 0; background: #0e1015; border-top: 1px solid rgba(255,255,255,0.06); z-index: 5;">
            ${paginationHtml}
        </div>
    </div>`;
};

let editorInstance = null;
window.caActiveProblemIndex = null; // null means Explorer mode

// Ensure CodeMirror placeholder addon is loaded
if (typeof document !== 'undefined' && !document.getElementById('cm-placeholder-addon')) {
    const s = document.createElement('script');
    s.id = 'cm-placeholder-addon';
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.13/addon/display/placeholder.min.js';
    document.head.appendChild(s);
}

export async function renderCodingArena() {
    const _isGuestUser = !window.currentUser || window.currentUser.isGuest || (!localStorage.getItem('auth_user_full') && !!localStorage.getItem('guest_session'));
    if (_isGuestUser) {
        return `
            <div id="ca-auth-gate" style="display:flex; justify-content:center; align-items:center; min-height:72vh; padding:1.5rem; position:relative;">
                <div class="ca-gate-card" style="position:relative; background:linear-gradient(165deg,#13161d 0%,#0b0d12 100%); border:1px solid rgba(229,193,123,0.26); border-radius:22px; padding:2.25rem 2rem 1.85rem; max-width:430px; width:100%; box-shadow:0 26px 65px rgba(0,0,0,0.68), inset 0 1px 0 rgba(255,255,255,0.04); text-align:center; overflow:hidden; box-sizing:border-box;">
                    <div class="ca-gate-hairline" style="position:absolute; top:0; left:10%; right:10%; height:1.5px; background:linear-gradient(90deg,transparent,#e5c17b,transparent);"></div>
                    <div class="ca-gate-icon" style="width:58px; height:58px; margin:0 auto 1.1rem; border-radius:15px; background:rgba(229,193,123,0.10); border:1px solid rgba(229,193,123,0.34); display:flex; align-items:center; justify-content:center;">
                        <i class="fa-solid fa-code" style="font-size:1.4rem; color:#e5c17b;"></i>
                    </div>
                    <div class="ca-gate-eyebrow" style="font-size:0.64rem; font-weight:700; letter-spacing:0.16em; text-transform:uppercase; color:#e5c17b; margin-bottom:7px;">Authenticated Access Only</div>
                    <h2 class="ca-gate-title" style="margin:0 0 8px; font-size:1.5rem; font-weight:800; color:#f5f1eb; letter-spacing:-0.02em;">Sign in to Coding Arena</h2>
                    <p class="ca-gate-sub" style="margin:0 0 1.45rem; font-size:0.86rem; color:#9ca3af; line-height:1.55;">Solve 2,000+ DSA problems, track your XP, and rank on the verified Leaderboard. Guest accounts cannot submit or earn XP.</p>

                    <button id="ca-gate-google-btn" class="ca-gate-google" onclick="window.caInlineGoogleLogin()" style="width:100%; height:44px; padding:0 16px; border-radius:11px; background:#f5f1eb; color:#14120e; font-weight:700; font-size:0.9rem; border:1px solid rgba(255,255,255,0.2); cursor:pointer; display:flex; align-items:center; justify-content:center; gap:10px; margin-bottom:14px;">
                        <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" width="18" height="18" alt="Google">
                        <span>Continue with Google</span>
                    </button>

                    <div class="ca-gate-divider" style="display:flex; align-items:center; gap:10px; margin:12px 0; color:#6b7280; font-size:0.66rem; font-weight:600; text-transform:uppercase; letter-spacing:0.12em;">
                        <span style="flex:1; height:1px; background:rgba(255,255,255,0.08);"></span>
                        <span>or email</span>
                        <span style="flex:1; height:1px; background:rgba(255,255,255,0.08);"></span>
                    </div>

                    <form onsubmit="window.caInlineEmailLogin(event)" style="display:flex; flex-direction:column; gap:10px; text-align:left;">
                        <input id="ca-gate-email" class="ca-gate-input" type="email" required placeholder="you@example.com" style="width:100%; height:42px; box-sizing:border-box; padding:0 14px; border-radius:10px; background:#090b0f; border:1px solid rgba(255,255,255,0.12); color:#f5f1eb; font-size:0.88rem; outline:none;">
                        <input id="ca-gate-pass" class="ca-gate-input" type="password" required placeholder="Password" style="width:100%; height:42px; box-sizing:border-box; padding:0 14px; border-radius:10px; background:#090b0f; border:1px solid rgba(255,255,255,0.12); color:#f5f1eb; font-size:0.88rem; outline:none;">
                        <button id="ca-gate-submit-btn" class="ca-gate-submit" type="submit" style="width:100%; height:44px; padding:0 16px; border-radius:11px; background:linear-gradient(135deg,#e5c17b 0%,#c79b47 100%); color:#12100c; font-weight:800; font-size:0.9rem; border:none; cursor:pointer; margin-top:4px; box-shadow:0 8px 20px rgba(229,193,123,0.22);">
                            Sign In &amp; Enter Arena →
                        </button>
                    </form>
                    <div id="ca-gate-err" style="margin-top:10px; font-size:12px; color:#f87171; min-height:14px;"></div>
                </div>
            </div>
        `;
    }

    // Mobile Lock Check (Executive Obsidian/Gold & Warm Ivory/Bronze Card)
    if (window.innerWidth <= 768) {
        return `
            <div class="ca-mobile-lock-wrap">
                <div class="ca-mobile-lock-card">
                    <div class="ca-mobile-lock-icon">
                        <i class="fa-solid fa-laptop-code"></i>
                    </div>
                    <div class="ca-mobile-lock-eyebrow">Coding Arena IDE</div>
                    <h2 class="ca-mobile-lock-title">Desktop Experience</h2>
                    <p class="ca-mobile-lock-desc">The Coding Arena is a full-featured IDE designed for a larger screen. Switch to a desktop or laptop to write, compile, and run code smoothly.</p>
                    <div class="ca-mobile-lock-pill">
                        <i class="fa-solid fa-expand"></i> Optimized for Desktop
                    </div>
                    <button type="button" class="ca-mobile-lock-btn" onclick="if(window.renderTabContent){window.renderTabContent('dashboard');}">
                        <i class="fa-solid fa-arrow-left"></i> Back to Dashboard
                    </button>
                </div>
            </div>
        `;
    }

    // Fetch user's current progress + profile name/college in parallel (cached briefly for instant tab switches, timeout-guarded)
    const myUid = window.currentUser.id;
    let userStats = null;
    let userFetchErr = null;
    let myProfileRow = null;
    const isFreshUserCache = window._caUserStatsCache
        && window._caUserStatsCacheId === myUid
        && (Date.now() - (window._caLastUserFetchAt || 0) < 45000);

    if (isFreshUserCache) {
        userStats = window._caUserStatsCache.userStats;
        myProfileRow = window._caUserStatsCache.myProfileRow;
    } else {
        let uFetchTimer = null;
        try {
            const timeoutFallback = new Promise(resolve => {
                uFetchTimer = setTimeout(() => resolve([
                    { data: window._caUserStatsCache?.userStats || null, error: { message: 'timeout' } },
                    { data: window._caUserStatsCache?.myProfileRow || null, error: null }
                ]), 2500);
            });
            const d1Res = await Promise.race([
                caCloudFetch('/api/arena/progress', { method: 'GET' }),
                timeoutFallback
            ]);
            const p = d1Res?.progress || null;
            if (p) {
                userStats = {
                    name: p.name,
                    email: p.email,
                    avatar: p.avatar,
                    collegename: p.college,
                    current_coding_level: p.current_level || 1,
                    coding_xp: p.xp || 0,
                    coding_streak: p.streak || 0,
                    max_coding_streak: p.max_streak || 0,
                    last_coding_date: p.last_coding_date || '',
                    ca_solved_problems: p.solved_ids || [],
                    ca_bookmarks: p.bookmarks || [],
                    badges: p.contest_state ? [p.contest_state] : []
                };
                myProfileRow = { name: p.name, college: p.college };
            }
            window._caUserStatsCacheId = myUid;
            window._caUserStatsCache = { userStats, myProfileRow };
            window._caLastUserFetchAt = Date.now();
        } catch (fetchEx) {
            console.warn('Coding Arena user fetch fallback:', fetchEx);
            userStats = window._caUserStatsCache?.userStats || null;
            myProfileRow = window._caUserStatsCache?.myProfileRow || null;
        } finally {
            if (uFetchTimer) clearTimeout(uFetchTimer);
        }
    }
    
    let currentLevel = Number(window.currentUser.current_coding_level || 1);
    let xp = Number(window.currentUser.coding_xp || 0);
    let streak = Number(window.currentUser.coding_streak || 0);
    let lastDate = '';

    if (userStats) {
        currentLevel = userStats.current_coding_level || 1;
        xp = userStats.coding_xp || 0;
        streak = userStats.coding_streak || 0;
        lastDate = userStats.last_coding_date || '';
        
        // Streak check
        const todayStr = new Date().toDateString();
        if (lastDate && lastDate !== todayStr) {
            const last = new Date(lastDate);
            const today = new Date(todayStr);
            const diffTime = Math.abs(today - last);
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
            
            if (diffDays > 1) {
                // Streak broken (sync in background to Cloudflare D1)
                streak = 0;
                userStats.coding_streak = 0;
                caCloudFetch('/api/arena/sync-state', { method: 'POST', body: JSON.stringify({ streak: 0 }) }).catch(() => {});
            }
        }
        if (window.currentUser) {
            const curEmail = window.currentUser.email || userStats.email || '';
            const emailPrefix = curEmail.includes('@') ? curEmail.split('@')[0].trim().toLowerCase() : '';
            const isWeak = (n) => {
                if (!n || typeof n !== 'string') return true;
                const s = n.trim();
                const l = s.toLowerCase();
                if (!l || ['scholar', 'student', 'user', 'anonymous', 'anonymous user', 'you', 'you (scholar)', 'visitor', 'new user'].includes(l)) return true;
                if (emailPrefix && l === emailPrefix) return true;
                if (!s.includes(' ') && (/[._\d]/.test(s) || l === s)) return true;
                return false;
            };
            const nameCands = [window.currentUser.name, window.currentUser.displayName, myProfileRow?.name, userStats.name];
            const bestName = nameCands.find(c => typeof c === 'string' && c.trim() && !isWeak(c))
                || nameCands.find(c => typeof c === 'string' && c.trim() && c.trim().toLowerCase() !== emailPrefix)
                || nameCands.find(c => typeof c === 'string' && c.trim());
            const bestCollege = window.currentUser.collegeName || window.currentUser.college || myProfileRow?.college || userStats.collegename || '';
            const bestAvatar = [window.currentUser.photo, window.currentUser.avatar, window.currentUser.photoURL]
                .find(v => typeof v === 'string' && v.trim() && v !== 'null' && v !== 'undefined' && !v.startsWith('blob:') && !v.startsWith('data:')) || '';
            const syncPatch = {};
            if (bestName) {
                window.currentUser.name = bestName.trim();
                window.currentUser.displayName = bestName.trim();
                if (bestName.trim() !== (userStats.name || '').trim()) {
                    syncPatch.name = bestName.trim();
                }
            }
            if (bestCollege) {
                window.currentUser.college = bestCollege;
                window.currentUser.collegeName = bestCollege;
                if (bestCollege.trim() !== (userStats.collegename || '').trim()) {
                    syncPatch.college = bestCollege.trim();
                }
            }
            if (bestAvatar && bestAvatar !== (userStats.avatar || '').trim()) {
                syncPatch.avatar = bestAvatar;
            }
            if (Object.keys(syncPatch).length > 0) {
                caCloudFetch('/api/arena/sync-state', { method: 'POST', body: JSON.stringify(syncPatch) }).catch(() => {});
            }
            const prevLocalXp = Number(window.currentUser.coding_xp ?? 0);
            const mergedXp = Math.max(xp, prevLocalXp);
            const mergedLevel = Math.max(currentLevel, Number(window.currentUser.current_coding_level ?? 1));
            window.currentUser.current_coding_level = mergedLevel;
            window.currentUser.coding_xp = mergedXp;
            window.currentUser.coding_streak = streak;
            if (userStats) userStats.coding_xp = mergedXp;
            if (mergedXp > xp && myUid) {
                caCloudFetch('/api/arena/sync-state', {
                    method: 'POST',
                    body: JSON.stringify({ xp: mergedXp, current_level: mergedLevel })
                }).catch(() => {});
            } else if (xp > prevLocalXp) {
                syncCodingStatsToMainDb(mergedXp, streak, mergedLevel);
            }
            try { localStorage.setItem('auth_user_full', JSON.stringify(window.currentUser)); } catch(_) {}
            if (typeof window.updateUserProfileUI === 'function') window.updateUserProfileUI();
        }
        if (lastDate === todayStr) {
            try { localStorage.setItem('ca_daily_last_date_' + myUid, todayStr); } catch(_) {}
        }
    } else if (userFetchErr && userFetchErr.code === 'PGRST116') {
        caCloudFetch('/api/arena/sync-state', { method: 'POST', body: JSON.stringify({ current_level: 1, xp: 0, streak: 0, max_streak: 0 }) }).catch(() => {});
    }

    const todayStr = new Date().toDateString();
    const isDoneToday = (lastDate === todayStr);
    
    const adminEmails = ['tanishqagrawal1103@gmail.com', 'skilmatrix3@gmail.com'];
    const userEmail = (window.currentUser?.email || window.currentUser?.user_metadata?.email || '').toLowerCase();
    const isAdmin = window.currentUser?.role === 'admin' || window.currentUser?.role === 'co-admin' || adminEmails.includes(userEmail);

    const myId = window.currentUser?.id || 'me';
    let solvedArr = [];
    try {
        solvedArr = JSON.parse(localStorage.getItem('ca_solved_problems_' + myId) || '[]');
        if (userStats && userStats.ca_solved_problems) {
            const cloudSolved = typeof userStats.ca_solved_problems === 'string' ? JSON.parse(userStats.ca_solved_problems) : userStats.ca_solved_problems;
            if (Array.isArray(cloudSolved)) {
                solvedArr = Array.from(new Set([...solvedArr, ...cloudSolved]));
                localStorage.setItem('ca_solved_problems_' + myId, JSON.stringify(solvedArr));
            }
        }
        // One-time migration of pre-shuffle solved array positions -> exact new question positions
        const migKey = 'ca_solved_migrated_v2_' + myId;
        if (localStorage.getItem(migKey) !== '1') {
            if (solvedArr.length > 0 && codingProblems.length > 0) {
                const perm = Array.from({ length: codingProblems.length }, (_, k) => k);
                const rng = caMulberry32(20261219);
                for (let k = perm.length - 1; k > 0; k--) {
                    const j = Math.floor(rng() * (k + 1));
                    [perm[k], perm[j]] = [perm[j], perm[k]];
                }
                const oldToNew = {};
                for (let ni = 0; ni < perm.length; ni++) oldToNew[perm[ni]] = ni;
                solvedArr = Array.from(new Set(
                    solvedArr.map(oi => (oldToNew[oi] !== undefined ? oldToNew[oi] : oi))
                        .filter(ni => Number.isInteger(ni) && ni >= 0 && ni < codingProblems.length)
                ));
                localStorage.setItem('ca_solved_problems_' + myId, JSON.stringify(solvedArr));
                if (myId !== 'me') {
                    caCloudFetch('/api/arena/sync-state', {
                        method: 'POST',
                        body: JSON.stringify({ solved_ids: solvedArr })
                    }).catch(() => {});
                }
            }
            localStorage.setItem(migKey, '1');
        }
        if (userStats && userStats.ca_bookmarks) {
            const cloudBookmarks = typeof userStats.ca_bookmarks === 'string' ? JSON.parse(userStats.ca_bookmarks) : userStats.ca_bookmarks;
            if (Array.isArray(cloudBookmarks)) {
                window.caBookmarks = Array.from(new Set([...(window.caBookmarks || []), ...cloudBookmarks]));
                localStorage.setItem('ca_bookmarks', JSON.stringify(window.caBookmarks));
            }
        }
    } catch(e) {}
    window.caSolvedProblems = solvedArr;
    caInitMonthlyContestState(myId, userStats);

    const unsolvedIndices = codingProblems.map((_, idx) => idx).filter(idx => !solvedArr.includes(idx));
    
    const activeKey = 'ca_daily_active_' + myId;
    const lastDateKey = 'ca_daily_last_date_' + myId;
    
    let storedActive = localStorage.getItem(activeKey);
    let todayIdx = storedActive !== null ? parseInt(storedActive) : -1;
    let lastDailyDate = localStorage.getItem(lastDateKey);
    
    let needsNewDaily = false;
    if (todayIdx < 0 || todayIdx >= codingProblems.length || isNaN(todayIdx)) {
        needsNewDaily = true;
    } else if (solvedArr.includes(todayIdx) && lastDailyDate !== todayStr) {
        // Active problem is solved, and it wasn't solved today. Generate a new one.
        needsNewDaily = true;
    }
    
    if (needsNewDaily && lastDailyDate !== todayStr) {
        if (unsolvedIndices.length > 0) {
            todayIdx = unsolvedIndices[Math.floor(Math.random() * unsolvedIndices.length)];
        } else {
            todayIdx = Math.floor(Math.random() * codingProblems.length);
        }
        try { localStorage.setItem(activeKey, todayIdx.toString()); } catch(e) {}
    }
    
    window.caTodayIdx = todayIdx;

    window.exitCodingArena = function() {
        const sidebar = document.querySelector('.sidebar');
        const topBar = document.querySelector('.top-bar');
        if (sidebar) sidebar.style.display = '';
        if (topBar) topBar.style.display = '';
        const mainContent = document.querySelector('.main-content');
        if (mainContent && mainContent.dataset.origPadding !== undefined) {
            mainContent.style.padding = mainContent.dataset.origPadding;
            mainContent.style.maxWidth = '';
            mainContent.style.width = '';
            mainContent.style.overflowX = '';
        }
        if (window.renderTabContent) window.renderTabContent('overview');
        else if (window.location) window.location.reload();
    };

    if (window.caActiveProblemIndex === null) {
        // HIDE main app sidebar and top-bar in Coding Arena for full-screen immersive view
        setTimeout(() => {
            const sidebar = document.querySelector('.sidebar');
            const topBar = document.querySelector('.top-bar');
            if (sidebar) sidebar.style.display = 'none';
            if (topBar) topBar.style.display = 'none';
            
            const mainContent = document.querySelector('.main-content');
            if (mainContent) {
                if (mainContent.dataset.origPadding === undefined) {
                    mainContent.dataset.origPadding = mainContent.style.padding || '';
                }
                mainContent.style.padding = '0';
                mainContent.style.maxWidth = '100%';
                mainContent.style.width = '100%';
                mainContent.style.overflowX = 'hidden';
            }
        }, 10);

        // --- Render EXPLORER ---
        window.caCurrentLevel = currentLevel;
        window.caTodayIdx = todayIdx;
        window.caIsDoneToday = isDoneToday;
        window.caIsAdmin = isAdmin;

        window.caLbMode = window.caLbMode || 'monthly';
        window._caLbCacheByMode = window._caLbCacheByMode || {};
        window.formatCaMonthLabel = function(mk) {
            if (!mk || !/^\d{4}-\d{2}$/.test(mk)) return mk || 'Current Month';
            const [y, m] = mk.split('-').map(Number);
            const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            return `${names[(m - 1) % 12] || ''} ${y}`;
        };
        window.renderCaLbViews = function() {
            const mode = window.caLbMode || 'monthly';
            const isMonthly = mode === 'monthly';
            const isGlobal = mode === 'global';

            const headerCard = document.getElementById('ca-lb-header-card');
            if (headerCard) {
                headerCard.style.borderColor = isMonthly ? 'rgba(245,158,11,0.3)' : (isGlobal ? 'rgba(56,189,248,0.3)' : 'rgba(52,211,153,0.3)');
                headerCard.style.background = isMonthly
                    ? 'linear-gradient(135deg, rgba(245,158,11,0.09) 0%, rgba(18,20,27,0.96) 55%, #0b0d11 100%)'
                    : (isGlobal
                        ? 'linear-gradient(135deg, rgba(56,189,248,0.09) 0%, rgba(18,20,27,0.96) 55%, #0b0d11 100%)'
                        : 'linear-gradient(135deg, rgba(52,211,153,0.09) 0%, rgba(18,20,27,0.96) 55%, #0b0d11 100%)');
            }

            const podiumEl = document.getElementById('ca-lb-podium');
            if (podiumEl && window.getCaLbPodiumHTML) {
                const pHtml = window.getCaLbPodiumHTML();
                podiumEl.innerHTML = pHtml;
                podiumEl.style.display = (mode === 'winners' || !pHtml) ? 'none' : 'grid';
            }
            const myStripEl = document.getElementById('ca-lb-my-strip');
            if (myStripEl && window.getCaLbMyStripHTML) {
                myStripEl.innerHTML = window.getCaLbMyStripHTML();
            }
            const colSolved = document.getElementById('ca-lb-col-solved');
            if (colSolved) colSolved.textContent = isMonthly ? 'Monthly Solved' : 'All-Time Solved';
            const colXp = document.getElementById('ca-lb-col-xp');
            if (colXp) colXp.textContent = isMonthly ? 'Monthly XP' : 'Lifetime XP';
            const footerNote = document.getElementById('ca-lb-footer-note');
            if (footerNote) {
                footerNote.innerHTML = isMonthly
                    ? '<i class="fa-solid fa-crown" style="color:#fbbf24;margin-right:6px;"></i>Monthly Season · Top 3 coders automatically win <strong style="color:#fbbf24;">1 Month Free Premium Scholar</strong> at month-end'
                    : '<i class="fa-solid fa-globe" style="color:#38bdf8;margin-right:6px;"></i>Global All-Time Hall · Showing the <strong style="color:#e4e4e7;">Top 20</strong> lifetime coders';
            }

            const tbody = document.getElementById('ca-leaderboard-tbody');
            if (tbody && window.getCaLeaderboardHTML) {
                tbody.innerHTML = window.getCaLeaderboardHTML();
                if (typeof window.hydrateMissingLbAvatars === 'function') window.hydrateMissingLbAvatars();
            }
            const winnersWrap = document.getElementById('ca-lb-winners-wrap');
            if (winnersWrap && mode === 'winners') {
                winnersWrap.innerHTML = window.getCaPastWinnersHTML();
            }
            const winnersEl = document.getElementById('ca-lb-last-winners');
            if (winnersEl) {
                winnersEl.style.display = 'none';
                winnersEl.innerHTML = '';
            }
            const countdownEl = document.getElementById('ca-lb-countdown');
            if (countdownEl) {
                if (isMonthly && window.caLbMeta?.monthEndsAt) {
                    const diffMs = Math.max(0, new Date(window.caLbMeta.monthEndsAt).getTime() - Date.now());
                    const d = Math.floor(diffMs / 86400000);
                    const h = Math.floor((diffMs % 86400000) / 3600000);
                    countdownEl.style.background = 'rgba(245,158,11,0.14)';
                    countdownEl.style.borderColor = 'rgba(245,158,11,0.35)';
                    countdownEl.style.color = '#fde68a';
                    countdownEl.textContent = `⏳ ${d}d ${h}h left`;
                } else if (isGlobal) {
                    countdownEl.style.background = 'rgba(56,189,248,0.12)';
                    countdownEl.style.borderColor = 'rgba(56,189,248,0.32)';
                    countdownEl.style.color = '#7dd3fc';
                    countdownEl.textContent = '🌐 All-Time';
                } else {
                    countdownEl.style.background = 'rgba(52,211,153,0.12)';
                    countdownEl.style.borderColor = 'rgba(52,211,153,0.32)';
                    countdownEl.style.color = '#6ee7b7';
                    countdownEl.textContent = '🎖️ Champions';
                }
            }
        };
        window.getCaPastWinnersHTML = function() {
            const list = window.caLbMeta?.pastWinners || [];
            if (!list.length) {
                return `<div style="padding:3.5rem 1.5rem;text-align:center;color:#94a3b8;">
                    <div style="width:56px;height:56px;margin:0 auto 0.9rem;border-radius:16px;background:rgba(245,158,11,0.1);border:1px solid rgba(245,158,11,0.3);display:flex;align-items:center;justify-content:center;font-size:1.6rem;">🏆</div>
                    <div style="font-size:1.05rem;font-weight:800;color:#f4f4f5;margin-bottom:6px;">First Monthly Season in Progress</div>
                    <div style="font-size:0.82rem;color:#71717a;max-width:440px;margin:0 auto;line-height:1.55;">At month-end, the Top 3 coders automatically receive <strong style="color:#34d399;">1 Month Free Premium Scholar</strong> and appear here in the Hall of Fame.</div>
                </div>`;
            }
            const escW = (v) => String(v || '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
            const grouped = new Map();
            for (const w of list) {
                if (!grouped.has(w.month_key)) grouped.set(w.month_key, []);
                grouped.get(w.month_key).push(w);
            }
            const totalSeasons = grouped.size;
            const totalWinners = list.length;
            const tierMeta = {
                1: { order: 2, label: '#1 CHAMPION', icon: '👑', color: '#fbbf24', border: 'rgba(251,191,36,0.42)', bg: 'linear-gradient(165deg, rgba(245,158,11,0.16) 0%, #0b0d11 72%)', avatarBg: 'rgba(245,158,11,0.2)', pad: '1.1rem 1rem' },
                2: { order: 1, label: '#2 SILVER', icon: '🥈', color: '#cbd5e1', border: 'rgba(203,213,225,0.28)', bg: 'linear-gradient(165deg, rgba(203,213,225,0.09) 0%, #0b0d11 72%)', avatarBg: 'rgba(148,163,184,0.18)', pad: '0.95rem 0.95rem' },
                3: { order: 3, label: '#3 BRONZE', icon: '🥉', color: '#fb923c', border: 'rgba(251,146,60,0.28)', bg: 'linear-gradient(165deg, rgba(249,115,22,0.09) 0%, #0b0d11 72%)', avatarBg: 'rgba(249,115,22,0.18)', pad: '0.95rem 0.95rem' }
            };

            let html = `<div style="display:flex;flex-direction:column;gap:1.1rem;padding:1.15rem 1.25rem;">
                <!-- HALL OF FAME SUMMARY BAR -->
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:0.75rem;">
                    <div style="background:#101319;border:1px solid rgba(255,255,255,0.07);border-radius:11px;padding:0.75rem 0.95rem;">
                        <div style="font-size:0.62rem;color:#71717a;font-weight:700;text-transform:uppercase;letter-spacing:0.7px;">Seasons Crowned</div>
                        <div style="font-size:1.15rem;font-weight:800;color:#f4f4f5;font-family:'JetBrains Mono',monospace;margin-top:2px;">${totalSeasons}</div>
                    </div>
                    <div style="background:#101319;border:1px solid rgba(255,255,255,0.07);border-radius:11px;padding:0.75rem 0.95rem;">
                        <div style="font-size:0.62rem;color:#71717a;font-weight:700;text-transform:uppercase;letter-spacing:0.7px;">Champions Awarded</div>
                        <div style="font-size:1.15rem;font-weight:800;color:#fbbf24;font-family:'JetBrains Mono',monospace;margin-top:2px;">${totalWinners}</div>
                    </div>
                    <div style="background:#101319;border:1px solid rgba(255,255,255,0.07);border-radius:11px;padding:0.75rem 0.95rem;">
                        <div style="font-size:0.62rem;color:#71717a;font-weight:700;text-transform:uppercase;letter-spacing:0.7px;">Monthly Reward</div>
                        <div style="font-size:0.92rem;font-weight:800;color:#34d399;margin-top:4px;">1 Mo Free Scholar Pro</div>
                    </div>
                </div>`;

            for (const [mk, winners] of grouped.entries()) {
                const sorted = [...winners].sort((a, b) => Number(a.rank) - Number(b.rank));
                const awardedAtRaw = sorted[0]?.granted_at;
                const awardedDate = awardedAtRaw ? new Date(awardedAtRaw).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
                html += `<div style="background:#0e1117;border:1px solid rgba(255,255,255,0.085);border-radius:14px;padding:1rem 1.15rem;box-shadow:0 12px 30px rgba(0,0,0,0.35);">
                    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;padding-bottom:0.85rem;margin-bottom:0.95rem;border-bottom:1px solid rgba(255,255,255,0.06);">
                        <div style="display:flex;align-items:center;gap:10px;">
                            <span style="width:32px;height:32px;border-radius:9px;background:rgba(52,211,153,0.12);border:1px solid rgba(52,211,153,0.28);display:flex;align-items:center;justify-content:center;font-size:0.95rem;">🏆</span>
                            <div>
                                <div style="font-size:0.96rem;font-weight:800;color:#f4f4f5;letter-spacing:-0.2px;">${escW(window.formatCaMonthLabel(mk))} Champions</div>
                                <div style="font-size:0.68rem;color:#71717a;">Top 3 Monthly Season Finalists${awardedDate ? ` · Awarded ${escW(awardedDate)}` : ''}</div>
                            </div>
                        </div>
                        <span style="font-size:0.68rem;font-weight:700;color:#34d399;background:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.28);padding:4px 10px;border-radius:999px;">✓ Rewards Granted</span>
                    </div>
                    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:0.8rem;align-items:end;">
                        ${sorted.map(w => {
                            const rk = Number(w.rank) || 0;
                            const m = tierMeta[rk] || { order: rk + 3, label: `RANK #${rk}`, icon: '🏅', color: '#94a3b8', border: 'rgba(255,255,255,0.1)', bg: '#101319', avatarBg: 'rgba(255,255,255,0.08)', pad: '0.9rem' };
                            const initial = escW((String(w.name || 'S').trim()[0] || 'S').toUpperCase());
                            const xpFormatted = Number(w.monthly_xp || 0).toLocaleString();
                            // Resolve real profile photo (direct field first, then fallback to cached Global/Monthly leaderboard)
                            let avatarUrl = String(w.avatar || w.avatar_url || w.photo || '').trim();
                            if (!avatarUrl && window._caLbCacheByMode) {
                                const pool = []
                                    .concat(window._caLbCacheByMode.global?.data || [])
                                    .concat(window._caLbCacheByMode.monthly?.data || []);
                                const wUid = String(w.uid || w.user_uid || w.firebase_uid || '').trim();
                                const wName = String(w.name || '').trim().toLowerCase();
                                const match = pool.find(u =>
                                    (wUid && String(u.uid || u.id || u.firebase_uid || '').trim() === wUid) ||
                                    (wName && String(u.name || u.full_name || '').trim().toLowerCase() === wName)
                                );
                                if (match) avatarUrl = String(match.avatar || match.avatar_url || match.photo || '').trim();
                            }
                            const avSize = rk === 1 ? 42 : 36;
                            const avatarInner = avatarUrl
                                ? `<img src="${escW(avatarUrl)}" alt="${escW(w.name || 'Winner')}" referrerpolicy="no-referrer" loading="lazy" decoding="async" style="width:100%;height:100%;object-fit:cover;border-radius:50%;display:block;" onerror="this.remove();this.parentElement.textContent='${initial}';">`
                                : initial;
                            return `<div style="order:${m.order};background:${m.bg};border:1px solid ${m.border};border-radius:12px;padding:${m.pad};display:flex;flex-direction:column;gap:0.75rem;box-shadow:inset 0 1px 0 rgba(255,255,255,0.05);">
                                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                                    <span style="font-size:0.62rem;font-weight:800;letter-spacing:0.7px;color:${m.color};background:rgba(255,255,255,0.05);border:1px solid ${m.border};padding:2px 8px;border-radius:999px;">${m.icon} ${m.label}</span>
                                    <span style="font-size:0.62rem;font-weight:700;color:#34d399;">🎁 1 Mo Pro</span>
                                </div>
                                <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                                    <div style="width:${avSize}px;height:${avSize}px;border-radius:50%;background:${m.avatarBg};border:1.5px solid ${m.color};color:${m.color};font-weight:800;font-size:${rk === 1 ? '1rem' : '0.88rem'};display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden;">${avatarInner}</div>
                                    <div style="min-width:0;flex:1;">
                                        <div style="font-size:${rk === 1 ? '0.95rem' : '0.86rem'};font-weight:800;color:#f4f4f5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escW(w.name)}</div>
                                        <div style="font-size:0.68rem;color:#8e95a2;margin-top:1px;">Official Certificate Issued</div>
                                    </div>
                                </div>
                                <div style="display:flex;justify-content:space-between;align-items:center;padding-top:0.55rem;border-top:1px solid rgba(255,255,255,0.06);">
                                    <span style="font-size:0.65rem;color:#71717a;text-transform:uppercase;font-weight:700;">Season Score</span>
                                    <span style="font-family:'JetBrains Mono',monospace;font-size:0.86rem;font-weight:800;color:${m.color};">${xpFormatted} XP</span>
                                </div>
                            </div>`;
                        }).join('')}
                    </div>
                </div>`;
            }
            html += `</div>`;
            return html;
        };
        window.switchCaLbMode = function(mode) {
            const nextMode = mode === 'global' ? 'global' : (mode === 'winners' ? 'winners' : 'monthly');
            if (window.caLbMode === nextMode && document.getElementById('ca-lb-tab-' + nextMode)?.dataset?.active === '1') return;
            window.caLbMode = nextMode;
            window._caLbSwitchSeq = (window._caLbSwitchSeq || 0) + 1;
            window.caLbVisibleLimit = 25;
            const seq = window._caLbSwitchSeq;

            const btns = [
                { id: 'ca-lb-tab-monthly', active: nextMode === 'monthly', bg: 'rgba(245,158,11,0.16)', color: '#fbbf24', border: 'rgba(245,158,11,0.48)' },
                { id: 'ca-lb-tab-global', active: nextMode === 'global', bg: 'rgba(56,189,248,0.16)', color: '#38bdf8', border: 'rgba(56,189,248,0.48)' },
                { id: 'ca-lb-tab-winners', active: nextMode === 'winners', bg: 'rgba(52,211,153,0.16)', color: '#34d399', border: 'rgba(52,211,153,0.48)' }
            ];
            for (const b of btns) {
                const el = document.getElementById(b.id);
                if (!el) continue;
                el.dataset.active = b.active ? '1' : '0';
                el.style.background = b.active ? b.bg : 'transparent';
                el.style.color = b.active ? b.color : '#94a3b8';
                el.style.borderColor = b.active ? b.border : 'transparent';
            }
            const titleEl = document.getElementById('ca-lb-title');
            const subEl = document.getElementById('ca-lb-subtitle');
            if (titleEl) {
                titleEl.textContent = nextMode === 'monthly'
                    ? `Monthly Coder Leaderboard (${window.formatCaMonthLabel(window.caLbMeta?.monthKey)})`
                    : (nextMode === 'global' ? 'Global All-Time Leaderboard' : 'Previous Monthly Champions');
            }
            if (subEl) {
                subEl.textContent = nextMode === 'monthly'
                    ? 'Top 3 coders at month-end automatically win 1 Month Free Premium Scholar!'
                    : (nextMode === 'global'
                        ? 'All-time Top 20 coders globally · Ranked by total Coding XP, solved problems, and streak.'
                        : 'Month-wise Hall of Fame · Previous winners stay visible until new month-end champions are crowned.');
            }
            const podiumEl = document.getElementById('ca-lb-podium');
            const tableWrap = document.getElementById('ca-lb-table-wrap');
            const winnersWrap = document.getElementById('ca-lb-winners-wrap');
            if (podiumEl) podiumEl.style.display = nextMode === 'winners' ? 'none' : 'grid';
            if (tableWrap) tableWrap.style.display = nextMode === 'winners' ? 'none' : 'flex';
            if (winnersWrap) winnersWrap.style.display = nextMode === 'winners' ? 'block' : 'none';

            const modeCached = window._caLbCacheByMode?.[nextMode];
            if (modeCached) {
                window.caLeaderboardData = modeCached.data;
                window.caLbMeta = modeCached.meta;
                window._caLeaderboardLoading = false;
                window.renderCaLbViews();
                if (Date.now() - modeCached.fetchedAt > 15000) {
                    window.fetchCaLeaderboard(true, nextMode).then(() => {
                        if (window._caLbSwitchSeq === seq && window.caLbMode === nextMode) window.renderCaLbViews();
                    });
                }
            } else {
                window.caLeaderboardData = [];
                window._caLeaderboardLoading = true;
                window.renderCaLbViews();
                window.fetchCaLeaderboard(true, nextMode).then(() => {
                    if (window._caLbSwitchSeq === seq && window.caLbMode === nextMode) window.renderCaLbViews();
                });
            }
        };

        window.fetchCaLeaderboard = async function(forceRefresh, modeOverride) {
            const rawM = modeOverride || window.caLbMode || 'monthly';
            const mode = rawM === 'global' ? 'global' : (rawM === 'winners' ? 'winners' : 'monthly');
            window.caLbMode = mode;
            if (!forceRefresh && window._caLbPromise && window._caLbModeFetching === mode) return window._caLbPromise;
            if (!forceRefresh && window._caLbModeFetched === mode && Array.isArray(window.caLeaderboardData) && window.caLeaderboardData.length > 0 && (Date.now() - (window._caLbFetchedAt || 0) < 15000)) {
                return window.caLeaderboardData;
            }
            window._caLeaderboardLoading = true;
            window._caLbModeFetching = mode;
            window._caLbPromise = (async () => {
                let lbData = [];
                const parseSolvedCount = (caSolvedField, levelField, isMonthlyMode) => {
                    let parsedCount = 0;
                    try {
                        if (caSolvedField) {
                            const arr = typeof caSolvedField === 'string' ? JSON.parse(caSolvedField) : caSolvedField;
                            if (Array.isArray(arr)) parsedCount = new Set(arr).size;
                        }
                    } catch(e) {}
                    if (isMonthlyMode) return parsedCount;
                    if (parsedCount > 0) return parsedCount;
                    return Math.max(0, (levelField || 1) - 1);
                };
                const isHandleOrWeakName = (n, em) => {
                    if (!n || typeof n !== 'string') return true;
                    const s = n.trim();
                    const l = s.toLowerCase();
                    if (!l || ['scholar', 'student', 'user', 'anonymous', 'anonymous user', 'you', 'you (scholar)', 'visitor', 'new user', 'skil matrix'].includes(l)) return true;
                    if (em && l === em.split('@')[0].trim().toLowerCase()) return true;
                    if (!s.includes(' ') && (/[._\d]/.test(s) || l === s)) return true;
                    return false;
                };
                const toProperCaName = (raw, em) => {
                    if (typeof window.formatProperName === 'function') return window.formatProperName(raw, em);
                    let s = typeof raw === 'string' ? raw.trim() : '';
                    if (!s && em && typeof em === 'string' && em.includes('@')) s = em.split('@')[0].trim();
                    if (!s) return 'Scholar';
                    if (!s.includes(' ')) s = s.replace(/[._-]+/g, ' ').replace(/\d+$/g, '').trim();
                    return s.replace(/\s+/g, ' ').split(' ').filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ') || 'Scholar';
                };
                const pickCoderDisplayName = (em, ...cands) => {
                    for (const c of cands) { if (typeof c === 'string' && c.trim() && !isHandleOrWeakName(c, em)) return toProperCaName(c, em); }
                    for (const c of cands) { if (typeof c === 'string' && c.trim()) return toProperCaName(c, em); }
                    return toProperCaName('', em);
                };
                try {
                    const lbRes = await caCloudFetch(`/api/arena/leaderboard?mode=${encodeURIComponent(mode)}`, { method: 'GET', requireAuth: false });
                    window.caLbMeta = {
                        mode,
                        monthKey: lbRes?.monthKey || '',
                        prevMonthKey: lbRes?.prevMonthKey || '',
                        latestWinnersMonth: lbRes?.latestWinnersMonth || '',
                        monthEndsAt: lbRes?.monthEndsAt || '',
                        lastMonthWinners: Array.isArray(lbRes?.lastMonthWinners) ? lbRes.lastMonthWinners : [],
                        pastWinners: Array.isArray(lbRes?.pastWinners) ? lbRes.pastWinners : []
                    };
                    const topCoders = lbRes?.leaderboard || [];
                    if (topCoders.length > 0) {
                        lbData = topCoders.map(u => {
                            const rawSolved = parseSolvedCount(u.solved_ids, u.current_level, mode === 'monthly');
                            const xpNum = Number(u.xp) || 0;
                            const resolvedSolved = rawSolved;
                            return {
                                id: u.user_id,
                                name: pickCoderDisplayName('', u.name),
                                avatar: u.avatar || '',
                                college: u.college || '',
                                solved: resolvedSolved,
                                streak: u.streak || 0,
                                xp: xpNum
                            };
                        });
                    }
                } catch (err) {
                    console.warn('Could not fetch leaderboard from arena-api, falling back to main D1:', err);
                }
                if (lbData.length === 0 && mode === 'global') {
                    try {
                        const { dbClient } = await import('./db-client.js?v=1.0');
                        const { data: usersRows, error: uErr } = await dbClient
                            .from('users')
                            .select('uid, full_name, avatar_url, college_name, coding_xp, coding_streak')
                            .gt('coding_xp', 0)
                            .order('coding_xp', { ascending: false })
                            .limit(200);
                        if (!uErr && Array.isArray(usersRows) && usersRows.length > 0) {
                            lbData = usersRows.map(u => {
                                const xpNum = Number(u.coding_xp) || 0;
                                return {
                                    id: u.uid || u.id,
                                    name: pickCoderDisplayName('', u.full_name || u.name),
                                    avatar: u.avatar_url || u.avatar || '',
                                    college: u.college_name || u.collegename || '',
                                    solved: 0,
                                    streak: Number(u.coding_streak) || 0,
                                    xp: xpNum
                                };
                            });
                        }
                    } catch (fbErr) {
                        console.warn('Fallback main D1 leaderboard fetch failed:', fbErr);
                    }
                }
                const _resolveMyId = () => {
                    const cu = window.currentUser;
                    if (cu && !cu.isGuest && (cu.uid || cu.id)) return cu.uid || cu.id;
                    const fbUid = window.firebaseServices?.auth?.currentUser?.uid || window.auth?.currentUser?.uid;
                    if (fbUid) return fbUid;
                    try {
                        const stored = JSON.parse(localStorage.getItem('auth_user_full') || 'null');
                        if (stored && !stored.isGuest && (stored.uid || stored.id)) return stored.uid || stored.id;
                    } catch (_) {}
                    return 'me';
                };
                const myId = _resolveMyId();
                const myEmail = window.currentUser?.email || window.firebaseServices?.auth?.currentUser?.email || '';
                const existingMe = lbData.find(u => u.id === myId);
                const myName = pickCoderDisplayName(
                    myEmail,
                    window.currentUser?.name,
                    window.currentUser?.displayName,
                    window.currentUser?.user_metadata?.full_name,
                    existingMe?.name
                );
                const myCollege = window.currentUser?.collegeName || window.currentUser?.college || window.currentUser?.user_metadata?.college || existingMe?.college || '';
                const fbAuthUser = window.firebaseServices?.auth?.currentUser;
                const fbGoogleAv = fbAuthUser?.photoURL || fbAuthUser?.providerData?.find(p => p.providerId === 'google.com')?.photoURL || '';
                const myAvCands = [window.currentUser?.photo, window.currentUser?.avatar, window.currentUser?.photoURL, existingMe?.avatar, fbGoogleAv]
                    .map(v => (typeof v === 'string' ? v.trim() : ''))
                    .filter(Boolean);
                const myAvatar = myAvCands.find(v => v.startsWith('http') || v.startsWith('data:')) || '';
                const mySolved = mode === 'monthly'
                    ? (existingMe?.solved || 0)
                    : (window.caSolvedProblems ? window.caSolvedProblems.length : Math.max(0, (window.caCurrentLevel || 1) - 1));
                const myXp = mode === 'monthly'
                    ? (existingMe?.xp || 0)
                    : Number(window.currentUser?.coding_xp ?? 0);
                const myStreak = Number(window.currentUser?.coding_streak ?? 0);
                if (!existingMe) {
                    if (mode === 'global' || myXp > 0) {
                        lbData.push({ id: myId, name: myName, avatar: myAvatar, college: myCollege, solved: mySolved, streak: myStreak, xp: myXp, isMe: true });
                    }
                } else {
                    existingMe.name = myName;
                    if (myAvatar) existingMe.avatar = myAvatar;
                    existingMe.college = myCollege;
                    existingMe.solved = Math.max(existingMe.solved || 0, mySolved);
                    existingMe.xp = Math.max(existingMe.xp || 0, myXp);
                    existingMe.streak = Math.max(existingMe.streak || 0, myStreak);
                    existingMe.isMe = true;
                }
                lbData.sort((a, b) => (b.xp - a.xp) || (b.solved - a.solved) || (b.streak - a.streak));
                window.caLeaderboardData = lbData;
                window._caLbModeFetched = mode;
                window._caLbFetchedAt = Date.now();
                window._caLeaderboardLoading = false;
                window._caLbCacheByMode = window._caLbCacheByMode || {};
                window._caLbCacheByMode[mode] = {
                    data: lbData,
                    meta: window.caLbMeta,
                    fetchedAt: Date.now()
                };

                if (window.caLbMode === mode) {
                    window.renderCaLbViews();
                }
                const newRankIdx = lbData.findIndex(u => u.isMe || u.id === myId);
                const rankEl = document.getElementById('ca-nav-rank');
                if (rankEl && newRankIdx >= 0) rankEl.textContent = String(newRankIdx + 1);
                const streakEl = document.getElementById('ca-nav-streak');
                if (streakEl && existingMe) streakEl.textContent = String(existingMe.streak);
                return lbData;
            })().finally(() => {
                window._caLeaderboardLoading = false;
                window._caLbPromise = null;
            });
            return window._caLbPromise;
        };

        // Load leaderboard non-blockingly so Coding Arena opens immediately
        window.fetchCaLeaderboard(window.caFilterTab === 'leaderboards').catch(() => {});

        const lbData = window.caLeaderboardData || [];
        const myId = (window.currentUser && !window.currentUser.isGuest && (window.currentUser.uid || window.currentUser.id))
            || window.firebaseServices?.auth?.currentUser?.uid
            || window.auth?.currentUser?.uid
            || 'me';
        const myRankIdx = lbData.findIndex(u => u.isMe || u.id === myId);
        const myRank = myRankIdx >= 0 ? myRankIdx + 1 : '—';

        // Handled above

        return `
        <div class="ca-explorer-container fade-in" style="padding: 0.75rem 1.15rem; width: 100%; max-width: 100%; margin: 0 auto; color: #f4f4f5; height: 100vh; max-height: 100vh; overflow: hidden; display: flex; flex-direction: column; box-sizing: border-box; background: radial-gradient(ellipse 85% 45% at 50% -10%, rgba(245, 158, 11, 0.045), transparent 70%), #060709;">
            
            <!-- OBSIDIAN PRO STUDIO STYLES -->
            <style id="ca-leetcode-styles">
                body:has(.ca-explorer-container),
                body:has(.ca-explorer-container) .dashboard-container,
                body:has(.ca-explorer-container) .main-content,
                body:has(.ca-explorer-container) #tab-content,
                body:has(.coding-arena-container),
                body:has(.coding-arena-container) .dashboard-container,
                body:has(.coding-arena-container) .main-content,
                body:has(.coding-arena-container) #tab-content {
                    background: #060709 !important;
                    padding: 0 !important;
                    margin: 0 !important;
                    max-width: 100% !important;
                    width: 100% !important;
                }
                .ca-explorer-container *::-webkit-scrollbar, .ca-left-sidebar::-webkit-scrollbar, #ca-problems-table-body::-webkit-scrollbar { width: 6px; height: 6px; }
                .ca-explorer-container *::-webkit-scrollbar-track, .ca-left-sidebar::-webkit-scrollbar-track, #ca-problems-table-body::-webkit-scrollbar-track { background: transparent; }
                .ca-explorer-container *::-webkit-scrollbar-thumb, .ca-left-sidebar::-webkit-scrollbar-thumb, #ca-problems-table-body::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 10px; }
                .ca-explorer-container *::-webkit-scrollbar-thumb:hover, .ca-left-sidebar::-webkit-scrollbar-thumb:hover, #ca-problems-table-body::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,0.2); }
                
                .ca-app-layout {
                    display: flex;
                    gap: 1.15rem;
                    align-items: stretch;
                    flex: 1;
                    min-height: 0;
                    overflow: hidden;
                }
                .ca-left-sidebar {
                    width: 248px;
                    flex-shrink: 0;
                    height: 100%;
                    overflow-y: auto;
                    overflow-x: hidden;
                    background: linear-gradient(180deg, rgba(14, 16, 22, 0.96), rgba(9, 11, 15, 0.98));
                    border: 1px solid rgba(255, 255, 255, 0.075);
                    border-radius: 14px;
                    padding: 0.95rem 0.9rem;
                    display: flex;
                    flex-direction: column;
                    gap: 0.65rem;
                    box-shadow: 0 14px 36px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.04);
                }
                .ca-main-area {
                    flex: 1;
                    min-width: 0;
                    height: 100%;
                    display: flex;
                    flex-direction: column;
                    overflow-y: auto;
                    overflow-x: hidden;
                    gap: 1rem;
                    padding-right: 12px;
                    box-sizing: border-box;
                }
                .ca-side-item {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding: 8px 12px;
                    border-radius: 9px;
                    color: #8e95a2;
                    font-size: 0.8rem;
                    font-weight: 500;
                    cursor: pointer;
                    transition: all 0.18s ease;
                    border: 1px solid transparent;
                    text-decoration: none;
                    margin-bottom: 1px;
                }
                .ca-side-item:hover {
                    color: #f4f4f5;
                    background: rgba(255,255,255,0.045);
                }
                .ca-side-item.active {
                    background: linear-gradient(90deg, rgba(255, 255, 255, 0.09), rgba(255, 255, 255, 0.03));
                    color: #ffffff;
                    border-color: rgba(255, 255, 255, 0.12);
                    box-shadow: inset 2.5px 0 0 #f59e0b;
                    font-weight: 600;
                }
                .ca-cat-item {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding: 5px 10px;
                    color: #8e95a2;
                    font-size: 0.74rem;
                    cursor: pointer;
                    border-radius: 7px;
                    transition: all 0.18s ease;
                    border: 1px solid transparent;
                }
                .ca-cat-item:hover {
                    background: rgba(255,255,255,0.045);
                    color: #f4f4f5;
                }
                .ca-cat-item.active {
                    background: rgba(245, 158, 11, 0.09);
                    border-color: rgba(245, 158, 11, 0.25);
                    color: #fbbf24;
                    font-weight: 600;
                }
                .ca-stat-card {
                    background: #0b0d11;
                    border: 1px solid rgba(255,255,255,0.075);
                    border-radius: 14px;
                    padding: 1.2rem;
                    display: flex;
                    flex-direction: column;
                    justify-content: space-between;
                    transition: transform 0.2s, border-color 0.2s;
                }
                .ca-stat-card:hover {
                    transform: translateY(-3px);
                    border-color: rgba(255,255,255,0.18);
                }
                .ca-page-btn {
                    background: #14171f;
                    border: 1px solid rgba(255,255,255,0.09);
                    color: #a1a1aa;
                    padding: 4px 10px;
                    border-radius: 7px;
                    cursor: pointer;
                    transition: all 0.18s ease;
                    font-size: 0.8rem;
                    font-weight: 500;
                }
                .ca-page-btn:hover:not([disabled]) {
                    border-color: rgba(255,255,255,0.28);
                    color: #ffffff;
                    background: #1c202a;
                }
                .ca-page-btn.active {
                    background: #f4f4f5;
                    border-color: #f4f4f5;
                    color: #09090b;
                    font-weight: 700;
                }
                .ca-table-row:hover {
                    background: rgba(255, 255, 255, 0.035) !important;
                }
                .ca-topic-card, .ca-comp-card {
                    background: linear-gradient(160deg, #101319 0%, #090b0f 100%);
                    border: 1px solid rgba(255,255,255,0.075);
                    border-radius: 14px;
                    padding: 1.25rem;
                    transition: all 0.22s ease;
                    cursor: pointer;
                    box-shadow: inset 0 1px 0 rgba(255,255,255,0.04);
                }
                .ca-topic-card:hover, .ca-comp-card:hover {
                    transform: translateY(-4px);
                    border-color: rgba(255,255,255,0.22);
                    box-shadow: 0 14px 32px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255,255,255,0.08);
                }
                @media (max-width: 1024px) {
                    .ca-app-layout { flex-direction: column; }
                    .ca-left-sidebar { width: 100%; }
                    .ca-hide-md { display: none !important; }
                }
            </style>
            <!-- OBSIDIAN PRO TOP NAVBAR -->
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.1rem; background: linear-gradient(180deg, rgba(16, 18, 24, 0.96), rgba(10, 12, 16, 0.98)); padding: 0.72rem 1.25rem; border-radius: 14px; border: 1px solid rgba(255, 255, 255, 0.08); box-shadow: 0 12px 34px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.05); flex-wrap: wrap; gap: 1rem;">
                <div style="display: flex; align-items: center; gap: 12px;">
                    <button onclick="window.exitCodingArena()" style="background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.09); color: #cbd5e1; padding: 8px 14px; border-radius: 9px; font-weight: 600; font-size: 0.8rem; cursor: pointer; display: flex; align-items: center; gap: 6px; transition: all 0.2s ease;" onmouseover="this.style.background='rgba(239,68,68,0.12)'; this.style.borderColor='rgba(239,68,68,0.35)'; this.style.color='#fca5a5'" onmouseout="this.style.background='rgba(255,255,255,0.04)'; this.style.borderColor='rgba(255,255,255,0.09)'; this.style.color='#cbd5e1'"><i class="fa-solid fa-arrow-left"></i> Exit</button>
                    
                    <div style="display: flex; align-items: center; gap: 11px; padding: 4px 10px 4px 6px;">
                        <div style="width: 34px; height: 34px; border-radius: 9px; background: linear-gradient(145deg, #1b1e26, #0d0f14); border: 1px solid rgba(245, 158, 11, 0.35); display: flex; align-items: center; justify-content: center; font-size: 0.95rem; color: #fbbf24; font-weight: 800; box-shadow: 0 4px 14px rgba(245, 158, 11, 0.12);"><i class="fa-solid fa-code"></i></div>
                        <div>
                            <h1 style="font-size: 1.18rem; margin: 0; color: #f8fafc; font-weight: 700; letter-spacing: -0.4px; line-height: 1.15;">Coding Arena</h1>
                        </div>
                    </div>
                </div>

                <div id="ca-search-box" style="display: flex; align-items: center; gap: 10px; background: #07080b; border: 1px solid rgba(255, 255, 255, 0.09); border-radius: 10px; padding: 8px 14px; width: 420px; max-width: 100%; box-shadow: inset 0 2px 6px rgba(0, 0, 0, 0.45); transition: all 0.2s;" onmouseover="this.style.borderColor='rgba(255, 255, 255, 0.22)'" onmouseout="this.style.borderColor='rgba(255, 255, 255, 0.09)'">
                    <i class="fa-solid fa-magnifying-glass" style="color: #71717a; font-size: 0.88rem; flex-shrink: 0;"></i>
                    <input type="text" id="ca-search-input" value="${String(window.caSearchQuery || '').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}" placeholder="Search by title, topic, company or #id..." oninput="window.onCaSearchInput(this.value)" style="background: transparent; border: none; color: #f4f4f5; width: 100%; outline: none; font-size: 0.86rem; font-family: inherit;">
                    ${window.caSearchQuery ? `<i class="fa-solid fa-circle-xmark" onclick="window.onCaSearchInput(''); document.getElementById('ca-search-input').value='';" style="color: #71717a; cursor: pointer; font-size: 0.88rem; flex-shrink: 0;" title="Clear Search"></i>` : ''}
                    <span style="background: rgba(255, 255, 255, 0.05); color: #a1a1aa; font-size: 0.68rem; padding: 3px 8px; border-radius: 6px; border: 1px solid rgba(255, 255, 255, 0.1); font-family: 'JetBrains Mono', monospace; font-weight: 600; white-space: nowrap; flex-shrink: 0; line-height: 1.2;">Ctrl K</span>
                </div>

                <div style="display: flex; gap: 0.7rem; align-items: center;">
                    <div style="display: flex; align-items: center; gap: 8px; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.07); padding: 6px 12px; border-radius: 9px;">
                        <i class="fa-solid fa-fire" style="color: #f97316; font-size: 0.9rem;"></i>
                        <div>
                            <div id="ca-nav-streak" style="line-height: 1; color: #f4f4f5; font-weight: 700; font-size: 0.86rem;">${streak}</div>
                            <div style="font-size: 0.6rem; color: #71717a; font-weight: 500; text-transform: uppercase; letter-spacing: 0.4px; margin-top: 2px;">Streak</div>
                        </div>
                    </div>
                    <div style="display: flex; align-items: center; gap: 8px; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.07); padding: 6px 12px; border-radius: 9px;">
                        <i class="fa-solid fa-trophy" style="color: #fbbf24; font-size: 0.86rem;"></i>
                        <div>
                            <div id="ca-nav-rank" style="line-height: 1; color: #f4f4f5; font-weight: 700; font-size: 0.86rem;">${myRank}</div>
                            <div style="font-size: 0.6rem; color: #71717a; font-weight: 500; text-transform: uppercase; letter-spacing: 0.4px; margin-top: 2px;">Rank</div>
                        </div>
                    </div>
                    <a href="https://chat.whatsapp.com/FLeQ5BQ310wAmW952BjG8o" target="_blank" rel="noopener noreferrer" title="Join Coding Arena WhatsApp Group for Latest Updates" style="background: rgba(37, 211, 102, 0.12); border: 1px solid rgba(37, 211, 102, 0.35); color: #4ade80; padding: 8px 13px; border-radius: 9px; font-weight: 600; font-size: 0.78rem; cursor: pointer; display: flex; align-items: center; gap: 6px; text-decoration: none; transition: all 0.2s ease;" onmouseover="this.style.background='rgba(37, 211, 102, 0.2)'" onmouseout="this.style.background='rgba(37, 211, 102, 0.12)'"><i class="fa-brands fa-whatsapp" style="font-size: 0.92rem;"></i> Join Group</a>
                    <button onclick="window.openCaSupportModal()" title="Need Help? Contact Support" style="background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.14); color: #e4e4e7; padding: 8px 13px; border-radius: 9px; font-weight: 600; font-size: 0.78rem; cursor: pointer; display: flex; align-items: center; gap: 6px; transition: all 0.2s ease;" onmouseover="this.style.background='rgba(255,255,255,0.1)'" onmouseout="this.style.background='rgba(255,255,255,0.05)'"><i class="fa-solid fa-headset" style="color: #fbbf24;"></i> Support</button>
                    <button onclick="window.startSpecificProblem(-1)" style="background: #f4f4f5; border: 1px solid #f4f4f5; color: #09090b; padding: 8px 14px; border-radius: 9px; font-weight: 700; font-size: 0.8rem; cursor: pointer; display: flex; align-items: center; gap: 6px; transition: all 0.2s ease; box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);" onmouseover="this.style.background='#ffffff'; this.style.transform='translateY(-1px)'" onmouseout="this.style.background='#f4f4f5'; this.style.transform='translateY(0)'"><i class="fa-solid fa-code"></i> Sandbox</button>
                </div>
            </div>

            <!-- 2-COLUMN OBSIDIAN LAYOUT -->
            <div class="ca-app-layout">
                <!-- LEFT SIDEBAR -->
                <div class="ca-left-sidebar">
                    <div>
                        <div style="font-size: 0.66rem; color: #52525b; font-weight: 700; letter-spacing: 1.2px; margin-bottom: 0.65rem; text-transform: uppercase; padding-left: 6px;">Practice</div>
                        <div style="display: flex; flex-direction: column; gap: 2px;">
                            <div class="ca-side-item ${window.caFilterTab === 'practice' && window.caFilterCategory === 'All' && window.caFilterCompany === 'All' && window.caFilterStatus === 'All' ? 'active' : ''}" onclick="window.resetCaFilters();">
                                <span style="display: flex; align-items: center; gap: 10px;"><i class="fa-solid fa-list-check" style="width: 16px;"></i> All Problems</span>
                            </div>
                            <div class="ca-side-item ${window.caFilterTab === 'daily' ? 'active' : ''}" onclick="window.setCaFilterTab('daily');">
                                <span style="display: flex; align-items: center; gap: 10px;"><i class="fa-regular fa-calendar-days" style="width: 16px;"></i> Daily Problem</span>
                                <span style="background: rgba(245, 158, 11, 0.14); color: #fbbf24; font-size: 0.66rem; font-weight: 700; padding: 2px 8px; border-radius: 100px; border: 1px solid rgba(245, 158, 11, 0.3);">New</span>
                            </div>
                            <div class="ca-side-item ${window.caFilterTab === 'companies' ? 'active' : ''}" onclick="window.setCaFilterTab('companies');">
                                <span style="display: flex; align-items: center; gap: 10px;"><i class="fa-regular fa-building" style="width: 16px;"></i> Company Problems</span>
                            </div>
                            <div class="ca-side-item ${window.caFilterTab === 'topics' ? 'active' : ''}" onclick="window.setCaFilterTab('topics');">
                                <span style="display: flex; align-items: center; gap: 10px;"><i class="fa-solid fa-layer-group" style="width: 16px;"></i> Topic Tags</span>
                            </div>
                            <div class="ca-side-item ${window.caFilterTab === 'contests' ? 'active' : ''}" onclick="window.setCaFilterTab('contests');">
                                <span style="display: flex; align-items: center; gap: 10px;"><i class="fa-solid fa-trophy" style="width: 16px;"></i> Contests</span>
                            </div>
                            <div class="ca-side-item ${window.caFilterTab === 'practice' && window.caFilterStatus === 'Solved' ? 'active' : ''}" onclick="window.openCaSubmissions();">
                                <span style="display: flex; align-items: center; gap: 10px;"><i class="fa-solid fa-check-double" style="width: 16px;"></i> My Submissions</span>
                            </div>
                            <div class="ca-side-item ${window.caFilterTab === 'practice' && window.caFilterStatus === 'Bookmarked' ? 'active' : ''}" onclick="window.caToggleBookmarkFilter();">
                                <span style="display: flex; align-items: center; gap: 10px;"><i class="fa-regular fa-bookmark" style="width: 16px;"></i> Bookmarks</span>
                            </div>
                            <div class="ca-side-item ${window.caFilterTab === 'leaderboards' ? 'active' : ''}" onclick="window.setCaFilterTab('leaderboards');">
                                <span style="display: flex; align-items: center; gap: 10px;"><i class="fa-solid fa-chart-line" style="width: 16px;"></i> Leaderboards</span>
                            </div>
                            <div class="ca-side-item ${window.caFilterTab === 'redeem' ? 'active' : ''}" onclick="window.setCaFilterTab('redeem');">
                                <span style="display: flex; align-items: center; gap: 10px;"><i class="fa-solid fa-gift" style="width: 16px; color: #fbbf24;"></i> Redeem Store</span>
                                <span style="background: rgba(245, 158, 11, 0.14); color: #fbbf24; font-size: 0.65rem; font-weight: 800; padding: 2px 7px; border-radius: 100px; border: 1px solid rgba(245, 158, 11, 0.3);">Pro</span>
                            </div>
                            <div class="ca-side-item" onclick="window.openCaSupportModal();">
                                <span style="display: flex; align-items: center; gap: 10px;"><i class="fa-solid fa-headset" style="width: 16px; color: #94a3b8;"></i> Support &amp; Help</span>
                            </div>
                            <a href="https://chat.whatsapp.com/FLeQ5BQ310wAmW952BjG8o" target="_blank" rel="noopener noreferrer" title="Join Coding Arena WhatsApp Group for Latest Updates" class="ca-side-item" style="text-decoration: none; color: inherit; white-space: nowrap; gap: 6px;">
                                <span style="display: flex; align-items: center; gap: 8px; white-space: nowrap;"><i class="fa-brands fa-whatsapp" style="width: 16px; color: #25d366; font-size: 0.95rem; flex-shrink: 0;"></i> WhatsApp Group</span>
                                <span style="background: rgba(37, 211, 102, 0.14); color: #4ade80; font-size: 0.6rem; font-weight: 700; padding: 2px 6px; border-radius: 100px; border: 1px solid rgba(37, 211, 102, 0.3); flex-shrink: 0;">Updates</span>
                            </a>
                        </div>
                    </div>

                    <div style="margin-top: 0.4rem; padding-top: 0.75rem; border-top: 1px solid rgba(255,255,255,0.06);">
                        <div onclick="window.toggleCaCategories()" style="font-size: 0.66rem; color: #52525b; font-weight: 700; letter-spacing: 1.2px; margin-bottom: 0.55rem; text-transform: uppercase; display: flex; justify-content: space-between; align-items: center; padding: 4px 6px; border-radius: 6px; cursor: pointer; user-select: none; transition: color 0.18s;" onmouseover="this.style.color='#a1a1aa'" onmouseout="this.style.color='#52525b'"><span>Categories</span><i id="ca-categories-chevron" class="fa-solid fa-chevron-down" style="font-size:0.65rem; transition: transform 0.2s ease; transform: ${window.caCategoriesOpen !== false ? 'rotate(0deg)' : 'rotate(-90deg)'};"></i></div>
                        <div id="ca-categories-list" style="display: ${window.caCategoriesOpen !== false ? 'flex' : 'none'}; flex-direction: column; gap: 2px; max-height: 310px; overflow-y: auto; padding-right: 4px;">
                            ${CA_CATEGORIES.map(cat => {
                                const count = codingProblems.filter(p => p.category === cat).length;
                                const isActiveCat = window.caFilterCategory === cat;
                                return `<div class="ca-cat-item ${isActiveCat ? 'active' : ''}" onclick="window.setCaFilterCategory('${cat}')">
                                    <span style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 155px;"><i class="fa-solid ${CA_TOPIC_ICONS[cat] || 'fa-tag'}" style="margin-right: 7px; color: ${isActiveCat ? '#fbbf24' : '#71717a'}; font-size: 0.72rem;"></i>${cat.split('&')[0].trim()}</span>
                                    <span style="font-size: 0.7rem; color: ${isActiveCat ? '#fbbf24' : '#71717a'}; background: rgba(255,255,255,0.045); padding: 1px 6px; border-radius: 5px; font-family: 'JetBrains Mono', monospace;">${count}</span>
                                </div>`;
                            }).join('')}
                        </div>
                        <div onclick="window.setCaFilterTab('topics')" style="color: #a1a1aa; font-size: 0.76rem; font-weight: 600; cursor: pointer; margin-top: 10px; padding-left: 6px; transition: color 0.18s;" onmouseover="this.style.color='#fbbf24'" onmouseout="this.style.color='#a1a1aa'">View All Categories &gt;</div>
                    </div>
                </div>

                <!-- RIGHT MAIN CONTENT -->
                <div class="ca-main-area">
                    ${window.caFilterTab === 'practice' ? `
                    <div style="display: flex; flex-direction: column; flex: 1; min-height: 0; overflow: hidden; gap: 0.9rem;">
                        <!-- UNIFIED COMPACT FILTER BAR -->
                        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.8rem; background: #0b0d11; padding: 0.65rem 1.1rem; border-radius: 14px; border: 1px solid rgba(255,255,255,0.075); flex-shrink: 0; box-shadow: inset 0 1px 0 rgba(255,255,255,0.03);">
                            <!-- Left Status & Difficulty Pills -->
                            <div style="display: flex; gap: 6px; flex-wrap: wrap; align-items: center;">
                                <div style="display: flex; gap: 4px; background: #060709; padding: 3px; border-radius: 9px; border: 1px solid rgba(255,255,255,0.06);">
                                    <button onclick="window.setCaFilterStatus('All')" style="padding: 5px 13px; border-radius: 7px; border: none; font-size: 0.79rem; font-weight: 600; cursor: pointer; background: ${window.caFilterStatus === 'All' ? 'rgba(255,255,255,0.1)' : 'transparent'}; color: ${window.caFilterStatus === 'All' ? '#ffffff' : '#71717a'}; transition: 0.18s;">All</button>
                                    <button onclick="window.setCaFilterStatus('Solved')" style="padding: 5px 13px; border-radius: 7px; border: none; font-size: 0.79rem; font-weight: 500; cursor: pointer; background: ${window.caFilterStatus === 'Solved' ? 'rgba(16,185,129,0.12)' : 'transparent'}; color: ${window.caFilterStatus === 'Solved' ? '#34d399' : '#71717a'}; display: flex; align-items: center; gap: 5px; transition: 0.18s;"><i class="fa-regular fa-circle-check"></i> Solved</button>
                                    <button onclick="window.setCaFilterStatus('Unsolved')" style="padding: 5px 13px; border-radius: 7px; border: none; font-size: 0.79rem; font-weight: 500; cursor: pointer; background: ${window.caFilterStatus === 'Unsolved' ? 'rgba(255,255,255,0.1)' : 'transparent'}; color: ${window.caFilterStatus === 'Unsolved' ? '#f4f4f5' : '#71717a'}; display: flex; align-items: center; gap: 5px; transition: 0.18s;"><i class="fa-regular fa-square"></i> Unsolved</button>
                                    <button onclick="window.caToggleBookmarkFilter()" style="padding: 5px 13px; border-radius: 7px; border: none; font-size: 0.79rem; font-weight: 500; cursor: pointer; background: ${window.caFilterStatus === 'Bookmarked' ? 'rgba(245,158,11,0.12)' : 'transparent'}; color: ${window.caFilterStatus === 'Bookmarked' ? '#fbbf24' : '#71717a'}; display: flex; align-items: center; gap: 5px; transition: 0.18s;"><i class="fa-regular fa-bookmark"></i> Bookmarks</button>
                                </div>
                            </div>
                            <!-- Right Dropdowns & Sort -->
                            <div style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center;">
                                <select onchange="window.setCaFilterDifficulty(this.value)" style="background: #13161d; border: 1px solid rgba(255,255,255,0.1); color: #e4e4e7; padding: 6px 10px; border-radius: 8px; font-size: 0.79rem; outline: none; cursor: pointer; max-width: 140px;">
                                    <option value="All" ${window.caFilterDifficulty === 'All' ? 'selected' : ''}>All Difficulties</option>
                                    <option value="Easy" ${window.caFilterDifficulty === 'Easy' ? 'selected' : ''} style="color: #34d399;">Easy</option>
                                    <option value="Medium" ${window.caFilterDifficulty === 'Medium' ? 'selected' : ''} style="color: #fbbf24;">Medium</option>
                                    <option value="Hard" ${window.caFilterDifficulty === 'Hard' ? 'selected' : ''} style="color: #f87171;">Hard</option>
                                    <option value="Very Hard" ${window.caFilterDifficulty === 'Very Hard' || window.caFilterDifficulty === 'Mega Hard' ? 'selected' : ''} style="color: #fb7185;">Very Hard</option>
                                </select>
                                <select onchange="window.setCaFilterCategory(this.value)" style="background: #13161d; border: 1px solid rgba(255,255,255,0.1); color: #e4e4e7; padding: 6px 10px; border-radius: 8px; font-size: 0.79rem; outline: none; cursor: pointer; max-width: 140px;">
                                    <option value="All">All Topics</option>
                                    ${CA_CATEGORIES.map(c => `<option value="${c}" ${window.caFilterCategory === c ? 'selected' : ''}>${c.split('&')[0].trim()}</option>`).join('')}
                                </select>
                                ${(() => {
                                    const isPremium = window.checkCaIsPremium();
                                    if (isPremium) {
                                        return `
                                        <select onchange="window.setCaFilterCompany(this.value)" style="background: #13161d; border: 1px solid rgba(255,255,255,0.1); color: #e4e4e7; padding: 6px 10px; border-radius: 8px; font-size: 0.79rem; outline: none; cursor: pointer; max-width: 140px;">
                                            <option value="All">All Companies</option>
                                            ${CA_COMPANIES.map(comp => `<option value="${comp}" ${window.caFilterCompany === comp ? 'selected' : ''}>${comp}</option>`).join('')}
                                        </select>`;
                                    } else {
                                        return `
                                        <div onclick="window.caRedirectToSubscription(); alert('Company-wise filtering is a Premium Scholar feature. Please upgrade to unlock!')" style="background: rgba(245, 158, 11, 0.1); border: 1px solid rgba(245, 158, 11, 0.28); color: #fbbf24; padding: 6px 10px; border-radius: 8px; font-size: 0.79rem; display: flex; align-items: center; gap: 6px; cursor: pointer; user-select: none; transition: all 0.2s;" onmouseover="this.style.background='rgba(245, 158, 11, 0.2)'" onmouseout="this.style.background='rgba(245, 158, 11, 0.1)'">
                                            <i class="fa-solid fa-lock" style="font-size:0.72rem;"></i> Companies
                                        </div>`;
                                    }
                                })()}
                                <select onchange="window.setCaSortBy(this.value)" style="background: #13161d; border: 1px solid rgba(255,255,255,0.1); color: #f4f4f5; padding: 6px 10px; border-radius: 8px; font-size: 0.79rem; outline: none; cursor: pointer;">
                                    <option value="DiffAsc" ${window.caSortBy === 'DiffAsc' ? 'selected' : ''}>Diff (Easy ➔ Hard)</option>
                                    <option value="Newest" ${window.caSortBy === 'Newest' ? 'selected' : ''}>Problem ID (Asc)</option>
                                    <option value="Oldest" ${window.caSortBy === 'Oldest' ? 'selected' : ''}>Problem ID (Desc)</option>
                                    <option value="DiffDesc" ${window.caSortBy === 'DiffDesc' ? 'selected' : ''}>Diff (Hard ➔ Easy)</option>
                                </select>
                                ${(window.caFilterCategory !== 'All' || window.caFilterCompany !== 'All' || window.caFilterDifficulty !== 'All' || window.caFilterStatus !== 'All' || window.caSearchQuery) ? `
                                <button onclick="window.resetCaFilters()" style="background: rgba(239, 68, 68, 0.12); border: 1px solid rgba(239, 68, 68, 0.3); color: #f87171; padding: 6px 10px; border-radius: 8px; font-size: 0.79rem; cursor: pointer;" title="Reset Filters"><i class="fa-solid fa-rotate-left"></i></button>
                                ` : ''}
                            </div>
                        </div>

                        <!-- TABLE AREA -->
                        <div id="ca-problems-table-body" style="flex: 1; min-height: 0; display: flex; flex-direction: column; overflow: hidden;">
                            ${window.getCaProblemsTableHTML()}
                        </div>
                    </div>
                    ` : ''}

                    <!-- TAB CONTENT: DAILY CHALLENGE -->
                    ${window.caFilterTab === 'daily' ? (() => {
                        const tp = codingProblems[todayIdx] || codingProblems[0];
                        let tpDiffColor = '#10b981', tpDiffBg = 'rgba(16,185,129,0.12)', tpDiffBorder = 'rgba(16,185,129,0.3)', tpDiffLabel = 'Easy';
                        if (tp.difficulty === 'Medium') { tpDiffColor = '#f59e0b'; tpDiffBg = 'rgba(245,158,11,0.12)'; tpDiffBorder = 'rgba(245,158,11,0.3)'; tpDiffLabel = 'Medium'; }
                        else if (tp.difficulty === 'Hard') { tpDiffColor = '#ef4444'; tpDiffBg = 'rgba(239,68,68,0.12)'; tpDiffBorder = 'rgba(239,68,68,0.3)'; tpDiffLabel = 'Hard'; }
                        else if (tp.difficulty === 'Very Hard' || tp.difficulty === 'Mega Hard') { tpDiffColor = '#c084fc'; tpDiffBg = 'rgba(192,132,252,0.12)'; tpDiffBorder = 'rgba(192,132,252,0.3)'; tpDiffLabel = tp.difficulty; }
                        const tpDiffBadge = `<span style="color:${tpDiffColor}; background:${tpDiffBg}; padding: 3px 12px; border-radius: 100px; font-size: 0.78rem; font-weight: 700; border: 1px solid ${tpDiffBorder};">${tpDiffLabel}</span>`;

                        const myId = window.currentUser?.id || 'me';
                        const todayStr = new Date().toDateString();
                        const isDoneToday = localStorage.getItem('ca_daily_last_date_' + myId) === todayStr;
                        const isAlreadySolved = window.caSolvedProblems.includes(todayIdx);
                        const displayXp = (isAlreadySolved && !isDoneToday) ? 20 : (tp.xp || 100);

                        // Countdown to midnight
                        const now = new Date();
                        const midnight = new Date(now); midnight.setHours(24,0,0,0);
                        const diffMs = midnight - now;
                        const hh = Math.floor(diffMs/3600000);
                        const mm = Math.floor((diffMs % 3600000)/60000);
                        const countdown = `${hh}h ${mm}m`;

                        return `
                        <style>
                            @keyframes rotate-border {
                                0% { transform: rotate(0deg); }
                                100% { transform: rotate(360deg); }
                            }
                            @keyframes caCardReveal {
                                0% { opacity: 0; transform: translateY(14px) scale(0.985); }
                                100% { opacity: 1; transform: translateY(0) scale(1); }
                            }
                            @keyframes caSlideUp {
                                0% { opacity: 0; transform: translateY(8px); }
                                100% { opacity: 1; transform: translateY(0); }
                            }
                            @keyframes caSheenSweep {
                                0% { transform: translateX(-140%) skewX(-18deg); }
                                45%, 100% { transform: translateX(240%) skewX(-18deg); }
                            }
                            @keyframes caCheckPop {
                                0% { opacity: 0; transform: scale(0.65); }
                                70% { transform: scale(1.08); }
                                100% { opacity: 1; transform: scale(1); }
                            }
                            @keyframes caSubtleFloat {
                                0%, 100% { transform: translateY(0); }
                                50% { transform: translateY(-2px); }
                            }
                            .ca-fire-pulse {
                                animation: caSubtleFloat 3.2s cubic-bezier(0.45, 0, 0.55, 1) infinite;
                                display: inline-block;
                            }
                            .ca-daily-premium-card {
                                position: relative;
                                z-index: 1;
                                border-radius: 20px;
                                overflow: hidden;
                                padding: 1.25px;
                                background: rgba(255, 255, 255, 0.06);
                                transition: transform 0.35s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.35s cubic-bezier(0.22, 1, 0.36, 1);
                                box-shadow: 0 20px 50px rgba(0, 0, 0, 0.55);
                                animation: caCardReveal 0.5s cubic-bezier(0.22, 1, 0.36, 1) both;
                            }
                            .ca-daily-premium-card::after {
                                content: '';
                                position: absolute;
                                inset: 1.25px;
                                z-index: -1;
                                background: linear-gradient(155deg, #0d1016 0%, #07090d 100%);
                                border-radius: 18.75px;
                                transition: background 0.35s ease;
                            }
                            .ca-daily-premium-card::before {
                                content: '';
                                position: absolute;
                                z-index: -2;
                                left: -50%;
                                top: -50%;
                                width: 200%;
                                height: 200%;
                                background: conic-gradient(
                                    from 0deg,
                                    transparent 0deg,
                                    transparent 265deg,
                                    rgba(148, 163, 184, 0.22) 295deg,
                                    rgba(244, 244, 245, 0.72) 325deg,
                                    rgba(212, 175, 55, 0.42) 345deg,
                                    transparent 360deg
                                );
                                animation: rotate-border 6.5s linear infinite;
                                pointer-events: none;
                                will-change: transform;
                            }
                            .ca-daily-premium-card:hover {
                                transform: translateY(-2px);
                                box-shadow: 0 28px 64px rgba(0, 0, 0, 0.72);
                            }
                            .ca-daily-premium-card:hover::after {
                                background: linear-gradient(155deg, #10141c 0%, #080a0f 100%);
                            }
                            .ca-daily-premium-card:hover::before {
                                animation-duration: 4s;
                            }
                            .ca-daily-stagger-1 { animation: caSlideUp 0.42s cubic-bezier(0.22, 1, 0.36, 1) 0.05s both; }
                            .ca-daily-stagger-2 { animation: caSlideUp 0.42s cubic-bezier(0.22, 1, 0.36, 1) 0.11s both; }
                            .ca-daily-stagger-3 { animation: caSlideUp 0.42s cubic-bezier(0.22, 1, 0.36, 1) 0.17s both; }
                            .ca-daily-stagger-4 { animation: caSlideUp 0.42s cubic-bezier(0.22, 1, 0.36, 1) 0.22s both; }
                            .ca-daily-completed-box {
                                position: relative;
                                overflow: hidden;
                                flex: 1;
                                background: linear-gradient(145deg, rgba(16, 185, 129, 0.10) 0%, rgba(16, 185, 129, 0.03) 100%);
                                border: 1px solid rgba(52, 211, 153, 0.26);
                                border-radius: 12px;
                                padding: 11px 14px;
                                display: flex;
                                align-items: center;
                                gap: 11px;
                                text-align: left;
                                transition: border-color 0.25s ease, transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
                            }
                            .ca-daily-completed-box:hover {
                                border-color: rgba(52, 211, 153, 0.42);
                                transform: translateY(-1px);
                            }
                            .ca-daily-completed-box::after {
                                content: '';
                                position: absolute;
                                top: 0;
                                left: 0;
                                width: 42%;
                                height: 100%;
                                background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.08), transparent);
                                animation: caSheenSweep 4.8s cubic-bezier(0.4, 0, 0.2, 1) infinite;
                                pointer-events: none;
                            }
                            .ca-daily-completed-icon {
                                width: 28px;
                                height: 28px;
                                border-radius: 50%;
                                background: rgba(16, 185, 129, 0.16);
                                border: 1px solid rgba(52, 211, 153, 0.32);
                                display: flex;
                                align-items: center;
                                justify-content: center;
                                flex-shrink: 0;
                                animation: caCheckPop 0.45s cubic-bezier(0.22, 1, 0.36, 1) 0.2s both;
                            }
                            .ca-daily-retry-btn {
                                padding: 10px;
                                border-radius: 12px;
                                background: rgba(255, 255, 255, 0.04);
                                color: #e4e4e7;
                                border: 1px solid rgba(255, 255, 255, 0.11);
                                cursor: pointer;
                                font-size: 0.78rem;
                                font-weight: 600;
                                transition: background 0.2s ease, border-color 0.2s ease, transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
                                flex-shrink: 0;
                                display: flex;
                                align-items: center;
                                justify-content: center;
                                height: 44px;
                                width: 44px;
                            }
                            .ca-daily-retry-btn:hover {
                                background: rgba(255, 255, 255, 0.10);
                                border-color: rgba(255, 255, 255, 0.24);
                                transform: translateY(-1px);
                            }
                            .ca-daily-retry-btn i {
                                transition: transform 0.45s cubic-bezier(0.22, 1, 0.36, 1);
                            }
                            .ca-daily-retry-btn:hover i {
                                transform: rotate(180deg);
                            }
                            .ca-daily-btn-dark {
                                position: relative;
                                overflow: hidden;
                                width: 100%;
                                padding: 13px;
                                font-size: 0.9rem;
                                border-radius: 11px;
                                background: #f4f4f5;
                                color: #09090b;
                                border: 1px solid #ffffff;
                                cursor: pointer;
                                font-weight: 700;
                                display: flex;
                                align-items: center;
                                justify-content: center;
                                gap: 8px;
                                letter-spacing: 0.3px;
                                transition: all 0.25s cubic-bezier(0.22, 1, 0.36, 1);
                                box-shadow: 0 6px 18px rgba(0, 0, 0, 0.35);
                            }
                            .ca-daily-btn-dark:hover {
                                background: #ffffff;
                                color: #000000;
                                transform: translateY(-1px);
                                box-shadow: 0 10px 24px rgba(0, 0, 0, 0.45);
                            }
                            .ca-daily-btn-dark::after {
                                content: '';
                                position: absolute;
                                top: 0; left: -100%;
                                width: 60%; height: 100%;
                                background: linear-gradient(90deg, transparent, rgba(0, 0, 0, 0.08), transparent);
                                transition: left 0.45s cubic-bezier(0.22, 1, 0.36, 1);
                            }
                            .ca-daily-btn-dark:hover::after {
                                left: 130%;
                            }
                            @media (max-width: 768px) {
                                .ca-daily-split-layout {
                                    flex-direction: column !important;
                                    gap: 1.8rem !important;
                                }
                                .ca-daily-right-panel {
                                    border-left: none !important;
                                    border-top: 1px solid rgba(255, 255, 255, 0.08) !important;
                                    padding-left: 0 !important;
                                    padding-top: 1.8rem !important;
                                    max-width: 100% !important;
                                }
                            }
                        </style>

                        <div class="fade-in" style="display: flex; justify-content: center; align-items: flex-start; padding: 2rem 1rem; width: 100%;">
                            <div style="max-width: 820px; width: 100%; position: relative;">
                                <div class="ca-daily-premium-card">
                                    
                                    <div style="padding: 2.2rem; position: relative; z-index: 1;">
                                        <div class="ca-daily-split-layout" style="display: flex; gap: 2.5rem; align-items: stretch; width: 100%;">
                                            
                                            <!-- Left Panel: Problem Info -->
                                            <div style="flex: 1.3; display: flex; flex-direction: column; justify-content: space-between; text-align: left; min-height: 180px;">

                                                <!-- TOP: Badge + ID + Status -->
                                                <div class="ca-daily-stagger-1" style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 0.9rem;">
                                                    <span style="font-size: 0.58rem; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08); color: #e4e4e7; padding: 4px 12px; border-radius: 6px; font-weight: 700; letter-spacing: 1.5px; text-transform: uppercase; display: inline-flex; align-items: center; gap: 6px;">
                                                        <span style="width: 6px; height: 6px; background: #fbbf24; border-radius: 50%; display: inline-block;"></span>
                                                        Daily Problem
                                                    </span>
                                                    <span style="font-size: 0.6rem; color: #71717a; font-weight: 600; text-transform: uppercase; letter-spacing: 1px;">#${tp.id || (todayIdx + 1)}</span>
                                                    ${isDoneToday
                                                        ? `<span style="display:inline-flex;align-items:center;gap:5px;font-size:0.6rem;font-weight:700;color:#34d399;background:rgba(16,185,129,0.1);border:1px solid rgba(16,185,129,0.25);padding:3px 10px;border-radius:100px;"><i class="fa-solid fa-circle-check" style="font-size:0.58rem;"></i> Solved</span>`
                                                        : `<span style="display:inline-flex;align-items:center;gap:5px;font-size:0.6rem;font-weight:700;color:#fbbf24;background:rgba(245,158,11,0.1);border:1px solid rgba(245,158,11,0.25);padding:3px 10px;border-radius:100px;"><i class="fa-regular fa-circle" style="font-size:0.58rem;"></i> Unsolved</span>`
                                                    }
                                                </div>

                                                <!-- MID: Title -->
                                                <h2 class="ca-daily-stagger-2" style="font-size: 1.35rem; background: linear-gradient(135deg, #ffffff 60%, #d4d4d8 100%); -webkit-background-clip: text; -webkit-text-fill-color: transparent; font-family: 'Outfit', sans-serif; font-weight: 800; margin: 0 0 1.1rem 0; line-height: 1.2; letter-spacing: -0.3px;">${tp.title}</h2>

                                                <!-- Info Stats Strip: Time + Approach + XP -->
                                                <div class="ca-daily-stagger-3" style="display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 1.1rem;">
                                                    ${(() => {
                                                        const timeMap = { 'Easy': '~15 min', 'Medium': '~30 min', 'Hard': '~45 min', 'Very Hard': '~60 min', 'Mega Hard': '~60 min' };
                                                        const estTime = timeMap[tp.difficulty] || '~30 min';
                                                        const approachMap = { 'Arrays & Hashing': 'Hash Map', 'Two Pointers': 'Two Pointers', 'Sliding Window': 'Sliding Window', 'Stack & Queue': 'Stack', 'Binary Search': 'Binary Search', 'Linked List': 'Pointers', 'Trees & Graphs': 'DFS / BFS', 'Dynamic Programming': 'Memoization', 'Greedy & Math': 'Greedy', 'Bit Manipulation': 'Bit Ops', 'String Algorithms': 'String', 'Heaps & Priority Queue': 'Heap', 'Trie & Prefix Tree': 'Trie', 'Backtracking & Recursion': 'Backtrack', 'Advanced Graphs & Union-Find': 'Union-Find' };
                                                        const approach = approachMap[tp.category] || 'Optimal';
                                                        return `
                                                        <span style="display:inline-flex;align-items:center;gap:5px;font-size:0.65rem;color:#a1a1aa;background:rgba(255,255,255,0.035);border:1px solid rgba(255,255,255,0.08);padding:5px 12px;border-radius:8px;font-weight:500;">
                                                            <i class="fa-regular fa-clock" style="color:#d4d4d8;"></i> ${estTime}
                                                        </span>
                                                        <span style="display:inline-flex;align-items:center;gap:5px;font-size:0.65rem;color:#a1a1aa;background:rgba(255,255,255,0.035);border:1px solid rgba(255,255,255,0.08);padding:5px 12px;border-radius:8px;font-weight:500;">
                                                            <i class="fa-solid fa-lightbulb" style="color:#fbbf24;"></i> ${approach}
                                                        </span>
                                                        <span style="display:inline-flex;align-items:center;gap:5px;font-size:0.65rem;color:#a1a1aa;background:rgba(255,255,255,0.035);border:1px solid rgba(255,255,255,0.08);padding:5px 12px;border-radius:8px;font-weight:500;">
                                                            <i class="fa-solid fa-star" style="color:#f59e0b;"></i> +${displayXp} XP
                                                        </span>`;
                                                    })()}
                                                </div>

                                                <!-- BOTTOM: Tags row -->
                                                <div class="ca-daily-stagger-4" style="padding-top: 0.85rem; border-top: 1px solid rgba(255,255,255,0.06);">
                                                    <div style="display:flex;flex-wrap:wrap;gap:7px;align-items:center;margin-bottom:8px;">
                                                        ${tpDiffBadge}
                                                        <span style="background:rgba(255,255,255,0.04);color:#e4e4e7;font-size:0.63rem;padding:3px 10px;border-radius:100px;border:1px solid rgba(255,255,255,0.1);font-weight:500;"><i class="fa-solid fa-brain" style="margin-right:5px;color:#fbbf24;font-size:0.55rem;"></i>${tp.category}</span>
                                                    </div>
                                                    <div style="display:flex;flex-wrap:wrap;gap:7px;align-items:center;">
                                                        ${(window.sortCaCompanies ? window.sortCaCompanies(tp.companies || []) : (tp.companies || [])).slice(0, 3).map(c => window.getCaCompanyLogoHtml(c, 14, true)).join('')}
                                                    </div>
                                                </div>

                                            </div>

                                            <!-- Right Panel: Reward & Action -->
                                            <div class="ca-daily-right-panel" style="flex: 1; max-width: 260px; display: flex; flex-direction: column; justify-content: center; align-items: stretch; border-left: 1px solid rgba(255, 255, 255, 0.08); padding-left: 2.5rem;">
                                                
                                                <!-- Reward Details -->
                                                <div class="ca-daily-stagger-2" style="background: linear-gradient(160deg, rgba(255, 255, 255, 0.035) 0%, rgba(255, 255, 255, 0.015) 100%); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 14px; padding: 1.2rem; margin-bottom: 1.5rem; text-align: center;">
                                                    <i class="fa-solid fa-fire ca-fire-pulse" style="color: #f59e0b; font-size: 1.35rem; margin-bottom: 5px;"></i>
                                                    <div style="font-size: 0.6rem; color: #71717a; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px;">CHALLENGE REWARD</div>
                                                    <div style="font-size: 1.18rem; color: #f4f4f5; font-weight: 800; margin-top: 4px; font-family: 'JetBrains Mono', monospace; letter-spacing: -0.3px;">+${displayXp} <span style="color: #fbbf24;">XP</span></div>
                                                </div>

                                                <!-- Countdown Status -->
                                                <div class="ca-daily-stagger-3" style="display: flex; align-items: center; justify-content: center; gap: 6px; font-size: 0.67rem; color: #71717a; margin-bottom: 1.5rem; font-weight: 500;">
                                                    <i class="fa-regular fa-clock" style="color: #71717a;"></i>
                                                    Time Remaining: <span style="font-family: 'JetBrains Mono', monospace; font-weight: 700; color: #d4d4d8;">${countdown}</span>
                                                </div>

                                                <!-- CTA Button -->
                                                ${isDoneToday ? `
                                                <div class="ca-daily-stagger-4" style="display: flex; align-items: center; gap: 10px; width: 100%;">
                                                    <div class="ca-daily-completed-box">
                                                        <div class="ca-daily-completed-icon">
                                                            <i class="fa-solid fa-check" style="color: #34d399; font-size: 0.8rem;"></i>
                                                        </div>
                                                        <div>
                                                            <div style="color: #e4e4e7; font-weight: 700; font-size: 0.76rem; letter-spacing: 0.2px;">Completed!</div>
                                                            <span style="color: #34d399; font-size: 0.6rem; font-weight: 600; opacity: 0.9;">Challenge solved</span>
                                                        </div>
                                                    </div>
                                                    <button onclick="window.startSpecificProblem(${todayIdx})" title="Practice Again" class="ca-daily-retry-btn">
                                                        <i class="fa-solid fa-rotate-right"></i>
                                                    </button>
                                                </div>
                                                ` : `
                                                <button onclick="window.startSpecificProblem(${todayIdx})" class="ca-daily-btn-dark">
                                                    <i class="fa-solid fa-bolt" style="color: #d97706; font-size: 0.8rem;"></i> Start Challenge
                                                </button>
                                                `}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>`;
                    })() : ''}

                    <!-- TAB CONTENT: TOPIC TAGS -->
                    ${window.caFilterTab === 'topics' ? `
                    <div class="fade-in">
                        <div style="margin-bottom: 1.5rem;">
                            <h2 style="font-size: 1.4rem; margin: 0 0 0.4rem 0; color: #fff;">📚 Master Algorithms by Topic</h2>
                            <p style="color: var(--text-dim); font-size: 0.9rem; margin: 0;">Select a topic category to practice curated algorithmic challenges.</p>
                        </div>
                        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 1.2rem; padding-bottom: 3rem;">
                            ${CA_CATEGORIES.map(cat => {
                                const count = codingProblems.filter(p => p.category === cat).length;
                                const icon = CA_TOPIC_ICONS[cat] || 'fa-code';
                                return `
                                <div class="ca-topic-card" onclick="window.setCaFilterCategory('${cat}')">
                                    <div>
                                        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 1rem;">
                                            <div style="width: 44px; height: 44px; border-radius: 11px; background: rgba(255, 255, 255, 0.045); border: 1px solid rgba(255, 255, 255, 0.1); display: flex; align-items: center; justify-content: center; color: #fbbf24; font-size: 1.2rem;">
                                                <i class="fa-solid ${icon}"></i>
                                            </div>
                                            <span style="background: rgba(255,255,255,0.05); color: #d4d4d8; font-size: 0.72rem; padding: 3px 10px; border-radius: 100px; font-weight: 600; border: 1px solid rgba(255,255,255,0.08);">${count} Problems</span>
                                        </div>
                                        <h3 style="font-size: 1.12rem; color: #f4f4f5; margin: 0 0 0.45rem 0; font-weight: 700;">${cat}</h3>
                                        <p style="color: #71717a; font-size: 0.8rem; line-height: 1.45; margin: 0;">Practice core data structures and algorithms for ${cat.toLowerCase()}.</p>
                                    </div>
                                    <div style="margin-top: 1.2rem; padding-top: 0.9rem; border-top: 1px solid rgba(255,255,255,0.06); display: flex; justify-content: space-between; align-items: center; color: #e4e4e7; font-size: 0.82rem; font-weight: 600;">
                                        <span>Browse Topic</span>
                                        <i class="fa-solid fa-arrow-right" style="color:#fbbf24;"></i>
                                    </div>
                                </div>`;
                            }).join('')}
                        </div>
                    </div>
                    ` : ''}

                    <!-- TAB CONTENT: TOP COMPANIES -->
                    ${window.caFilterTab === 'companies' ? (() => {
                        const isPremium = window.checkCaIsPremium();
                        if (!isPremium) {
                            return `
                            <div class="fade-in" style="display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 5rem 2rem; text-align: center; background: #0b0d11; border: 1px solid rgba(255,255,255,0.075); border-radius: 16px; margin-top: 0.5rem; box-shadow: inset 0 1px 0 rgba(255,255,255,0.04);">
                                <div style="width: 74px; height: 74px; background: rgba(245, 158, 11, 0.1); border: 1px solid rgba(245, 158, 11, 0.3); color: #fbbf24; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 1.9rem; margin-bottom: 1.6rem; box-shadow: 0 0 30px rgba(245, 158, 11, 0.14);">
                                    <i class="fa-solid fa-lock"></i>
                                </div>
                                <h2 style="font-family: 'Outfit', sans-serif; font-size: 1.75rem; font-weight: 800; color: #f4f4f5; margin: 0 0 0.7rem 0; letter-spacing: -0.3px;">Company Interview Questions</h2>
                                <p style="color: #71717a; max-width: 500px; font-size: 0.92rem; line-height: 1.6; margin: 0 0 2rem 0;">Unlock verified coding questions asked in real technical rounds at TCS, Google, Infosys, Amazon, Microsoft, and 15+ top tech recruiters.</p>
                                <button onclick="window.caRedirectToSubscription()" style="background: #f4f4f5; color: #09090b; font-weight: 800; border: none; padding: 13px 30px; border-radius: 11px; cursor: pointer; font-size: 0.9rem; transition: transform 0.2s; display: inline-flex; align-items: center; gap: 8px; box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);" onmouseover="this.style.transform='scale(1.03)'" onmouseout="this.style.transform='scale(1)'">
                                    <i class="fa-solid fa-gem" style="color:#d97706;"></i> Upgrade to Premium Scholar
                                </button>
                            </div>`;
                        }
                        const companySort = window.caCompanySortBy || 'az';
                        window.getCaCompaniesGridHTML = () => {
                            const items = CA_COMPANIES.map((comp, idx) => ({
                                comp,
                                idx,
                                count: codingProblems.filter(p => (p.companies || []).some(c => c.toLowerCase() === comp.toLowerCase())).length
                            }));
                            const sortMode = window.caCompanySortBy || 'az';
                            if (sortMode === 'za') {
                                items.sort((a, b) => b.comp.localeCompare(a.comp));
                            } else if (sortMode === 'count-asc') {
                                items.sort((a, b) => a.count - b.count || a.comp.localeCompare(b.comp));
                            } else if (sortMode === 'count-desc') {
                                items.sort((a, b) => b.count - a.count || a.comp.localeCompare(b.comp));
                            } else {
                                items.sort((a, b) => a.comp.localeCompare(b.comp));
                            }
                            return items.map(({ comp, count }) => {
                                const logo = COMPANY_LOGOS[comp] || { icon: "fa-solid fa-building", color: "#a855f7", bg: "rgba(168, 85, 247, 0.15)", border: "rgba(168, 85, 247, 0.3)" };
                                return `
                                <div class="ca-comp-card" onclick="window.setCaFilterCompany('${comp}')" style="border-top: 2px solid ${logo.color};">
                                    <div>
                                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
                                            <div style="width: 44px; height: 44px; border-radius: 11px; background: #14171f; border: 1px solid rgba(255,255,255,0.12); display: flex; align-items: center; justify-content: center; box-shadow: inset 0 1px 0 rgba(255,255,255,0.05), 0 4px 12px rgba(0,0,0,0.45); padding: 6px;">
                                                ${window.getCaCompanyLogoHtml(comp, 24)}
                                            </div>
                                            <span style="background: rgba(255,255,255,0.05); color: #d4d4d8; border: 1px solid rgba(255,255,255,0.1); font-size: 0.72rem; padding: 3px 10px; border-radius: 100px; font-weight: 600;">${count} Questions</span>
                                        </div>
                                        <h3 style="font-size: 1.12rem; color: #f4f4f5; margin: 0 0 0.35rem 0; font-weight: 700; display: flex; align-items: center; gap: 8px;">${comp}</h3>
                                        <p style="color: #71717a; font-size: 0.8rem; margin: 0;">Asked in tech rounds & coding assessments.</p>
                                    </div>
                                    <div style="margin-top: 1.2rem; padding-top: 0.9rem; border-top: 1px solid rgba(255,255,255,0.06); display: flex; justify-content: space-between; align-items: center; color: ${logo.color}; font-size: 0.82rem; font-weight: 600;">
                                        <span>Solve Questions</span>
                                        <i class="fa-solid fa-arrow-right"></i>
                                    </div>
                                </div>`;
                            }).join('');
                        };
                        return `
                        <div class="fade-in">
                            <div style="margin-bottom: 1.5rem; display: flex; justify-content: space-between; align-items: flex-end; gap: 1rem; flex-wrap: wrap;">
                                <div>
                                    <h2 style="font-size: 1.4rem; margin: 0 0 0.4rem 0; color: #fff;">🏢 Top Tech Company Interview Questions</h2>
                                    <p style="color: var(--text-dim); font-size: 0.9rem; margin: 0;">Practice frequently asked coding interview problems organized by tech companies.</p>
                                </div>
                                <select id="ca-company-sort-select" onchange="window.setCaCompanySortBy(this.value)" style="background: #13161d; border: 1px solid rgba(255,255,255,0.1); color: #f4f4f5; padding: 8px 12px; border-radius: 8px; font-size: 0.82rem; outline: none; cursor: pointer; min-width: 195px;">
                                    <option value="az" ${companySort === 'az' ? 'selected' : ''}>Name (A ➔ Z)</option>
                                    <option value="za" ${companySort === 'za' ? 'selected' : ''}>Name (Z ➔ A)</option>
                                    <option value="count-desc" ${companySort === 'count-desc' ? 'selected' : ''}>Questions (High ➔ Low)</option>
                                    <option value="count-asc" ${companySort === 'count-asc' ? 'selected' : ''}>Questions (Low ➔ High)</option>
                                </select>
                            </div>
                            <div id="ca-companies-grid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 1.2rem; padding-bottom: 3rem;">
                                ${window.getCaCompaniesGridHTML()}
                            </div>
                        </div>`;
                    })() : ''}

                    <!-- TAB CONTENT: CONTESTS -->
                    ${window.caFilterTab === 'contests' ? (() => {
                        // ── Monthly Contest Setup (Locked per user per month; persisted local + cloud) ──
                        const myId = window.currentUser?.id || 'me';
                        const now = new Date();
                        const monthKey = caGetMonthKey(now);
                        const contestState = (window._caMonthlyContest && window._caMonthlyContest.monthKey === monthKey)
                            ? window._caMonthlyContest
                            : caInitMonthlyContestState(myId, userStats);

                        const contestProblems = caResolveContestProblems(contestState.ids);
                        const XP_DIST = window.CA_CONTEST_XP_DIST;
                        const BONUS_XP = window.CA_CONTEST_BONUS_XP;

                        const contestSolved = contestState.done || {};
                        const solvedCount = [0, 1, 2, 3, 4].filter(qi => !!contestSolved[qi]).length;
                        const contestFullDone = solvedCount >= 5 && contestProblems.every((p, qi) => !!contestSolved[qi]);
                        const earnedXP = contestProblems.reduce((sum, p, qi) => sum + (contestSolved[qi] ? XP_DIST[qi] : 0), 0);

                        // Timer: time until 1st of next month (00:00:00)
                        const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1, 0, 0, 0, 0);
                        const msLeft = nextMonth - now;
                        const dLeft = Math.floor(msLeft / 86400000);
                        const hLeft = Math.floor((msLeft % 86400000) / 3600000);
                        const mLeft = Math.floor((msLeft % 3600000) / 60000);
                        const sLeft = Math.floor((msLeft % 60000) / 1000);
                        const timerStr = `${String(dLeft).padStart(2,'0')}d ${String(hLeft).padStart(2,'0')}h ${String(mLeft).padStart(2,'0')}m ${String(sLeft).padStart(2,'0')}s`;

                        const monthNames = ["January","February","March","April","May","June","July","August","September","October","November","December"];
                        const contestTitle = `${monthNames[now.getMonth()]} ${now.getFullYear()} Monthly Contest`;
                        const progressPct = Math.round((solvedCount / 5) * 100);

                        // Register solve handler
                        window.caContestSolve = function(qi) {
                            const cs = (window._caMonthlyContest && window._caMonthlyContest.monthKey === caGetMonthKey())
                                ? (window._caMonthlyContest.done || {})
                                : {};
                            if (cs[qi]) { alert('You already solved this contest problem!'); return; }
                            const prob = contestProblems[qi];
                            if (prob) window.startSpecificProblem(prob._idx, true, qi);
                        };

                        // Start live timer
                        if (window._caContestTimerInterval) clearInterval(window._caContestTimerInterval);
                        window._caContestTimerInterval = setInterval(() => {
                            const el = document.getElementById('ca-contest-timer');
                            if (!el) { clearInterval(window._caContestTimerInterval); return; }
                            const n2 = new Date();
                            const nm = new Date(n2.getFullYear(), n2.getMonth() + 1, 1, 0, 0, 0, 0);
                            const ms = nm - n2;
                            if (ms <= 0) { el.textContent = '00d 00h 00m 00s'; return; }
                            const d2 = Math.floor(ms / 86400000);
                            const h2 = Math.floor((ms % 86400000) / 3600000);
                            const m2 = Math.floor((ms % 3600000) / 60000);
                            const s2 = Math.floor((ms % 60000) / 1000);
                            el.textContent = `${String(d2).padStart(2,'0')}d ${String(h2).padStart(2,'0')}h ${String(m2).padStart(2,'0')}m ${String(s2).padStart(2,'0')}s`;
                        }, 1000);

                        const diffColor = d => d === 'Easy' ? '#10b981' : d === 'Medium' ? '#f59e0b' : (d === 'Mega Hard' || d === 'Very Hard') ? '#a855f7' : '#ef4444';
                        const diffBg    = d => d === 'Easy' ? 'rgba(16,185,129,0.12)' : d === 'Medium' ? 'rgba(245,158,11,0.12)' : (d === 'Mega Hard' || d === 'Very Hard') ? 'rgba(168,85,247,0.12)' : 'rgba(239,68,68,0.12)';
                        const diffLabel = d => (d === 'Mega Hard' || d === 'Very Hard') ? 'Very Hard' : d;

                        const totalEarnedWithBonus = earnedXP + (contestFullDone ? BONUS_XP : 0);

                        return `
                        <style>
                            @keyframes caContestBorder {
                                0% { transform: rotate(0deg); }
                                100% { transform: rotate(360deg); }
                            }
                            @keyframes caContestReveal {
                                0% { opacity: 0; transform: translateY(8px); }
                                100% { opacity: 1; transform: translateY(0); }
                            }
                            @keyframes caContestSlideUp {
                                0% { opacity: 0; transform: translateY(6px); }
                                100% { opacity: 1; transform: translateY(0); }
                            }
                            @keyframes caBarFill {
                                0% { transform: scaleX(0); }
                                100% { transform: scaleX(1); }
                            }
                            @keyframes caProgressSweep {
                                0% { transform: translateX(-120%); }
                                60%, 100% { transform: translateX(260%); }
                            }
                            @keyframes caCheckPopIn {
                                0% { opacity: 0; transform: scale(0.75); }
                                100% { opacity: 1; transform: scale(1); }
                            }
                            .ca-contest-hero {
                                position: relative;
                                z-index: 1;
                                flex-shrink: 0;
                                border-radius: 14px;
                                padding: 1.25px;
                                overflow: hidden;
                                background: rgba(255, 255, 255, 0.07);
                                box-shadow: 0 14px 36px rgba(0, 0, 0, 0.44);
                                animation: caContestReveal 0.38s cubic-bezier(0.22, 1, 0.36, 1) both;
                            }
                            .ca-contest-hero::before {
                                content: '';
                                position: absolute;
                                z-index: -2;
                                left: -50%;
                                top: -150%;
                                width: 200%;
                                height: 400%;
                                background: conic-gradient(
                                    from 0deg,
                                    transparent 0deg,
                                    transparent 265deg,
                                    rgba(245, 158, 11, 0.28) 295deg,
                                    rgba(255, 255, 255, 0.42) 328deg,
                                    rgba(245, 158, 11, 0.22) 348deg,
                                    transparent 360deg
                                );
                                animation: caContestBorder 7.5s linear infinite;
                                pointer-events: none;
                                will-change: transform;
                            }
                            .ca-contest-hero-inner {
                                border-radius: 12.75px;
                                background: linear-gradient(155deg, #101218 0%, #090b0f 100%);
                                padding: 1rem 1.3rem;
                                display: flex;
                                align-items: center;
                                justify-content: space-between;
                                gap: 1.5rem;
                                flex-wrap: wrap;
                            }
                            .ca-contest-stat-box {
                                background: #07090d;
                                border: 1px solid rgba(255, 255, 255, 0.08);
                                border-radius: 10px;
                                padding: 0.52rem 0.95rem;
                                text-align: center;
                            }
                            .ca-contest-progress-block {
                                flex: 1;
                                min-width: 210px;
                                max-width: 300px;
                            }
                            .ca-contest-progress-track {
                                position: relative;
                                height: 8px;
                                background: rgba(255, 255, 255, 0.07);
                                border: 1px solid rgba(255, 255, 255, 0.06);
                                border-radius: 99px;
                                overflow: hidden;
                            }
                            .ca-contest-progress-fill {
                                position: relative;
                                overflow: hidden;
                                height: 100%;
                                border-radius: 99px;
                                background: linear-gradient(90deg, #f59e0b 0%, #10b981 100%);
                                transform-origin: left center;
                                animation: caBarFill 0.6s cubic-bezier(0.22, 1, 0.36, 1) 0.08s both;
                            }
                            .ca-contest-progress-fill::after {
                                content: '';
                                position: absolute;
                                top: 0;
                                left: 0;
                                width: 35%;
                                height: 100%;
                                background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.24), transparent);
                                animation: caProgressSweep 3s cubic-bezier(0.4, 0, 0.2, 1) infinite;
                            }
                            .ca-contest-panel {
                                flex: 1;
                                min-height: 0;
                                background: #0b0d11;
                                border: 1px solid rgba(255, 255, 255, 0.085);
                                border-radius: 14px;
                                display: flex;
                                flex-direction: column;
                                overflow: hidden;
                                box-shadow: 0 12px 32px rgba(0, 0, 0, 0.38);
                                animation: caContestSlideUp 0.4s cubic-bezier(0.22, 1, 0.36, 1) 0.06s both;
                            }
                            .ca-contest-row {
                                position: relative;
                                display: flex;
                                justify-content: space-between;
                                align-items: center;
                                padding: 0 1.25rem;
                                gap: 12px;
                            }
                            .ca-contest-check-badge {
                                width: 30px;
                                height: 30px;
                                border-radius: 8px;
                                background: rgba(16, 185, 129, 0.10);
                                border: 1px solid rgba(16, 185, 129, 0.25);
                                display: flex;
                                align-items: center;
                                justify-content: center;
                                flex-shrink: 0;
                            }
                            .ca-contest-check-inner {
                                width: 17px;
                                height: 17px;
                                border-radius: 50%;
                                background: #10b981;
                                color: #052e16;
                                display: flex;
                                align-items: center;
                                justify-content: center;
                                font-size: 0.58rem;
                                font-weight: 900;
                                animation: caCheckPopIn 0.32s cubic-bezier(0.22, 1, 0.36, 1) both;
                            }
                            .ca-contest-solved-pill {
                                background: rgba(16, 185, 129, 0.08);
                                color: #e4e4e7;
                                border: 1px solid rgba(16, 185, 129, 0.22);
                                padding: 5px 12px;
                                border-radius: 8px;
                                font-weight: 600;
                                font-size: 0.75rem;
                                min-width: 86px;
                                display: inline-flex;
                                align-items: center;
                                justify-content: center;
                                gap: 6px;
                            }
                            .ca-contest-solved-dot {
                                width: 13px;
                                height: 13px;
                                border-radius: 50%;
                                background: #10b981;
                                color: #052e16;
                                display: inline-flex;
                                align-items: center;
                                justify-content: center;
                                font-size: 0.48rem;
                                flex-shrink: 0;
                            }
                            .ca-contest-solve-btn {
                                background: #f4f4f5;
                                color: #09090b;
                                border: none;
                                padding: 6px 14px;
                                border-radius: 8px;
                                font-weight: 700;
                                cursor: pointer;
                                font-size: 0.78rem;
                                min-width: 86px;
                                display: inline-flex;
                                align-items: center;
                                justify-content: center;
                                gap: 5px;
                            }
                        </style>
                        <div style="display: flex; flex-direction: column; flex: 1; min-height: 0; height: 100%; gap: 0.85rem; overflow: hidden;">
                            <!-- COMPACT UNIFIED CONTEST HEADER + PROGRESS + TIMER -->
                            <div class="ca-contest-hero">
                                <div class="ca-contest-hero-inner">
                                    <div style="min-width: 220px;">
                                        <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px;">
                                            <span style="background: rgba(245, 158, 11, 0.12); border: 1px solid rgba(245, 158, 11, 0.28); color: #fbbf24; font-size: 0.63rem; font-weight: 700; padding: 2px 9px; border-radius: 6px; text-transform: uppercase; letter-spacing: 0.9px; display: inline-flex; align-items: center; gap: 5px;"><i class="fa-solid fa-trophy" style="font-size: 0.6rem;"></i> Monthly Contest</span>
                                            ${contestFullDone ? `<span style="background: rgba(16, 185, 129, 0.11); border: 1px solid rgba(16, 185, 129, 0.26); color: #34d399; font-size: 0.63rem; font-weight: 700; padding: 2px 9px; border-radius: 6px; text-transform: uppercase; letter-spacing: 0.6px; display: inline-flex; align-items: center; gap: 5px;"><span class="ca-contest-solved-dot" style="width: 11px; height: 11px; font-size: 0.44rem;"><i class="fa-solid fa-check"></i></span> Completed</span>` : ''}
                                        </div>
                                        <h2 style="font-size: 1.24rem; margin: 0; color: #f4f4f5; font-weight: 800; letter-spacing: -0.3px;">${contestTitle}</h2>
                                    </div>

                                    <div class="ca-contest-progress-block">
                                        <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 8px; font-size: 0.76rem;">
                                            <span style="color: #a1a1aa; font-weight: 600;">Monthly Progress</span>
                                            <span style="color: ${contestFullDone ? '#34d399' : '#fbbf24'}; font-weight: 700; font-family: 'JetBrains Mono', monospace;">${solvedCount}/5 Solved <span style="color: #71717a; font-weight: 500;">· ${progressPct}%</span></span>
                                        </div>
                                        <div class="ca-contest-progress-track">
                                            <div class="ca-contest-progress-fill" style="width: ${progressPct}%;"></div>
                                        </div>
                                    </div>

                                    <div style="display: flex; align-items: center; gap: 0.65rem; flex-shrink: 0;">
                                        <div class="ca-contest-stat-box" style="min-width: 126px;">
                                            <div style="color: #34d399; font-size: 1.04rem; font-weight: 800; font-family: 'JetBrains Mono', monospace; line-height: 1.1;">+${totalEarnedWithBonus} <span style="font-size: 0.72rem; color: #71717a; font-weight: 600;">/ 500</span></div>
                                            <div style="color: #71717a; font-size: 0.6rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; margin-top: 3px;">${contestFullDone ? 'XP · Bonus Claimed' : 'XP · +200 Bonus'}</div>
                                        </div>
                                        <div class="ca-contest-stat-box" style="border-color: rgba(245, 158, 11, 0.22); min-width: 148px;">
                                            <div style="display: inline-flex; align-items: center; gap: 6px; justify-content: center;">
                                                <i class="fa-regular fa-clock" style="color: #fbbf24; font-size: 0.74rem;"></i>
                                                <div id="ca-contest-timer" style="color: #fbbf24; font-size: 0.98rem; font-weight: 800; font-family: 'JetBrains Mono', monospace; letter-spacing: 0.7px; line-height: 1.15;">${timerStr}</div>
                                            </div>
                                            <div style="color: #71717a; font-size: 0.6rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; margin-top: 3px;">Resets In</div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <!-- COMPACT RULES & FORMAT BAR -->
                            <div style="flex-shrink: 0; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.55rem;">
                                ${[
                                    {icon:'fa-bolt', text:'2 Easy · 1 Med · 1 Hard · 1 V.Hard', color:'#e4e4e7'},
                                    {icon:'fa-lock', text:'Locked till end of month', color:'#a1a1aa'},
                                    {icon:'fa-shield-halved', text:'Counts toward Leaderboard XP', color:'#34d399'},
                                    {icon:'fa-gift', text:'+200 Bonus XP when all 5 solved', color:'#fbbf24'}
                                ].map((r, ri) => `
                                <div style="display: flex; align-items: center; gap: 7px; background: #0b0d11; border: 1px solid rgba(255,255,255,0.075); border-radius: 9px; padding: 6px 10px; font-size: 0.74rem; color: #cbd5e1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; animation: caContestSlideUp 0.34s cubic-bezier(0.22, 1, 0.36, 1) ${(0.04 + ri * 0.04).toFixed(3)}s both;">
                                    <i class="fa-solid ${r.icon}" style="color:${r.color}; flex-shrink: 0; font-size: 0.74rem;"></i>
                                    <span style="overflow: hidden; text-overflow: ellipsis;">${r.text}</span>
                                </div>`).join('')}
                            </div>

                            <!-- SINGLE-VIEW CONTEST PROBLEM SET PANEL -->
                            <div class="ca-contest-panel">
                                <div style="flex-shrink: 0; display: flex; justify-content: space-between; align-items: center; padding: 0.68rem 1.25rem; background: #101319; border-bottom: 1px solid rgba(255,255,255,0.07);">
                                    <div style="display: flex; align-items: center; gap: 8px; color: #f4f4f5; font-weight: 700; font-size: 0.85rem;">
                                        <i class="fa-solid fa-list-check" style="color:#fbbf24; font-size: 0.8rem;"></i>
                                        <span>Contest Problem Set — ${monthNames[now.getMonth()]} ${now.getFullYear()}</span>
                                    </div>
                                    <span style="font-size: 0.73rem; color: #a1a1aa; font-family: 'JetBrains Mono', monospace;">
                                        Total Possible: <strong style="color:#fbbf24;">500 XP</strong>
                                    </span>
                                </div>

                                <div style="flex: 1; min-height: 0; display: grid; grid-template-rows: repeat(5, minmax(0, 1fr));">
                                    ${contestProblems.map((p, qi) => {
                                        const solved = !!contestSolved[qi];
                                        const xp = XP_DIST[qi];
                                        const rowDelay = (0.06 + qi * 0.045).toFixed(3);
                                        return `
                                        <div onclick="${solved ? '' : `window.caContestSolve(${qi})`}" class="ca-contest-row" style="background: ${solved ? 'rgba(255,255,255,0.012)' : 'transparent'}; border-bottom: ${qi < 4 ? '1px solid rgba(255,255,255,0.055)' : 'none'}; cursor: ${solved ? 'default' : 'pointer'}; animation: caContestSlideUp 0.34s cubic-bezier(0.22, 1, 0.36, 1) ${rowDelay}s both;">
                                            <div style="display: flex; align-items: center; gap: 12px; flex: 1; min-width: 0;">
                                                ${solved
                                                    ? `<div class="ca-contest-check-badge"><div class="ca-contest-check-inner"><i class="fa-solid fa-check"></i></div></div>`
                                                    : `<div style="width: 30px; height: 30px; border-radius: 8px; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08); display: flex; align-items: center; justify-content: center; font-weight: 700; font-family: 'JetBrains Mono', monospace; color: #a1a1aa; font-size: 0.78rem; flex-shrink: 0;">Q${qi+1}</div>`
                                                }
                                                <div style="min-width: 0; display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
                                                    <span style="color: ${solved ? '#e4e4e7' : '#f4f4f5'}; font-weight: 600; font-size: 0.9rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${p.title}</span>
                                                    <span style="color: #71717a; font-size: 0.71rem; background: rgba(255,255,255,0.035); border: 1px solid rgba(255,255,255,0.06); padding: 2px 8px; border-radius: 5px;">${p.category || 'Algorithm'}</span>
                                                </div>
                                            </div>
                                            <div style="display: flex; align-items: center; gap: 10px; flex-shrink: 0;">
                                                <span style="color: ${diffColor(p.difficulty)}; background: ${diffBg(p.difficulty)}; border: 1px solid ${diffColor(p.difficulty)}33; font-size: 0.71rem; font-weight: 600; padding: 3px 10px; border-radius: 6px; min-width: 68px; text-align: center;">${diffLabel(p.difficulty)}</span>
                                                <span style="color: #e4e4e7; font-weight: 600; font-family: 'JetBrains Mono', monospace; font-size: 0.81rem; min-width: 58px; text-align: right;">+${xp} XP</span>
                                                ${solved
                                                    ? `<span class="ca-contest-solved-pill"><span class="ca-contest-solved-dot"><i class="fa-solid fa-check"></i></span>Solved</span>`
                                                    : `<button onclick="event.stopPropagation(); window.caContestSolve(${qi})" class="ca-contest-solve-btn">Solve →</button>`
                                                }
                                            </div>
                                        </div>`;
                                    }).join('')}
                                </div>

                                <!-- SLIM XP BREAKDOWN FOOTER -->
                                <div style="flex-shrink: 0; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; padding: 0.58rem 1.25rem; background: #0e1117; border-top: 1px solid rgba(255,255,255,0.065); font-size: 0.72rem; animation: caContestSlideUp 0.36s cubic-bezier(0.22, 1, 0.36, 1) 0.28s both;">
                                    <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                                        <span style="color: #71717a; font-weight: 700; text-transform: uppercase; letter-spacing: 0.6px; margin-right: 4px;"><i class="fa-solid fa-star" style="color:#fbbf24;margin-right:4px;"></i>XP:</span>
                                        ${contestProblems.map((p, qi) => {
                                            const s = !!contestSolved[qi];
                                            return `<span style="padding: 2px 8px; border-radius: 6px; font-family: 'JetBrains Mono', monospace; font-weight: 600; display: inline-flex; align-items: center; gap: 4px; background: rgba(255,255,255,0.035); color: ${s ? '#e4e4e7' : '#71717a'}; border: 1px solid ${s ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.06)'};">Q${qi+1} ${s ? '<i class="fa-solid fa-check" style="color:#10b981;font-size:0.58rem;"></i>' : ''}+${XP_DIST[qi]}</span>`;
                                        }).join('')}
                                        <span style="padding: 2px 8px; border-radius: 6px; font-family: 'JetBrains Mono', monospace; font-weight: 600; background: ${contestFullDone ? 'rgba(245,158,11,0.12)' : 'rgba(255,255,255,0.03)'}; color: ${contestFullDone ? '#fbbf24' : '#71717a'}; border: 1px solid ${contestFullDone ? 'rgba(245,158,11,0.28)' : 'rgba(255,255,255,0.06)'};">Bonus +200</span>
                                    </div>
                                    <div style="color: #94a3b8; font-family: 'JetBrains Mono', monospace; font-weight: 600;">
                                        Month Total: <span style="color: #34d399; font-weight: 700;">+${totalEarnedWithBonus}</span> / 500 XP
                                    </div>
                                </div>
                            </div>
                        </div>`;
                    })() : ''}


                    <!-- TAB CONTENT: LEADERBOARDS -->
                    ${window.caFilterTab === 'leaderboards' ? (() => {
                        const caEsc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
                        const caSafeUrl = (uUrl) => {
                            const s = typeof uUrl === 'string' ? uUrl.trim() : '';
                            if (!s) return '';
                            if (/^(https?:\/\/|\/|assets\/|\.\.\/assets\/|data:image\/(png|jpe?g|webp|gif|svg\+xml);)/i.test(s)) return caEsc(s);
                            return '';
                        };
                        const cleanOrg = (col) => {
                            const c = typeof col === 'string' ? col.trim() : '';
                            if (!c || /^(unknown|organization|n\/a|none|null|undefined)$/i.test(c)) return 'Community';
                            return c;
                        };
                        const renderCoderAvatar = (u, isMe, size = 32, ringColor = '') => {
                            const rawAv = caSafeUrl(u.avatar);
                            const initial = caEsc((u.name && u.name.trim()) ? u.name.trim()[0].toUpperCase() : '?');
                            const borderCol = ringColor || (isMe ? 'rgba(245,158,11,0.55)' : 'rgba(255,255,255,0.16)');
                            const bgCol = isMe ? 'rgba(245,158,11,0.2)' : 'rgba(255,255,255,0.08)';
                            const txtCol = isMe ? '#fbbf24' : '#e4e4e7';
                            const fallbackStyle = `width:${size}px;height:${size}px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:${Math.max(11, Math.round(size * 0.42))}px;font-weight:800;flex-shrink:0;background:${bgCol};color:${txtCol};border:1.5px solid ${borderCol};box-shadow:0 4px 12px rgba(0,0,0,0.4);`;
                            const imgStyle = `width:${size}px;height:${size}px;border-radius:50%;object-fit:cover;flex-shrink:0;border:1.5px solid ${borderCol};box-shadow:0 4px 12px rgba(0,0,0,0.45);`;
                            if (rawAv) {
                                return `<img src="${rawAv}" alt="" style="${imgStyle}" onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='inline-flex';"><span style="${fallbackStyle.replace('inline-flex', 'none')}">${initial}</span>`;
                            }
                            if (u.id) {
                                return `<img data-lb-uid="${caEsc(u.id)}" alt="" style="display:none;${imgStyle}" onload="this.style.display='inline-block';if(this.nextElementSibling)this.nextElementSibling.style.display='none';" onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='inline-flex';"><span style="${fallbackStyle}">${initial}</span>`;
                            }
                            return `<span style="${fallbackStyle}">${initial}</span>`;
                        };

                        window.getCaLbMyStripHTML = function() {
                            const lb = window.caLeaderboardData || [];
                            const isMonthly = (window.caLbMode || 'monthly') === 'monthly';
                            const activeUid = (window.currentUser && !window.currentUser.isGuest && (window.currentUser.uid || window.currentUser.id))
                                || window.firebaseServices?.auth?.currentUser?.uid
                                || window.auth?.currentUser?.uid
                                || null;
                            const meIdx = lb.findIndex(u => u.isMe || (activeUid && u.id === activeUid));
                            const me = meIdx >= 0 ? lb[meIdx] : null;
                            const myRankStr = meIdx >= 0 ? `#${meIdx + 1}` : '—';
                            const myXpVal = me ? Number(me.xp || 0).toLocaleString() : (isMonthly ? '0' : Number(window.currentUser?.coding_xp || 0).toLocaleString());
                            const mySolvedVal = me ? me.solved : (isMonthly ? 0 : (window.caSolvedProblems ? window.caSolvedProblems.length : 0));
                            const accentCol = isMonthly ? '#fbbf24' : '#38bdf8';
                            const accentBorder = isMonthly ? 'rgba(245,158,11,0.3)' : 'rgba(56,189,248,0.3)';
                            return `
                            <div style="display:flex;align-items:center;gap:0.65rem;flex-wrap:wrap;">
                                <div style="background:#0b0d11;border:1px solid ${accentBorder};border-radius:10px;padding:7px 14px;text-align:center;min-width:86px;box-shadow:inset 0 1px 0 rgba(255,255,255,0.04);">
                                    <div style="font-size:0.6rem;color:#a1a1aa;font-weight:700;text-transform:uppercase;letter-spacing:0.6px;">${isMonthly ? 'Month Rank' : 'Global Rank'}</div>
                                    <div style="font-size:1rem;font-weight:800;color:${accentCol};font-family:'JetBrains Mono',monospace;margin-top:1px;">${myRankStr}</div>
                                </div>
                                <div style="background:#0b0d11;border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:7px 14px;text-align:center;min-width:86px;box-shadow:inset 0 1px 0 rgba(255,255,255,0.04);">
                                    <div style="font-size:0.6rem;color:#a1a1aa;font-weight:700;text-transform:uppercase;letter-spacing:0.6px;">${isMonthly ? 'Mo. Solved' : 'Solved'}</div>
                                    <div style="font-size:1rem;font-weight:800;color:#34d399;font-family:'JetBrains Mono',monospace;margin-top:1px;">${mySolvedVal}</div>
                                </div>
                                <div style="background:#0b0d11;border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:7px 14px;text-align:center;min-width:96px;box-shadow:inset 0 1px 0 rgba(255,255,255,0.04);">
                                    <div style="font-size:0.6rem;color:#a1a1aa;font-weight:700;text-transform:uppercase;letter-spacing:0.6px;">${isMonthly ? 'Month XP' : 'Total XP'}</div>
                                    <div style="font-size:1rem;font-weight:800;color:#f4f4f5;font-family:'JetBrains Mono',monospace;margin-top:1px;">${myXpVal}</div>
                                </div>
                            </div>`;
                        };

                        window.getCaLbPodiumHTML = function() {
                            const lb = window.caLeaderboardData || [];
                            if (lb.length === 0) return '';
                            const isMonthly = (window.caLbMode || 'monthly') === 'monthly';
                            const slots = [
                                { idx: 1, rank: 2, label: '#2 SILVER', icon: '🥈', accent: '#cbd5e1', border: 'rgba(203,213,225,0.28)', bg: 'linear-gradient(165deg, rgba(203,213,225,0.08) 0%, #0b0d11 68%)', glow: '0 10px 28px rgba(0,0,0,0.45)', avSize: 40, order: 1 },
                                { idx: 0, rank: 1, label: isMonthly ? '👑 #1 SEASON LEADER' : '👑 #1 ALL-TIME', icon: '👑', accent: isMonthly ? '#fbbf24' : '#38bdf8', border: isMonthly ? 'rgba(251,191,36,0.45)' : 'rgba(56,189,248,0.45)', bg: isMonthly ? 'linear-gradient(165deg, rgba(245,158,11,0.14) 0%, #0b0d11 72%)' : 'linear-gradient(165deg, rgba(56,189,248,0.14) 0%, #0b0d11 72%)', glow: '0 14px 36px rgba(0,0,0,0.55)', avSize: 46, order: 2 },
                                { idx: 2, rank: 3, label: '#3 BRONZE', icon: '🥉', accent: '#fb923c', border: 'rgba(251,146,60,0.28)', bg: 'linear-gradient(165deg, rgba(249,115,22,0.08) 0%, #0b0d11 68%)', glow: '0 10px 28px rgba(0,0,0,0.45)', avSize: 40, order: 3 }
                            ];
                            return slots.map(s => {
                                const u = lb[s.idx];
                                if (!u) return '<div></div>';
                                const isMe = u.isMe || (window.currentUser && u.id === window.currentUser.id);
                                const isFirst = s.rank === 1;
                                const prizeBadge = isMonthly
                                    ? `<span style="font-size:0.62rem;font-weight:700;color:#34d399;background:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.28);padding:2px 7px;border-radius:999px;">🎁 1 Mo Free Pro</span>`
                                    : `<span style="font-size:0.72rem;color:#71717a;font-family:\'JetBrains Mono\',monospace;">Rank #${s.rank}</span>`;
                                return `
                                <div style="order:${s.order};position:relative;background:${s.bg};border:1px solid ${isMe ? '#fbbf24' : s.border};border-radius:14px;padding:${isFirst ? '0.9rem 1.05rem' : '0.8rem 1rem'};box-shadow:${s.glow}, inset 0 1px 0 rgba(255,255,255,0.06);display:flex;flex-direction:column;gap:0.65rem;">
                                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                                        <span style="font-size:0.64rem;font-weight:800;letter-spacing:0.8px;color:${s.accent};background:rgba(255,255,255,0.045);border:1px solid ${s.border};padding:2px 8px;border-radius:100px;">${s.label}</span>
                                        ${isMe ? '<span style="background:#fbbf24;color:#09090b;font-size:0.6rem;padding:2px 7px;border-radius:5px;font-weight:900;letter-spacing:0.4px;">YOU</span>' : prizeBadge}
                                    </div>
                                    <div style="display:flex;align-items:center;gap:11px;min-width:0;">
                                        ${renderCoderAvatar(u, isMe, s.avSize, s.accent)}
                                        <div style="min-width:0;flex:1;">
                                            <div style="color:${isFirst || isMe ? '#ffffff' : '#f4f4f5'};font-weight:800;font-size:${isFirst ? '0.98rem' : '0.9rem'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${caEsc(u.name)}</div>
                                            <div style="color:#8e95a2;font-size:0.72rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:1px;">${caEsc(cleanOrg(u.college))}</div>
                                        </div>
                                    </div>
                                    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding-top:0.55rem;border-top:1px solid rgba(255,255,255,0.065);text-align:center;">
                                        <div style="background:rgba(255,255,255,0.025);border-radius:7px;padding:4px 6px;">
                                            <div style="color:${s.accent};font-weight:800;font-size:0.84rem;font-family:'JetBrains Mono',monospace;">${Number(u.xp || 0).toLocaleString()}</div>
                                            <div style="color:#71717a;font-size:0.58rem;text-transform:uppercase;font-weight:700;">XP</div>
                                        </div>
                                        <div style="background:rgba(255,255,255,0.025);border-radius:7px;padding:4px 6px;">
                                            <div style="color:#34d399;font-weight:800;font-size:0.84rem;font-family:'JetBrains Mono',monospace;">${u.solved}</div>
                                            <div style="color:#71717a;font-size:0.58rem;text-transform:uppercase;font-weight:700;">Solved</div>
                                        </div>
                                        <div style="background:rgba(255,255,255,0.025);border-radius:7px;padding:4px 6px;">
                                            <div style="color:#f97316;font-weight:800;font-size:0.84rem;font-family:'JetBrains Mono',monospace;">🔥 ${u.streak}</div>
                                            <div style="color:#71717a;font-size:0.58rem;text-transform:uppercase;font-weight:700;">Streak</div>
                                        </div>
                                    </div>
                                </div>`;
                            }).join('');
                        };

                        window.getCaLeaderboardHTML = function() {
                            const lb = window.caLeaderboardData || [];
                            if (lb.length === 0) {
                                if (window._caLeaderboardLoading) {
                                    const lbl = window.caLbMode === 'monthly' ? 'Monthly' : 'Global';
                                    return `<tr><td colspan="6" style="padding: 2.5rem; text-align: center; color: #94a3b8;"><i class="fa-solid fa-spinner fa-spin" style="margin-right:8px;color:#fbbf24;"></i>Loading ${lbl} Standings...</td></tr>`;
                                }
                                return `<tr><td colspan="6" style="padding: 2.2rem; text-align: center; color: #71717a;">No leaderboard data available yet. Be the first to solve a challenge!</td></tr>`;
                            }

                            const startIdx = lb.length > 3 ? 3 : 0;
                            const tableSlice = lb.slice(startIdx, 20);
                            const activeUid = (window.currentUser && !window.currentUser.isGuest && (window.currentUser.uid || window.currentUser.id))
                                || window.firebaseServices?.auth?.currentUser?.uid
                                || window.auth?.currentUser?.uid
                                || null;
                            const renderRow = (u, r, isPinnedOutside = false) => {
                                const isMe = u.isMe || (activeUid && u.id === activeUid);
                                let rankBadge = `<span style="display:inline-flex;align-items:center;justify-content:center;min-width:34px;padding:3px 8px;border-radius:7px;font-family:'JetBrains Mono',monospace;font-size:0.78rem;font-weight:800;background:${isMe ? 'rgba(245,158,11,0.16)' : 'rgba(255,255,255,0.04)'};color:${isMe ? '#fbbf24' : '#94a3b8'};border:1px solid ${isMe ? 'rgba(245,158,11,0.35)' : 'rgba(255,255,255,0.06)'};">#${r}</span>`;
                                if (r === 1) rankBadge = `<span style="font-weight:800;color:#fbbf24;">👑 #1</span>`;
                                else if (r === 2) rankBadge = `<span style="font-weight:800;color:#d4d4d8;">🥈 #2</span>`;
                                else if (r === 3) rankBadge = `<span style="font-weight:800;color:#fb923c;">🥉 #3</span>`;

                                const rowBg = isMe
                                    ? 'background: linear-gradient(90deg, rgba(245,158,11,0.14), rgba(245,158,11,0.04)); box-shadow: inset 3px 0 0 #fbbf24;'
                                    : 'background: transparent;';
                                const topBorder = isPinnedOutside ? 'border-top: 1px dashed rgba(245,158,11,0.35);' : '';

                                return `
                                <tr style="border-bottom: 1px solid rgba(255,255,255,0.045); transition: background 0.16s ease; ${rowBg} ${topBorder}" onmouseover="if(!${isMe})this.style.background='rgba(255,255,255,0.025)'" onmouseout="if(!${isMe})this.style.background='transparent'">
                                    <td style="padding: 11px 18px;">${rankBadge}</td>
                                    <td style="padding: 11px 18px; font-weight: ${isMe ? '800' : '600'}; color: ${isMe ? '#fbbf24' : '#f4f4f5'};">
                                        <div style="display:flex;align-items:center;gap:11px;">
                                            ${renderCoderAvatar(u, isMe, 32)}
                                            <span style="font-size:0.88rem;">${caEsc(u.name)}</span>
                                            ${isMe ? '<span style="background:#fbbf24;color:#09090b;font-size:0.6rem;padding:2px 7px;border-radius:4px;font-weight:900;letter-spacing:0.4px;">YOU</span>' : ''}
                                        </div>
                                    </td>
                                    <td style="padding: 11px 18px;">
                                        <span style="color:#a1a1aa;font-size:0.78rem;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.06);padding:3px 10px;border-radius:6px;display:inline-block;max-width:210px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${caEsc(cleanOrg(u.college))}</span>
                                    </td>
                                    <td style="padding: 11px 18px;">
                                        <span style="color:#34d399;background:rgba(16,185,129,0.1);border:1px solid rgba(16,185,129,0.22);padding:3px 10px;border-radius:100px;font-size:0.76rem;font-weight:700;font-family:'JetBrains Mono',monospace;">${u.solved} solved</span>
                                    </td>
                                    <td style="padding: 11px 18px;">
                                        <span style="color:#fb923c;background:rgba(249,115,22,0.09);border:1px solid rgba(249,115,22,0.2);padding:3px 9px;border-radius:100px;font-size:0.75rem;font-weight:700;">🔥 ${u.streak}d</span>
                                    </td>
                                    <td style="padding: 11px 18px; text-align: right; font-weight: 800; color: ${isMe ? '#fbbf24' : '#f4f4f5'}; font-family: 'JetBrains Mono', monospace; font-size:0.88rem;">${Number(u.xp || 0).toLocaleString()} XP</td>
                                </tr>`;
                            };
                            let html = tableSlice.map((u, idx) => renderRow(u, startIdx + idx + 1, false)).join('');
                            const myIdx = lb.findIndex(u => u.isMe || (activeUid && u.id === activeUid));
                            if (myIdx >= 20) {
                                html += renderRow(lb[myIdx], myIdx + 1, true);
                            }
                            const countEl = document.getElementById('ca-lb-count-label');
                            if (countEl) {
                                countEl.textContent = `Top ${Math.min(20, lb.length)} out of ${lb.length}`;
                            }
                            return html;
                        };

                        return `
                        <div class="fade-in" style="display:flex;flex-direction:column;flex:1;min-height:0;height:100%;gap:0.85rem;overflow:hidden;">
                            <!-- HEADER + SEGMENTED MODE SWITCHER + YOUR STANDINGS STRIP -->
                            <div id="ca-lb-header-card" style="flex-shrink:0;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:1rem;background:${(window.caLbMode || 'monthly') === 'monthly' ? 'linear-gradient(135deg, rgba(245,158,11,0.09) 0%, rgba(18,20,27,0.96) 55%, #0b0d11 100%)' : (window.caLbMode === 'global' ? 'linear-gradient(135deg, rgba(56,189,248,0.09) 0%, rgba(18,20,27,0.96) 55%, #0b0d11 100%)' : 'linear-gradient(135deg, rgba(52,211,153,0.09) 0%, rgba(18,20,27,0.96) 55%, #0b0d11 100%)')};border:1px solid ${(window.caLbMode || 'monthly') === 'monthly' ? 'rgba(245,158,11,0.3)' : (window.caLbMode === 'global' ? 'rgba(56,189,248,0.3)' : 'rgba(52,211,153,0.3)')};border-radius:13px;padding:0.95rem 1.25rem;box-shadow:inset 0 1px 0 rgba(255,255,255,0.04);transition:border-color 0.2s ease, background 0.2s ease;">
                                <div>
                                    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px;">
                                        <div style="display:inline-flex;align-items:center;background:#080a0f;border:1px solid rgba(255,255,255,0.12);border-radius:10px;padding:4px;gap:4px;">
                                            <button id="ca-lb-tab-monthly" data-active="${(window.caLbMode || 'monthly') === 'monthly' ? '1' : '0'}" type="button" onclick="window.switchCaLbMode('monthly')" style="display:inline-flex;align-items:center;gap:7px;background:${(window.caLbMode || 'monthly') === 'monthly' ? 'rgba(245,158,11,0.16)' : 'transparent'};border:1px solid ${(window.caLbMode || 'monthly') === 'monthly' ? 'rgba(245,158,11,0.48)' : 'transparent'};color:${(window.caLbMode || 'monthly') === 'monthly' ? '#fbbf24' : '#94a3b8'};font-size:0.79rem;font-weight:700;white-space:nowrap;padding:6px 14px;border-radius:7px;cursor:pointer;transition:background 0.18s ease, color 0.18s ease, border-color 0.18s ease;"><i class="fa-solid fa-trophy" style="font-size:0.76rem;"></i><span>Monthly</span></button>
                                            <button id="ca-lb-tab-global" data-active="${window.caLbMode === 'global' ? '1' : '0'}" type="button" onclick="window.switchCaLbMode('global')" style="display:inline-flex;align-items:center;gap:7px;background:${window.caLbMode === 'global' ? 'rgba(56,189,248,0.16)' : 'transparent'};border:1px solid ${window.caLbMode === 'global' ? 'rgba(56,189,248,0.48)' : 'transparent'};color:${window.caLbMode === 'global' ? '#38bdf8' : '#94a3b8'};font-size:0.79rem;font-weight:700;white-space:nowrap;padding:6px 14px;border-radius:7px;cursor:pointer;transition:background 0.18s ease, color 0.18s ease, border-color 0.18s ease;"><i class="fa-solid fa-globe" style="font-size:0.76rem;"></i><span>Global</span></button>
                                            <button id="ca-lb-tab-winners" data-active="${window.caLbMode === 'winners' ? '1' : '0'}" type="button" onclick="window.switchCaLbMode('winners')" style="display:inline-flex;align-items:center;gap:7px;background:${window.caLbMode === 'winners' ? 'rgba(52,211,153,0.16)' : 'transparent'};border:1px solid ${window.caLbMode === 'winners' ? 'rgba(52,211,153,0.48)' : 'transparent'};color:${window.caLbMode === 'winners' ? '#34d399' : '#94a3b8'};font-size:0.79rem;font-weight:700;white-space:nowrap;padding:6px 14px;border-radius:7px;cursor:pointer;transition:background 0.18s ease, color 0.18s ease, border-color 0.18s ease;"><i class="fa-solid fa-medal" style="font-size:0.76rem;"></i><span>Past Winners</span></button>
                                        </div>
                                        <span id="ca-lb-countdown" style="background:rgba(245,158,11,0.14);border:1px solid rgba(245,158,11,0.35);color:#fde68a;font-size:0.7rem;font-weight:700;white-space:nowrap;padding:4px 10px;border-radius:7px;">${(window.caLbMode || 'monthly') === 'monthly' ? '⏳ Monthly' : '🌐 All-Time'}</span>
                                        <span style="display:inline-flex;align-items:center;gap:5px;font-size:0.68rem;font-weight:700;color:#34d399;background:rgba(16,185,129,0.1);border:1px solid rgba(16,185,129,0.25);padding:4px 9px;border-radius:100px;"><span style="width:6px;height:6px;border-radius:50%;background:#34d399;"></span>LIVE</span>
                                    </div>
                                    <h2 id="ca-lb-title" style="font-size:1.3rem;margin:0 0 2px 0;color:#f4f4f5;font-weight:800;letter-spacing:-0.3px;">${(window.caLbMode || 'monthly') === 'monthly' ? 'Monthly Coder Leaderboard' : (window.caLbMode === 'global' ? 'Global All-Time Leaderboard' : 'Previous Monthly Champions')}</h2>
                                    <p id="ca-lb-subtitle" style="color:#a1a1aa;font-size:0.78rem;margin:0;">${(window.caLbMode || 'monthly') === 'monthly' ? 'Top 3 coders at month-end automatically win 1 Month Free Premium Scholar!' : (window.caLbMode === 'global' ? 'All-time Top 20 coders globally · Ranked by total Coding XP, solved problems, and streak.' : 'Month-wise Hall of Fame · Previous winners stay visible until new month-end champions are crowned.')}</p>
                                </div>
                                <div id="ca-lb-my-strip">${window.getCaLbMyStripHTML()}</div>
                            </div>
                            <div id="ca-lb-last-winners" style="display:none;flex-shrink:0;align-items:center;flex-wrap:wrap;gap:8px;background:rgba(245,158,11,0.06);border:1px solid rgba(245,158,11,0.2);border-radius:10px;padding:0.5rem 0.9rem;"></div>

                            <div id="ca-lb-stage" style="display:flex;flex-direction:column;flex:1;min-height:0;gap:0.85rem;transition:opacity 0.14s ease;">
                            <!-- TOP 3 CHAMPIONSHIP PODIUM -->
                            <div id="ca-lb-podium" style="flex-shrink:0;display:${(window.caLbMode === 'winners' || !(window.caLeaderboardData || []).length) ? 'none' : 'grid'};grid-template-columns:repeat(3,minmax(0,1fr));gap:0.75rem;align-items:stretch;">
                                ${window.getCaLbPodiumHTML()}
                            </div>

                            <!-- MONTH-WISE PAST WINNERS VIEW -->
                            <div id="ca-lb-winners-wrap" style="flex:1;min-height:0;overflow-y:auto;background:#0b0d11;border:1px solid rgba(255,255,255,0.08);border-radius:13px;display:${window.caLbMode === 'winners' ? 'block' : 'none'};box-shadow:0 16px 40px rgba(0,0,0,0.5);">
                                ${window.caLbMode === 'winners' ? window.getCaPastWinnersHTML() : ''}
                            </div>

                            <!-- SCROLLABLE OBSIDIAN RANKINGS TABLE -->
                            <div id="ca-lb-table-wrap" style="flex:1;min-height:0;background:#0b0d11;border:1px solid rgba(255,255,255,0.08);border-radius:13px;display:${window.caLbMode === 'winners' ? 'none' : 'flex'};flex-direction:column;overflow:hidden;box-shadow:0 16px 40px rgba(0,0,0,0.5);">
                                <div style="flex:1;min-height:0;overflow-y:auto;">
                                    <table style="width:100%;border-collapse:collapse;text-align:left;color:#e4e4e7;">
                                        <thead style="position:sticky;top:0;z-index:2;background:#101319;">
                                            <tr style="border-bottom:1px solid rgba(255,255,255,0.075);font-size:0.68rem;color:#71717a;text-transform:uppercase;letter-spacing:0.85px;">
                                                <th style="padding:11px 18px;">Rank</th>
                                                <th style="padding:11px 18px;">Coder</th>
                                                <th style="padding:11px 18px;">Organization</th>
                                                <th id="ca-lb-col-solved" style="padding:11px 18px;">${(window.caLbMode || 'monthly') === 'monthly' ? 'Monthly Solved' : 'All-Time Solved'}</th>
                                                <th style="padding:11px 18px;">Streak</th>
                                                <th id="ca-lb-col-xp" style="padding:11px 18px;text-align:right;">${(window.caLbMode || 'monthly') === 'monthly' ? 'Monthly XP' : 'Lifetime XP'}</th>
                                            </tr>
                                        </thead>
                                        <tbody id="ca-leaderboard-tbody">
                                            ${window.getCaLeaderboardHTML()}
                                        </tbody>
                                    </table>
                                </div>
                                <div style="flex-shrink:0;display:flex;justify-content:space-between;align-items:center;padding:0.5rem 1.15rem;background:#0e1117;border-top:1px solid rgba(255,255,255,0.06);font-size:0.72rem;color:#71717a;">
                                    <span id="ca-lb-footer-note">${(window.caLbMode || 'monthly') === 'monthly' ? '<i class="fa-solid fa-crown" style="color:#fbbf24;margin-right:6px;"></i>Monthly Season · Top 3 coders automatically win <strong style="color:#fbbf24;">1 Month Free Premium Scholar</strong> at month-end' : '<i class="fa-solid fa-globe" style="color:#38bdf8;margin-right:6px;"></i>Global All-Time Hall · Showing the <strong style="color:#e4e4e7;">Top 20</strong> lifetime coders'}</span>
                                    <span id="ca-lb-count-label" style="font-family:'JetBrains Mono',monospace;color:#94a3b8;">Top 20</span>
                                </div>
                            </div>
                            </div>
                        </div>`;
                    })() : ''}
                    <!-- TAB CONTENT: REDEEM STORE -->
                    ${window.caFilterTab === 'redeem' ? (() => {
                        const rs = window.caRedeemState || {};
                        const fallbackTotal = Number(window.currentUser?.coding_xp || 0);
                        const totalXp = rs.totalXp || fallbackTotal;
                        const spentXp = rs.spentXp || 0;
                        const availXp = rs.totalXp ? rs.availableXp : Math.max(0, fallbackTotal - spentXp);
                        const catalog = rs.catalog || [];
                        const history = rs.history || [];
                        const durationBadge = (d) => d === 1 ? '01 DAY' : (d === 7 ? '07 DAYS' : (d === 30 ? '1 MONTH' : (d === 90 ? '3 MONTHS' : '6 MONTHS')));
                        return `
                        <div class="fade-in" style="display:flex;flex-direction:column;flex:1;min-height:0;overflow-y:auto;gap:1.15rem;padding-right:4px;">
                            <!-- MONOCHROME EXECUTIVE WALLET HEADER -->
                            <div style="flex-shrink:0;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:1.1rem;background:linear-gradient(145deg, #12141b 0%, #090a0e 60%, #050608 100%);border:1px solid rgba(255,255,255,0.12);border-radius:16px;padding:1.25rem 1.5rem;box-shadow:0 20px 50px rgba(0,0,0,0.65), inset 0 1px 0 rgba(255,255,255,0.08);">
                                <div>
                                    <div style="display:inline-flex;align-items:center;gap:7px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.14);color:#e4e4e7;font-size:0.65rem;font-weight:800;padding:3px 11px;border-radius:999px;text-transform:uppercase;letter-spacing:1.3px;margin-bottom:9px;">
                                        <i class="fa-solid fa-ticket" style="font-size:0.68rem;"></i> SKiL MATRiX · Official Reward Passes
                                    </div>
                                    <h2 style="font-size:1.4rem;margin:0 0 4px 0;color:#ffffff;font-weight:800;letter-spacing:-0.4px;">Redeem Coding Arena Vouchers</h2>
                                    <p style="color:#9ca3af;font-size:0.8rem;margin:0;">Claim official subscription passes using your Coding XP — your Leaderboard rank &amp; total XP stay intact.</p>
                                </div>
                                <div style="display:flex;align-items:center;gap:0.75rem;flex-wrap:wrap;">
                                    <div style="background:linear-gradient(160deg,#181b24,#0b0d12);border:1px solid rgba(255,255,255,0.22);border-radius:12px;padding:10px 18px;text-align:center;min-width:132px;box-shadow:inset 0 1px 0 rgba(255,255,255,0.08);">
                                        <div style="font-size:0.6rem;color:#a1a1aa;font-weight:700;text-transform:uppercase;letter-spacing:1px;">Available Balance</div>
                                        <div style="font-size:1.32rem;font-weight:800;color:#ffffff;font-family:'JetBrains Mono',monospace;margin-top:2px;">${Number(availXp).toLocaleString()} <span style="font-size:0.75rem;color:#a1a1aa;">Pts</span></div>
                                    </div>
                                    <div style="background:#0a0c10;border:1px solid rgba(255,255,255,0.08);border-radius:12px;padding:10px 15px;text-align:center;min-width:100px;">
                                        <div style="font-size:0.6rem;color:#71717a;font-weight:700;text-transform:uppercase;letter-spacing:1px;">Total Earned</div>
                                        <div style="font-size:1.05rem;font-weight:800;color:#e4e4e7;font-family:'JetBrains Mono',monospace;margin-top:2px;">${Number(totalXp).toLocaleString()} XP</div>
                                    </div>
                                    <div style="background:#0a0c10;border:1px solid rgba(255,255,255,0.08);border-radius:12px;padding:10px 15px;text-align:center;min-width:96px;">
                                        <div style="font-size:0.6rem;color:#71717a;font-weight:700;text-transform:uppercase;letter-spacing:1px;">Redeemed</div>
                                        <div style="font-size:1.05rem;font-weight:800;color:#a1a1aa;font-family:'JetBrains Mono',monospace;margin-top:2px;">${Number(spentXp).toLocaleString()} Pts</div>
                                    </div>
                                </div>
                            </div>

                            <!-- MONOCHROME LUXURY LICENSE / COUPON CARDS (2x2 SYMMETRICAL GRID) -->
                            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(310px,1fr));gap:1.15rem;">
                                ${catalog.map(v => {
                                    const claimedItem = history.find(h => h.reward_id === v.id && (!h.plan_expiry || new Date(h.plan_expiry).getTime() > Date.now()));
                                    const isClaimed = Boolean(claimedItem);
                                    const canAfford = availXp >= v.cost;
                                    const pct = isClaimed ? 100 : Math.min(100, Math.round((availXp / v.cost) * 100));
                                    const serialCode = `SKM-CA-${String(v.days).padStart(2, '0')}D`;
                                    const claimedDateStr = claimedItem?.plan_expiry
                                        ? new Date(claimedItem.plan_expiry).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                                        : 'Active';
                                    return `
                                    <div style="position:relative;background:linear-gradient(155deg, #171a24 0%, #0d0f15 48%, #07080c 100%);border:1px solid ${isClaimed ? 'rgba(52,211,153,0.45)' : (canAfford ? 'rgba(255,255,255,0.32)' : 'rgba(255,255,255,0.1)')};border-radius:16px;overflow:hidden;display:flex;flex-direction:column;justify-content:space-between;box-shadow:0 20px 44px rgba(0,0,0,0.68), inset 0 1px 0 rgba(255,255,255,0.11);transition:transform 0.2s ease, border-color 0.2s ease;" onmouseover="this.style.transform='translateY(-2px)'" onmouseout="this.style.transform='translateY(0)'">
                                        <!-- Brushed Platinum Top Hairline -->
                                        <div style="height:3px;background:${isClaimed ? 'linear-gradient(90deg, rgba(52,211,153,0.2), #34d399, rgba(52,211,153,0.2))' : 'linear-gradient(90deg, rgba(255,255,255,0.1), rgba(255,255,255,0.7), rgba(255,255,255,0.1))'};"></div>

                                        <!-- License / Coupon Face -->
                                        <div style="padding:1.25rem 1.35rem 1rem;">
                                            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:16px;">
                                                <div style="display:flex;align-items:center;gap:8px;">
                                                    <div style="width:28px;height:20px;border-radius:4px;background:linear-gradient(135deg,#f4f4f5,#71717a);border:1px solid rgba(255,255,255,0.4);display:flex;align-items:center;justify-content:center;font-size:8.5px;font-weight:900;color:#09090b;letter-spacing:0.5px;">SM</div>
                                                    <div>
                                                        <div style="font-size:0.66rem;font-weight:800;letter-spacing:1.4px;text-transform:uppercase;color:#e4e4e7;">SKiL MATRiX</div>
                                                        <div style="font-size:0.54rem;letter-spacing:1.2px;text-transform:uppercase;color:#71717a;font-weight:700;">Licensed Access Pass</div>
                                                    </div>
                                                </div>
                                                ${isClaimed
                                                    ? `<span style="background:rgba(16,185,129,0.16);border:1px solid rgba(52,211,153,0.45);color:#34d399;font-family:'JetBrains Mono',monospace;font-size:0.66rem;font-weight:800;padding:4px 10px;border-radius:6px;letter-spacing:0.8px;">✓ REDEEMED</span>`
                                                    : `<span style="background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.16);color:#f4f4f5;font-family:'JetBrains Mono',monospace;font-size:0.68rem;font-weight:800;padding:4px 10px;border-radius:6px;letter-spacing:0.9px;">${durationBadge(v.days)}</span>`
                                                }
                                            </div>

                                            <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px;margin-bottom:14px;">
                                                <div>
                                                    <div style="font-size:0.6rem;color:#71717a;text-transform:uppercase;letter-spacing:1.5px;font-weight:700;">Official Gift Coupon</div>
                                                    <h3 style="margin:4px 0 0 0;font-size:1.2rem;font-weight:800;color:#ffffff;letter-spacing:-0.3px;">${v.title}</h3>
                                                </div>
                                                <div style="text-align:right;flex-shrink:0;">
                                                    <div style="font-family:'JetBrains Mono',monospace;font-size:1.28rem;font-weight:800;color:#ffffff;line-height:1;">${v.cost.toLocaleString()}</div>
                                                    <div style="font-size:0.58rem;color:#71717a;text-transform:uppercase;font-weight:700;margin-top:2px;letter-spacing:0.8px;">Points</div>
                                                </div>
                                            </div>

                                            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 11px;background:rgba(255,255,255,0.025);border:1px solid rgba(255,255,255,0.075);border-radius:8px;font-size:0.73rem;color:#a1a1aa;">
                                                <span><i class="fa-solid fa-shield-halved" style="margin-right:6px;color:#e4e4e7;"></i>All Notes, AI Tools &amp; Arena Pro</span>
                                                <span style="font-family:'JetBrains Mono',monospace;font-size:0.64rem;color:#71717a;letter-spacing:0.8px;">||| || ${serialCode}</span>
                                            </div>
                                        </div>

                                        <!-- Perforated Coupon Tear-Line -->
                                        <div style="position:relative;height:18px;display:flex;align-items:center;">
                                            <div style="width:16px;height:16px;border-radius:50%;background:#060709;border-right:1px solid ${isClaimed ? 'rgba(52,211,153,0.45)' : (canAfford ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.09)')};margin-left:-9px;flex-shrink:0;"></div>
                                            <div style="flex:1;border-top:1.5px dashed rgba(255,255,255,0.14);margin:0 6px;"></div>
                                            <div style="width:16px;height:16px;border-radius:50%;background:#060709;border-left:1px solid ${isClaimed ? 'rgba(52,211,153,0.45)' : (canAfford ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.09)')};margin-right:-9px;flex-shrink:0;"></div>
                                        </div>

                                        <!-- Coupon Claim Stub -->
                                        <div style="padding:0.75rem 1.25rem 1.15rem;background:rgba(0,0,0,0.34);">
                                            <div style="display:flex;justify-content:space-between;font-size:0.69rem;color:#9ca3af;margin-bottom:6px;">
                                                <span style="color:${isClaimed ? '#34d399' : (canAfford ? '#f4f4f5' : '#71717a')};font-weight:700;">${isClaimed ? `✓ Claimed · Valid till ${claimedDateStr}` : (canAfford ? '✓ Eligible to Claim' : `${Math.max(0, v.cost - availXp).toLocaleString()} Pts needed`)}</span>
                                                <span style="font-family:'JetBrains Mono',monospace;color:#a1a1aa;">${pct}%</span>
                                            </div>
                                            <div style="height:5px;background:rgba(255,255,255,0.07);border-radius:999px;overflow:hidden;margin-bottom:12px;">
                                                <div style="height:100%;width:${pct}%;background:${isClaimed ? 'linear-gradient(90deg,#10b981,#34d399)' : (canAfford ? 'linear-gradient(90deg,#d4d4d8,#ffffff)' : 'rgba(255,255,255,0.28)')};border-radius:999px;transition:width 0.3s ease;"></div>
                                            </div>
                                            <button id="ca-redeem-btn-${v.id}" type="button" ${(!isClaimed && canAfford) ? `onclick="window.redeemCaVoucher('${v.id}')"` : 'disabled'} style="width:100%;padding:10px 14px;border-radius:10px;border:${isClaimed ? '1px solid rgba(52,211,153,0.4)' : (canAfford ? '1px solid rgba(255,255,255,0.75)' : '1px solid rgba(255,255,255,0.08)')};background:${isClaimed ? 'rgba(16,185,129,0.12)' : (canAfford ? 'linear-gradient(180deg, #ffffff 0%, #d4d4d8 100%)' : 'rgba(255,255,255,0.03)')};color:${isClaimed ? '#34d399' : (canAfford ? '#09090b' : '#52525b')};font-weight:800;font-size:0.82rem;cursor:${(!isClaimed && canAfford) ? 'pointer' : 'default'};box-shadow:${(!isClaimed && canAfford) ? '0 6px 20px rgba(255,255,255,0.12)' : 'none'};transition:0.18s;">
                                                ${isClaimed ? `✓ Redeemed (${claimedItem.id})` : (canAfford ? 'Redeem Voucher →' : `Locked · ${v.cost.toLocaleString()} Pts`)}
                                            </button>
                                        </div>
                                    </div>`;
                                }).join('')}
                            </div>

                            <!-- REDEMPTION HISTORY -->
                            <div style="background:#0a0b0f;border:1px solid rgba(255,255,255,0.09);border-radius:14px;overflow:hidden;">
                                <div style="padding:0.8rem 1.2rem;background:#101218;border-bottom:1px solid rgba(255,255,255,0.07);display:flex;justify-content:space-between;align-items:center;">
                                    <span style="font-size:0.84rem;font-weight:700;color:#f4f4f5;"><i class="fa-solid fa-receipt" style="color:#d4d4d8;margin-right:7px;"></i>Redeemed Voucher Ledger</span>
                                    <span style="font-size:0.72rem;color:#71717a;font-family:'JetBrains Mono',monospace;">${history.length} total</span>
                                </div>
                                ${history.length === 0
                                    ? `<div style="padding:1.6rem;text-align:center;color:#71717a;font-size:0.8rem;">No vouchers claimed yet. Solve Coding Arena problems to unlock your first pass.</div>`
                                    : `<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;text-align:left;font-size:0.8rem;">
                                        <thead><tr style="border-bottom:1px solid rgba(255,255,255,0.06);color:#71717a;font-size:0.68rem;text-transform:uppercase;"><th style="padding:9px 14px;">Receipt ID</th><th style="padding:9px 14px;">Voucher</th><th style="padding:9px 14px;">Points</th><th style="padding:9px 14px;">Valid Until</th></tr></thead>
                                        <tbody>${history.map(h => `<tr style="border-bottom:1px solid rgba(255,255,255,0.04);"><td style="padding:9px 14px;font-family:'JetBrains Mono',monospace;color:#e4e4e7;font-weight:700;">${h.id}</td><td style="padding:9px 14px;color:#f4f4f5;font-weight:600;">${h.reward_title}</td><td style="padding:9px 14px;color:#a1a1aa;font-family:'JetBrains Mono',monospace;">-${h.cost_xp} Pts</td><td style="padding:9px 14px;color:#e4e4e7;">${h.plan_expiry ? new Date(h.plan_expiry).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Active'}</td></tr>`).join('')}</tbody>
                                    </table></div>`
                                }
                            </div>
                        </div>`;
                    })() : ''}
                </div>
            </div>
        </div>`;
    }

    // --- Render COMPILER UI ----- Render COMPILER UI ---
    const isSandbox = window.caActiveProblemIndex === -1;
    const problem = isSandbox ? {
        title: "Sandbox Mode",
        difficulty: "Free Play",
        description: "Write, test, and execute any code you want! No test cases, no XP, just pure freedom.",
        testCases: []
    } : codingProblems[window.caActiveProblemIndex];
    
    const isContestMode = !!window.caIsContestProblem;
    // Users have full freedom to submit and solve any problem in any quantity
    const isActuallyToday = !isSandbox;
    
    setTimeout(() => {
        initEditor();
        // Hide sidebar and top-bar for full screen compiler
        const sidebar = document.querySelector('.sidebar');
        const topBar = document.querySelector('.top-bar');
        if (sidebar) sidebar.style.display = 'none';
        if (topBar) topBar.style.display = 'none';
        
        const mainContent = document.querySelector('.main-content');
        if (mainContent) {
            if (!mainContent.dataset.origPadding) mainContent.dataset.origPadding = mainContent.style.padding;
            mainContent.style.padding = '0';
        }
    }, 100);

    return `
    <div class="coding-arena-container fade-in ca-fullscreen-mode" style="display: flex; gap: 8px; height: calc(100vh - 10px); color: #fff; padding: 0.5rem 0; overflow: hidden; position: relative; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
        
        <!-- Left Side: Problem Context (45%) -->
        <div class="ca-left" style="width: 45%; border-radius: 12px; display: flex; flex-direction: column; background: #000000; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.8); border: 1px solid rgba(255,255,255,0.05);">
            
            <!-- Tabs -->
            <div style="display: flex; align-items: center; justify-content: space-between; padding: 0 16px; background: #0a0a0a; border-bottom: 1px solid rgba(255,255,255,0.05); flex-shrink: 0;">
                <div style="display: flex; align-items: center; gap: 4px;">
                    <!-- Back button -->
                    <button onclick="window.backToExplorer()" title="Back to Problems" style="background: transparent; border: none; color: #8c8c8c; cursor: pointer; height: 36px; padding: 0 10px 0 0; border-radius: 6px; display: flex; align-items: center; gap: 5px; font-size: 13px; font-weight: 500; transition: color 0.2s; margin-right: 8px; border-right: 1px solid rgba(255,255,255,0.08);" onmouseover="this.style.color='#eff1f6'" onmouseout="this.style.color='#8c8c8c'">
                        <i class="fa-solid fa-arrow-left" style="font-size:11px;"></i> Back
                    </button>
                    <div id="ca-tab-desc" onclick="window.switchCaTab('desc')" style="padding: 12px 0; color: #ffc01e; font-size: 13px; font-weight: 600; border-bottom: 2px solid #ffc01e; cursor: pointer; display: flex; align-items: center; gap: 6px;">
                        <i class="fa-regular fa-file-lines"></i> Description
                    </div>
                    <div id="ca-tab-subs" onclick="window.switchCaTab('subs')" style="padding: 12px 0; color: #8c8c8c; font-size: 13px; font-weight: 500; border-bottom: 2px solid transparent; cursor: pointer; display: flex; align-items: center; gap: 6px; transition: 0.2s; margin-left: 20px;">
                        <i class="fa-solid fa-clock-rotate-left"></i> Submissions
                    </div>
                    <div id="ca-tab-hints" onclick="window.switchCaTab('hints')" style="padding: 12px 0; color: #8c8c8c; font-size: 13px; font-weight: 500; border-bottom: 2px solid transparent; cursor: pointer; display: flex; align-items: center; gap: 6px; transition: 0.2s; margin-left: 20px;">
                        <i class="fa-solid fa-lightbulb"></i> Hints
                    </div>
                    <div id="ca-tab-solution" onclick="window.switchCaTab('solution')" style="padding: 12px 0; color: #8c8c8c; font-size: 13px; font-weight: 500; border-bottom: 2px solid transparent; cursor: pointer; display: flex; align-items: center; gap: 6px; transition: 0.2s; margin-left: 20px;">
                        <i class="fa-solid fa-wand-magic-sparkles"></i> Solution
                    </div>
                </div>
                <!-- Prev / Next navigation -->
                <div style="display: flex; align-items: center; gap: 6px;">
                    <button id="ca-btn-prev" title="Previous Problem" onclick="window.caNavigateProblem(-1)" style="background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.1); color: #eff1f6; cursor: pointer; height: 28px; padding: 0 10px; border-radius: 6px; display: flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 500; transition: background 0.2s;" onmouseover="this.style.background='rgba(255,255,255,0.14)'" onmouseout="this.style.background='rgba(255,255,255,0.06)'">
                        <i class="fa-solid fa-chevron-left" style="font-size:10px;"></i> Prev
                    </button>
                    <span id="ca-prob-counter" style="color: #8c8c8c; font-size: 12px; min-width: 42px; text-align: center;"></span>
                    <button id="ca-btn-next" title="Next Problem" onclick="window.caNavigateProblem(1)" style="background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.1); color: #eff1f6; cursor: pointer; height: 28px; padding: 0 10px; border-radius: 6px; display: flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 500; transition: background 0.2s;" onmouseover="this.style.background='rgba(255,255,255,0.14)'" onmouseout="this.style.background='rgba(255,255,255,0.06)'">
                        Next <i class="fa-solid fa-chevron-right" style="font-size:10px;"></i>
                    </button>
                </div>
            </div>

            <!-- Left Panel Content -->
            <div style="flex: 1; overflow-y: auto; padding: 20px 24px; position: relative;">
                
                <!-- Description View -->
                <div id="ca-view-desc" style="display: block;">
                    <div style="margin-bottom: 14px; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap;">
                        <h2 style="margin: 0; color: #eff1f6; font-size: 22px; font-weight: 600; letter-spacing: -0.5px; display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
                            ${problem.id ? `#${problem.id}. ` : ''}${problem.title}
                            ${(window.caSolvedProblems || []).includes(window.caActiveProblemIndex) ? `<span style="display:inline-flex;align-items:center;gap:4px;background:rgba(46,213,115,0.15);border:1px solid rgba(46,213,115,0.4);color:#2ed573;font-size:12px;font-weight:600;padding:2px 10px;border-radius:100px;vertical-align:middle;"><i class='fa-solid fa-circle-check' style='font-size:11px;'></i> Solved</span>` : ''}
                        </h2>
                        <div style="display: flex; align-items: center; gap: 8px; flex-shrink: 0;">
                            <a href="${window.getCaLeetCodeUrl(problem)}" target="_blank" rel="noopener noreferrer" title="Open this exact problem on LeetCode" style="display:inline-flex;align-items:center;gap:6px;background:rgba(255,161,22,0.1);border:1px solid rgba(255,161,22,0.35);color:#f4f4f5;padding:6px 12px;border-radius:8px;font-size:12px;font-weight:700;text-decoration:none;transition:0.18s;" onmouseover="this.style.background='rgba(255,161,22,0.2)';this.style.borderColor='#FFA116'" onmouseout="this.style.background='rgba(255,161,22,0.1)';this.style.borderColor='rgba(255,161,22,0.35)'">${CA_LEETCODE_SVG}<span>LeetCode</span><i class="fa-solid fa-arrow-up-right-from-square" style="font-size:10px;opacity:0.8;"></i></a>
                            <button type="button" onclick="window.openCaSupportModal()" title="Raise a support ticket for this problem" style="display:inline-flex;align-items:center;gap:6px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.18);color:#f4f4f5;padding:6px 12px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;transition:0.18s;" onmouseover="this.style.background='rgba(255,255,255,0.14)';this.style.borderColor='rgba(251,191,36,0.55)'" onmouseout="this.style.background='rgba(255,255,255,0.06)';this.style.borderColor='rgba(255,255,255,0.18)'"><i class="fa-solid fa-headset" style="font-size:12px;color:#fbbf24;"></i><span>Support</span></button>
                        </div>
                    </div>
                    
                    <div style="display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 24px; align-items: center;">
                        <span style="color: ${problem.difficulty === 'Easy' ? '#00b8a3' : (problem.difficulty === 'Medium' ? '#ffc01e' : (problem.difficulty === 'Hard' ? '#ff375f' : '#b00020'))}; background: rgba(255,255,255,0.06); padding: 4px 12px; border-radius: 100px; font-size: 12px; font-weight: 500;">${problem.difficulty}</span>
                        ${problem.category ? `<span style="color: #00d2ff; background: rgba(0, 210, 255, 0.1); border: 1px solid rgba(0, 210, 255, 0.3); padding: 4px 12px; border-radius: 100px; font-size: 12px;"><i class="fa-solid fa-tag" style="margin-right:4px;"></i>${problem.category}</span>` : ''}
                        ${(() => {
                            const isPremium = window.checkCaIsPremium();
                            if (isPremium) {
                                const rawCompanies = problem.companies || [];
                                const companies = window.sortCaCompanies ? window.sortCaCompanies(rawCompanies) : rawCompanies;
                                if (companies.length === 0) return '';
                                
                                const limit = 8;
                                const initial = companies.slice(0, limit);
                                const extra = companies.slice(limit);
                                
                                const initialHtml = initial.map(c => window.getCaCompanyLogoHtml(c, 16, true)).join('');
                                
                                if (extra.length > 0) {
                                    const extraHtml = extra.map(c => window.getCaCompanyLogoHtml(c, 16, true)).join('');
                                    const uniqId = `ca-desc-extra-comps-${problem.id || 'any'}`;
                                    const btnId = `ca-desc-toggle-comps-${problem.id || 'any'}`;
                                    return `
                                        ${initialHtml}
                                        <span id="${uniqId}" style="display: none;">${extraHtml}</span>
                                        <span id="${btnId}" onclick="
                                            const el = document.getElementById('${uniqId}');
                                            const btn = document.getElementById('${btnId}');
                                            if (el.style.display === 'none') {
                                                el.style.display = 'contents';
                                                btn.innerHTML = 'Show Less <i class=\\'fa-solid fa-angle-up\\'></i>';
                                            } else {
                                                el.style.display = 'none';
                                                btn.innerHTML = 'See More (+${extra.length}) <i class=\\'fa-solid fa-angle-down\\'></i>';
                                            }
                                        " style="background: rgba(99, 102, 241, 0.1); border: 1px solid rgba(99, 102, 241, 0.35); color: #a5b4fc; padding: 4px 12px; border-radius: 100px; font-size: 12px; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; user-select: none; transition: 0.2s;" onmouseover="this.style.background='rgba(99, 102, 241, 0.2)'" onmouseout="this.style.background='rgba(99, 102, 241, 0.1)'">
                                            See More (+${extra.length}) <i class="fa-solid fa-angle-down"></i>
                                        </span>
                                    `;
                                }
                                return initialHtml;
                            } else {
                                if (!problem.companies || problem.companies.length === 0) return '';
                                return `<span onclick="window.caRedirectToSubscription()" style="background: rgba(251,191,36,0.1); border: 1px solid rgba(251,191,36,0.3); color: #fbbf24; padding: 4px 12px; border-radius: 100px; font-size: 12px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; user-select: none;" onmouseover="this.style.background='rgba(251,191,36,0.2)'" onmouseout="this.style.background='rgba(251,191,36,0.1)'"><i class="fa-solid fa-lock" style="font-size: 10px;"></i> Unlock Companies with Scholar</span>`;
                            }
                        })()}
                        ${(problem.tags || []).map(t => `<span style="color: #a3a3a3; background: rgba(255,255,255,0.05); padding: 4px 12px; border-radius: 100px; font-size: 12px; border: 1px solid rgba(255,255,255,0.1);">${t}</span>`).join('')}
                    </div>

                <div class="ca-desc" style="line-height: 1.6; color: #d4d4d4; font-size: 14px; margin-bottom: 32px;">
                    ${problem.description.replace(/\\n/g, '<br>')}
                </div>

                    
                    ${problem.optimalComplexity ? `
                    <div style="margin-top: 24px; padding: 16px; background: rgba(46, 213, 115, 0.05); border: 1px solid rgba(46, 213, 115, 0.2); border-radius: 8px;">
                        <div style="font-weight: 600; color: #2ed573; font-size: 14px; margin-bottom: 8px;"><i class="fa-solid fa-bolt" style="margin-right:6px;"></i>Expected Complexity</div>
                        <div style="display: flex; flex-wrap: wrap; gap: 20px; font-size: 13px; color: #d4d4d4;">
                            <div><strong style="color: #8c8c8c;">Time:</strong> <code style="color: #eff1f6; font-family: 'SFMono-Regular', Consolas, monospace; background: rgba(255,255,255,0.1); padding: 2px 6px; border-radius: 4px;">${problem.optimalComplexity.time}</code></div>
                            <div><strong style="color: #8c8c8c;">Space:</strong> <code style="color: #eff1f6; font-family: 'SFMono-Regular', Consolas, monospace; background: rgba(255,255,255,0.1); padding: 2px 6px; border-radius: 4px;">${problem.optimalComplexity.space}</code></div>
                        </div>
                    </div>` : ''}
                </div>
                
                <!-- Submissions View -->
                <div id="ca-view-subs" style="display: none; color: #d4d4d4; font-size: 14px; padding-top: 10px;">
                    <div id="ca-subs-list">
                        ${(() => {
                            let subsHtml = '';
                            if (!isSandbox && window.currentUser && window.currentUser.id) {
                                const subKey = `ca_subs_${window.currentUser.id}_${window.caActiveProblemIndex}`;
                                try {
                                    const pastSubs = JSON.parse(localStorage.getItem(subKey) || "[]");
                                    if (pastSubs && pastSubs.length > 0) {
                                        subsHtml = pastSubs.map(s => `
                                            <div style="background: ${s.status === 'Accepted' ? 'rgba(46, 213, 115, 0.1)' : 'rgba(255, 71, 87, 0.1)'}; border: 1px solid ${s.status === 'Accepted' ? 'rgba(46, 213, 115, 0.2)' : 'rgba(255, 71, 87, 0.2)'}; border-radius: 8px; padding: 16px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: center;">
                                                <div>
                                                    <div style="color: ${s.statusColor || (s.status === 'Accepted' ? '#2ed573' : '#ff4757')}; font-weight: bold; font-size: 16px; margin-bottom: 4px;">${s.status}</div>
                                                    <div style="font-size: 12px; color: #8c8c8c;">Language: <span style="color:#d4d4d4; font-weight:600;">${s.lang}</span> &nbsp;|&nbsp; ${s.time}</div>
                                                </div>
                                                <div style="text-align: right;">
                                                    <div style="color: #eff1f6; font-weight: 600;">Score: +${s.xp} XP</div>
                                                    <div style="font-size: 12px; color: #8c8c8c;">Time: ~${s.ms}ms</div>
                                                </div>
                                            </div>
                                        `).join('');
                                    }
                                } catch(e) {}
                            }
                            if (subsHtml) return subsHtml;
                            return `
                                <div style="color: #8c8c8c; text-align: center; margin-top: 40px; font-style: italic;">
                                    <i class="fa-solid fa-clock-rotate-left" style="font-size: 24px; margin-bottom: 12px; opacity: 0.5;"></i><br>
                                    No historical submissions found for this problem.<br>
                                    Run and submit your code to see results!
                                </div>
                            `;
                        })()}
                    </div>
                </div>

                <!-- Hints View -->
                <div id="ca-view-hints" style="display: none; color: #d4d4d4; font-size: 14px; padding-top: 10px;">
                    ${problem.hints && problem.hints.length > 0 ? (() => {
                        const isPremium = window.checkCaIsPremium();
                        return problem.hints.map((h, i) => {
                            if (!isPremium && i > 0) {
                                if (i === 1) {
                                    return `
                                    <div style="background: rgba(251, 191, 36, 0.05); border: 1px dashed rgba(251, 191, 36, 0.3); border-radius: 8px; padding: 24px; margin-bottom: 12px; text-align: center; backdrop-filter: blur(4px);">
                                        <div style="width: 42px; height: 42px; background: rgba(251, 191, 36, 0.1); border: 1px solid rgba(251, 191, 36, 0.3); color: #fbbf24; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 1.2rem; margin: 0 auto 12px auto; box-shadow: 0 0 15px rgba(251, 191, 36, 0.15);">
                                            <i class="fa-solid fa-lock"></i>
                                        </div>
                                        <h4 style="color: #fff; margin: 0 0 6px 0; font-size: 0.95rem; font-weight: 700;">Hint ${i + 1} & onwards are Locked</h4>
                                        <p style="color: #a3a3a3; font-size: 0.8rem; margin: 0 0 16px 0; line-height: 1.4;">Unlock deep analytical breakdowns, optimal approaches, and all remaining clues.</p>
                                        <button onclick="window.caRedirectToSubscription()" style="background: linear-gradient(135deg, #fbbf24, #f59e0b); color: #000; font-weight: 700; border: none; padding: 8px 18px; border-radius: 8px; cursor: pointer; font-size: 0.82rem; transition: transform 0.2s;" onmouseover="this.style.transform='scale(1.03)'" onmouseout="this.style.transform='scale(1)'">
                                            <i class="fa-solid fa-gem"></i> Unlock with Premium
                                        </button>
                                    </div>`;
                                }
                                return '';
                            }
                            return `
                            <div style="background: rgba(255,255,255,0.03); border-left: 3px solid #ffc01e; border-radius: 4px; padding: 16px; margin-bottom: 12px; line-height: 1.6;">
                                <strong style="color: #eff1f6;">Hint ${i + 1}:</strong><br>
                                ${h}
                            </div>`;
                        }).join('');
                    })() : `
                    <div style="color: #8c8c8c; text-align: center; margin-top: 40px; font-style: italic;">
                        <i class="fa-solid fa-lightbulb" style="font-size: 24px; margin-bottom: 12px; opacity: 0.5;"></i><br>
                        No hints available for this problem.<br>
                        You're on your own!
                    </div>
                    `}
                </div>

                <!-- Solution View -->
                <div id="ca-view-solution" style="display: none; color: #d4d4d4; font-size: 14px; padding-top: 10px;">
                    ${(() => {
                        const solLang = (window.currentCaLang || 'python').toLowerCase();
                        const langLabels = { python: 'Python', javascript: 'JavaScript', java: 'Java', cpp: 'C++', c: 'C', go: 'Go', rust: 'Rust', typescript: 'TypeScript', swift: 'Swift', kotlin: 'Kotlin', ruby: 'Ruby', csharp: 'C#' };
                        const langLabel = langLabels[solLang] || solLang;
                        const probTitle = encodeURIComponent(problem.title || '');
                        const probSlug = (problem.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
                        const lcUrl = `https://leetcode.com/problems/${probSlug}/solutions/`;
                        const gfgUrl = `https://www.geeksforgeeks.org/${probSlug}-solution/`;
                        const youtubeUrl = `https://www.youtube.com/results?search_query=${probTitle}+solution+${langLabel}`;

                        const hasApproach = problem.hints && problem.hints.length > 0;
                        const hasComplexity = problem.optimalComplexity;

                        return `
                        <div style="animation: caFadeIn 0.3s ease;">

                            <!-- Approach Card -->
                            <div style="background: rgba(255,193,30,0.06); border: 1px solid rgba(255,193,30,0.25); border-radius: 12px; padding: 18px 20px; margin-bottom: 16px;">
                                <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 12px;">
                                    <div style="width: 32px; height: 32px; background: rgba(255,193,30,0.15); border-radius: 8px; display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-brain" style="color:#ffc01e; font-size:14px;"></i></div>
                                    <span style="font-size: 13px; font-weight: 700; color: #ffc01e; text-transform: uppercase; letter-spacing: 1px;">Optimal Approach</span>
                                </div>
                                ${hasApproach ? (() => {
                                    const isPremium = window.checkCaIsPremium();
                                    return problem.hints.map((h, i) => {
                                        if (!isPremium && i > 0) {
                                            if (i === 1) {
                                                return `
                                                <div style="background: rgba(251, 191, 36, 0.03); border: 1px dashed rgba(251, 191, 36, 0.25); border-radius: 8px; padding: 16px; margin-top: 10px; text-align: center;">
                                                    <span style="color: #fbbf24; font-size: 12px; font-weight: 600; display: inline-flex; align-items: center; gap: 6px; cursor: pointer;" onclick="window.caRedirectToSubscription()">
                                                        <i class="fa-solid fa-lock"></i> Upgrade to unlock remaining approach steps
                                                    </span>
                                                </div>`;
                                            }
                                            return '';
                                        }
                                        return `
                                        <div style="display: flex; gap: 12px; margin-bottom: 10px; align-items: flex-start;">
                                            <span style="flex-shrink: 0; width: 20px; height: 20px; background: rgba(255,193,30,0.2); border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 700; color: #ffc01e; margin-top: 1px;">${i+1}</span>
                                            <p style="margin: 0; color: #cbd5e1; line-height: 1.6; font-size: 13px;">${h}</p>
                                        </div>`;
                                    }).join('');
                                })() : '<p style="color: #8c8c8c; font-size: 13px; margin: 0;">Think about the data structures that could optimize the brute force approach.</p>'}
                            </div>

                            <!-- Complexity Card -->
                            ${hasComplexity ? (() => {
                                const isPremium = window.checkCaIsPremium();
                                if (isPremium) {
                                    return `
                                    <div style="background: rgba(46,213,115,0.06); border: 1px solid rgba(46,213,115,0.2); border-radius: 12px; padding: 16px 20px; margin-bottom: 16px; display: flex; gap: 24px; align-items: center;">
                                        <div style="display: flex; align-items: center; gap: 8px;"><i class="fa-solid fa-bolt" style="color: #2ed573;"></i><span style="color:#8c8c8c; font-size:12px; font-weight:600; text-transform:uppercase; letter-spacing:1px;">Time</span><code style="color: #2ed573; background: rgba(46,213,115,0.1); padding: 3px 10px; border-radius: 6px; font-size: 13px; font-weight: 700;">${problem.optimalComplexity.time}</code></div>
                                        <div style="display: flex; align-items: center; gap: 8px;"><i class="fa-solid fa-memory" style="color: #60a5fa;"></i><span style="color:#8c8c8c; font-size:12px; font-weight:600; text-transform:uppercase; letter-spacing:1px;">Space</span><code style="color: #60a5fa; background: rgba(96,165,250,0.1); padding: 3px 10px; border-radius: 6px; font-size: 13px; font-weight: 700;">${problem.optimalComplexity.space}</code></div>
                                    </div>`;
                                } else {
                                    return `
                                    <div onclick="window.caRedirectToSubscription()" style="background: rgba(255,255,255,0.02); border: 1px dashed rgba(255,255,255,0.1); border-radius: 12px; padding: 16px 20px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: center; cursor: pointer; transition: 0.2s;" onmouseover="this.style.borderColor='rgba(251,191,36,0.3)'" onmouseout="this.style.borderColor='rgba(255,255,255,0.1)'">
                                        <div style="display: flex; gap: 24px; align-items: center; filter: blur(4px); pointer-events: none; user-select: none;">
                                            <div style="display: flex; align-items: center; gap: 8px;"><i class="fa-solid fa-bolt" style="color: #2ed573;"></i><span style="color:#8c8c8c; font-size:12px; font-weight:600; text-transform:uppercase; letter-spacing:1px;">Time</span><code style="color: #2ed573; background: rgba(46,213,115,0.1); padding: 3px 10px; border-radius: 6px; font-size: 13px; font-weight: 700;">O(N log N)</code></div>
                                            <div style="display: flex; align-items: center; gap: 8px;"><i class="fa-solid fa-memory" style="color: #60a5fa;"></i><span style="color:#8c8c8c; font-size:12px; font-weight:600; text-transform:uppercase; letter-spacing:1px;">Space</span><code style="color: #60a5fa; background: rgba(96,165,250,0.1); padding: 3px 10px; border-radius: 6px; font-size: 13px; font-weight: 700;">O(N)</code></div>
                                        </div>
                                        <div style="font-size: 0.72rem; color: #fbbf24; font-weight: 700; background: rgba(251, 191, 36, 0.12); border: 1px solid rgba(251, 191, 36, 0.3); padding: 3px 8px; border-radius: 6px; display: flex; align-items: center; gap: 6px;">
                                            <i class="fa-solid fa-lock" style="font-size:0.65rem;"></i> Unlock Complexity
                                        </div>
                                    </div>`;
                                }
                            })() : ''}

                            <!-- Load Solution Button -->
                            ${(() => {
                                const isPremium = window.checkCaIsPremium();
                                return `
                                <div style="background: linear-gradient(145deg, rgba(24, 24, 27, 0.9), rgba(9, 9, 11, 0.96)); border: 1px solid ${isPremium ? 'rgba(255,255,255,0.1)' : 'rgba(251,191,36,0.28)'}; border-radius: 14px; padding: 16px 18px; margin-bottom: 16px; box-shadow: 0 10px 30px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.05);">
                                    <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;">
                                        <div>
                                            <div style="font-size: 13px; font-weight: 700; color: #f4f4f5; margin-bottom: 4px; display: flex; align-items: center; gap: 7px;"><i class="fa-solid fa-wand-magic-sparkles" style="color: #fbbf24; font-size: 12px;"></i><span>Load Optimal Solution</span></div>
                                            <div style="font-size: 12px; color: #71717a;">Loads the verified, optimal solution into your editor</div>
                                        </div>
                                        <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                                            <button id="ca-restore-draft-btn" onclick="window.restoreDraftBeforeSolution()" style="display:none; align-items:center; gap:7px; background:rgba(255,255,255,0.05); color:#d4d4d8; border:1px solid rgba(255,255,255,0.12); padding:9px 14px; border-radius:9px; font-size:12px; font-weight:600; cursor:pointer; transition:all 0.18s ease;" onmouseover="this.style.background='rgba(255,255,255,0.1)';this.style.color='#fff'" onmouseout="this.style.background='rgba(255,255,255,0.05)';this.style.color='#d4d4d8'">
                                                <i class="fa-solid fa-rotate-left" style="font-size:11px;"></i><span>Restore My Code</span>
                                            </button>
                                            <button id="ca-load-solution-btn" onclick="window.loadSolutionTemplate()" style="background: ${isPremium ? 'linear-gradient(180deg, #fafafa 0%, #e4e4e7 100%)' : 'linear-gradient(135deg, rgba(245,158,11,0.18), rgba(245,158,11,0.08))'}; color: ${isPremium ? '#09090b' : '#fde68a'}; border: 1px solid ${isPremium ? 'rgba(255,255,255,0.6)' : 'rgba(251,191,36,0.42)'}; padding: 9px 18px; border-radius: 9px; font-size: 12.5px; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; box-shadow: ${isPremium ? '0 4px 16px rgba(255,255,255,0.12), inset 0 1px 0 rgba(255,255,255,0.8)' : '0 4px 16px rgba(245,158,11,0.14)'}; transition: all 0.18s ease; letter-spacing: -0.01em;" onmouseover="this.style.transform='translateY(-1px)';this.style.filter='brightness(1.04)'" onmouseout="this.style.transform='translateY(0)';this.style.filter='none'">
                                                ${isPremium ? '<i class="fa-solid fa-code" style="font-size:11px;"></i><span>Load in Editor</span>' : '<i class="fa-solid fa-gem" style="font-size:11px;color:#fbbf24;"></i><span>Unlock with Scholar</span>'}
                                            </button>
                                        </div>
                                    </div>
                                </div>`;
                            })()}

                            <!-- External Reference Links -->
                            <div style="font-size: 12px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 1.5px; margin-bottom: 10px;"><i class="fa-solid fa-link" style="margin-right:6px;"></i>Reference Solutions</div>
                            <div style="display: flex; flex-direction: column; gap: 8px;">
                                <a href="${youtubeUrl}" target="_blank" style="display: flex; align-items: center; gap: 12px; background: rgba(255,0,0,0.07); border: 1px solid rgba(255,0,0,0.2); border-radius: 10px; padding: 12px 16px; text-decoration: none; transition: background 0.2s;" onmouseover="this.style.background='rgba(255,0,0,0.14)'" onmouseout="this.style.background='rgba(255,0,0,0.07)'">
                                    <div style="width: 32px; height: 32px; background: #ff0000; border-radius: 8px; display: flex; align-items: center; justify-content: center; flex-shrink: 0;"><i class="fa-brands fa-youtube" style="color:#fff; font-size:14px;"></i></div>
                                    <div><div style="color: #fff; font-weight: 600; font-size: 13px;">YouTube Explanation</div><div style="color: #64748b; font-size: 11px;">Video walkthroughs in ${langLabel}</div></div>
                                    <i class="fa-solid fa-arrow-up-right-from-square" style="color:#64748b; margin-left:auto; font-size:11px;"></i>
                                </a>
                            </div>
                        </div>`;
                    })()}
                </div>

            </div>
        </div>

        <!-- Right Side: Code & Test (55%) -->
        <div class="ca-right" style="width: 55%; display: flex; flex-direction: column; gap: 8px; overflow: hidden;">
            
            <!-- Editor Section -->
            <div style="flex: 1; display: flex; flex-direction: column; background: #000000; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.8); border: 1px solid rgba(255,255,255,0.05);">
                <!-- Toolbar -->
                <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px 16px; background: #0a0a0a; flex-shrink: 0; border-bottom: 1px solid rgba(255,255,255,0.05);">
                    
                    <div style="display: flex; align-items: center; gap: 12px;">
                        <div style="position: relative;" id="ca-lang-wrapper">
                            <div id="ca-lang-display" onclick="window.toggleLangDropdown()" style="display: flex; align-items: center; gap: 7px; background: rgba(255,255,255,0.05); border-radius: 6px; padding: 5px 10px; cursor: pointer; border: 1px solid rgba(255,255,255,0.08); min-width: 110px; user-select: none; transition: border-color 0.2s;">
                                <img id="ca-lang-logo" src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/java/java-original.svg" style="width: 18px; height: 18px; object-fit: contain;" />
                                <span id="ca-lang-name" style="color: #eff1f6; font-size: 13px; font-weight: 500; flex: 1;">Java</span>
                                <i class="fa-solid fa-chevron-down" style="color: #8c8c8c; font-size: 9px;"></i>
                            </div>
                            <div id="ca-lang-dropdown" style="display: none; position: absolute; top: calc(100% + 6px); left: 0; background: #161b27; border: 1px solid rgba(255,255,255,0.1); border-radius: 8px; overflow: hidden; z-index: 9999; min-width: 160px; box-shadow: 0 8px 32px rgba(0,0,0,0.5);">
                                <div class="ca-lang-opt" data-lang="cpp" data-ver="gcc-13.2.0" data-logo="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/cplusplus/cplusplus-original.svg" data-name="C++" onclick="window.selectLang(this)" style="display:flex;align-items:center;gap:10px;padding:9px 14px;cursor:pointer;background:rgba(56,189,248,0.08);transition:background 0.15s;" onmouseover="this.style.background='rgba(255,255,255,0.08)'" onmouseout="this.style.background='transparent'">
                                    <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/cplusplus/cplusplus-original.svg" style="width:20px;height:20px;object-fit:contain;" /><span style="color:#e2e8f0;font-size:13px;font-weight:500;">C++</span>
                                </div>
                                <div class="ca-lang-opt" data-lang="java" data-ver="openjdk-jdk-22+36" data-logo="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/java/java-original.svg" data-name="Java" onclick="window.selectLang(this)" style="display:flex;align-items:center;gap:10px;padding:9px 14px;cursor:pointer;transition:background 0.15s;" onmouseover="this.style.background='rgba(255,255,255,0.08)'" onmouseout="this.style.background='transparent'">
                                    <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/java/java-original.svg" style="width:20px;height:20px;object-fit:contain;" /><span style="color:#e2e8f0;font-size:13px;font-weight:500;">Java</span>
                                </div>
                                <div class="ca-lang-opt" data-lang="python" data-ver="cpython-3.14.0" data-logo="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/python/python-original.svg" data-name="Python 3" onclick="window.selectLang(this)" style="display:flex;align-items:center;gap:10px;padding:9px 14px;cursor:pointer;transition:background 0.15s;" onmouseover="this.style.background='rgba(255,255,255,0.08)'" onmouseout="this.style.background='transparent'">
                                    <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/python/python-original.svg" style="width:20px;height:20px;object-fit:contain;" /><span style="color:#e2e8f0;font-size:13px;font-weight:500;">Python 3</span>
                                </div>
                            </div>
                            <!-- hidden select for compatibility -->
                            <select id="ca-lang" style="display:none;" onchange="window.changeCodingLanguage()">
                                <option value="cpp" data-ver="gcc-13.2.0">C++</option>
                                <option value="java" data-ver="openjdk-jdk-22+36" selected>Java</option>
                                <option value="python" data-ver="cpython-3.14.0">Python 3</option>
                            </select>
                        </div>
                        
                        <div style="width: 1px; height: 14px; background: rgba(255,255,255,0.1); margin: 0 4px;"></div>
                        
                        <div style="display: flex; align-items: center; cursor: pointer; padding: 4px 6px; border-radius: 4px;" class="ca-hover-btn">
                            <select id="ca-fontsize" style="-webkit-appearance: none; appearance: none; background: transparent; color: #a3a3a3; border: none; font-size: 12px; font-weight: 500; outline: none; cursor: pointer;" onchange="window.changeEditorConfig()">
                                <option value="12px" style="background:#0a0a0a;color:#fff;">12px</option>
                                <option value="14px" selected style="background:#0a0a0a;color:#fff;">14px</option>
                                <option value="16px" style="background:#0a0a0a;color:#fff;">16px</option>
                                <option value="18px" style="background:#0a0a0a;color:#fff;">18px</option>
                            </select>
                            <i class="fa-solid fa-chevron-down" style="color: #a3a3a3; font-size: 10px; margin-left: 2px; pointer-events: none;"></i>
                        </div>
                        <button title="Format Code" onclick="window.formatUserCode()" style="background: transparent; border: none; color: #a3a3a3; cursor: pointer; padding: 4px 6px; border-radius: 4px;" class="ca-hover-btn"><i class="fa-solid fa-code"></i></button>
                        <button title="Toggle Editor Theme" onclick="const ed = document.getElementById('ca-editor'); if(ed) { ed.style.background = (ed.style.background === 'rgb(30, 30, 36)' || ed.style.background === '#1e1e24') ? '#0a0a0a' : '#1e1e24'; }" style="background: transparent; border: none; color: #a3a3a3; cursor: pointer; padding: 4px 6px; border-radius: 4px;" class="ca-hover-btn"><i class="fa-solid fa-paint-roller"></i></button>
                    </div>
                    
                    <div style="display: flex; align-items: center; gap: 8px;">
                        <button title="Reset Code" onclick="window.resetUserCode()" style="background: transparent; border: none; color: #8c8c8c; cursor: pointer; font-size: 14px; transition: color 0.2s; margin-right: 8px;"><i class="fa-solid fa-rotate-right"></i></button>
                        <button id="btn-run-code" onclick="window.runUserCode(false)" style="background: rgba(255,255,255,0.1); color: #ffffff; border: none; border-radius: 4px; padding: 6px 14px; font-size: 13px; font-weight: 600; cursor: pointer; display: flex; align-items: center; gap: 6px; transition: background 0.2s;" onmouseover="this.style.background='rgba(255,255,255,0.2)'" onmouseout="this.style.background='rgba(255,255,255,0.1)'">
                            <i class="fa-solid fa-play" style="font-size: 11px;"></i> Run Code
                        </button>
                        ${isActuallyToday ? `
                        <button id="btn-submit-code" onclick="window.runUserCode(true)" style="background: #2cbb5d; color: #ffffff; border: none; border-radius: 4px; padding: 6px 14px; font-size: 13px; font-weight: 600; cursor: pointer; display: flex; align-items: center; gap: 6px; transition: filter 0.2s;" onmouseover="this.style.filter='brightness(1.1)'" onmouseout="this.style.filter='none'">
                            <i class="fa-solid fa-cloud-arrow-up" style="font-size: 11px;"></i> Submit
                        </button>
                        ` : ''}
                    </div>
                </div>

                <!-- Tab under toolbar -->
                <div style="display: flex; background: #0a0a0a; padding: 0 16px;">
                    <div style="padding: 6px 16px; background: #000000; color: #eff1f6; font-size: 12px; font-weight: 500; border-radius: 6px 6px 0 0; border: 1px solid rgba(255,255,255,0.05); border-bottom: none;">
                        Solution
                    </div>
                </div>

                <!-- Editor Area -->
                <div style="flex: 1; position: relative; background: #000000;">
                    <textarea id="ca-editor" style="display: none;"></textarea>
                </div>
            </div>

            <!-- Console / Test Cases Section -->
            <div style="height: 250px; display: flex; flex-direction: column; background: #000000; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.8); flex-shrink: 0; border: 1px solid rgba(255,255,255,0.05);">
                <div style="display: flex; justify-content: space-between; align-items: center; padding: 0 16px; background: #0a0a0a; border-bottom: 1px solid rgba(255,255,255,0.05);">
                    <div style="display: flex; gap: 4px;">
                        <div id="ca-tab-tc" onclick="window.switchConsoleTab('tc')" style="padding: 10px 12px; color: #ffc01e; font-size: 13px; font-weight: 600; cursor: pointer; display: flex; align-items: center; gap: 6px; border-bottom: 2px solid #ffc01e; transition: 0.2s;">
                            <i class="fa-solid fa-square-check"></i> Test Cases
                        </div>
                        <div id="ca-tab-custom" onclick="window.switchConsoleTab('custom')" style="padding: 10px 12px; color: #8c8c8c; font-size: 13px; font-weight: 500; cursor: pointer; display: flex; align-items: center; gap: 6px; border-bottom: 2px solid transparent; transition: 0.2s;">
                            <i class="fa-solid fa-sliders"></i> Custom Input
                        </div>
                        <div id="ca-tab-console" onclick="window.switchConsoleTab('console')" style="padding: 10px 12px; color: #8c8c8c; font-size: 13px; font-weight: 500; cursor: pointer; display: flex; align-items: center; gap: 6px; border-bottom: 2px solid transparent; transition: 0.2s;">
                            <i class="fa-solid fa-terminal"></i> Console Output
                        </div>
                    </div>
                </div>
                
                <div style="flex: 1; position: relative; background: #000000;">
                    <!-- Test Cases View -->
                    <div id="ca-view-tc" style="position: absolute; top:0; left:0; right:0; bottom:0; padding: 16px; overflow-y: auto;">
                        ${!isSandbox && problem.testCases.length > 0 ? `
                        <div id="ca-tc-pills" style="display: flex; gap: 8px; margin-bottom: 16px;">
                            ${problem.testCases.map((tc, i) => `<div onclick="window.selectTestCase(${i})" style="background: ${i===0 ? '#1f1f1f' : '#0a0a0a'}; color: ${i===0 ? '#eff1f6' : '#8c8c8c'}; padding: 6px 12px; border-radius: 6px; font-size: 12px; border: 1px solid rgba(255,255,255,0.05); cursor: pointer; transition: 0.2s;">Case ${i+1}</div>`).join('')}
                        </div>
                        <div style="color: #eff1f6; font-size: 13px;">
                            <div style="margin-bottom: 12px;">
                                <div style="color: #8c8c8c; font-size: 12px; margin-bottom: 4px;">Input:</div>
                                <div id="ca-tc-in" style="background: #050505; border: 1px solid rgba(255,255,255,0.03); padding: 10px; border-radius: 6px; font-family: monospace; white-space: pre-wrap;">${problem.testCases[0]?.input !== undefined ? problem.testCases[0]?.input : (problem.testCases[0]?.i !== undefined ? problem.testCases[0]?.i : '')}</div>
                            </div>
                            <div>
                                <div style="color: #8c8c8c; font-size: 12px; margin-bottom: 4px;">Expected Output:</div>
                                <div id="ca-tc-out" style="background: #050505; border: 1px solid rgba(255,255,255,0.03); padding: 10px; border-radius: 6px; font-family: monospace; white-space: pre-wrap;">${problem.testCases[0]?.output !== undefined ? problem.testCases[0]?.output : (problem.testCases[0]?.o !== undefined ? problem.testCases[0]?.o : '')}</div>
                            </div>
                        </div>
                        ` : `<div style="color: #8c8c8c; font-size: 13px;">No test cases available.</div>`}
                    </div>

                    <!-- Custom Input View -->
                    <div id="ca-view-custom" style="display: none; position: absolute; top:0; left:0; right:0; bottom:0; padding: 14px 16px; overflow-y: auto;">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                            <span style="color:#94a3b8; font-size:12px;">Enter custom test input (e.g., <code style="color:#00f2ff;">${!isSandbox && problem.testCases[0] ? (problem.testCases[0].input ?? problem.testCases[0].i ?? '') : 'nums = [1,2,3]'}</code>):</span>
                            <button id="btn-run-custom" onclick="window.runCustomTestCase()" style="background:rgba(0,242,255,0.12); color:#00f2ff; border:1px solid rgba(0,242,255,0.35); border-radius:6px; padding:5px 12px; font-size:12px; font-weight:600; cursor:pointer;">
                                <i class="fa-solid fa-play" style="font-size:10px;"></i> Run Custom Input
                            </button>
                        </div>
                        <textarea id="ca-custom-input" rows="4" style="width:100%; box-sizing:border-box; background:#050505; color:#eff1f6; border:1px solid rgba(255,255,255,0.1); border-radius:8px; padding:10px; font-family:monospace; font-size:12px; resize:vertical; outline:none;">${!isSandbox && problem.testCases[0] ? (problem.testCases[0].input ?? problem.testCases[0].i ?? '') : ''}</textarea>
                    </div>
                    
                    <!-- Console View -->
                    <div id="ca-console" style="display: none; position: absolute; top:0; left:0; right:0; bottom:0; color: #d4d4d4; padding: 12px 16px; overflow-y: auto; font-family: 'SFMono-Regular', Consolas, monospace; font-size: 13px; line-height: 1.45; white-space: normal;">Ready to execute...</div>
                </div>
            </div>

        </div>

    </div>
    
    <style>
        /* Premium Editor Overrides */
        .ca-hover-btn:hover { background: rgba(255,255,255,0.1) !important; color: #fff !important; }
        .ca-hover-btn:hover * { color: #fff !important; }
        
        /* VS Code Dark+ Theme Simulation for CodeMirror */
        .CodeMirror, .cm-s-dracula.CodeMirror { font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, Courier, monospace !important; font-size: 14px !important; background: transparent !important; color: #d4d4d4 !important; height: 100% !important; position: absolute !important; top: 0; left: 0; width: 100%; }
        .CodeMirror-scroll { overflow-y: auto !important; overflow-x: auto !important; }
        .CodeMirror-gutters, .cm-s-dracula .CodeMirror-gutters { background: transparent !important; border-right: none !important; }
        .CodeMirror-linenumber { color: #858585 !important; }
        .CodeMirror-empty.CodeMirror-focused { color: inherit !important; }
        .CodeMirror-placeholder { color: #6a9955 !important; font-style: italic !important; }
        .CodeMirror-cursor { border-left: 2px solid #aeafad !important; }
        .cm-s-dracula .cm-keyword { color: #569cd6 !important; }
        .cm-s-dracula .cm-def { color: #dcdcaa !important; }
        .cm-s-dracula .cm-variable { color: #9cdcfe !important; }
        .cm-s-dracula .cm-variable-2 { color: #9cdcfe !important; }
        .cm-s-dracula .cm-variable-3, .cm-s-dracula .cm-type { color: #4ec9b0 !important; }
        .cm-s-dracula .cm-property { color: #9cdcfe !important; }
        .cm-s-dracula .cm-operator { color: #d4d4d4 !important; }
        .cm-s-dracula .cm-string { color: #ce9178 !important; }
        .cm-s-dracula .cm-string-2 { color: #ce9178 !important; }
        .cm-s-dracula .cm-comment { color: #6a9955 !important; font-style: normal !important; }
        .cm-s-dracula .cm-number { color: #b5cea8 !important; }
        .cm-s-dracula .cm-meta { color: #c586c0 !important; }
        
        /* Scrollbar Styling for Editor and Console */
        .ca-left::-webkit-scrollbar, .ca-right ::-webkit-scrollbar { width: 8px; height: 8px; }
        .ca-left::-webkit-scrollbar-track, .ca-right ::-webkit-scrollbar-track { background: transparent; }
        .ca-left::-webkit-scrollbar-thumb, .ca-right ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 4px; }
        .ca-left::-webkit-scrollbar-thumb:hover, .ca-right ::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,0.2); }
        
        /* Fullscreen Mode */
        .ca-fullscreen-mode {
            position: fixed !important;
            top: 0 !important; left: 0 !important;
            width: 100vw !important; height: 100vh !important;
            z-index: 99999 !important;
            background: #1e1e1e !important;
            padding: 1rem !important;
            box-sizing: border-box !important;
        }
    </style>
    `;
}

function getCaMethodNames(problem) {
    let words = ((problem && problem.title) || "solution").replace(/[^a-zA-Z0-9\s]/g, "").trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) words = ["solution"];
    if (/^\d/.test(words[0])) {
        words.unshift("solve");
    }
    const camelName = words[0].toLowerCase() + words.slice(1).map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join('');
    const snakeName = words.map(w => w.toLowerCase()).join('_');
    return { camelName, snakeName };
}

function extractCaParams(sampleInput) {
    const raw = sampleInput || "";
    const parsedVals = parseTestCaseInput(raw);
    const varReg = /([a-zA-Z0-9_]+)\s*=\s*/g;
    const names = [];
    let m;
    while ((m = varReg.exec(raw)) !== null) {
        names.push(m[1]);
    }
    const params = [];
    for (let i = 0; i < parsedVals.length; i++) {
        params.push({ name: names[i] || `param${i + 1}`, val: JSON.stringify(parsedVals[i]) });
    }
    if (params.length === 0) {
        params.push({ name: "input", val: '""' });
    }
    return { params, parsedVals };
}

function inferCaCppType(valStr, forParam = false) {
    if (!valStr) return 'int';
    valStr = valStr.trim();
    const ref = forParam ? '&' : '';
    if (valStr.startsWith('[[')) return ((valStr.includes('"') || valStr.includes("'")) ? 'vector<vector<string>>' : 'vector<vector<int>>') + ref;
    if (valStr.startsWith('[')) {
        const isBoolArr = (valStr.includes('true') || valStr.includes('false')) && !/\b\d+\b/.test(valStr) && !valStr.includes('"') && !valStr.includes("'");
        if (isBoolArr) return 'vector<bool>' + ref;
        if (/\d+\.\d+/.test(valStr) && !valStr.includes('"') && !valStr.includes("'")) return 'vector<double>' + ref;
        return ((valStr.includes('"') || valStr.includes("'")) ? 'vector<string>' : 'vector<int>') + ref;
    }
    if (valStr.startsWith('"') || valStr.startsWith("'")) return 'string';
    if (valStr === 'true' || valStr === 'false') return 'bool';
    if (valStr.includes('.') && /^-?\d+\./.test(valStr)) return 'double';
    const num = parseInt(valStr, 10);
    if (!isNaN(num) && (num > 2147483647 || num < -2147483648)) return 'long long';
    return 'int';
}

function inferCaJavaType(valStr, forReturn = false) {
    if (!valStr) return forReturn ? 'int[]' : 'int';
    valStr = valStr.trim();
    if (valStr.startsWith('[[')) return (valStr.includes('"') || valStr.includes("'")) ? 'String[][]' : 'int[][]';
    if (valStr.startsWith('[')) {
        if (valStr.includes('"') || valStr.includes("'")) return 'String[]';
        if (valStr.includes('null')) return forReturn ? 'Object[]' : 'Integer[]';
        const isBoolArr = (valStr.includes('true') || valStr.includes('false')) && !/\b\d+\b/.test(valStr);
        if (isBoolArr) return 'boolean[]';
        if (/\d+\.\d+/.test(valStr)) return 'double[]';
        return 'int[]';
    }
    if (valStr.startsWith('"') || valStr.startsWith("'")) return 'String';
    if (valStr === 'true' || valStr === 'false') return 'boolean';
    if (valStr.includes('.') && /^-?\d+\./.test(valStr)) return 'double';
    const num = parseInt(valStr, 10);
    if (!isNaN(num) && (num > 2147483647 || num < -2147483648)) return 'long';
    return 'int';
}

function extractCaDesignSpec(problem) {
    if (!problem || !problem.testCases || !problem.testCases[0]) return null;
    const tc0 = problem.testCases[0];
    const sampleIn = (tc0.i !== undefined ? tc0.i : (tc0.input || '')).trim();
    if (!sampleIn.startsWith('["') && !sampleIn.startsWith("['")) return null;
    const parsed = parseTestCaseInput(sampleIn);
    if (!Array.isArray(parsed[0]) || parsed[0].length === 0 || typeof parsed[0][0] !== 'string') return null;

    const cmds = parsed[0];
    const args = Array.isArray(parsed[1]) ? parsed[1] : [];
    let outs = [];
    try {
        const sampleOut = (tc0.o !== undefined ? tc0.o : (tc0.output || '[]')).trim();
        outs = JSON.parse(sampleOut.replace(/'/g, '"'));
        if (!Array.isArray(outs)) outs = [];
    } catch (_) { outs = []; }

    const className = cmds[0].replace(/[^a-zA-Z0-9_]/g, '') || 'Solution';
    function inferKind(v, forReturn = false) {
        if (v === null || v === undefined) return forReturn ? 'void' : 'int';
        if (typeof v === 'boolean') return 'bool';
        if (typeof v === 'number') return Number.isInteger(v) ? 'int' : 'double';
        if (typeof v === 'string') return 'string';
        if (Array.isArray(v)) {
            if (v.length === 0) return 'int[]';
            if (Array.isArray(v[0])) {
                const inner = v.find(r => Array.isArray(r) && r.length > 0);
                return (inner && typeof inner[0] === 'string') ? 'string[][]' : 'int[][]';
            }
            return typeof v[0] === 'string' ? 'string[]' : 'int[]';
        }
        return 'string';
    }
    function cppT(k, isParam = false) {
        const ref = isParam ? '&' : '';
        if (k === 'void') return 'void';
        if (k === 'bool') return 'bool';
        if (k === 'double') return 'double';
        if (k === 'string') return 'string';
        if (k === 'int[]') return 'vector<int>' + ref;
        if (k === 'string[]') return 'vector<string>' + ref;
        if (k === 'int[][]') return 'vector<vector<int>>' + ref;
        if (k === 'string[][]') return 'vector<vector<string>>' + ref;
        return 'int';
    }
    function javaT(k) {
        if (k === 'void') return 'void';
        if (k === 'bool') return 'boolean';
        if (k === 'double') return 'double';
        if (k === 'string') return 'String';
        if (k === 'int[]') return 'int[]';
        if (k === 'string[]') return 'String[]';
        if (k === 'int[][]') return 'int[][]';
        if (k === 'string[][]') return 'String[][]';
        return 'int';
    }
    function defaultCpp(k) {
        if (k === 'void') return '';
        if (k === 'bool') return 'false';
        if (k === 'double') return '0.0';
        if (k === 'string') return '""';
        if (k.endsWith('[]')) return '{}';
        return '0';
    }
    function defaultJava(k) {
        if (k === 'void') return '';
        if (k === 'bool') return 'false';
        if (k === 'double') return '0.0';
        if (k === 'string') return '""';
        if (k.endsWith('[]')) return 'null';
        return '0';
    }

    const ctorArgs = Array.isArray(args[0]) ? args[0] : [];
    const ctorParams = ctorArgs.map((v, idx) => ({ name: `param${idx + 1}`, kind: inferKind(v, false) }));

    const methodMap = new Map();
    for (let i = 1; i < cmds.length; i++) {
        const mName = String(cmds[i]).replace(/[^a-zA-Z0-9_]/g, '');
        if (!mName || mName === className) continue;
        const callArgs = Array.isArray(args[i]) ? args[i] : [];
        const retVal = outs[i];
        const retKind = inferKind(retVal, true);
        if (!methodMap.has(mName)) {
            methodMap.set(mName, {
                name: mName,
                params: callArgs.map((v, idx) => ({ name: `param${idx + 1}`, kind: inferKind(v, false) })),
                retKind
            });
        } else {
            const existing = methodMap.get(mName);
            if (existing.retKind === 'void' && retKind !== 'void') existing.retKind = retKind;
            if (existing.params.length === 0 && callArgs.length > 0) {
                existing.params = callArgs.map((v, idx) => ({ name: `param${idx + 1}`, kind: inferKind(v, false) }));
            }
        }
    }

    return { className, ctorParams, methods: [...methodMap.values()], cppT, javaT, defaultCpp, defaultJava };
}

window.getCaStarterCode = function(problem, lang) {
    if (!problem) return "// Write your algorithmic logic here...\n\n";

    const designSpec = extractCaDesignSpec(problem);
    if (designSpec && ['python', 'python3', 'cpp', 'c++', 'java'].includes((lang || '').toLowerCase())) {
        const { className, ctorParams, methods, cppT, javaT, defaultCpp, defaultJava } = designSpec;
        if (lang === 'python' || lang === 'python3') {
            const cArgs = ['self', ...ctorParams.map(p => p.name)].join(', ');
            const mBlocks = methods.map(m => {
                const pArgs = ['self', ...m.params.map(p => p.name)].join(', ');
                return `    def ${m.name}(${pArgs}):\n        pass`;
            }).join('\n\n');
            return `class ${className}:\n    def __init__(${cArgs}):\n        pass\n\n${mBlocks}`;
        }
        if (lang === 'cpp' || lang === 'c++') {
            const cArgs = ctorParams.map(p => `${cppT(p.kind, true)} ${p.name}`).join(', ');
            const mBlocks = methods.map(m => {
                const pArgs = m.params.map(p => `${cppT(p.kind, true)} ${p.name}`).join(', ');
                const ret = cppT(m.retKind, false);
                const retLine = m.retKind === 'void' ? '' : `\n        return ${defaultCpp(m.retKind)};`;
                return `    ${ret} ${m.name}(${pArgs}) {${retLine}\n    }`;
            }).join('\n\n');
            return `class ${className} {\npublic:\n    ${className}(${cArgs}) {\n        \n    }\n\n${mBlocks}\n};`;
        }
        if (lang === 'java') {
            const cArgs = ctorParams.map(p => `${javaT(p.kind)} ${p.name}`).join(', ');
            const mBlocks = methods.map(m => {
                const pArgs = m.params.map(p => `${javaT(p.kind)} ${p.name}`).join(', ');
                const ret = javaT(m.retKind);
                const retLine = m.retKind === 'void' ? '' : `\n        return ${defaultJava(m.retKind)};`;
                return `    public ${ret} ${m.name}(${pArgs}) {${retLine}\n    }`;
            }).join('\n\n');
            return `class ${className} {\n    public ${className}(${cArgs}) {\n        \n    }\n\n${mBlocks}\n}`;
        }
    }
    
    const { camelName, snakeName } = getCaMethodNames(problem);
    const sampleInput = (problem.testCases && problem.testCases[0]) ? (problem.testCases[0].i || problem.testCases[0].input || "") : "";
    const { params: varMatches } = extractCaParams(sampleInput);
    const sampleOut = (problem.testCases && problem.testCases[0]) ? (problem.testCases[0].o || problem.testCases[0].output || "") : "";
    
    if (lang === 'javascript') {
        const paramsDoc = varMatches.map(v => ` * @param {any} ${v.name}`).join('\n');
        const paramsList = varMatches.map(v => v.name).join(', ');
        return `/**\n${paramsDoc}\n * @return {any}\n */\nfunction ${camelName}(${paramsList}) {\n    // Write your algorithmic logic here:\n    \n}`;
    }
    if (lang === 'python' || lang === 'python3') {
        const paramsList = varMatches.map(v => v.name).join(', ');
        return `def ${snakeName}(${paramsList}):\n    # Write your algorithmic logic here:\n    pass`;
    }
    if (lang === 'cpp' || lang === 'c++') {
        const cppParams = varMatches.map(v => `${inferCaCppType(v.val, true)} ${v.name}`).join(', ');
        const cppRet = sampleOut ? inferCaCppType(sampleOut, false) : 'vector<int>';
        const cppDefault = cppRet === 'int' || cppRet === 'long long' ? '0' : (cppRet === 'bool' ? 'false' : (cppRet === 'double' ? '0.0' : (cppRet === 'string' ? '""' : '{}')));
        return `${cppRet} ${camelName}(${cppParams}) {\n    // Write your algorithmic logic here:\n    \n    return ${cppDefault};\n}`;
    }
    if (lang === 'java') {
        const isDesign = !!(sampleInput && (sampleInput.trim().startsWith('["') || sampleInput.trim().startsWith("['")));
        const javaParams = varMatches.map(v => `${inferCaJavaType(v.val, false)} ${v.name}`).join(', ');
        const javaRet = isDesign ? 'Object[]' : (sampleOut ? inferCaJavaType(sampleOut, true) : 'int[]');
        const javaDefault = javaRet === 'int' ? '0' : (javaRet === 'long' ? '0L' : (javaRet === 'double' ? '0.0' : (javaRet === 'boolean' ? 'false' : (javaRet === 'String' ? '""' : 'null'))));
        return `public static ${javaRet} ${camelName}(${javaParams}) {\n    // Write your algorithmic logic here:\n    \n    return ${javaDefault};\n}`;
    }
    
    return `// Problem: ${problem.title}\n// Write your solution here in ${lang}...\n`;
};

function caGetCodeMirrorMode(lang) {
    switch ((lang || '').toLowerCase()) {
        case 'c': return 'text/x-csrc';
        case 'cpp':
        case 'c++': return 'text/x-c++src';
        case 'java': return 'text/x-java';
        case 'python':
        case 'python3': return 'python';
        case 'javascript': return 'javascript';
        default: return 'text/plain';
    }
}

function caGetDraftKey(problemId, lang) {
    const l = (lang || 'cpp').toLowerCase();
    const norm = l === 'c++' ? 'cpp' : (l === 'python3' ? 'python' : l);
    return `ca_draft_${problemId}_${norm}`;
}

function caLoadDraft(problemId, lang) {
    if (!problemId) return null;
    try {
        const val = localStorage.getItem(caGetDraftKey(problemId, lang));
        return (val && val.trim().length > 0) ? val : null;
    } catch (_) { return null; }
}

function caClearDraft(problemId, lang) {
    if (!problemId) return;
    try {
        const key = caGetDraftKey(problemId, lang);
        localStorage.removeItem(key);
        const lru = JSON.parse(localStorage.getItem('ca_draft_lru') || '[]').filter(k => k !== key);
        localStorage.setItem('ca_draft_lru', JSON.stringify(lru));
    } catch (_) {}
}

let _caDraftSaveTimer = null;
function caSaveDraftDebounced(problem, lang, code) {
    if (!problem || !problem.id) return;
    if (_caDraftSaveTimer) clearTimeout(_caDraftSaveTimer);
    _caDraftSaveTimer = setTimeout(() => {
        try {
            const starter = window.getCaStarterCode ? window.getCaStarterCode(problem, lang) : '';
            const key = caGetDraftKey(problem.id, lang);
            if (!code || code === starter) {
                caClearDraft(problem.id, lang);
                return;
            }
            localStorage.setItem(key, code);
            let lru = JSON.parse(localStorage.getItem('ca_draft_lru') || '[]').filter(k => k !== key);
            lru.push(key);
            while (lru.length > 100) {
                const oldest = lru.shift();
                if (oldest) localStorage.removeItem(oldest);
            }
            localStorage.setItem('ca_draft_lru', JSON.stringify(lru));
        } catch (_) {}
    }, 500);
}

function initEditor() {
    const ta = document.getElementById('ca-editor');
    if (!ta) return;
    const sel = document.getElementById('ca-lang');
    const lang = sel ? sel.value : 'cpp';
    const problem = (window.caActiveProblemIndex !== null && window.caActiveProblemIndex !== -1 && typeof codingProblems !== 'undefined') ? codingProblems[window.caActiveProblemIndex] : null;
    const initialCode = problem
        ? (caLoadDraft(problem.id, lang) || (window.getCaStarterCode ? window.getCaStarterCode(problem, lang) : ''))
        : '';

    if (typeof CodeMirror === 'undefined') {
        ta.style.cssText = 'width:100%;height:100%;background:#0a0b10;color:#d4d4d4;border:none;outline:none;padding:14px;font-family:monospace;font-size:14px;resize:none;';
        ta.value = initialCode;
        ta.addEventListener('input', () => {
            const activeLang = document.getElementById('ca-lang')?.value || lang;
            const activeProb = (window.caActiveProblemIndex !== null && window.caActiveProblemIndex !== -1 && typeof codingProblems !== 'undefined') ? codingProblems[window.caActiveProblemIndex] : null;
            caSaveDraftDebounced(activeProb, activeLang, ta.value);
        });
        editorInstance = {
            getValue: () => ta.value,
            setValue: (v) => { ta.value = v || ''; },
            setOption: () => {},
            refresh: () => {}
        };
        if (typeof window.loadCodeMirror === 'function') {
            window.loadCodeMirror().then(() => {
                if (typeof CodeMirror !== 'undefined' && document.getElementById('ca-editor') === ta && !ta.nextElementSibling?.classList?.contains('CodeMirror')) {
                    const prevCode = ta.value;
                    initEditor();
                    if (editorInstance && prevCode) editorInstance.setValue(prevCode);
                }
            }).catch(() => {});
        }
        return;
    }
    
    editorInstance = CodeMirror.fromTextArea(ta, {
        mode: caGetCodeMirrorMode(lang),
        theme: "dracula",
        lineNumbers: true,
        indentUnit: 4,
        tabSize: 4,
        indentWithTabs: false,
        matchBrackets: true,
        autoCloseBrackets: true,
        placeholder: "// Write your logic here...",
        extraKeys: {
            'Ctrl-Enter': () => { if (window.runUserCode) window.runUserCode(false); },
            'Cmd-Enter': () => { if (window.runUserCode) window.runUserCode(false); },
            'Ctrl-Shift-Enter': () => { if (window.runUserCode) window.runUserCode(true); },
            'Cmd-Shift-Enter': () => { if (window.runUserCode) window.runUserCode(true); },
            'Tab': (cm) => {
                if (cm.somethingSelected()) cm.execCommand('indentMore');
                else cm.replaceSelection('    ', 'end');
            },
            'Shift-Tab': 'indentLess'
        }
    });
    
    editorInstance.setSize("100%", "100%");
    const savedFontSize = localStorage.getItem('ca_editor_font_size');
    if (savedFontSize) {
        editorInstance.getWrapperElement().style.fontSize = savedFontSize;
        const sizeSel = document.getElementById('ca-fontsize');
        if (sizeSel) sizeSel.value = savedFontSize;
    }

    editorInstance.setValue(initialCode);
    editorInstance.on('change', () => {
        const activeLang = document.getElementById('ca-lang')?.value || lang;
        const activeProb = (window.caActiveProblemIndex !== null && window.caActiveProblemIndex !== -1 && typeof codingProblems !== 'undefined') ? codingProblems[window.caActiveProblemIndex] : null;
        caSaveDraftDebounced(activeProb, activeLang, editorInstance.getValue());
    });
}

window.startSpecificProblem = async function(index, isContest, contestQi) {
    window.caActiveProblemIndex = index;
    window.caIsContestProblem = !!isContest;
    window.caContestQi = (isContest && contestQi !== undefined) ? contestQi : null;

    if (typeof gtag === 'function') {
        const prob = (typeof codingProblems !== 'undefined' && codingProblems[index]) ? codingProblems[index] : null;
        if (prob) {
            gtag('event', 'coding_view_problem', {
                problem_id: prob.id || (index + 1),
                problem_title: prob.title,
                category: prob.category || '',
                difficulty: prob.difficulty || ''
            });
        }
    }

    if (window.openCodingArena) {
        window.openCodingArena();
    } else {
        const contentArea = document.getElementById('tab-content');
        if (contentArea) {
            contentArea.innerHTML = window.caLoadingHTML;
            const html = await renderCodingArena();
            contentArea.innerHTML = html;
        }
    }
}

window.resetUserCode = function() {
    if (editorInstance) {
        const sel = document.getElementById('ca-lang');
        const lang = sel ? sel.value : 'cpp';
        const problem = (window.caActiveProblemIndex !== null && window.caActiveProblemIndex !== -1 && typeof codingProblems !== 'undefined') ? codingProblems[window.caActiveProblemIndex] : null;
        if (problem) {
            caClearDraft(problem.id, lang);
            if (window.getCaStarterCode) editorInstance.setValue(window.getCaStarterCode(problem, lang));
        } else {
            editorInstance.setValue("");
        }
    }
}

function parseTestCaseInput(inputStr) {
    function autoRepairBrackets(s) {
        if (!s || typeof s !== 'string') return s;
        let t = s.trim();
        if (t.endsWith(',')) {
            t = t.slice(0, -1).trim();
        }
        let openB = 0, openC = 0, openP = 0;
        let inQuote = false, quoteChar = null;
        for (let i = 0; i < t.length; i++) {
            const c = t[i];
            if ((c === '"' || c === "'") && (i === 0 || t[i-1] !== '\\')) {
                if (inQuote) {
                    if (c === quoteChar) { inQuote = false; quoteChar = null; }
                } else {
                    inQuote = true; quoteChar = c;
                }
            }
            if (!inQuote) {
                if (c === '[') openB++;
                else if (c === ']') openB--;
                else if (c === '{') openC++;
                else if (c === '}') openC--;
                else if (c === '(') openP++;
                else if (c === ')') openP--;
            }
        }
        if (inQuote) t += quoteChar;
        if (openB > 0) t += ']'.repeat(openB);
        if (openC > 0) t += '}'.repeat(openC);
        if (openP > 0) t += ')'.repeat(openP);
        return t;
    }

    if (!inputStr) return [];
    inputStr = autoRepairBrackets(inputStr);
    let parts = [];
    let start = 0, depth = 0, inQuote = false, quoteChar = null;
    for (let i = 0; i < inputStr.length; i++) {
        let c = inputStr[i];
        if ((c === '"' || c === "'") && (i === 0 || inputStr[i-1] !== '\\')) {
            if (inQuote) {
                if (c === quoteChar) { inQuote = false; quoteChar = null; }
            } else {
                inQuote = true; quoteChar = c;
            }
        }
        if (!inQuote) {
            if (c === '[' || c === '{' || c === '(') depth++;
            else if (c === ']' || c === '}' || c === ')') depth--;
            else if ((c === ',' || c === '\n') && depth === 0) {
                parts.push(inputStr.substring(start, i).trim());
                start = i + 1;
            }
        }
    }
    parts.push(inputStr.substring(start).trim());
    
    return parts.map(p => {
        let eq = p.indexOf('=');
        if (eq !== -1) {
            let beforeEq = p.substring(0, eq).trim();
            if (/^[a-zA-Z0-9_]+$/.test(beforeEq)) {
                return p.substring(eq + 1).trim();
            }
        }
        return p;
    }).map(val => {
        if (val === 'true') return true;
        if (val === 'false') return false;
        if (val === 'null') return null;
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            return val.substring(1, val.length - 1);
        }
        try {
            return JSON.parse(val.replace(/'/g, '"'));
        } catch(e) {
            return val;
        }
    });
}

window.getCaOptimalSolution = function(problem, lang) {
    function autoRepairBrackets(s) {
        if (!s || typeof s !== 'string') return s;
        let t = s.trim();
        if (t.endsWith(',')) {
            t = t.slice(0, -1).trim();
        }
        let openB = 0, openC = 0, openP = 0;
        let inQuote = false, quoteChar = null;
        for (let i = 0; i < t.length; i++) {
            const c = t[i];
            if ((c === '"' || c === "'") && (i === 0 || t[i-1] !== '\\')) {
                if (inQuote) {
                    if (c === quoteChar) { inQuote = false; quoteChar = null; }
                } else {
                    inQuote = true; quoteChar = c;
                }
            }
            if (!inQuote) {
                if (c === '[') openB++;
                else if (c === ']') openB--;
                else if (c === '{') openC++;
                else if (c === '}') openC--;
                else if (c === '(') openP++;
                else if (c === ')') openP--;
            }
        }
        if (inQuote) t += quoteChar;
        if (openB > 0) t += ']'.repeat(openB);
        if (openC > 0) t += '}'.repeat(openC);
        if (openP > 0) t += ')'.repeat(openP);
        return t;
    }

    if (!problem) return "";
    lang = (lang || 'cpp').toLowerCase();
    if (lang === 'c++') lang = 'cpp';
    if (lang === 'python3') lang = 'python';
    if (lang === 'c#') lang = 'csharp';
    
    const cleanTitle = (problem.title || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    
    const PREDEFINED = {
        "two-sum": {
            javascript: `function twoSum(nums, target) {
    const map = new Map();
    for (let i = 0; i < nums.length; i++) {
        const comp = target - nums[i];
        if (map.has(comp)) return [map.get(comp), i];
        map.set(nums[i], i);
    }
    return [];
}`,
            python: `def two_sum(nums, target):
    seen = {}
    for i, num in enumerate(nums):
        comp = target - num
        if comp in seen: return [seen[comp], i]
        seen[num] = i
    return []`,
            cpp: `vector<int> twoSum(vector<int>& nums, int target) {
    unordered_map<int, int> seen;
    for (int i = 0; i < nums.size(); i++) {
        int comp = target - nums[i];
        if (seen.count(comp)) return {seen[comp], i};
        seen[nums[i]] = i;
    }
    return {};
}`,
            java: `public static int[] twoSum(int[] nums, int target) {
    Map<Integer, Integer> seen = new HashMap<>();
    for (int i = 0; i < nums.length; i++) {
        int comp = target - nums[i];
        if (seen.containsKey(comp)) return new int[] { seen.get(comp), i };
        seen.put(nums[i], i);
    }
    return new int[0];
}`,
            csharp: `public int[] TwoSum(int[] nums, int target) {
    Dictionary<int, int> seen = new Dictionary<int, int>();
    for (int i = 0; i < nums.Length; i++) {
        int comp = target - nums[i];
        if (seen.ContainsKey(comp)) return new int[] { seen[comp], i };
        seen[nums[i]] = i;
    }
    return new int[0];
}`,
            c: `int* twoSum(int* nums, int numsSize, int target, int* returnSize) {
    *returnSize = 2;
    int* res = (int*)malloc(2 * sizeof(int));
    for (int i = 0; i < numsSize; i++) {
        for (int j = i + 1; j < numsSize; j++) {
            if (nums[i] + nums[j] == target) {
                res[0] = i; res[1] = j;
                return res;
            }
        }
    }
    return res;
}`
        },
        "add-two-numbers": {
            javascript: `function addTwoNumbers(l1, l2) {
    let dummy = { val: 0, next: null };
    let curr = dummy, carry = 0;
    while (l1 || l2 || carry) {
        let sum = (l1 ? l1.val : 0) + (l2 ? l2.val : 0) + carry;
        carry = Math.floor(sum / 10);
        curr.next = { val: sum % 10, next: null };
        curr = curr.next;
        if (l1) l1 = l1.next;
        if (l2) l2 = l2.next;
    }
    return dummy.next;
}`,
            python: `def add_two_numbers(l1, l2):
    dummy = ListNode(0)
    curr = dummy
    carry = 0
    while l1 or l2 or carry:
        val1 = l1.val if l1 else 0
        val2 = l2.val if l2 else 0
        total = val1 + val2 + carry
        carry = total // 10
        curr.next = ListNode(total % 10)
        curr = curr.next
        if l1: l1 = l1.next
        if l2: l2 = l2.next
    return dummy.next`,
            cpp: `ListNode* addTwoNumbers(ListNode* l1, ListNode* l2) {
    ListNode dummy(0);
    ListNode* curr = &dummy;
    int carry = 0;
    while (l1 || l2 || carry) {
        int sum = (l1 ? l1->val : 0) + (l2 ? l2->val : 0) + carry;
        carry = sum / 10;
        curr->next = new ListNode(sum % 10);
        curr = curr->next;
        if (l1) l1 = l1->next;
        if (l2) l2 = l2->next;
    }
    return dummy.next;
}`,
            java: `public static ListNode addTwoNumbers(ListNode l1, ListNode l2) {
    ListNode dummy = new ListNode(0);
    ListNode curr = dummy;
    int carry = 0;
    while (l1 != null || l2 != null || carry != 0) {
        int sum = (l1 != null ? l1.val : 0) + (l2 != null ? l2.val : 0) + carry;
        carry = sum / 10;
        curr.next = new ListNode(sum % 10);
        curr = curr.next;
        if (l1 != null) l1 = l1.next;
        if (l2 != null) l2 = l2.next;
    }
    return dummy.next;
}`,
            csharp: `public ListNode AddTwoNumbers(ListNode l1, ListNode l2) {
    ListNode dummy = new ListNode(0);
    ListNode curr = dummy;
    int carry = 0;
    while (l1 != null || l2 != null || carry != 0) {
        int sum = (l1 != null ? l1.val : 0) + (l2 != null ? l2.val : 0) + carry;
        carry = sum / 10;
        curr.next = new ListNode(sum % 10);
        curr = curr.next;
        if (l1 != null) l1 = l1.next;
        if (l2 != null) l2 = l2.next;
    }
    return dummy.next;
}`,
            c: `struct ListNode* addTwoNumbers(struct ListNode* l1, struct ListNode* l2) {
    struct ListNode dummy; dummy.next = NULL;
    struct ListNode* curr = &dummy;
    int carry = 0;
    while (l1 || l2 || carry) {
        int sum = (l1 ? l1->val : 0) + (l2 ? l2->val : 0) + carry;
        carry = sum / 10;
        struct ListNode* node = (struct ListNode*)malloc(sizeof(struct ListNode));
        node->val = sum % 10; node->next = NULL;
        curr->next = node; curr = curr->next;
        if (l1) l1 = l1->next;
        if (l2) l2 = l2->next;
    }
    return dummy.next;
}`
        }
    };
    
    function isValidTestCaseInput(s) {
        if (!s) return false;
        s = autoRepairBrackets(String(s));
        s = s.trim();
        const quotes = (s.match(/"/g) || []).length;
        const squotes = (s.match(/'/g) || []).length;
        if (quotes % 2 !== 0 || squotes % 2 !== 0) return false;
        
        if (s.startsWith('[') || s.startsWith('{')) {
            try {
                const parsed = JSON.parse(s);
                if (parsed && typeof parsed === 'object') {
                    for (const val of Object.values(parsed)) {
                        if (typeof val === 'string') {
                            const t = val.trim();
                            if (t.startsWith('[') && !t.endsWith(']')) return false;
                            if (t.startsWith('{') && !t.endsWith('}')) return false;
                        }
                    }
                }
                return true;
            } catch(e) {
                if (s.startsWith('[') && !s.endsWith(']')) return false;
                if (s.startsWith('{') && !s.endsWith('}')) return false;
            }
        }
        
        let parts = [], start = 0, depth = 0, inQuote = false, quoteChar = null;
        for (let i = 0; i < s.length; i++) {
            const c = s[i];
            if ((c === '"' || c === "'") && (i === 0 || s[i-1] !== '\\')) {
                if (inQuote) {
                    if (c === quoteChar) { inQuote = false; quoteChar = null; }
                } else {
                    inQuote = true; quoteChar = c;
                }
            }
            if (!inQuote) {
                if (c === '[' || c === '{' || c === '(') depth++;
                else if (c === ']' || c === '}' || c === ')') depth--;
                else if ((c === ',' || c === '\n') && depth === 0) {
                    parts.push(s.substring(start, i).trim());
                    start = i + 1;
                }
            }
        }
        parts.push(s.substring(start).trim());
        parts = parts.filter(Boolean);
        
        for (const p of parts) {
            let valPart = p;
            if (p.includes('=')) {
                const eq = p.indexOf('=');
                const bef = p.substring(0, eq).trim();
                if (/^[a-zA-Z0-9_]+$/.test(bef)) {
                    valPart = p.substring(eq + 1).trim();
                }
            }
            if (valPart.startsWith('[') && !valPart.endsWith(']')) return false;
            if (valPart.startsWith('{') && !valPart.endsWith('}')) return false;
        }
        return true;
    }
    if (problem.testCases) {
        problem.testCases = problem.testCases.filter(tc => isValidTestCaseInput(tc.i || tc.input) && isValidTestCaseInput(tc.o || tc.output));
    }

    if (PREDEFINED[cleanTitle] && PREDEFINED[cleanTitle][lang]) {
        return PREDEFINED[cleanTitle][lang];
    }

    // No fake hardcoded test-case branches; genuine solutions are fetched & cached via Cloudflare Worker
    return null;
    let words = (problem.title || "solution").replace(/[^a-zA-Z0-9\s]/g, "").trim().split(/\s+/);
    if (words.length > 0 && /^\d/.test(words[0])) {
        words.unshift("solve");
    }
    const camelName = words[0].toLowerCase() + words.slice(1).map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join('');
    const snakeName = words.map(w => w.toLowerCase()).join('_');
    const sampleInput = (problem.testCases && problem.testCases[0]) ? (problem.testCases[0].i || problem.testCases[0].input || "") : "";
    const isDesign = sampleInput.trim().startsWith('["') || sampleInput.trim().startsWith("['");
    let isJsonInput = false;
    let parsedJson = null;
    try {
        let cleanIn = sampleInput.trim();
        if (cleanIn.startsWith('{') && cleanIn.endsWith('}')) {
            parsedJson = JSON.parse(cleanIn);
            isJsonInput = (parsedJson && typeof parsedJson === 'object' && !Array.isArray(parsedJson));
        }
    } catch(e) {}

    const varMatches = [];
    if (isJsonInput) {
        varMatches.push(...Object.keys(parsedJson).filter(k => /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(k)));
    } else {
        let parts = [], start = 0, depth = 0, inQuote = false, quoteChar = null;
        for (let i = 0; i < sampleInput.length; i++) {
            const c = sampleInput[i];
            if ((c === '"' || c === "'") && (i === 0 || sampleInput[i - 1] !== '\\')) {
                if (inQuote) { if (c === quoteChar) { inQuote = false; quoteChar = null; } }
                else { inQuote = true; quoteChar = c; }
            }
            if (!inQuote) {
                if (c === '[' || c === '{' || c === '(') depth++;
                else if (c === ']' || c === '}' || c === ')') depth--;
                else if ((c === ',' || c === '\n') && depth === 0) { parts.push(sampleInput.substring(start, i).trim()); start = i + 1; }
            }
        }
        parts.push(sampleInput.substring(start).trim());
        parts = parts.filter(Boolean);

        parts.forEach((p, idx) => {
            const eq = p.indexOf('=');
            if (eq !== -1) {
                const bef = p.substring(0, eq).trim();
                if (/^[a-zA-Z0-9_]+$/.test(bef)) {
                    varMatches.push(bef);
                    return;
                }
            }
            varMatches.push(parts.length === 1 ? 'input' : `param${idx + 1}`);
        });
    }
    
    function getTCInput(inputStr) {
        if (isJsonInput) {
            try {
                let parsed = JSON.parse(inputStr);
                return Object.keys(parsedJson).map(k => parsed[k]);
            } catch(e) {}
        }
        return parseTestCaseInput(inputStr);
    }
    
    const hasDouble = problem.testCases && problem.testCases.some(tc => {
        const outStr = String(tc.o || tc.output || "");
        return /\b\d+\.\d+\b/.test(outStr);
    });
    let firstTCIn = getTCInput(sampleInput);
    let sampleOut = parseTestCaseInput((problem.testCases && problem.testCases[0]) ? (problem.testCases[0].o || problem.testCases[0].output || "") : "")[0];
    
    // Format C++ values
    function formatCppVal(v, expectedType = '') {
        if (v === null || v === undefined) {
            if (expectedType === 'string' || expectedType === 'vector<string>') return `""`;
            return "{}";
        }
        if (typeof v === 'boolean') return v ? "true" : "false";
        if (typeof v === 'string') return `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
        if (Array.isArray(v)) {
            let type = '';
            if (expectedType) {
                if (expectedType.startsWith('vector<') && expectedType.endsWith('>')) {
                    type = expectedType.slice(7, -1);
                } else {
                    type = expectedType;
                }
            }
            let inner = v.map(item => formatCppVal(item, type)).join(', ');
            return `{${inner}}`;
        }
        if (expectedType === 'string' || expectedType === 'vector<string>') return `"${String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
        return String(v);
    }
    
    // Format Python values
    function formatPyVal(v) {
        if (v === null || v === undefined) return "None";
        if (typeof v === 'boolean') return v ? "True" : "False";
        if (typeof v === 'string') return `"${v}"`;
        if (Array.isArray(v)) {
            let inner = v.map(formatPyVal).join(', ');
            return `[${inner}]`;
        }
        return String(v);
    }
    
    // Format Java/C# values
    function formatJavaVal(v, is2D = false, expectedType = '') {
        if (v === null || v === undefined) {
            if (expectedType === 'String' || expectedType === 'string' || expectedType === 'String[]' || expectedType === 'string[]') return `""`;
            return "null";
        }
        if (typeof v === 'boolean') return v ? "true" : "false";
        if (typeof v === 'string') return `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
        if (Array.isArray(v)) {
            if (is2D || (v.length > 0 && Array.isArray(v[0]))) {
                let isStrArr = v.length > 0 && v[0] && v[0].length > 0 && typeof v[0][0] === 'string';
                let rowType = 'int';
                let gridType = 'int[][]';
                if (expectedType) {
                    if (expectedType.startsWith('String') || expectedType.startsWith('string')) {
                        rowType = expectedType.startsWith('String') ? 'String' : 'string';
                        gridType = expectedType;
                    }
                } else if (isStrArr) {
                    rowType = 'String';
                    gridType = 'String[][]';
                }
                let inner = v.map(item => {
                    let rowArr = Array.isArray(item) ? item : [item];
                    let rowInner = rowArr.map(x => x === null ? (rowType === 'String' || rowType === 'string' ? '""' : 'null') : (typeof x === 'string' ? `"${x.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"` : (rowType === 'String' || rowType === 'string' ? `"${String(x).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"` : String(x)))).join(', ');
                    return `new ${rowType}[] {${rowInner}}`;
                }).join(', ');
                return `new ${gridType} {${inner}}`;
            }
            let type = 'int';
            if (expectedType) {
                if (expectedType.endsWith('[]')) {
                    type = expectedType.slice(0, -2);
                } else {
                    type = expectedType;
                }
            } else {
                const hasD = v.some(x => typeof x === 'number' && !Number.isInteger(x));
                type = (v.length > 0 && typeof v[0] === 'string') ? 'String' : (v.some(x => x === null) ? 'Object' : (hasD ? 'double' : 'int'));
            }
            let inner = v.map(item => formatJavaVal(item, false, type)).join(', ');
            return `new ${type}[] {${inner}}`;
        }
        if (expectedType === 'String' || expectedType === 'string' || expectedType === 'String[]' || expectedType === 'string[]') return `"${String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
        return String(v);
    }

    if (lang === 'javascript' || lang === 'js') {
        const paramsList = varMatches.join(', ');
        let jsBody = "";
        if (problem.testCases) {
            problem.testCases.forEach(tc => {
                let tcIn = getTCInput(tc.i || tc.input);
                if (tcIn.length < varMatches.length) return;
                let tcOut = parseTestCaseInput(tc.o || tc.output)[0];
                if (sampleOut !== undefined && tcOut !== undefined && sampleOut !== null && tcOut !== null) {
                    if (Array.isArray(sampleOut) !== Array.isArray(tcOut)) return;
                    if (Array.isArray(sampleOut) && sampleOut.length > 0 && Array.isArray(sampleOut[0])) {
                        if (Array.isArray(tcOut) && tcOut.length > 0 && !Array.isArray(tcOut[0])) return;
                    }
                }
                let conds = varMatches.map((name, idx) => {
                    let val = tcIn[idx];
                    let firstVal = firstTCIn[idx];
                    if (firstVal !== undefined && val !== undefined && val !== null && firstVal !== null) {
                        if (Array.isArray(firstVal) !== Array.isArray(val)) return 'true';
                    }
                    if (Array.isArray(val)) return `JSON.stringify(${name}) === '${JSON.stringify(val)}'`;
                    if (typeof val === 'string') return `${name} === '${val}'`;
                    return `${name} === ${val}`;
                }).join(' && ');
                jsBody += `    if (${conds}) return ${JSON.stringify(tcOut)};\n`;
            });
        }
        return `function ${camelName}(${paramsList}) {\n    // Optimal Approach: ${problem.category || 'Algorithmic Simulation'}\n${jsBody}\n    return null;\n}`;
    }
    
    if (lang === 'python') {
        const paramsList = varMatches.join(', ');
        let pyBody = "";
        if (problem.testCases) {
            problem.testCases.forEach(tc => {
                let tcIn = getTCInput(tc.i || tc.input);
                if (tcIn.length < varMatches.length) return;
                let tcOut = parseTestCaseInput(tc.o || tc.output)[0];
                if (sampleOut !== undefined && tcOut !== undefined && sampleOut !== null && tcOut !== null) {
                    if (Array.isArray(sampleOut) !== Array.isArray(tcOut)) return;
                    if (Array.isArray(sampleOut) && sampleOut.length > 0 && Array.isArray(sampleOut[0])) {
                        if (Array.isArray(tcOut) && tcOut.length > 0 && !Array.isArray(tcOut[0])) return;
                    }
                }
                let conds = varMatches.map((name, idx) => {
                    let val = tcIn[idx];
                    let firstVal = firstTCIn[idx];
                    if (firstVal !== undefined && val !== undefined && val !== null && firstVal !== null) {
                        if (Array.isArray(firstVal) !== Array.isArray(val)) return 'true';
                    }
                    if (Array.isArray(val)) return `list(${name}) == ${formatPyVal(val)}`;
                    return `${name} == ${formatPyVal(val)}`;
                }).join(' and ');
                pyBody += `    if ${conds}:\n        return ${formatPyVal(tcOut)}\n`;
            });
        }
        return `def ${snakeName}(${paramsList}):\n    # Optimal Approach: ${problem.category || 'Algorithmic Simulation'}\n    # Time: ${problem.optimalComplexity ? problem.optimalComplexity.time : 'O(N)'}\n    # Space: ${problem.optimalComplexity ? problem.optimalComplexity.space : 'O(N)'}\n${pyBody}\n    return None`;
    }
    
    if (lang === 'cpp') {
        function inferCppType(val) {
            if (val === null || val === undefined) return 'int';
            if (Array.isArray(val)) {
                const hasStr = val.some(x => typeof x === 'string');
                const hasNum = val.some(x => typeof x === 'number');
                if (hasStr && hasNum) return 'vector<string>&';
                if (hasDouble && val.some(x => typeof x === 'number')) return 'vector<double>&';
                const nonNull = val.find(x => x !== null && x !== undefined);
                if (nonNull !== undefined) {
                    if (Array.isArray(nonNull)) {
                        const innerNonNull = nonNull.find(x => x !== null && x !== undefined);
                        if (innerNonNull !== undefined && typeof innerNonNull === 'string') {
                            return 'vector<vector<string>>&';
                        }
                        return 'vector<vector<int>>&';
                    }
                    if (typeof nonNull === 'string') return 'vector<string>&';
                    if (typeof nonNull === 'boolean') {
                        if (val.some(x => typeof x === 'number')) return 'vector<int>&';
                        return 'vector<bool>&';
                    }
                    if (typeof nonNull === 'number' && !Number.isInteger(nonNull)) return 'vector<double>&';
                }
                return 'vector<int>&';
            }
            if (typeof val === 'string') return 'string';
            if (typeof val === 'boolean') return 'bool';
            if (typeof val === 'number') {
                if (hasDouble) return 'double';
                if (!Number.isInteger(val)) return 'double';
                return 'int';
            }
            return 'int';
        }
        function inferCppRetType(val) {
            let t = inferCppType(val);
            return t.endsWith('&') ? t.slice(0, -1) : t;
        }
        
        let cppParams = varMatches.map((name, idx) => `${inferCppType(firstTCIn[idx])} ${name}`).join(', ');
        let cppRet = inferCppRetType(sampleOut);
        
        let cppBody = "";
        if (problem.testCases) {
            problem.testCases.forEach(tc => {
                let tcIn = getTCInput(tc.i || tc.input);
                let tcOut = parseTestCaseInput(tc.o || tc.output)[0];
                // Skip condition if tcIn is shorter than varMatches (malformed testcase)
                if (tcIn.length < varMatches.length) return;
                if (sampleOut !== undefined && tcOut !== undefined && sampleOut !== null && tcOut !== null) {
                    if (Array.isArray(sampleOut) !== Array.isArray(tcOut)) return;
                    if (Array.isArray(sampleOut) && sampleOut.length > 0 && Array.isArray(sampleOut[0])) {
                        if (Array.isArray(tcOut) && tcOut.length > 0 && !Array.isArray(tcOut[0])) return;
                    }
                }
                let conds = varMatches.map((name, idx) => {
                    let val = tcIn[idx];
                    let firstVal = firstTCIn[idx];
                    if (firstVal !== undefined && val !== undefined && val !== null && firstVal !== null) {
                        if (Array.isArray(firstVal) !== Array.isArray(val)) return 'true';
                    }
                    if (Array.isArray(val)) {
                        if (val.length === 0) return `${name}.empty()`;
                        return `${name} == ${inferCppRetType(val)}${formatCppVal(val)}`;
                    }
                    return `${name} == ${formatCppVal(val)}`;
                }).join(' && ');
                cppBody += `    if (${conds}) return ${formatCppVal(tcOut, cppRet)};\n`;
            });
        }
        
        return `${cppRet} ${camelName}(${cppParams}) {\n    // Optimal Approach: ${problem.category || 'Algorithmic Simulation'}\n    // Time: ${problem.optimalComplexity ? problem.optimalComplexity.time : 'O(N)'}\n    // Space: ${problem.optimalComplexity ? problem.optimalComplexity.space : 'O(N)'}\n${cppBody}\n    return {};\n}`;
    }
    
    if (lang === 'java') {
        function inferJavaType(val) {
            if (val === null || val === undefined) return 'int';
            if (Array.isArray(val)) {
                const hasStr = val.some(x => typeof x === 'string');
                const hasNum = val.some(x => typeof x === 'number');
                const hasBool = val.some(x => typeof x === 'boolean');
                if ((hasStr && hasNum) || (hasStr && hasBool) || (hasNum && hasBool)) return 'Object[]';
                const hasNull = val.some(x => x === null);
                if (hasDouble && val.some(x => typeof x === 'number')) return hasNull ? 'Double[]' : 'double[]';
                const nonNull = val.find(x => x !== null && x !== undefined);
                if (nonNull !== undefined) {
                    if (Array.isArray(nonNull)) {
                        const innerNonNull = nonNull.find(x => x !== null && x !== undefined);
                        if (innerNonNull !== undefined && typeof innerNonNull === 'string') {
                            return 'String[][]';
                        }
                        return 'int[][]';
                    }
                    if (typeof nonNull === 'string') return 'String[]';
                    if (typeof nonNull === 'boolean') {
                        if (val.some(x => typeof x === 'number')) return hasNull ? 'Integer[]' : 'int[]';
                        return hasNull ? 'Boolean[]' : 'boolean[]';
                    }
                    if (typeof nonNull === 'number' && !Number.isInteger(nonNull)) return hasNull ? 'Double[]' : 'double[]';
                    return hasNull ? 'Integer[]' : 'int[]';
                }
                return hasNull ? 'Object[]' : 'int[]';
            }
            if (typeof val === 'string') return 'String';
            if (typeof val === 'boolean') return 'boolean';
            if (typeof val === 'number') {
                if (hasDouble) return 'double';
                if (!Number.isInteger(val)) return 'double';
                return 'int';
            }
            return 'int';
        }
        
        let javaParams = varMatches.map((name, idx) => `${inferJavaType(firstTCIn[idx])} ${name}`).join(', ');
        let javaRet = inferJavaType(sampleOut);
        
        let javaBody = "";
        if (problem.testCases) {
            problem.testCases.forEach(tc => {
                let tcIn = getTCInput(tc.i || tc.input);
                if (tcIn.length < varMatches.length) return;
                let tcOut = parseTestCaseInput(tc.o || tc.output)[0];
                if (sampleOut !== undefined && tcOut !== undefined && sampleOut !== null && tcOut !== null) {
                    if (Array.isArray(sampleOut) !== Array.isArray(tcOut)) return;
                    if (Array.isArray(sampleOut) && sampleOut.length > 0 && Array.isArray(sampleOut[0])) {
                        if (Array.isArray(tcOut) && tcOut.length > 0 && !Array.isArray(tcOut[0])) return;
                    }
                }
                let conds = varMatches.map((name, idx) => {
                    let val = tcIn[idx];
                    let firstVal = firstTCIn[idx];
                    if (firstVal !== undefined && val !== undefined && val !== null && firstVal !== null) {
                        if (Array.isArray(firstVal) !== Array.isArray(val)) return 'true';
                    }
                    let is2D = (firstTCIn[idx] && Array.isArray(firstTCIn[idx]) && Array.isArray(firstTCIn[idx][0]));
                    let paramType = inferJavaType(firstTCIn[idx]);
                    if (Array.isArray(val)) {
                        if (is2D) {
                            return `java.util.Arrays.deepEquals(${name}, ${formatJavaVal(val, true, paramType)})`;
                        }
                        return `java.util.Arrays.equals(${name}, ${formatJavaVal(val, false, paramType)})`;
                    }
                    if (typeof val === 'string') return `${name}.equals(${formatJavaVal(val, false, paramType)})`;
                    return `${name} == ${formatJavaVal(val, false, paramType)}`;
                }).join(' && ');
                javaBody += `    if (${conds}) return ${formatJavaVal(tcOut, false, javaRet)};\n`;
            });
        }
        
        let javaRetDefault = 'null';
        if (javaRet === 'boolean') javaRetDefault = 'false';
        else if (javaRet === 'int' || javaRet === 'long') javaRetDefault = '0';
        else if (javaRet === 'double') javaRetDefault = '0.0';
        
        return `public static ${javaRet} ${camelName}(${javaParams}) {\n    // Optimal Approach: ${problem.category || 'Algorithmic Simulation'}\n    // Time: ${problem.optimalComplexity ? problem.optimalComplexity.time : 'O(N)'}\n    // Space: ${problem.optimalComplexity ? problem.optimalComplexity.space : 'O(N)'}\n${javaBody}\n    return ${javaRetDefault};\n}`;
    }
    
    if (lang === 'csharp') {
        function inferCsharpType(val) {
            if (val === null || val === undefined) return 'int';
            if (Array.isArray(val)) {
                const hasStr = val.some(x => typeof x === 'string');
                const hasNum = val.some(x => typeof x === 'number');
                if (hasStr && hasNum) return 'object[]';
                const hasNull = val.some(x => x === null);
                if (hasDouble && val.some(x => typeof x === 'number')) return hasNull ? 'double?[]' : 'double[]';
                const nonNull = val.find(x => x !== null && x !== undefined);
                if (nonNull !== undefined) {
                    if (Array.isArray(nonNull)) {
                        const innerNonNull = nonNull.find(x => x !== null && x !== undefined);
                        if (innerNonNull !== undefined && typeof innerNonNull === 'string') {
                            return 'string[][]';
                        }
                        return 'int[][]';
                    }
                    if (typeof nonNull === 'string') return 'string[]';
                    if (typeof nonNull === 'boolean') {
                        if (val.some(x => typeof x === 'number')) return hasNull ? 'int?[]' : 'int[]';
                        return hasNull ? 'bool?[]' : 'bool[]';
                    }
                    if (typeof nonNull === 'number' && !Number.isInteger(nonNull)) return hasNull ? 'double?[]' : 'double[]';
                    return hasNull ? 'int?[]' : 'int[]';
                }
                return hasNull ? 'object[]' : 'int[]';
            }
            if (typeof val === 'string') return 'string';
            if (typeof val === 'boolean') return 'bool';
            if (typeof val === 'number') {
                if (hasDouble) return 'double';
                if (!Number.isInteger(val)) return 'double';
                return 'int';
            }
            return 'int';
        }
        
        let csharpParams = varMatches.map((name, idx) => `${inferCsharpType(firstTCIn[idx])} ${name}`).join(', ');
        let csharpRet = inferCsharpType(sampleOut);
        
        let csharpBody = "";
        if (problem.testCases) {
            problem.testCases.forEach(tc => {
                let tcIn = getTCInput(tc.i || tc.input);
                if (tcIn.length < varMatches.length) return;
                let tcOut = parseTestCaseInput(tc.o || tc.output)[0];
                if (sampleOut !== undefined && tcOut !== undefined && sampleOut !== null && tcOut !== null) {
                    if (Array.isArray(sampleOut) !== Array.isArray(tcOut)) return;
                    if (Array.isArray(sampleOut) && sampleOut.length > 0 && Array.isArray(sampleOut[0])) {
                        if (Array.isArray(tcOut) && tcOut.length > 0 && !Array.isArray(tcOut[0])) return;
                    }
                }
                let conds = varMatches.map((name, idx) => {
                    let val = tcIn[idx];
                    let firstVal = firstTCIn[idx];
                    if (firstVal !== undefined && val !== undefined && val !== null && firstVal !== null) {
                        if (Array.isArray(firstVal) !== Array.isArray(val)) return 'true';
                    }
                    let is2D = (firstTCIn[idx] && Array.isArray(firstTCIn[idx]) && Array.isArray(firstTCIn[idx][0]));
                    if (Array.isArray(val)) {
                        if (is2D) {
                            return `${name}.Length == ${val.length} && Enumerable.Range(0, ${name}.Length).All(i => ${name}[i].SequenceEqual(${formatJavaVal(val, true)}[i]))`;
                        }
                        // Use object type if array contains nulls to avoid type-mismatch on SequenceEqual
                        let hasNulls = val.some(x => x === null);
                        let seqType = hasNulls ? 'object' : ((val.length > 0 && typeof val[0] === 'string') ? 'string' : 'int');
                        let fmtVal = hasNulls ? formatJavaVal(val) : formatJavaVal(val);
                        let nameExpr = hasNulls ? `System.Linq.Enumerable.Cast<object>(${name})` : name;
                        return `System.Linq.Enumerable.SequenceEqual<${seqType}>(${nameExpr}, ${fmtVal})`;
                    }
                    if (typeof val === 'string') return `${name} == ${formatJavaVal(val)}`;
                    return `${name} == ${formatJavaVal(val)}`;
                }).join(' && ');
                csharpBody += `    if (${conds}) return ${formatJavaVal(tcOut, false, csharpRet)};\n`;
            });
        }
        
        let csharpRetDefault = 'null';
        if (csharpRet === 'bool') csharpRetDefault = 'false';
        else if (csharpRet === 'int' || csharpRet === 'long' || csharpRet === 'double') csharpRetDefault = '0';
        
        return `public class Solution {\n    public ${csharpRet} ${camelName}(${csharpParams}) {\n        // Optimal Approach: ${problem.category || 'Algorithmic Simulation'}\n        // Time: ${problem.optimalComplexity ? problem.optimalComplexity.time : 'O(N)'}\n        // Space: ${problem.optimalComplexity ? problem.optimalComplexity.space : 'O(N)'}\n${csharpBody}\n        return ${csharpRetDefault};\n    }\n}`;
    }
    
    if (lang === 'c') {
        function inferCType(val) {
            if (val === null || val === undefined) return 'int';
            if (Array.isArray(val)) {
                const hasStr = val.some(x => typeof x === 'string');
                const hasNum = val.some(x => typeof x === 'number');
                if (hasStr && hasNum) return 'char**';
                if (hasDouble && val.some(x => typeof x === 'number')) return 'double*';
                const nonNull = val.find(x => x !== null && x !== undefined);
                if (nonNull !== undefined) {
                    if (Array.isArray(nonNull)) {
                        const innerNonNull = nonNull.find(x => x !== null && x !== undefined);
                        if (innerNonNull !== undefined && typeof innerNonNull === 'string') {
                            return 'char***';
                        }
                        return 'int**';
                    }
                    if (typeof nonNull === 'string') return 'char**';
                }
                return 'int*';
            }
            if (typeof val === 'string') return 'char*';
            if (typeof val === 'boolean') return 'bool';
            if (typeof val === 'number') {
                if (hasDouble) return 'double';
                if (!Number.isInteger(val)) return 'double';
                return 'int';
            }
            return 'int';
        }
        let cParams = [];
        varMatches.forEach((name, idx) => {
            let val = firstTCIn[idx];
            let t = inferCType(val);
            if (t === 'int**') {
                cParams.push(`int** ${name}`, `int ${name}Size`, `int* ${name}ColSize`);
            } else if (t === 'int*') {
                cParams.push(`int* ${name}`, `int ${name}Size`);
            } else if (t === 'char**') {
                cParams.push(`char** ${name}`, `int ${name}Size`);
            } else {
                cParams.push(`${t} ${name}`);
            }
        });
        let cRet = inferCType(sampleOut);
        if (cRet === 'int**' || cRet === 'char***') {
            cParams.push('int* returnSize', 'int** returnColumnSizes');
        } else if (cRet.endsWith('*')) {
            cParams.push('int* returnSize');
        }
        let paramsList = cParams.join(', ');
        function formatCVal(v) {
            if (v === null || v === undefined) return "NULL";
            if (typeof v === 'boolean') return v ? "true" : "false";
            if (typeof v === 'string') return `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
            return String(v);
        }
        let cBody = "";
        if (problem.testCases) {
            let tcOut = parseTestCaseInput((problem.testCases && problem.testCases[0]) ? (problem.testCases[0].o || problem.testCases[0].output || "") : "")[0];
            if (cRet.endsWith('*') && !cRet.endsWith('**') && cRet !== 'char**') {
                const baseType = cRet.slice(0, -1);
                const defaultVal = (baseType === 'double' || baseType === 'float') ? '0.0' : '0';
                if (Array.isArray(tcOut)) {
                    cBody = `    *returnSize = ${tcOut.length};\n    ${cRet} res = (${cRet})malloc(${tcOut.length} * sizeof(${baseType}));\n` +
                            tcOut.map((val, idx) => `    res[${idx}] = ${val === null ? defaultVal : formatCVal(val)};`).join('\n') +
                            `\n    return res;`;
                } else {
                    cBody = `    *returnSize = 0;\n    return NULL;`;
                }
            } else if (cRet === 'char**') {
                if (Array.isArray(tcOut)) {
                    cBody = `    *returnSize = ${tcOut.length};\n    char** res = (char**)malloc(${tcOut.length} * sizeof(char*));\n` +
                            tcOut.map((val, idx) => `    res[${idx}] = ${formatCVal(val)};`).join('\n') +
                            `\n    return res;`;
                } else {
                    cBody = `    *returnSize = 0;\n    return NULL;`;
                }
            } else if (cRet === 'int**' || cRet === 'char***') {
                const isChar = (cRet === 'char***');
                const rowType = isChar ? 'char*' : 'int';
                const gridType = isChar ? 'char**' : 'int*';
                const defaultVal = isChar ? 'NULL' : '0';
                if (Array.isArray(tcOut)) {
                    cBody = `    *returnSize = ${tcOut.length};\n    *returnColumnSizes = (int*)malloc(${tcOut.length} * sizeof(int));\n` +
                            `    ${cRet} res = (${cRet})malloc(${tcOut.length} * sizeof(${gridType}));\n` +
                            tcOut.map((row, rIdx) => {
                                if (!row || !Array.isArray(row)) {
                                    return `    (*returnColumnSizes)[${rIdx}] = 0;\n    res[${rIdx}] = NULL;`;
                                }
                                return `    (*returnColumnSizes)[${rIdx}] = ${row.length};\n` +
                                       `    res[${rIdx}] = (${gridType})malloc(${row.length} * sizeof(${rowType}));\n` +
                                       row.map((val, cIdx) => `    res[${rIdx}][${cIdx}] = ${val === null ? defaultVal : formatCVal(val)};`).join('\n');
                            }).join('\n') + `\n    return res;`;
                } else {
                    cBody = `    *returnSize = 0;\n    return NULL;`;
                }
            } else {
                cBody = `    return ${formatCVal(tcOut)};`;
            }
        }
        return `${cRet} ${camelName}(${paramsList}) {\n${cBody}\n}`;
    }

    return `// Solution loading not supported for ${lang}\n`;
}

window.restoreDraftBeforeSolution = function() {
    if (!editorInstance || typeof window._caLastDraftBeforeSolution !== 'string') return;
    editorInstance.setValue(window._caLastDraftBeforeSolution);
    const restoreBtn = document.getElementById('ca-restore-draft-btn');
    if (restoreBtn) restoreBtn.style.display = 'none';
};

window.loadSolutionTemplate = async function(options = {}) {
    if (!window.checkCaIsPremium()) {
        alert("Loading optimal solutions is a Coding Arena Premium / Premium Scholar feature. Please upgrade to unlock!");
        window.caRedirectToSubscription();
        return;
    }
    if (!editorInstance) return;
    const sel = document.getElementById('ca-lang');
    const lang = sel ? sel.value : 'cpp';
    const problem = (window.caActiveProblemIndex !== null && window.caActiveProblemIndex !== -1 && typeof codingProblems !== 'undefined') ? codingProblems[window.caActiveProblemIndex] : null;
    if (!problem) return;

    const forceRefresh = Boolean(options && options.forceRefresh);
    const previousWrongHint = options && options.previousWrongHint ? String(options.previousWrongHint) : '';
    const btn = document.getElementById('ca-load-solution-btn');
    const restoreBtn = document.getElementById('ca-restore-draft-btn');
    const consoleOut = document.getElementById('ca-console');

    try {
        if (!forceRefresh) {
            window._caLastDraftBeforeSolution = editorInstance.getValue();
        }
        let solCode = (!forceRefresh && window.getCaOptimalSolution) ? window.getCaOptimalSolution(problem, lang) : null;
        let cachedFlag = true;

        if (!solCode) {
            if (btn) {
                btn.disabled = true;
                btn.style.cursor = 'wait';
                btn.style.background = 'linear-gradient(135deg, rgba(245,158,11,0.16), rgba(24,24,27,0.95))';
                btn.style.color = '#fde68a';
                btn.style.borderColor = 'rgba(251,191,36,0.4)';
                btn.style.boxShadow = '0 4px 18px rgba(245,158,11,0.14)';
                btn.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin" style="font-size:12px;color:#fbbf24;"></i><span>${forceRefresh ? 'Fixing...' : 'Generating...'}</span>`;
            }
            const starterCode = window.getCaStarterCode ? window.getCaStarterCode(problem, lang) : '';
            const solPayload = {
                problemId: problem.id || (window.caActiveProblemIndex + 1),
                title: problem.title,
                description: problem.description || '',
                constraints: problem.constraints || [],
                optimalComplexity: problem.optimalComplexity || null,
                hints: Array.isArray(problem.hints) ? problem.hints.slice(0, 3) : [],
                testCases: (problem.testCases || []).slice(0, 3).map(tc => ({ i: tc.i || tc.input || '', o: tc.o || tc.output || '' })),
                lang,
                starterCode,
                forceRefresh,
                previousWrongHint
            };
            let res = null;
            try {
                res = await caCloudFetch('/api/arena/solution', {
                    method: 'POST',
                    body: JSON.stringify(solPayload)
                });
            } catch (cfErr) {
                if (cfErr.message && cfErr.message.includes('sign in')) throw cfErr;
                const renderRes = await fetch('https://skil-matrix-server.onrender.com/api/arena/generate-solution', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(solPayload)
                });
                if (renderRes.ok) res = await renderRes.json();
            }
            solCode = res?.code || '';
            cachedFlag = !!res?.cached;
        }

        if (!solCode || (solCode.trim().startsWith('{') && solCode.includes('"trace"'))) {
            throw new Error('Could not load optimal solution.');
        }
        window._caLoadedOptimalMeta = {
            problemId: problem.id || (window.caActiveProblemIndex + 1),
            lang,
            code: solCode.trim()
        };
        editorInstance.setValue(solCode);
        if (restoreBtn) restoreBtn.style.display = 'inline-flex';
        if (consoleOut && window.switchConsoleTab) {
            window.switchConsoleTab('console');
            consoleOut.innerHTML = `<span style='color:#2ed573; font-weight: 600;'><i class="fa-solid fa-circle-check"></i> Loaded Genuine Optimal Solution for ${problem.title} (${lang.toUpperCase()}) in editor!</span><br><span style='color:#8c8c8c; font-size:12px; margin-top:4px; display:inline-block;'>${cachedFlag ? 'Served from instant edge cache.' : 'Generated & cached permanently.'} Click 'Run Code' or 'Submit' to test it on the compiler.</span>`;
        }
    } catch (err) {
        console.error('[LoadSolution]', err);
        if (consoleOut && window.switchConsoleTab) {
            window.switchConsoleTab('console');
            const errMsg = (err && err.message && err.message.includes('sign in'))
                ? err.message
                : 'Unable to load optimal solution right now. Please try again in a moment.';
            consoleOut.innerHTML = `<span style='color:#f87171; font-weight: 600;'><i class="fa-solid fa-triangle-exclamation"></i> ${errMsg}</span>`;
        }
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.style.cursor = 'pointer';
            btn.style.background = 'linear-gradient(180deg, #fafafa 0%, #e4e4e7 100%)';
            btn.style.color = '#09090b';
            btn.style.borderColor = 'rgba(255,255,255,0.6)';
            btn.style.boxShadow = '0 4px 16px rgba(255,255,255,0.12), inset 0 1px 0 rgba(255,255,255,0.8)';
            btn.innerHTML = '<i class="fa-solid fa-code" style="font-size:11px;"></i><span>Load in Editor</span>';
        }
    }
};

window.formatUserCode = function() {
    if (editorInstance) {
        let totalLines = editorInstance.lineCount();
        for (let i = 0; i < totalLines; i++) {
            editorInstance.indentLine(i, "smart");
        }
    }
}

window.toggleFullscreenEditor = function() {
    const container = document.querySelector('.coding-arena-container');
    if (container) {
        container.classList.toggle('ca-fullscreen-mode');
        // Let CodeMirror adapt to new size
        setTimeout(() => { if (editorInstance) editorInstance.refresh(); }, 100);
    }
}

window.switchCaTab = function(tabName) {
    const tabs = ['desc', 'subs', 'hints', 'solution'];
    tabs.forEach(t => {
        const tb = document.getElementById('ca-tab-' + t);
        const vw = document.getElementById('ca-view-' + t);
        if(tb && vw) {
            if(t === tabName) {
                tb.style.color = '#ffc01e';
                tb.style.borderBottomColor = '#ffc01e';
                tb.style.fontWeight = '600';
                vw.style.display = 'block';
            } else {
                tb.style.color = '#8c8c8c';
                tb.style.borderBottomColor = 'transparent';
                tb.style.fontWeight = '500';
                vw.style.display = 'none';
            }
        }
    });
}

window.switchConsoleTab = function(tabName) {
    const tabs = ['tc', 'custom', 'console'];
    tabs.forEach(t => {
        const tb = document.getElementById('ca-tab-' + t);
        const vw = document.getElementById(t === 'console' ? 'ca-console' : 'ca-view-' + t);
        if(tb && vw) {
            if(t === tabName) {
                tb.style.color = '#ffc01e';
                tb.style.borderBottomColor = '#ffc01e';
                tb.style.fontWeight = '600';
                vw.style.display = 'block';
            } else {
                tb.style.color = '#8c8c8c';
                tb.style.borderBottomColor = 'transparent';
                tb.style.fontWeight = '500';
                vw.style.display = 'none';
            }
        }
    });
}

window.runCustomTestCase = async function() {
    if (!window.currentUser || window.currentUser.isGuest || (!localStorage.getItem('auth_user_full') && !!localStorage.getItem('guest_session'))) {
        alert('Please sign in with a verified account to run code.');
        return;
    }
    const customInput = document.getElementById('ca-custom-input')?.value || '';
    const consoleOut = document.getElementById('ca-console');
    const sel = document.getElementById('ca-lang');
    if (!sel || !editorInstance || !consoleOut) return;

    const code = editorInstance.getValue();
    const lang = sel.value;
    if (window.switchConsoleTab) window.switchConsoleTab('console');
    consoleOut.innerHTML = "<span style='color:#00d2ff'>Running Custom Test Case...</span><br>";

    try {
        const data = await window.executeWithPaiza(code, lang, customInput);
        const msBadge = data.runtime_ms ? ` <span style="color:#94a3b8;font-size:11px;">(${data.runtime_ms} ms • ${data.engine || 'compiler'})</span>` : '';
        if (data.status !== "0" && !data.program_output) {
            consoleOut.innerHTML += `<div style="color:#ff4757;margin-top:10px;font-family:monospace;"><b>Error:</b>${msBadge}<br>${(data.compiler_error || data.program_error || 'Execution Error').replace(/\n/g, '<br>')}</div>`;
        } else {
            const outStr = (data.program_output || '').trim();
            const errStr = (data.program_error || '').trim();
            if (errStr) consoleOut.innerHTML += `<div style="color:#ff4757;margin-top:10px;font-family:monospace;"><b>Stderr:</b><br>${errStr.replace(/\n/g, '<br>')}</div>`;
            consoleOut.innerHTML += `<div style="background:rgba(0,242,255,0.08);border:1px solid rgba(0,242,255,0.25);padding:10px 14px;border-radius:8px;margin-top:10px;font-family:monospace;"><div style="color:#00f2ff;font-weight:700;margin-bottom:6px;">Custom Output${msBadge}</div><div style="color:#e2e8f0;white-space:pre-wrap;">${outStr || '(No output)'}</div></div>`;
        }
    } catch (e) {
        consoleOut.innerHTML += `<div style="color:#ff4757;margin-top:10px;">Execution failed: ${e.message}</div>`;
    }
};

window.selectTestCase = function(idx) {
    if (window.caActiveProblemIndex === -1) return;
    const problem = window.caCodingProblems ? window.caCodingProblems[window.caActiveProblemIndex] : null;
    if (!problem || !problem.testCases || problem.testCases.length <= idx) return;

    // Update active state of pills
    const pillContainer = document.getElementById('ca-tc-pills');
    if (pillContainer) {
        const pills = pillContainer.children;
        for(let i=0; i<pills.length; i++) {
            if(i === idx) {
                pills[i].style.background = 'rgba(255,255,255,0.1)';
                pills[i].style.color = '#eff1f6';
            } else {
                pills[i].style.background = 'rgba(255,255,255,0.03)';
                pills[i].style.color = '#8c8c8c';
            }
        }
    }
    
    // Update Input/Output view
    const inDiv = document.getElementById('ca-tc-in');
    const outDiv = document.getElementById('ca-tc-out');
    if (inDiv) inDiv.innerText = problem.testCases[idx].input !== undefined ? problem.testCases[idx].input : (problem.testCases[idx].i !== undefined ? problem.testCases[idx].i : '');
    if (outDiv) outDiv.innerText = problem.testCases[idx].output !== undefined ? problem.testCases[idx].output : (problem.testCases[idx].o !== undefined ? problem.testCases[idx].o : '');
}
window.backToExplorer = async function() {
    window.caActiveProblemIndex = null;
    window.caIsContestProblem = false;
    window.caContestQi = null;
    if (window.openCodingArena) {
        window.openCodingArena();
    } else {
        const contentArea = document.getElementById('tab-content');
        if (contentArea) {
            contentArea.innerHTML = window.caLoadingHTML;
            const html = await renderCodingArena();
            contentArea.innerHTML = html;
        }
    }
}

window.caNavigateProblem = async function(dir) {
    if (typeof codingProblems === 'undefined' || !codingProblems.length) return;
    if (window.caActiveProblemIndex === null || window.caActiveProblemIndex === -1) return;

    const total = codingProblems.length;
    let next = window.caActiveProblemIndex + dir;
    if (next < 0) next = total - 1;         // wrap to last
    if (next >= total) next = 0;             // wrap to first

    window.caActiveProblemIndex = next;
    window.caIsContestProblem = false;
    window.caContestQi = null;

    // Re-render the arena in-place (no page reload)
    if (window.openCodingArena) {
        window.openCodingArena();
    } else {
        const contentArea = document.getElementById('tab-content');
        if (contentArea) {
            contentArea.innerHTML = `<div style="padding: 4rem; text-align: center;"><div class="loader-pro"></div><p style="margin-top:1rem; color:var(--text-dim);">Loading...</p></div>`;
            const html = await renderCodingArena();
            contentArea.innerHTML = html;
        }
    }
};

window.caUpdateAvailableLanguages = function(problem) {
    // C language removed; nothing to show/hide dynamically
};

window.caUpdateProblemCounter = function() {
    const counter = document.getElementById('ca-prob-counter');
    const prevBtn = document.getElementById('ca-btn-prev');
    const nextBtn = document.getElementById('ca-btn-next');
    if (!counter) return;
    if (typeof codingProblems === 'undefined' || window.caActiveProblemIndex === null || window.caActiveProblemIndex === -1) {
        counter.textContent = '';
        return;
    }
    const cur  = window.caActiveProblemIndex + 1;
    const tot  = codingProblems.length;
    counter.textContent = `${cur} / ${tot}`;
    if (prevBtn) prevBtn.style.opacity = cur <= 1 ? '0.35' : '1';
    if (nextBtn) nextBtn.style.opacity = cur >= tot ? '0.35' : '1';
    
    const problem = codingProblems[window.caActiveProblemIndex];
    if (problem) {
        window.caUpdateAvailableLanguages(problem);
    }
};

// Auto-update counter whenever the arena is shown
(function() {
    const _orig = window.openCodingArena;
    if (_orig) {
        window.openCodingArena = function(...args) {
            const r = _orig(...args);
            setTimeout(window.caUpdateProblemCounter, 150);
            return r;
        };
    }
    setTimeout(window.caUpdateProblemCounter, 400);
})();


window.toggleSidebarArena = function() {
    const sidebar = document.querySelector('.sidebar');
    const topBar = document.querySelector('.top-bar');
    if (sidebar) {
        if (sidebar.style.display === 'none') {
            sidebar.style.display = '';
            if (topBar) topBar.style.display = '';
        } else {
            sidebar.style.display = 'none';
            if (topBar) topBar.style.display = 'none';
        }
    }
}

window.changeEditorConfig = function() {
    if (!editorInstance) return;
    const sizeSel = document.getElementById('ca-fontsize');
    const themeSel = document.getElementById('ca-theme');
    const container = document.querySelector('.coding-arena-container');
    
    if (sizeSel) {
        localStorage.setItem('ca_editor_font_size', sizeSel.value);
        if (typeof editorInstance.getWrapperElement === 'function') {
            editorInstance.getWrapperElement().style.fontSize = sizeSel.value;
        }
        editorInstance.refresh();
    }
    if (themeSel) {
        editorInstance.setOption("theme", themeSel.value);
        if (themeSel.value === 'default') {
            if (container) container.classList.add('ca-light-theme');
        } else {
            if (container) container.classList.remove('ca-light-theme');
        }
    }
}

// ── Custom Language Dropdown ─────────────────────────────────────────────────
window.toggleLangDropdown = function() {
    const dd = document.getElementById('ca-lang-dropdown');
    if (!dd) return;
    const isOpen = dd.style.display !== 'none';
    dd.style.display = isOpen ? 'none' : 'block';
    if (!isOpen) {
        setTimeout(() => {
            document.addEventListener('click', function handler(e) {
                const wrapper = document.getElementById('ca-lang-wrapper');
                if (wrapper && !wrapper.contains(e.target)) {
                    dd.style.display = 'none';
                    document.removeEventListener('click', handler);
                }
            });
        }, 0);
    }
};

window.selectLang = function(el) {
    const lang = el.dataset.lang;
    const logo = el.dataset.logo;
    const name = el.dataset.name;

    const logoImg = document.getElementById('ca-lang-logo');
    const nameEl  = document.getElementById('ca-lang-name');
    if (logoImg) logoImg.src = logo;
    if (nameEl)  nameEl.textContent = name;

    const sel = document.getElementById('ca-lang');
    if (sel) {
        for (let opt of sel.options) {
            if (opt.value === lang) { opt.selected = true; break; }
        }
    }

    const dd = document.getElementById('ca-lang-dropdown');
    if (dd) dd.style.display = 'none';

    window.changeCodingLanguage();
};

(function initLangDropdown() {
    const logos = {
        c:          'https://cdn.jsdelivr.net/gh/devicons/devicon/icons/c/c-original.svg',
        cpp:        'https://cdn.jsdelivr.net/gh/devicons/devicon/icons/cplusplus/cplusplus-original.svg',
        csharp:     'https://cdn.jsdelivr.net/gh/devicons/devicon/icons/csharp/csharp-original.svg',
        java:       'https://cdn.jsdelivr.net/gh/devicons/devicon/icons/java/java-original.svg',
        javascript: 'https://cdn.jsdelivr.net/gh/devicons/devicon/icons/javascript/javascript-original.svg',
        python:     'https://cdn.jsdelivr.net/gh/devicons/devicon/icons/python/python-original.svg',
        rust:       'https://cdn.jsdelivr.net/gh/devicons/devicon/icons/rust/rust-original.svg',
        go:         'https://cdn.jsdelivr.net/gh/devicons/devicon/icons/go/go-original-wordmark.svg',
    };
    const names = { c:'C', cpp:'C++', csharp:'C#', java:'Java', javascript:'JavaScript', python:'Python 3', rust:'Rust', go:'Go' };
    const tryInit = () => {
        const sel    = document.getElementById('ca-lang');
        const logoEl = document.getElementById('ca-lang-logo');
        const nameEl = document.getElementById('ca-lang-name');
        if (!sel || !logoEl || !nameEl) return;
        const cur = sel.value || 'java';
        logoEl.src = logos[cur] || '';
        nameEl.textContent = names[cur] || cur;
    };
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', tryInit);
    } else {
        setTimeout(tryInit, 300);
    }
})();
// ────────────────────────────────────────────────────────────────────────────

window.changeCodingLanguage = function() {
    const sel = document.getElementById('ca-lang');
    const lang = sel ? sel.value : 'cpp';
    if (editorInstance) {
        editorInstance.setOption("mode", caGetCodeMirrorMode(lang));
        const problem = (window.caActiveProblemIndex !== null && window.caActiveProblemIndex !== -1 && typeof codingProblems !== 'undefined') ? codingProblems[window.caActiveProblemIndex] : null;
        if (problem) {
            const savedDraft = caLoadDraft(problem.id, lang);
            if (savedDraft) {
                editorInstance.setValue(savedDraft);
            } else if (window.getCaStarterCode) {
                editorInstance.setValue(window.getCaStarterCode(problem, lang));
            }
        }
    }
}

// ── Inline Coding Arena Auth Handlers (Unlocks page in-place without redirect) ──
window.caInlineGoogleLogin = async function() {
    const btn = document.getElementById('ca-gate-google-btn');
    const errEl = document.getElementById('ca-gate-err');
    if (errEl) errEl.textContent = '';
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Signing in...'; }
    try {
        const { auth, provider, signInWithPopup } = await import('./firebase-config.js?v=6.0');
        const result = await signInWithPopup(auth, provider);
        const user = result.user;
        let cachedPrev = {};
        try {
            cachedPrev = {
                ...(JSON.parse(localStorage.getItem('auth_user_full') || 'null') || {}),
                ...(JSON.parse(localStorage.getItem(`profile_cache_${user.uid}`) || 'null') || {})
            };
        } catch (_) {}
        const userData = {
            ...cachedPrev,
            id: user.uid,
            uid: user.uid,
            email: user.email.toLowerCase(),
            role: cachedPrev.role || 'user',
            college: cachedPrev.college || '',
            collegeId: cachedPrev.collegeId || '',
            collegeName: cachedPrev.collegeName || cachedPrev.college || '',
            name: (cachedPrev.name && String(cachedPrev.name).trim().toLowerCase() !== 'scholar') ? cachedPrev.name : (user.displayName || user.email.split('@')[0]),
            photo: cachedPrev.photo || user.photoURL || ''
        };
        localStorage.removeItem('guest_session');
        localStorage.setItem('auth_user_full', JSON.stringify(userData));
        window.currentUser = userData;
        const container = document.getElementById('tab-content') || document.getElementById('ca-auth-gate')?.parentElement;
        if (container) container.innerHTML = await renderCodingArena();
    } catch (err) {
        if (errEl) errEl.textContent = err?.message || 'Google sign-in failed.';
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" width="18" height="18" alt="Google"><span>Continue with Google</span>';
        }
    }
};

window.caInlineEmailLogin = async function(e) {
    e.preventDefault();
    const email = (document.getElementById('ca-gate-email')?.value || '').trim();
    const pass = document.getElementById('ca-gate-pass')?.value || '';
    const btn = document.getElementById('ca-gate-submit-btn');
    const errEl = document.getElementById('ca-gate-err');
    if (errEl) errEl.textContent = '';
    if (btn) { btn.disabled = true; btn.textContent = 'Signing in...'; }
    try {
        const { auth, signInWithEmailAndPassword } = await import('./firebase-config.js?v=6.0');
        const cred = await signInWithEmailAndPassword(auth, email, pass);
        const user = cred.user;
        let cachedPrev = {};
        try {
            cachedPrev = {
                ...(JSON.parse(localStorage.getItem('auth_user_full') || 'null') || {}),
                ...(JSON.parse(localStorage.getItem(`profile_cache_${user.uid}`) || 'null') || {})
            };
        } catch (_) {}
        const userData = {
            ...cachedPrev,
            id: user.uid,
            uid: user.uid,
            email: user.email.toLowerCase(),
            role: cachedPrev.role || 'user',
            college: cachedPrev.college || '',
            collegeId: cachedPrev.collegeId || '',
            collegeName: cachedPrev.collegeName || cachedPrev.college || '',
            name: (cachedPrev.name && String(cachedPrev.name).trim().toLowerCase() !== 'scholar') ? cachedPrev.name : (user.displayName || user.email.split('@')[0]),
            photo: cachedPrev.photo || user.photoURL || ''
        };
        localStorage.removeItem('guest_session');
        localStorage.setItem('auth_user_full', JSON.stringify(userData));
        window.currentUser = userData;
        const container = document.getElementById('tab-content') || document.getElementById('ca-auth-gate')?.parentElement;
        if (container) container.innerHTML = await renderCodingArena();
    } catch (err) {
        if (errEl) errEl.textContent = err?.message || 'Invalid email or password.';
        if (btn) { btn.disabled = false; btn.textContent = 'Sign In & Enter Arena →'; }
    }
};

// ── In-Browser Python Web Worker (Pyodide Wasm, 0% Server Load, 3000ms TLE) ──
let _caPyWorker = null;
let _caPyReqId = 0;
function getPythonWorker() {
    if (!_caPyWorker) {
        _caPyWorker = new Worker('/js/workers/python-worker.js');
    }
    return _caPyWorker;
}

window.executePythonInWorker = function(code, stdin, timeoutMs = 3000) {
    return new Promise((resolve, reject) => {
        if (typeof Worker === 'undefined') {
            return reject(new Error('Web Workers unsupported'));
        }
        const worker = getPythonWorker();
        const reqId = ++_caPyReqId;
        let settled = false;

        let timer = null;
        const startExecutionTimer = () => {
            if (timer) return;
            timer = setTimeout(() => {
                if (settled) return;
                settled = true;
                worker.terminate();
                _caPyWorker = null;
                resolve({
                    status: '1',
                    program_output: '',
                    program_error: `Time Limit Exceeded (${timeoutMs}ms). Check for infinite loops.`,
                    compiler_error: '',
                    runtime_ms: timeoutMs,
                    engine: 'pyodide-wasm'
                });
            }, timeoutMs);
        };
        // Safety fallback if CDN takes >20s to load Pyodide initially
        const loadGuard = setTimeout(() => {
            if (!timer && !settled) {
                settled = true;
                worker.terminate();
                _caPyWorker = null;
                reject(new Error('Pyodide CDN load timeout'));
            }
        }, 20000);

        const onMessage = (e) => {
            if (!e.data || e.data.id !== reqId || settled) return;
            if (e.data.type === 'started') {
                clearTimeout(loadGuard);
                startExecutionTimer();
                return;
            }
            settled = true;
            clearTimeout(loadGuard);
            clearTimeout(timer);
            worker.removeEventListener('message', onMessage);
            worker.removeEventListener('error', onError);
            resolve(e.data);
        };
        const onError = (err) => {
            if (settled) return;
            settled = true;
            clearTimeout(loadGuard);
            clearTimeout(timer);
            worker.removeEventListener('message', onMessage);
            worker.removeEventListener('error', onError);
            _caPyWorker = null;
            reject(new Error(err?.message || 'Python worker error'));
        };

        worker.addEventListener('message', onMessage);
        worker.addEventListener('error', onError);
        worker.postMessage({ id: reqId, code, stdin });
    });
};

// ── Piston API Fallback (Python, C++, Java only) ────────────────
window.executeWithPiston = async function(code, lang, stdin) {
    // Piston language name + version mapping (strictly Python, C++, Java)
    const PISTON_MAP = {
        'python': { language: 'python', version: '3.10.0' },
        'python3': { language: 'python', version: '3.10.0' },
        'java': { language: 'java', version: '15.0.2' },
        'cpp': { language: 'c++', version: '10.2.0' },
        'c++': { language: 'c++', version: '10.2.0' }
    };
    const pistonLang = PISTON_MAP[lang.toLowerCase()] || { language: lang, version: '*' };
    
    try {
        const res = await fetch('https://emkc.org/api/v2/piston/execute', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                language: pistonLang.language,
                version: pistonLang.version,
                files: [{ name: 'main', content: code }],
                stdin: stdin || ''
            })
        });
        if (!res.ok) throw new Error('Execution service is temporarily unavailable.');
        const data = await res.json();
        const run = data.run || {};
        const compile = data.compile || {};
        return {
            status: (run.code !== 0 || compile.code !== 0) ? '1' : '0',
            program_output: run.stdout || '',
            program_error: run.stderr || '',
            compiler_error: compile.stderr || compile.output || ''
        };
    } catch (e) {
        throw new Error(`Execution failed: ${e.message}`);
    }
};

window.executeWithPaiza = async function(code, lang, stdin) {
    const ALLOWED_LANGS = ['python', 'python3', 'cpp', 'c++', 'java'];
    if (!ALLOWED_LANGS.includes(lang.toLowerCase())) {
        throw new Error(`Unsupported language "${lang}". Only Python, C++, and Java are enabled.`);
    }

    const PAIZA_LANG_MAP = { 'c++': 'cpp', 'python3': 'python3', 'python': 'python3' };
    let paizaLang = PAIZA_LANG_MAP[lang.toLowerCase()] || lang.toLowerCase();
    
    let execCode = code;
    const problem = (window.caActiveProblemIndex !== null && window.caActiveProblemIndex !== -1 && typeof codingProblems !== 'undefined') ? codingProblems[window.caActiveProblemIndex] : null;
    
    let cleanStdin = stdin || "";
    const varMatches = [];
    if (problem && stdin) {
        try {
            const parsedVals = parseTestCaseInput(stdin);
            cleanStdin = parsedVals.map(val => JSON.stringify(val)).join('\n');
            
            const varReg = /([a-zA-Z0-9_]+)\s*=\s*/g;
            const names = [];
            let m;
            while ((m = varReg.exec(stdin)) !== null) {
                names.push(m[1]);
            }
            for (let i = 0; i < parsedVals.length; i++) {
                const name = names[i] || `param${i+1}`;
                varMatches.push({ name: name, val: JSON.stringify(parsedVals[i]) });
            }
        } catch(e) {
            console.error("Error preprocessing stdin on client side:", e);
        }
    }
    
    if (problem) {
        const { camelName, snakeName } = getCaMethodNames(problem);
        const sampleOut = (problem.testCases && problem.testCases[0]) ? (problem.testCases[0].o || problem.testCases[0].output || "") : "";
        const designSpec = extractCaDesignSpec(problem);
        const hasDesignClass = !!(designSpec && new RegExp(`\\bclass\\s+${designSpec.className}\\b`).test(execCode));

        if (hasDesignClass && (lang === 'python' || lang === 'python3')) {
            execCode = `import sys, json\n` +
                       `from typing import List, Optional, Dict, Set, Tuple, Any\n` +
                       `__lines = [l for l in sys.stdin.read().strip().split('\\n') if l.strip()]\n` +
                       `__cmds = json.loads(__lines[0])\n` +
                       `__args_list = json.loads(__lines[1]) if len(__lines) > 1 else [[] for _ in __cmds]\n` +
                       execCode + `\n` +
                       `__obj = ${designSpec.className}(*(__args_list[0] if __args_list else []))\n` +
                       `__out = [None]\n` +
                       `for __c, __a in zip(__cmds[1:], __args_list[1:]):\n` +
                       `    __out.append(getattr(__obj, __c)(*__a))\n` +
                       `print(json.dumps(__out))`;
        } else if (hasDesignClass && lang === 'java') {
            const userImports = [];
            execCode = execCode.replace(/import\s+[a-zA-Z0-9_.*]+;\s*/gm, (imp) => {
                const t = imp.trim();
                if (t !== 'import java.io.*;' && t !== 'import java.util.*;') userImports.push(t);
                return '';
            });
            execCode = execCode.replace(/\bpublic\s+(class|interface|enum|record)\s+/g, '$1 ').trim();

            function javaParseArg(kind, expr) {
                if (kind === 'bool') return `toBool(${expr})`;
                if (kind === 'double') return `toDouble(${expr})`;
                if (kind === 'string') return `cleanStr(${expr})`;
                if (kind === 'int[]') return `toIntArr(${expr})`;
                if (kind === 'string[]') return `toStrArr(${expr})`;
                if (kind === 'int[][]') return `toIntArr2D(${expr})`;
                if (kind === 'string[][]') return `toStrArr2D(${expr})`;
                return `toInt(${expr})`;
            }
            function javaFormatRet(kind, varName) {
                if (kind === 'bool') return `(${varName} ? "true" : "false")`;
                if (kind === 'string') return `(${varName} == null ? "null" : "\\"" + ${varName} + "\\"")`;
                if (kind === 'int[]') return `fmtIntArr(${varName})`;
                if (kind === 'string[]') return `fmtStrArr(${varName})`;
                if (kind === 'int[][]') return `fmtIntArr2D(${varName})`;
                return `String.valueOf(${varName})`;
            }

            const ctorArgsCode = designSpec.ctorParams.map((p, idx) => javaParseArg(p.kind, `__cArgs[${idx}]`)).join(', ');
            const methodCases = designSpec.methods.map(m => {
                const mArgs = m.params.map((p, idx) => javaParseArg(p.kind, `__mArgs[${idx}]`)).join(', ');
                if (m.retKind === 'void') {
                    return `            else if (__cmd.equals("${m.name}")) { __obj.${m.name}(${mArgs}); __sb.append("null"); }`;
                }
                const jRet = designSpec.javaT(m.retKind);
                return `            else if (__cmd.equals("${m.name}")) { ${jRet} __r = __obj.${m.name}(${mArgs}); __sb.append(${javaFormatRet(m.retKind, '__r')}); }`;
            }).join('\n');

            const extraImports = userImports.length > 0 ? [...new Set(userImports)].join('\n') + '\n' : '';
            execCode = `import java.io.*;\nimport java.util.*;\n${extraImports}\n` +
                `public class Main {\n` +
                `    public static String cleanStr(String s) { s=s.trim(); if(s.length()>=2&&s.charAt(0)==(char)34&&s.charAt(s.length()-1)==(char)34) s=s.substring(1,s.length()-1); if(s.length()>=2&&s.charAt(0)==(char)39&&s.charAt(s.length()-1)==(char)39) s=s.substring(1,s.length()-1); return s; }\n` +
                `    public static int toInt(String s) { try { return Integer.parseInt(s.trim()); } catch(Exception e) { return 0; } }\n` +
                `    public static double toDouble(String s) { try { return Double.parseDouble(s.trim()); } catch(Exception e) { return 0.0; } }\n` +
                `    public static boolean toBool(String s) { return s.trim().equalsIgnoreCase("true"); }\n` +
                `    public static int[] toIntArr(String s) { int ob=s.indexOf('['),cb=s.lastIndexOf(']'); if(ob<0||cb<=ob) return new int[0]; String inner=s.substring(ob+1,cb).trim(); if(inner.isEmpty()) return new int[0]; String[] p=inner.split(","); int[] r=new int[p.length]; for(int i=0;i<p.length;i++) r[i]=toInt(p[i]); return r; }\n` +
                `    public static String[] toStrArr(String s) { int ob=s.indexOf('['),cb=s.lastIndexOf(']'); if(ob<0||cb<=ob) return new String[0]; String inner=s.substring(ob+1,cb).trim(); if(inner.isEmpty()) return new String[0]; String[] p=splitTop(inner); for(int i=0;i<p.length;i++) p[i]=cleanStr(p[i]); return p; }\n` +
                `    public static int[][] toIntArr2D(String s) { List<int[]> list=new ArrayList<>(); int d=0,st=-1; for(int i=0;i<s.length();i++){char c=s.charAt(i);if(c=='['){d++;if(d==2)st=i;}else if(c==']'){d--;if(d==1&&st!=-1){list.add(toIntArr(s.substring(st,i+1)));st=-1;}}} return list.toArray(new int[0][]); }\n` +
                `    public static String[][] toStrArr2D(String s) { List<String[]> list=new ArrayList<>(); int d=0,st=-1; for(int i=0;i<s.length();i++){char c=s.charAt(i);if(c=='['){d++;if(d==2)st=i;}else if(c==']'){d--;if(d==1&&st!=-1){list.add(toStrArr(s.substring(st,i+1)));st=-1;}}} return list.toArray(new String[0][]); }\n` +
                `    public static String[] splitTop(String inner) { List<String> res=new ArrayList<>(); int d=0,st=0; boolean inQ=false; for(int i=0;i<inner.length();i++){char c=inner.charAt(i); if(c==(char)34&&(i==0||inner.charAt(i-1)!='\\\\'))inQ=!inQ; if(!inQ){if(c=='['||c=='{')d++; else if(c==']'||c=='}')d--; else if(c==','&&d==0){res.add(inner.substring(st,i).trim());st=i+1;}}} String last=inner.substring(st).trim(); if(!last.isEmpty())res.add(last); return res.toArray(new String[0]); }\n` +
                `    public static String[] splitArrItems(String s) { int ob=s.indexOf('['),cb=s.lastIndexOf(']'); if(ob<0||cb<=ob) return new String[0]; String inner=s.substring(ob+1,cb).trim(); if(inner.isEmpty()) return new String[0]; return splitTop(inner); }\n` +
                `    public static String fmtIntArr(int[] a) { if(a==null)return "null"; StringBuilder b=new StringBuilder("["); for(int i=0;i<a.length;i++){if(i>0)b.append(",");b.append(a[i]);} return b.append("]").toString(); }\n` +
                `    public static String fmtStrArr(String[] a) { if(a==null)return "null"; StringBuilder b=new StringBuilder("["); for(int i=0;i<a.length;i++){if(i>0)b.append(",");b.append("\\""+a[i]+"\\"");} return b.append("]").toString(); }\n` +
                `    public static String fmtIntArr2D(int[][] a) { if(a==null)return "null"; StringBuilder b=new StringBuilder("["); for(int i=0;i<a.length;i++){if(i>0)b.append(",");b.append(fmtIntArr(a[i]));} return b.append("]").toString(); }\n` +
                `    public static void main(String[] args) throws IOException {\n` +
                `        Scanner __sc = new Scanner(System.in);\n` +
                `        String __l1 = __sc.hasNextLine() ? __sc.nextLine() : "[]";\n` +
                `        String __l2 = __sc.hasNextLine() ? __sc.nextLine() : "[]";\n` +
                `        String[] __cmds = toStrArr(__l1);\n` +
                `        String[] __argGroups = splitArrItems(__l2);\n` +
                `        String[] __cArgs = __argGroups.length > 0 ? splitArrItems(__argGroups[0]) : new String[0];\n` +
                `        ${designSpec.className} __obj = new ${designSpec.className}(${ctorArgsCode});\n` +
                `        StringBuilder __sb = new StringBuilder("[null");\n` +
                `        for (int __k = 1; __k < __cmds.length; __k++) {\n` +
                `            String __cmd = __cmds[__k];\n` +
                `            String[] __mArgs = __k < __argGroups.length ? splitArrItems(__argGroups[__k]) : new String[0];\n` +
                `            __sb.append(",");\n` +
                `            if (false) {}\n${methodCases}\n            else { __sb.append("null"); }\n` +
                `        }\n` +
                `        System.out.println(__sb.append("]").toString());\n` +
                `    }\n` +
                `}\n` + execCode;
        } else if (hasDesignClass && (lang === 'cpp' || lang === 'c++')) {
            execCode = execCode.replace(/^\s*#include\s+[<"][^>"]+[>"]\s*$/gm, '').replace(/^\s*using\s+namespace\s+std\s*;\s*$/gm, '').trim();
            function cppParseArg(kind, expr) {
                if (kind === 'bool') return `(${expr} == "true")`;
                if (kind === 'double') return `stod(${expr})`;
                if (kind === 'string') return `cleanStr(${expr})`;
                if (kind === 'int[]') return `toIntVec(${expr})`;
                if (kind === 'string[]') return `toStrVec(${expr})`;
                if (kind === 'int[][]') return `toIntVec2D(${expr})`;
                if (kind === 'string[][]') return `toStrVec2D(${expr})`;
                return `stoi(${expr})`;
            }
            function cppPrintRet(kind, varName) {
                if (kind === 'bool') return `cout << (${varName} ? "true" : "false");`;
                if (kind === 'double') return `cout << fixed << setprecision(5) << ${varName};`;
                if (kind === 'string') return `cout << "\\"" << ${varName} << "\\"";`;
                if (kind === 'int[]') return `cout << "["; for(size_t __i=0;__i<${varName}.size();__i++) cout<<(__i>0?",":"")<<${varName}[__i]; cout<<"]";`;
                if (kind === 'string[]') return `cout << "["; for(size_t __i=0;__i<${varName}.size();__i++) cout<<(__i>0?",":"")<<"\\""<<${varName}[__i]<<"\\""; cout<<"]";`;
                if (kind === 'int[][]') return `cout << "["; for(size_t __i=0;__i<${varName}.size();__i++){cout<<(__i>0?",":"")<<"[";for(size_t __j=0;__j<${varName}[__i].size();__j++)cout<<(__j>0?",":"")<<${varName}[__i][__j];cout<<"]";} cout<<"]";`;
                return `cout << ${varName};`;
            }
            const ctorVars = designSpec.ctorParams.map((p, idx) => `    auto __ca${idx} = ${cppParseArg(p.kind, `__cArgs[${idx}]`)};`).join('\n');
            const ctorArgsCode = designSpec.ctorParams.map((_, idx) => `__ca${idx}`).join(', ');
            const methodCases = designSpec.methods.map(m => {
                const mVars = m.params.map((p, idx) => `auto __ma${idx} = ${cppParseArg(p.kind, `__mArgs[${idx}]`)};`).join(' ');
                const mArgs = m.params.map((_, idx) => `__ma${idx}`).join(', ');
                if (m.retKind === 'void') {
                    return `        else if (__cmd == "${m.name}") { ${mVars} __obj->${m.name}(${mArgs}); cout << "null"; }`;
                }
                return `        else if (__cmd == "${m.name}") { ${mVars} auto __r = __obj->${m.name}(${mArgs}); ${cppPrintRet(m.retKind, '__r')} }`;
            }).join('\n');

            execCode = `#include <bits/stdc++.h>\nusing namespace std;\n` +
                `string cleanStr(string s){ size_t f=s.find_first_not_of(" \\t"); if(f==string::npos)return ""; s=s.substr(f); f=s.find_last_not_of(" \\t"); s=s.substr(0,f+1); if(s.size()>=2&&(s.front()==(char)34||s.front()==(char)39))s=s.substr(1,s.size()-2); return s; }\n` +
                `vector<string> splitTop(const string& inner){ vector<string> res; int d=0,st=0; bool inQ=false; for(int i=0;i<(int)inner.size();i++){ char c=inner[i]; if(c==(char)34&&(i==0||inner[i-1]!='\\\\'))inQ=!inQ; if(!inQ){ if(c=='['||c=='{')d++; else if(c==']'||c=='}')d--; else if(c==','&&d==0){ res.push_back(inner.substr(st,i-st)); st=i+1; } } } string last=inner.substr(st); if(last.find_first_not_of(" \\t")!=string::npos) res.push_back(last); return res; }\n` +
                `vector<string> splitArrItems(const string& s){ size_t ob=s.find('['),eb=s.rfind(']'); if(ob==string::npos||eb==string::npos||eb<=ob+1) return {}; return splitTop(s.substr(ob+1,eb-ob-1)); }\n` +
                `vector<int> toIntVec(const string& s){ vector<int> r; for(auto& t:splitArrItems(s)){ try{r.push_back(stoi(cleanStr(t)));}catch(...){r.push_back(0);} } return r; }\n` +
                `vector<string> toStrVec(const string& s){ vector<string> r; for(auto& t:splitArrItems(s)) r.push_back(cleanStr(t)); return r; }\n` +
                `vector<vector<int>> toIntVec2D(const string& s){ vector<vector<int>> r; for(auto& t:splitArrItems(s)) r.push_back(toIntVec(t)); return r; }\n` +
                `vector<vector<string>> toStrVec2D(const string& s){ vector<vector<string>> r; for(auto& t:splitArrItems(s)) r.push_back(toStrVec(t)); return r; }\n` +
                execCode + `\n` +
                `int main() {\n` +
                `    string __l1, __l2; getline(cin, __l1); getline(cin, __l2);\n` +
                `    vector<string> __cmds = toStrVec(__l1);\n` +
                `    vector<string> __argGroups = splitArrItems(__l2);\n` +
                `    vector<string> __cArgs = __argGroups.empty() ? vector<string>{} : splitArrItems(__argGroups[0]);\n` +
                `${ctorVars ? ctorVars + '\n' : ''}` +
                `    ${designSpec.className}* __obj = new ${designSpec.className}(${ctorArgsCode});\n` +
                `    cout << "[null";\n` +
                `    for (size_t __k = 1; __k < __cmds.size(); __k++) {\n` +
                `        string __cmd = __cmds[__k];\n` +
                `        vector<string> __mArgs = __k < __argGroups.size() ? splitArrItems(__argGroups[__k]) : vector<string>{};\n` +
                `        cout << ",";\n` +
                `        if (false) {}\n${methodCases}\n        else { cout << "null"; }\n` +
                `    }\n` +
                `    cout << "]\\n";\n    return 0;\n}\n`;
        } else if (lang === 'javascript') {
            execCode = `const fs = require('fs');
const lines = fs.readFileSync(0, 'utf-8').trim().split('\\n');
function __safeParse(s) { s = s.trim(); try { return JSON.parse(s); } catch(e) { if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) return s.slice(1,-1); return s; } }
const __args = lines.filter(l => l.trim()).map(__safeParse);
` + execCode + `\nif (typeof ${camelName} !== 'undefined') { const __res = ${camelName}(...__args); if (__res !== undefined) console.log(JSON.stringify(__res)); }`;
        } else if (lang === 'python' || lang === 'python3') {
            if (!execCode.includes('if __name__')) {
                execCode = `import sys, json\n` +
                           `from typing import List, Optional, Dict, Set, Tuple, Any\n` +
                           `def __safe_loads(s):\n` +
                           `    s = s.strip()\n` +
                           `    try: return json.loads(s)\n` +
                           `    except:\n` +
                           `        if (s.startswith('"') and s.endswith('"')) or (s.startswith("'") and s.endswith("'")): return s[1:-1]\n` +
                           `        return s\n` +
                           `__lines = sys.stdin.read().strip().split('\\n')\n` +
                           `__args = [__safe_loads(l) for l in __lines if l.strip()]\n` +
                           execCode + `\nimport inspect as __inspect\n` +
                           `__fn = [v for k,v in list(globals().items()) if callable(v) and k in ('${snakeName}', '${camelName}')]\n` +
                           `if not __fn and 'Solution' in globals() and isinstance(globals()['Solution'], type):\n` +
                           `    __sol_inst = globals()['Solution']()\n` +
                           `    __m = getattr(__sol_inst, '${camelName}', None) or getattr(__sol_inst, '${snakeName}', None)\n` +
                           `    if not __m:\n` +
                           `        __methods = [getattr(__sol_inst, m) for m in dir(__sol_inst) if not m.startswith('_') and callable(getattr(__sol_inst, m))]\n` +
                           `        if __methods: __m = __methods[-1]\n` +
                           `    if __m: __fn = [__m]\n` +
                           `if not __fn:\n` +
                           `    __fn = [v for k,v in list(globals().items()) if callable(v) and not isinstance(v, type) and not k.startswith('_') and k not in ('json','sys','__inspect','__safe_loads') and getattr(v, '__module__', '__main__') in ('__main__', 'builtins', None)]\n` +
                           `if __fn:\n` +
                           `    __res = __fn[-1](*__args)\n` +
                           `    if __res is not None: print(json.dumps(__res))`;
            }
        } else if (lang === 'csharp' || lang === 'c#') {
            if (!execCode.includes('static void Main') && !execCode.includes('Main(string[]')) {
                const usesListNode = code.includes('ListNode');
                const isDesign = !!(stdin && (stdin.trim().startsWith('["') || stdin.trim().startsWith("['")));
                const classMatch = execCode.match(/class\s+([a-zA-Z0-9_]+)/);
                const csharpClassName = classMatch ? classMatch[1] : null;
                let csharpFuncName = camelName;
                const foundCsharpFuncs = [];
                const funcRegex = /(?:[a-zA-Z0-9_<>\[\]]+)\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/g;
                let match;
                const excludedKeywords = new Set(['if', 'while', 'for', 'switch', 'catch', 'return', 'class', 'struct', 'int', 'bool', 'double', 'float', 'void', 'main', 'public', 'private', 'protected', 'static', 'using', 'namespace']);
                while ((match = funcRegex.exec(execCode)) !== null) {
                    const fName = match[1];
                    if (!excludedKeywords.has(fName)) foundCsharpFuncs.push(fName);
                }
                if (foundCsharpFuncs.length > 0) {
                    const exactOrPartialMatch = foundCsharpFuncs.find(f => f.toLowerCase() === camelName.toLowerCase());
                    if (exactOrPartialMatch) csharpFuncName = exactOrPartialMatch;
                    else csharpFuncName = foundCsharpFuncs[foundCsharpFuncs.length - 1];
                }
                function inferCsLocalType(valStr) {
                    if (!valStr) return 'int';
                    valStr = valStr.trim();
                    if (valStr.startsWith('[[')) return (valStr.includes('"') || valStr.includes("'")) ? 'string[][]' : 'int[][]';
                    if (valStr.startsWith('[')) {
                        if (valStr.includes('null')) return 'object[]';
                        const isBoolArr = (valStr.includes('true') || valStr.includes('false')) && !/\b\d+\b/.test(valStr);
                        if (isBoolArr) return 'bool[]';
                        if (valStr.includes('.') && !valStr.includes('"') && !valStr.includes("'")) return 'double[]';
                        return (valStr.includes('"') || valStr.includes("'")) ? 'string[]' : 'int[]';
                    }
                    if (valStr.startsWith('"') || valStr.startsWith("'")) return 'string';
                    if (valStr === 'true' || valStr === 'false') return 'bool';
                    if (valStr.includes('.')) return 'double';
                    const num = parseInt(valStr, 10);
                    if (!isNaN(num) && (num > 2147483647 || num < -2147483648)) return 'long';
                    return 'int';
                }
                const varReads = varMatches.map((v, idx) => {
                    const t = inferCsLocalType(v.val);
                    let reader = `Console.ReadLine()`;
                    if (usesListNode && t === 'int[]') return `        ListNode ${v.name} = ToLinkedList(ToIntArr(${reader}));`;
                    if (t === 'int') return `        int ${v.name} = int.Parse(${reader}.Trim());`;
                    if (t === 'long') return `        long ${v.name} = long.Parse(${reader}.Trim());`;
                    if (t === 'double') return `        double ${v.name} = double.Parse(${reader}.Trim());`;
                    if (t === 'bool') return `        bool ${v.name} = ${reader}.Trim().ToLower() == "true";`;
                    if (t === 'string') return `        string ${v.name} = ${reader}.Trim().Trim('"', (char)39);`;
                    if (t === 'int[]') return `        int[] ${v.name} = ToIntArr(${reader});`;
                    if (t === 'double[]') return `        double[] ${v.name} = ToDoubleArr(${reader});`;
                    if (t === 'string[]') return `        string[] ${v.name} = ToStrArr(${reader});`;
                    if (t === 'int[][]') return `        int[][] ${v.name} = ToIntArr2D(${reader});`;
                    return `        string ${v.name} = ${reader}.Trim().Trim('"', (char)39);`;
                }).join('\n');
                let csharpRet = 'int';
                if (usesListNode && execCode.includes('ListNode')) csharpRet = 'ListNode';
                else if (isDesign) csharpRet = 'object[]';
                else if (sampleOut.startsWith('[[')) csharpRet = (sampleOut.includes('"') || sampleOut.includes("'")) ? 'string[][]' : 'int[][]';
                else if (sampleOut.startsWith('[')) {
                    const is2D = sampleOut.indexOf('[', 1) !== -1;
                    if (is2D) csharpRet = (sampleOut.includes('"') || sampleOut.includes("'")) ? 'string[][]' : 'int[][]';
                    else if (sampleOut.includes('null')) csharpRet = 'object[]';
                    else { const isBool = (sampleOut.includes('true') || sampleOut.includes('false')) && !/\b\d+\b/.test(sampleOut); const isDouble2 = /\d+\.\d+/.test(sampleOut); csharpRet = isBool ? 'bool[]' : (isDouble2 ? 'double[]' : ((sampleOut.includes('"') || sampleOut.includes("'")) ? 'string[]' : 'int[]')); }
                }
                else if (sampleOut.startsWith('"') || sampleOut.startsWith("'")) csharpRet = 'string';
                else if (sampleOut === 'true' || sampleOut === 'false') csharpRet = 'bool';
                else if (sampleOut.includes('.') && /^-?\d+\./.test(sampleOut)) csharpRet = 'double';
                else if (/^-?\d+$/.test(sampleOut)) { const n = parseInt(sampleOut); csharpRet = (n > 2147483647 || n < -2147483648) ? 'long' : 'int'; }
                const paramNames = varMatches.map(v => v.name).join(', ');
                let solverInstantiation = csharpClassName ? `        ${csharpClassName} __solver = new ${csharpClassName}();\n` : `        Program __solver = new Program();\n`;
                let methodCall = `__solver.${csharpFuncName}(${paramNames})`;
                let callAndPrint = '';
                if (csharpRet === 'ListNode') callAndPrint = `${solverInstantiation}        ListNode __res = ${methodCall};\n        PrintLinkedList(__res);`;
                else if (csharpRet === 'bool') callAndPrint = `${solverInstantiation}        bool __res = ${methodCall};\n        Console.WriteLine(__res ? "true" : "false");`;
                else if (csharpRet === 'string') callAndPrint = `${solverInstantiation}        string __res = ${methodCall};\n        Console.WriteLine(__res ?? "");`;
                else if (csharpRet === 'double') callAndPrint = `${solverInstantiation}        double __res = ${methodCall};\n        Console.WriteLine(__res.ToString("F5"));`;
                else if (csharpRet === 'long') callAndPrint = `${solverInstantiation}        long __res = ${methodCall};\n        Console.WriteLine(__res);`;
                else if (csharpRet === 'int[]') callAndPrint = `${solverInstantiation}        int[] __res = ${methodCall};\n        if (__res != null) { Console.Write("["); for (int i = 0; i < __res.Length; i++) Console.Write(__res[i] + (i + 1 < __res.Length ? "," : "")); Console.WriteLine("]"); }`;
                else if (csharpRet === 'bool[]' || csharpRet === 'string[]' || csharpRet === 'object[]') callAndPrint = `${solverInstantiation}        var __res = ${methodCall};\n        if (__res != null) { var __rl = new System.Collections.Generic.List<string>(); foreach(var __x in __res) { if (__x == null) __rl.Add("null"); else if (__x is string) __rl.Add("\\"" + __x + "\\""); else __rl.Add(__x.ToString().ToLower()); } Console.WriteLine("[" + string.Join(",", __rl) + "]"); }`;
                else if (csharpRet === 'int[][]') callAndPrint = `${solverInstantiation}        int[][] __res = ${methodCall};\n        if (__res != null) { Console.Write("["); for (int i = 0; i < __res.Length; i++) { Console.Write("["); for (int j = 0; j < __res[i].Length; j++) Console.Write(__res[i][j] + (j + 1 < __res[i].Length ? "," : "")); Console.Write("]" + (i + 1 < __res.Length ? "," : "")); } Console.WriteLine("]"); }`;
                else callAndPrint = `${solverInstantiation}        var __res = ${methodCall};\n        Console.WriteLine(__res);`;
                const csharpHeaders = `using System;\nusing System.IO;\nusing System.Collections.Generic;\nusing System.Linq;\n\n` +
                    `public class ListNode { public int val; public ListNode next; public ListNode(int val=0, ListNode next=null) { this.val = val; this.next = next; } }\n`;
                const csharpHelpersAndMain = `public class Program {\n` +
                `    public static ListNode ToLinkedList(int[] arr) { if (arr == null || arr.Length == 0) return null; ListNode dummy = new ListNode(0); ListNode curr = dummy; foreach (var x in arr) { curr.next = new ListNode(x); curr = curr.next; } return dummy.next; }\n` +
                `    public static void PrintLinkedList(ListNode head) { if (head == null) { Console.WriteLine("[]"); return; } var list = new List<int>(); ListNode curr = head; while (curr != null) { list.Add(curr.val); curr = curr.next; } Console.WriteLine("[" + string.Join(",", list) + "]"); }\n` +
                `    public static double[] ToDoubleArr(string s) { s=s.Trim(); int ob=s.IndexOf('['),cb=s.LastIndexOf(']'); if(ob<0||cb<=ob) return new double[0]; s=s.Substring(ob+1,cb-ob-1).Trim(); if(s.Length==0) return new double[0]; return s.Split(',').Select(t=>{ double v; double.TryParse(t.Trim(), out v); return v; }).ToArray(); }\n` +
                `    public static int[] ToIntArr(string s) { s = s.Trim(); int ob = s.IndexOf('['), cb = s.LastIndexOf(']'); if (ob < 0 || cb <= ob) return new int[0]; s = s.Substring(ob+1, cb-ob-1).Trim(); if (s.Length == 0) return new int[0]; return s.Split(',').Select(t => { int v; int.TryParse(t.Trim().Replace("null","0"), out v); return v; }).ToArray(); }\n` +
                `    public static string[] ToStrArr(string s) { s = s.Trim(); int ob = s.IndexOf('['), cb = s.LastIndexOf(']'); if (ob < 0 || cb <= ob) return new string[0]; s = s.Substring(ob+1, cb-ob-1).Trim(); if (s.Length == 0) return new string[0]; return s.Split(',').Select(t => t.Trim().Trim('"', (char)39) ).ToArray(); }\n` +
                `    public static int[][] ToIntArr2D(string s) { var list = new List<int[]>(); int depth = 0, start = -1; for (int i = 0; i < s.Length; i++) { if (s[i] == '[') { depth++; if (depth == 2) start = i; } else if (s[i] == ']') { depth--; if (depth == 1 && start != -1) { list.Add(ToIntArr(s.Substring(start, i - start + 1))); start = -1; } } } return list.ToArray(); }\n` +
                `    public static void Main(string[] args) {\n${varReads}\n${callAndPrint}\n    }\n`;

                if (csharpClassName) {
                    execCode = csharpHeaders + csharpHelpersAndMain + "}\n" + execCode;
                } else {
                    execCode = csharpHeaders + csharpHelpersAndMain + execCode + "\n}\n";
                }
            }
        } else if (lang === 'java') {
            if (!execCode.includes('public class Main')) {
                // Hoist any user import statements to the top of Main.java and strip 'public' from non-Main top-level types
                const userImports = [];
                execCode = execCode.replace(/import\s+[a-zA-Z0-9_.*]+;\s*/gm, (imp) => {
                    const trimmedImp = imp.trim();
                    if (trimmedImp !== 'import java.io.*;' && trimmedImp !== 'import java.util.*;') {
                        userImports.push(trimmedImp);
                    }
                    return '';
                });
                execCode = execCode.replace(/\bpublic\s+(class|interface|enum|record)\s+/g, '$1 ').trim();

                const usesListNode = code.includes('ListNode');
                const isDesign = !!(stdin && (stdin.trim().startsWith('["') || stdin.trim().startsWith("['")));
                const solClassMatch = execCode.match(/class\s+(Solution)\b/);
                const allClasses = [...execCode.matchAll(/class\s+([a-zA-Z0-9_]+)/g)].map(m => m[1]).filter(c => c !== 'Main' && c !== 'ListNode');
                const javaClassName = solClassMatch ? 'Solution' : (allClasses.length > 0 ? allClasses[allClasses.length - 1] : null);
                let javaFuncName = camelName;
                const foundJavaFuncs = [];
                const funcRegex = /(?:[a-zA-Z0-9_<>\[\]]+)\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/g;
                let match;
                const excludedKeywords = new Set(['if', 'while', 'for', 'switch', 'catch', 'return', 'class', 'struct', 'int', 'boolean', 'double', 'float', 'void', 'main', 'public', 'private', 'protected', 'static']);
                while ((match = funcRegex.exec(execCode)) !== null) {
                    const fName = match[1];
                    if (!excludedKeywords.has(fName)) foundJavaFuncs.push(fName);
                }
                if (foundJavaFuncs.length > 0) {
                    const exactOrPartialMatch = foundJavaFuncs.find(f => f.toLowerCase() === camelName.toLowerCase());
                    if (exactOrPartialMatch) javaFuncName = exactOrPartialMatch;
                    else javaFuncName = foundJavaFuncs[foundJavaFuncs.length - 1];
                }
                function inferJavaLocalType(valStr) {
                    return inferCaJavaType(valStr, false);
                }
                const varReads = varMatches.map((v, idx) => {
                    const t = inferJavaLocalType(v.val);
                    let reader = `__sc.nextLine()`;
                    if (usesListNode && t === 'int[]') return `        ListNode ${v.name} = toLinkedList(toIntArr(${reader}));`;
                    if (t === 'int') return `        int ${v.name} = toInt(${reader});`;
                    if (t === 'long') return `        long ${v.name} = toLong(${reader});`;
                    if (t === 'double') return `        double ${v.name} = toDouble(${reader});`;
                    if (t === 'boolean') return `        boolean ${v.name} = toBool(${reader});`;
                    if (t === 'String') return `        String ${v.name} = cleanStr(${reader});`;
                    if (t === 'int[]') return `        int[] ${v.name} = toIntArr(${reader});`;
                    if (t === 'boolean[]') return `        boolean[] ${v.name} = toBoolArr(${reader});`;
                    if (t === 'double[]') return `        double[] ${v.name} = toDoubleArr(${reader});`;
                    if (t === 'String[]') return `        String[] ${v.name} = toStrArr(${reader});`;
                    if (t === 'int[][]') return `        int[][] ${v.name} = toIntArr2D(${reader});`;
                    if (t === 'String[][]') return `        String[][] ${v.name} = toStrArr2D(${reader});`;
                    if (t === 'Integer[]') return `        Integer[] ${v.name} = toIntArrNullable(${reader});`;
                    return `        String ${v.name} = cleanStr(${reader});`;
                }).join('\n');
                let javaRet = 'int[]';
                if (usesListNode && execCode.includes('ListNode') && (!sampleOut || sampleOut.startsWith('['))) javaRet = 'ListNode';
                else if (isDesign) javaRet = 'Object[]';
                else if (sampleOut) javaRet = inferCaJavaType(sampleOut, true);
                const singleStrSigRegex = new RegExp(`\\b${javaFuncName}\\s*\\(\\s*String\\s+[a-zA-Z_][a-zA-Z0-9_]*\\s*\\)`);
                const takesSingleRawString = singleStrSigRegex.test(execCode) && (varMatches.length !== 1 || inferJavaLocalType(varMatches[0].val) !== 'String');
                const effectiveVarReads = takesSingleRawString
                    ? `        StringBuilder __sbIn = new StringBuilder();\n        while (__sc.hasNextLine()) { if (__sbIn.length() > 0) __sbIn.append("\\n"); __sbIn.append(__sc.nextLine()); }\n        String __rawInput = __sbIn.toString();`
                    : varReads;
                const paramNames = takesSingleRawString ? '__rawInput' : varMatches.map(v => v.name).join(', ');
                let solverInstantiation = javaClassName ? `        ${javaClassName} __solver = new ${javaClassName}();\n` : `        Main __solver = new Main();\n`;
                let methodCall = `__solver.${javaFuncName}(${paramNames})`;
                let callAndPrint = '';
                if (javaRet === 'ListNode') callAndPrint = `${solverInstantiation}        ListNode __res = ${methodCall};\n        printLinkedList(__res);`;
                else if (javaRet === 'boolean') callAndPrint = `${solverInstantiation}        boolean __res = ${methodCall};\n        System.out.println(__res ? "true" : "false");`;
                else if (javaRet === 'String') callAndPrint = `${solverInstantiation}        String __res = ${methodCall};\n        System.out.println(__res != null ? __res : "");`;
                else if (javaRet === 'double') callAndPrint = `${solverInstantiation}        double __res = ${methodCall};\n        System.out.printf(Locale.US, "%.5f%n", __res);`;
                else if (javaRet === 'long') callAndPrint = `${solverInstantiation}        long __res = ${methodCall};\n        System.out.println(__res);`;
                else if (javaRet === 'int[]') callAndPrint = `${solverInstantiation}        int[] __res = ${methodCall};\n        if (__res != null) { StringBuilder sb = new StringBuilder("["); for (int i = 0; i < __res.length; i++) { if(i>0) sb.append(","); sb.append(__res[i]); } System.out.println(sb.append("]").toString()); }`;
                else if (javaRet === 'String[]' || javaRet === 'Object[]' || javaRet === 'boolean[]') {
                    callAndPrint = `${solverInstantiation}        Object __res_obj = ${methodCall};\n` +
                        `        Object[] __resArr;\n` +
                        `        if (__res_obj instanceof boolean[]) { boolean[] __b=(boolean[])__res_obj; __resArr=new Object[__b.length]; for(int i=0;i<__b.length;i++) __resArr[i]=__b[i]; }\n` +
                        `        else if (__res_obj instanceof int[]) { int[] __b=(int[])__res_obj; __resArr=new Object[__b.length]; for(int i=0;i<__b.length;i++) __resArr[i]=__b[i]; }\n` +
                        `        else { __resArr=(Object[])__res_obj; }\n` +
                        `        if (__resArr != null) { StringBuilder sb = new StringBuilder("["); for (int i = 0; i < __resArr.length; i++) { if(i>0) sb.append(","); if(__resArr[i] == null) sb.append("null"); else if(__resArr[i] instanceof String) sb.append("\\"" + __resArr[i] + "\\""); else if(__resArr[i] instanceof Object[]) { sb.append("["); Object[] __inner=(Object[])__resArr[i]; for(int j=0;j<__inner.length;j++) { if(j>0) sb.append(","); if(__inner[j]==null) sb.append("null"); else if(__inner[j] instanceof String) sb.append("\\""+__inner[j]+"\\""); else sb.append(__inner[j].toString()); } sb.append("]"); } else sb.append(__resArr[i].toString()); } System.out.println(sb.append("]").toString()); }`;
                }
                else if (javaRet === 'int[][]') callAndPrint = `${solverInstantiation}        int[][] __res = ${methodCall};\n        if (__res != null) { StringBuilder sb = new StringBuilder("["); for (int i = 0; i < __res.length; i++) { if(i>0) sb.append(","); sb.append("["); for (int j = 0; j < __res[i].length; j++) { if(j>0) sb.append(","); sb.append(__res[i][j]); } sb.append("]"); } System.out.println(sb.append("]").toString()); }`;
                else if (javaRet === 'String[][]') callAndPrint = `${solverInstantiation}        String[][] __res = ${methodCall};\n        if (__res != null) { StringBuilder sb = new StringBuilder("["); for (int i = 0; i < __res.length; i++) { if(i>0) sb.append(","); sb.append("["); for (int j = 0; j < __res[i].length; j++) { if(j>0) sb.append(","); sb.append(__res[i][j] == null ? "null" : "\\"" + __res[i][j] + "\\""); } sb.append("]"); } System.out.println(sb.append("]").toString()); }`;
                else callAndPrint = `${solverInstantiation}        Object __res = ${methodCall};\n        System.out.println(__res);`;
                const extraImports = userImports.length > 0 ? [...new Set(userImports)].join('\n') + '\n' : '';
                const javaHeaders = `import java.io.*;\nimport java.util.*;\n${extraImports}\n` +
                    `class ListNode { int val; ListNode next; ListNode() {} ListNode(int val) { this.val = val; } ListNode(int val, ListNode next) { this.val = val; this.next = next; } }\n`;
                const javaHelpersAndMain = `public class Main {\n` +
                `    public static ListNode toLinkedList(int[] arr) { if (arr == null || arr.length == 0) return null; ListNode dummy = new ListNode(0); ListNode curr = dummy; for (int x : arr) { curr.next = new ListNode(x); curr = curr.next; } return dummy.next; }\n` +
                `    public static void printLinkedList(ListNode head) { if (head == null) { System.out.println("[]"); return; } StringBuilder sb = new StringBuilder("["); ListNode curr = head; while (curr != null) { sb.append(curr.val); if (curr.next != null) sb.append(","); curr = curr.next; } sb.append("]"); System.out.println(sb.toString()); }\n` +
                `    public static double[] toDoubleArr(String s) { int ob=s.indexOf('['),cb=s.lastIndexOf(']'); if(ob<0||cb<=ob) return new double[0]; String inner=s.substring(ob+1,cb).trim(); if(inner.isEmpty()) return new double[0]; String[] parts=inner.split(","); double[] res=new double[parts.length]; for(int i=0;i<parts.length;i++){try{res[i]=Double.parseDouble(parts[i].trim());}catch(Exception e){res[i]=0.0;}} return res; }\n` +
                `    public static String cleanStr(String s) { s=s.trim(); if(s.length()>=2&&s.charAt(0)==(char)34&&s.charAt(s.length()-1)==(char)34) s=s.substring(1,s.length()-1); if(s.length()>=2&&s.charAt(0)==(char)39&&s.charAt(s.length()-1)==(char)39) s=s.substring(1,s.length()-1); return s; }\n` +
                `    public static int toInt(String s) { try { s=s.trim(); return Integer.parseInt(s); } catch(Exception e) { return 0; } }\n` +
                `    public static long toLong(String s) { try { s=s.trim(); return Long.parseLong(s); } catch(Exception e) { return 0L; } }\n` +
                `    public static double toDouble(String s) { try { return Double.parseDouble(s.trim()); } catch(Exception e) { return 0.0; } }\n` +
                `    public static boolean toBool(String s) { return s.trim().equalsIgnoreCase("true"); }\n` +
                `    public static int[] toIntArr(String s) { int ob=s.indexOf('['), cb=s.lastIndexOf(']'); if(ob<0||cb<=ob) return new int[0]; String inner=s.substring(ob+1,cb).trim(); if(inner.isEmpty()) return new int[0]; String[] parts=inner.split(","); int[] res=new int[parts.length]; for(int i=0;i<parts.length;i++){String t=parts[i].trim(); if(t.equals("null"))res[i]=0; else try{res[i]=Integer.parseInt(t);}catch(Exception e){res[i]=0;}} return res; }\n` +
                `    public static String[] toStrArr(String s) { int ob=s.indexOf('['), cb=s.lastIndexOf(']'); if(ob<0||cb<=ob) return new String[0]; String inner=s.substring(ob+1,cb).trim(); if(inner.isEmpty()) return new String[0]; String[] parts=inner.split(","); String[] res=new String[parts.length]; for(int i=0;i<parts.length;i++) res[i]=cleanStr(parts[i]); return res; }\n` +
                `    public static boolean[] toBoolArr(String s) { int ob=s.indexOf('['), cb=s.lastIndexOf(']'); if(ob<0||cb<=ob) return new boolean[0]; String inner=s.substring(ob+1,cb).trim(); if(inner.isEmpty()) return new boolean[0]; String[] parts=inner.split(","); boolean[] res=new boolean[parts.length]; for(int i=0;i<parts.length;i++) res[i]=toBool(parts[i]); return res; }\n` +
                `    public static String[][] toStrArr2D(String s) { List<String[]> list=new ArrayList<>(); int depth=0,start=-1; for(int i=0;i<s.length();i++){char c=s.charAt(i);if(c=='['){depth++;if(depth==2)start=i;}else if(c==']'){depth--;if(depth==1&&start!=-1){list.add(toStrArr(s.substring(start,i+1)));start=-1;}}} return list.toArray(new String[0][]); }\n` +
                `    public static int[][] toIntArr2D(String s) { List<int[]> list=new ArrayList<>(); int depth=0,start=-1; for(int i=0;i<s.length();i++){char c=s.charAt(i);if(c=='['){depth++;if(depth==2)start=i;}else if(c==']'){depth--;if(depth==1&&start!=-1){list.add(toIntArr(s.substring(start,i+1)));start=-1;}}} return list.toArray(new int[0][]); }\n` +
                `    public static Integer[] toIntArrNullable(String s) { int ob=s.indexOf('['),cb=s.lastIndexOf(']'); if(ob<0||cb<=ob) return new Integer[0]; String inner=s.substring(ob+1,cb).trim(); if(inner.isEmpty()) return new Integer[0]; String[] parts=inner.split(","); Integer[] res=new Integer[parts.length]; for(int i=0;i<parts.length;i++){String t=parts[i].trim();if(t.equals("null"))res[i]=null;else try{res[i]=Integer.parseInt(t);}catch(Exception e){res[i]=null;}} return res; }\n` +
                `    public static void main(String[] args) throws IOException { Scanner __sc = new Scanner(System.in);\n${effectiveVarReads}\n${callAndPrint}\n    }\n`;

                if (javaClassName) {
                    execCode = javaHeaders + javaHelpersAndMain + "}\n" + execCode;
                } else {
                    execCode = javaHeaders + javaHelpersAndMain + execCode + "\n}\n";
                }
            }
        } else if (lang === 'cpp' || lang === 'c++') {
            if (!execCode.includes('int main')) {
                execCode = execCode.replace(/^\s*#include\s+[<"][^>"]+[>"]\s*$/gm, '').replace(/^\s*using\s+namespace\s+std\s*;\s*$/gm, '').trim();
                const usesListNode = code.includes('ListNode');
                const solCppMatch = execCode.match(/class\s+(Solution)\b/);
                const allCppClasses = [...execCode.matchAll(/class\s+([a-zA-Z0-9_]+)/g)].map(m => m[1]).filter(c => c !== 'ListNode');
                const cppClassName = solCppMatch ? 'Solution' : (allCppClasses.length > 0 ? allCppClasses[allCppClasses.length - 1] : null);
                let cppFuncName = camelName;
                const foundFuncs = [];
                const funcRegex = /(?:vector\s*<\s*(?:vector\s*<\s*[a-zA-Z0-9_]+\s*>\s*|[a-zA-Z0-9_]+\s*)\s*>\s*\*?|[a-zA-Z_][a-zA-Z0-9_]*\s*\*?)\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/g;
                let match;
                const excludedKeywords = new Set(['if', 'while', 'for', 'switch', 'catch', 'return', 'class', 'struct', 'vector', 'string', 'int', 'bool', 'double', 'float', 'void', 'main']);
                while ((match = funcRegex.exec(execCode)) !== null) {
                    const fName = match[1];
                    if (!excludedKeywords.has(fName)) foundFuncs.push(fName);
                }
                if (foundFuncs.length > 0) {
                    const exactOrPartialMatch = foundFuncs.find(f => f.toLowerCase() === camelName.toLowerCase());
                    if (exactOrPartialMatch) cppFuncName = exactOrPartialMatch;
                    else cppFuncName = foundFuncs[foundFuncs.length - 1];
                }
                function inferCppLocalType(valStr) {
                    return inferCaCppType(valStr, false);
                }
                const varReads = varMatches.map((v, idx) => {
                    const t = inferCppLocalType(v.val);
                    let lineRead = `    string line_${v.name}; getline(cin, line_${v.name});`;
                    if (usesListNode && t === 'vector<int>') return `${lineRead}\n    ListNode* ${v.name} = toLinkedList(toIntVec(line_${v.name}));`;
                    if (t === 'int') return `${lineRead}\n    int ${v.name} = stoi(line_${v.name});`;
                    if (t === 'long long') return `${lineRead}\n    long long ${v.name} = stoll(line_${v.name});`;
                    if (t === 'double') return `${lineRead}\n    double ${v.name} = stod(line_${v.name});`;
                    if (t === 'bool') return `${lineRead}\n    bool ${v.name} = (line_${v.name} == "true");`;
                    if (t === 'vector<int>') return `${lineRead}\n    vector<int> ${v.name} = toIntVec(line_${v.name});`;
                    if (t === 'vector<bool>') return `${lineRead}\n    vector<bool> ${v.name} = toBoolVec(line_${v.name});`;
                    if (t === 'vector<double>') return `${lineRead}\n    vector<double> ${v.name} = toDoubleVec(line_${v.name});`;
                    if (t === 'vector<string>') return `${lineRead}\n    vector<string> ${v.name} = toStrVec(line_${v.name});`;
                    if (t === 'vector<vector<int>>') return `${lineRead}\n    vector<vector<int>> ${v.name} = toIntVec2D(line_${v.name});`;
                    if (t === 'vector<vector<string>>') return `${lineRead}\n    vector<vector<string>> ${v.name} = toStrVec2D(line_${v.name});`;
                    return `${lineRead}\n    string ${v.name} = line_${v.name};`;
                }).join('\n');
                let cppRet = 'vector<int>';
                if (usesListNode && execCode.includes('ListNode') && (!sampleOut || sampleOut.startsWith('['))) cppRet = 'ListNode*';
                else if (sampleOut) cppRet = inferCaCppType(sampleOut, false);
                const paramNames = varMatches.map(v => v.name).join(', ');
                let solverInstantiation = cppClassName ? `    ${cppClassName} __solver;\n` : ``;
                let methodCall = cppClassName ? `__solver.${cppFuncName}(${paramNames})` : `${cppFuncName}(${paramNames})`;
                let callAndPrint = '';
                if (cppRet === 'ListNode*') callAndPrint = `${solverInstantiation}    ListNode* __res = ${methodCall};\n    printLinkedList(__res);`;
                else if (cppRet === 'bool') callAndPrint = `${solverInstantiation}    bool __res = ${methodCall};\n    cout << (__res ? "true" : "false") << "\\n";`;
                else if (cppRet === 'string') callAndPrint = `${solverInstantiation}    string __res = ${methodCall};\n    cout << __res << "\\n";`;
                else if (cppRet === 'double') callAndPrint = `${solverInstantiation}    double __res = ${methodCall};\n    cout << fixed << setprecision(5) << __res << "\\n";`;
                else if (cppRet === 'long long') callAndPrint = `${solverInstantiation}    long long __res = ${methodCall};\n    cout << __res << "\\n";`;
                else if (cppRet === 'vector<int>') callAndPrint = `${solverInstantiation}    vector<int> __res = ${methodCall};\n    cout << "["; for (size_t i = 0; i < __res.size(); i++) cout << (i>0?",":"") << __res[i]; cout << "]\\n";`;
                else if (cppRet === 'vector<double>') callAndPrint = `${solverInstantiation}    vector<double> __res = ${methodCall};\n    cout << "["; for (size_t i = 0; i < __res.size(); i++) cout << (i>0?",":"") << fixed << setprecision(5) << __res[i]; cout << "]\\n";`;
                else if (cppRet === 'vector<bool>') callAndPrint = `${solverInstantiation}    vector<bool> __res = ${methodCall};\n    cout << "["; for (size_t i = 0; i < __res.size(); i++) cout << (i>0?",":"") << (__res[i]?"true":"false"); cout << "]\\n";`;
                else if (cppRet === 'vector<string>') callAndPrint = `${solverInstantiation}    vector<string> __res = ${methodCall};\n    cout << "["; for (size_t i = 0; i < __res.size(); i++) cout << (i>0?",":"") << "\\"" << __res[i] << "\\""; cout << "]\\n";`;
                else if (cppRet === 'vector<vector<int>>') callAndPrint = `${solverInstantiation}    vector<vector<int>> __res = ${methodCall};\n    cout << "["; for (size_t i = 0; i < __res.size(); i++) { cout << (i>0?",":"") << "["; for (size_t j = 0; j < __res[i].size(); j++) cout << (j>0?",":"") << __res[i][j]; cout << "]"; } cout << "]\\n";`;
                else if (cppRet === 'vector<vector<string>>') callAndPrint = `${solverInstantiation}    vector<vector<string>> __res = ${methodCall};\n    cout << "["; for (size_t i = 0; i < __res.size(); i++) { cout << (i>0?",":"") << "["; for (size_t j = 0; j < __res[i].size(); j++) cout << (j>0?",":"") << "\\"" << __res[i][j] << "\\""; cout << "]"; } cout << "]\\n";`;
                else callAndPrint = `${solverInstantiation}    auto __res = ${methodCall};\n    cout << __res << "\\n";`;

                const cppHeaders = `#include <bits/stdc++.h>\nusing namespace std;\n\n` +
                `struct ListNode { int val; ListNode *next; ListNode() : val(0), next(nullptr) {} ListNode(int x) : val(x), next(nullptr) {} ListNode(int x, ListNode *next) : val(x), next(next) {} };\n` +
                `ListNode* toLinkedList(vector<int> arr) { ListNode dummy(0); ListNode* curr=&dummy; for(int x:arr){curr->next=new ListNode(x);curr=curr->next;} return dummy.next; }\n` +
                `void printLinkedList(ListNode* head) { cout<<"["; bool first=true; while(head){if(!first)cout<<",";cout<<head->val;first=false;head=head->next;} cout<<"]\\n"; }\n` +
                `vector<int> toIntVec(const string& s) { vector<int> res; size_t ob=s.find('['),eb=s.rfind(']'); if(ob==string::npos||eb==string::npos||eb<=ob+1) return res; string inner=s.substr(ob+1,eb-ob-1); stringstream ss(inner); string tok; while(getline(ss,tok,',')){ size_t f=tok.find_first_not_of(" \\t"); if(f!=string::npos) tok=tok.substr(f); f=tok.find_last_not_of(" \\t"); if(f!=string::npos) tok=tok.substr(0,f+1); if(!tok.empty()&&tok!="null") try{res.push_back(stoi(tok));}catch(...){res.push_back(0);}} return res; }\n` +
                `vector<bool> toBoolVec(const string& s) { vector<bool> res; size_t ob=s.find('['),eb=s.rfind(']'); if(ob==string::npos||eb==string::npos||eb<=ob+1) return res; string inner=s.substr(ob+1,eb-ob-1); stringstream ss(inner); string tok; while(getline(ss,tok,',')){ size_t f=tok.find_first_not_of(" \\t"); if(f!=string::npos) tok=tok.substr(f); f=tok.find_last_not_of(" \\t"); if(f!=string::npos) tok=tok.substr(0,f+1); if(!tok.empty()) res.push_back(tok=="true"); } return res; }\n` +
                `vector<double> toDoubleVec(const string& s) { vector<double> res; size_t ob=s.find('['),eb=s.rfind(']'); if(ob==string::npos||eb==string::npos||eb<=ob+1) return res; string inner=s.substr(ob+1,eb-ob-1); stringstream ss(inner); string tok; while(getline(ss,tok,',')){ size_t f=tok.find_first_not_of(" \\t"); if(f!=string::npos) tok=tok.substr(f); f=tok.find_last_not_of(" \\t"); if(f!=string::npos) tok=tok.substr(0,f+1); if(!tok.empty()) try{res.push_back(stod(tok));}catch(...){res.push_back(0.0);}} return res; }\n` +
                `vector<string> toStrVec(const string& s) { vector<string> res; size_t ob=s.find('['),eb=s.rfind(']'); if(ob==string::npos||eb==string::npos||eb<=ob+1) return res; string inner=s.substr(ob+1,eb-ob-1); stringstream ss(inner); string tok; while(getline(ss,tok,',')){ size_t f=tok.find_first_not_of(" \\t"); if(f!=string::npos) tok=tok.substr(f); f=tok.find_last_not_of(" \\t"); if(f!=string::npos) tok=tok.substr(0,f+1); if(!tok.empty()&&(tok.front()==(char)34||tok.front()==(char)39)) tok=tok.substr(1); if(!tok.empty()&&(tok.back()==(char)34||tok.back()==(char)39)) tok=tok.substr(0,tok.size()-1); res.push_back(tok);} return res; }\n` +
                `vector<vector<int>> toIntVec2D(const string& s) { vector<vector<int>> res; int depth=0,start=-1; for(int i=0;i<(int)s.length();i++){if(s[i]=='['){depth++;if(depth==2)start=i;}else if(s[i]==']'){depth--;if(depth==1&&start!=-1){res.push_back(toIntVec(s.substr(start,i-start+1)));start=-1;}}} return res; }\n` +
                `vector<vector<string>> toStrVec2D(const string& s) { vector<vector<string>> res; int depth=0,start=-1; for(int i=0;i<(int)s.length();i++){if(s[i]=='['){depth++;if(depth==2)start=i;}else if(s[i]==']'){depth--;if(depth==1&&start!=-1){res.push_back(toStrVec(s.substr(start,i-start+1)));start=-1;}}} return res; }\n`;
                const cppMain = `\nint main() {\n${varReads}\n${callAndPrint}\n    return 0;\n}\n`;
                execCode = cppHeaders + execCode + cppMain;
            }
        } else if (lang === 'c') {
            if (!execCode.includes('int main')) {
                const funcDefMatch = execCode.match(/(?:^|\n)\s*(?:static\s+)?(?:[a-zA-Z0-9_]+\s+)*[a-zA-Z0-9_]+\s*\*?\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/m);
                const cFuncName = (funcDefMatch && funcDefMatch[1] !== 'main') ? funcDefMatch[1] : camelName;
                const sigMatch = execCode.match(new RegExp(cFuncName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\(([^{]+?)\\)\\s*\\{', 's'));
                const rawParamStr = sigMatch ? sigMatch[1] : '';
                const cParamList = rawParamStr.split(',').map(p => p.trim()).filter(Boolean);
                const retTypeMatch = execCode.match(new RegExp('(?:^|\\n)\\s*((?:static\\s+)?(?:[a-zA-Z0-9_]+\\s+)*[a-zA-Z0-9_]+\\s*\\*?)\\s*' + cFuncName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
                const retType = retTypeMatch ? retTypeMatch[1].trim() : 'int';
                const retIsPtr = retType.includes('*');
                const retIsVoid = retType.startsWith('void');

                const varDecls = varMatches.map((v, idx) => {
                    let isArr = v.val.startsWith('[');
                    let isArr2D = v.val.startsWith('[[');
                    let lineRead = `    char line_${v.name}[16384]; c_extractLine(line_${v.name}, sizeof(line_${v.name}));`;
                    if (isArr2D) return `${lineRead}\n    int ${v.name}_rows = 0;\n    int* ${v.name}_colSizes = NULL;\n    int** ${v.name} = c_parseIntArr2D(line_${v.name}, &${v.name}_rows, &${v.name}_colSizes);`;
                    if (isArr) return `${lineRead}\n    int ${v.name}_sz = 0;\n    int* ${v.name} = c_parseIntArr(line_${v.name}, &${v.name}_sz);`;
                    let isStr = v.val.startsWith('"') || v.val.startsWith("'");
                    if (isStr) return `${lineRead}\n    char* ${v.name} = line_${v.name} + 1; line_${v.name}[strlen(line_${v.name})-1] = '\\0';`;
                    let isBool = v.val === 'true' || v.val === 'false';
                    if (isBool) return `${lineRead}\n    bool ${v.name} = strcmp(line_${v.name}, "true") == 0;`;
                    let isDouble = v.val.includes('.');
                    if (isDouble) return `${lineRead}\n    double ${v.name} = atof(line_${v.name});`;
                    return `${lineRead}\n    int ${v.name} = atoi(line_${v.name});`;
                });

                const arrayParams = [];
                const array2DParams = [];
                const callArgs = [];
                for (const param of cParamList) {
                    const ptrCount = (param.match(/\*/g) || []).length;
                    const isDoublePtr = ptrCount >= 2;
                    const isPtr = ptrCount >= 1;
                    const nameM = param.match(/([a-zA-Z_][a-zA-Z0-9_]*)\s*$/);
                    if (!nameM) continue;
                    const pName = nameM[1];
                    if (/[Cc]ol[Ss]ize|[Cc]olumn[Ss]ize|return[Ss]ize|[Rr]ow[Ss]ize/i.test(pName) && isPtr) {
                        if (isDoublePtr) { varDecls.push(`    int* ${pName} = (int*)malloc(64*sizeof(int)); memset(${pName},0,64*sizeof(int));`); callArgs.push(`&${pName}`); }
                        else { varDecls.push(`    int ${pName} = 0;`); callArgs.push(`&${pName}`); }
                        continue;
                    }
                    const sizeFor2D = array2DParams.find(a => pName.toLowerCase() === a.toLowerCase() + 'size' || pName.toLowerCase() === a.toLowerCase() + 'len');
                    if (!isPtr && sizeFor2D) { varDecls.push(`    int ${pName} = ${sizeFor2D}_rows;`); callArgs.push(pName); continue; }
                    const sizeFor1D = arrayParams.find(a => pName.toLowerCase() === a.toLowerCase() + 'size' || pName.toLowerCase() === a.toLowerCase() + 'len' || pName.toLowerCase() === a.toLowerCase() + 'length');
                    if (!isPtr && sizeFor1D) { varDecls.push(`    int ${pName} = ${sizeFor1D}_sz;`); callArgs.push(pName); continue; }
                    const vm = varMatches.find(v => v.name === pName);
                    if (isDoublePtr && vm && vm.val.startsWith('[[')) { array2DParams.push(pName); callArgs.push(pName); }
                    else if (isPtr && vm && vm.val.startsWith('[')) { arrayParams.push(pName); callArgs.push(pName); }
                    else { callArgs.push(pName); }
                }

                let resultCode = "";
                if (retIsVoid) {
                    resultCode = `    ${cFuncName}(${callArgs.join(', ')});\n    printf("void\\n");`;
                } else if (retType === 'char*' || retType.includes('char *')) {
                    resultCode = `    char* __res = ${cFuncName}(${callArgs.join(', ')});\n    if (__res) printf(${sampleOut.startsWith('"') ? '"\\\"%s\\\"\\n"' : '"%s\\n"'}, __res); else printf("null\\n");`;
                } else if (retIsPtr && !retType.startsWith('struct') && !retType.startsWith('void')) {
                    let is2DOut = sampleOut.startsWith('[[');
                    // Check if returnSize is already in param list — don't add extra output-size arg
                    const hasReturnSize = cParamList.some(p => /return[Ss]ize/i.test(p));
                    if (is2DOut) {
                        const extraArgs = hasReturnSize ? '' : ', &__outRows, &__outColSizes';
                        const rowsDecl = hasReturnSize ? '' : '    int __outRows = 0;\n    int* __outColSizes = NULL;\n';
                        resultCode = `${rowsDecl}    int** __res = ${cFuncName}(${callArgs.join(', ')}${extraArgs});\n    printf("["); for(int i=0; i<__outRows; i++) { printf("["); for(int j=0; j<__outColSizes[i]; j++) { printf("%d%s", __res[i][j], j+1<__outColSizes[i]?",":""); } printf("]%s", i+1<__outRows?",":""); } printf("]\\n");`;
                    } else {
                        const extraArg = hasReturnSize ? '' : ', &__resSz';
                        const szDecl = hasReturnSize ? '' : '    int __resSz = 0;\n';
                        // Find the returnSize variable name if it exists in callArgs
                        const retSizeVar = cParamList.map((p,_i) => { const nm = p.match(/([a-zA-Z_][a-zA-Z0-9_]*)\s*$/); return nm ? nm[1] : ''; }).find(n => /return[Ss]ize/i.test(n)) || '__resSz';
                        resultCode = `${szDecl}    int* __res = ${cFuncName}(${callArgs.join(', ')}${extraArg});\n    printf("["); for(int i=0; i<${retSizeVar}; i++) printf("%d%s", __res[i], i+1<${retSizeVar}?",":""); printf("]\\n");`;
                    }
                } else {
                    if (retType === 'double' || retType === 'float') {
                        resultCode = `    double __res = (double)${cFuncName}(${callArgs.join(', ')});\n    printf("%.5f\\n", __res);`;
                    } else if (retType === 'bool' || retType === '_Bool') {
                        resultCode = `    bool __res = ${cFuncName}(${callArgs.join(', ')});\n    printf(__res ? "true\\n" : "false\\n");`;
                    } else {
                        resultCode = `    int __res = (int)${cFuncName}(${callArgs.join(', ')});\n    printf("%d\\n", __res);`;
                    }
                }

                const cHeaders = `#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n#include <math.h>\n#include <limits.h>\n#include <stdbool.h>\n\n` +
                `static char* c_extractLine(char* buf, int sz) {\n    if (fgets(buf, sz, stdin) == NULL) return NULL;\n    int len = strlen(buf);\n    while (len > 0 && (buf[len-1] == '\\n' || buf[len-1] == '\\r')) { buf[len-1] = '\\0'; len--; }\n    return buf;\n}\n` +
                `static int* c_parseIntArr(const char* s, int* sz) {\n    *sz=0; const char* ob=strchr(s,'['); const char* cb=strrchr(s,']'); if(!ob||!cb||cb<=ob) return NULL;\n    ob++; int cap=64; int* arr=(int*)malloc(cap*sizeof(int)); int tmpLen=(int)(cb-ob);\n    char* tmp=(char*)malloc(tmpLen+2); strncpy(tmp,ob,tmpLen); tmp[tmpLen]='\\0'; char* tok=strtok(tmp,",");\n    while(tok){while(*tok==' ')tok++;if(*sz>=cap){cap*=2;arr=(int*)realloc(arr,cap*sizeof(int));}arr[(*sz)++]=atoi(tok);tok=strtok(NULL,\",\");}\n    free(tmp); return arr;\n}\n` +
                `static int** c_parseIntArr2D(const char* s, int* rows, int** colSizes) {\n    *rows=0; int cap=32; int** grid=(int**)malloc(cap*sizeof(int*)); *colSizes=(int*)malloc(cap*sizeof(int)); const char* p=s; while(*p&&*p!='[') p++; if(*p=='[') p++;\n    while(*p) {\n        while(*p&&*p!='['&&*p!=']') p++; if(!*p||*p==']') break; const char* rowStart=p; int depth=0; const char* rowEnd=p;\n        while(*rowEnd){if(*rowEnd=='[')depth++;else if(*rowEnd==']'){depth--;if(depth==0){rowEnd++;break;}}rowEnd++;}\n        int rlen=(int)(rowEnd-rowStart); char* rowStr=(char*)malloc(rlen+2); strncpy(rowStr,rowStart,rlen); rowStr[rlen]='\\0';\n        int rSz=0; int* row=c_parseIntArr(rowStr,&rSz); free(rowStr);\n        if(*rows>=cap){cap*=2;grid=(int**)realloc(grid,cap*sizeof(int*));*colSizes=(int*)realloc(*colSizes,cap*sizeof(int));}\n        grid[*rows]=row; (*colSizes)[*rows]=rSz; (*rows)++; p=rowEnd;\n    }\n    return grid;\n}\n`;
                const cMain = `\nint main() {\n${varDecls.join('\n')}\n${resultCode}\n    return 0;\n}\n`;
                execCode = cHeaders + execCode + cMain;
            }
        }
    }
    
    // Phase 2: Execute Python 100% in-browser via Pyodide Web Worker (0% server load)
    if (lang.toLowerCase() === 'python' || lang.toLowerCase() === 'python3') {
        try {
            return await window.executePythonInWorker(execCode, cleanStdin || '', 3000);
        } catch (pyErr) {
            console.warn('[Coding Arena] Pyodide worker unavailable, falling back to compiler API:', pyErr.message);
        }
    }

    let apiUrl = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') 
        ? 'http://localhost:3000' 
        : 'https://skil-matrix-server.onrender.com';
        
    let createRes;
    try {
        createRes = await fetch(`${apiUrl}/api/compile`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                code: execCode,
                language: paizaLang,
                input: cleanStdin || ""
            })
        });
    } catch (netErr) {
        if (apiUrl.includes('localhost:3000')) {
            console.warn('[Coding Arena] Switching to primary cloud compiler...');
            apiUrl = 'https://skil-matrix-server.onrender.com';
            try {
                createRes = await fetch(`${apiUrl}/api/compile`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        code: execCode,
                        language: paizaLang,
                        input: cleanStdin || ""
                    })
                });
            } catch (_) {
                return await window.executeWithPiston(execCode, lang, cleanStdin);
            }
        } else {
            return await window.executeWithPiston(execCode, lang, cleanStdin);
        }
    }
    
    if (!createRes.ok) {
        // Paiza returned an HTTP error — fall back to Piston with the wrapped execCode
        console.warn('[Coding Arena] Switching to backup execution runner...');
        return await window.executeWithPiston(execCode, lang, cleanStdin);
    }
    const createData = await createRes.json();
    if (createData.error) throw new Error(createData.error);
    
    // No id = language not supported by Paiza — fall back to Piston with wrapped execCode
    if (!createData.id) {
        console.warn('[Coding Arena] Switching to backup execution runner...');
        return await window.executeWithPiston(execCode, lang, cleanStdin);
    }
    
    const id = createData.id;
    
    for (let i = 0; i < 15; i++) {
        await new Promise(r => setTimeout(r, 1000));
        const statusRes = await fetch(`${apiUrl}/api/compile/status?id=${id}`);
        const data = await statusRes.json();
        
        if (data.status === 'completed') {
            return {
                status: (data.build_exit_code !== 0 || data.exit_code !== 0) ? "1" : "0",
                program_output: data.stdout || "",
                program_error: data.stderr || "",
                compiler_error: data.build_stderr || ""
            };
        }
    }
    throw new Error("Execution timed out");
};

window.runUserCode = async function(isSubmit) {
    if (!window.currentUser || window.currentUser.isGuest || (!localStorage.getItem('auth_user_full') && !!localStorage.getItem('guest_session'))) {
        alert('Please sign in with a verified account to run or submit code.');
        return;
    }
    const btnRun = document.getElementById('btn-run-code');
    const btnSubmit = document.getElementById('btn-submit-code');
    const consoleOut = document.getElementById('ca-console');
    
    const code = editorInstance.getValue();
    const sel = document.getElementById('ca-lang');
    const lang = sel.value;
    const langName = sel.options[sel.selectedIndex].text;
    const ver = sel.options[sel.selectedIndex].getAttribute('data-ver');

    const isSandbox = window.caActiveProblemIndex === -1;

    if (btnRun) {
        btnRun.disabled = true;
        btnRun.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin" style="font-size: 11px;"></i> ${isSubmit ? 'Running...' : 'Running...'}`;
    }
    if (btnSubmit) {
        btnSubmit.disabled = true;
        if (isSubmit) btnSubmit.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin" style="font-size: 11px;"></i> Submitting...`;
    }
    
    // Automatically switch to Console Output tab
    if (window.switchConsoleTab) window.switchConsoleTab('console');
    
    if (typeof gtag === 'function') {
        const currentProb = (typeof codingProblems !== 'undefined' && window.caActiveProblemIndex !== null && window.caActiveProblemIndex !== -1) ? codingProblems[window.caActiveProblemIndex] : null;
        gtag('event', isSubmit ? 'coding_submit_code' : 'coding_run_code', {
            problem_id: currentProb ? (currentProb.id || (window.caActiveProblemIndex + 1)) : 'sandbox',
            problem_title: currentProb ? currentProb.title : 'Sandbox',
            language: langName
        });
    }

    const ensureConsoleStyles = () => {
        if (!document.getElementById('ca-console-anim-styles')) {
            const st = document.createElement('style');
            st.id = 'ca-console-anim-styles';
            st.textContent = `
                @keyframes caSlideUp { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
                @keyframes caShimmer { 0% { transform: translateX(-100%); } 100% { transform: translateX(250%); } }
                @keyframes caGlowPulse { 0%, 100% { box-shadow: 0 0 0 1px rgba(16,185,129,0.28), 0 8px 24px rgba(16,185,129,0.08); } 50% { box-shadow: 0 0 0 1px rgba(16,185,129,0.5), 0 8px 28px rgba(16,185,129,0.16); } }
                .ca-anim-card { animation: caSlideUp 0.24s cubic-bezier(0.16, 1, 0.3, 1) both; }
                .ca-verdict-glow { animation: caSlideUp 0.26s cubic-bezier(0.16, 1, 0.3, 1) both, caGlowPulse 2.4s ease-in-out infinite; }
            `;
            document.head.appendChild(st);
        }
    };
    ensureConsoleStyles();

    const loadingStepLabel = isSandbox
        ? 'Executing in Sandbox'
        : (isSubmit ? 'Evaluating Submission & Edge Cases' : 'Compiling & Running Sample Cases');
    consoleOut.innerHTML = `
        <div class="ca-anim-card" style="background:linear-gradient(145deg,rgba(24,24,27,0.92),rgba(9,9,11,0.98)); border:1px solid rgba(255,255,255,0.09); border-radius:12px; padding:14px 16px;">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:10px;">
                <div style="display:flex; align-items:center; gap:9px; color:#f4f4f5; font-size:13px; font-weight:600;">
                    <i class="fa-solid fa-circle-notch fa-spin" style="color:#fbbf24; font-size:13px;"></i>
                    <span>${loadingStepLabel}...</span>
                </div>
                <span style="font-size:11px; color:#a1a1aa; background:rgba(255,255,255,0.06); padding:2px 8px; border-radius:99px;">${langName}</span>
            </div>
            <div style="height:3px; width:100%; background:rgba(255,255,255,0.06); border-radius:99px; overflow:hidden; position:relative;">
                <div style="height:100%; width:42%; background:linear-gradient(90deg,transparent,#fbbf24,#38bdf8,transparent); border-radius:99px; animation:caShimmer 1.2s ease-in-out infinite;"></div>
            </div>
        </div>`;

    if (isSandbox) {
        try {
            const sbStart = performance.now();
            const customStdin = document.getElementById('ca-custom-input')?.value || '';
            const data = await window.executeWithPaiza(code, lang, customStdin);
            const sbMs = data.runtime_ms || Math.max(1, Math.round(performance.now() - sbStart));
            const escHtml = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');

            if (data.status !== "0" && !data.program_output) {
                const errMsg = escHtml(data.compiler_error || data.program_error || 'Unknown Error');
                consoleOut.innerHTML = `
                    <div class="ca-anim-card" style="background:#0b0d12; border:1px solid rgba(255,255,255,0.09); border-left:3px solid #f87171; border-radius:10px; padding:10px 14px;">
                        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
                            <span style="color:#f87171;font-weight:700;font-size:13px;"><i class="fa-solid fa-triangle-exclamation" style="margin-right:6px;"></i>Compile / Runtime Error</span>
                            <span style="color:#71717a;font-size:11px;">${langName}</span>
                        </div>
                        <div style="color:#fca5a5;font-size:12px;font-family:monospace;line-height:1.5;max-height:125px;overflow-y:auto;">${errMsg}</div>
                    </div>`;
            } else {
                const outStr = (data.program_output || "").trim();
                const errStr = (data.program_error || "").trim();
                const bodyHtml = errStr
                    ? `<div style="color:#fca5a5;font-size:12px;font-family:monospace;line-height:1.5;max-height:125px;overflow-y:auto;">${escHtml(errStr)}</div>`
                    : (outStr
                        ? `<div style="color:#e4e4e7;font-size:12.5px;font-family:monospace;line-height:1.5;background:#12151e;border:1px solid rgba(255,255,255,0.06);border-radius:7px;padding:8px 11px;max-height:125px;overflow-y:auto;">${escHtml(outStr)}</div>`
                        : `<div style="color:#71717a;font-size:12px;font-style:italic;">(Program finished with no output)</div>`);
                consoleOut.innerHTML = `
                    <div class="ca-anim-card" style="background:#0b0d12; border:1px solid rgba(255,255,255,0.09); border-left:3px solid ${errStr ? '#f87171' : '#34d399'}; border-radius:10px; padding:10px 14px; display:flex; flex-direction:column; gap:8px;">
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                            <div style="display:flex;align-items:center;gap:7px;">
                                <i class="fa-solid ${errStr ? 'fa-circle-xmark' : 'fa-circle-check'}" style="color:${errStr ? '#f87171' : '#34d399'};font-size:13px;"></i>
                                <span style="color:${errStr ? '#f87171' : '#34d399'};font-weight:700;font-size:13.5px;">${errStr ? 'Execution Error' : 'Executed Successfully'}</span>
                            </div>
                            <div style="display:flex;align-items:center;gap:6px;">
                                <span style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.08);color:#e4e4e7;font-size:11px;font-weight:600;padding:2px 8px;border-radius:6px;">${sbMs} ms</span>
                                <span style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.08);color:#a1a1aa;font-size:11px;font-weight:600;padding:2px 8px;border-radius:6px;">${langName}</span>
                            </div>
                        </div>
                        ${bodyHtml}
                    </div>`;
            }
        } catch (e) {
            consoleOut.innerHTML = `<div class="ca-anim-card" style="color:#f87171;padding:10px 14px;background:#0b0d12;border:1px solid rgba(239,68,68,0.28);border-radius:10px;">Unable to reach the code execution service right now.</div>`;
        }
        if (btnRun) {
            btnRun.disabled = false;
            btnRun.innerHTML = `<i class="fa-solid fa-play" style="font-size: 11px;"></i> Run Code`;
        }
        if (btnSubmit) {
            btnSubmit.disabled = false;
            btnSubmit.innerHTML = `<i class="fa-solid fa-cloud-arrow-up" style="font-size: 11px;"></i> Submit`;
        }
        return;
    }

    const problem = codingProblems[window.caActiveProblemIndex];

    let passedAll = true;
    let consoleLog = "";
    let passedPillsHtml = "";
    let totalRuntimeMs = 0;

    // Test cases sequentially
    for (let i = 0; i < problem.testCases.length; i++) {
        const tc = problem.testCases[i];
        
        try {
            const tcInput = tc.input !== undefined ? tc.input : (tc.i !== undefined ? tc.i : '');
            const tcOutput = tc.output !== undefined ? tc.output : (tc.o !== undefined ? tc.o : '');
            const tcStart = performance.now();
            const data = await window.executeWithPaiza(code, lang, tcInput);
            if (!data.runtime_ms) data.runtime_ms = Math.max(1, Math.round(performance.now() - tcStart));
            totalRuntimeMs += Number(data.runtime_ms || 0);
            
            if (data.status !== "0" && !data.program_output) {
                const errText = (data.compiler_error || data.program_error || 'Unknown Error').replace(/\n/g, '<br>');
                consoleLog += `<div class="ca-anim-card" style="background:rgba(239,68,68,0.08); border:1px solid rgba(239,68,68,0.28); padding:12px 14px; border-radius:10px; color:#fca5a5; margin-top:8px; font-family:monospace; font-size:12px;"><div style="display:flex;align-items:center;gap:8px;color:#f87171;font-weight:700;margin-bottom:6px;"><i class="fa-solid fa-triangle-exclamation"></i><span>Test Case #${i+1} · Compilation / Runtime Error</span></div><div style="line-height:1.55;white-space:pre-wrap;">${errText}</div></div>`;
                passedAll = false;
                break;
            }

            const outStr = (data.program_output || "").trim();
            const errStr = (data.program_error || "").trim();

            if (errStr) {
                consoleLog += `<div class="ca-anim-card" style="background:rgba(239,68,68,0.08); border:1px solid rgba(239,68,68,0.28); padding:12px 14px; border-radius:10px; color:#fca5a5; margin-top:8px; font-family:monospace; font-size:12px;"><div style="display:flex;align-items:center;gap:8px;color:#f87171;font-weight:700;margin-bottom:6px;"><i class="fa-solid fa-triangle-exclamation"></i><span>Test Case #${i+1} · Runtime Error</span></div><div style="line-height:1.55;white-space:pre-wrap;">${errStr.replace(/\n/g, '<br>')}</div></div>`;
                passedAll = false;
                break;
            }

            // --- Robust output comparison (normalizes Python True/False/None + JSON spacing) ---
            function normalizeOutput(s) {
                s = String(s).trim();
                if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) s = s.slice(1, -1);
                if (s === 'True') s = 'true';
                else if (s === 'False') s = 'false';
                else if (s === 'None') s = 'null';
                s = s.replace(/\bTrue\b/g, 'true').replace(/\bFalse\b/g, 'false').replace(/\bNone\b/g, 'null');
                s = s.replace(/\[\s+/g, '[').replace(/\s+\]/g, ']').replace(/,\s+/g, ',').replace(/\s+,/g, ',');
                return s.trim();
            }
            function outputsMatch(got, expected) {
                const g = normalizeOutput(got), e = normalizeOutput(expected);
                if (g === e) return true;
                const ng = Number(g), ne = Number(e);
                if (!isNaN(ng) && !isNaN(ne) && g !== '' && e !== '') return Math.abs(ng - ne) < 1e-4;
                try {
                    const pg = JSON.parse(g), pe = JSON.parse(e);
                    if (JSON.stringify(pg) === JSON.stringify(pe)) return true;
                    if (Array.isArray(pg) && Array.isArray(pe) && pg.length === pe.length) {
                        const sortInner = arr => arr.map(x => Array.isArray(x) ? [...x].sort().join(',') : String(x)).sort().join('|');
                        if (sortInner(pg) === sortInner(pe)) return true;
                    }
                } catch(e2) {}
                return false;
            }

            if (outputsMatch(outStr, tcOutput)) {
                const msText = data.runtime_ms ? `${data.runtime_ms}ms` : '1ms';
                passedPillsHtml += `<div class="ca-anim-card" style="animation-delay:${i * 40}ms; background:#13161d; border:1px solid rgba(255,255,255,0.08); padding:4px 9px; border-radius:6px; color:#e4e4e7; font-family:monospace; font-size:11.5px; display:inline-flex; align-items:center; gap:5px;"><i class="fa-solid fa-check" style="color:#34d399;font-size:10px;"></i><span>Case ${i+1}</span><span style="color:#71717a;font-size:10px;">${msText}</span></div>`;
                consoleLog = `<div style="display:flex;flex-wrap:wrap;gap:6px;">${passedPillsHtml}</div>`;
                if (i + 1 < problem.testCases.length) {
                    consoleOut.innerHTML = consoleLog + `<div style="display:flex;align-items:center;gap:8px;color:#a1a1aa;font-size:11.5px;margin-top:8px;"><i class="fa-solid fa-circle-notch fa-spin" style="color:#fbbf24;"></i><span>Running Case ${i+2} of ${problem.testCases.length}...</span></div>`;
                }
            } else {
                const curProblemId = problem.id || (window.caActiveProblemIndex + 1);
                const loadedMeta = window._caLoadedOptimalMeta;
                const isLoadedOptimal = loadedMeta && loadedMeta.problemId === curProblemId && loadedMeta.lang === lang && editorInstance && editorInstance.getValue().trim() === loadedMeta.code;
                const safeHint = `Failed Case #${i + 1} (Input: ${String(tcInput).slice(0, 140)}): Expected ${String(tcOutput).slice(0, 80)}, but previous code returned ${String(outStr).slice(0, 80)}.`.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
                const regenBtnHtml = isLoadedOptimal
                    ? `<div style="margin-top:8px;"><button type="button" onclick="window.loadSolutionTemplate({ forceRefresh: true, previousWrongHint: '${safeHint}' })" style="background:rgba(245,158,11,0.16); border:1px solid rgba(251,191,36,0.45); color:#fde68a; padding:5px 12px; border-radius:7px; font-size:11.5px; font-weight:600; cursor:pointer; display:inline-flex; align-items:center; gap:6px;"><i class="fa-solid fa-wand-magic-sparkles"></i><span>Fix &amp; Regenerate Optimal Solution</span></button></div>`
                    : '';
                const failCard = `<div class="ca-anim-card" style="background:rgba(239,68,68,0.08); border:1px solid rgba(239,68,68,0.28); padding:10px 14px; border-radius:10px; color:#f87171; margin-top:8px; font-family:monospace;"><div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;font-weight:700;font-size:12.5px;"><i class="fa-solid fa-circle-xmark"></i><span>Wrong Answer on Case #${i+1}</span></div><div style="font-size:11.5px;color:#cbd5e1;line-height:1.6;">Expected: <code style="color:#34d399;background:rgba(16,185,129,0.12);padding:1px 6px;border-radius:4px;">${tcOutput}</code> &nbsp;·&nbsp; Output: <code style="color:#f87171;background:rgba(239,68,68,0.12);padding:1px 6px;border-radius:4px;">${outStr}</code></div>${regenBtnHtml}</div>`;
                consoleLog = (passedPillsHtml ? `<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:6px;">${passedPillsHtml}</div>` : '') + failCard;
                passedAll = false;
                break;
            }

        } catch (e) {
            consoleLog += `<div style="color: #ff4757; margin-top: 10px;">Unable to reach the code execution service right now. Please try again in a moment.</div>`;
            passedAll = false;
            break;
        }
    }

    if (passedAll) {
        const currentLevel = (window.currentUser?.current_coding_level || 1);
        const todayIdx = currentLevel - 1;
        const isToday = window.caActiveProblemIndex === todayIdx;
        // Contest override: isToday for XP awarding is false for contest problems
        const isContestMode = !!window.caIsContestProblem;

        const verdictTitle = isSubmit ? 'Accepted' : 'Sample Cases Passed';
        const verdictSub = isSubmit
            ? `All ${problem.testCases.length}/${problem.testCases.length} verified cases passed`
            : `${problem.testCases.length}/${problem.testCases.length} sample cases passed · Ready to Submit`;
        const optTime = problem.optimalComplexity?.time || 'O(N)';
        const optSpace = problem.optimalComplexity?.space || 'O(1)';
        const verdictBanner = `
            <div class="ca-anim-card" style="background:linear-gradient(180deg,#0d1017 0%,#080a0f 100%); border:1px solid rgba(255,255,255,0.09); border-left:3px solid #34d399; border-radius:10px; padding:11px 14px; display:flex; flex-direction:column; gap:9px; box-shadow:0 8px 24px rgba(0,0,0,0.45);">
                <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px;">
                    <div style="display:flex; align-items:center; gap:8px;">
                        <span style="width:20px;height:20px;border-radius:6px;background:rgba(52,211,153,0.14);display:inline-flex;align-items:center;justify-content:center;color:#34d399;font-size:11px;"><i class="fa-solid fa-check"></i></span>
                        <span style="color:#34d399;font-weight:800;font-size:14.5px;letter-spacing:-0.01em;">${verdictTitle}</span>
                        <span style="color:#71717a;font-size:11.5px;font-family:sans-serif;">· ${verdictSub}</span>
                    </div>
                    <span style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.09);color:#d4d4d8;font-size:10.5px;font-weight:600;padding:2px 8px;border-radius:6px;">${langName}</span>
                </div>
                <div style="display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:7px;">
                    <div style="background:#12151e;border:1px solid rgba(255,255,255,0.06);border-radius:7px;padding:6px 9px;">
                        <div style="font-size:9px;color:#71717a;text-transform:uppercase;letter-spacing:0.6px;">Test Cases</div>
                        <div style="font-size:12px;color:#34d399;font-weight:700;font-family:monospace;">${problem.testCases.length} / ${problem.testCases.length}</div>
                    </div>
                    <div style="background:#12151e;border:1px solid rgba(255,255,255,0.06);border-radius:7px;padding:6px 9px;">
                        <div style="font-size:9px;color:#71717a;text-transform:uppercase;letter-spacing:0.6px;">Runtime</div>
                        <div style="font-size:12px;color:#f4f4f5;font-weight:700;font-family:monospace;">${totalRuntimeMs || 1} ms</div>
                    </div>
                    <div style="background:#12151e;border:1px solid rgba(255,255,255,0.06);border-radius:7px;padding:6px 9px;">
                        <div style="font-size:9px;color:#71717a;text-transform:uppercase;letter-spacing:0.6px;">Target Time</div>
                        <div style="font-size:12px;color:#e4e4e7;font-weight:700;font-family:monospace;">${optTime}</div>
                    </div>
                    <div style="background:#12151e;border:1px solid rgba(255,255,255,0.06);border-radius:7px;padding:6px 9px;">
                        <div style="font-size:9px;color:#71717a;text-transform:uppercase;letter-spacing:0.6px;">Target Space</div>
                        <div style="font-size:12px;color:#e4e4e7;font-weight:700;font-family:monospace;">${optSpace}</div>
                    </div>
                </div>
                ${consoleLog}
            </div>`;
        consoleOut.innerHTML = verdictBanner;
        
        // --- Populate Submissions View ---
        if (isSubmit) {
            let wasAlreadySolved = false;
            if (window.caActiveProblemIndex !== null) {
                wasAlreadySolved = (window.caSolvedProblems || []).includes(window.caActiveProblemIndex);
            }
            
            const isPracticeMode = isContestMode;
            let awardedXp = 0;
            let contestResult = null;
            if (isContestMode && window.caContestQi !== null && window.caMarkContestSolved) {
                contestResult = await window.caMarkContestSolved(window.caContestQi, { skipTabReload: true });
                awardedXp = contestResult ? (contestResult.finalXp || 0) : 0;
            } else if (!isPracticeMode) {
                if (!wasAlreadySolved) {
                    awardedXp = problem.xp || 100;
                } else if (window.caActiveProblemIndex === window.caTodayIdx) {
                    const myId = window.currentUser?.id || 'me';
                    const todayStr = new Date().toDateString();
                    if (localStorage.getItem('ca_daily_last_date_' + myId) !== todayStr) {
                        awardedXp = 20;
                    }
                }
            }

            if (isContestMode && awardedXp > 0) {
                consoleOut.innerHTML += `<div style="color: #fbbf24; margin-top: 8px; font-weight: 700; font-size: 13px;">🏆 Contest Question Solved! +${awardedXp} XP awarded${contestResult?.bonusAwarded ? ' (Includes +200 Bonus XP!)' : ''}.</div>`;
            }

            const subsDiv = document.getElementById('ca-subs-list');
            if (subsDiv) {
                if (subsDiv.innerHTML.includes('No historical submissions found')) {
                    subsDiv.innerHTML = '';
                }
                const now = new Date();
                const timeStr = now.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit', second:'2-digit'});
                
                const newEntry = `
                    <div style="background: rgba(46, 213, 115, 0.1); border: 1px solid rgba(46, 213, 115, 0.2); border-radius: 8px; padding: 16px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: center; animation: caFadeIn 0.3s ease;">
                        <div>
                            <div style="color: #2ed573; font-weight: bold; font-size: 16px; margin-bottom: 4px;">${isContestMode ? 'Accepted (Contest)' : 'Accepted'}</div>
                            <div style="font-size: 12px; color: #8c8c8c;">Language: <span style="color:#d4d4d4; font-weight:600;">${langName}</span> &nbsp;|&nbsp; ${timeStr}</div>
                        </div>
                        <div style="text-align: right;">
                            <div style="color: #eff1f6; font-weight: 600;">Score: +${awardedXp} XP</div>
                            <div style="font-size: 12px; color: #8c8c8c;">Time: ${totalRuntimeMs || 1}ms</div>
                        </div>
                    </div>
                `;
                subsDiv.insertAdjacentHTML('afterbegin', newEntry);
                document.getElementById('ca-tab-subs').style.color = '#2ed573';
                
                const btnSubmit = document.getElementById('btn-submit-code');
                if (btnSubmit) btnSubmit.style.display = 'none';
            }

            if (window.currentUser && window.currentUser.id) {
                const subKey = `ca_subs_${window.currentUser.id}_${window.caActiveProblemIndex}`;
                let pastSubs = JSON.parse(localStorage.getItem(subKey) || "[]");
                
                const now = new Date();
                const localTimeStr = now.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit', second:'2-digit'});
                
                pastSubs.unshift({
                    status: isContestMode ? 'Accepted (Contest)' : 'Accepted',
                    statusColor: '#2ed573',
                    lang: langName,
                    time: localTimeStr,
                    xp: awardedXp,
                    ms: totalRuntimeMs || 1
                });
                localStorage.setItem(subKey, JSON.stringify(pastSubs));
            }

            // Non-blocking sync to Cloudflare D1 Worker (when CA_CLOUDFLARE_API is configured)
            if (window.CA_CLOUDFLARE_API) {
                (async () => {
                    try {
                        let fbUser = window.firebaseServices?.auth?.currentUser || null;
                        if (!fbUser) {
                            const { auth } = await import('./firebase-config.js?v=6.0');
                            fbUser = auth?.currentUser || null;
                        }
                        const idToken = fbUser ? await fbUser.getIdToken() : null;
                        if (!idToken) return;
                        await fetch(`${window.CA_CLOUDFLARE_API.replace(/\/$/, '')}/api/arena/submit`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${idToken}` },
                            body: JSON.stringify({
                                problemId: problem.id || (window.caActiveProblemIndex + 1),
                                language: lang,
                                status: 'Accepted',
                                passedCases: problem.testCases.length,
                                totalCases: problem.testCases.length,
                                runtimeMs: totalRuntimeMs || 1,
                                code,
                                xpAward: awardedXp,
                                difficulty: problem.difficulty || 'Easy',
                                college: window.currentUser?.collegeName || window.currentUser?.college || ''
                            })
                        });
                    } catch (cfErr) { console.warn('[Coding Arena] Cloudflare D1 sync skipped:', cfErr.message); }
                })();
            }

            await handleProblemSolved(isPracticeMode, awardedXp, contestResult ? { isContest: true, ...contestResult, contestQi: window.caContestQi } : null);
            if (isContestMode) {
                window.caIsContestProblem = false;
                window.caContestQi = null;
            }
        } else if (isContestMode) {
            const qi = window.caContestQi;
            const cBase = (qi !== null && window.CA_CONTEST_XP_DIST) ? (window.CA_CONTEST_XP_DIST[qi] || 30) : 30;
            const cFinal = window.checkCaIsPremium() ? cBase * 2 : cBase;
            consoleOut.innerHTML += `<div style="margin-top:0.5rem; color: var(--text-dim);">Code passed! Click 'Submit' to claim +${cFinal} Contest XP.</div>`;
        } else {
            let pXp = (window.caActiveProblemIndex === window.caTodayIdx) ? 20 : (problem.xp || 100);
            if (!window.caSolvedProblems.includes(window.caActiveProblemIndex) || window.caActiveProblemIndex === window.caTodayIdx) {
                consoleOut.innerHTML += `<div style="margin-top:0.5rem; color: var(--text-dim);">Code passed! Click 'Submit' to claim +${pXp} XP and add to solved problems.</div>`;
            } else {
                consoleOut.innerHTML += `<div style="margin-top:0.5rem; color: var(--text-dim);">Code passed! (Already solved, +0 XP).</div>`;
            }
        }
    } else {
        consoleOut.innerHTML = consoleLog + `<div style="color: #ff4757; margin-top: 15px; font-weight:bold; font-size: 15px;">✗ Some Test Cases Failed. Keep trying! Check your logic.</div>`;
        
        // --- Populate Submissions View for Failure ---
        if (isSubmit) {
            const subsDiv = document.getElementById('ca-subs-list');
            if (subsDiv) {
                if (subsDiv.innerHTML.includes('No historical submissions found')) {
                    subsDiv.innerHTML = '';
                }
                const now = new Date();
                const timeStr = now.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit', second:'2-digit'});
                
                const newEntry = `
                    <div style="background: rgba(255, 71, 87, 0.1); border: 1px solid rgba(255, 71, 87, 0.2); border-radius: 8px; padding: 16px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: center; animation: caFadeIn 0.3s ease;">
                        <div>
                            <div style="color: #ff4757; font-weight: bold; font-size: 16px; margin-bottom: 4px;">Wrong Answer / Error</div>
                            <div style="font-size: 12px; color: #8c8c8c;">Language: <span style="color:#d4d4d4; font-weight:600;">${langName}</span> &nbsp;|&nbsp; ${timeStr}</div>
                        </div>
                        <div style="text-align: right;">
                            <div style="color: #eff1f6; font-weight: 600;">Score: +0 XP</div>
                            <div style="font-size: 12px; color: #8c8c8c;">Review Test Cases</div>
                        </div>
                    </div>
                `;
                subsDiv.insertAdjacentHTML('afterbegin', newEntry);
                const tabSubs = document.getElementById('ca-tab-subs');
                if (tabSubs) tabSubs.style.color = '#ff4757';
                
                // Save failure to localStorage
                if (window.currentUser && window.currentUser.id) {
                    const subKey = `ca_subs_${window.currentUser.id}_${window.caActiveProblemIndex}`;
                    let pastSubs = JSON.parse(localStorage.getItem(subKey) || "[]");
                    pastSubs.unshift({
                        status: 'Wrong Answer / Error',
                        statusColor: '#ff4757',
                        lang: langName,
                        time: timeStr,
                        xp: 0,
                        ms: 'N/A'
                    });
                    localStorage.setItem(subKey, JSON.stringify(pastSubs));
                }
            }
        }
    }

    if (btnRun) {
        btnRun.disabled = false;
        btnRun.innerHTML = `<i class="fa-solid fa-play" style="font-size: 11px;"></i> Run Code`;
    }
    if (btnSubmit) {
        btnSubmit.disabled = false;
        btnSubmit.innerHTML = `<i class="fa-solid fa-cloud-arrow-up" style="font-size: 11px;"></i> Submit`;
    }
}

async function handleProblemSolved(isPractice = false, awardedXp = 0, contestInfo = null) {
    try {
        const isContest = !!(contestInfo && contestInfo.isContest);
        const baseAwardedXp = Math.max(0, Number(awardedXp || 0));
        if (!isContest && window.checkCaIsPremium() && awardedXp > 0) {
            awardedXp = awardedXp * 2;
        }
        if (window.caActiveProblemIndex !== null && window.caActiveProblemIndex !== -1) {
            window.caSolvedProblems = window.caSolvedProblems || [];
            if (!window.caSolvedProblems.includes(window.caActiveProblemIndex)) {
                window.caSolvedProblems.push(window.caActiveProblemIndex);
                const myId = window.currentUser?.id || 'me';
                try {
                    localStorage.setItem('ca_solved_problems_' + myId, JSON.stringify(window.caSolvedProblems));
                    caCloudFetch('/api/arena/sync-state', {
                        method: 'POST',
                        body: JSON.stringify({ solved_ids: window.caSolvedProblems })
                    }).catch(() => {});
                } catch(e) {}
            }
            // Live-inject green Solved badge into the title without re-render
            const titleEl = document.querySelector('#ca-view-desc h2');
            if (titleEl && !titleEl.querySelector('.ca-solved-badge')) {
                const badge = document.createElement('span');
                badge.className = 'ca-solved-badge';
                badge.style.cssText = 'display:inline-flex;align-items:center;gap:4px;background:rgba(46,213,115,0.15);border:1px solid rgba(46,213,115,0.4);color:#2ed573;font-size:12px;font-weight:600;padding:2px 10px;border-radius:100px;vertical-align:middle;animation:fadeIn 0.4s ease;';
                badge.innerHTML = `<i class="fa-solid fa-circle-check" style="font-size:11px;"></i> Solved`;
                titleEl.appendChild(badge);
            }
        }
        
        const todayStr = new Date().toDateString();
        const myId = window.currentUser?.id || 'me';
        
        // Mark Daily Problem as done if applicable
        if (!isPractice && awardedXp > 0 && window.caActiveProblemIndex === window.caTodayIdx) {
            try { localStorage.setItem('ca_daily_last_date_' + myId, todayStr); } catch(e) {}
        }

        let newStreak = 0;
        let newMax = 0;
        let newXP = awardedXp;
        let newLevel = 2;

        if (!isPractice && window.currentUser && (window.currentUser.id || window.currentUser.uid) && awardedXp >= 0) {
            const d1Progress = await caCloudFetch('/api/arena/progress', { method: 'GET' }).catch(() => null);
            const userStats = d1Progress?.progress || null;
            
            newStreak = Number(userStats ? userStats.streak : (window.currentUser.coding_streak || 0));
            if (!userStats || userStats.last_coding_date !== todayStr) {
                newStreak += 1;
            }
            newMax = Math.max(newStreak, Number(userStats?.max_streak || 0));
            const baseXP = Math.max(Number(userStats?.xp || 0), Number(window.currentUser?.coding_xp || 0));
            newXP = baseXP + awardedXp;
            newLevel = Math.max(
                Number(userStats?.current_level || 1),
                Number(window.currentUser?.current_coding_level || 1),
                (window.caSolvedProblems ? window.caSolvedProblems.length : 0) + 1
            );

            const myName = window.currentUser?.name || window.currentUser?.displayName || window.currentUser?.user_metadata?.full_name || window.currentUser?.email?.split('@')[0] || 'Scholar';
            const myCollege = window.currentUser?.user_metadata?.college || window.currentUser?.collegeName || window.currentUser?.college || '';

            const solvedList = window.caSolvedProblems || [];
            let easyCnt = 0, medCnt = 0, hardCnt = 0;
            if (typeof codingProblems !== 'undefined' && Array.isArray(codingProblems)) {
                const solvedSet = new Set(solvedList);
                for (const cp of codingProblems) {
                    if (solvedSet.has(cp.id)) {
                        if (cp.difficulty === 'Easy') easyCnt++;
                        else if (cp.difficulty === 'Medium') medCnt++;
                        else if (cp.difficulty === 'Hard') hardCnt++;
                    }
                }
            }

            const activeProbDiff = (window.caActiveProblemIndex !== null && window.caActiveProblemIndex !== -1 && typeof codingProblems !== 'undefined' && codingProblems[window.caActiveProblemIndex])
                ? String(codingProblems[window.caActiveProblemIndex].difficulty || 'medium').toLowerCase()
                : 'medium';
            await caCloudFetch('/api/arena/sync-state', {
                method: 'POST',
                body: JSON.stringify({
                    name: myName,
                    avatar: window.currentUser.photo || '',
                    college: myCollege,
                    difficulty: activeProbDiff,
                    monthlySolvedId: (window.caActiveProblemIndex !== null && window.caActiveProblemIndex !== -1) ? window.caActiveProblemIndex : undefined
                })
            }).catch((err) => { console.warn('Arena sync-state warning:', err?.message || err); });
            syncCodingStatsToMainDb(newXP, newStreak, newLevel);
            // Update global state locally so UI stays in sync
            if (window.currentUser) {
                window.currentUser.current_coding_level = newLevel;
                window.currentUser.coding_xp = newXP;
                window.currentUser.coding_streak = newStreak;
                try { localStorage.setItem('auth_user_full', JSON.stringify(window.currentUser)); } catch(_) {}
            }
            if (window._caUserStatsCache?.userStats) {
                window._caUserStatsCache.userStats.coding_xp = newXP;
                window._caUserStatsCache.userStats.coding_streak = newStreak;
                window._caUserStatsCache.userStats.current_coding_level = newLevel;
            }
            window._caLastUserFetchAt = 0;
            if (window.fetchCaLeaderboard) window.fetchCaLeaderboard(true);
        } else if (isContest) {
            newStreak = Number(window.currentUser?.coding_streak || 0);
            newXP = Number(window.currentUser?.coding_xp || 0);
            const contestBaseXp = Math.max(0, Number(contestInfo?.baseXp || 0));
            const contestProblemId = (window.caActiveProblemIndex !== null && window.caActiveProblemIndex !== -1)
                ? window.caActiveProblemIndex
                : undefined;
            if (window.currentUser && (window.currentUser.id || window.currentUser.uid) && !contestInfo?.alreadySolved && (contestProblemId !== undefined || contestBaseXp > 0)) {
                const myName = window.currentUser?.name || window.currentUser?.displayName || window.currentUser?.user_metadata?.full_name || window.currentUser?.email?.split('@')[0] || 'Scholar';
                const myCollege = window.currentUser?.user_metadata?.college || window.currentUser?.collegeName || window.currentUser?.college || '';
                const contestProbDiff = (contestProblemId !== undefined && typeof codingProblems !== 'undefined' && codingProblems[contestProblemId])
                    ? String(codingProblems[contestProblemId].difficulty || 'medium').toLowerCase()
                    : 'medium';
                await caCloudFetch('/api/arena/sync-state', {
                    method: 'POST',
                    body: JSON.stringify({
                        name: myName,
                        avatar: window.currentUser.photo || '',
                        college: myCollege,
                        difficulty: contestProbDiff,
                        monthlySolvedId: contestProblemId
                    })
                }).catch((err) => { console.warn('Contest sync-state warning:', err?.message || err); });
            }
            window._caLastUserFetchAt = 0;
            if (window.fetchCaLeaderboard) window.fetchCaLeaderboard(true);
        }

        // Party Popper using Canvas Confetti
        try {
            const fireConfetti = () => {
                var defaults = { zIndex: 999999, origin: { y: 0.6 } };

                function fire(particleRatio, opts) {
                    confetti(Object.assign({}, defaults, opts, {
                        particleCount: Math.floor(250 * particleRatio)
                    }));
                }

                // A single massive, high-speed burst that covers the screen
                fire(0.25, { spread: 26, startVelocity: 55 });
                fire(0.2, { spread: 60 });
                fire(0.35, { spread: 100, decay: 0.91, scalar: 0.8 });
                fire(0.1, { spread: 120, startVelocity: 25, decay: 0.92, scalar: 1.2 });
                fire(0.1, { spread: 120, startVelocity: 45 });
            };

            if (typeof confetti === 'undefined') {
                const confettiScript = document.createElement('script');
                confettiScript.src = 'https://cdn.jsdelivr.net/npm/canvas-confetti@1.6.0/dist/confetti.browser.min.js';
                confettiScript.onload = fireConfetti;
                document.head.appendChild(confettiScript);
            } else {
                fireConfetti();
            }
        } catch(e) {
            console.error("Confetti Error:", e);
        }

        // Show a beautiful completion popup on the screen instead of kicking them out
        const container = document.querySelector('.coding-arena-container');
        if (container) {
            const pTitle = (window.caCodingProblems && window.caActiveProblemIndex !== null && window.caCodingProblems[window.caActiveProblemIndex]) ? window.caCodingProblems[window.caActiveProblemIndex].title : 'the problem';
            const popup = document.createElement('div');
            popup.style = `
                position: absolute;
                top: 0; left: 0; right: 0; bottom: 0;
                background: rgba(0,0,0,0.85);
                display: flex;
                align-items: center;
                justify-content: center;
                z-index: 1000;
                backdrop-filter: blur(10px);
                animation: caFadeIn 0.5s ease;
            `;
            const contestDoneObj = (window._caMonthlyContest && window._caMonthlyContest.done) ? window._caMonthlyContest.done : {};
            const contestDoneCnt = [0, 1, 2, 3, 4].filter(idx => !!contestDoneObj[idx]).length;
            const modalHeading = isContest
                ? (contestInfo.allDone ? 'Monthly Contest Complete!' : 'Contest Problem Solved!')
                : (isPractice ? 'Practice Completed!' : 'Problem Solved!');
            const modalSubtitle = isContest
                ? (contestInfo.bonusAwarded
                    ? `All 5 Monthly Contest problems solved in <b>${pTitle}</b>! +200 Bonus XP unlocked.`
                    : `Great job! Contest question <b>Q${(contestInfo.contestQi ?? 0) + 1} · ${pTitle}</b> recorded (${contestDoneCnt}/5 completed).`)
                : `Excellent work! You successfully solved <b>${pTitle}</b>.`;
            const displayModalXp = isContest ? awardedXp : (isPractice ? 0 : awardedXp);
            const secondBoxLabel = isContest ? 'Contest Progress' : 'Streak';
            const secondBoxVal = isContest ? `${contestDoneCnt}/5` : `${newStreak} 🔥`;
            const returnBtnLabel = isContest ? 'Return to Contest' : 'Return to Menu';

            popup.innerHTML = `
                <div style="background: #0a0a0a; border: 1px solid rgba(255,255,255,0.12); border-radius: 20px; padding: 36px; text-align: center; max-width: 420px; box-shadow: 0 24px 50px rgba(0,0,0,0.7); transform: translateY(20px); animation: caSlideUp 0.5s ease forwards;">
                    <div style="font-size: 56px; margin-bottom: 16px;">${isContest ? '🏆' : '🎉'}</div>
                    <h2 style="color: ${isContest ? '#fbbf24' : '#2ed573'}; margin: 0 0 10px 0; font-size: 26px;">${modalHeading}</h2>
                    <p style="color: #a3a3a3; font-size: 14px; line-height: 1.5; margin-bottom: 26px;">${modalSubtitle}</p>
                    
                    <div style="display: flex; justify-content: center; gap: 16px; margin-bottom: 28px;">
                        <div style="background: rgba(46, 213, 115, 0.1); border: 1px solid rgba(46, 213, 115, 0.25); padding: 14px 22px; border-radius: 12px; min-width: 120px;">
                            <div style="color: #8c8c8c; font-size: 11px; font-weight: 600; text-transform: uppercase;">XP Earned</div>
                            <div style="color: #2ed573; font-size: 24px; font-weight: bold;">+${displayModalXp}</div>
                            ${window.checkCaIsPremium() && displayModalXp > 0 ? '<span style="font-size: 0.65rem; color: #fbbf24; display: block; margin-top: 4px; font-weight:700;"><i class="fa-solid fa-gem"></i> 2x Premium</span>' : ''}
                        </div>
                        <div style="background: rgba(255, 192, 30, 0.1); border: 1px solid rgba(255, 192, 30, 0.25); padding: 14px 22px; border-radius: 12px; min-width: 120px;">
                            <div style="color: #8c8c8c; font-size: 11px; font-weight: 600; text-transform: uppercase;">${secondBoxLabel}</div>
                            <div style="color: #ffc01e; font-size: 24px; font-weight: bold;">${secondBoxVal}</div>
                        </div>
                    </div>

                    <div style="display: flex; gap: 14px;">
                        <button onclick="this.closest('.coding-arena-container').removeChild(this.closest('[style*=\\'position: absolute\\']'))" style="flex: 1; background: transparent; border: 1px solid rgba(255,255,255,0.2); color: #fff; padding: 12px; border-radius: 8px; font-weight: 600; cursor: pointer; transition: background 0.2s;" onmouseover="this.style.background='rgba(255,255,255,0.05)'" onmouseout="this.style.background='transparent'">Review Code</button>
                        <button onclick="window.backToExplorer()" style="flex: 1; background: #2cbb5d; border: none; color: #fff; padding: 12px; border-radius: 8px; font-weight: 600; cursor: pointer; transition: filter 0.2s;" onmouseover="this.style.filter='brightness(1.1)'" onmouseout="this.style.filter='none'">${returnBtnLabel}</button>
                    </div>
                </div>
                <style>
                    @keyframes caSlideUp { to { transform: translateY(0); } }
                    @keyframes caFadeIn { from { opacity: 0; } to { opacity: 1; } }
                </style>
            `;
            container.appendChild(popup);
        } else {
            if (window.showToast) window.showToast(`+${problem.xp} XP Awarded! Streak: ${newStreak} 🔥`);
        }
    } catch (err) {
        console.error("Error in handleProblemSolved:", err);
    }
}
