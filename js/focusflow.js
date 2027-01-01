/* NeuroSprint Pro - Advanced Productivity Engine */

window.renderFocusFlow = function() {
    return `
        <div class="focusflow-container" id="focusflow-app">
            <!-- ALARM OVERLAY -->
            <div id="session-complete-overlay" class="session-overlay" style="display: none;">
                <div class="session-modal glass">
                    <div class="celebration-icon">🎉</div>
                    <h2 id="overlay-title">Session Complete!</h2>
                    <p id="overlay-msg">Great job! Your focus session &amp; progress have been saved.</p>
                    <button class="btn btn-primary btn-stop-alarm" onclick="stopAlarmSound()">
                        <i class="fa-solid fa-bell-slash"></i> Stop Alarm
                    </button>
                </div>
            </div>

            <div class="timer-hub">
                <!-- SETUP VIEW (Selection) -->
                <div id="timer-setup-view" class="timer-setup-container">
                    <div class="setup-badge"><i class="fa-solid fa-bolt" style="color: #a5b4fc; font-size: 0.72rem;"></i> NEUROSPRINT ENGINE</div>
                    <h2 class="setup-title">Ready for a <span class="gradient-text-cyber">Deep Study?</span></h2>
                    <p class="setup-subtitle">Select your focus target or enter custom duration</p>

                    <div class="duration-presets">
                        <button class="preset-chip" onclick="selectStudyTime(30)">
                            <div class="preset-icon-box"><i class="fa-solid fa-bolt preset-icon"></i></div>
                            <div class="preset-info">
                                <span class="preset-label">SMART SPRINT</span>
                                <div class="preset-val-group">
                                    <span class="preset-val-num">30</span>
                                    <span class="preset-val-unit">m</span>
                                </div>
                            </div>
                        </button>
                        <button class="preset-chip secondary" onclick="selectStudyTime(60)">
                            <div class="preset-icon-box"><i class="fa-solid fa-rocket preset-icon"></i></div>
                            <div class="preset-info">
                                <span class="preset-label">POWER HOUR</span>
                                <div class="preset-val-group">
                                    <span class="preset-val-num">1</span>
                                    <span class="preset-val-unit">h</span>
                                </div>
                            </div>
                        </button>
                        <button class="preset-chip premium" onclick="selectStudyTime(120)">
                            <div class="preset-icon-box"><i class="fa-solid fa-bullseye preset-icon"></i></div>
                            <div class="preset-info">
                                <span class="preset-label">DEEP DIVE</span>
                                <div class="preset-val-group">
                                    <span class="preset-val-num">2</span>
                                    <span class="preset-val-unit">h</span>
                                </div>
                            </div>
                        </button>
                        <button class="preset-chip pulse" onclick="selectStudyTime(240)">
                            <div class="preset-icon-box"><i class="fa-solid fa-fire preset-icon"></i></div>
                            <div class="preset-info">
                                <span class="preset-label">MARATHON</span>
                                <div class="preset-val-group">
                                    <span class="preset-val-num">4</span>
                                    <span class="preset-val-unit">h</span>
                                </div>
                            </div>
                        </button>
                    </div>

                    <div class="custom-time-input-card">
                        <div class="custom-input-wrapper">
                            <i class="fa-solid fa-stopwatch custom-input-icon"></i>
                            <input type="number" id="custom-min-input" placeholder="Custom mins..." min="1" max="360">
                        </div>
                        <button class="btn-custom-go" onclick="selectStudyTime(document.getElementById('custom-min-input').value)">
                            <span class="btn-custom-text">Start Session</span>
                            <i class="fa-solid fa-arrow-right"></i>
                        </button>
                    </div>
                </div>

                <!-- ACTIVE VIEW (Timer) -->
                <div id="timer-active-view" class="timer-active-container" style="display: none;">
                    <div class="timer-ring-wrapper">
                        <!-- Ambient Outer Glow Effect -->
                        <div class="timer-ambient-glow"></div>
                        
                        <div class="timer-ring-container">
                            <svg class="timer-svg" viewBox="0 0 200 200">
                                <defs>
                                    <linearGradient id="timerRingGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                                        <stop offset="0%" stop-color="#6366f1" />
                                        <stop offset="55%" stop-color="#38bdf8" />
                                        <stop offset="100%" stop-color="#e2e8f0" />
                                    </linearGradient>
                                    <filter id="ringGlowFilter" x="-10%" y="-10%" width="120%" height="120%">
                                        <feMerge>
                                            <feMergeNode in="SourceGraphic" />
                                        </feMerge>
                                    </filter>
                                </defs>

                                <!-- Rotating Outer Orbit -->
                                <circle class="timer-orbit-circle" cx="100" cy="100" r="92"></circle>

                                <!-- Background Inner Track -->
                                <circle class="timer-bg-circle" cx="100" cy="100" r="80"></circle>

                                <!-- Active Progress Arc -->
                                <circle id="timer-progress" class="timer-progress-circle" cx="100" cy="100" r="80" 
                                    stroke="url(#timerRingGradient)" stroke-dasharray="502.65" stroke-dashoffset="0"
                                    filter="url(#ringGlowFilter)"></circle>
                            </svg>
                            
                            <div class="timer-display">
                                <div class="timer-status-pill">
                                    <span class="status-pulse-dot"></span>
                                    <span id="timer-status-text" class="timer-status">STAYING FOCUSED</span>
                                </div>
                                <div id="timer-clock" class="timer-time">00:00</div>
                                <div class="timer-subtext">NEUROSPRINT PRO</div>
                            </div>
                        </div>
                    </div>

                    <div class="timer-controls">
                        <button class="btn-ctrl" title="Reset & Back" onclick="resetToSetup()">
                            <i class="fa-solid fa-arrow-left"></i>
                        </button>
                        <button id="main-play-btn" class="btn-ctrl btn-main-ctrl" title="Start/Pause" onclick="toggleTimer()">
                            <i class="fa-solid fa-play"></i>
                        </button>
                        <button class="btn-ctrl" title="Settings" onclick="toggleFocusSettings()">
                            <i class="fa-solid fa-sliders"></i>
                        </button>
                    </div>
                </div>
            </div>

            <!-- Settings Overlay -->
            <div id="focus-settings-panel" class="focus-settings-overlay" style="display: none;">
                <div class="focus-settings-card backdrop-blur">
                    <div class="settings-header">
                        <h4>Settings</h4>
                        <button class="close-settings" onclick="toggleFocusSettings()">&times;</button>
                    </div>
                    <div class="settings-grid">
                        <div class="setting-item full">
                            <label>Default Presets</label>
                            <div style="font-size: 0.75rem; color: var(--text-dim);">Configure these in future updates</div>
                        </div>
                        <div class="setting-item full">
                            <label>Alert Sound</label>
                            <div style="display: flex; gap: 10px;">
                                <select id="set-alert-sound" onchange="updateSettings()" style="flex: 1; background: rgba(255,255,255,0.05); border: 1px solid var(--focus-border); color: white; padding: 8px; border-radius: 8px;">
                                    <option value="piano">Piano Bell</option>
                                    <option value="zen">Zen Ambience</option>
                                    <option value="harry">Harry Potter</option>
                                </select>
                                <button class="btn btn-sm btn-ghost" onclick="playAlertSound(true)">Test</button>
                            </div>
                        </div>
                        <div class="setting-item full" style="flex-direction: row; justify-content: space-between; align-items: center; background: rgba(255,255,255,0.03); padding: 10px; border-radius: 12px; border: 1px solid var(--focus-border);">
                            <label style="margin-bottom: 0;">Mute Alert Sound</label>
                            <input type="checkbox" id="set-audio-mute" onchange="updateSettings()" style="width: 20px; height: 20px; cursor: pointer; accent-color: var(--focus-primary);">
                        </div>
                    </div>
                </div>
            </div>

            <div class="focus-dashboard">
                <div class="focus-card">
                    <h3>
                        <span class="focus-card-title"><i class="fa-solid fa-list-check card-title-icon"></i> Tasks</span>
                        <span id="task-progress-badge" class="task-badge-pro">0/0</span>
                    </h3>
                    <div class="task-input-group">
                        <input type="text" id="task-name-input" class="task-input" placeholder="New goal..." onkeydown="if(event.key==='Enter') addFocusTask()">
                        <button class="btn-task-add" onclick="addFocusTask()">Add Goal</button>
                    </div>
                    <div id="focus-tasks-list" class="task-list"></div>
                </div>

                <div class="focus-card">
                    <h3><span class="focus-card-title"><i class="fa-solid fa-chart-line card-title-icon"></i> Analytics</span></h3>
                    <div class="stats-mini-grid">
                        <div class="stat-box">
                            <div class="stat-icon-wrapper"><i class="fa-solid fa-stopwatch"></i></div>
                            <div class="stat-info">
                                <span id="stat-sessions" class="stat-val">0</span>
                                <span class="stat-label">SESSIONS</span>
                            </div>
                        </div>
                        <div class="stat-box">
                            <div class="stat-icon-wrapper"><i class="fa-solid fa-clock"></i></div>
                            <div class="stat-info">
                                <span id="stat-focus-time" class="stat-val">0.0h</span>
                                <span class="stat-label">TOTAL HOURS</span>
                            </div>
                        </div>
                    </div>
                    <div class="chart-container-wrapper">
                        <canvas id="focus-analytics-chart" style="max-height: 180px; width: 100%;"></canvas>
                    </div>
                </div>
            </div>

        </div>
    `;
};

