// Firebase Configuration & Initialization
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";

import {
    getAuth,
    GoogleAuthProvider,
    signInWithPopup,
    signInWithRedirect,
    getRedirectResult,
    signOut,
    onAuthStateChanged,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    setPersistence,
    browserLocalPersistence,
    sendPasswordResetEmail,
    fetchSignInMethodsForEmail,
    EmailAuthProvider,
    linkWithCredential,
    GithubAuthProvider,
    updateProfile,
    sendEmailVerification
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import {
    getFirestore,
    initializeFirestore,
    collection,
    addDoc,
    getDocs,
    getDocsFromServer,
    getDoc,
    setDoc,
    onSnapshot,
    updateDoc,
    doc,
    increment,
    serverTimestamp,
    query,
    where,
    orderBy,
    deleteDoc,
    enableIndexedDbPersistence,
    enableNetwork,
    disableNetwork,
    terminate,
    clearIndexedDbPersistence,
    limit,
    getCountFromServer,
    runTransaction
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { getStorage, ref, uploadBytes, uploadBytesResumable, getDownloadURL, deleteObject, listAll } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-storage.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-functions.js";

// Your web app's Firebase configuration
const firebaseConfig = {
    apiKey: "AIzaSyCayuSJlVlkRrtNtuglhK0M7aKNxEAp8g0",
    authDomain: "skill-notes.firebaseapp.com",
    projectId: "skill-notes",
    storageBucket: "skill-notes.appspot.com",
    messagingSenderId: "679937247629",
    appId: "1:679937247629:web:708ae9818911a465d455c4",
    measurementId: "G-KSCJTPP875"
};

// Initialize Firebase (Core only)
const app = initializeApp(firebaseConfig);

// Initialize Auth (Required for Auth Listeners)
// We keep this eager to ensure onAuthStateChanged works, but since this script is defer/module, it runs after parsing.
const auth = getAuth(app);
const provider = new GoogleAuthProvider();
const githubProvider = new GithubAuthProvider();

// EAGER INIT (Standard for shared usage)
const db = initializeFirestore(app, { experimentalForceLongPolling: true });
try {
    enableIndexedDbPersistence(db).catch(err => {
        console.warn("IndexedDB persistence failed (usually multiple tabs open):", err.code);
    });
} catch (e) {}

const storage = getStorage(app);
const functions = getFunctions(app);

/**
 * Triggers the standard SKiL MATRiX welcome / welcome-back email whenever a user
 * completes a login or signup action from any page or modal across the site.
 */
function triggerWelcomeEmailOnAuth(user, forceFirstTime = false) {
    try {
        if (!user || !user.email) return;
        const email = String(user.email).trim();
        if (!email) return;

        // Shared dedupe keys with welcome.html so login never sends duplicate mails
        const safeEmailKey = email.replace(/[^a-zA-Z0-9]/g, '_');
        const lastSentKey = `last_mail_sent_${safeEmailKey}`;
        const sessionSentKey = `session_mail_sent_${safeEmailKey}`;
        const legacyKey = `skm_welcome_sent_${email.toLowerCase()}`;
        const COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

        const createdMs = user.metadata?.creationTime ? Date.parse(user.metadata.creationTime) : 0;
        const lastSignMs = user.metadata?.lastSignInTime ? Date.parse(user.metadata.lastSignInTime) : 0;
        const isFirstTime = forceFirstTime || (createdMs > 0 && Math.abs(lastSignMs - createdMs) < 120000);

        const lastSent = Number(localStorage.getItem(lastSentKey) || 0);
        const sessionSent = sessionStorage.getItem(sessionSentKey) === 'true';
        const legacySent = Number(sessionStorage.getItem(legacyKey) || 0);

        if (sessionSent || (Date.now() - legacySent < 10 * 60 * 1000)) return;
        if (!isFirstTime && lastSent && (Date.now() - lastSent < COOLDOWN_MS)) return;

        // Mark sent immediately before fetch to prevent race conditions with welcome.html
        const nowStr = String(Date.now());
        sessionStorage.setItem(sessionSentKey, 'true');
        sessionStorage.setItem(legacyKey, nowStr);
        localStorage.setItem(lastSentKey, nowStr);

        const displayName = user.displayName || email.split('@')[0] || 'Scholar';

        fetch('https://skil-matrix-server.onrender.com/api/email/welcome', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            keepalive: true,
            body: JSON.stringify({ name: displayName, email, isFirstTime })
        }).catch(() => {});
    } catch (_) {}
}

const wrappedSignInWithPopup = async (...args) => {
    const res = await signInWithPopup(...args);
    triggerWelcomeEmailOnAuth(res?.user, false);
    return res;
};

const wrappedGetRedirectResult = async (...args) => {
    const res = await getRedirectResult(...args);
    if (res?.user) triggerWelcomeEmailOnAuth(res.user, false);
    return res;
};

const wrappedSignInWithEmailAndPassword = async (...args) => {
    const res = await signInWithEmailAndPassword(...args);
    triggerWelcomeEmailOnAuth(res?.user, false);
    return res;
};

const wrappedCreateUserWithEmailAndPassword = async (...args) => {
    const res = await createUserWithEmailAndPassword(...args);
    triggerWelcomeEmailOnAuth(res?.user, true);
    return res;
};

// Expose services to window (for legacy compatibility)
window.firebaseServices = {
    // Core
    app,
    auth,
    provider,
    githubProvider,
    db, // Shared Instance
    storage,
    functions,

    // Auth Functions
    signInWithPopup: wrappedSignInWithPopup,
    signInWithRedirect,
    getRedirectResult: wrappedGetRedirectResult,
    signOut,
    onAuthStateChanged,
    signInWithEmailAndPassword: wrappedSignInWithEmailAndPassword,
    createUserWithEmailAndPassword: wrappedCreateUserWithEmailAndPassword,
    setPersistence,
    browserLocalPersistence,
    sendPasswordResetEmail,
    updateProfile,

    // Firestore Functions
    collection,
    addDoc,
    getDocs,
    getDocsFromServer,
    getDoc,
    setDoc,
    onSnapshot,
    updateDoc,
    doc,
    increment,
    serverTimestamp,
    query,
    where,
    orderBy,
    deleteDoc,
    enableNetwork,
    disableNetwork,
    terminate,
    clearIndexedDbPersistence,
    limit,
    getCountFromServer,
    runTransaction, // Exported correctly

    // Storage Functions
    ref,
    uploadBytes,
    uploadBytesResumable,
    getDownloadURL,
    deleteObject,
    listAll,

    // Function Utils
    httpsCallable
};

Object.defineProperty(window.firebaseServices, 'functions', {
    get: function () {
        if (!functions) {
            console.log("⚡ Lazy-loading Functions...");
            try {
                functions = getFunctions(app);
            } catch (e) { console.warn("Functions init error", e); }
        }
        return functions;
    }
});


export {
    app,
    auth,
    db,
    storage,
    functions,
    provider,
    githubProvider,
    wrappedSignInWithPopup as signInWithPopup,
    signInWithRedirect,
    wrappedGetRedirectResult as getRedirectResult,
    signOut,
    onAuthStateChanged,
    wrappedSignInWithEmailAndPassword as signInWithEmailAndPassword,
    wrappedCreateUserWithEmailAndPassword as createUserWithEmailAndPassword,
    setPersistence,
    browserLocalPersistence,
    sendPasswordResetEmail,
    fetchSignInMethodsForEmail,
    EmailAuthProvider,
    linkWithCredential,
    updateProfile,
    sendEmailVerification,
    doc,
    getDoc,
    setDoc,
    updateDoc,
    serverTimestamp,
    collection,
    addDoc,
    query,
    where,
    orderBy,
    deleteDoc,
    runTransaction,
    getDocs,
    onSnapshot,
    limit,
    terminate,
    clearIndexedDbPersistence,
    getDocsFromServer,
    increment
};

// Global exports for inline interactions
window.auth = auth;
window.db = db;
window.doc = doc;
window.getDoc = getDoc;
window.setDoc = setDoc;
window.increment = increment;
