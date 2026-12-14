// 3D block divider between the main content and the footer.
// The bars animate to random heights every time the divider scrolls into view.
(function () {
    const svg = document.querySelector("svg.footer-divider");
    if (!svg) return;

    const NS = "http://www.w3.org/2000/svg";
    const W = 1440;
    const H = 320;
    const DX = 18; // extrusion depth, x
    const DY = -14; // extrusion depth, y
    const STEP = 32; // tops snap to this grid to keep the blocky look
    const MIN_TOP = 0;
    const MAX_TOP = 288;
    // Visitors who prefer reduced motion get a calmer version: every bar moves
    // at once, with no stagger wave and no overshoot.
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const DURATION = reducedMotion ? 900 : 700;
    const STAGGER = reducedMotion ? 0 : 25;
    const COLORS = { front: "#2A3140", top: "#3D4659", side: "#1E2430" };

    const initialTops = [256, 32, 224, 256, 128, 192, 128, 224, 0, 96, 128, 288, 192, 128, 224, 128, 224, 256, 160, 160, 256, 64];
    const n = initialTops.length;
    const w = W / n;

    const bars = initialTops.map((top, i) => {
        const make = (tag, fill) => {
            const el = document.createElementNS(NS, tag);
            el.setAttribute("fill", fill);
            svg.appendChild(el);
            return el;
        };
        // Order matters: side, top, then front, drawn left to right so each
        // front face covers the hidden parts of the previous block.
        const bar = {
            x0: i * w,
            x1: (i + 1) * w,
            side: make("path", COLORS.side),
            topFace: make("path", COLORS.top),
            front: make("rect", COLORS.front),
            y: top,
        };
        bar.front.setAttribute("x", bar.x0);
        bar.front.setAttribute("width", w + 1.5);
        draw(bar);
        return bar;
    });

    function draw(bar) {
        const { x0, x1, y } = bar;
        bar.side.setAttribute("d", `M${x1},${y}L${x1 + DX},${y + DY}L${x1 + DX},${H}L${x1},${H}Z`);
        bar.topFace.setAttribute("d", `M${x0},${y}L${x0 + DX},${y + DY}L${x1 + DX},${y + DY}L${x1},${y}Z`);
        bar.front.setAttribute("y", y);
        bar.front.setAttribute("height", H - y);
    }

    function randomTop() {
        const steps = (MAX_TOP - MIN_TOP) / STEP;
        return MIN_TOP + Math.round(Math.random() * steps) * STEP;
    }

    const easeOutBack = (t) => {
        const c1 = 1.4;
        const c3 = c1 + 1;
        return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    };

    const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
    const ease = reducedMotion ? easeOutCubic : easeOutBack;

    let frame = null;

    function shuffle() {
        cancelAnimationFrame(frame);
        const start = performance.now();
        const plan = bars.map((bar, i) => ({
            bar,
            from: bar.y,
            to: randomTop(),
            delay: i * STAGGER,
        }));

        const tick = (now) => {
            let running = false;
            for (const p of plan) {
                const t = Math.min(Math.max((now - start - p.delay) / DURATION, 0), 1);
                if (t < 1) running = true;
                p.bar.y = Math.max(MIN_TOP, p.from + (p.to - p.from) * ease(t));
                draw(p.bar);
            }
            if (running) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
    }

    if (!("IntersectionObserver" in window)) return;

    new IntersectionObserver(
        (entries) => {
            for (const entry of entries) {
                if (entry.isIntersecting) shuffle();
            }
        },
        { threshold: 0.4 }
    ).observe(svg);
})();