// --- CORE ENGINE ---
let timerState = {
    mode: 'focus', 
    timeLeft: 25 * 60,
    totalTime: 25 * 60,
    isRunning: false,
    timer: null,
    sessionsToday: 0,
    totalFocusSeconds: 0,
    tasks: [],
    activeAlarm: null,
    settings: {
        focus: 25,
        short: 5,
        long: 15,
        sound: 'piano',
        mute: false
    }
};

window.selectStudyTime = function(mins) {
    mins = parseInt(mins);
    if (!mins || mins < 1) return;

    if (typeof gtag === 'function') {
        gtag('event', 'focus_timer_start', {
            duration_minutes: mins
        });
    }
    
    // Stop any current timer
    clearInterval(timerState.timer);
    timerState.isRunning = false;
    
    // Set time
    timerState.timeLeft = mins * 60;
    timerState.totalTime = mins * 60;
    timerState.mode = 'focus';
    
    // Transition UI
    const setupView = document.getElementById('timer-setup-view');
    const activeView = document.getElementById('timer-active-view');
    
    setupView.style.opacity = '0';
    setTimeout(() => {
        setupView.style.display = 'none';
        activeView.style.display = 'block';
        setTimeout(() => activeView.style.opacity = '1', 50);
        updateDisplay();
        startTimer();
    }, 400);
};

