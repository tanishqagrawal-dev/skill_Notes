/**
 * Deep Linking Routing Utility for SKiL MATRiX
 * Supports Clean URLs (e.g. /medicaps-university and /medicaps-university/software-engineering),
 * backward-compatible Hash Routing (#/notes/...), and deep state resolution.
 */

// Reserved paths that should never be parsed as a college slug
const RESERVED_PATHS = new Set([
    'pages', 'dashboard', 'notes', 'auth', 'login', 'about', 'terms', 'privacy',
    'contact', 'api', 'assets', 'css', 'js', 'data', 'dist', 'scripts',
    'server', 'subscription', 'share', 'coding-arena', 'ping', 'index.html', '404.html',
    'timetable', 'reviews'
]);

export const RoutingSystem = {
    /**
     * Helper to create URL-safe kebab-case slugs.
     */
    slugify(text) {
        if (!text) return '';
        return text.toString()
            .toLowerCase()
            .trim()
            .replace(/[\s_]+/g, '-')
            .replace(/[^\w\-]+/g, '')
            .replace(/\-\-+/g, '-')
            .replace(/^-+/, '')
            .replace(/-+$/, '');
    },

    /**
     * Resolves the canonical clean slug for a college dynamically from its name/id.
     */
    getCollegeSlug(college) {
        if (!college) return '';
        const id = (college.id || college).toString().toLowerCase();
        // If college has a display name, derive slug from it
        if (college.name) {
            const derived = this.slugify(college.name);
            if (derived) return derived;
        }
        // Look up live GlobalData.colleges if only an id string was passed
        const live = (typeof window !== 'undefined' && window.GlobalData?.colleges)
            ? window.GlobalData.colleges.find(c => String(c.id || '').toLowerCase() === id)
            : null;
        if (live?.name) {
            const derived = this.slugify(live.name);
            if (derived) return derived;
        }
        return this.slugify(id);
    },

    /**
     * Resolves the canonical clean slug for a subject.
     */
    getSubjectSlug(subject) {
        if (!subject) return '';
        if (subject.name) {
            const derived = this.slugify(subject.name);
            if (derived) return derived;
        }
        const id = (subject.id || subject).toString();
        return this.slugify(id);
    },

    /**
     * Resolves the canonical clean slug for a branch.
     */
    getBranchSlug(branch) {
        if (!branch) return '';
        const id = (branch.id || branch).toString().toLowerCase();
        return this.slugify(id);
    },

    /**
     * Matches branch from URL segment dynamically against live branches.
     */
    matchBranch(segment, branches = []) {
        if (!segment) return null;
        const normalized = this.slugify(segment);

        for (const b of branches) {
            const key = b.branch_key || b.id || '';
            if (key && (key.toLowerCase() === normalized || this.slugify(key) === normalized)) {
                return b;
            }
            if (b.name && this.slugify(b.name) === normalized) {
                return b;
            }
        }

        // Common short alias fallback (cs -> cse)
        if (normalized === 'cs' || normalized === 'computer-science') {
            return branches.find(b => (b.branch_key || b.id) === 'cse') || { id: 'cse', name: 'Computer Science' };
        }
        return null;
    },

    /**
     * Determines whether a path segment matches a college dynamically.
     */
    matchCollege(segment, colleges = []) {
        if (!segment) return null;
        const normalized = this.slugify(segment);

        // 1. Check against live passed colleges array
        for (const c of colleges) {
            if (c.id && (c.id.toLowerCase() === normalized || this.slugify(c.id) === normalized)) {
                return c;
            }
            if (c.name && this.slugify(c.name) === normalized) {
                return c;
            }
        }

        // 2. Resilient fallback for any college slug
        return {
            id: normalized,
            name: normalized.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
        };
    },

    /**
     * Parses the current URL for filters.
     * Prioritizes clean pathname (/college/subject), falls back to hash and query params.
     */
    parseURLFilters() {
        const pathname = window.location.pathname;
        const hash = window.location.hash;
        const searchParams = new URLSearchParams(window.location.search);

        let detectedCollege = null;
        let detectedStream = null;
        let detectedSubject = null;
        let detectedBranch = null;
        let detectedYear = null;
        let detectedSemester = null;

        // 1. Parse Pathname: e.g.
        // /medicaps-university
        // /medicaps-university/cse
        // /medicaps-university/csbs
        // /medicaps-university/cse/software-engineering
        // /medicaps-university/csbs/software-engineering
        let pathSegments = pathname.split('/').filter(p => Boolean(p) && p !== 'index.html');
        // Support 404 query fallback: /pages/dashboard.html?/medicaps-university/...
        if (window.location.search && window.location.search.startsWith('?/')) {
            const queryPath = decodeURIComponent(window.location.search.slice(2).split('&')[0]);
            pathSegments = queryPath.split('/').filter(Boolean);
        }

        // If first segment is not a reserved system path
        if (pathSegments.length > 0 && !RESERVED_PATHS.has(pathSegments[0].toLowerCase())) {
            const colleges = (window.GlobalData && window.GlobalData.colleges) ? window.GlobalData.colleges : [];
            const branches = (window.GlobalData && window.GlobalData.branches) ? window.GlobalData.branches : [];
            const matchedCol = this.matchCollege(pathSegments[0], colleges);
            if (matchedCol) {
                detectedCollege = matchedCol.id;

                if (pathSegments[1] && !RESERVED_PATHS.has(pathSegments[1].toLowerCase())) {
                    const matchedBranch = this.matchBranch(pathSegments[1], branches);
                    if (matchedBranch) {
                        detectedBranch = matchedBranch.id;
                        // Support /college/branch/sem-5 and /college/branch/sem-5/subject
                        const seg2 = pathSegments[2] ? pathSegments[2].toLowerCase() : '';
                        const semMatch = seg2.match(/^(?:sem(?:ester)?-?)?([1-8])$/);
                        if (semMatch) {
                            detectedSemester = `Semester ${semMatch[1]}`;
                            const sNum = parseInt(semMatch[1], 10);
                            detectedYear = sNum >= 7 ? '4th-year' : sNum >= 5 ? '3rd-year' : sNum >= 3 ? '2nd-year' : '1st-year';
                            if (pathSegments[3] && !RESERVED_PATHS.has(pathSegments[3].toLowerCase())) {
                                detectedSubject = pathSegments[3];
                            }
                        } else if (pathSegments[2] && !RESERVED_PATHS.has(pathSegments[2].toLowerCase())) {
                            detectedSubject = pathSegments[2];
                        }
                    } else {
                        // 2nd segment is not a branch (fallback for legacy 2-segment URL /college/subject)
                        detectedSubject = pathSegments[1];
                    }
                }
            }
        }

        // 2. Parse Hash: fallback for legacy deep links (e.g. #/notes/medicaps/cse/3rd-year/semester-5/se)
        if (!detectedCollege && hash) {
            const hashParts = hash.split('/').filter(p =>
                p !== '' &&
                p !== '#' &&
                p !== '#notes' &&
                p !== 'notes'
            );

            if (hashParts.length >= 6) {
                detectedCollege = hashParts[0] || null;
                detectedStream = hashParts[1] || null;
                detectedBranch = hashParts[2] || null;
                detectedYear = hashParts[3] || null;
                detectedSemester = hashParts[4] || null;
                detectedSubject = hashParts[5] || null;
            } else if (hashParts.length > 0) {
                detectedCollege = hashParts[0] || null;
                detectedBranch = hashParts[1] || null;
                detectedYear = hashParts[2] || null;
                detectedSemester = hashParts[3] || null;
                detectedSubject = hashParts[4] || null;
            }
        }

        // 3. Parse Query Params as final fallback
        return {
            college: detectedCollege || searchParams.get('college') || null,
            stream: detectedStream || searchParams.get('stream') || null,
            branch: detectedBranch || searchParams.get('branch') || null,
            year: detectedYear || searchParams.get('year') || null,
            semester: detectedSemester || searchParams.get('sem') || null,
            subject: detectedSubject || searchParams.get('subject') || null
        };
    },

    /**
     * Resolves full subject context (branch, stream, semester, year) from college, subject, optional branch, and optional semester.
     */
    resolveSubjectContext(collegeId, subjectSlugOrId, GlobalData, preferredBranchId = null, preferredSemester = null) {
        if (!GlobalData || !GlobalData.subjects || !subjectSlugOrId) return null;

        const targetSlug = this.slugify(subjectSlugOrId);
        const colId = collegeId ? collegeId.toLowerCase() : null;
        const prefBranch = preferredBranchId ? this.slugify(preferredBranchId) : null;
        const prefSemNum = preferredSemester ? (String(preferredSemester).match(/\d+/) || [null])[0] : null;

        // Helper to search within matching branch/semester or any branch
        const findInEntries = (filterBranch, filterSemNum = null) => {
            for (const [key, subList] of Object.entries(GlobalData.subjects)) {
                // Key format can be: "branch-Semester X" or "college-branch-Semester X"
                const parts = key.split('-');
                let keyCollege = null;
                let branchId = null;
                let semester = null;

                if (parts.length >= 3 && GlobalData.colleges && GlobalData.colleges.some(c => c.id === parts[0])) {
                    keyCollege = parts[0];
                    branchId = parts[1];
                    semester = parts.slice(2).join('-');
                } else {
                    branchId = parts[0];
                    semester = parts.slice(1).join('-');
                }

                if (keyCollege && colId && keyCollege !== colId) continue;
                if (filterBranch && this.slugify(branchId) !== filterBranch) continue;
                if (filterSemNum) {
                    const keySemNum = (semester.match(/\d+/) || [null])[0];
                    if (keySemNum !== filterSemNum) continue;
                }

                for (const s of subList) {
                    const sIdSlug = this.slugify(s.id);
                    const sNameSlug = this.slugify(s.name);
                    const sCodeSlug = this.slugify(s.code || '');

                    if (s.id === subjectSlugOrId || sIdSlug === targetSlug || sNameSlug === targetSlug || (sCodeSlug && sCodeSlug === targetSlug)) {
                        const branchObj = (GlobalData.branches || []).find(b => b.id === branchId) || { id: branchId, name: branchId.toUpperCase() };
                        const streamObj = (GlobalData.streams || []).find(st => (st.branches || []).includes(branchId)) || { id: 'btech', name: 'B.Tech' };

                        let yearName = '1st Year';
                        const semNumMatch = semester.match(/\d+/);
                        if (semNumMatch) {
                            const semNum = parseInt(semNumMatch[0], 10);
                            if (semNum >= 7) yearName = '4th Year';
                            else if (semNum >= 5) yearName = '3rd Year';
                            else if (semNum >= 3) yearName = '2nd Year';
                            else yearName = '1st Year';
                        }

                        return {
                            subject: { id: s.id, name: s.name, code: s.code || '' },
                            branch: branchObj,
                            stream: streamObj,
                            semester: semester,
                            year: yearName
                        };
                    }
                }
            }
            return null;
        };

        // 1. If branch was explicitly requested in URL: STRICT branch (and semester if provided) isolation
        if (prefBranch) {
            if (prefSemNum) {
                const exactMatch = findInEntries(prefBranch, prefSemNum);
                if (exactMatch) return exactMatch;
            }
            const branchMatch = findInEntries(prefBranch, null);
            if (branchMatch) {
                return branchMatch;
            }
            const requestedBranch = (GlobalData.branches || []).find(b => this.slugify(b.id) === prefBranch || b.id.toLowerCase() === preferredBranchId.toLowerCase()) || { id: preferredBranchId, name: preferredBranchId.toUpperCase() };
            const streamObj = (GlobalData.streams || []).find(st => (st.branches || []).includes(requestedBranch.id)) || { id: 'btech', name: 'B.Tech' };
            const formattedName = subjectSlugOrId.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
            const resolvedSem = prefSemNum ? `Semester ${prefSemNum}` : null;
            const resolvedYear = prefSemNum ? (parseInt(prefSemNum, 10) >= 7 ? '4th Year' : parseInt(prefSemNum, 10) >= 5 ? '3rd Year' : parseInt(prefSemNum, 10) >= 3 ? '2nd Year' : '1st Year') : null;
            return {
                subject: { id: subjectSlugOrId, name: formattedName, code: '' },
                branch: requestedBranch,
                stream: streamObj,
                semester: resolvedSem,
                year: resolvedYear
            };
        }

        // 2. Only when NO branch was specified (legacy 2-segment fallback /college/subject):
        return findInEntries(null, prefSemNum);
    },

    /**
     * Updates the browser URL based on selection state using Clean URLs.
     * Examples:
     * - College selected: /medicaps-university
     * - Subject selected: /medicaps-university/software-engineering
     * - No college selected: /pages/dashboard#/notes
     */
    updateURLOnFilterChange(state, usePush = false) {
        if (!state) return;

        const collegeId = state.college ? (state.college.id || state.college) : null;
        if (!collegeId) {
            // No college selected: Keep on notes hub and reset document title
            const isLegacyPages = window.location.pathname.startsWith('/pages/dashboard');
            const cleanBase = isLegacyPages ? '/pages/dashboard#/notes' : '/notes';
            const current = window.location.pathname + (window.location.hash || '');
            if (typeof document !== 'undefined') {
                document.title = 'Notes Hub | SKiL MATRiX Notes';
            }
            if (current !== cleanBase) {
                if (usePush) {
                    window.history.pushState(state, '', cleanBase);
                } else {
                    window.history.replaceState(state, '', cleanBase);
                }
            }
            return;
        }

        const collegeSlug = this.getCollegeSlug(state.college);
        const branchSlug = state.branch ? this.getBranchSlug(state.branch) : '';
        const semNumMatch = state.semester ? String(state.semester).match(/\d+/) : null;
        const semSeg = semNumMatch ? `sem-${semNumMatch[0]}` : '';
        const subjectObj = state.subject;
        let targetPath = `/${collegeSlug}`;

        if (branchSlug && semSeg && subjectObj) {
            const subjectSlug = this.getSubjectSlug(subjectObj);
            targetPath = `/${collegeSlug}/${branchSlug}/${semSeg}/${subjectSlug}`;
        } else if (branchSlug && subjectObj) {
            const subjectSlug = this.getSubjectSlug(subjectObj);
            targetPath = `/${collegeSlug}/${branchSlug}/${subjectSlug}`;
        } else if (branchSlug && semSeg) {
            targetPath = `/${collegeSlug}/${branchSlug}/${semSeg}`;
        } else if (branchSlug) {
            targetPath = `/${collegeSlug}/${branchSlug}`;
        } else if (subjectObj) {
            const subjectSlug = this.getSubjectSlug(subjectObj);
            targetPath = `/${collegeSlug}/${subjectSlug}`;
        }

        const currentFullPath = window.location.pathname + (window.location.hash || '');
        if (currentFullPath !== targetPath && window.location.pathname !== targetPath) {
            if (usePush) {
                window.history.pushState(state, '', targetPath);
            } else {
                window.history.replaceState(state, '', targetPath);
            }

            let metaTitle = `${state.college?.name || 'College'} | SKiL MATRiX Notes`;
            let metaDesc = `Free study notes, PYQs & resources for ${state.college?.name || 'College'}.`;
            if (subjectObj && subjectObj.name) {
                metaTitle = `${subjectObj.name} | ${state.college?.name || 'College'}`;
                metaDesc = `Study notes, PYQs & resources for ${subjectObj.name}.`;
            } else if (state.branch && state.branch.name) {
                metaTitle = `${state.branch.name} | ${state.college?.name || 'College'}`;
                metaDesc = `Study notes & resources for ${state.branch.name}.`;
            }
            if (typeof document !== 'undefined') {
                document.title = metaTitle;
            }
            this.updateMetaTags(metaTitle, metaDesc, targetPath);

            if (typeof window.trackSPAView === 'function') {
                window.trackSPAView(targetPath, metaTitle);
            }
        }
    },

    /**
     * Applies filters to the UI by resolving data and navigating steps.
     * Handles both full 5-level routes, clean 3-level (/college/branch/subject), and legacy 2-level Clean URLs.
     */
    applyFiltersToUI(GlobalData, stateApplier) {
        let route = this.parseURLFilters();
        if (!route.college) return null;

        const colleges = (GlobalData && GlobalData.colleges) ? GlobalData.colleges : [];
        const college = this.matchCollege(route.college, colleges) || colleges.find(c => c.id === route.college);

        if (!college) return null;

        // Sync page title and social meta tags
        let initTitle = `${college.name} | SKiL MATRiX Notes`;
        let initDesc = `Free study notes, PYQs & resources for ${college.name}.`;
        if (route.subject) {
            const formattedSub = route.subject.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
            initTitle = `${formattedSub} | ${college.name}`;
            initDesc = `Study notes, PYQs & resources for ${formattedSub}.`;
        } else if (route.branch) {
            const formattedBr = route.branch.toUpperCase();
            initTitle = `${formattedBr} | ${college.name}`;
            initDesc = `Study notes & resources for ${formattedBr}.`;
        }
        if (typeof document !== 'undefined') {
            document.title = initTitle;
        }
        this.updateMetaTags(initTitle, initDesc, window.location.pathname);

        stateApplier('college', { id: college.id, name: college.name });

        if (route.stream && GlobalData.getStreamsForCollege) {
            const stream = GlobalData.getStreamsForCollege(college.id).find(s => s.id === route.stream);
            if (stream) stateApplier('stream', { id: stream.id, name: stream.name });
        }

        // If route has branch AND subject (optionally with semester): e.g. /medicaps-university/cse/sem-5/software-engineering
        if (route.branch && route.subject) {
            const branch = (GlobalData.branches || []).find(b => b.id === route.branch) || { id: route.branch, name: route.branch.toUpperCase() };
            stateApplier('branch', branch);
            if (route.semester) stateApplier('semester', route.semester);

            const resolved = this.resolveSubjectContext(college.id, route.subject, GlobalData, route.branch, route.semester);
            if (resolved) {
                stateApplier('stream', resolved.stream);
                stateApplier('branch', resolved.branch);
                if (resolved.year) stateApplier('year', resolved.year);
                if (resolved.semester) stateApplier('semester', resolved.semester);
                stateApplier('subject', resolved.subject);
                return "SHOW_NOTES";
            }
            return "SUBJECT_STEP";
        }

        // If route has branch AND semester number without subject: e.g. /medicaps-university/cse/sem-5
        if (route.branch && route.semester && !route.subject) {
            const branch = (GlobalData.branches || []).find(b => b.id === route.branch) || { id: route.branch, name: route.branch.toUpperCase() };
            const stream = (GlobalData.streams || []).find(st => (st.branches || []).includes(branch.id)) || { id: 'btech', name: 'B.Tech' };
            const semNum = (String(route.semester).match(/\d+/) || [null])[0];
            stateApplier('stream', stream);
            stateApplier('branch', branch);
            stateApplier('semester', semNum ? `Semester ${semNum}` : route.semester);
            if (semNum) {
                const n = parseInt(semNum, 10);
                stateApplier('year', n >= 7 ? '4th Year' : n >= 5 ? '3rd Year' : n >= 3 ? '2nd Year' : '1st Year');
            }
            return "SUBJECT_STEP";
        }

        // If route has subject without branch (legacy 2-segment): e.g. /medicaps-university/software-engineering
        if (route.subject && (!route.branch || !route.semester)) {
            const resolved = this.resolveSubjectContext(college.id, route.subject, GlobalData);
            if (resolved) {
                stateApplier('stream', resolved.stream);
                stateApplier('branch', resolved.branch);
                stateApplier('year', resolved.year);
                stateApplier('semester', resolved.semester);
                stateApplier('subject', resolved.subject);
                return "SHOW_NOTES";
            }
            return "SUBJECT_STEP";
        }

        // If route has branch without subject: e.g. /medicaps-university/cse or /medicaps-university/csbs
        if (route.branch && !route.year) {
            const branch = (GlobalData.branches || []).find(b => b.id === route.branch) || { id: route.branch, name: route.branch.toUpperCase() };
            stateApplier('branch', branch);
            const stream = (GlobalData.streams || []).find(st => (st.branches || []).includes(branch.id)) || { id: 'btech', name: 'B.Tech' };
            stateApplier('stream', stream);
            return "SEMESTER_STEP";
        }

        // Standard multi-step navigation (or legacy hash)
        if (route.branch) {
            const branch = (GlobalData.branches || []).find(b => b.id === route.branch);
            if (branch) {
                stateApplier('branch', { id: branch.id, name: branch.name });
                if (route.year) {
                    const year = (GlobalData.years || []).find(y => y.toLowerCase().replace(/\s+/g, '-') === route.year);
                    if (year) {
                        stateApplier('year', year);
                        if (route.semester) {
                            const sem = ['Semester 1', 'Semester 2', 'Semester 3', 'Semester 4', 'Semester 5', 'Semester 6', 'Semester 7', 'Semester 8']
                                .find(s => s.toLowerCase().replace(/\s+/g, '-') === route.semester || s.includes(route.semester));
                            if (sem) {
                                stateApplier('semester', sem);
                                if (route.subject) {
                                    const key = `${branch.id}-${sem}`;
                                    const collegeKey = `${college.id}-${key}`;
                                    const subject = ((GlobalData.subjects && GlobalData.subjects[collegeKey]) || (GlobalData.subjects && GlobalData.subjects[key]) || [])
                                        .find(s => s.id === route.subject || this.slugify(s.name) === this.slugify(route.subject));
                                    if (subject) {
                                        stateApplier('subject', { id: subject.id, name: subject.name, code: subject.code || '' });
                                        return "SHOW_NOTES";
                                    }
                                }
                                return "SUBJECT_STEP";
                            }
                        }
                        return "SEMESTER_STEP";
                    }
                }
                return "YEAR_STEP";
            }
        }

        if (GlobalData.getStreamsForCollege && GlobalData.getStreamsForCollege(college.id).length > 0) {
            return "STREAM_STEP";
        }
        return "BRANCH_STEP";
    },

    /**
     * Generates a clean canonical path based on state.
     */
    generateCanonicalPath(state) {
        if (!state || !state.college) return '/notes';
        const collegeSlug = this.getCollegeSlug(state.college);
        const branchSlug = state.branch ? this.getBranchSlug(state.branch) : '';
        const semNumMatch = state.semester ? String(state.semester).match(/\d+/) : null;
        const semSeg = semNumMatch ? `sem-${semNumMatch[0]}` : '';
        const subjectSlug = state.subject ? this.getSubjectSlug(state.subject) : '';

        if (branchSlug && semSeg && subjectSlug) {
            return `/${collegeSlug}/${branchSlug}/${semSeg}/${subjectSlug}`;
        }
        if (branchSlug && subjectSlug) {
            return `/${collegeSlug}/${branchSlug}/${subjectSlug}`;
        }
        if (branchSlug && semSeg) {
            return `/${collegeSlug}/${branchSlug}/${semSeg}`;
        }
        if (branchSlug) {
            return `/${collegeSlug}/${branchSlug}`;
        }
        if (subjectSlug) {
            return `/${collegeSlug}/${subjectSlug}`;
        }
        return `/${collegeSlug}`;
    },

    /**
     * Generates a full shareable clean URL.
     * E.g. https://skilmatrix.site/medicaps-university/software-engineering
     */
    getShareableURL(state) {
        const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
        const origin = isLocal ? window.location.origin : 'https://skilmatrix.site';
        const cleanPath = this.generateCanonicalPath(state);
        return origin + cleanPath;
    },

    /**
     * Parses timetable deep-links like /timetable/mu/cs/5 or query params.
     */
    parseTimetableRoute() {
        if (typeof window === 'undefined') return null;
        const pathname = window.location.pathname.toLowerCase().replace(/\/$/, '');
        const parts = pathname.split('/').filter(Boolean);
        const searchParams = new URLSearchParams(window.location.search);

        // Case A: Path starting with /timetable (e.g. /timetable/mu/cs/5)
        if (parts[0] === 'timetable') {
            const collegeSlug = parts[1] || searchParams.get('college') || searchParams.get('c');
            const branchSlug = parts[2] || searchParams.get('branch') || searchParams.get('b');
            const semSlug = parts[3] || searchParams.get('sem') || searchParams.get('semester') || searchParams.get('s');
            return this.resolveTimetableParams(collegeSlug, branchSlug, semSlug);
        }

        // Case B: Query param ?tab=timetable&college=mu&branch=cs&sem=5
        if (searchParams.get('tab') === 'timetable') {
            const collegeSlug = searchParams.get('college') || searchParams.get('c');
            const branchSlug = searchParams.get('branch') || searchParams.get('b');
            const semSlug = searchParams.get('sem') || searchParams.get('semester') || searchParams.get('s');
            return this.resolveTimetableParams(collegeSlug, branchSlug, semSlug);
        }

        return null;
    },

    /**
     * Resolves raw college/branch/sem slugs to canonical DB IDs.
     */
    resolveTimetableParams(colSlug, brSlug, semSlug) {
        let college = null;
        let branch = null;
        let semester = null;

        if (colSlug) {
            const normCol = this.slugify(colSlug);
            if (normCol === 'mu' || normCol === 'medicaps' || normCol === 'medicaps-university') {
                college = 'medicaps';
            } else if (normCol === 'svvv' || normCol === 'svvv-indore') {
                college = 'svvv-indore';
            } else if (normCol === 'ips' || normCol === 'ips-academy') {
                college = 'ips';
            } else {
                college = normCol;
            }
        }

        if (brSlug) {
            const normBr = this.slugify(brSlug);
            if (normBr === 'cs' || normBr === 'cse' || normBr === 'computer-science') {
                branch = 'cse';
            } else if (normBr === 'csbs') {
                branch = 'csbs';
            } else if (normBr === 'ec' || normBr === 'ece' || normBr === 'electronics') {
                branch = 'ece';
            } else if (normBr === 'ee' || normBr === 'electrical') {
                branch = 'ee';
            } else if (normBr === 'me' || normBr === 'mech' || normBr === 'mechanical') {
                branch = 'me';
            } else if (normBr === 'ai' || normBr === 'ml' || normBr === 'aiml' || normBr === 'ai-ml') {
                branch = 'aiml';
            } else if (normBr === 'ibm' || normBr === 'advanced-ai-ibm') {
                branch = 'advanced-ai-ibm';
            } else if (normBr === 'vlsi') {
                branch = 'vlsi';
            } else if (normBr === 'ce' || normBr === 'civil') {
                branch = 'ce';
            } else {
                branch = normBr;
            }
        }

        if (semSlug) {
            const rawSem = semSlug.toString().toLowerCase().replace(/[^0-9]/g, '');
            if (rawSem && ['1', '2', '3', '4', '5', '6', '7', '8'].includes(rawSem)) {
                semester = `Semester ${rawSem}`;
            }
        }

        return { college, branch, semester };
    },

    /**
     * Updates Open Graph and Twitter meta tags in DOM for WhatsApp and web previews.
     */
    updateMetaTags(title, desc, path) {
        if (typeof document === 'undefined') return;
        const setMeta = (attr, val, content) => {
            let el = document.querySelector(`meta[${attr}="${val}"]`);
            if (!el) {
                el = document.createElement('meta');
                el.setAttribute(attr, val);
                document.head.appendChild(el);
            }
            el.setAttribute('content', content);
        };
        setMeta('name', 'description', desc);
        setMeta('property', 'og:title', title);
        setMeta('property', 'og:description', desc);
        setMeta('property', 'og:url', `https://skilmatrix.site${path}`);
        setMeta('name', 'twitter:title', title);
        setMeta('name', 'twitter:description', desc);
    },

    /**
     * Copies the current clean shareable link to clipboard.
     */
    async copyShareLink(state) {
        const url = this.getShareableURL(state);
        try {
            await navigator.clipboard.writeText(url);
            return true;
        } catch (err) {
            console.error('Failed to copy link via navigator:', err);
            const textArea = document.createElement("textarea");
            textArea.value = url;
            document.body.appendChild(textArea);
            textArea.select();
            document.execCommand("copy");
            document.body.removeChild(textArea);
            return true;
        }
    }
};

// Aliases for backward compatibility
RoutingSystem.parseRoute = RoutingSystem.parseURLFilters;
RoutingSystem.updateURL = RoutingSystem.updateURLOnFilterChange;
RoutingSystem.initFromURL = RoutingSystem.applyFiltersToUI;

// Expose globally
if (typeof window !== 'undefined') {
    window.RoutingSystem = RoutingSystem;
}
