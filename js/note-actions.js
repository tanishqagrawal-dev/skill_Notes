/**
 * note-actions.js
 * Shared interaction logic for both Dashboard and Notes Hub
 * Handles: Real-time listeners, Views, Likes, Downloads, XP
 * Source of Truth: Firebase Firestore
 */

// Helper to get Firebase services safely from the global object setup in firebase-config.js
function getFirebase() {
    return window.firebaseServices || {};
}

async function getDbClient() {
    if (window.supabase) return window.supabase;
    if (window.skilDb) return window.skilDb;
    try {
        const mod = await import('./db-client.js?v=1.0');
        return mod.dbClient || null;
    } catch (_) {
        return null;
    }
}

// Global store for unsubscribers to prevent memory leaks
window.noteUnsubscribers = window.noteUnsubscribers || {};

function getSeedStats(noteId) {
    let seeds = { views: 0, likes: 0, dislikes: 0, downloads: 0 };
    const allCards = document.querySelectorAll(`[data-note-id="${noteId}"]`);
    if (allCards.length > 0) {
        const card = allCards[0];

        let viewEl = card.querySelector('.view-count, .note-stat-views span');
        if (!viewEl) viewEl = card.querySelector('.views-pro');
        if (viewEl) seeds.views = parseInt(viewEl.innerText.replace(/[^0-9]/g, '')) || 0;

        let likeEl = card.querySelector('.like-count');
        if (likeEl) seeds.likes = parseInt(likeEl.innerText.replace(/[^0-9]/g, '')) || 0;

        let dislikeEl = card.querySelector('.dislike-count');
        if (dislikeEl) seeds.dislikes = parseInt(dislikeEl.innerText.replace(/[^0-9]/g, '')) || 0;

        let downEl = card.querySelector('.download-count');
        if (downEl) seeds.downloads = parseInt(downEl.innerText.replace(/[^0-9]/g, '')) || 0;
    }
    return seeds;
}
window.savedNoteIds = new Set();
window.likedNoteIds = new Set();
window.dislikedNoteIds = new Set();
window.reportedNoteIds = new Set();

let savedUnsubscribe = null;
let interactionsUnsubscribe = {};

/**
 * Initialize All User Interaction Listeners
 */
window.initInteractionsListeners = function () {
    const { db, auth, collection, query, where, onSnapshot } = getFirebase();
    if (!db) return;

    const user = auth?.currentUser || window.currentUser;
    if (!user || user.isGuest) {
        window.savedNoteIds.clear();
        window.likedNoteIds.clear();
        window.dislikedNoteIds.clear();
        window.reportedNoteIds.clear();
        syncAllInteractionIcons();
        return;
    }

    const userId = user.uid || user.id;

    // 0. Instant hydrate from localStorage + Cloudflare D1 bookmarks/reports
    try {
        const localSaved = JSON.parse(localStorage.getItem(`saved_notes_${userId}`) || '[]');
        if (Array.isArray(localSaved)) localSaved.forEach(id => window.savedNoteIds.add(id));
        const localRep = JSON.parse(localStorage.getItem(`reported_notes_${userId}`) || '[]');
        if (Array.isArray(localRep)) localRep.forEach(id => window.reportedNoteIds.add(id));
        syncAllInteractionIcons();
    } catch (_) {}

    getDbClient().then(async (sb) => {
        if (!sb) return;
        try {
            const [bmRes, repRes] = await Promise.all([
                sb.from('bookmarks').select('note_id').eq('user_uid', userId),
                sb.from('reports').select('note_id').eq('reported_by', userId)
            ]);
            if (Array.isArray(bmRes?.data)) {
                bmRes.data.forEach(r => r?.note_id && window.savedNoteIds.add(r.note_id));
                try { localStorage.setItem(`saved_notes_${userId}`, JSON.stringify(Array.from(window.savedNoteIds))); } catch (_) {}
            }
            if (Array.isArray(repRes?.data)) {
                repRes.data.forEach(r => r?.note_id && window.reportedNoteIds.add(r.note_id));
                try { localStorage.setItem(`reported_notes_${userId}`, JSON.stringify(Array.from(window.reportedNoteIds))); } catch (_) {}
            }
            syncAllInteractionIcons();
        } catch (_) {}
    }).catch(() => {});

    // 1. Listen to All Engagements (Saved, Likes, Dislikes) in Private Drive
    if (savedUnsubscribe) savedUnsubscribe();
    const driveRef = collection(db, "privateDrive", userId, "files");
    
    // We listen to everything in one go to minimize reads
    savedUnsubscribe = onSnapshot(driveRef, (snap) => {
        window.savedNoteIds.clear();
        window.likedNoteIds.clear();
        window.dislikedNoteIds.clear();
        
        snap.forEach(doc => {
            const data = doc.data();
            const noteId = data.noteId || doc.id.replace(/^(saved_|like_|dislike_)/, '');
            if (data.type === 'saved') window.savedNoteIds.add(noteId);
            else if (data.type === 'like') window.likedNoteIds.add(noteId);
            else if (data.type === 'dislike') window.dislikedNoteIds.add(noteId);
        });
        syncAllInteractionIcons();
    });

    // 2. Listen to Reports
    const reportsRef = collection(db, "reports");
    const qReports = query(reportsRef, where("reportedBy", "==", userId));
    if (interactionsUnsubscribe.reports) interactionsUnsubscribe.reports();
    interactionsUnsubscribe.reports = onSnapshot(qReports, (snap) => {
        window.reportedNoteIds.clear();
        snap.forEach(doc => window.reportedNoteIds.add(doc.data().noteId));
        syncAllInteractionIcons();
    });
};