window.resetToSetup = function() {
    clearInterval(timerState.timer);
    timerState.isRunning = false;
    
    const setupView = document.getElementById('timer-setup-view');
    const activeView = document.getElementById('timer-active-view');
    
    activeView.style.opacity = '0';
    setTimeout(() => {
        activeView.style.display = 'none';
        setupView.style.display = 'block';
        setTimeout(() => setupView.style.opacity = '1', 50);
        updatePlayIcon();
    }, 400);
};

window.initFocusFlow = function() {
    console.log("⌚ NeuroSprint Pro Initializing...");
    loadFocusData();
    renderFocusTasks();
    initFocusChart();
    preloadFocusSounds();

    // Restore running timer seamlessly when switching back from another tab/tool or page refresh
    try {
        const raw = localStorage.getItem('neurosprint_active_end');
        if (raw) {
            const saved = JSON.parse(raw);
            if (saved && saved.endTime && saved.endTime > Date.now()) {
                timerState.endTime = saved.endTime;
                timerState.totalTime = saved.totalTime || timerState.totalTime;
                timerState.mode = saved.mode || 'focus';
                timerState.timeLeft = Math.max(0, Math.round((saved.endTime - Date.now()) / 1000));
                timerState.lastTickAt = Date.now();
                timerState.isRunning = true;

                const setupView = document.getElementById('timer-setup-view');
                const activeView = document.getElementById('timer-active-view');
                if (setupView) setupView.style.display = 'none';
                if (activeView) activeView.style.display = 'flex';

                clearInterval(timerState.timer);
                updatePlayIcon();
                updateDisplay();
                timerState.timer = setInterval(syncTimerTick, 500);
            } else {
                localStorage.removeItem('neurosprint_active_end');
            }
        }
    } catch (_) {}

    // Auth-sync check for notifications
    if (Notification.permission === 'default') {
        Notification.requestPermission();
    }
};

