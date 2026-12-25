import { db, doc, onSnapshot, increment, updateDoc, serverTimestamp } from './firebase-config.js?v=6.0';

const ANALYTICS_DOC = 'analytics/global';

export function initGlobalAnalytics() {
    const ref = doc(db, ANALYTICS_DOC);

    window.globalAnalyticsData = window.globalAnalyticsData || {};

    // Hydrate instant cache from localStorage before network fetch so Dashboard never flickers
    try {
        const cachedRaw = localStorage.getItem('skm_dash_stats_sync');
        if (cachedRaw) {
            const c = JSON.parse(cachedRaw);
            if (c) {
                if (c.students !== undefined) window.globalAnalyticsData.adminTotalStudents = c.students;
                if (c.views !== undefined) window.globalAnalyticsData.adminTotalViews = c.views;
                if (c.resources !== undefined) window.globalAnalyticsData.adminTotalResources = c.resources;
            }
        }
    } catch (_) {}

    // Fetch Supabase/D1 Admin Config and Subscribe
    (async () => {
        try {
            const { supabase } = await import('./supabase-config.js?v=1.0');
            const fmt = (v) => (typeof window.formatNumber === 'function') ? window.formatNumber(v) : (v || 0);
            const loadStats = async () => {
                const { data } = await supabase.from('dashboard_stats').select('students, views, downloads, resources').eq('id', 1).maybeSingle();
                if (data) {
                    window.globalAnalyticsData.adminTotalStudents = data.students || 0;
                    window.globalAnalyticsData.adminTotalViews = data.views || 0;
                    window.globalAnalyticsData.adminTotalDownloads = data.downloads || 0;
                    window.globalAnalyticsData.adminTotalResources = data.resources || 0;

                    try {
                        localStorage.setItem('skm_dash_stats_sync', JSON.stringify({
                            students: data.students || 0,
                            views: data.views || 0,
                            resources: data.resources || 0,
                            ts: Date.now()
                        }));
                    } catch (_) {}

                    // Update Dashboard UI dynamically with consistent formatting
                    const elStudents = document.getElementById('display-students');
                    const elViews = document.getElementById('total-views-count');
                    const elResources = document.getElementById('total-resources-count');

                    if (elStudents && data.students !== undefined) elStudents.innerText = fmt(data.students);
                    if (elViews && data.views !== undefined) elViews.innerText = fmt(data.views);
                    if (elResources && data.resources !== undefined) elResources.innerText = fmt(data.resources);
                }
            };
            
            loadStats();

            // Realtime Subscription
            supabase.channel('dashboard_stats_changes')
                .on('postgres_changes', { event: '*', schema: 'public', table: 'dashboard_stats' }, payload => {
                    loadStats();
                })
                .subscribe();
                
        } catch(err) {
            console.warn("Could not setup Supabase analytics config", err);
        }
    })();

    onSnapshot(ref, (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        
        // Merge Firebase data, but DO NOT overwrite admin overrides from Supabase
        window.globalAnalyticsData = { 
            ...d, 
            ...window.globalAnalyticsData 
        };

        // Update UI everywhere for raw stats
        const viewsEl = document.getElementById("views");
        const downloadsEl = document.getElementById("downloads");

        if (viewsEl) viewsEl.innerText = d.totalViews || 0;
        if (downloadsEl) downloadsEl.innerText = d.totalDownloads || 0;
    });

    // Page View Increment
    incrementViews();
}

export async function incrementViews() {
    const ref = doc(db, ANALYTICS_DOC);
    try {
        await updateDoc(ref, {
            totalViews: increment(1),
            updatedAt: serverTimestamp()
        });
    } catch (e) {
        console.warn("View tracking failed:", e);
    }
}

export async function incrementDownloads() {
    const ref = doc(db, ANALYTICS_DOC);
    try {
        await updateDoc(ref, {
            totalDownloads: increment(1),
            updatedAt: serverTimestamp()
        });
    } catch (e) {
        console.warn("Download tracking failed:", e);
    }
}
