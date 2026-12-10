import type { SfxCue } from './audio-dsp.ts';

export interface BossCutsceneOptions {
  overlayEl: HTMLElement | null;
  canvasEl: HTMLCanvasElement | null;
  subtitleEl: HTMLElement | null;
  titleCardEl: HTMLElement | null;
  progressEl: HTMLElement | null;
  skipBtnEl: HTMLButtonElement | null;
  fastAnim?: boolean;
  onSfx?: (cue: SfxCue) => void;
}

interface RainStreak {
  x: number;
  y: number;
  len: number;
  speed: number;
}

interface FogPuff {
  x: number;
  y: number;
  r: number;
  vx: number;
  alpha: number;
}

export class BossCutscenePlayer {
  private readonly overlayEl: HTMLElement | null;
  private readonly canvasEl: HTMLCanvasElement | null;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly subtitleEl: HTMLElement | null;
  private readonly titleCardEl: HTMLElement | null;
  private readonly progressEl: HTMLElement | null;
  private readonly skipBtnEl: HTMLButtonElement | null;
  private readonly totalDurationMs: number;
  private readonly onSfx?: (cue: SfxCue) => void;

  private playing = false;
  private rafId: number | null = null;
  private startTs = 0;
  private onDoneCb: (() => void) | null = null;

  private act1Played = false;
  private stomp1Played = false;
  private stomp2Played = false;
  private act3Played = false;
  private act4Played = false;

  private readonly rain: RainStreak[] = [];
  private readonly fog: FogPuff[] = [];

  private readonly onSkipClick = () => {
    this.skip();
  };

  constructor(opts: BossCutsceneOptions) {
    this.overlayEl = opts.overlayEl;
    this.canvasEl = opts.canvasEl;
    this.ctx = opts.canvasEl ? opts.canvasEl.getContext('2d') : null;
    this.subtitleEl = opts.subtitleEl;
    this.titleCardEl = opts.titleCardEl;
    this.progressEl = opts.progressEl;
    this.skipBtnEl = opts.skipBtnEl;
    this.totalDurationMs = opts.fastAnim ? 2400 : 7000;
    this.onSfx = opts.onSfx;

    for (let i = 0; i < 64; i++) {
      this.rain.push({
        x: ((i * 193) % 1000) / 1000,
        y: ((i * 317) % 1000) / 1000,
        len: 14 + (i % 4) * 6,
        speed: 0.9 + (i % 5) * 0.22,
      });
    }
    for (let i = 0; i < 14; i++) {
      this.fog.push({
        x: (i / 14) * 1.2 - 0.1,
        y: 0.62 + (i % 4) * 0.08,
        r: 90 + (i % 3) * 45,
        vx: (i % 2 === 0 ? 1 : -1) * (0.018 + (i % 3) * 0.008),
        alpha: 0.1 + (i % 3) * 0.05,
      });
    }

    this.skipBtnEl?.addEventListener('click', this.onSkipClick);
  }

  isPlaying(): boolean {
    return this.playing;
  }