function syncAllInteractionIcons() {
    document.querySelectorAll('[data-note-id]').forEach(card => {
        const id = card.getAttribute('data-note-id');
        const idClean = id.replace(/^unit\d+_/, ''); // handle sequential IDs

        const update = (selector, set, localVoteType) => {
            const btn = card.querySelector(selector);
            if (btn) {
                const localVote = localStorage.getItem(`vote_${id}`) || localStorage.getItem(`vote_${idClean}`);
                if (set.has(id) || set.has(idClean) || (localVoteType && localVote == localVoteType)) btn.classList.add('active');
                else btn.classList.remove('active');
            }
        };

        // Universal selectors for different UI versions
        update('.like-btn, [title="Like"], .eng-btn-pro.like', window.likedNoteIds, 1);
        update('.dislike-btn, [title="Dislike"]', window.dislikedNoteIds, -1);
        update('.bookmark-btn, .save-btn, [title="Bookmark"], [title="Save"], [onclick*="toggleBookmark"]', window.savedNoteIds);
        update('.report-btn, [title="Report"]', window.reportedNoteIds);
    });
}

/**
 * Share Subject Deep Link
 */
window.copyShareLink = async function (btnElement) {
    const btn = btnElement || document.getElementById('share-btn');
    const state = window.selState || {};
    
    if (!state.subject && !state.college) {
        if (window.showToast) window.showToast("Please select a college or subject to share", "info");
        return;
    }

    if (!window.RoutingSystem) {
        console.error("RoutingSystem not loaded.");
        return;
    }

    const shareUrl = window.RoutingSystem.getShareableURL(state);
    
    // Build human-friendly title and minimal description for WhatsApp & social sharing
    let shareTitle = 'SKiL MATRiX Notes';
    let shareText = 'Study notes and academic resources.';

    if (state.subject && state.college) {
        shareTitle = `${state.subject.name} | ${state.college.name}`;
        shareText = `Study notes, PYQs & resources for ${state.subject.name}.`;
    } else if (state.branch && state.college) {
        const brName = state.branch.name || state.branch.id?.toUpperCase();
        shareTitle = `${brName} | ${state.college.name}`;
        shareText = `Study notes & resources for ${brName}.`;
    } else if (state.college) {
        shareTitle = `${state.college.name} | SKiL MATRiX Notes`;
        shareText = `Free study notes & resources for ${state.college.name}.`;
    }

    // Try native share (e.g. mobile WhatsApp)
    if (navigator.share) {
        try {
            await navigator.share({
                title: shareTitle,
                text: shareText,
                url: shareUrl
            });
            return;
        } catch (err) {
            if (err.name === 'AbortError') return;
        }
    }

    const success = await window.RoutingSystem.copyShareLink(state);
    if (success && btn) {
        const originalText = btn.innerHTML;
        const originalBg = btn.style.background;
        
        btn.innerHTML = '✅ Link Copied!';
        btn.style.background = 'rgba(0, 255, 127, 0.2)';
        
        if (typeof showToast === 'function') showToast("Link copied to clipboard!", "success");

        setTimeout(() => {
            btn.innerHTML = originalText;
            btn.style.background = originalBg;
        }, 2000);
    }
};

/**
 * Share Specific Resource deep link
 */
window.shareResource = function (id) {
    const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    const baseUrl = isLocal ? window.location.origin : 'https://skilmatrix.site';
    const url = baseUrl + '/share/' + id;
    
    let noteTitle = '';
    
    // 1. Try finding from DOM card
    const card = document.querySelector(`[data-note-id="${id}"]`);
    if (card) {
        const titleEl = card.querySelector('.note-title, .note-card-title, .title, h3, h4');
        if (titleEl) noteTitle = titleEl.innerText.trim();
    }
    
    // 2. Try finding from window.NotesDB
    if (!noteTitle && window.NotesDB) {
        const found = window.NotesDB.find(n => n.id === id);
        if (found) noteTitle = found.title || found.name;
    }
    
    // 3. Fallback: Search in globalNotes
    if (!noteTitle && window.globalNotes) {
        for (const college in window.globalNotes) {
            for (const subject in window.globalNotes[college]) {
                const found = window.globalNotes[college][subject].find(n => n.id === id);
                if (found) {
                    noteTitle = `${found.unit ? found.unit + ' - ' : ''}${found.title || found.subjectName}`;
                    break;
                }
            }
            if (noteTitle) break;
        }
    }
    
    const displayTitle = noteTitle || 'Study Resource';
    const shareTitle = `${displayTitle} | SKiL MATRiX Notes`;
    const shareText = `Study notes: ${displayTitle}`;

    if (navigator.share) {
        navigator.share({
            title: shareTitle,
            text: shareText,
            url: url
        }).catch(console.error);
    } else {
        navigator.clipboard.writeText(url).then(() => {
            if (typeof showToast === 'function') showToast("Link copied to clipboard!", "success");
            else alert("Link copied to clipboard!");
        });
    }
};

