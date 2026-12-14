// Bulletproof Web Audio API synthesized animal sound engine for "Voa desbravador, voa!"
import { ClubUnitName, loadSelectedUnit } from './clubUnits';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean = false;
  private currentUnit: ClubUnitName = loadSelectedUnit();

  constructor() {
    if (typeof localStorage === 'undefined') return;
    try {
      const saved =
        localStorage.getItem('patinho_voador_muted') ??
        localStorage.getItem('sapinho_voador_muted');
      if (saved === 'true') {
        this.muted = true;
      }
    } catch {
      // Ignore storage access errors
    }
  }

  public setUnit(unit: ClubUnitName): void {
    this.currentUnit = unit;
  }

  public getUnit(): ClubUnitName {
    return this.currentUnit;
  }

  private resolveUnit(unit?: ClubUnitName): ClubUnitName {
    return unit ?? this.currentUnit;
  }

  private getOrCreateContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = new AudioCtx();
      this.noiseBuffer = null;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.85;

      // Gentle limiter prevents clipping on mobile speakers during rapid taps or choruses
      if (typeof this.ctx.createDynamicsCompressor === 'function') {
        const limiter = this.ctx.createDynamicsCompressor();
        limiter.threshold.value = -10;
        limiter.knee.value = 12;
        limiter.ratio.value = 6;
        limiter.attack.value = 0.004;
        limiter.release.value = 0.12;
        this.masterGain.connect(limiter);
        limiter.connect(this.ctx.destination);
      } else {
        this.masterGain.connect(this.ctx.destination);
      }
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 1.0);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  public unlock(): void {
    const ctx = this.getOrCreateContext();
    if (!ctx) return;

    if (ctx.state !== 'running') {
      ctx.resume().catch(() => {});
    }

    try {
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
    } catch {
      // Ignore unlock errors
    }
  }

  private runWithContext(playFn: (ctx: AudioContext, dest: AudioNode) => void): void {
    if (this.muted) return;
    const ctx = this.getOrCreateContext();
    if (!ctx || !this.masterGain) return;
    const dest = this.masterGain;

    if (ctx.state === 'running') {
      playFn(ctx, dest);
      return;
    }

    ctx
      .resume()
      .then(() => {
        if (!this.muted && ctx.state === 'running') {
          playFn(ctx, dest);
        }
      })
      .catch(() => {});
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem('patinho_voador_muted', String(muted));
      } catch {
        // Ignore storage errors
      }
    }
    if (!muted) {
      this.unlock();
    }
  }

  public toggleMute(): boolean {
    const nextMuted = !this.muted;
    this.setMuted(nextMuted);
    if (!nextMuted) {
      this.playUnitCall(this.currentUnit);
    }
    return nextMuted;
  }

  // Helper: filtered breath/wing/rasp noise burst using the cached buffer
  private scheduleNoiseBurst(
    ctx: AudioContext,
    dest: AudioNode,
    startTime: number,
    duration: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    q: number,
    peakGain: number
  ): void {
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const offset = Math.random() * 0.4;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(40, freqStart), startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + duration);
    filter.Q.value = q;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(0.018, duration * 0.28));
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    noise.start(startTime, offset, duration + 0.02);
    noise.stop(startTime + duration + 0.02);
  }

  // Subtle upward motion cue so rapid Flappy taps stay responsive and tactile
  private scheduleLiftCue(
    ctx: AudioContext,
    dest: AudioNode,
    startTime: number,
    startFreq: number,
    endFreq: number,
    volume = 0.08
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + 0.075);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.085);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + 0.09);
  }

  /**
   * Core per-animal voice synthesizer.
   * mode = 'flap' -> snappy 0.12s-0.14s sound tailored for rapid tapping during gameplay
   * mode = 'call' -> expressive 0.24s-0.36s signature animal voice for selection & celebrations
   */
  private scheduleAnimalVoice(
    ctx: AudioContext,
    dest: AudioNode,
    unit: ClubUnitName,
    startTime: number,
    mode: 'flap' | 'call',
    pitchScale = 1,
    volumeScale = 1
  ): void {
    const p = pitchScale;
    const v = volumeScale;

    switch (unit) {
      // 1. LEÃO DOURADO: warm, chesty lion roar ("Rwar!" / "ROOOAAR!")
      case 'Leões': {
        const dur = mode === 'call' ? 0.34 : 0.14;
        const osc = ctx.createOscillator();
        const sub = ctx.createOscillator();
        const growl = ctx.createOscillator();
        const growlGain = ctx.createGain();
        const formant = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(138 * p, startTime);
        osc.frequency.exponentialRampToValueAtTime((mode === 'call' ? 198 : 184) * p, startTime + dur * 0.3);
        osc.frequency.exponentialRampToValueAtTime(106 * p, startTime + dur);

        sub.type = 'triangle';
        sub.frequency.setValueAtTime(82 * p, startTime);
        sub.frequency.exponentialRampToValueAtTime(112 * p, startTime + dur * 0.3);
        sub.frequency.exponentialRampToValueAtTime(64 * p, startTime + dur);

        // Vocal-cord throat roughness
        growl.type = 'sine';
        growl.frequency.setValueAtTime(mode === 'call' ? 35 : 40, startTime);
        growlGain.gain.setValueAtTime(mode === 'call' ? 22 : 16, startTime);
        growl.connect(growlGain);
        growlGain.connect(osc.frequency);

        formant.type = 'bandpass';
        formant.frequency.setValueAtTime(460 * p, startTime);
        formant.frequency.exponentialRampToValueAtTime((mode === 'call' ? 860 : 740) * p, startTime + dur * 0.34);
        formant.frequency.exponentialRampToValueAtTime(340 * p, startTime + dur);
        formant.Q.value = 2.0;

        gain.gain.setValueAtTime(0.001, startTime);
        gain.gain.linearRampToValueAtTime((mode === 'call' ? 0.3 : 0.24) * v, startTime + 0.02);
        gain.gain.setValueAtTime((mode === 'call' ? 0.26 : 0.18) * v, startTime + dur * 0.55);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur + 0.02);

        osc.connect(formant);
        sub.connect(formant);
        formant.connect(gain);
        gain.connect(dest);

        growl.start(startTime);
        osc.start(startTime);
        sub.start(startTime);
        growl.stop(startTime + dur + 0.03);
        osc.stop(startTime + dur + 0.03);
        sub.stop(startTime + dur + 0.03);

        // Warm breathy chest air
        this.scheduleNoiseBurst(
          ctx,
          dest,
          startTime,
          dur * 0.9,
          'bandpass',
          620 * p,
          360 * p,
          1.4,
          (mode === 'call' ? 0.16 : 0.11) * v
        );
        if (mode === 'flap') {
          this.scheduleLiftCue(ctx, dest, startTime, 200 * p, 390 * p, 0.065 * v);
        }
        break;
      }

      // 2. LINCE ÁGIL: nimble wildcat chirp-meow ("Mrrp!" / "Mrrp-miau!")
      case 'Linces': {
        const playChirp = (t: number, dur: number, f0: number, fPeak: number, fEnd: number, amp: number) => {
          const osc = ctx.createOscillator();
          const trill = ctx.createOscillator();
          const trillGain = ctx.createGain();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();

          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(f0 * p, t);
          osc.frequency.exponentialRampToValueAtTime(fPeak * p, t + dur * 0.42);
          osc.frequency.exponentialRampToValueAtTime(fEnd * p, t + dur);

          // Agile feline purr-trill
          trill.type = 'sine';
          trill.frequency.setValueAtTime(46, t);
          trillGain.gain.setValueAtTime(22 * p, t);
          trill.connect(trillGain);
          trillGain.connect(osc.frequency);

          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(1150 * p, t);
          filter.frequency.exponentialRampToValueAtTime(1950 * p, t + dur * 0.45);
          filter.frequency.exponentialRampToValueAtTime(1020 * p, t + dur);
          filter.Q.value = 3.0;

          gain.gain.setValueAtTime(0.001, t);
          gain.gain.linearRampToValueAtTime(amp * v, t + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.015);

          osc.connect(filter);
          filter.connect(gain);
          gain.connect(dest);

          trill.start(t);
          osc.start(t);
          trill.stop(t + dur + 0.02);
          osc.stop(t + dur + 0.02);
        };

        if (mode === 'call') {
          // Two-part agile lynx chirp + meow
          playChirp(startTime, 0.11, 460, 760, 620, 0.21);
          playChirp(startTime + 0.115, 0.19, 640, 820, 440, 0.22);
        } else {
          playChirp(startTime, 0.115, 470, 790, 560, 0.19);
          this.scheduleLiftCue(ctx, dest, startTime, 360 * p, 680 * p, 0.06 * v);
        }
        break;
      }

      // 3. LEOPARDO VELOZ: snappy, raspy leopard sawing bark ("Grr-ha!" / "Grrh-ha! Grrh-ha!")
      case 'Leopardos': {
        const playSawBark = (t: number, dur: number, pitchMult: number, amp: number) => {
          const osc = ctx.createOscillator();
          const rasp = ctx.createOscillator();
          const raspGain = ctx.createGain();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();

          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(180 * p * pitchMult, t);
          osc.frequency.exponentialRampToValueAtTime(285 * p * pitchMult, t + dur * 0.35);
          osc.frequency.exponentialRampToValueAtTime(132 * p * pitchMult, t + dur);

          // Fast woody sawing roughness characteristic of leopards
          rasp.type = 'square';
          rasp.frequency.setValueAtTime(58, t);
          raspGain.gain.setValueAtTime(28, t);
          rasp.connect(raspGain);
          raspGain.connect(osc.frequency);

          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(780 * p, t);
          filter.frequency.exponentialRampToValueAtTime(1250 * p, t + dur * 0.35);
          filter.frequency.exponentialRampToValueAtTime(520 * p, t + dur);
          filter.Q.value = 1.9;

          gain.gain.setValueAtTime(0.001, t);
          gain.gain.linearRampToValueAtTime(amp * v, t + 0.012);
          gain.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.012);

          osc.connect(filter);
          filter.connect(gain);
          gain.connect(dest);

          rasp.start(t);
          osc.start(t);
          rasp.stop(t + dur + 0.02);
          osc.stop(t + dur + 0.02);

          // Crisp percussive throat rasp
          this.scheduleNoiseBurst(
            ctx,
            dest,
            t,
            dur * 0.85,
            'bandpass',
            1050 * p,
            620 * p,
            1.7,
            amp * 0.72 * v
          );
        };

        if (mode === 'call') {
          playSawBark(startTime, 0.125, 1.0, 0.22);
          playSawBark(startTime + 0.145, 0.16, 1.12, 0.24);
        } else {
          playSawBark(startTime, 0.115, 1.0, 0.2);
          this.scheduleLiftCue(ctx, dest, startTime, 250 * p, 510 * p, 0.065 * v);
        }
        break;
      }

      // 4. HARPIA MAJESTOSA: soaring rainforest harpy whistle-cry ("Kree!" / "Kreee-eee!")
      case 'Harpias': {
        const playWhistle = (t: number, dur: number, f0: number, fPeak: number, fEnd: number, amp: number) => {
          const lead = ctx.createOscillator();
          const overtone = ctx.createOscillator();
          const vib = ctx.createOscillator();
          const vibGain = ctx.createGain();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();

          lead.type = 'triangle';
          lead.frequency.setValueAtTime(f0 * p, t);
          lead.frequency.exponentialRampToValueAtTime(fPeak * p, t + dur * 0.36);
          lead.frequency.exponentialRampToValueAtTime(fEnd * p, t + dur);

          overtone.type = 'sine';
          overtone.frequency.setValueAtTime(f0 * 1.5 * p, t);
          overtone.frequency.exponentialRampToValueAtTime(fPeak * 1.5 * p, t + dur * 0.36);
          overtone.frequency.exponentialRampToValueAtTime(fEnd * 1.5 * p, t + dur);

          vib.type = 'sine';
          vib.frequency.setValueAtTime(22, t);
          vibGain.gain.setValueAtTime(34 * p, t);
          vib.connect(vibGain);
          vibGain.connect(lead.frequency);

          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(1850 * p, t);
          filter.frequency.exponentialRampToValueAtTime(1450 * p, t + dur);
          filter.Q.value = 1.6;

          const overtoneGain = ctx.createGain();
          overtoneGain.gain.value = 0.28;

          gain.gain.setValueAtTime(0.001, t);
          gain.gain.linearRampToValueAtTime(amp * v, t + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.015);

          lead.connect(filter);
          overtone.connect(overtoneGain);
          overtoneGain.connect(filter);
          filter.connect(gain);
          gain.connect(dest);

          vib.start(t);
          lead.start(t);
          overtone.start(t);
          vib.stop(t + dur + 0.02);
          lead.stop(t + dur + 0.02);
          overtone.stop(t + dur + 0.02);
        };

        if (mode === 'call') {
          playWhistle(startTime, 0.14, 1480, 2080, 1740, 0.15);
          playWhistle(startTime + 0.145, 0.18, 1680, 2180, 1420, 0.14);
          this.scheduleNoiseBurst(ctx, dest, startTime, 0.12, 'bandpass', 720, 380, 1.1, 0.09 * v);
        } else {
          playWhistle(startTime, 0.115, 1520, 2060, 1480, 0.125);
          // Feathered wingbeat whoosh
          this.scheduleNoiseBurst(ctx, dest, startTime, 0.09, 'bandpass', 640, 340, 1.1, 0.095 * v);
        }
        break;
      }

      // 5. ÁGUIA REAL: heroic piercing royal eagle cry ("Kii-ah!" / "Kiii-yaaaah!")
      case 'Águias': {
        const dur = mode === 'call' ? 0.34 : 0.125;
        const osc = ctx.createOscillator();
        const harmonic = ctx.createOscillator();
        const vib = ctx.createOscillator();
        const vibGain = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(1920 * p, startTime);
        osc.frequency.exponentialRampToValueAtTime((mode === 'call' ? 2480 : 2320) * p, startTime + dur * 0.22);
        osc.frequency.exponentialRampToValueAtTime((mode === 'call' ? 1140 : 1380) * p, startTime + dur);

        harmonic.type = 'sine';
        harmonic.frequency.setValueAtTime(960 * p, startTime);
        harmonic.frequency.exponentialRampToValueAtTime(1240 * p, startTime + dur * 0.22);
        harmonic.frequency.exponentialRampToValueAtTime(590 * p, startTime + dur);

        // Rapid raptor shriek vibrato
        vib.type = 'sine';
        vib.frequency.setValueAtTime(34, startTime);
        vibGain.gain.setValueAtTime(52 * p, startTime);
        vib.connect(vibGain);
        vibGain.connect(osc.frequency);

        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(2250 * p, startTime);
        filter.frequency.exponentialRampToValueAtTime(1320 * p, startTime + dur);
        filter.Q.value = 2.4;

        const harmGain = ctx.createGain();
        harmGain.gain.value = 0.35;

        gain.gain.setValueAtTime(0.001, startTime);
        gain.gain.linearRampToValueAtTime((mode === 'call' ? 0.145 : 0.12) * v, startTime + 0.014);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur + 0.02);

        osc.connect(filter);
        harmonic.connect(harmGain);
        harmGain.connect(filter);
        filter.connect(gain);
        gain.connect(dest);

        vib.start(startTime);
        osc.start(startTime);
        harmonic.start(startTime);
        vib.stop(startTime + dur + 0.03);
        osc.stop(startTime + dur + 0.03);
        harmonic.stop(startTime + dur + 0.03);

        // Crisp sky-wing snap
        this.scheduleNoiseBurst(
          ctx,
          dest,
          startTime,
          0.085,
          'bandpass',
          920,
          440,
          1.2,
          (mode === 'call' ? 0.1 : 0.095) * v
        );
        break;
      }

      // 6. PANTERA NOTURNA: sleek, velvety nocturnal panther growl + stealth hiss ("Grr-sh!" / "Grrrr-shhh!")
      case 'Panteras': {
        const dur = mode === 'call' ? 0.32 : 0.13;
        const osc = ctx.createOscillator();
        const purr = ctx.createOscillator();
        const purrGain = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(112 * p, startTime);
        osc.frequency.exponentialRampToValueAtTime((mode === 'call' ? 156 : 148) * p, startTime + dur * 0.35);
        osc.frequency.exponentialRampToValueAtTime(84 * p, startTime + dur);

        // Deep velvety panther purr-rumble
        purr.type = 'sine';
        purr.frequency.setValueAtTime(26, startTime);
        purrGain.gain.setValueAtTime(14, startTime);
        purr.connect(purrGain);
        purrGain.connect(osc.frequency);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(520 * p, startTime);
        filter.frequency.exponentialRampToValueAtTime(280 * p, startTime + dur);
        filter.Q.value = 3.2;

        gain.gain.setValueAtTime(0.001, startTime);
        gain.gain.linearRampToValueAtTime((mode === 'call' ? 0.28 : 0.22) * v, startTime + 0.016);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur + 0.015);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);

        purr.start(startTime);
        osc.start(startTime);
        purr.stop(startTime + dur + 0.02);
        osc.stop(startTime + dur + 0.02);

        // Sleek nocturnal hiss / shadow wind-slash
        this.scheduleNoiseBurst(
          ctx,
          dest,
          startTime + dur * 0.22,
          dur * 0.78,
          'bandpass',
          2250 * p,
          1050 * p,
          2.2,
          (mode === 'call' ? 0.14 : 0.115) * v
        );
        if (mode === 'flap') {
          this.scheduleLiftCue(ctx, dest, startTime, 175 * p, 355 * p, 0.06 * v);
        }
        break;
      }

      // 7. DIRETORIA (Coruja Real): warm, unmistakable woody royal owl hoot ("Huu!" / "Huu! Huu-huuu!")
      case 'Diretoria': {
        const playHoot = (t: number, dur: number, f0: number, fPeak: number, fEnd: number, amp: number) => {
          const flute = ctx.createOscillator();
          const body = ctx.createOscillator();
          const vib = ctx.createOscillator();
          const vibGain = ctx.createGain();
          const bodyGain = ctx.createGain();
          const gain = ctx.createGain();

          flute.type = 'sine';
          flute.frequency.setValueAtTime(f0 * p, t);
          flute.frequency.exponentialRampToValueAtTime(fPeak * p, t + dur * 0.28);
          flute.frequency.exponentialRampToValueAtTime(fEnd * p, t + dur);

          body.type = 'triangle';
          body.frequency.setValueAtTime(f0 * 2 * p, t);
          body.frequency.exponentialRampToValueAtTime(fPeak * 2 * p, t + dur * 0.28);
          body.frequency.exponentialRampToValueAtTime(fEnd * 2 * p, t + dur);
          bodyGain.gain.value = 0.12;

          // Gentle owl throat warmth
          vib.type = 'sine';
          vib.frequency.setValueAtTime(6.5, t);
          vibGain.gain.setValueAtTime(8 * p, t);
          vib.connect(vibGain);
          vibGain.connect(flute.frequency);

          gain.gain.setValueAtTime(0.001, t);
          gain.gain.linearRampToValueAtTime(amp * v, t + 0.018);
          gain.gain.setValueAtTime(amp * 0.86 * v, t + dur * 0.62);
          gain.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.02);

          flute.connect(gain);
          body.connect(bodyGain);
          bodyGain.connect(gain);
          gain.connect(dest);

          vib.start(t);
          flute.start(t);
          body.start(t);
          vib.stop(t + dur + 0.03);
          flute.stop(t + dur + 0.03);
          body.stop(t + dur + 0.03);

          // Soft breathy owl chiff
          this.scheduleNoiseBurst(ctx, dest, t, 0.045, 'bandpass', 950 * p, 680 * p, 2.0, amp * 0.24 * v);
        };

        if (mode === 'call') {
          // Classic wise double-hoot: "Huu! Huu-huuu!"
          playHoot(startTime, 0.11, 470, 560, 495, 0.24);
          playHoot(startTime + 0.135, 0.22, 455, 535, 405, 0.26);
        } else {
          playHoot(startTime, 0.12, 465, 565, 450, 0.22);
          // Whisper-quiet owl feather lift
          this.scheduleNoiseBurst(ctx, dest, startTime, 0.075, 'bandpass', 480, 290, 1.0, 0.06 * v);
        }
        break;
      }

      // 8. DESENVOLVEDOR (Falcão Dev): crisp heroic cyber-falcon chiptune synth chirp
      case 'Desenvolvedor': {
        const playPulse = (t: number, dur: number, f0: number, f1: number, amp: number) => {
          const lead = ctx.createOscillator();
          const sparkle = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const sparkleGain = ctx.createGain();
          const gain = ctx.createGain();

          lead.type = 'triangle';
          lead.frequency.setValueAtTime(f0 * p, t);
          lead.frequency.exponentialRampToValueAtTime(f1 * p, t + dur);

          sparkle.type = 'square';
          sparkle.frequency.setValueAtTime(f0 * 2 * p, t);
          sparkle.frequency.exponentialRampToValueAtTime(f1 * 2 * p, t + dur);
          sparkleGain.gain.value = 0.14;

          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(3200 * p, t);
          filter.frequency.exponentialRampToValueAtTime(1600 * p, t + dur);

          gain.gain.setValueAtTime(0.001, t);
          gain.gain.linearRampToValueAtTime(amp * v, t + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.015);

          lead.connect(filter);
          sparkle.connect(sparkleGain);
          sparkleGain.connect(filter);
          filter.connect(gain);
          gain.connect(dest);

          lead.start(t);
          sparkle.start(t);
          lead.stop(t + dur + 0.02);
          sparkle.stop(t + dur + 0.02);
        };

        if (mode === 'call') {
          // Signature 3-note heroic retro-dev arpeggio chirp
          playPulse(startTime, 0.085, 659.25, 783.99, 0.19);
          playPulse(startTime + 0.085, 0.095, 783.99, 1046.5, 0.21);
          playPulse(startTime + 0.18, 0.15, 1046.5, 1318.51, 0.22);
        } else {
          playPulse(startTime, 0.105, 698.46, 1174.66, 0.17);
          this.scheduleNoiseBurst(ctx, dest, startTime, 0.065, 'bandpass', 1100, 560, 1.4, 0.065 * v);
        }
        break;
      }
    }
  }

  // Expressive hurt vocalization tailored to the active unit's animal
  private scheduleUnitHurt(
    ctx: AudioContext,
    dest: AudioNode,
    unit: ClubUnitName,
    startTime: number
  ): void {
    switch (unit) {
      case 'Leões': {
        // Descending lion groan ("Rwaaaoow...")
        const osc = ctx.createOscillator();
        const vib = ctx.createOscillator();
        const vibGain = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(205, startTime);
        osc.frequency.exponentialRampToValueAtTime(145, startTime + 0.12);
        osc.frequency.exponentialRampToValueAtTime(76, startTime + 0.34);

        vib.type = 'sine';
        vib.frequency.setValueAtTime(24, startTime);
        vibGain.gain.setValueAtTime(14, startTime);
        vib.connect(vibGain);
        vibGain.connect(osc.frequency);

        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(760, startTime);
        filter.frequency.exponentialRampToValueAtTime(280, startTime + 0.34);
        filter.Q.value = 2.2;

        gain.gain.setValueAtTime(0.001, startTime);
        gain.gain.linearRampToValueAtTime(0.3, startTime + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.36);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        vib.start(startTime);
        osc.start(startTime);
        vib.stop(startTime + 0.38);
        osc.stop(startTime + 0.38);
        break;
      }

      case 'Linces': {
        // Startled feline "Meeeoow..."
        const osc = ctx.createOscillator();
        const vib = ctx.createOscillator();
        const vibGain = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(780, startTime);
        osc.frequency.exponentialRampToValueAtTime(590, startTime + 0.1);
        osc.frequency.exponentialRampToValueAtTime(295, startTime + 0.3);

        vib.type = 'sine';
        vib.frequency.setValueAtTime(30, startTime);
        vibGain.gain.setValueAtTime(20, startTime);
        vib.connect(vibGain);
        vibGain.connect(osc.frequency);

        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1700, startTime);
        filter.frequency.exponentialRampToValueAtTime(680, startTime + 0.3);
        filter.Q.value = 3.0;

        gain.gain.setValueAtTime(0.001, startTime);
        gain.gain.linearRampToValueAtTime(0.24, startTime + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.32);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        vib.start(startTime);
        osc.start(startTime);
        vib.stop(startTime + 0.34);
        osc.stop(startTime + 0.34);
        break;
      }

      case 'Leopardos': {
        // Raspy big-cat snarl-whine
        const osc = ctx.createOscillator();
        const rasp = ctx.createOscillator();
        const raspGain = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(310, startTime);
        osc.frequency.exponentialRampToValueAtTime(118, startTime + 0.28);

        rasp.type = 'square';
        rasp.frequency.setValueAtTime(48, startTime);
        raspGain.gain.setValueAtTime(24, startTime);
        rasp.connect(raspGain);
        raspGain.connect(osc.frequency);

        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1100, startTime);
        filter.frequency.exponentialRampToValueAtTime(410, startTime + 0.28);
        filter.Q.value = 2.1;

        gain.gain.setValueAtTime(0.001, startTime);
        gain.gain.linearRampToValueAtTime(0.25, startTime + 0.016);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.3);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        rasp.start(startTime);
        osc.start(startTime);
        rasp.stop(startTime + 0.32);
        osc.stop(startTime + 0.32);

        this.scheduleNoiseBurst(ctx, dest, startTime, 0.22, 'bandpass', 1150, 480, 1.8, 0.14);
        break;
      }

      case 'Harpias':
      case 'Águias': {
        // Dramatic descending raptor squawk
        const isEagle = unit === 'Águias';
        const osc = ctx.createOscillator();
        const vib = ctx.createOscillator();
        const vibGain = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = isEagle ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(isEagle ? 2100 : 1880, startTime);
        osc.frequency.exponentialRampToValueAtTime(isEagle ? 590 : 680, startTime + 0.28);

        vib.type = 'sine';
        vib.frequency.setValueAtTime(isEagle ? 34 : 26, startTime);
        vibGain.gain.setValueAtTime(isEagle ? 55 : 38, startTime);
        vib.connect(vibGain);
        vibGain.connect(osc.frequency);

        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(isEagle ? 1950 : 1750, startTime);
        filter.frequency.exponentialRampToValueAtTime(650, startTime + 0.28);
        filter.Q.value = 2.4;

        gain.gain.setValueAtTime(0.001, startTime);
        gain.gain.linearRampToValueAtTime(0.16, startTime + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.3);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        vib.start(startTime);
        osc.start(startTime);
        vib.stop(startTime + 0.32);
        osc.stop(startTime + 0.32);
        break;
      }

      case 'Panteras': {
        // Deep shadowy panther groan + fading hiss
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(195, startTime);
        osc.frequency.exponentialRampToValueAtTime(78, startTime + 0.3);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(480, startTime);
        filter.frequency.exponentialRampToValueAtTime(210, startTime + 0.3);
        filter.Q.value = 3.0;

        gain.gain.setValueAtTime(0.001, startTime);
        gain.gain.linearRampToValueAtTime(0.27, startTime + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.32);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        osc.start(startTime);
        osc.stop(startTime + 0.34);

        this.scheduleNoiseBurst(ctx, dest, startTime + 0.04, 0.24, 'bandpass', 1950, 750, 2.1, 0.13);
        break;
      }

      case 'Diretoria': {
        // Surprised royal owl descending wobble-hoot ("Huu-uuuh?!")
        const osc = ctx.createOscillator();
        const vib = ctx.createOscillator();
        const vibGain = ctx.createGain();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(590, startTime);
        osc.frequency.exponentialRampToValueAtTime(440, startTime + 0.09);
        osc.frequency.exponentialRampToValueAtTime(265, startTime + 0.29);

        vib.type = 'sine';
        vib.frequency.setValueAtTime(18, startTime);
        vibGain.gain.setValueAtTime(16, startTime);
        vib.connect(vibGain);
        vibGain.connect(osc.frequency);

        gain.gain.setValueAtTime(0.001, startTime);
        gain.gain.linearRampToValueAtTime(0.25, startTime + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.31);

        osc.connect(gain);
        gain.connect(dest);
        vib.start(startTime);
        osc.start(startTime);
        vib.stop(startTime + 0.33);
        osc.stop(startTime + 0.33);
        break;
      }

      case 'Desenvolvedor': {
        // Retro synth power-down glitch glide
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'square';
        osc.frequency.setValueAtTime(880, startTime);
        osc.frequency.exponentialRampToValueAtTime(440, startTime + 0.11);
        osc.frequency.exponentialRampToValueAtTime(165, startTime + 0.3);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1900, startTime);
        filter.frequency.exponentialRampToValueAtTime(420, startTime + 0.3);

        gain.gain.setValueAtTime(0.001, startTime);
        gain.gain.linearRampToValueAtTime(0.18, startTime + 0.014);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.32);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        osc.start(startTime);
        osc.stop(startTime + 0.34);
        break;
      }
    }
  }

  // Snappy jump/flap voice matching the active unit's animal (with subtle organic pitch variance)
  public playJump(unit?: ClubUnitName): void {
    const activeUnit = this.resolveUnit(unit);
    this.runWithContext((ctx, dest) => {
      const now = ctx.currentTime;
      const organicJitter = 0.96 + Math.random() * 0.08;
      this.scheduleAnimalVoice(ctx, dest, activeUnit, now, 'flap', organicJitter, 1);
    });
  }

  // Expressive signature animal call (used when picking/tapping mascots on Title Screen or Profile)
  public playUnitCall(unit?: ClubUnitName): void {
    const activeUnit = this.resolveUnit(unit);
    this.runWithContext((ctx, dest) => {
      const now = ctx.currentTime;
      this.scheduleAnimalVoice(ctx, dest, activeUnit, now, 'call', 1, 1);
    });
  }

  public playScore(): void {
    this.runWithContext((ctx, dest) => {
      const now = ctx.currentTime;
      const notes = [880, 1174.66];

      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + idx * 0.07;

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.18, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.2);

        osc.connect(gain);
        gain.connect(dest);

        osc.start(start);
        osc.stop(start + 0.22);
      });
    });
  }

  // Triumphant brassy/bright Pathfinder fanfare for the Desbravadores Easter Egg
  public playEasterEgg(unit?: ClubUnitName): void {
    const activeUnit = this.resolveUnit(unit);
    this.runWithContext((ctx, dest) => {
      const now = ctx.currentTime;
      this.scheduleAnimalVoice(ctx, dest, activeUnit, now, 'call', 1.05, 0.82);

      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];

      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + idx * 0.065;

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.18, start + 0.014);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);

        osc.connect(gain);
        gain.connect(dest);

        osc.start(start);
        osc.stop(start + 0.3);
      });
    });
  }

  // Joyful unit-animal chorus + sparkle arpeggio for collecting a Specialty Badge
  public playSpecialtyCelebration(isNewSpecialty = true, unit?: ClubUnitName): void {
    const activeUnit = this.resolveUnit(unit);
    this.runWithContext((ctx, dest) => {
      const now = ctx.currentTime;

      const chorus = isNewSpecialty
        ? [
            { delay: 0.0, pitch: 0.94, vol: 0.85, mode: 'flap' as const },
            { delay: 0.13, pitch: 1.06, vol: 0.9, mode: 'flap' as const },
            { delay: 0.26, pitch: 1.12, vol: 0.95, mode: 'call' as const },
          ]
        : [
            { delay: 0.0, pitch: 0.98, vol: 0.8, mode: 'flap' as const },
            { delay: 0.14, pitch: 1.1, vol: 0.88, mode: 'flap' as const },
          ];

      for (const c of chorus) {
        this.scheduleAnimalVoice(ctx, dest, activeUnit, now + c.delay, c.mode, c.pitch, c.vol);
      }

      // Bright celebratory sparkle arpeggio layered under the animal chorus
      const notes = isNewSpecialty
        ? [523.25, 659.25, 783.99, 1046.5, 1318.51]
        : [659.25, 783.99, 1046.5];

      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + 0.04 + idx * 0.075;

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.16, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(start);
        osc.stop(start + 0.3);
      });
    });
  }

  // Grand unit-pack celebration chorus + triumphant golden chord fanfare for Insígnia de Excelência
  public playExcellenceCelebration(unit?: ClubUnitName): void {
    const activeUnit = this.resolveUnit(unit);
    this.runWithContext((ctx, dest) => {
      const now = ctx.currentTime;

      const packChorus = [
        { delay: 0.0, pitch: 0.9, vol: 0.85, mode: 'flap' as const },
        { delay: 0.13, pitch: 1.04, vol: 0.85, mode: 'flap' as const },
        { delay: 0.25, pitch: 0.84, vol: 0.78, mode: 'flap' as const },
        { delay: 0.37, pitch: 1.12, vol: 0.95, mode: 'call' as const },
      ];

      for (const c of packChorus) {
        this.scheduleAnimalVoice(ctx, dest, activeUnit, now + c.delay, c.mode, c.pitch, c.vol);
      }

      // Heroic ascending fanfare melody
      const melody = [523.25, 659.25, 783.99, 1046.5];
      melody.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + idx * 0.085;

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.18, start + 0.016);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.32);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(start);
        osc.stop(start + 0.34);
      });

      // Warm sustained triumphant C-major final chord shimmer
      const chordStart = now + 0.36;
      const chordFreqs = [523.25, 659.25, 783.99, 1046.5];
      for (const freq of chordFreqs) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, chordStart);

        gain.gain.setValueAtTime(0.001, chordStart);
        gain.gain.linearRampToValueAtTime(0.11, chordStart + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, chordStart + 0.62);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(chordStart);
        osc.stop(chordStart + 0.65);
      }
    });
  }

  // Impact bonk (+ falling whistle when hitting a pipe in mid-air; ground hit immediately plays thud + animal hurt cry)
  public playHit(hitGroundDirectly = false, unit?: ClubUnitName): void {
    const activeUnit = this.resolveUnit(unit);
    this.runWithContext((ctx, dest) => {
      const now = ctx.currentTime;

      // 1. Crisp cartoon "bonk" impact thump
      const bonkOsc = ctx.createOscillator();
      const bonkGain = ctx.createGain();
      bonkOsc.type = 'triangle';
      bonkOsc.frequency.setValueAtTime(245, now);
      bonkOsc.frequency.exponentialRampToValueAtTime(62, now + 0.13);

      bonkGain.gain.setValueAtTime(0.001, now);
      bonkGain.gain.linearRampToValueAtTime(0.3, now + 0.008);
      bonkGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

      bonkOsc.connect(bonkGain);
      bonkGain.connect(dest);
      bonkOsc.start(now);
      bonkOsc.stop(now + 0.16);

      // Percussive slap burst on collision
      this.scheduleNoiseBurst(ctx, dest, now, 0.085, 'lowpass', 1200, 380, 1.0, 0.22);

      // 2. Mid-air knock: falling whistle (animal hurt cry plays upon hitting the ground).
      //    Direct ground hit: immediate ground thud + animal hurt cry!
      if (!hitGroundDirectly) {
        const fallStart = now + 0.07;
        const fallOsc = ctx.createOscillator();
        const fallGain = ctx.createGain();

        fallOsc.type = 'sine';
        fallOsc.frequency.setValueAtTime(760, fallStart);
        fallOsc.frequency.exponentialRampToValueAtTime(195, fallStart + 0.34);

        fallGain.gain.setValueAtTime(0.001, fallStart);
        fallGain.gain.linearRampToValueAtTime(0.14, fallStart + 0.025);
        fallGain.gain.exponentialRampToValueAtTime(0.001, fallStart + 0.36);

        fallOsc.connect(fallGain);
        fallGain.connect(dest);
        fallOsc.start(fallStart);
        fallOsc.stop(fallStart + 0.38);
      } else {
        this.scheduleGroundThud(ctx, dest, now + 0.015);
        this.scheduleUnitHurt(ctx, dest, activeUnit, now + 0.045);
      }
    });
  }

  private scheduleGroundThud(ctx: AudioContext, dest: AudioNode, startTime: number): void {
    const thudOsc = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thudOsc.type = 'sine';
    thudOsc.frequency.setValueAtTime(145, startTime);
    thudOsc.frequency.exponentialRampToValueAtTime(42, startTime + 0.12);

    thudGain.gain.setValueAtTime(0.001, startTime);
    thudGain.gain.linearRampToValueAtTime(0.26, startTime + 0.008);
    thudGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.14);

    thudOsc.connect(thudGain);
    thudGain.connect(dest);
    thudOsc.start(startTime);
    thudOsc.stop(startTime + 0.15);

    this.scheduleNoiseBurst(ctx, dest, startTime, 0.07, 'lowpass', 480, 180, 1.0, 0.16);
  }

  // Earthy ground landing thud followed immediately by the active animal's hurt vocalization
  public playGroundThud(unit?: ClubUnitName): void {
    const activeUnit = this.resolveUnit(unit);
    this.runWithContext((ctx, dest) => {
      const now = ctx.currentTime;
      this.scheduleGroundThud(ctx, dest, now);
      this.scheduleUnitHurt(ctx, dest, activeUnit, now + 0.03);
    });
  }

  public playStageClear(unit?: ClubUnitName): void {
    const activeUnit = this.resolveUnit(unit);
    this.runWithContext((ctx, dest) => {
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];

      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + idx * 0.08;

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.19, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.32);

        osc.connect(gain);
        gain.connect(dest);

        osc.start(start);
        osc.stop(start + 0.34);
      });

      // Proud celebratory animal call crowning the stage victory
      this.scheduleAnimalVoice(ctx, dest, activeUnit, now + 0.18, 'call', 1.06, 0.85);
    });
  }

  public playNewRecord(): void {
    this.runWithContext((ctx, dest) => {
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];

      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + idx * 0.07;

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.16, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);

        osc.connect(gain);
        gain.connect(dest);

        osc.start(start);
        osc.stop(start + 0.26);
      });
    });
  }
}

export const soundEngine = new SoundEngine();
