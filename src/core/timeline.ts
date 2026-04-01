/* ═══════════════════════════════════════════════════════
   TIMELINE — Beat-based timeline engine with scene
   blending, cue points, loop regions, and playback.
   ═══════════════════════════════════════════════════════ */

import type { SceneConfig, TimelineState, SyncData } from './types';

export class Timeline {
  private state: TimelineState;

  constructor(bpm: number, totalBeats: number) {
    this.state = {
      bpm,
      totalBeats,
      scenes: [],
      cuePoints: [],
      loopStart: 0,
      loopEnd: totalBeats,
      loopEnabled: true,
    };
  }

  get bpm(): number { return this.state.bpm; }
  set bpm(v: number) { this.state.bpm = v; }
  get totalBeats(): number { return this.state.totalBeats; }
  set totalBeats(v: number) { this.state.totalBeats = v; this.state.loopEnd = v; }
  get scenes(): SceneConfig[] { return this.state.scenes; }
  get loopStart(): number { return this.state.loopStart; }
  set loopStart(v: number) { this.state.loopStart = v; }
  get loopEnd(): number { return this.state.loopEnd; }
  set loopEnd(v: number) { this.state.loopEnd = v; }
  get loopEnabled(): boolean { return this.state.loopEnabled; }
  set loopEnabled(v: boolean) { this.state.loopEnabled = v; }

  /** Seconds per beat */
  get beatDuration(): number { return 60 / this.state.bpm; }

  /** Convert time in seconds to beat number */
  timeToBeat(time: number): number {
    return time * this.state.bpm / 60;
  }

  /** Convert beat to time in seconds */
  beatToTime(beat: number): number {
    return beat * 60 / this.state.bpm;
  }

  /** Apply looping to a beat value */
  loopBeat(beat: number): number {
    const { totalBeats, loopStart, loopEnd, loopEnabled } = this.state;
    if (!loopEnabled) return beat;
    const range = loopEnd - loopStart;
    if (range <= 0) return loopStart;
    return loopStart + (((beat - loopStart) % range) + range) % range;
  }

  /** Get scene blend weights for a given beat. Returns a Map of scene index → weight (0-1). */
  getSceneWeights(beat: number): Map<number, number> {
    const loopBeat = this.loopBeat(beat);
    const weights = new Map<number, number>();
    let total = 0;

    for (let i = 0; i < this.state.scenes.length; i++) {
      const s = this.state.scenes[i];
      const w = this.computeWeight(loopBeat, s);
      if (w > 0) {
        weights.set(i, w);
        total += w;
      }
    }

    // Normalize
    if (total > 0) {
      for (const [k, v] of weights) {
        weights.set(k, v / total);
      }
    }

    return weights;
  }

  /** Get array of scene weights (for passing to shader uniforms) */
  getSceneWeightArray(beat: number): number[] {
    const weights = this.getSceneWeights(beat);
    const arr: number[] = new Array(this.state.scenes.length).fill(0);
    for (const [i, w] of weights) {
      arr[i] = w;
    }
    return arr;
  }

  private computeWeight(beat: number, scene: SceneConfig): number {
    if (beat < scene.startBeat || beat >= scene.endBeat) return 0;

    let w = 1;
    const fadeInEnd = scene.startBeat + scene.fadeIn;
    const fadeOutStart = scene.endBeat - scene.fadeOut;

    if (scene.fadeIn > 0 && beat < fadeInEnd) {
      w = (beat - scene.startBeat) / scene.fadeIn;
    }
    if (scene.fadeOut > 0 && beat >= fadeOutStart) {
      w = (scene.endBeat - beat) / scene.fadeOut;
    }

    return Math.max(0, Math.min(1, w));
  }

  // ── State management ────────────────────────────────

  addScene(scene: SceneConfig): void {
    this.state.scenes.push(scene);
  }

  removeScene(index: number): void {
    this.state.scenes.splice(index, 1);
  }

  addCuePoint(beat: number, label: string): void {
    this.state.cuePoints.push({ beat, label });
    this.state.cuePoints.sort((a, b) => a.beat - b.beat);
  }

  toJSON(): TimelineState {
    return structuredClone(this.state);
  }

  loadJSON(data: TimelineState): void {
    this.state = structuredClone(data);
  }
}
