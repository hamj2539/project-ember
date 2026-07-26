export type FeedbackCue = "confirm" | "gather" | "relic" | "warning";

export class AudioFeedback {
  private context?: AudioContext;
  private enabled = true;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  play(cue: FeedbackCue): void {
    if (!this.enabled) return;
    const AudioContextConstructor =
      window.AudioContext ??
      (
        window as typeof window & {
          webkitAudioContext?: typeof AudioContext;
        }
      ).webkitAudioContext;
    if (AudioContextConstructor === undefined) return;
    this.context ??= new AudioContextConstructor();
    if (this.context.state === "suspended") {
      void this.context.resume();
    }
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    const settings: Record<
      FeedbackCue,
      {
        frequency: number;
        endFrequency: number;
        duration: number;
        volume: number;
      }
    > = {
      confirm: {
        frequency: 330,
        endFrequency: 440,
        duration: 0.1,
        volume: 0.035,
      },
      gather: {
        frequency: 220,
        endFrequency: 300,
        duration: 0.12,
        volume: 0.04,
      },
      relic: {
        frequency: 440,
        endFrequency: 760,
        duration: 0.28,
        volume: 0.05,
      },
      warning: {
        frequency: 180,
        endFrequency: 120,
        duration: 0.18,
        volume: 0.045,
      },
    };
    const setting = settings[cue];
    oscillator.type = cue === "warning" ? "sawtooth" : "sine";
    oscillator.frequency.setValueAtTime(setting.frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(
      setting.endFrequency,
      now + setting.duration,
    );
    gain.gain.setValueAtTime(setting.volume, now);
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      now + setting.duration,
    );
    oscillator.connect(gain);
    gain.connect(this.context.destination);
    oscillator.start(now);
    oscillator.stop(now + setting.duration);
  }
}
