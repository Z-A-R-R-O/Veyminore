import { PrivateLobby } from "./ui/private-lobby";
import type { Lobby } from "./network/lobby";
import { VoicePanel } from "./voice/panel";
import { NetworkSandbox, type Connection } from "./network/client";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { createRoot } from "react-dom/client";
import { LocalControls, type Action } from "./application/local-controls";
import { drills, startDrill, type Drill } from "./application/drills";
import { readHud } from "./application/hud";
import { mountLocalRoom } from "./game/local-room";
import { powerCatalog } from "./domain/power-catalog";
import "./ui/room.css";

const keyboard = new Map<string, Action>([
  ["ArrowLeft", "left"],
  ["KeyA", "left"],
  ["ArrowRight", "right"],
  ["KeyD", "right"],
  ["ArrowUp", "jump"],
  ["Space", "jump"],
  ["KeyW", "jump"],
  ["KeyJ", "use"],
  ["ArrowDown", "down"],
  ["KeyS", "down"],
]);

function App() {
  const stage = useRef<HTMLDivElement>(null);
  const [controls] = useState(() => new LocalControls());
  const [selected, setSelected] = useState(0);
  const [connection, setConnection] = useState<Connection>({
    phase: "idle",
    message: "Offline",
  });
  const query = new URLSearchParams(location.search);
  const privateRoom =
    query.has("rooms") ||
    (import.meta.env.VITE_BTM_ANDROID_NETWORK === "1" &&
      !query.has("local") &&
      !query.has("network"));
  const [lobby, setLobby] = useState<Lobby | null>(null);
  const [network] = useState(() =>
    query.has("network") || privateRoom
      ? new NetworkSandbox((status) => {
          controls.clear();
          if (status.id !== undefined) {
            controls.select(status.id);
            setSelected(status.id);
          }
          setConnection(status);
        }, setLobby)
      : undefined,
  );
  const [drill, setDrill] = useState<Drill>(() => {
    if (network) return "free";
    const name = new URLSearchParams(location.search).get("drill");
    return import.meta.env.DEV
      ? (drills.find(([id]) => id === name)?.[0] ?? "free")
      : "free";
  });
  const [hud, setHud] = useState(() => readHud(startDrill(drill), 0));
  const ghost = hud.lives[selected] === "GHOST";
  const own = hud.owner === selected ? hud.ownPower : null;
  const power = own && powerCatalog[own.id];

  useEffect(() => {
    if (!stage.current) return;
    const unmount = mountLocalRoom(
      stage.current,
      controls,
      drill,
      setHud,
      network,
    );
    if (network && import.meta.env.DEV) {
      Object.assign(window, { btmNetMetrics: network.metrics });
    }
    const clear = () => {
      controls.clear();
      network?.send({ move: 0, jump: false });
    };

    function keydown(event: KeyboardEvent) {
      if (
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.target instanceof HTMLSelectElement ||
        event.target instanceof HTMLInputElement ||
        (event.target instanceof Element &&
          event.target.closest(".voice-panel"))
      )
        return;
      const action = keyboard.get(event.code);
      if (action) {
        if (event.code === "Space" && event.target instanceof HTMLButtonElement)
          return;
        event.preventDefault();
        if (!event.repeat) controls.press(event.code, action);
      } else if (!network && !event.repeat && /^Digit[1-4]$/.test(event.code)) {
        const id = Number(event.code.at(-1)) - 1;
        controls.select(id);
        setSelected(id);
      } else if (!network && !event.repeat && event.code === "KeyR") {
        controls.reset();
      }
    }

    function keyup(event: KeyboardEvent) {
      controls.release(event.code);
    }

    window.addEventListener("keydown", keydown);
    window.addEventListener("keyup", keyup);
    window.addEventListener("blur", clear);
    window.addEventListener("pagehide", clear);
    document.addEventListener("visibilitychange", clear);
    return () => {
      clear();
      window.removeEventListener("keydown", keydown);
      window.removeEventListener("keyup", keyup);
      window.removeEventListener("blur", clear);
      window.removeEventListener("pagehide", clear);
      document.removeEventListener("visibilitychange", clear);
      unmount();
      network?.disconnect();
    };
  }, [controls, drill, network]);

  function press(event: PointerEvent<HTMLButtonElement>, action: Action) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    controls.press(`pointer:${event.pointerId}`, action);
  }

  function release(event: PointerEvent<HTMLButtonElement>) {
    controls.release(`pointer:${event.pointerId}`);
  }

  function pad(action: Action, label: string, glyph: string) {
    return (
      <button
        type="button"
        key={action}
        className={
          action === "use" ? (power ? "pad use power-use" : "pad use") : "pad"
        }
        data-urgent={action === "use" && Boolean(own?.urgent)}
        aria-label={label}
        disabled={hud.defeated || (action === "use" && hud.owner !== selected)}
        onPointerDown={(event) => press(event, action)}
        onPointerUp={release}
        onLostPointerCapture={release}
        onPointerCancel={() => controls.clear()}
        onContextMenu={(event) => event.preventDefault()}
        onClick={(event) => {
          if (event.detail === 0 && (action === "jump" || action === "use")) {
            controls.press("button-click", action);
            controls.release("button-click");
          }
        }}
      >
        {glyph}
      </button>
    );
  }

  return (
    <main
      className="room"
      data-private={privateRoom}
      aria-labelledby="game-title"
      data-blackout={
        hud.disaster?.id === "C01" && hud.disaster.phase === "ACTIVE"
      }
    >
      <div
        ref={stage}
        className="stage"
        role="img"
        aria-label="The Box, a fixed side-view platforming room with four local characters"
      />
      <header>
        <p>INTERFROZT</p>
        <h1 id="game-title">BRO, THAT’S ME!</h1>
      </header>
      <div className="room-tools">
        <p className="room-label">
          THE BOX <span>·</span> {network ? "NETWORK ROOM" : "LOCAL ROOM"}
        </p>
        {network && privateRoom ? (
          <div className="network-tools">
            <PrivateLobby
              network={network}
              connection={connection}
              lobby={lobby}
            />
            {connection.phase === "connected" && (
              <VoicePanel
                key={network.color(connection.id ?? 0)}
                network={network}
              />
            )}
          </div>
        ) : network ? (
          <div className="network-tools">
            <p aria-label="Network status">{connection.message}</p>
            {connection.id !== undefined && (
              <p>You: {["Gold", "Green", "Pink", "Blue"][connection.id]}</p>
            )}
            {connection.phase === "connected" ? (
              <button type="button" onClick={() => network.disconnect()}>
                Disconnect
              </button>
            ) : (
              <button
                type="button"
                disabled={connection.phase === "connecting"}
                onClick={() => void network.connect()}
              >
                {connection.phase === "offline" ? "Reconnect" : "Connect"}
              </button>
            )}
            <a href="?local">Local sandbox</a>
            {connection.phase === "connected" && (
              <VoicePanel network={network} />
            )}
          </div>
        ) : (
          <>
            <div
              className="bro-picker"
              role="group"
              aria-label="Choose local character"
            >
              {["Gold", "Green", "Pink", "Blue"].map((name, id) => (
                <button
                  type="button"
                  key={name}
                  aria-label={`Control ${name}`}
                  aria-pressed={selected === id}
                  data-life={hud.lives[id]}
                  className={`bro bro-${name.toLowerCase()}`}
                  onClick={() => {
                    controls.select(id);
                    setSelected(id);
                  }}
                >
                  {id + 1}
                </button>
              ))}
              <button
                type="button"
                className="reset"
                onClick={() => controls.reset()}
                aria-label="Reset room"
              >
                ↺
              </button>
            </div>

            <a className="network-link" href="?rooms">
              Private rooms
            </a>
          </>
        )}
        {!network && import.meta.env.DEV && (
          <select
            className="drills"
            aria-label="Local developer drill"
            value={drill}
            onChange={(event) => {
              const next = drills.find(
                ([id]) => id === event.target.value,
              )?.[0];
              if (!next) return;
              controls.clear();
              controls.select(0);
              setSelected(0);
              setHud(readHud(startDrill(next), 0));
              setDrill(next);
            }}
          >
            {drills.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="pads" role="group" aria-label="Movement controls">
        <div>
          {pad("left", "Move left", "←")}
          {pad("right", "Move right", "→")}
        </div>
        <div className="energy">
          {hud.nextPower !== null && (
            <p className="power-clock" aria-label="Next power countdown">
              {hud.deferred ? "BATCH DEFERRED" : "NEXT POWER"} · {hud.nextPower}
              s
            </p>
          )}
          {ghost ? (
            <span>GHOST</span>
          ) : (
            <>
              <span>
                {hud.hint} <b>{hud.energy}</b>
              </span>
              <meter
                aria-label="Punch energy"
                min={0}
                max={hud.energyMax}
                value={hud.energy}
              />
            </>
          )}
        </div>
        <div>
          {pad("jump", ghost ? "Ghost up" : "Jump", "↑")}
          {ghost
            ? pad("down", "Ghost down", "↓")
            : pad(
                "use",
                power ? `USE ${power.name}` : "USE Punch",
                power?.icon ?? "USE",
              )}
        </div>
      </div>
      {own && power && !ghost && (
        <aside
          className="power-card"
          aria-label="Your power"
          data-urgent={own.urgent}
        >
          <strong>
            <span>
              <span aria-hidden="true">{power.icon} </span>
              {power.name}
            </span>
            <time>
              {own.urgent ? "AUTO " : ""}
              {own.seconds}s
            </time>
          </strong>
          <p>{power.instruction}</p>
        </aside>
      )}
      {hud.disaster && (
        <aside
          className="disaster-hud"
          aria-label="Disaster and challenge"
          data-phase={hud.disaster.phase}
        >
          <strong>
            {hud.disaster.name}
            <time>
              {hud.disaster.phase === "WARNING" ? "IN " : ""}
              {hud.disaster.seconds}s
            </time>
          </strong>
          <p>
            {hud.disaster.region && <b>{hud.disaster.region} · </b>}
            {hud.disaster.message}
          </p>
          {hud.disaster.progress && (
            <p>
              {hud.disaster.phase === "WARNING" && (
                <b>
                  {hud.disaster.id === "C06"
                    ? "Wait for the stillness cue"
                    : "Wait for the jump cue"}{" "}
                  ·{" "}
                </b>
              )}
              <b
                aria-label={
                  hud.disaster.id === "C06"
                    ? "Still players"
                    : "Synchronized jumps"
                }
              >
                {hud.disaster.progress}
              </b>{" "}
              {hud.disaster.id === "C06" ? "still" : "synchronized"}
            </p>
          )}
          {hud.disaster.stillness !== null && (
            <progress
              aria-label="Collective stillness"
              max={3}
              value={hud.disaster.stillness}
            />
          )}
          {(hud.disaster.id === "C05" || hud.disaster.id === "C06") &&
            hud.disaster.phase !== "RECOVERY" && (
              <p className="failure-options">
                Missed cue: USE lock, squad bump, or Lights Out.
              </p>
            )}
          {hud.disaster.consequence && <p>{hud.disaster.consequence}</p>}
        </aside>
      )}
      {hud.recent && !hud.defeated && (
        <div className="power-activation" role="status">
          {hud.recent.forced ? "AUTO · " : ""}
          {powerCatalog[hud.recent.id].name}
          {hud.recent.empty ? " · Empty swing" : ""}
          {hud.recent.fallback && hud.recent.id === "P05"
            ? " · No safe swap, short hop"
            : ""}
          {hud.recent.fallback && hud.recent.id === "P08"
            ? " · No grounded Bros"
            : ""}
        </div>
      )}
      {hud.defeated && (
        <div className="defeat">
          <section aria-labelledby="defeat-title">
            <h2 id="defeat-title">SQUAD WIPED!</h2>
            {network ? (
              <p>Network proof session ended.</p>
            ) : (
              <button type="button" onClick={() => controls.reset()}>
                Reset sandbox
              </button>
            )}
          </section>
        </div>
      )}
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