// Attach to window for HTML onclicks
(function autoInit() {
    const { auth, onAuthStateChanged } = getFirebase();
    if (auth) {
        onAuthStateChanged(auth, () => window.initInteractionsListeners());
    } else {
        setTimeout(autoInit, 1000);
    }
})();

/**
 * Increment View Count
 * Uses atomic increment. Creates doc if missing.
 */
window.incrementNoteView = async function (noteId) {
    const { db, doc, setDoc, getDoc, increment } = getFirebase();
    if (!db || !noteId) return;

    // Session-based unique view check removed as requested
    // if (sessionStorage.getItem(sessionKey)) return;

    // --- SYNCHRONIZE WITH D1 WORKER ---
    try {
        const sb = await getDbClient();
        if (sb) {
            sb.rpc('increment_note_view', { p_note_id: noteId }).catch(e => console.warn("D1 view sync error:", e));
        }
    } catch(e) { console.warn("D1 view sync exception:", e); }

    try {
        const noteRef = doc(db, "notes", noteId);

        const snap = await getDoc(noteRef);
        if (!snap.exists()) {
            const seeds = getSeedStats(noteId);
            await setDoc(noteRef, {
                views: seeds.views + 1,
                likes: seeds.likes,
                dislikes: seeds.dislikes,
                downloads: seeds.downloads,
                lastViewed: Date.now(),
                createdAt: Date.now()
            });
        } else {
            await setDoc(noteRef, {
                views: increment(1),
                lastViewed: Date.now()
            }, { merge: true });
        }

        // XP Logic for uploader and viewer
        if (window.currentUser && window.currentUser.id) {
            const userRef = doc(db, "users", window.currentUser.id);
            const { updateDoc } = getFirebase();
            if (updateDoc) {
                await updateDoc(userRef, { views_activity: increment(1) }).catch(() => { });
            }
        }

        // Analytics
        if (typeof gtag === 'function') {
            gtag('event', 'notes_view', { note_id: noteId });
        }

    } catch (e) {
        console.warn("View increment failed:", e);
    }
};

/**
 * Toggle Like Status
 * Handles likes subcollection + main doc counter
 */
