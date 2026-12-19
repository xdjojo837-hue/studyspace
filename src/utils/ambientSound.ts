/**
 * Original Web Audio synthesized ambient sound generator (zero external copyrighted audio).
 * Supports soft rain, warm cafe noise, and calm waves with volume and mute controls.
 */
export type AmbientSoundType = 'rain' | 'cafe' | 'waves';

export class AmbientSoundEngine {
  private ctx: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private sourceNode: AudioBufferSourceNode | null = null;
  private lfoNode: OscillatorNode | null = null;
  private playing = false;
  private currentType: AmbientSoundType = 'rain';
  private volume = 0.25;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, type: AmbientSoundType): AudioBuffer {
    const bufferSize = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;

    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      if (type === 'rain') {
        // Pink-ish soft rain
        data[i] = (lastOut + 0.06 * white) / 1.06;
        lastOut = data[i];
        data[i] *= 2.2;
      } else if (type === 'cafe') {
        // Warm brown noise murmur
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 3.0;
      } else {
        // Gentle waves base
        data[i] = (lastOut + 0.03 * white) / 1.03;
        lastOut = data[i];
        data[i] *= 2.6;
      }
    }
    return buffer;
  }

  public start(type: AmbientSoundType = this.currentType): boolean {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    this.stop();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const buffer = this.createNoiseBuffer(ctx, type);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = type === 'rain' ? 'bandpass' : 'lowpass';
    filter.frequency.value = type === 'rain' ? 900 : type === 'cafe' ? 380 : 520;
    filter.Q.value = type === 'rain' ? 0.6 : 0.8;

    const gain = ctx.createGain();
    gain.gain.value = this.muted ? 0 : this.volume;

    if (type === 'waves') {
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.12;
      lfoGain.gain.value = this.muted ? 0 : this.volume * 0.45;
      lfo.connect(lfoGain);
      lfoGain.connect(gain.gain);
      lfo.start();
      this.lfoNode = lfo;
    }

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    this.sourceNode = src;
    this.gainNode = gain;
    this.currentType = type;
    this.playing = true;
    return true;
  }

  public stop(): void {
    try {
      this.sourceNode?.stop();
      this.sourceNode?.disconnect();
      this.lfoNode?.stop();
      this.lfoNode?.disconnect();
      this.gainNode?.disconnect();
    } catch {
      // Safe cleanup
    }
    this.sourceNode = null;
    this.lfoNode = null;
    this.gainNode = null;
    this.playing = false;
  }

  public setVolume(v: number): void {
    this.volume = Math.min(1, Math.max(0, v));
    if (this.gainNode && !this.muted) {
      this.gainNode.gain.value = this.volume;
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.gainNode) {
      this.gainNode.gain.value = muted ? 0 : this.volume;
    }
  }

  public isPlaying(): boolean {
    return this.playing;
  }
}

export const ambientSound = new AmbientSoundEngine();

export const AMBIENT_SOUND_LABELS: { id: AmbientSoundType; label: string }[] = [
  { id: 'rain', label: 'เสียงฝนเบา ๆ' },
  { id: 'cafe', label: 'เสียงบรรยากาศร้านกาแฟ' },
  { id: 'waves', label: 'เสียงคลื่นสงบ' },
];

export const AMBIENT_SOUND_LABELS_TH: Record<AmbientSoundType, string> = {
  rain: 'เสียงฝนเบา ๆ',
  cafe: 'เสียงบรรยากาศร้านกาแฟ',
  waves: 'เสียงคลื่นสงบ',
};
