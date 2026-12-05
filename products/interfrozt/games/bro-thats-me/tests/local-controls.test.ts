import { expect, test } from "vitest";
import { LocalControls } from "../src/application/local-controls";

test("merges independent touches into a directional hold and one jump edge", () => {
  const controls = new LocalControls();
  controls.press("pointer:1", "right");
  controls.press("pointer:2", "jump");
  expect(controls.takeIntents()[0]).toMatchObject({ move: 1, jump: true });
  expect(controls.takeIntents()[0]).toMatchObject({ move: 1, jump: false });
  controls.release("pointer:2");
  expect(controls.takeIntents()[0].move).toBe(1);
  controls.press("KeyA", "left");
  expect(controls.takeIntents()[0].move).toBe(0);
  controls.release("pointer:1");
  expect(controls.takeIntents()[0].move).toBe(-1);
});

test("clears holds and queued edges on interruption, switch and reset", () => {
  const controls = new LocalControls();
  controls.press("Space", "jump");
  controls.press("KeyD", "right");
  controls.clear();
  expect(controls.takeIntents()[0]).toMatchObject({ move: 0, jump: false });
  controls.press("KeyD", "right");
  controls.select(2);
  expect(controls.takeIntents().every((intent) => intent.move === 0)).toBe(
    true,
  );
  controls.press("KeyA", "left");
  expect(controls.takeIntents()[2].move).toBe(-1);
  controls.reset();
  expect(controls.takeReset()).toBe(true);
  expect(controls.takeReset()).toBe(false);
  expect(controls.takeIntents()[2].move).toBe(0);
});

test("keeps Use and jump independent and can hold ghost descent", () => {
  const controls = new LocalControls();
  controls.press("pointer:1", "right");
  controls.press("pointer:2", "jump");
  controls.press("pointer:3", "use");
  controls.press("pointer:3", "use");
  expect(controls.takeIntents()[0]).toMatchObject({
    move: 1,
    jump: true,
    rise: true,
    use: true,
  });
  expect(controls.takeIntents()[0]).toMatchObject({
    move: 1,
    jump: false,
    rise: true,
    use: false,
  });
  controls.release("pointer:2");
  controls.press("KeyS", "down");
  expect(controls.takeIntents()[0]).toMatchObject({ rise: false, down: true });
  controls.clear();
  expect(controls.takeIntents()[0]).toMatchObject({ down: false, use: false });
});

test("captures the slot nonce at the USE edge and clears it on selection", () => {
  const controls = new LocalControls();
  let assigned = 51;
  controls.readUseNonce = () => assigned;
  controls.press("KeyJ", "use");
  assigned = 52;
  expect(controls.takeIntents()[0]).toMatchObject({
    use: true,
    powerNonce: 51,
  });
  controls.release("KeyJ");
  controls.press("KeyJ", "use");
  controls.select(1);
  expect(controls.takeIntents()[1]).toMatchObject({
    use: false,
    powerNonce: undefined,
  });
});
