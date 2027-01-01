const founderData = {
    tanishq: {
        name: "Tanishq Agrawal",
        role: "Founder & CEO • Lead Architect",
        img: "assets/Tanishq agrawal.jpeg?v=3.0",
        bio: "Founder & CEO who architected and built SKiL MATRiX from the ground up—owning end-to-end system architecture, full-stack engineering, database design, AI study tools, Coding Arena, and UI/UX craft.",
        social: {
            github: "https://github.com/tanishqagrawal-dev",
            linkedin: "https://www.linkedin.com/in/tanishq-agrawal-91a505335",
            instagram: "https://www.instagram.com/tanishq_agrawal11?igsh=YmtibTEwcDFsd3No"
        },
        skills: ["System Architecture", "Full-Stack Engineering", "Database Systems", "UI/UX Design"],
        works: ["End-to-End Platform", "Full-Stack & Database Systems", "Coding Arena & AI Suite", "UI/UX & Product Design"]
    },
    yash: {
        name: "Yash Jain",
        role: "Co-Founder & CTO • Cloud & Platform Reliability",
        img: "assets/yash.jpg?v=10.0",
        bio: "Co-Founder & CTO leading cloud security, cloud infrastructure, server stability, and platform reliability—keeping SKiL MATRiX fast, protected, and dependable.",
        social: {
            github: "https://github.com/Yash-Jain2006",
            linkedin: "https://www.linkedin.com/in/yash-jain-jan2006",
            instagram: "https://www.instagram.com/yashjain0601"
        },
        skills: ["Cloud Security", "Cloud Infrastructure", "Server Stability", "Platform Reliability"],
        works: ["Cloud Security", "Cloud Infrastructure", "Server Stability", "Platform Reliability"]
    },
    anoop: {
        name: "Anoop Verma",
        role: "Co-Founder & COO • Founding Mentor",
        img: "assets/anoop.jpg?v=10.0",
        bio: "Co-Founder & COO and our Founding Mentor—contributing early insights to shape the student study experience while guiding the founders with clarity, calm judgment, and long-term direction from day one.",
        social: {
            github: "https://github.com/MakoShar",
            linkedin: "https://www.linkedin.com/in/anoop-verma-12078b322",
            instagram: "https://www.instagram.com/aiden_4178?igsh=MXd2N3dtaXVkdzF2YQ=="
        },
        skills: ["Strategic Guidance", "Founder Advisory", "Study Planning", "Campus Expansion"],
        works: ["Founding Mentorship", "Study Experience Input", "Strategic Guidance"]
    }
};

window.openFounderModal = function (id) {
    const data = founderData[id];
    const modal = document.getElementById('profile-modal');
    if (!modal) return;
    const body = document.getElementById('modal-body-content');
    const content = modal.querySelector('.founder-content');

    body.innerHTML = `
        <div class="modal-profile-header">
            <div class="modal-profile-img" style="--primary: ${data.color || '#00F2FF'}; --secondary: ${data.secondaryColor || '#7B61FF'};">
                <div class="founder-border-glow"></div>
                <div class="founder-border-ring"></div>
                <img src="${data.img}" alt="${data.name}" onerror="this.src='assets/logo.jpg?v=7.0'" style="object-position: center 15%;">
            </div>
            <div class="modal-socials">
                <a href="${data.social.github}" target="_blank" class="social-btn" title="GitHub">
                    <i class="fab fa-github"></i>
                </a>
                <a href="${data.social.linkedin}" target="_blank" class="social-btn" title="LinkedIn">
                    <i class="fab fa-linkedin-in"></i>
                </a>
                <a href="${data.social.instagram}" target="_blank" class="social-btn" title="Instagram">
                    <i class="fab fa-instagram"></i>
                </a>
            </div>
        </div>
        <div class="modal-info">
            <h2>${data.name}</h2>
            <p class="role">${data.role}</p>
        </div>
        <div class="modal-section">
            <h4><i class="far fa-user"></i> About Me</h4>
            <p>${data.bio}</p>
        </div>
        ${data.works ? `
        <div class="modal-section">
            <h4><i class="fas fa-briefcase"></i> What I Worked On</h4>
            <div class="skills-container">
                ${data.works.map(w => '<span class="skill-tag" style="border-color: var(--primary); color: var(--primary);">' + w + '</span>').join('')}
            </div>
        </div>
        ` : ''}
    `;

    modal.classList.add('active');
    setTimeout(() => content.classList.add('active'), 10);
    document.body.style.overflow = 'hidden';
};

window.closeFounderModal = function () {
    const modal = document.getElementById('profile-modal');
    if (!modal) return;
    const content = modal.querySelector('.founder-content');
    content.classList.remove('active');
    setTimeout(() => {
        modal.classList.remove('active');
        document.body.style.overflow = 'auto';
    }, 400);
};

// Add global click listener for modal if not already added
if (typeof window.founderModalListenerAdded === 'undefined') {
    const oldOnClick = window.onclick;
    window.onclick = function (event) {
        if (oldOnClick) oldOnClick(event);
        const modal = document.getElementById('profile-modal');
        if (modal && event.target === modal) {
            window.closeFounderModal();
        }
    };
    window.founderModalListenerAdded = true;
}

document.addEventListener('DOMContentLoaded', () => {
    // Re-initialize lucide icons for dynamically added ones if possible
    if (typeof lucide !== 'undefined') {
        lucide.createIcons();
    }
});
