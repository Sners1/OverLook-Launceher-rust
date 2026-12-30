export type SoundName =
    | 'click' | 'hover' | 'toggle' | 'success' | 'error' | 'warn'
    | 'unlock' | 'launch' | 'whoosh' | 'open' | 'close' | 'notify' | 'type';

type PresetName = 'mechanical' | 'soft' | 'cyberpunk' | 'cinematic';

interface PresetConfig {
    wave: OscillatorType;
    brightness: number;
    decay: number;
    reverb: number;
    pitch: number;
}

const PRESETS: Record<PresetName, PresetConfig> = {
    mechanical: { wave: 'square', brightness: 1.25, decay: 0.7, reverb: 0.16, pitch: 1.0 },
    soft: { wave: 'sine', brightness: 0.85, decay: 1.35, reverb: 0.34, pitch: 0.95 },
    cyberpunk: { wave: 'square', brightness: 1.4, decay: 0.6, reverb: 0.18, pitch: 1.12 },
    cinematic: { wave: 'sine', brightness: 1.0, decay: 1.15, reverb: 0.42, pitch: 1.0 }
};

let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let reverbNode: ConvolverNode | null = null;
let currentPreset: PresetName = 'cinematic';
let gestureBound = false;

function presetConfig(): PresetConfig {
    return PRESETS[currentPreset] || PRESETS.cinematic;
}

function safeVolume(settings: any): number {
    const raw = Number(settings?.soundVolume);
    if (!Number.isFinite(raw)) return 0.5;
    return Math.max(0, Math.min(1, raw));
}

function impulse(context: AudioContext, seconds: number, decay: number): AudioBuffer {
    const rate = context.sampleRate;
    const length = Math.max(1, Math.floor(rate * seconds));
    const buffer = context.createBuffer(2, length, rate);
    for (let channel = 0; channel < 2; channel++) {
        const data = buffer.getChannelData(channel);
        for (let i = 0; i < length; i++) {
            const t = i / length;
            data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay);
        }
    }
    return buffer;
}

function noiseBuffer(context: AudioContext, seconds: number): AudioBuffer {
    const rate = context.sampleRate;
    const length = Math.max(1, Math.floor(rate * seconds));
    const buffer = context.createBuffer(1, length, rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
}

function bindGestureUnlock() {
    if (gestureBound) return;
    gestureBound = true;
    const unlock = () => {
        if (audioCtx && audioCtx.state === 'suspended') {
            audioCtx.resume().catch(() => {});
        }
    };
    ['pointerdown', 'keydown', 'touchstart'].forEach(event =>
        window.addEventListener(event, unlock, { passive: true })
    );
}

function ensureCtx(volume: number): AudioContext | null {
    try {
        if (!audioCtx) {
            const Ctor = window.AudioContext || (window as any).webkitAudioContext;
            if (!Ctor) return null;
            const context: AudioContext = new Ctor();
            const gain = context.createGain();
            gain.gain.value = volume;
            gain.connect(context.destination);

            const convolver = context.createConvolver();
            convolver.buffer = impulse(context, 1.9, 2.6);
            const wet = context.createGain();
            wet.gain.value = 0.3;
            convolver.connect(wet);
            wet.connect(gain);

            audioCtx = context;
            masterGain = gain;
            reverbNode = convolver;
            bindGestureUnlock();
        }
        if (masterGain) masterGain.gain.value = volume;
        if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
        return audioCtx;
    } catch {
        return null;
    }
}

interface ToneOptions {
    freq: number;
    dur: number;
    type?: OscillatorType;
    gain?: number;
    delay?: number;
    glideTo?: number;
    wet?: number;
    attack?: number;
}

function tone(context: AudioContext, options: ToneOptions) {
    if (!masterGain) return;
    const cfg = presetConfig();
    const {
        freq, dur, type = cfg.wave, gain = 0.12, delay = 0,
        glideTo, wet = cfg.reverb, attack = 0.005
    } = options;

    const start = context.currentTime + delay;
    const osc = context.createOscillator();
    const amp = context.createGain();
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = Math.min(16000, freq * 6 * cfg.brightness);

    osc.type = type;
    osc.frequency.setValueAtTime(freq * cfg.pitch, start);
    if (glideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, glideTo * cfg.pitch), start + dur);

    const peak = Math.max(0.0002, gain * cfg.brightness);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(peak, start + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + dur * cfg.decay);

    osc.connect(filter);
    filter.connect(amp);
    amp.connect(masterGain);
    if (reverbNode && wet > 0) {
        const send = context.createGain();
        send.gain.value = wet;
        amp.connect(send);
        send.connect(reverbNode);
    }
    osc.start(start);
    osc.stop(start + dur * cfg.decay + 0.08);
}

function noise(context: AudioContext, options: { dur: number; gain?: number; delay?: number; from?: number; to?: number; q?: number; wet?: number }) {
    if (!masterGain) return;
    const cfg = presetConfig();
    const { dur, gain = 0.08, delay = 0, from = 400, to = 4000, q = 1.2, wet = cfg.reverb * 0.6 } = options;
    const start = context.currentTime + delay;
    const src = context.createBufferSource();
    src.buffer = noiseBuffer(context, dur + 0.05);
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from * cfg.brightness, start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, to * cfg.brightness), start + dur);
    const amp = context.createGain();
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + Math.min(0.03, dur * 0.3));
    amp.gain.exponentialRampToValueAtTime(0.0001, start + dur * cfg.decay);
    src.connect(filter);
    filter.connect(amp);
    amp.connect(masterGain);
    if (reverbNode && wet > 0) {
        const send = context.createGain();
        send.gain.value = wet;
        amp.connect(send);
        send.connect(reverbNode);
    }
    src.start(start);
    src.stop(start + dur * cfg.decay + 0.08);
}

