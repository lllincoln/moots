/** Small confetti burst in the brand shapes: dots, pairs and squiggles. */
export function confetti(canvas: HTMLCanvasElement | null, count = 90) {
  if (!canvas || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width, height } = canvas.getBoundingClientRect();
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = width * dpr; canvas.height = height * dpr;
  ctx.scale(dpr, dpr);
  const colors = ["#3D5AFE", "#FF7A45", "#FFCB2E", "#19B987"];
  const bits = Array.from({ length: count }, (_, i) => {
    const left = i % 2 === 0;
    const angle = (left ? -1.15 : -Math.PI + 1.15) + (Math.random() - 0.5) * 0.8;
    const speed = 9 + Math.random() * 11;
    return { x: left ? -6 : width + 6, y: height * 0.62, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      r: 3 + Math.random() * 5, spin: Math.random() * 6, dspin: (Math.random() - 0.5) * 0.3, kind: i % 3, color: colors[i % 4]! };
  });
  let last = performance.now();
  const frame = (now: number) => {
    const dt = Math.min((now - last) / 16.7, 3); last = now;
    ctx.clearRect(0, 0, width, height);
    let alive = false;
    for (const b of bits) {
      b.vy += 0.38 * dt; b.vx *= 0.985 ** dt; b.x += b.vx * dt; b.y += b.vy * dt; b.spin += b.dspin * dt;
      if (b.y > height + 20) continue;
      alive = true;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.spin); ctx.fillStyle = ctx.strokeStyle = b.color;
      ctx.beginPath();
      if (b.kind === 0) { ctx.arc(0, 0, b.r, 0, 7); ctx.fill(); }
      else if (b.kind === 1) { ctx.arc(-b.r * 0.6, 0, b.r * 0.8, 0, 7); ctx.arc(b.r * 0.6, 0, b.r * 0.8, 0, 7); ctx.fill(); }
      else { ctx.lineWidth = 2.5; ctx.lineCap = "round"; ctx.arc(0, 0, b.r, 0, 2.4); ctx.stroke(); }
      ctx.restore();
    }
    if (alive && canvas.isConnected) requestAnimationFrame(frame); else ctx.clearRect(0, 0, width, height);
  };
  requestAnimationFrame(frame);
}
