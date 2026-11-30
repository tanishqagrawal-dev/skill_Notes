const fs = require('fs');

const caJs = fs.readFileSync('js/coding-arena.js', 'utf8');
const lines = caJs.split('\n');
lines.forEach((l, i) => {
    if (l.toLowerCase().includes('loader') || l.toLowerCase().includes('loading') || l.toLowerCase().includes('skeleton') || l.toLowerCase().includes('shimmer')) {
        console.log(`CA Line ${i+1}: ${l.trim().slice(0, 140)}`);
    }
});

// Also search in css for coding arena loader / skeleton
const css = fs.readFileSync('css/dashboard.css', 'utf8');
const cssLines = css.split('\n');
cssLines.forEach((l, i) => {
    if (l.toLowerCase().includes('.ca-') && (l.toLowerCase().includes('load') || l.toLowerCase().includes('shimmer') || l.toLowerCase().includes('skeleton'))) {
        console.log(`CSS Line ${i+1}: ${l.trim().slice(0, 140)}`);
    }
});
