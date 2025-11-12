import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Outcome =
  | {
      type: "runs";
      runs: number;
      description: string;
      isBoundary: boolean;
    }
  | {
      type: "wicket";
      description: string;
      kind: string;
    };

type BatterState = {
  name: string;
  runs: number;
  ballsFaced: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  status: "not out" | "out";
  dismissal?: string;
};

type BowlerState = {
  name: string;
  runsConceded: number;
  balls: number;
  wickets: number;
  economy: number;
};

export type ScoreSnapshot = {
  runs: number;
  wickets: number;
  balls: number;
  oversLimit: number;
  oversString: string;
  target: number;
  requiredRate: number | null;
  runRate: number;
  projectedScore: number;
  partnership: {
    runs: number;
    balls: number;
  };
  striker: BatterState;
  nonStriker: BatterState;
  currentBowler: BowlerState;
  commentary: string[];
  lastEvent: string;
  overHistory: string[];
  isComplete: boolean;
  resultText?: string;
};

type SimulationState = {
  batters: BatterState[];
  bowlers: BowlerState[];
  strikerIndex: number;
  nonStrikerIndex: number;
  nextBatterIndex: number;
  currentBowlerIndex: number;
  runs: number;
  wickets: number;
  balls: number;
  oversLimit: number;
  target: number;
  commentary: string[];
  lastEvent: string;
  overHistory: string[];
  partnership: {
    runs: number;
    balls: number;
  };
  isComplete: boolean;
  resultText?: string;
};

type Vector = { x: number; y: number };

type Phase = "idle" | "delivery" | "resolution" | "cooldown";

type VisualSimulation = {
  phase: Phase;
  progress: number;
  cooldownFrames: number;
  pendingOutcome?: Outcome & { applied?: boolean };
  ball: Vector & { vx: number; vy: number; radius: number };
  strikerPos: Vector;
  nonStrikerPos: Vector;
  batsmenRunPhase: number;
  fielders: { base: Vector; current: Vector; driftAngle: number }[];
  hitTarget?: Vector;
};

export type SimulationControls = {
  start: () => void;
  pause: () => void;
  reset: () => void;
  playPause: () => void;
  stepBall: () => void;
  setSpeed: (multiplier: number) => void;
};

export type UseCricketSimulationConfig = {
  speed: number;
  isRunning: boolean;
};

export type UseCricketSimulationReturn = {
  canvasRef: React.RefObject<HTMLCanvasElement>;
  snapshot: ScoreSnapshot;
  controls: SimulationControls;
  config: UseCricketSimulationConfig;
};

type Options = {
  lineup: string[];
  bowlers: string[];
  oversLimit?: number;
  target?: number;
};

const FIELD_WIDTH = 720;
const FIELD_HEIGHT = 520;
const PITCH_LENGTH = 132;
const CREASE_X_OFFSET = 12;
const FRAME_RATE = 60;

const BOUNDARY_RUNS = new Set([4, 6]);