  play(onDone?: () => void): void {
    this.cancel();
    this.onDoneCb = onDone || null;

    if (!this.overlayEl || !this.canvasEl || !this.ctx) {
      const cb = this.onDoneCb;
      this.onDoneCb = null;
      cb?.();
      return;
    }

    this.playing = true;
    this.act1Played = false;
    this.stomp1Played = false;
    this.stomp2Played = false;
    this.act3Played = false;
    this.act4Played = false;

    this.overlayEl.classList.remove('hidden');
    this.overlayEl.classList.add('flex');
    if (this.titleCardEl) {
      this.titleCardEl.classList.add('hidden');
      this.titleCardEl.classList.remove('flex');
    }
    if (this.subtitleEl) {
      this.subtitleEl.textContent = '';
      this.subtitleEl.classList.remove('hidden');
    }
    if (this.progressEl) {
      this.progressEl.style.width = '0%';
    }

    this.resizeCanvas();
    this.startTs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.drawFrame(0);

    if (typeof requestAnimationFrame === 'undefined') {
      this.finish();
      return;
    }

    const tick = (now: number) => {
      this.rafId = null;
      if (!this.playing) return;
      const elapsed = Math.max(0, now - this.startTs);
      const p = Math.min(1, elapsed / this.totalDurationMs);
      this.drawFrame(p);
      if (p >= 1) {
        this.finish();
        return;
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  skip(): void {
    if (!this.playing) return;
    this.finish();
  }

  cancel(): void {
    if (this.rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.playing = false;
    this.onDoneCb = null;
    if (this.overlayEl) {
      this.overlayEl.classList.add('hidden');
      this.overlayEl.classList.remove('flex');
    }
    if (this.titleCardEl) {
      this.titleCardEl.classList.add('hidden');
      this.titleCardEl.classList.remove('flex');
    }
  }

  dispose(): void {
    this.cancel();
    this.skipBtnEl?.removeEventListener('click', this.onSkipClick);
  }

  private finish(): void {
    const cb = this.onDoneCb;
    this.cancel();
    cb?.();
  }

  private resizeCanvas(): void {
    if (!this.canvasEl || !this.ctx) return;
    const rect = this.canvasEl.getBoundingClientRect();
    const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
    const w = Math.max(320, Math.round((rect.width || 960) * dpr));
    const h = Math.max(200, Math.round((rect.height || 540) * dpr));
    if (this.canvasEl.width !== w || this.canvasEl.height !== h) {
      this.canvasEl.width = w;
      this.canvasEl.height = h;
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private updateNarrativeAndCues(p: number): void {
    if (!this.act1Played && p >= 0) {
      this.act1Played = true;
      this.onSfx?.('cutscene_drone');
      if (this.subtitleEl) {
        this.subtitleEl.textContent = '«05:05. Гермошлюз крыши захлопнулся за спиной. До рассвета — один шаг.»';
      }
    }

    if (!this.stomp1Played && p >= 0.26) {
      this.stomp1Played = true;
      this.onSfx?.('cutscene_stomp');
      if (this.subtitleEl) {
        this.subtitleEl.textContent = '«Никто не уходит с крыши «Красной линии» с мастер-дампом в руках.»';
      }
    }

    if (!this.stomp2Played && p >= 0.38) {
      this.stomp2Played = true;
      this.onSfx?.('cutscene_stomp');
    }

    if (!this.act3Played && p >= 0.5) {
      this.act3Played = true;
      this.onSfx?.('cutscene_charge');
      if (this.subtitleEl) {
        this.subtitleEl.textContent = '«Активирую протокол подавления. Покажи, на что способен твой алгоритм, Бегущий.»';
      }
    }

    if (!this.act4Played && p >= 0.74) {
      this.act4Played = true;
      this.onSfx?.('cutscene_title');
      if (this.subtitleEl) {
        this.subtitleEl.textContent = '';
        this.subtitleEl.classList.add('hidden');
      }
      if (this.titleCardEl) {
        this.titleCardEl.classList.remove('hidden');
        this.titleCardEl.classList.add('flex');
      }
    }

    if (this.progressEl) {
      this.progressEl.style.width = `${Math.round(p * 100)}%`;
    }
  }

  private drawFrame(p: number): void {
    if (!this.canvasEl || !this.ctx) return;
    this.updateNarrativeAndCues(p);

    const ctx = this.ctx;
    const rect = this.canvasEl.getBoundingClientRect();
    const w = Math.max(320, rect.width || 960);
    const h = Math.max(200, rect.height || 540);

    // Camera stomp shake on Act 2 impacts
    let shakeX = 0;
    let shakeY = 0;
    const stompDecay1 = p >= 0.26 && p < 0.35 ? 1 - (p - 0.26) / 0.09 : 0;
    const stompDecay2 = p >= 0.38 && p < 0.47 ? 1 - (p - 0.38) / 0.09 : 0;
    const titleDecay = p >= 0.74 && p < 0.85 ? 1 - (p - 0.74) / 0.11 : 0;
    const shakeAmp = Math.max(stompDecay1 * 7, stompDecay2 * 9, titleDecay * 8);
    if (shakeAmp > 0.1) {
      shakeX = Math.sin(p * 180) * shakeAmp;
      shakeY = Math.cos(p * 230) * shakeAmp;
    }

    ctx.save();
    ctx.clearRect(0, 0, w, h);
    ctx.translate(shakeX, shakeY);

    // 1. Pre-dawn crimson-violet sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#05020C');
    sky.addColorStop(0.5, '#19061E');
    sky.addColorStop(0.76, '#3B0823');
    sky.addColorStop(1, '#0A0412');
    ctx.fillStyle = sky;
    ctx.fillRect(-16, -16, w + 32, h + 32);

    // Distant pre-dawn horizon glow & city skyline silhouettes
    const horizonY = h * 0.56;
    const glow = ctx.createRadialGradient(w * 0.5, horizonY, 20, w * 0.5, horizonY, w * 0.55);
    glow.addColorStop(0, 'rgba(255, 30, 66, 0.32)');
    glow.addColorStop(0.5, 'rgba(245, 158, 11, 0.12)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#090312';
    const buildings = [0.06, 0.14, 0.09, 0.18, 0.11, 0.07, 0.15, 0.1, 0.17, 0.08, 0.12, 0.07];
    const bw = w / buildings.length;
    buildings.forEach((bhRatio, i) => {
      const bh = h * bhRatio;
      ctx.fillRect(i * bw, horizonY - bh, bw - 2, bh + 4);
    });

    // Sweeping rooftop searchlights
    for (const side of [-1, 1]) {
      const sx = w * (side < 0 ? 0.14 : 0.86);
      const sy = horizonY + 12;
      const angle = -Math.PI / 2 + Math.sin(p * 6.5 + side) * 0.42;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(angle);
      const beam = ctx.createLinearGradient(0, 0, h * 0.85, 0);
      beam.addColorStop(0, 'rgba(255, 30, 66, 0.25)');
      beam.addColorStop(1, 'rgba(255, 30, 66, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(h * 0.85, -75);
      ctx.lineTo(h * 0.85, 75);
      ctx.lineTo(0, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 2. Perspective rooftop floor + Helipad H circle
    const zoom = 1 + Math.min(1, p / 0.72) * 0.26;
    ctx.save();
    ctx.translate(w / 2, horizonY + (h - horizonY) * 0.38);
    ctx.scale(zoom, zoom);
    ctx.translate(-w / 2, -(horizonY + (h - horizonY) * 0.38));

    const floorGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    floorGrad.addColorStop(0, '#120820');
    floorGrad.addColorStop(1, '#07030E');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(-30, horizonY, w + 60, h - horizonY + 40);

    // Perspective grid & helipad H
    ctx.strokeStyle = 'rgba(255, 30, 66, 0.24)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(w * 0.5, horizonY + h * 0.22, w * 0.24, h * 0.085, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(245, 158, 11, 0.32)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(w * 0.43, horizonY + h * 0.18);
    ctx.lineTo(w * 0.41, horizonY + h * 0.26);
    ctx.moveTo(w * 0.57, horizonY + h * 0.18);
    ctx.lineTo(w * 0.59, horizonY + h * 0.26);
    ctx.moveTo(w * 0.42, horizonY + h * 0.22);
    ctx.lineTo(w * 0.58, horizonY + h * 0.22);
    ctx.stroke();

    // 3. Boss Exosuit Silhouette emerging from crimson fog (Act 2 -> 4)
    const reveal = Math.max(0, Math.min(1, (p - 0.16) / 0.38));
    const stepBounce =
      (stompDecay1 > 0 ? Math.sin(stompDecay1 * Math.PI) * 7 : 0) +
      (stompDecay2 > 0 ? Math.sin(stompDecay2 * Math.PI) * 9 : 0);
    const bossScale = 0.72 + reveal * 0.46;
    const bossX = w * 0.5;
    const bossY = horizonY + h * 0.12 - stepBounce;

    // Ground stomp shockwave rings
    if (stompDecay1 > 0 || stompDecay2 > 0) {
      const prog = stompDecay1 > 0 ? 1 - stompDecay1 : 1 - stompDecay2;
      ctx.strokeStyle = `rgba(255, 30, 66, ${(1 - prog) * 0.75})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(bossX, bossY + 56 * bossScale, 40 + prog * 180, 12 + prog * 46, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (reveal > 0.02) {
      ctx.save();
      ctx.translate(bossX, bossY);
      ctx.scale(bossScale, bossScale);
      ctx.globalAlpha = Math.min(1, 0.2 + reveal * 0.85);

      // Heavy armored legs
      ctx.fillStyle = '#0F0817';
      ctx.strokeStyle = '#7F1D1D';
      ctx.lineWidth = 2;
      ctx.fillRect(-34, 18, 22, 46);
      ctx.strokeRect(-34, 18, 22, 46);
      ctx.fillRect(12, 18, 22, 46);
      ctx.strokeRect(12, 18, 22, 46);

      // Massive torso & broad pauldrons
      ctx.fillStyle = '#180B24';
      ctx.fillRect(-46, -42, 92, 64);
      ctx.strokeStyle = '#FF1E42';
      ctx.strokeRect(-46, -42, 92, 64);

      // Shoulder pauldrons
      ctx.fillStyle = '#260D33';
      ctx.fillRect(-66, -48, 26, 38);
      ctx.strokeRect(-66, -48, 26, 38);
      ctx.fillRect(40, -48, 26, 38);
      ctx.strokeRect(40, -48, 26, 38);

      // Rotary cannon arm (right) & hydraulic ram shield arm (left)
      ctx.fillStyle = '#334155';
      ctx.fillRect(46, -12, 22, 48);
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(-72, -16, 20, 52);

      // Helmet
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-20, -68, 40, 28);
      ctx.strokeStyle = '#F43F5E';
      ctx.strokeRect(-20, -68, 40, 28);

      // Act 3: Crimson Visor Ignition, Kinetic Shield & Targeting Laser
      const weaponWake = Math.max(0, Math.min(1, (p - 0.5) / 0.22));
      if (weaponWake > 0) {
        ctx.fillStyle = `rgba(255, 30, 66, ${weaponWake})`;
        ctx.fillRect(-13, -57, 26, 5);
        ctx.fillStyle = `rgba(254, 202, 202, ${weaponWake})`;
        ctx.fillRect(-9, -56, 18, 3);

        // Kinetic Shield Arc
        ctx.strokeStyle = `rgba(56, 189, 248, ${weaponWake * 0.85})`;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, -12, 84, -Math.PI * 0.72, Math.PI * 0.72);
        ctx.stroke();

        // Sweeping crimson laser sight
        const sweepX = Math.sin(p * 18) * 180;
        ctx.strokeStyle = `rgba(255, 30, 66, ${weaponWake * 0.7})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(57, 14);
        ctx.lineTo(sweepX, 210);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Volumetric drifting crimson fog
    for (const puff of this.fog) {
      const fx = (((puff.x + p * puff.vx * 18) % 1.3) + 1.3) % 1.3 - 0.15;
      const gx = fx * w;
      const gy = puff.y * h;
      const fg = ctx.createRadialGradient(gx, gy, 8, gx, gy, puff.r);
      fg.addColorStop(0, `rgba(190, 18, 60, ${puff.alpha})`);
      fg.addColorStop(1, 'rgba(190, 18, 60, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(gx, gy, puff.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // 5. Slanted neon rain streaks
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.24)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const r of this.rain) {
      const rx = ((r.x + p * r.speed * 0.45) % 1) * w;
      const ry = ((r.y + p * r.speed * 3.2) % 1) * h;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 4, ry + r.len);
    }
    ctx.stroke();

    // Act 4 Title Flash
    if (titleDecay > 0) {
      ctx.fillStyle = `rgba(255, 30, 66, ${titleDecay * 0.28})`;
      ctx.fillRect(0, 0, w, h);
    }

    // Vignette
    const vig = ctx.createRadialGradient(w / 2, h / 2, w * 0.22, w / 2, h / 2, w * 0.68);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.72)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    ctx.restore();
  }
}