function switchMode(mode) {
    if (timerState.isRunning && !confirm("Switching mode will reset the current timer. Proceed?")) return;
    
    clearInterval(timerState.timer);
    timerState.isRunning = false;
    timerState.mode = mode;
    
    const durationMins = timerState.settings[mode] || 25;
    timerState.timeLeft = durationMins * 60;
    timerState.totalTime = durationMins * 60;
    
    // UI Update
    document.querySelectorAll('.mode-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelector(`.mode-btn[onclick="switchMode('${mode}')"]`)?.classList.add('active');
    
    const colors = { focus: '#7B61FF', short: '#00F2FF', long: '#FF2D95' };
    document.documentElement.style.setProperty('--focus-primary', colors[mode]);
    document.getElementById('timer-status-text').innerText = mode === 'focus' ? 'STAYING FOCUSED' : 'TAKING A BREAK';
    
    updateDisplay();
    updatePlayIcon();
}

function toggleTimer() {
    if (timerState.isRunning) {
        pauseTimer();
    } else {
        startTimer();
    }
}

function syncTimerTick() {
    if (!timerState.isRunning || !timerState.endTime) return;
    const now = Date.now();
    const elapsedSec = Math.max(0, Math.floor((now - (timerState.lastTickAt || now)) / 1000));
    if (elapsedSec > 0) {
        if (timerState.mode === 'focus') timerState.totalFocusSeconds += elapsedSec;
        timerState.lastTickAt = now;
    }
    const remaining = Math.max(0, Math.round((timerState.endTime - now) / 1000));
    timerState.timeLeft = remaining;

    if (remaining <= 0) {
        timerState.endTime = null;
        try { localStorage.removeItem('neurosprint_active_end'); } catch (_) {}
        handleSessionEnd();
    } else {
        updateDisplay();
    }
    if (remaining % 15 === 0) saveFocusData();
}

function startTimer() {
    clearInterval(timerState.timer);
    timerState.isRunning = true;
    timerState.endTime = Date.now() + timerState.timeLeft * 1000;
    timerState.lastTickAt = Date.now();
    try {
        localStorage.setItem('neurosprint_active_end', JSON.stringify({
            endTime: timerState.endTime,
            totalTime: timerState.totalTime,
            mode: timerState.mode
        }));
    } catch (_) {}
    updatePlayIcon();
    updateDisplay();

    // Wall-clock tick (250ms check + visibility/focus sync) never drifts or stops in background!
    timerState.timer = setInterval(syncTimerTick, 500);
}

function pauseTimer() {
    if (timerState.isRunning) syncTimerTick();
    clearInterval(timerState.timer);
    timerState.isRunning = false;
    timerState.endTime = null;
    try { localStorage.removeItem('neurosprint_active_end'); } catch (_) {}
    updatePlayIcon();
    saveFocusData();
}

// Keep timer 100% accurate when user switches tabs, minimizes browser, or uses another app
if (!window._neuroSprintBgBound) {
    window._neuroSprintBgBound = true;
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && timerState.isRunning) syncTimerTick();
    });
    window.addEventListener('focus', () => {
        if (timerState.isRunning) syncTimerTick();
    });
}

function resetTimer() {
    pauseTimer();
    const durationMins = timerState.settings[timerState.mode] || 25;
    timerState.timeLeft = durationMins * 60;
    updateDisplay();
}

