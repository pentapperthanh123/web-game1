/**
 * Shuffle bag for the background-music playlist: every track plays once per round in a random order,
 * and a new round never opens with the track that just ended (no back-to-back repeat).
 */
export class BgmShuffleBag {
  private order: number[] = [];
  private position = 0;
  private lastPlayed = -1;
  private readonly random: () => number;

  constructor(random: () => number = Math.random) {
    this.random = random;
  }

  /** Index of the track to play now; opens a fresh shuffled round when the current one is used up. */
  public current(trackCount: number): number {
    if (trackCount <= 0) return -1;
    if (this.order.length !== trackCount || this.position >= trackCount) {
      this.order = this.buildRound(trackCount);
      this.position = 0;
    }
    return this.order[this.position];
  }

  /** Mark the current track as played and move to the next one. */
  public advance(): void {
    if (this.position < this.order.length) {
      this.lastPlayed = this.order[this.position];
    }
    this.position += 1;
  }

  private buildRound(trackCount: number): number[] {
    const round = Array.from({ length: trackCount }, (_, index) => index);
    for (let i = trackCount - 1; i > 0; i -= 1) {
      const j = Math.floor(this.random() * (i + 1));
      [round[i], round[j]] = [round[j], round[i]];
    }
    if (trackCount > 1 && round[0] === this.lastPlayed) {
      [round[0], round[1]] = [round[1], round[0]];
    }
    return round;
  }
}