export function useCricketSimulation({
  lineup,
  bowlers,
  oversLimit = 20,
  target = 172,
}: Options): UseCricketSimulationReturn {
  const effectiveLineup = useMemo(() => {
    if (lineup.length >= 2) return lineup;
    if (lineup.length === 1) {
      return [lineup[0], `${lineup[0]} Jr.`];
    }
    return ["Opener A", "Opener B"];
  }, [lineup]);

  const effectiveBowlers = useMemo(() => {
    if (bowlers.length > 0) return bowlers;
    return effectiveLineup.slice(0, Math.min(5, effectiveLineup.length));
  }, [bowlers, effectiveLineup]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationRef = useRef<number | null>(null);
  const visualRef = useRef<VisualSimulation | null>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const [speed, setSpeedState] = useState(1);
  const speedRef = useRef(1);
  const [isRunning, setIsRunning] = useState(true);
  const isRunningRef = useRef(true);
  const [simulationState, setSimulationState] = useState<SimulationState>(() =>
    createInitialSimulationState(effectiveLineup, effectiveBowlers, oversLimit, target),
  );

  const applyOutcome = useCallback(
    (outcome: Outcome) => {
      setSimulationState((prev) =>
        reduceOutcome(prev, outcome, effectiveLineup, effectiveBowlers, oversLimit, target),
      );
    },
    [effectiveLineup, effectiveBowlers, oversLimit, target],
  );

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    isRunningRef.current = isRunning;
  }, [isRunning]);

  useEffect(() => {
    setSimulationState(createInitialSimulationState(effectiveLineup, effectiveBowlers, oversLimit, target));
    visualRef.current = null;
  }, [effectiveLineup, effectiveBowlers, oversLimit, target]);

  const drawFrame = useCallback(
    (visual: VisualSimulation, ctx: CanvasRenderingContext2D) => {
      ctx.clearRect(0, 0, FIELD_WIDTH, FIELD_HEIGHT);
      drawGround(ctx);
      drawPitch(ctx);
      drawFielders(ctx, visual.fielders);
      drawBatsmen(ctx, visual.strikerPos, visual.nonStrikerPos);
      drawBall(ctx, visual.ball);

      if (visual.pendingOutcome?.type === "wicket") {
        drawWicketAlert(ctx, visual);
      }

      drawOverlay(ctx, simulationState);
    },
    [simulationState],
  );

  const tickVisual = useCallback(
    (visual: VisualSimulation, delta: number) => {
      const phaseSpeed = speedRef.current * (delta / (1000 / FRAME_RATE));
      switch (visual.phase) {
        case "idle": {
          if (isRunningRef.current && !simulationState.isComplete) {
            const outcome = createOutcome();
            visual.phase = "delivery";
            visual.progress = 0;
            visual.pendingOutcome = outcome;
            visual.ball.x = FIELD_WIDTH / 2;
            visual.ball.y = FIELD_HEIGHT / 2 - PITCH_LENGTH / 2 - 70;
            visual.ball.vx = 0;
            visual.ball.vy = 0;
            visual.hitTarget = createHitTarget(outcome);
          }
          break;
        }
        case "delivery": {
          visual.progress += 0.02 * phaseSpeed;
          const t = easeOutCubic(Math.min(visual.progress, 1));
          const startY = FIELD_HEIGHT / 2 - PITCH_LENGTH / 2 - 70;
          const endY = FIELD_HEIGHT / 2;
          visual.ball.x = FIELD_WIDTH / 2;
          visual.ball.y = startY + (endY - startY) * t;

          if (visual.progress >= 1) {
            visual.phase = "resolution";
            visual.progress = 0;
          }
          break;
        }
        case "resolution": {
          visual.progress += 0.018 * phaseSpeed;
          const t = easeInOutQuad(Math.min(visual.progress, 1));

          if (visual.pendingOutcome?.type === "runs") {
            const start = { x: FIELD_WIDTH / 2, y: FIELD_HEIGHT / 2 };
            const target = visual.hitTarget ?? start;
            visual.ball.x = start.x + (target.x - start.x) * t;
            visual.ball.y = start.y + (target.y - start.y) * t;
            const running = Math.min(t * 1.2, 1);
            visual.batsmenRunPhase = running;
            animateRunningBatters(visual, running);
          } else {
            visual.ball.x = FIELD_WIDTH / 2;
            visual.ball.y = FIELD_HEIGHT / 2;
          }

          if (visual.progress >= 1 && visual.pendingOutcome && !visual.pendingOutcome.applied) {
            visual.pendingOutcome.applied = true;
            applyOutcome(visual.pendingOutcome);
          }

          if (visual.progress >= 1.2) {
            visual.phase = "cooldown";
            visual.cooldownFrames = Math.round(45 / speedRef.current);
            visual.progress = 0;
            visual.batsmenRunPhase = 0;
          }
          break;
        }
        case "cooldown": {
          visual.cooldownFrames -= 1 * phaseSpeed;
          if (visual.cooldownFrames <= 0) {
            visual.phase = "idle";
            visual.progress = 0;
            visual.pendingOutcome = undefined;
            resetBatsmenPositions(visual);
            visual.ball.x = FIELD_WIDTH / 2;
            visual.ball.y = FIELD_HEIGHT / 2 - PITCH_LENGTH / 2 - 70;
          }
          break;
        }
      }

      wiggleFielders(visual.fielders, phaseSpeed);
    },
    [applyOutcome, simulationState.isComplete],
  );

  const animationLoop = useCallback(
    (timestamp: number) => {
      const visual = ensureVisualState(visualRef, effectiveLineup.length);
      const ctx = ctxRef.current;
      if (!ctx) {
        animationRef.current = requestAnimationFrame(animationLoop);
        return;
      }

      const lastProgress = (animationLoop as unknown as { last: number | undefined }).last ?? timestamp;
      const delta = Math.min(timestamp - lastProgress, 32);
      (animationLoop as unknown as { last: number }).last = timestamp;

      tickVisual(visual, delta);
      drawFrame(visual, ctx);

      animationRef.current = requestAnimationFrame(animationLoop);
    },
    [drawFrame, effectiveLineup.length, tickVisual],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = FIELD_WIDTH;
    canvas.height = FIELD_HEIGHT;
    const context = canvas.getContext("2d");
    if (!context) return;
    ctxRef.current = context;
    visualRef.current = ensureVisualState(visualRef, effectiveLineup.length);

    animationRef.current = requestAnimationFrame(animationLoop);
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [animationLoop, effectiveLineup.length]);

  const snapshot = useMemo<ScoreSnapshot>(() => {
    const striker = simulationState.batters[simulationState.strikerIndex];
    const nonStriker = simulationState.batters[simulationState.nonStrikerIndex];
    const currentBowler = simulationState.bowlers[simulationState.currentBowlerIndex];
    const overs = Math.floor(simulationState.balls / 6);
    const ballsInOver = simulationState.balls % 6;
    const oversString = `${overs}.${ballsInOver}`;
    const runRate =
      simulationState.balls > 0 ? (simulationState.runs / simulationState.balls) * 6 : 0;
    const ballsRemaining = oversLimit * 6 - simulationState.balls;
    const runsRemaining = Math.max(simulationState.target - simulationState.runs, 0);
    const requiredRate =
      ballsRemaining > 0 && runsRemaining > 0 ? (runsRemaining / ballsRemaining) * 6 : null;
    const projectedScore = runRate > 0 ? Math.round(runRate * oversLimit) : simulationState.target;

    return {
      runs: simulationState.runs,
      wickets: simulationState.wickets,
      balls: simulationState.balls,
      oversLimit: simulationState.oversLimit,
      oversString,
      target: simulationState.target,
      requiredRate,
      runRate,
      projectedScore,
      partnership: { ...simulationState.partnership },
      striker,
      nonStriker,
      currentBowler,
      commentary: simulationState.commentary,
      lastEvent: simulationState.lastEvent,
      overHistory: simulationState.overHistory,
      isComplete: simulationState.isComplete,
      resultText: simulationState.resultText,
    };
  }, [simulationState, oversLimit]);

  const start = useCallback(() => setIsRunning(true), []);
  const pause = useCallback(() => setIsRunning(false), []);
  const playPause = useCallback(() => setIsRunning((prev) => !prev), []);
  const reset = useCallback(() => {
    setSimulationState(createInitialSimulationState(effectiveLineup, effectiveBowlers, oversLimit, target));
    visualRef.current = null;
    setIsRunning(true);
  }, [effectiveLineup, effectiveBowlers, oversLimit, target]);
  const stepBall = useCallback(() => {
    pause();
    const visual = ensureVisualState(visualRef, effectiveLineup.length);
    if (visual.phase === "idle") {
      visual.phase = "delivery";
      visual.progress = 0;
      const outcome = createOutcome();
      visual.pendingOutcome = outcome;
      visual.hitTarget = createHitTarget(outcome);
      visual.ball.x = FIELD_WIDTH / 2;
      visual.ball.y = FIELD_HEIGHT / 2 - PITCH_LENGTH / 2 - 70;
    }
  }, [effectiveLineup.length, pause]);
  const setSpeed = useCallback((multiplier: number) => {
    const clamped = Math.min(Math.max(multiplier, 0.25), 4);
    setSpeedState(clamped);
  }, []);

  return {
    canvasRef,
    snapshot,
    controls: { start, pause, reset, playPause, stepBall, setSpeed },
    config: { speed, isRunning },
  };
}

