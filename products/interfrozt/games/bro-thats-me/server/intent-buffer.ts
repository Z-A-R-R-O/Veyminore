import { neutralIntent, type Intent } from "../src/domain/movement";
import { validInput, type Input } from "../src/network/protocol";

export const inputPolicy = {
  silenceMs: 250,
  maxEdges: 12,
  maxPerSecond: 60,
  burst: 24,
};

export class IntentBuffer {
  private latest: Input | null = null;
  private edges: Input[] = [];
  private lastSeq = 0;
  private seenAt = -Infinity;
  private tokens: number = inputPolicy.burst;
  private tokenAt = 0;
  private lastJump = false;
  ack = 0;

  constructor(readonly epoch: number) {}

  receive(value: unknown, now: number) {
    const elapsed = Math.max(0, now - this.tokenAt);
    this.tokens = Math.min(
      inputPolicy.burst,
      this.tokens + (elapsed * inputPolicy.maxPerSecond) / 1000,
    );
    this.tokenAt = now;
    if (this.tokens < 1) return "limited";
    this.tokens--;

    if (!validInput(value)) return "invalid";
    if (value.epoch !== this.epoch || value.seq <= this.lastSeq) return "stale";
    if ((value.jump || value.use) && this.edges.length >= inputPolicy.maxEdges)
      return "limited";
    this.latest = value;
    this.lastSeq = value.seq;
    this.seenAt = now;
    if (value.jump || value.use) this.edges.push(value);
    return "accepted";
  }

  take(now: number): Intent {
    if (now - this.seenAt >= inputPolicy.silenceMs) {
      this.release();
      return neutralIntent;
    }
    const next = this.edges[0];
    // Give successive physical jump edges a neutral simulation tick between them.
    const edge = !this.lastJump || !next?.jump ? this.edges.shift() : undefined;
    this.lastJump = Boolean(edge?.jump);
    this.ack = this.edges.length ? this.edges[0].seq - 1 : this.lastSeq;
    return {
      move: this.latest?.move ?? 0,
      rise: this.latest?.fly === -1,
      down: this.latest?.fly === 1,
      jump: this.lastJump,
      use: Boolean(edge?.use),
      powerNonce: edge?.nonce,
    };
  }

  release() {
    this.latest = null;
    this.edges = [];
    this.ack = this.lastSeq;
    this.seenAt = -Infinity;
    this.lastJump = false;
  }
}