function skipSession() {
    if (timerState.mode === 'focus') {
        switchMode('short');
    } else {
        switchMode('focus');
    }
}

function updateDisplay() {
    const mins = Math.floor(timerState.timeLeft / 60);
    const secs = timerState.timeLeft % 60;
    const clock = document.getElementById('timer-clock');
    if (clock) clock.innerText = `${mins}:${secs.toString().padStart(2, '0')}`;
    
    const total = timerState.totalTime;
    const current = timerState.timeLeft;
    const percentage = total > 0 ? (current / total) : 0;
    
    const progressCircle = document.getElementById('timer-progress');
    
    if (progressCircle) {
        const circum = 502.65;
        const offset = circum - (percentage * circum);
        progressCircle.style.strokeDasharray = `${circum}`;
        progressCircle.style.strokeDashoffset = offset;
    }
    
    // Update Browser Tab Title
    document.title = `${mins}:${secs.toString().padStart(2, '0')} - NeuroSprint`;
}

function updatePlayIcon() {
    const btn = document.getElementById('main-play-btn');
    if (!btn) return;
    btn.innerHTML = timerState.isRunning ? '<i class="fa-solid fa-pause"></i>' : '<i class="fa-solid fa-play"></i>';
}

async function awardStudyXP(minutes) {
    if (!window.currentUser || window.currentUser.isGuest) return;
    
    // Award roughly 1 XP per 3 minutes (e.g., 10 XP for 30 minutes)
    const xpEarned = Math.max(1, Math.floor(minutes / 3));
    const userEmail = window.currentUser.email;

    try {
        const sb = window.skilDb || window.supabase || (await import('./supabase-config.js?v=1.0')).supabase;
        const uid = window.currentUser.uid || window.currentUser.id;
        if (!sb || !uid) return;

        // Ensure user exists in D1 users table
        const { data: userCheck } = await sb.from('users').select('uid').eq('uid', uid).maybeSingle();
        if (!userCheck) {
            await sb.from('users').insert([{
                uid,
                email: userEmail,
                name: window.currentUser.name || (userEmail ? userEmail.split('@')[0] : 'Scholar'),
                avatar_url: window.currentUser.photo || window.currentUser.avatar || null,
                college_name: window.currentUser.collegeName || window.currentUser.college || 'Unknown',
                xp: xpEarned,
                uploads: 0,
                focusminutes: minutes
            }]);
        } else {
            const { error: rpcError } = await sb.rpc('increment_user_stats', {
                target_email: userEmail,
                xp_delta: xpEarned,
                xp_amount: xpEarned,
                uploads_delta: 0,
                focus_delta: minutes,
                focus_amount: minutes
            });
            if (rpcError) console.error("D1 RPC error:", rpcError);
        }
        console.log(`🌟 Awarded ${xpEarned} XP and logged ${minutes} focus minutes!`);
        if (window.showToast) window.showToast(`+${xpEarned} XP earned!`, "success");
    } catch(e) {
        console.error("Error awarding study XP via D1:", e);
    }
}

function handleSessionEnd() {
    pauseTimer();
    playAlertSound();
    
    const overlay = document.getElementById('session-complete-overlay');
    const title = document.getElementById('overlay-title');
    const msg = document.getElementById('overlay-msg');
    
    const completedMins = Math.max(1, Math.round((timerState.totalTime || (timerState.settings.focus || 25) * 60) / 60));
    timerState.sessionsToday++;
    if (title) title.innerText = "Session Complete!";
    if (msg) msg.innerText = `Great job! ${completedMins}m focus session saved to your progress.`;

    // Award XP
    awardStudyXP(completedMins);

    if (typeof gtag === 'function') {
        gtag('event', 'focus_timer_complete', {
            duration_minutes: completedMins
        });
    }

    timerState.mode = 'focus';
    
    if (overlay) {
        overlay.style.display = 'flex';
        setTimeout(() => overlay.style.opacity = '1', 50);
    }
    
    updateStatsUI();
    saveFocusData();
}