function createInitialSimulationState(
  lineup: string[],
  bowlers: string[],
  oversLimit: number,
  target: number,
): SimulationState {
  const batters: BatterState[] = lineup.map((name) => ({
    name,
    runs: 0,
    ballsFaced: 0,
    fours: 0,
    sixes: 0,
    strikeRate: 0,
    status: "not out",
  }));

  const bowlerStates: BowlerState[] = bowlers.map((name) => ({
    name,
    runsConceded: 0,
    balls: 0,
    wickets: 0,
    economy: 0,
  }));

  return {
    batters,
    bowlers: bowlerStates,
    strikerIndex: 0,
    nonStrikerIndex: 1 % batters.length,
    nextBatterIndex: Math.min(2, batters.length - 1),
    currentBowlerIndex: 0,
    runs: 0,
    wickets: 0,
    balls: 0,
    oversLimit,
    target,
    commentary: [
      "Welcome to Cricket 26 2D Simulation!",
      `Chasing ${target}. ${lineup[0]} and ${lineup[1]} stride out to the middle.`,
    ],
    lastEvent: "Match underway",
    overHistory: [],
    partnership: { runs: 0, balls: 0 },
    isComplete: false,
    resultText: undefined,
  };
}

function reduceOutcome(
  prev: SimulationState,
  outcome: Outcome,
  lineup: string[],
  bowlers: string[],
  oversLimit: number,
  target: number,
): SimulationState {
  if (prev.isComplete) {
    return prev;
  }

  const batters = [...prev.batters];
  const bowlersState = [...prev.bowlers];
  let strikerIndex = prev.strikerIndex;
  let nonStrikerIndex = prev.nonStrikerIndex;
  let nextBatterIndex = prev.nextBatterIndex;
  let currentBowlerIndex = prev.currentBowlerIndex;
  let wickets = prev.wickets;
  let runs = prev.runs;
  const balls = prev.balls + 1;
  const overHistory = [...prev.overHistory];
  const partnership = { ...prev.partnership };
  const commentary = [...prev.commentary];
  let lastEvent = prev.lastEvent;
  let resultText = prev.resultText;
  const totalBalls = oversLimit * 6;

  let striker = { ...batters[strikerIndex] };
  let nonStriker = { ...batters[nonStrikerIndex] };
  let currentBowler = { ...bowlersState[currentBowlerIndex] };

  if (outcome.type === "runs") {
    runs += outcome.runs;
    striker.runs += outcome.runs;
    striker.ballsFaced += 1;
    if (outcome.runs === 4) striker.fours += 1;
    if (outcome.runs === 6) striker.sixes += 1;
    striker.strikeRate = striker.ballsFaced
      ? parseFloat(((striker.runs / striker.ballsFaced) * 100).toFixed(2))
      : 0;

    partnership.runs += outcome.runs;
    partnership.balls += 1;

    currentBowler.runsConceded += outcome.runs;
    currentBowler.balls += 1;
    currentBowler.economy = currentBowler.balls
      ? parseFloat(((currentBowler.runsConceded / currentBowler.balls) * 6).toFixed(2))
      : 0;

    const scoringBatterName = striker.name;
    const descriptor = outcome.runs === 0 ? "No run, excellent dot ball." : outcome.description;
    const commentaryLine =
      outcome.runs === 0
        ? `${overNotation(balls)} ${scoringBatterName} defends solidly. ${descriptor}`
        : `${overNotation(balls)} ${scoringBatterName} scores ${outcome.runs}! ${descriptor}`;
    commentary.push(commentaryLine);
    lastEvent = commentaryLine;
    overHistory.push(outcome.runs === 0 ? "·" : outcome.runs.toString());

    if (outcome.runs % 2 === 1) {
      [strikerIndex, nonStrikerIndex] = [nonStrikerIndex, strikerIndex];
      [striker, nonStriker] = [nonStriker, striker];
    }
  } else if (outcome.type === "wicket") {
    wickets += 1;
    const dismissedName = striker.name;
    const dismissed: BatterState = {
      ...striker,
      ballsFaced: striker.ballsFaced + 1,
      status: "out",
      dismissal: outcome.kind,
      strikeRate:
        striker.ballsFaced + 1 > 0
          ? parseFloat((((striker.runs) / (striker.ballsFaced + 1)) * 100).toFixed(2))
          : 0,
    };

    partnership.runs = 0;
    partnership.balls = 0;

    currentBowler.wickets += 1;
    currentBowler.balls += 1;
    currentBowler.economy = currentBowler.balls
      ? parseFloat(((currentBowler.runsConceded / currentBowler.balls) * 6).toFixed(2))
      : 0;

    batters[prev.strikerIndex] = dismissed;

    if (nextBatterIndex < batters.length) {
      const incomingIndex = nextBatterIndex;
      const incoming = { ...batters[incomingIndex], status: "not out" as const };
      strikerIndex = incomingIndex;
      striker = incoming;
      nextBatterIndex = Math.min(incomingIndex + 1, batters.length);
    } else {
      strikerIndex = prev.strikerIndex;
      striker = dismissed;
    }

    commentary.push(`${overNotation(balls)} ${outcome.description} (${dismissedName})`);
    lastEvent = `Wicket! ${outcome.description}`;
    overHistory.push("W");
  }

  if (overHistory.length > 24) {
    overHistory.shift();
  }

  const shouldRotateBowler = balls % 6 === 0;
  if (shouldRotateBowler) {
    [strikerIndex, nonStrikerIndex] = [nonStrikerIndex, strikerIndex];
    [striker, nonStriker] = [nonStriker, striker];
    currentBowlerIndex = (currentBowlerIndex + 1) % bowlers.length;
    partnership.runs = 0;
    partnership.balls = 0;
    commentary.push(
      `End of the over. ${currentBowler.name} ${formatOver(currentBowler.balls)} ${currentBowler.runsConceded}/${currentBowler.wickets}`,
    );
    lastEvent = "Over completed";
  }

  batters[strikerIndex] = striker;
  batters[nonStrikerIndex] = nonStriker;
  bowlersState[prev.currentBowlerIndex] = currentBowler;

  while (commentary.length > 12) {
    commentary.shift();
  }

  let isComplete: boolean = prev.isComplete;
  if (runs >= target) {
    isComplete = true;
    resultText = `${lineup[0]}'s side wins by ${10 - wickets} wicket${10 - wickets === 1 ? "" : "s"}`;
    commentary.push("Target achieved! Match over.");
  } else if (balls >= totalBalls) {
    isComplete = true;
    const margin =
      target - runs > 0
        ? `${target - runs} run${target - runs === 1 ? "" : "s"}`
        : `${10 - wickets} wicket${10 - wickets === 1 ? "" : "s"}`;
    const resultPrefix = runs >= target ? `${lineup[0]} wins by` : "Opposition wins by";
    resultText = `${resultPrefix} ${margin}`;
    commentary.push("Innings complete. That's the end of the chase.");
  } else if (wickets >= batters.length - 1) {
    isComplete = true;
    resultText = "All out! Chase falls short.";
    commentary.push("All out! No batters remain.");
  }

  return {
    ...prev,
    batters,
    bowlers: bowlersState,
    strikerIndex,
    nonStrikerIndex,
    nextBatterIndex,
    currentBowlerIndex,
    runs,
    wickets,
    balls,
    commentary,
    lastEvent,
    overHistory,
    partnership,
    isComplete,
    resultText,
  };
}

