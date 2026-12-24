import { gsap } from "gsap";

export class PreviewPlayer {
  private audio: HTMLAudioElement | null = null;

  play(url: string | null): void {
    this.stop(0);
    if (!url) return;
    const audio = new Audio(url);
    audio.volume = 0;
    audio.preload = "auto";
    this.audio = audio;
    audio.play().then(
      () => gsap.to(audio, { volume: 0.85, duration: 2.4, ease: "sine.inOut" }),
      () => undefined,
    );
    audio.addEventListener("timeupdate", () => {
      if (audio.duration && audio.duration - audio.currentTime < 2.5 && !audio.dataset.fading) {
        audio.dataset.fading = "1";
        gsap.to(audio, { volume: 0, duration: 2.2, ease: "sine.in" });
      }
    });
  }

  toggleMute(): boolean {
    if (!this.audio) return false;
    this.audio.muted = !this.audio.muted;
    return this.audio.muted;
  }

  stop(fade = 0.8): void {
    const audio = this.audio;
    this.audio = null;
    if (!audio) return;
    gsap.killTweensOf(audio);
    if (!fade || audio.paused) {
      audio.pause();
      return;
    }
    gsap.to(audio, { volume: 0, duration: fade, ease: "sine.out", onComplete: () => audio.pause() });
  }
}

export const preview = new PreviewPlayer();