window.stopAlarmSound = function() {
    if (timerState.activeAlarm) {
        timerState.activeAlarm.pause();
        timerState.activeAlarm.currentTime = 0;
        timerState.activeAlarm = null;
    }
    
    const overlay = document.getElementById('session-complete-overlay');
    if (overlay) {
        overlay.style.opacity = '0';
        setTimeout(() => {
            overlay.style.display = 'none';
            if (typeof window.resetToSetup === 'function') {
                window.resetToSetup();
            }
        }, 250);
    } else if (typeof window.resetToSetup === 'function') {
        window.resetToSetup();
    }
};

// --- TASK MANAGEMENT ---
window.addFocusTask = function() {
    const input = document.getElementById('task-name-input');
    const name = input.value.trim();
    if (!name) return;
    
    timerState.tasks.push({
        id: Date.now(),
        name,
        done: false
    });
    
    input.value = '';
    renderFocusTasks();
    saveFocusData();
};

window.toggleFocusTask = function(id) {
    const task = timerState.tasks.find(t => t.id === id);
    if (task) {
        task.done = !task.done;
        renderFocusTasks();
        saveFocusData();
    }
};

window.deleteFocusTask = function(id) {
    timerState.tasks = timerState.tasks.filter(t => t.id !== id);
    renderFocusTasks();
    saveFocusData();
};

function renderFocusTasks() {
    const list = document.getElementById('focus-tasks-list');
    if (!list) return;
    
    const emptyStateHTML = `
        <div class="empty-tasks-state">
            <div class="empty-task-icon"><i class="fa-solid fa-clipboard-list"></i></div>
            <div class="empty-task-title">No Active Targets</div>
            <div class="empty-task-sub">Add your focus goals above to track progress</div>
        </div>
    `;
    
    list.innerHTML = timerState.tasks.map(task => `
        <div class="task-item ${task.done ? 'done' : ''}">
            <div class="task-checkbox" onclick="toggleFocusTask(${task.id})">
                ${task.done ? '<i class="fas fa-check" style="font-size: 10px;"></i>' : ''}
            </div>
            <span class="task-text">${task.name}</span>
            <i class="fas fa-trash task-delete" onclick="deleteFocusTask(${task.id})" title="Delete target"></i>
        </div>
    `).join('') || emptyStateHTML;
    
    const done = timerState.tasks.filter(t => t.done).length;
    const badge = document.getElementById('task-progress-badge');
    if (badge) badge.innerText = `${done}/${timerState.tasks.length}`;
}

// --- SETTINGS CONTROLS ---
window.toggleFocusSettings = function() {
    const panel = document.getElementById('focus-settings-panel');
    if (!panel) return;
    panel.style.display = panel.style.display === 'none' ? 'flex' : 'none';
    
    if (panel.style.display === 'flex') {
        document.getElementById('set-alert-sound').value = timerState.settings.sound || 'piano';
        document.getElementById('set-audio-mute').checked = timerState.settings.mute || false;
    } else {
        // Stop any test sound when settings are closed
        if (timerState.activeAlarm) {
            timerState.activeAlarm.pause();
            timerState.activeAlarm.currentTime = 0;
            timerState.activeAlarm = null;
        }
    }
};

window.updateSettings = function() {
    timerState.settings.sound = document.getElementById('set-alert-sound').value;
    timerState.settings.mute = document.getElementById('set-audio-mute').checked;
    
    saveFocusData();
};

const SOUND_BANK = {
    piano: '/public/sounds/freesound_community-piano-bell-sound-1-27144.mp3',
    zen: '/public/sounds/lucadialessandro-under-the-rain-256186.mp3',
    harry: '/public/sounds/luis_humanoide-school-of-magic-inspired-by-harry-potter-289617.mp3'
};

// Pre-load metadata only (avoids downloading ~4.3 MB of MP3s until played)
let preloadedSounds = {};
function preloadFocusSounds() {
    Object.keys(SOUND_BANK).forEach(key => {
        const audio = new Audio(SOUND_BANK[key]);
        audio.preload = 'metadata';
        preloadedSounds[key] = audio;
    });
}