function overNotation(totalBalls: number) {
  const over = Math.floor((totalBalls - 1) / 6);
  const ball = ((totalBalls - 1) % 6) + 1;
  return `${over}.${ball}`;
}

function formatOver(balls: number) {
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

function createOutcome(): Outcome {
  const roll = Math.random();
  if (roll < 0.12) {
    return {
      type: "runs",
      runs: 0,
      description: "Seamed away sharply. Dot ball.",
      isBoundary: false,
    };
  }
  if (roll < 0.32) {
    return {
      type: "runs",
      runs: 1,
      description: "Worked into the gap for a quick single.",
      isBoundary: false,
    };
  }
  if (roll < 0.48) {
    return {
      type: "runs",
      runs: 2,
      description: "Dragged through midwicket for a brace.",
      isBoundary: false,
    };
  }
  if (roll < 0.58) {
    return {
      type: "runs",
      runs: 3,
      description: "Punched through cover, they run three.",
      isBoundary: false,
    };
  }
  if (roll < 0.78) {
    return {
      type: "runs",
      runs: 4,
      description: "Crisp cover drive to the rope!",
      isBoundary: true,
    };
  }
  if (roll < 0.88) {
    return {
      type: "runs",
      runs: 6,
      description: "Launched high and handsome for a maximum!",
      isBoundary: true,
    };
  }

  const wicketTypes = [
    { kind: "Caught", description: "Top edge! Taken safely in the deep." },
    { kind: "Bowled", description: "Clean bowled! Stumps shattered." },
    { kind: "LBW", description: "Given! Trapped right in front." },
    { kind: "Run out", description: "Chaos and a direct hit. Run out!" },
  ];
  const picked = wicketTypes[Math.floor(Math.random() * wicketTypes.length)];
  return {
    type: "wicket",
    description: picked.description,
    kind: picked.kind,
  };
}

function ensureVisualState(
  ref: React.MutableRefObject<VisualSimulation | null>,
  players: number,
): VisualSimulation {
  if (ref.current) {
    return ref.current;
  }

  const fielders = Array.from({ length: Math.min(players + 3, 11) }, (_, idx) => {
    const angle = (Math.PI * 2 * idx) / 10;
    const radius = 180 + Math.random() * 40;
    const base = {
      x: FIELD_WIDTH / 2 + Math.cos(angle) * radius,
      y: FIELD_HEIGHT / 2 + Math.sin(angle) * radius,
    };
    return {
      base,
      current: { ...base },
      driftAngle: Math.random() * Math.PI * 2,
    };
  });

  ref.current = {
    phase: "idle",
    progress: 0,
    cooldownFrames: 0,
    pendingOutcome: undefined,
    batsmenRunPhase: 0,
    ball: { x: FIELD_WIDTH / 2, y: FIELD_HEIGHT / 2 - PITCH_LENGTH / 2 - 70, vx: 0, vy: 0, radius: 8 },
    strikerPos: { x: FIELD_WIDTH / 2, y: FIELD_HEIGHT / 2 + CREASE_X_OFFSET },
    nonStrikerPos: { x: FIELD_WIDTH / 2, y: FIELD_HEIGHT / 2 - CREASE_X_OFFSET },
    fielders,
  };

  return ref.current;
}

function drawGround(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.fillStyle = "#0a4310";
  ctx.fillRect(0, 0, FIELD_WIDTH, FIELD_HEIGHT);

  ctx.beginPath();
  ctx.arc(FIELD_WIDTH / 2, FIELD_HEIGHT / 2, 220, 0, Math.PI * 2);
  const gradient = ctx.createRadialGradient(
    FIELD_WIDTH / 2,
    FIELD_HEIGHT / 2,
    60,
    FIELD_WIDTH / 2,
    FIELD_HEIGHT / 2,
    240,
  );
  gradient.addColorStop(0, "#1c7c1f");
  gradient.addColorStop(1, "#0f5812");
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.restore();
}

function drawPitch(ctx: CanvasRenderingContext2D) {
  ctx.save();
  const pitchWidth = 52;
  ctx.fillStyle = "#d3b588";
  ctx.fillRect(FIELD_WIDTH / 2 - pitchWidth / 2, FIELD_HEIGHT / 2 - PITCH_LENGTH / 2, pitchWidth, PITCH_LENGTH);

  ctx.strokeStyle = "#ffffffaa";
  ctx.lineWidth = 2;
  ctx.strokeRect(FIELD_WIDTH / 2 - pitchWidth / 2, FIELD_HEIGHT / 2 - PITCH_LENGTH / 2, pitchWidth, PITCH_LENGTH);

  ctx.beginPath();
  ctx.moveTo(FIELD_WIDTH / 2 - pitchWidth / 2, FIELD_HEIGHT / 2 - PITCH_LENGTH / 2 + 8);
  ctx.lineTo(FIELD_WIDTH / 2 + pitchWidth / 2, FIELD_HEIGHT / 2 - PITCH_LENGTH / 2 + 8);
  ctx.moveTo(FIELD_WIDTH / 2 - pitchWidth / 2, FIELD_HEIGHT / 2 + PITCH_LENGTH / 2 - 8);
  ctx.lineTo(FIELD_WIDTH / 2 + pitchWidth / 2, FIELD_HEIGHT / 2 + PITCH_LENGTH / 2 - 8);
  ctx.stroke();
  ctx.restore();
}

function drawBatsmen(ctx: CanvasRenderingContext2D, striker: Vector, nonStriker: Vector) {
  ctx.save();
  ctx.fillStyle = "#f9d423";
  ctx.beginPath();
  ctx.arc(striker.x, striker.y, 9, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#f6f1d3";
  ctx.beginPath();
  ctx.arc(nonStriker.x, nonStriker.y, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFielders(
  ctx: CanvasRenderingContext2D,
  fielders: { base: Vector; current: Vector; driftAngle: number }[],
) {
  ctx.save();
  ctx.fillStyle = "#1272d1";
  fielders.forEach((fielder) => {
    ctx.beginPath();
    ctx.arc(fielder.current.x, fielder.current.y, 8, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

function drawBall(ctx: CanvasRenderingContext2D, ball: Vector & { radius: number }) {
  ctx.save();
  ctx.fillStyle = "#d62828";
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWicketAlert(ctx: CanvasRenderingContext2D, visual: VisualSimulation) {
  if (!visual.pendingOutcome || visual.phase !== "resolution") return;
  const alpha = 1 - Math.min(Math.abs(visual.progress - 0.5) * 2, 1);
  ctx.save();
  ctx.fillStyle = `rgba(255, 87, 51, ${alpha.toFixed(2)})`;
  ctx.fillRect(FIELD_WIDTH / 2 - 28, FIELD_HEIGHT / 2 - 110, 56, 8);
  ctx.fillRect(FIELD_WIDTH / 2 - 3, FIELD_HEIGHT / 2 - 110, 6, 22);
  ctx.restore();
}

function drawOverlay(ctx: CanvasRenderingContext2D, state: SimulationState) {
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(20, 20, 200, 88);
  ctx.fillStyle = "#ffffff";
  ctx.font = "16px 'Segoe UI', sans-serif";
  ctx.fillText(`${state.runs}/${state.wickets}`, 30, 48);
  const over = `${Math.floor(state.balls / 6)}.${state.balls % 6}`;
  ctx.fillText(`Overs ${over}`, 30, 70);
  ctx.fillText(`Target ${state.target}`, 30, 92);
  ctx.restore();
}

function createHitTarget(outcome: Outcome): Vector | undefined {
  if (outcome.type === "wicket") {
    return undefined;
  }

  const angle =
    outcome.runs >= 4
      ? Math.random() * (Math.PI / 2) - Math.PI / 4
      : Math.random() * (Math.PI * 2);
  const baseRadius = outcome.runs >= 4 ? 200 + Math.random() * 40 : 120 + Math.random() * 80;
  return {
    x: FIELD_WIDTH / 2 + Math.cos(angle) * baseRadius,
    y: FIELD_HEIGHT / 2 + Math.sin(angle) * baseRadius,
  };
}

function animateRunningBatters(visual: VisualSimulation, progress: number) {
  const runway = PITCH_LENGTH - CREASE_X_OFFSET * 2;
  const displacement = Math.min(progress, 1) * runway;
  if (visual.pendingOutcome?.type === "runs" && visual.pendingOutcome.runs > 0) {
    const swaps = visual.pendingOutcome.runs;
    const runFraction = (progress * swaps) % 2;
    const direction = runFraction <= 1 ? 1 : -1;
    visual.strikerPos = {
      x: FIELD_WIDTH / 2,
      y: FIELD_HEIGHT / 2 + CREASE_X_OFFSET - direction * displacement,
    };
    visual.nonStrikerPos = {
      x: FIELD_WIDTH / 2,
      y: FIELD_HEIGHT / 2 - CREASE_X_OFFSET + direction * displacement,
    };
  }
}

function resetBatsmenPositions(visual: VisualSimulation) {
  visual.strikerPos = { x: FIELD_WIDTH / 2, y: FIELD_HEIGHT / 2 + CREASE_X_OFFSET };
  visual.nonStrikerPos = { x: FIELD_WIDTH / 2, y: FIELD_HEIGHT / 2 - CREASE_X_OFFSET };
}

function wiggleFielders(
  fielders: { base: Vector; current: Vector; driftAngle: number }[],
  speed: number,
) {
  fielders.forEach((fielder) => {
    fielder.driftAngle += 0.004 * speed;
    fielder.current.x = fielder.base.x + Math.cos(fielder.driftAngle) * 6;
    fielder.current.y = fielder.base.y + Math.sin(fielder.driftAngle * 1.5) * 6;
  });
}

function easeOutCubic(t: number) {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutQuad(t: number) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}