window.likeNote = async function (noteId) {
    const { db, auth, doc, runTransaction, increment } = getFirebase();
    if (!db || !noteId) return;

    const user = auth?.currentUser || window.currentUser;
    if (!user || user.isGuest) {
        if (typeof showToast === 'function') showToast("Please login to like", "info");
        else alert("Please login to like");
        return;
    }

    const isCurrentlyLiked = window.likedNoteIds.has(noteId);
    const isCurrentlyDisliked = window.dislikedNoteIds.has(noteId);

    let delta = 1;
    let isActive = true;
    let dislikeDelta = 0;

    if (isCurrentlyLiked) {
        window.likedNoteIds.delete(noteId);
        delta = -1;
        isActive = false;
    } else {
        window.likedNoteIds.add(noteId);
        delta = 1;
        isActive = true;
        // Enforce Mutual Exclusivity
        if (isCurrentlyDisliked) {
            window.dislikedNoteIds.delete(noteId);
            dislikeDelta = -1;
        }
    }

    // --- OPTIMISTIC UI UPDATE ---
    if (isActive) {
        localStorage.setItem(`vote_${noteId}`, 1);
    } else {
        localStorage.removeItem(`vote_${noteId}`);
    }

    document.querySelectorAll(`[data-note-id="${noteId}"]`).forEach(card => {
        const likeBtn = card.querySelector('.like-btn, [title="Like"], [onclick*="likeNote"]');
        if (likeBtn) {
            const countSpan = likeBtn.querySelector('.like-count, .count');
            if (isActive) {
                likeBtn.classList.add('active');
                if (countSpan && !isCurrentlyLiked) countSpan.innerText = (parseInt(countSpan.innerText) || 0) + 1;
            } else {
                likeBtn.classList.remove('active');
                if (countSpan && isCurrentlyLiked) countSpan.innerText = Math.max(0, (parseInt(countSpan.innerText) || 1) - 1);
            }
        }

        if (dislikeDelta === -1) {
            const dislikeBtn = card.querySelector('.dislike-btn, [title="Dislike"]');
            if (dislikeBtn) {
                dislikeBtn.classList.remove('active');
                const disCountSpan = dislikeBtn.querySelector('.dislike-count, .count');
                if (disCountSpan) disCountSpan.innerText = Math.max(0, (parseInt(disCountSpan.innerText) || 1) - 1);
            }
        }
    });

    if (typeof showToast === 'function') {
        showToast(delta === 1 ? "Added to your favorites ❤️" : "Removed from favorites");
    }

    if (typeof gtag === 'function') {
        gtag('event', 'notes_like', { note_id: noteId, action: delta === 1 ? 'like' : 'unlike' });
    }

    // --- SYNCHRONIZE WITH D1 WORKER ---
    try {
        const sb = await getDbClient();
        if (sb) {
            let voteId = user?.uid || user?.id || localStorage.getItem('anon_vote_id') || 'anon_' + Math.random().toString(36).substr(2, 9);
            localStorage.setItem('anon_vote_id', voteId);
            sb.rpc('vote_note', { 
                p_note_id: noteId, 
                p_user_id: voteId, 
                p_vote_type: isActive ? 1 : 0 
            }).catch(e => console.warn("D1 like sync error:", e));
        }
    } catch(e) { console.warn("D1 like sync exception:", e); }

    try {
        // Halt network transmission until Firebase Auth fully establishes a secure token payload
        if (!auth || !auth.currentUser) {
            console.log("⏳ Queueing like for " + noteId + " pending secure auth resolution...");
            window._pendingInteractions = window._pendingInteractions || [];
            window._pendingInteractions.push(() => likeNote(noteId));
            return; // Abort this execution flow, it will run again automatically
        }

        const noteRef = doc(db, "notes", noteId);
        const userId = user.uid || user.id;
        const likeRef = doc(db, "notes", noteId, "likes", userId);
        const privLikeRef = doc(db, "privateDrive", userId, "files", "like_" + noteId.replace(/[^a-zA-Z0-9]/g, '_'));
        const privDislikeRef = doc(db, "privateDrive", userId, "files", "dislike_" + noteId.replace(/[^a-zA-Z0-9]/g, '_'));

        await runTransaction(db, async (transaction) => {
            const noteSnap = await transaction.get(noteRef);

            if (!noteSnap.exists()) {
                const seeds = getSeedStats(noteId);
                const newData = {
                    views: seeds.views,
                    likes: seeds.likes,
                    dislikes: seeds.dislikes,
                    downloads: seeds.downloads,
                    createdAt: Date.now()
                };
                if (!isActive) { // We toggled it off
                    transaction.delete(likeRef);
                    transaction.delete(privLikeRef);
                } else { // We toggled it on
                    transaction.set(likeRef, { liked: true, timestamp: Date.now() });
                    transaction.set(privLikeRef, { noteId, type: 'like', timestamp: Date.now() });
                    newData.likes += 1;
                    // Clean up mutually exclusive dislikes in Private Drive
                    if (dislikeDelta === -1) transaction.delete(privDislikeRef);
                }

                // Clean up mutually exclusive dislikes natively via transaction
                if (dislikeDelta === -1) {
                    const dislikeRef = doc(db, "notes", noteId, "dislikes", userId);
                    transaction.delete(dislikeRef);
                    newData.dislikes = Math.max(0, newData.dislikes - 1);
                }

                transaction.set(noteRef, newData);
            } else {
                let updates = {};
                if (!isActive) { // We toggled it off
                    transaction.delete(likeRef);
                    transaction.delete(privLikeRef);
                    updates.likes = increment(-1);
                } else { // We toggled it on
                    transaction.set(likeRef, { liked: true, timestamp: Date.now() });
                    transaction.set(privLikeRef, { noteId, type: 'like', timestamp: Date.now() });
                    updates.likes = increment(1);
                    // Clean up mutually exclusive dislikes in Private Drive
                    if (dislikeDelta === -1) transaction.delete(privDislikeRef);
                }

                // Clean up mutually exclusive dislikes natively via transaction
                if (dislikeDelta === -1) {
                    const dislikeRef = doc(db, "notes", noteId, "dislikes", userId);
                    transaction.delete(dislikeRef);
                    updates.dislikes = increment(-1);
                }

                transaction.update(noteRef, updates);
            }
        });

        if (typeof syncAllInteractionIcons === 'function') syncAllInteractionIcons();
    } catch (e) {
        console.warn("Transaction failed, executing graceful fallback:", e);
        try {
            const { setDoc, deleteDoc } = getFirebase();
            const noteRef = doc(db, "notes", noteId);
            const likeRef = doc(db, "notes", noteId, "likes", user.uid || user.id);

            if (isActive) {
                await setDoc(likeRef, { liked: true, timestamp: Date.now() });
                await setDoc(noteRef, { likes: increment(1) }, { merge: true });
            } else {
                await deleteDoc(likeRef);
                await setDoc(noteRef, { likes: increment(-1) }, { merge: true });
            }
            if (typeof syncAllInteractionIcons === 'function') syncAllInteractionIcons();
        } catch (fallbackError) {
            console.error("Like sync critical failure:", fallbackError);
            if (typeof showToast === 'function') showToast("Failed to sync like. Please try again.", "error");
        }
    }
};