window.playAlertSound = function(isTest = false) {
    console.log("🔊 playAlertSound triggered (test:", isTest, ")");
    if (!isTest && timerState.settings.mute) return; 
    
    const soundKey = isTest ? document.getElementById('set-alert-sound').value : timerState.settings.sound;
    const url = SOUND_BANK[soundKey] || SOUND_BANK.piano;
    
    // Stop any currently playing audio (prevents overlapping test sounds)
    if (timerState.activeAlarm) {
        timerState.activeAlarm.pause();
        timerState.activeAlarm.currentTime = 0;
        timerState.activeAlarm = null;
    }

    // Use preloaded or new
    const audio = new Audio(url); 
    audio.volume = 1.0; 
    
    if (!isTest) {
        audio.loop = true; 
    }
    
    // Keep reference so we can stop it if they click Test again or close settings
    timerState.activeAlarm = audio;
    
    const playPromise = audio.play();
    if (playPromise !== undefined) {
        playPromise.catch(e => {
            console.error("❌ Audio Blocked:", e);
            if (!isTest) showFocusNotification("⏰ Session Complete!", "Click to hear your alarm.");
        });
    }
};

function showFocusNotification(title, body) {
    if (Notification.permission === 'granted') {
        new Notification(title, { body, icon: '../assets/logo.jpg?v=7.0' });
    }
}


// --- STORAGE & ANALYTICS ---
function saveFocusData() {
    // Map current day (0=Sun, 1=Mon...) to index in ['Mon','Tue',...,'Sun']
    const dayIndex = (new Date().getDay() + 6) % 7;
    
    // Update weekly history
    const history = timerState.weeklyHistory || [0, 0, 0, 0, 0, 0, 0];
    history[dayIndex] = parseFloat((timerState.totalFocusSeconds / 3600).toFixed(2));

    const snapshot = {
        sessionsToday: timerState.sessionsToday,
        totalFocusSeconds: timerState.totalFocusSeconds,
        tasks: timerState.tasks,
        settings: timerState.settings,
        lastDate: new Date().toDateString(),
        weeklyHistory: history
    };
    localStorage.setItem('focusflow_pro_data', JSON.stringify(snapshot));
}

function loadFocusData() {
    const raw = localStorage.getItem('focusflow_pro_data');
    const today = new Date().toDateString();
    
    // Initialize default history
    timerState.weeklyHistory = [0, 0, 0, 0, 0, 0, 0];
    
    if (!raw) return;
    
    const data = JSON.parse(raw);
    
    // Handle daily reset logic
    if (data.lastDate === today) {
        timerState.sessionsToday = data.sessionsToday || 0;
        timerState.totalFocusSeconds = data.totalFocusSeconds || 0;
    } else {
        // It's a new day! Daily counters reset, but history stays.
        timerState.sessionsToday = 0;
        timerState.totalFocusSeconds = 0;
    }
    
    // Restore persistent items
    timerState.tasks = data.tasks || [];
    if (data.settings) timerState.settings = data.settings;
    if (data.weeklyHistory) timerState.weeklyHistory = data.weeklyHistory;
    
    updateStatsUI();
}

function updateStatsUI() {
    const sessEl = document.getElementById('stat-sessions');
    const timeEl = document.getElementById('stat-focus-time');
    
    if (sessEl) sessEl.innerText = timerState.sessionsToday;
    if (timeEl) {
        const hours = (timerState.totalFocusSeconds / 3600).toFixed(1);
        timeEl.innerText = `${hours}h`;
    }
    
    // Refresh chart if it exists
    initFocusChart();
}

let focusChartInstance = null;

