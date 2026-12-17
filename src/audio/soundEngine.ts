import type { ShotType, SoundEvent, SoundEventType } from '../types/game';

/**
 * 羽神学院 3D — Pure Web Audio API Procedural Sound Engine
 * Zero external audio asset dependencies; synthesizes indoor arena acoustics,
 * high-tension badminton string pops, smashes, cork thuds, net cord slaps,
 * PVC sneaker squeaks, crowd reactions, umpire cues, and UI feedback.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSendGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private volume = 0.78;
  private lastSqueakTime = 0;

  /** Lazily initializes or resumes the AudioContext (safe to call on user gesture). */
  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // Browser autoplay guard; will resume on next interaction.
      });
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.015,
      );
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(
        this.volume,
        this.ctx.currentTime,
        0.015,
      );
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  /** Unified SoundEvent dispatcher for SimulationController / Engine callbacks. */
  public play(event: SoundEvent): void {
    if (this.muted) return;
    const intensity = Math.max(0.05, Math.min(1, event.intensity ?? 0.8));
    const pan = Math.max(-1, Math.min(1, event.pan ?? 0));

    switch (event.type) {
      case 'hit_smash':
        this.playRacketHit('smash', intensity, pan);
        break;
      case 'hit_clear':
        this.playRacketHit('clear', intensity, pan);
        break;
      case 'hit_drop':
        this.playRacketHit('drop', intensity, pan);
        break;
      case 'hit_drive':
        this.playRacketHit('drive', intensity, pan);
        break;
      case 'hit_net':
        this.playRacketHit('net_spin', intensity, pan);
        break;
      case 'hit_serve':
        this.playRacketHit('serve_short', intensity, pan);
        break;
      case 'whoosh':
        this.playWhoosh(intensity, pan);
        break;
      case 'floor_bounce':
        this.playFloorBounce(intensity, pan);
        break;
      case 'net_cord':
        this.playNetCord(intensity, pan);
        break;
      case 'sneaker_squeak':
        this.playSneakerSqueak(intensity, pan);
        break;
      case 'split_step':
        this.playSplitStep(intensity, pan);
        break;
      case 'crowd_cheer':
        this.playCrowdCheer(intensity);
        break;
      case 'crowd_gasp':
        this.playCrowdGasp(intensity);
        break;
      case 'whistle':
        this.playWhistle(intensity);
        break;
      case 'point_win':
        this.playPointResult(true);
        break;
      case 'point_lose':
        this.playPointResult(false);
        break;
      case 'perfect_chime':
        this.playPerfectChime(intensity);
        break;
      case 'ui_click':
        this.playUiClick();
        break;
      case 'countdown_tick':
        this.playCountdownTick(intensity > 0.9);
        break;
    }
  }

  /** Convenience helper mapping any ShotType directly to a SoundEventType. */
  public static shotTypeToSoundEvent(shotType: ShotType): SoundEventType {
    switch (shotType) {
      case 'smash':
      case 'net_kill':
        return 'hit_smash';
      case 'clear':
      case 'lift':
        return 'hit_clear';
      case 'drop':
        return 'hit_drop';
      case 'drive':
        return 'hit_drive';
      case 'net_spin':
        return 'hit_net';
      case 'serve_short':
      case 'serve_high':
        return 'hit_serve';
    }
  }

  // --------------------------------------------------------------------------
  // Procedural Sound Generators
  // --------------------------------------------------------------------------

  /**
   * High-tension badminton string pop scaled by shot type & impact velocity.
   * Combines a tight string-bed harmonic transient, metallic string crack,
   * and (for smashes) a punchy sub-bass boom + racket air-cut whoosh.
   */
  public playRacketHit(shotType: ShotType, intensity = 0.85, pan = 0): void {
    const ctx = this.readyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const isSmash = shotType === 'smash' || shotType === 'net_kill';
    const isSoft =
      shotType === 'net_spin' ||
      shotType === 'drop' ||
      shotType === 'serve_short';
    const isDrive = shotType === 'drive';

    const out = this.createPannedDestination(ctx, pan, isSmash ? 0.34 : 0.22);

    // 1. Crisp string-bed transient burst (bandpass noise)
    const noise = this.createNoiseSource(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(
      isSmash ? 3750 : isSoft ? 2150 : isDrive ? 3200 : 2850,
      now,
    );
    bp.Q.setValueAtTime(isSmash ? 2.4 : isSoft ? 3.2 : 2.8, now);

    const crackGain = ctx.createGain();
    const crackPeak = (isSmash ? 1.05 : isSoft ? 0.38 : 0.75) * intensity;
    const crackDur = isSmash ? 0.048 : isSoft ? 0.022 : 0.036;
    crackGain.gain.setValueAtTime(0.0001, now);
    crackGain.gain.linearRampToValueAtTime(crackPeak, now + 0.0025);
    crackGain.gain.exponentialRampToValueAtTime(0.0008, now + crackDur);

    noise.connect(bp);
    bp.connect(crackGain);
    crackGain.connect(out);
    noise.start(now);
    noise.stop(now + crackDur + 0.01);

    // 2. Pitched hollow string-ping / cork snap (distinctive "PAK!" resonance)
    const osc = ctx.createOscillator();
    osc.type = isSmash ? 'triangle' : 'sine';
    const startFreq = isSmash
      ? 1850 + Math.random() * 140
      : isSoft
        ? 980 + Math.random() * 80
        : 1420 + Math.random() * 120;
    const endFreq = isSmash ? 240 : isSoft ? 360 : 310;
    const pingDur = isSmash ? 0.068 : isSoft ? 0.028 : 0.048;

    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + pingDur);

    const pingGain = ctx.createGain();
    const pingPeak = (isSmash ? 0.68 : isSoft ? 0.24 : 0.46) * intensity;
    pingGain.gain.setValueAtTime(0.0001, now);
    pingGain.gain.linearRampToValueAtTime(pingPeak, now + 0.002);
    pingGain.gain.exponentialRampToValueAtTime(0.0008, now + pingDur);

    osc.connect(pingGain);
    pingGain.connect(out);
    osc.start(now);
    osc.stop(now + pingDur + 0.01);

    // 3. Secondary metallic tension overtone (28-30lb string ring)
    if (!isSoft) {
      const overtone = ctx.createOscillator();
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(isSmash ? 4400 : 3500, now);
      overtone.frequency.exponentialRampToValueAtTime(1650, now + 0.032);

      const ovGain = ctx.createGain();
      ovGain.gain.setValueAtTime(0.0001, now);
      ovGain.gain.linearRampToValueAtTime(
        (isSmash ? 0.24 : 0.13) * intensity,
        now + 0.0015,
      );
      ovGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.035);

      overtone.connect(ovGain);
      ovGain.connect(out);
      overtone.start(now);
      overtone.stop(now + 0.04);
    }

    // 4. Heavy smash sub-bass boom + crisp air-cut whoosh
    if (isSmash) {
      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(155, now);
      sub.frequency.exponentialRampToValueAtTime(44, now + 0.16);

      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.0001, now);
      subGain.gain.linearRampToValueAtTime(0.62 * intensity, now + 0.006);
      subGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.18);

      sub.connect(subGain);
      subGain.connect(out);
      sub.start(now);
      sub.stop(now + 0.19);

      this.playWhoosh(Math.min(1, intensity * 0.85), pan);
    }
  }

  /** Aerodynamic racket whip whoosh. */
  public playWhoosh(intensity = 0.7, pan = 0): void {
    const ctx = this.readyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const dur = 0.14;
    const out = this.createPannedDestination(ctx, pan, 0.12);

    const noise = this.createNoiseSource(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.6, now);
    filter.frequency.setValueAtTime(340, now);
    filter.frequency.exponentialRampToValueAtTime(1750, now + dur * 0.45);
    filter.frequency.exponentialRampToValueAtTime(420, now + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.28 * intensity, now + dur * 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    noise.start(now);
    noise.stop(now + dur + 0.02);
  }

  /** Shuttle cork thud hitting the PVC mat floor. */
  public playFloorBounce(intensity = 0.7, pan = 0): void {
    const ctx = this.readyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.createPannedDestination(ctx, pan, 0.16);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.055);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.36 * intensity, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.06);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.07);

    // Subtle cork-on-rubber tap transient
    const noise = this.createNoiseSource(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.14 * intensity, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

    noise.connect(lp);
    lp.connect(nGain);
    nGain.connect(out);
    noise.start(now);
    noise.stop(now + 0.035);
  }

  /** Nylon net tape / mesh slap when shuttle clips the net. */
  public playNetCord(intensity = 0.75, pan = 0): void {
    const ctx = this.readyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.createPannedDestination(ctx, pan, 0.2);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(540, now);
    osc.frequency.exponentialRampToValueAtTime(195, now + 0.085);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.32 * intensity, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.095);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.11);

    const noise = this.createNoiseSource(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1700, now);
    bp.Q.setValueAtTime(3.0, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.24 * intensity, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(out);
    noise.start(now);
    noise.stop(now + 0.065);
  }

  /** Authentic rubber badminton shoe chirp on indoor PVC mat during lunge/brake. */
  public playSneakerSqueak(intensity = 0.6, pan = 0): void {
    const ctx = this.readyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Rate-limit squeaks slightly so rapid movement never grates.
    if (now - this.lastSqueakTime < 0.14) return;
    this.lastSqueakTime = now;

    const dur = 0.058 + Math.random() * 0.032;
    const out = this.createPannedDestination(ctx, pan, 0.22);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const baseFreq = 2350 + Math.random() * 550;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.28, now + dur * 0.42);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.86, now + dur);

    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(baseFreq * 1.05, now);
    hp.Q.setValueAtTime(5.0, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11 * intensity, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + dur);

    osc.connect(hp);
    hp.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  /** Crisp twin-foot landing thud + mini squeak for Split-Step (启动步). */
  public playSplitStep(intensity = 0.8, pan = 0): void {
    const ctx = this.readyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.createPannedDestination(ctx, pan, 0.18);

    [0, 0.022].forEach((offset, idx) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145 - idx * 15, t);
      osc.frequency.exponentialRampToValueAtTime(52, t + 0.055);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.28 * intensity, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.06);

      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.07);
    });

    this.playSneakerSqueak(intensity * 0.75, pan);
  }

  /** Stadium crowd applause swell for winning rallies / match victories. */
  public playCrowdCheer(intensity = 0.75): void {
    const ctx = this.readyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const dur = 1.45;
    const out = this.createPannedDestination(ctx, 0, 0.45);

    // Filtered pink-ish crowd wash
    const noise = this.createNoiseSource(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1150, now);
    bp.frequency.linearRampToValueAtTime(1550, now + 0.4);
    bp.frequency.linearRampToValueAtTime(950, now + dur);
    bp.Q.setValueAtTime(0.75, now);

    const washGain = ctx.createGain();
    washGain.gain.setValueAtTime(0.0001, now);
    washGain.gain.linearRampToValueAtTime(0.18 * intensity, now + 0.22);
    washGain.gain.setValueAtTime(0.16 * intensity, now + 0.72);
    washGain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    noise.connect(bp);
    bp.connect(washGain);
    washGain.connect(out);
    noise.start(now);
    noise.stop(now + dur + 0.05);

    // Individual stochastic clap transients layered across stereo field
    const clapCount = Math.round(10 + intensity * 8);
    for (let i = 0; i < clapCount; i++) {
      const t = now + 0.05 + Math.random() * (dur - 0.35);
      const clapPan = (Math.random() - 0.5) * 1.4;
      const clapOut = this.createPannedDestination(ctx, clapPan, 0.28);

      const cNoise = this.createNoiseSource(ctx);
      const cBp = ctx.createBiquadFilter();
      cBp.type = 'bandpass';
      cBp.frequency.setValueAtTime(1400 + Math.random() * 1400, t);
      cBp.Q.setValueAtTime(2.2, t);

      const cGain = ctx.createGain();
      const envFade = 1 - (t - now) / dur;
      cGain.gain.setValueAtTime(0.0001, t);
      cGain.gain.linearRampToValueAtTime(
        0.09 * intensity * envFade,
        t + 0.004,
      );
      cGain.gain.exponentialRampToValueAtTime(0.0005, t + 0.036);

      cNoise.connect(cBp);
      cBp.connect(cGain);
      cGain.connect(clapOut);
      cNoise.start(t);
      cNoise.stop(t + 0.045);
    }
  }

  /** Crowd gasp for dramatic smashes, close Hawk-Eye calls, or net cord tumbles. */
  public playCrowdGasp(intensity = 0.7): void {
    const ctx = this.readyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const dur = 0.42;
    const out = this.createPannedDestination(ctx, 0, 0.4);

    const noise = this.createNoiseSource(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(620, now);
    bp.frequency.exponentialRampToValueAtTime(1480, now + 0.16);
    bp.frequency.exponentialRampToValueAtTime(840, now + dur);
    bp.Q.setValueAtTime(1.8, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.16 * intensity, now + 0.11);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    noise.connect(bp);
    bp.connect(gain);
    gain.connect(out);
    noise.start(now);
    noise.stop(now + dur + 0.03);
  }

  /** Umpire whistle / service signal. */
  public playWhistle(intensity = 0.7): void {
    const ctx = this.readyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const dur = 0.26;
    const out = this.createPannedDestination(ctx, 0, 0.3);

    const carrier = ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(2820, now);

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(36, now);

    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(65, now);

    lfo.connect(lfoGain);
    lfoGain.connect(carrier.frequency);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.16 * intensity, now + 0.02);
    gain.gain.setValueAtTime(0.15 * intensity, now + dur - 0.045);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    carrier.connect(gain);
    gain.connect(out);

    carrier.start(now);
    lfo.start(now);
    carrier.stop(now + dur + 0.02);
    lfo.stop(now + dur + 0.02);
  }

  /** Point won / lost broadcast chime. */
  public playPointResult(won: boolean): void {
    const ctx = this.readyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.createPannedDestination(ctx, 0, 0.25);
    const notes = won ? [523.25, 659.25, 783.99, 1046.5] : [392.0, 311.13];

    notes.forEach((freq, i) => {
      const t = now + i * (won ? 0.065 : 0.11);
      const dur = won ? 0.24 : 0.22;
      const osc = ctx.createOscillator();
      osc.type = won ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(won ? 0.15 : 0.12, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0006, t + dur);

      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    });
  }

  /** Crystalline harmonic chime for PERFECT timing / 3-star completion. */
  public playPerfectChime(intensity = 0.8): void {
    const ctx = this.readyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.createPannedDestination(ctx, 0, 0.3);
    const harmonics = [880, 1318.5, 1760];

    harmonics.forEach((freq, idx) => {
      const t = now + idx * 0.028;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(
        (0.11 / (idx + 1)) * intensity,
        t + 0.006,
      );
      gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.32);

      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.35);
    });
  }

  /** Crisp UI click feedback. */
  public playUiClick(): void {
    const ctx = this.readyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1280, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.018);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0006, now + 0.022);

    osc.connect(gain);
    gain.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.028);
  }

  /** Countdown tick (higher pitch on GO / final beat). */
  public playCountdownTick(isGo = false): void {
    const ctx = this.readyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isGo ? 1046.5 : 660, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(isGo ? 0.18 : 0.12, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0006, now + (isGo ? 0.2 : 0.09));

    osc.connect(gain);
    gain.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + (isGo ? 0.22 : 0.11));
  }

  // --------------------------------------------------------------------------
  // Internal Audio Graph & Procedural Buffers
  // --------------------------------------------------------------------------

  private readyContext(): AudioContext | null {
    if (this.muted) return null;
    const ctx = this.ensureContext();
    if (!ctx) return null;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof window === 'undefined') return null;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      const ctx = new AudioCtx();
      const masterGain = ctx.createGain();
      masterGain.gain.value = this.muted ? 0 : this.volume;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -10;
      compressor.knee.value = 18;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.12;

      masterGain.connect(compressor);
      compressor.connect(ctx.destination);

      // Subtle indoor arena reverb impulse (~0.55s stereo decay)
      const reverb = ctx.createConvolver();
      reverb.buffer = this.buildArenaImpulse(ctx, 0.55, 2.8);
      const reverbSendGain = ctx.createGain();
      reverbSendGain.gain.value = 0.24;
      reverbSendGain.connect(reverb);
      reverb.connect(masterGain);

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.compressor = compressor;
      this.reverbNode = reverb;
      this.reverbSendGain = reverbSendGain;
      this.noiseBuffer = this.buildNoiseBuffer(ctx, 2.0);
      return ctx;
    } catch {
      return null;
    }
  }

  private createPannedDestination(
    ctx: AudioContext,
    pan: number,
    reverbMix = 0.2,
  ): AudioNode {
    const panner =
      typeof ctx.createStereoPanner === 'function'
        ? ctx.createStereoPanner()
        : null;

    if (panner) {
      panner.pan.setValueAtTime(
        Math.max(-1, Math.min(1, pan)),
        ctx.currentTime,
      );
      panner.connect(this.masterGain!);
      if (this.reverbSendGain && reverbMix > 0) {
        const wet = ctx.createGain();
        wet.gain.value = reverbMix;
        panner.connect(wet);
        wet.connect(this.reverbSendGain);
      }
      return panner;
    }

    return this.masterGain!;
  }

  private createNoiseSource(ctx: AudioContext): AudioBufferSourceNode {
    if (!this.noiseBuffer) {
      this.noiseBuffer = this.buildNoiseBuffer(ctx, 2.0);
    }
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    return src;
  }

  private buildNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private buildArenaImpulse(
    ctx: AudioContext,
    durationSec: number,
    decay: number,
  ): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const channel = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const envelope = Math.pow(1 - t, decay);
        // Gentle early reflection shimmer + smooth gymnasium tail
        channel[i] = (Math.random() * 2 - 1) * envelope * 0.45;
      }
    }
    return impulse;
  }
}

export const soundEngine = new SoundEngine();