function bell(context: AudioContext, freq: number, delay = 0, gain = 0.1) {
    tone(context, { freq, dur: 1.7, type: 'sine', gain, delay, wet: 0.55, attack: 0.002 });
    tone(context, { freq: freq * 2.01, dur: 1.0, type: 'sine', gain: gain * 0.42, delay, wet: 0.45 });
    tone(context, { freq: freq * 3.02, dur: 0.6, type: 'sine', gain: gain * 0.2, delay, wet: 0.4 });
    tone(context, { freq: freq * 4.97, dur: 0.32, type: 'sine', gain: gain * 0.11, delay, wet: 0.35 });
    tone(context, { freq: freq * 0.5, dur: 1.2, type: 'sine', gain: gain * 0.18, delay, wet: 0.3 });
}

export function playSound(name: SoundName, settings: any) {
    if (!settings || !settings.soundEnabled) return;

    const volume = safeVolume(settings);
    if (volume <= 0) return;

    if (settings.soundPreset && PRESETS[settings.soundPreset as PresetName]) {
        currentPreset = settings.soundPreset as PresetName;
    }

    const context = ensureCtx(volume);
    if (!context) return;

    try {
        switch (name) {
            case 'click':
                noise(context, { dur: 0.028, gain: 0.055, from: 3600, to: 900, q: 0.9, wet: 0.06 });
                tone(context, { freq: 1240, dur: 0.055, type: 'sine', gain: 0.06, wet: 0.12 });
                tone(context, { freq: 196, dur: 0.1, type: 'sine', gain: 0.055, wet: 0.05 });
                break;
            case 'hover':
                tone(context, { freq: 2800, dur: 0.03, type: 'sine', gain: 0.016, wet: 0.05, attack: 0.002 });
                break;
            case 'toggle':
                tone(context, { freq: 880, dur: 0.045, type: 'triangle', gain: 0.055, wet: 0.12 });
                tone(context, { freq: 1320, dur: 0.055, type: 'triangle', gain: 0.038, delay: 0.05, wet: 0.14 });
                break;
            case 'success':
                [523.25, 659.25, 783.99, 1046.5].forEach((freq, index) => {
                    tone(context, { freq, dur: 0.5, type: 'triangle', gain: 0.08, delay: index * 0.08, wet: 0.45 });
                    tone(context, { freq: freq * 2, dur: 0.34, type: 'sine', gain: 0.032, delay: index * 0.08, wet: 0.4 });
                });
                noise(context, { dur: 0.6, gain: 0.032, from: 5200, to: 10000, q: 0.7, delay: 0.06, wet: 0.45 });
                break;
            case 'error':
                tone(context, { freq: 320, dur: 0.26, type: 'sawtooth', gain: 0.06, glideTo: 140, wet: 0.2 });
                tone(context, { freq: 214, dur: 0.34, type: 'triangle', gain: 0.055, glideTo: 104, delay: 0.05, wet: 0.22 });
                noise(context, { dur: 0.2, gain: 0.032, from: 900, to: 200, q: 0.8, wet: 0.12 });
                break;
            case 'warn':
                tone(context, { freq: 660, dur: 0.16, type: 'triangle', gain: 0.06, wet: 0.2 });
                tone(context, { freq: 660, dur: 0.16, type: 'triangle', gain: 0.06, delay: 0.2, wet: 0.2 });
                break;
            case 'unlock':
                bell(context, 880, 0, 0.09);
                bell(context, 1174.66, 0.12, 0.072);
                bell(context, 1567.98, 0.24, 0.056);
                bell(context, 2093, 0.36, 0.04);
                noise(context, { dur: 1.1, gain: 0.026, from: 6200, to: 13000, q: 0.6, delay: 0.05, wet: 0.65 });
                break;
            case 'launch':
                tone(context, { freq: 180, dur: 1.0, type: 'sine', gain: 0.095, glideTo: 940, wet: 0.4 });
                noise(context, { dur: 0.95, gain: 0.055, from: 280, to: 5600, q: 0.9, wet: 0.45 });
                tone(context, { freq: 88, dur: 0.6, type: 'sine', gain: 0.09, delay: 0.6, wet: 0.25 });
                tone(context, { freq: 1320, dur: 0.5, type: 'sine', gain: 0.03, delay: 0.62, wet: 0.5 });
                break;
            case 'whoosh':
                noise(context, { dur: 0.6, gain: 0.05, from: 240, to: 4200, q: 0.7, wet: 0.4 });
                break;
            case 'open':
                tone(context, { freq: 660, dur: 0.18, type: 'triangle', gain: 0.055, glideTo: 990, wet: 0.3 });
                noise(context, { dur: 0.24, gain: 0.026, from: 1400, to: 4600, q: 0.8, wet: 0.24 });
                break;
            case 'close':
                tone(context, { freq: 720, dur: 0.18, type: 'triangle', gain: 0.05, glideTo: 400, wet: 0.26 });
                noise(context, { dur: 0.16, gain: 0.02, from: 2600, to: 700, q: 0.9, wet: 0.16 });
                break;
            case 'notify':
                bell(context, 1046.5, 0, 0.06);
                bell(context, 1567.98, 0.09, 0.04);
                break;
            case 'type':
                noise(context, { dur: 0.018, gain: 0.022, from: 4600, to: 2200, q: 1.5, wet: 0.04 });
                break;
        }
    } catch {}
}

export function primeAudio() {
    const context = ensureCtx(0.5);
    if (context && context.state === 'suspended') context.resume().catch(() => {});
}

export default playSound;