function initFocusChart() {
    const canvas = document.getElementById('focus-analytics-chart');
    if (!canvas || !canvas.parentElement) return;
    const wrapper = canvas.parentElement;

    const isLight = document.body.classList.contains('dash-light-mode');
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const rawHistory = Array.isArray(timerState.weeklyHistory) && timerState.weeklyHistory.length === 7
        ? timerState.weeklyHistory.map(v => Math.max(0, Number(v) || 0))
        : [0, 0, 0, 0, 0, 0, 0];
    const todayIdx = (new Date().getDay() + 6) % 7;
    const maxVal = Math.max(...rawHistory, 1);
    const totalWeekHours = rawHistory.reduce((a, b) => a + b, 0);

    // Colors matched to SKiL MATRiX Light & Dark themes
    const labelCol = isLight ? '#5a4d3f' : '#94a3b8';
    const todayLabelCol = isLight ? '#0f766e' : '#34d399';
    const valueCol = isLight ? '#16120d' : '#e4e4e7';
    const mutedCol = isLight ? '#786b5c' : '#64748b';
    const trackBg = isLight ? 'rgba(22, 18, 13, 0.08)' : 'rgba(255, 255, 255, 0.07)';
    const barFill = isLight ? '#0f766e' : '#10b981';
    const barMutedFill = isLight ? 'rgba(15, 118, 110, 0.35)' : 'rgba(16, 185, 129, 0.38)';
    const baselineCol = isLight ? 'rgba(22, 18, 13, 0.14)' : 'rgba(255, 255, 255, 0.10)';

    // Destroy any legacy Chart.js instance
    if (focusChartInstance && typeof focusChartInstance.destroy === 'function') {
        try { focusChartInstance.destroy(); } catch (_) {}
        focusChartInstance = null;
    }

    // Hide raw canvas and render crisp, zero-dependency professional weekly bar chart
    canvas.style.display = 'none';
    let host = wrapper.querySelector('.ff-pro-chart');
    if (!host) {
        host = document.createElement('div');
        host.className = 'ff-pro-chart';
        wrapper.appendChild(host);
    }

    const barsHtml = days.map((day, i) => {
        const hrs = rawHistory[i];
        const isToday = i === todayIdx;
        const pct = hrs > 0 ? Math.max(10, Math.round((hrs / maxVal) * 100)) : 6;
        const valText = hrs > 0 ? `${hrs.toFixed(hrs < 1 ? 1 : 1)}h` : '—';
        return `
            <div style="flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:6px;" title="${day}: ${hrs.toFixed(2)} hours">
                <div style="font-size:0.62rem;font-weight:${isToday ? '700' : '600'};color:${hrs > 0 ? valueCol : mutedCol};font-variant-numeric:tabular-nums;line-height:1;height:12px;">${valText}</div>
                <div style="width:100%;max-width:24px;height:78px;background:${trackBg};border-radius:999px;display:flex;align-items:flex-end;overflow:hidden;border:${isToday ? `1px solid ${barFill}` : '1px solid transparent'};">
                    <div style="width:100%;height:${pct}%;background:${hrs > 0 ? (isToday ? barFill : barMutedFill) : (isToday ? barMutedFill : 'transparent')};border-radius:999px;transition:height 0.35s ease;"></div>
                </div>
                <div style="font-size:0.68rem;font-weight:${isToday ? '800' : '600'};color:${isToday ? todayLabelCol : labelCol};letter-spacing:0.2px;line-height:1;">${day}</div>
            </div>
        `;
    }).join('');

    host.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
            <span style="font-size:0.72rem;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:${labelCol};">Weekly Focus</span>
            <span style="font-size:0.72rem;font-weight:700;color:${todayLabelCol};font-variant-numeric:tabular-nums;">${totalWeekHours.toFixed(1)}h this week</span>
        </div>
        <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:6px;padding-bottom:6px;border-bottom:1px dashed ${baselineCol};">
            ${barsHtml}
        </div>
    `;
}

// Automatically re-render chart when user toggles Light / Dark mode
if (!window._focusChartThemeObserverBound && typeof MutationObserver !== 'undefined') {
    window._focusChartThemeObserverBound = true;
    const obs = new MutationObserver(() => {
        if (document.getElementById('focus-analytics-chart')) {
            initFocusChart();
        }
    });
    obs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
}