/**
 * Toggle Note Dislike
 */
window.toggleNoteDislike = async function (noteId) {
    const { db, auth, doc, runTransaction, increment } = getFirebase();
    if (!db || !noteId) return;

    const user = auth?.currentUser || window.currentUser;
    if (!user || user.isGuest) {
        if (typeof showToast === 'function') showToast("Please login to dislike", "info");
        else alert("Please login to dislike");
        return;
    }

    const isCurrentlyDisliked = window.dislikedNoteIds.has(noteId);
    const isCurrentlyLiked = window.likedNoteIds.has(noteId);

    let delta = 1;
    let isActive = true;
    let likeDelta = 0;

    if (isCurrentlyDisliked) {
        window.dislikedNoteIds.delete(noteId);
        delta = -1;
        isActive = false;
    } else {
        window.dislikedNoteIds.add(noteId);
        delta = 1;
        isActive = true;
        // Enforce Mutual Exclusivity
        if (isCurrentlyLiked) {
            window.likedNoteIds.delete(noteId);
            likeDelta = -1;
        }
    }

    // --- OPTIMISTIC UI UPDATE ---
    if (isActive) {
        localStorage.setItem(`vote_${noteId}`, -1);
    } else {
        localStorage.removeItem(`vote_${noteId}`);
    }

    document.querySelectorAll(`[data-note-id="${noteId}"]`).forEach(card => {
        const dislikeBtn = card.querySelector('.dislike-btn, [title="Dislike"]');
        if (dislikeBtn) {
            const countSpan = dislikeBtn.querySelector('.dislike-count, .count');
            if (isActive) {
                dislikeBtn.classList.add('active');
                if (countSpan && !isCurrentlyDisliked) countSpan.innerText = (parseInt(countSpan.innerText) || 0) + 1;
            } else {
                dislikeBtn.classList.remove('active');
                if (countSpan && isCurrentlyDisliked) countSpan.innerText = Math.max(0, (parseInt(countSpan.innerText) || 1) - 1);
            }
        }

        if (likeDelta === -1) {
            const likeBtn = card.querySelector('.like-btn, [title="Like"], [onclick*="likeNote"]');
            if (likeBtn) {
                likeBtn.classList.remove('active');
                const likeCountSpan = likeBtn.querySelector('.like-count, .count');
                if (likeCountSpan) likeCountSpan.innerText = Math.max(0, (parseInt(likeCountSpan.innerText) || 1) - 1);
            }
        }
    });

    if (typeof showToast === 'function') {
        showToast(isActive ? "Note disliked 👎" : "Dislike removed", "info");
    }

    if (typeof gtag === 'function') {
        gtag('event', 'notes_dislike', { note_id: noteId, action: isActive ? 'dislike' : 'undislike' });
    }

    // --- SYNCHRONIZE WITH D1 WORKER ---
    try {
        const sb = await getDbClient();
        if (sb) {
            let voteId = user?.uid || user?.id || localStorage.getItem('anon_vote_id') || 'anon_' + Math.random().toString(36).substr(2, 9);
            localStorage.setItem('anon_vote_id', voteId);
            sb.rpc('vote_note', { 
                p_note_id: noteId, 
                p_user_id: voteId, 
                p_vote_type: isActive ? -1 : 0 
            }).catch(e => console.warn("D1 dislike sync error:", e));
        }
    } catch(e) { console.warn("D1 dislike sync exception:", e); }

    try {
        // Halt network transmission until Firebase Auth fully establishes a secure token payload
        if (!auth || !auth.currentUser) {
            console.log("⏳ Queueing dislike for " + noteId + " pending secure auth resolution...");
            window._pendingInteractions = window._pendingInteractions || [];
            window._pendingInteractions.push(() => toggleNoteDislike(noteId));
            return; // Abort this execution flow, it will run again automatically
        }

        const noteRef = doc(db, "notes", noteId);
        const userId = user.uid || user.id;
        const dislikeRef = doc(db, "notes", noteId, "dislikes", userId);

        await runTransaction(db, async (transaction) => {
            const noteSnap = await transaction.get(noteRef);

            if (!noteSnap.exists()) {
                const seeds = getSeedStats(noteId);
                transaction.set(noteRef, {
                    views: seeds.views,
                    likes: seeds.likes,
                    dislikes: seeds.dislikes,
                    downloads: seeds.downloads,
                    createdAt: Date.now()
                });
                if (isActive) {
                    transaction.set(dislikeRef, { disliked: true, timestamp: Date.now() });
                }
            } else {
                let updates = {};

                // --- CENTRALIZED PERSISTENCE (Private Drive Hydration) ---
                const privDislikeRef = doc(db, "privateDrive", userId, "files", "dislike_" + noteId.replace(/[^a-zA-Z0-9]/g, '_'));
                const privLikeRef = doc(db, "privateDrive", userId, "files", "like_" + noteId.replace(/[^a-zA-Z0-9]/g, '_'));

                if (!isActive) { // We toggled it off
                    transaction.delete(dislikeRef);
                    transaction.delete(privDislikeRef);
                    updates.dislikes = increment(-1);
                } else { // We toggled it on
                    transaction.set(dislikeRef, { disliked: true, timestamp: Date.now() });
                    transaction.set(privDislikeRef, { noteId, type: 'dislike', timestamp: Date.now() });
                    updates.dislikes = increment(1);
                    // Clean up mutually exclusive likes in Private Drive
                    if (likeDelta === -1) transaction.delete(privLikeRef);
                }

                // Clean up mutually exclusive likes natively via transaction
                if (likeDelta === -1) {
                    const likeRef = doc(db, "notes", noteId, "likes", userId);
                    transaction.delete(likeRef);
                    updates.likes = increment(-1);
                }

                transaction.update(noteRef, updates);
            }
        });

        if (typeof syncAllInteractionIcons === 'function') syncAllInteractionIcons();
    } catch (e) {
        console.warn("Transaction failed, executing graceful fallback:", e);
        try {
            const { setDoc, deleteDoc } = getFirebase();
            const noteRef = doc(db, "notes", noteId);
            const dislikeRef = doc(db, "notes", noteId, "dislikes", user.uid || user.id);

            if (isActive) {
                await setDoc(dislikeRef, { disliked: true, timestamp: Date.now() });
                // We cautiously initialize/update the parent doc
                await setDoc(noteRef, { dislikes: increment(1) }, { merge: true });
            } else {
                await deleteDoc(dislikeRef);
                await setDoc(noteRef, { dislikes: increment(-1) }, { merge: true });
            }
            if (typeof syncAllInteractionIcons === 'function') syncAllInteractionIcons();
        } catch (fallbackError) {
            console.error("Dislike sync critical failure:", fallbackError);
            if (typeof showToast === 'function') showToast("Failed to sync dislike. Please try again.", "error");
        }
    }
};

