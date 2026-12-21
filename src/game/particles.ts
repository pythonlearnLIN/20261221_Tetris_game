export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  rotation: number;
  vRot: number;
}

export interface FloatingText {
  active: boolean;
  text: string;
  subText: string;
  x: number;
  y: number;
  life: number;
  maxLife: number;
  color: string;
}

const MAX_PARTICLES = 180;
const MAX_FLOATING_TEXTS = 8;

/**
 * Zero-GC fixed-capacity ring buffer pool for particles and floating score callouts.
 */
export class ParticlePool {
  public readonly particles: Particle[];
  public readonly texts: FloatingText[];
  private cursor = 0;
  private textCursor = 0;

  constructor() {
    this.particles = Array.from({ length: MAX_PARTICLES }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 4,
      life: 0,
      maxLife: 1,
      color: '#ffffff',
      rotation: 0,
      vRot: 0,
    }));
    this.texts = Array.from({ length: MAX_FLOATING_TEXTS }, () => ({
      active: false,
      text: '',
      subText: '',
      x: 0,
      y: 0,
      life: 0,
      maxLife: 1,
      color: '#f3efe7',
    }));
  }

  public clear(): void {
    for (const p of this.particles) p.active = false;
    for (const t of this.texts) t.active = false;
  }

  public spawnBurst(x: number, y: number, color: string, count: number, speedScale = 1): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.cursor];
      this.cursor = (this.cursor + 1) % MAX_PARTICLES;
      const angle = Math.random() * Math.PI * 2;
      const speed = (65 + Math.random() * 190) * speedScale;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed - 65 * speedScale;
      p.size = 3 + Math.random() * 4.5;
      p.maxLife = 0.36 + Math.random() * 0.28;
      p.life = p.maxLife;
      p.color = color;
      p.rotation = Math.random() * Math.PI * 2;
      p.vRot = (Math.random() - 0.5) * 10;
    }
  }

  public spawnDust(x: number, y: number, color: string, count = 4): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.cursor];
      this.cursor = (this.cursor + 1) % MAX_PARTICLES;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 18;
      p.y = y;
      p.vx = (Math.random() - 0.5) * 65;
      p.vy = -18 - Math.random() * 42;
      p.size = 2 + Math.random() * 2.5;
      p.maxLife = 0.22 + Math.random() * 0.16;
      p.life = p.maxLife;
      p.color = color;
      p.rotation = 0;
      p.vRot = 0;
    }
  }

  public spawnText(text: string, subText: string, x: number, y: number, color: string): void {
    const t = this.texts[this.textCursor];
    this.textCursor = (this.textCursor + 1) % MAX_FLOATING_TEXTS;
    t.active = true;
    t.text = text;
    t.subText = subText;
    t.x = x;
    t.y = y;
    t.maxLife = 0.95;
    t.life = t.maxLife;
    t.color = color;
  }

  public update(dt: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy += 420 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.vRot * dt;
    }

    for (const t of this.texts) {
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.active = false;
        continue;
      }
      t.y -= 34 * dt;
    }
  }
}
