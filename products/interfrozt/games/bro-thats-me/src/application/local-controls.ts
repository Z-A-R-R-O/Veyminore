import { neutralIntent, type Intent, type Move } from "../domain/movement";
import { room } from "../domain/room";

export type Action = "left" | "right" | "jump" | "use" | "down";

export class LocalControls {
  selected = 0;
  private held = new Map<string, Action>();
  private jumpPending = false;
  private usePending = false;
  private useNonce: number | undefined;
  readUseNonce: (owner: number) => number | undefined = () => undefined;
  private resetPending = false;

  press(source: string, action: Action) {
    if (this.held.has(source)) return;
    if (action === "jump" && !this.isHeld(action)) this.jumpPending = true;
    if (action === "use" && !this.isHeld(action) && !this.usePending) {
      this.usePending = true;
      this.useNonce = this.readUseNonce(this.selected);
    }
    this.held.set(source, action);
  }

  release(source: string) {
    this.held.delete(source);
  }

  clear() {
    this.held.clear();
    this.jumpPending = false;
    this.usePending = false;
    this.useNonce = undefined;
  }

  select(id: number) {
    if (id === this.selected) return;
    this.clear();
    this.selected = id;
  }

  reset() {
    this.clear();
    this.resetPending = true;
  }

  takeReset() {
    const pending = this.resetPending;
    this.resetPending = false;
    return pending;
  }

  takeIntents(): Intent[] {
    const move = (Number(this.isHeld("right")) -
      Number(this.isHeld("left"))) as Move;
    const intent = {
      move,
      jump: this.jumpPending,
      use: this.usePending,
      powerNonce: this.useNonce,
      rise: this.isHeld("jump"),
      down: this.isHeld("down"),
    };
    this.jumpPending = false;
    this.usePending = false;
    this.useNonce = undefined;
    return room.cast.map((_, id) =>
      id === this.selected ? intent : neutralIntent,
    );
  }

  private isHeld(action: Action) {
    return Array.from(this.held.values()).includes(action);
  }
}