/**
 * Update Note Stat (Downloads & Saves)
 */
window.updateNoteStat = async function (noteId, type) {
    const { db, doc, setDoc, updateDoc, increment, getDoc } = getFirebase();
    if (!db || !noteId) return;

    const user = window.currentUser || {};
    const noteRef = doc(db, "notes", noteId);

    // --- OPTIMISTIC UI UPDATE ---
    document.querySelectorAll(`[data-note-id="${noteId}"]`).forEach(card => {
        const countSpan = card.querySelector(type === 'view' ? '.view-count, .note-stat-views span' : '.download-count, .views-pro'); // covers both hub and dashboard layouts
        if (countSpan) {
            let currentStr = countSpan.innerText.replace(/[^0-9]/g, '');
            let current = parseInt(currentStr) || 0;
            // Best effort extraction & update while maintaining text formatting (e.g. "12 downloads")
            countSpan.innerText = countSpan.innerText.replace(currentStr, (current + 1).toString());
        }
    });

    // Dashboard Compatibility Tracking
    try {
        if (window.trackStudyProgress) {
            const foundNote = (window.NotesDB || []).find(n => n.id === noteId);
            const subId = foundNote ? (foundNote.subjectId || foundNote.subject) : 'general';
            window.trackStudyProgress(subId, type);
        }
    } catch (e) { }

    // --- GLOBAL STAT TRACKING ---
    if (type === 'download' || type === 'view') {
        if (typeof gtag === 'function') gtag('event', `notes_${type}`, { note_id: noteId });

        if (window.statServices) {
            if (type === 'download' && window.statServices.trackDownload) window.statServices.trackDownload();
            if (type === 'download' && window.statServices.trackNoteDownload) window.statServices.trackNoteDownload(noteId);
            if (type === 'view' && window.statServices.trackNoteView) window.statServices.trackNoteView(noteId);
        }
    }

    // --- BYPASS FIRESTORE IF HARDCODED STATIC NOTE ---
    // REMOVED to allow global scaling

    try {
        if (type === 'download' || type === 'view') {
            const snap = await getDoc(noteRef);
            if (!snap.exists()) {
                const seeds = getSeedStats(noteId);
                await setDoc(noteRef, {
                    views: seeds.views,
                    likes: seeds.likes,
                    dislikes: seeds.dislikes,
                    downloads: seeds.downloads,
                    createdAt: Date.now()
                });
            } else {
                await updateDoc(noteRef, { [type + (type.endsWith('s') ? '' : 's')]: increment(1) });
            }

            if (user.id && auth?.currentUser) {
                try {
                    const token = await auth.currentUser.getIdToken();
                    const apiBase = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
                        ? ''
                        : 'https://skil-matrix-server.onrender.com';
                    await fetch(`${apiBase}/api/users/track-activity`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${token}`
                        },
                        body: JSON.stringify({ type: type === 'download' ? 'download' : 'view', noteId })
                    });
                } catch { /* non-blocking stats sync */ }
            }
        } // Restore missing brace

        if (type === 'save' || type === 'bookmark') {
            if (!user.id || user.isGuest) {
                showToast("Please login to save to Drive", "info");
                return;
            }

            const uid = user.uid || user.id;
            const fileId = "saved_" + noteId.replace(/[^a-zA-Z0-9]/g, '_');
            const fileRef = doc(db, "privateDrive", uid, "files", fileId);
            const sb = await getDbClient();

            // Check if already bookmarked to toggle
            if (window.savedNoteIds.has(noteId)) {
                window.savedNoteIds.delete(noteId);
                try {
                    localStorage.setItem(`saved_notes_${uid}`, JSON.stringify(Array.from(window.savedNoteIds)));
                    const metaList = JSON.parse(localStorage.getItem(`saved_notes_meta_${uid}`) || '[]');
                    localStorage.setItem(`saved_notes_meta_${uid}`, JSON.stringify(metaList.filter(m => m && m.id !== noteId && m.noteId !== noteId)));
                } catch (_) {}
                syncAllInteractionIcons();
                try { window.dispatchEvent(new CustomEvent('bookmarks-updated', { detail: { noteId, saved: false } })); } catch (_) {}
                if (sb) {
                    sb.from('bookmarks').delete().eq('user_uid', uid).eq('note_id', noteId).catch(() => {});
                }
                const { deleteDoc } = getFirebase();
                if (deleteDoc) deleteDoc(fileRef).catch(() => {});
                if (typeof showToast === 'function') showToast("Removed from Private Drive", "info");
                return;
            }

            // Find note data to save
            let noteData = { title: noteId, url: "#", id: noteId };
            if (window.NotesDB) {
                const found = window.NotesDB.find(n => n.id === noteId);
                if (found) noteData = found;
            }
            
            // Fallback: Search in globalNotes (static notes)
            if (noteData.url === "#" && window.GlobalData) {
                const gn = window.globalNotes || {};
                for (const college in gn) {
                    for (const subject in gn[college]) {
                        const found = gn[college][subject].find(n => n.id === noteId);
                        if (found) {
                            noteData = found;
                            break;
                        }
                    }
                    if (noteData.url !== "#") break;
                }
            }

            const rawUrl = noteData.url || noteData.fileUrl || noteData.driveLink || "#";
            const isExternalDrive = /drive\.google\.com|docs\.google\.com/i.test(rawUrl);
            const viewerLink = isExternalDrive
                ? rawUrl
                : (typeof window.getViewerUrl === 'function'
                    ? window.getViewerUrl(rawUrl, noteData.title || noteData.name, noteId)
                    : (`/pages/view?id=${encodeURIComponent(noteId)}`));

            window.savedNoteIds.add(noteId);
            const bmTitle = noteData.title || noteData.name || noteId;
            const bmSubject = noteData.subject || noteData.subjectName || "General";
            const bmSemester = noteData.semester || "Unknown";
            try {
                localStorage.setItem(`saved_notes_${uid}`, JSON.stringify(Array.from(window.savedNoteIds)));
                const metaList = JSON.parse(localStorage.getItem(`saved_notes_meta_${uid}`) || '[]').filter(m => m && m.id !== noteId && m.noteId !== noteId);
                metaList.unshift({ id: noteId, noteId, title: bmTitle, url: viewerLink, subject: bmSubject, semester: bmSemester, updatedAt: Date.now() });
                localStorage.setItem(`saved_notes_meta_${uid}`, JSON.stringify(metaList));
            } catch (_) {}
            syncAllInteractionIcons();
            try { window.dispatchEvent(new CustomEvent('bookmarks-updated', { detail: { noteId, saved: true } })); } catch (_) {}

            if (sb) {
                sb.from('bookmarks').upsert({
                    id: `${uid}_${noteId}`,
                    user_uid: uid,
                    note_id: noteId,
                    title: noteData.title || noteData.name || noteId,
                    url: viewerLink,
                    subject: noteData.subject || noteData.subjectName || "General",
                    semester: noteData.semester || "Unknown"
                }, { onConflict: 'id' }).catch(() => {});
            }

            setDoc(fileRef, {
                noteId: noteId,
                name: noteData.title || noteData.name || noteId,
                url: viewerLink,
                size: 0,
                mimeType: "application/pdf",
                type: "saved",
                subject: noteData.subject || noteData.subjectName || "General",
                semester: noteData.semester || "Unknown",
                updatedAt: Date.now(),
                uploaderUid: uid
            }, { merge: true }).catch(() => {});

            if (typeof showToast === 'function') showToast("🔖 Saved to Private Drive!", "success");
        }
    } catch (e) {
        console.warn("Stat update failed:", e);
    }
};

/**
 * Toggle Bookmark (Alias for save)
 */
window.toggleBookmark = async function (noteId) {
    return window.updateNoteStat(noteId, 'save');
};

/**
 * Report Note
 */
window.reportNote = async function (noteId) {
    const { db, doc, setDoc, serverTimestamp } = getFirebase();
    const uid = window.currentUser?.uid || window.currentUser?.id || "anonymous";

    try {
        window.reportedNoteIds.add(noteId);
        try { localStorage.setItem(`reported_notes_${uid}`, JSON.stringify(Array.from(window.reportedNoteIds))); } catch (_) {}
        syncAllInteractionIcons();

        const sb = await getDbClient();
        if (sb) {
            await sb.from('reports').insert([{
                id: `report_${Date.now()}_${noteId}`,
                note_id: noteId,
                reported_by: uid,
                status: 'pending'
            }]).catch(() => {});
        }

        if (db && doc && setDoc) {
            const reportId = `report_${Date.now()}_${noteId}`;
            setDoc(doc(db, "reports", reportId), {
                noteId,
                reportedBy: uid,
                timestamp: serverTimestamp(),
                status: "pending"
            }).catch(() => {});
        }

        if (typeof showToast === 'function') showToast("Note reported to moderation 🚩", "warning");
    } catch (e) {
        console.error("Report fail:", e);
    }
};

/**
 * Cleanup Real-time Note Listeners
 */
window.cleanupNoteRealtimeListeners = function () {
    if (window.noteUnsubscribers) {
        Object.keys(window.noteUnsubscribers).forEach(noteId => {
            try {
                if (typeof window.noteUnsubscribers[noteId] === 'function') {
                    window.noteUnsubscribers[noteId]();
                }
            } catch (e) { }
        });
        window.noteUnsubscribers = {};
    }
};

/**
 * Attaches Real-time Listeners (Streamlined & Capped to Avoid Network Flooding)
 */
window.attachNoteRealtimeListeners = function (containerId = 'tab-content') {
    const { db, doc, onSnapshot } = getFirebase();
    if (!db) {
        setTimeout(() => window.attachNoteRealtimeListeners(containerId), 500);
        return;
    }

    // Always clean up prior listeners to prevent memory leaks and WebSocket pile-up
    if (typeof window.cleanupNoteRealtimeListeners === 'function') {
        window.cleanupNoteRealtimeListeners();
    }

    const container = document.getElementById(containerId) || document.body;
    const cards = container.querySelectorAll('[data-note-id]');

    // Prioritize visible cards (max 12) to keep UI responsive and avoid browser hanging
    const activeCards = Array.from(cards).slice(0, 12);

    activeCards.forEach(card => {
        const noteId = card.getAttribute('data-note-id');
        if (!noteId) return;

        const noteRef = doc(db, "notes", noteId);

        window.noteUnsubscribers[noteId] = onSnapshot(noteRef, (snap) => {
            if (!snap.exists()) return; // Preserve hardcoded UI placeholders until a real Firebase interaction occurs

            const data = snap.data();
            const allInstances = document.querySelectorAll(`[data-note-id="${noteId}"]`);

            allInstances.forEach(instance => {
                // 1. Sync Views
                let viewEl = instance.querySelector('.view-count, .note-stat-views span');
                if (!viewEl) viewEl = instance.querySelector('.views-pro');
                if (viewEl && data.views !== undefined) {
                    const currentDom = parseInt(viewEl.innerText.replace(/[^0-9]/g, ''), 10) || 0;
                    const bestViews = Math.max(currentDom, Number(data.views) || 0);
                    const icon = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
                    if (viewEl.classList.contains('views-pro')) {
                        viewEl.innerHTML = `${icon} ${bestViews}`;
                    } else if (/views/i.test(viewEl.innerText)) {
                        viewEl.innerText = `${bestViews} Views`;
                    } else {
                        viewEl.innerText = bestViews;
                    }
                }

                // 2. Sync Likes
                const likeEl = instance.querySelector('.like-count');
                if (likeEl && data.likes !== undefined) likeEl.innerText = data.likes;

                // 3. Sync Dislikes
                const dislikeEl = instance.querySelector('.dislike-count');
                if (dislikeEl && data.dislikes !== undefined) dislikeEl.innerText = data.dislikes;

                // 4. Sync Downloads
                const downEl = instance.querySelector('.download-count');
                if (downEl && data.downloads !== undefined) downEl.innerText = data.downloads;

                // 5. Sync Interaction states (Local user specific)
                const sync = (title, set) => {
                    const btn = instance.querySelector(`[title="${title}"]`);
                    if (btn) {
                        if (set && set.has(noteId)) btn.classList.add('active');
                        else if (btn.classList) btn.classList.remove('active');
                    }
                };
                sync('Bookmark', window.savedNoteIds);
                sync('Like', window.likedNoteIds);
                sync('Dislike', window.dislikedNoteIds);
                sync('Report', window.reportedNoteIds);
            });

        }, (err) => { });
    });
};
