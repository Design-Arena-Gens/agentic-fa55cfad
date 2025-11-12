"use client";

import { useMemo, useState } from "react";
import {
  advancedStats,
  defaultTeams,
  fixtures,
  recordBook,
  standings,
  type Team,
} from "@/data/sampleData";
import { useCricketSimulation } from "@/hooks/useCricketSimulation";

type TabKey =
  | "Home"
  | "Fixtures"
  | "Standings"
  | "Records"
  | "Stats"
  | "Lineups"
  | "Editor"
  | "Settings";

const TABS: TabKey[] = [
  "Home",
  "Fixtures",
  "Standings",
  "Records",
  "Stats",
  "Lineups",
  "Editor",
  "Settings",
];

const TAB_DESCRIPTIONS: Record<TabKey, string> = {
  Home: "Live match centre for Cricket 26 2D.",
  Fixtures: "Upcoming fixtures across the competition.",
  Standings: "Season ladder with form and net run rate.",
  Records: "All-time records and heroics.",
  Stats: "Advanced analytics, run rates and projections.",
  Lineups: "Registered squads and preferred elevens.",
  Editor: "Tune your squads, rename teams and tweak roles.",
  Settings: "Control simulation speed, match length and chase target.",
};

export default function Page() {
  const [teams, setTeams] = useState<Team[]>(defaultTeams);
  const [selectedTeamIndex, setSelectedTeamIndex] = useState(0);
  const [activeTab, setActiveTab] = useState<TabKey>("Home");
  const [oversLimit, setOversLimit] = useState(20);
  const [targetScore, setTargetScore] = useState(172);
  const [speedSetting, setSpeedSetting] = useState(1);

  const activeTeam = teams[selectedTeamIndex];
  const { canvasRef, snapshot, controls, config } = useCricketSimulation({
    lineup: activeTeam.lineup,
    bowlers: activeTeam.bowlers,
    oversLimit,
    target: targetScore,
  });

  const runsRemaining = Math.max(snapshot.target - snapshot.runs, 0);
  const ballsRemaining = Math.max(snapshot.oversLimit * 6 - snapshot.balls, 0);
  const overSequence = useMemo(() => snapshot.overHistory.slice(-12), [snapshot.overHistory]);

  const handleSpeedChange = (value: number) => {
    setSpeedSetting(value);
    controls.setSpeed(value);
  };

  const handleTeamNameChange = (value: string) => {
    setTeams((prev) =>
      prev.map((team, idx) =>
        idx === selectedTeamIndex
          ? {
              ...team,
              name: value,
            }
          : team,
      ),
    );
  };

  const handleShortNameChange = (value: string) => {
    setTeams((prev) =>
      prev.map((team, idx) =>
        idx === selectedTeamIndex
          ? {
              ...team,
              shortName: value.slice(0, 3).toUpperCase(),
            }
          : team,
      ),
    );
  };

  const handleLineupChange = (value: string) => {
    const players = value
      .split("\n")
      .map((player) => player.trim())
      .filter(Boolean);
    setTeams((prev) =>
      prev.map((team, idx) =>
        idx === selectedTeamIndex
          ? {
              ...team,
              lineup: players.slice(0, 11),
            }
          : team,
      ),
    );
  };

  const handleBowlersChange = (value: string) => {
    const playerNames = value
      .split("\n")
      .map((name) => name.trim())
      .filter(Boolean);
    setTeams((prev) =>
      prev.map((team, idx) =>
        idx === selectedTeamIndex
          ? {
              ...team,
              bowlers: playerNames.slice(0, 6),
            }
          : team,
      ),
    );
  };

  const renderTabContent = () => {
    switch (activeTab) {
      case "Home":
        return (
          <div className="grid gap-4 md:grid-cols-2">
            <InfoCard
              title="Match Situation"
              subtitle={TAB_DESCRIPTIONS.Home}
              items={[
                { label: "Chasing", value: `${snapshot.target}` },
                { label: "Required", value: formatNumber(snapshot.requiredRate) ?? "–" },
                { label: "Runs Remaining", value: runsRemaining.toString() },
                { label: "Balls Remaining", value: ballsRemaining.toString() },
              ]}
            />
            <InfoCard
              title="Momentum"
              subtitle="Projected totals from live run rate"
              items={[
                { label: "Run Rate", value: snapshot.runRate.toFixed(2) },
                { label: "Projected", value: snapshot.projectedScore.toString() },
                {
                  label: "Partnership",
                  value: `${snapshot.partnership.runs} (${snapshot.partnership.balls})`,
                },
                {
                  label: "Last Event",
                  value: snapshot.lastEvent,
                },
              ]}
            />
          </div>
        );
      case "Fixtures":
        return (
          <div className="space-y-3">
            {fixtures.map((fixture) => (
              <div
                key={fixture.id}
                className="flex flex-wrap items-center justify-between rounded-xl border border-slate-800 bg-slate-900/40 p-4"
              >
                <div>
                  <h3 className="text-lg font-semibold text-slate-100">
                    {fixture.home} vs {fixture.away}
                  </h3>
                  <p className="text-sm text-slate-400">{fixture.venue}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-medium text-slate-200">{formatDate(fixture.date)}</p>
                  <span className="rounded-full border border-indigo-400/40 bg-indigo-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-indigo-200">
                    {fixture.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        );
      case "Standings":
        return (
          <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/60">
            <table className="min-w-full text-left text-sm text-slate-300">
              <thead className="bg-slate-900/80 text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="px-4 py-3">Team</th>
                  <th className="px-4 py-3">P</th>
                  <th className="px-4 py-3">W</th>
                  <th className="px-4 py-3">L</th>
                  <th className="px-4 py-3">NRR</th>
                  <th className="px-4 py-3 text-right">Pts</th>
                </tr>
              </thead>
              <tbody>
                {standings.map((row, index) => (
                  <tr
                    key={row.team}
                    className={index % 2 === 0 ? "bg-slate-950/40" : "bg-slate-950/10"}
                  >
                    <td className="px-4 py-3 font-semibold text-slate-100">{row.team}</td>
                    <td className="px-4 py-3">{row.played}</td>
                    <td className="px-4 py-3">{row.won}</td>
                    <td className="px-4 py-3">{row.lost}</td>
                    <td className="px-4 py-3 text-emerald-300">{row.nrr}</td>
                    <td className="px-4 py-3 text-right font-semibold text-indigo-200">{row.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      case "Records":
        return (
          <div className="grid gap-5 md:grid-cols-3">
            <RecordPanel title="Highest Team Totals" data={recordBook.highestTeamTotals} />
            <RecordPanel title="Best Bowling Figures" data={recordBook.bestBowlingFigures} />
            <RecordPanel title="Batting Milestones" data={recordBook.battingRecords} />
          </div>
        );
      case "Stats":
        return (
          <div className="grid gap-4 md:grid-cols-3">
            <InfoCard
              title="Run Rate Profile"
              subtitle="Key phases across the innings"
              items={advancedStats.runRateBreakdown.map((entry) => ({
                label: entry.phase,
                value: `${entry.runRate.toFixed(1)} rr`,
              }))}
            />
            <InfoCard
              title="Strike Zone Efficiency"
              subtitle="Percentage of scoring shots"
              items={advancedStats.strikeZones.map((zone) => ({
                label: zone.zone,
                value: `${Math.round(zone.value * 100)}%`,
              }))}
            />
            <InfoCard
              title="Release Points"
              subtitle="Average height (metres)"
              items={advancedStats.bowlerReleasePoints.map((bowler) => ({
                label: bowler.name,
                value: `${bowler.release.toFixed(2)} m`,
              }))}
            />
          </div>
        );
      case "Lineups":
        return (
          <div className="grid gap-4 md:grid-cols-2">
            {teams.map((team) => (
              <div key={team.name} className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
                <h3 className="text-lg font-semibold text-slate-100">
                  {team.name} <span className="text-sm text-slate-400">({team.shortName})</span>
                </h3>
                <ul className="mt-3 space-y-2 text-sm text-slate-300">
                  {team.lineup.map((player, idx) => (
                    <li key={player} className="flex items-center justify-between">
                      <span>
                        {idx + 1}. {player}
                      </span>
                      {team.bowlers.includes(player) && (
                        <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-300">
                          Bowler
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        );
      case "Editor":
        return (
          <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
            <div className="space-y-4">
              <label className="block">
                <span className="text-sm font-medium text-slate-300">Team Name</span>
                <input
                  value={activeTeam.name}
                  onChange={(event) => handleTeamNameChange(event.target.value)}
                  className="mt-2 w-full rounded-lg border border-slate-800 bg-slate-950/70 px-4 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/40"
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-slate-300">Short Code</span>
                <input
                  value={activeTeam.shortName}
                  onChange={(event) => handleShortNameChange(event.target.value)}
                  className="mt-2 w-full rounded-lg border border-slate-800 bg-slate-950/70 px-4 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/40"
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-slate-300">Lineup (one per line)</span>
                <textarea
                  value={activeTeam.lineup.join("\n")}
                  onChange={(event) => handleLineupChange(event.target.value)}
                  rows={8}
                  className="mt-2 w-full rounded-lg border border-slate-800 bg-slate-950/70 px-4 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/40"
                />
              </label>
            </div>
            <div className="space-y-4">
              <label className="block">
                <span className="text-sm font-medium text-slate-300">Strike Unit (bowlers)</span>
                <textarea
                  value={activeTeam.bowlers.join("\n")}
                  onChange={(event) => handleBowlersChange(event.target.value)}
                  rows={6}
                  className="mt-2 w-full rounded-lg border border-slate-800 bg-slate-950/70 px-4 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/40"
                />
              </label>
              <div className="rounded-lg border border-indigo-500/20 bg-indigo-500/10 p-4 text-sm text-indigo-100">
                Editing immediately refreshes the simulation with your new roster. Keep at least two players to avoid an
                auto reset.
              </div>
            </div>
          </div>
        );
      case "Settings":
        return (
          <div className="grid gap-4 md:grid-cols-3">
            <SettingsCard title="Simulation Speed">
              <p className="mb-3 text-sm text-slate-300">Balance the flow between ball-by-ball drama and quick innings.</p>
              <input
                type="range"
                min={0.5}
                max={3}
                step={0.25}
                value={speedSetting}
                onChange={(event) => handleSpeedChange(parseFloat(event.target.value))}
                className="w-full accent-indigo-500"
              />
              <div className="mt-2 text-sm text-indigo-200">Current: {speedSetting.toFixed(2)}x</div>
            </SettingsCard>
            <SettingsCard title="Overs Cap">
              <p className="mb-3 text-sm text-slate-300">Choose how long the chase should run (5–30 overs).</p>
              <input
                type="number"
                min={5}
                max={30}
                value={oversLimit}
                onChange={(event) => setOversLimit(Math.min(Math.max(parseInt(event.target.value, 10) || 5, 5), 30))}
                className="w-full rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/40"
              />
              <p className="mt-2 text-sm text-slate-400">Current innings length: {oversLimit} overs.</p>
            </SettingsCard>
            <SettingsCard title="Chase Target">
              <p className="mb-3 text-sm text-slate-300">Raise the bar for a tense finish or ease into a calm chase.</p>
              <input
                type="number"
                min={80}
                max={260}
                value={targetScore}
                onChange={(event) => setTargetScore(Math.min(Math.max(parseInt(event.target.value, 10) || 100, 80), 260))}
                className="w-full rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/40"
              />
              <p className="mt-2 text-sm text-slate-400">Target is set to {targetScore} runs.</p>
            </SettingsCard>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-6xl px-6 py-10">
        <header className="flex flex-col gap-4 border-b border-slate-800 pb-6 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-3xl font-bold text-white md:text-4xl">Cricket 26 2D Simulation Centre</h1>
            <p className="mt-2 text-sm text-slate-400">
              Experience a top-down tactical view with real-time commentary, dynamic strike rotation and league context.
            </p>
          </div>
          <div className="flex flex-col gap-3 md:items-end">
            <label className="flex items-center gap-3 text-sm text-slate-300">
              Team Focus
              <select
                value={selectedTeamIndex}
                onChange={(event) => {
                  setSelectedTeamIndex(parseInt(event.target.value, 10));
                }}
                className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/40"
              >
                {teams.map((team, idx) => (
                  <option key={team.name} value={idx}>
                    {team.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-slate-400">
              <span className="inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
              Simulation {config.isRunning ? "Running" : "Paused"}
            </div>
          </div>
        </header>

        <nav className="mt-6 flex flex-wrap gap-2">
          {TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                activeTab === tab
                  ? "bg-indigo-500 text-white shadow-lg shadow-indigo-500/30"
                  : "bg-slate-900 text-slate-300 hover:bg-slate-800/80"
              }`}
            >
              {tab}
            </button>
          ))}
        </nav>

        <div className="mt-8 grid gap-6 xl:grid-cols-[2.2fr_1fr]">
          <section className="space-y-6">
            <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-6 shadow-xl shadow-slate-900/40">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-sm uppercase tracking-wide text-slate-400">
                    {activeTeam.name} ({activeTeam.shortName})
                  </p>
                  <h2 className="text-2xl font-semibold text-white">Chasing {snapshot.target}</h2>
                </div>
                <div className="text-right">
                  <div className="text-4xl font-bold text-emerald-300">
                    {snapshot.runs}/{snapshot.wickets}
                  </div>
                  <div className="text-sm text-slate-400">
                    Overs {snapshot.oversString}/{snapshot.oversLimit}
                  </div>
                </div>
              </div>

              <div className="mt-6 overflow-hidden rounded-2xl border border-slate-800 bg-slate-950/80">
                <div className="relative aspect-[720/520] w-full overflow-hidden rounded-2xl">
                  <canvas
                    ref={canvasRef}
                    className="h-full w-full"
                    style={{ imageRendering: "pixelated" }}
                  />
                  {snapshot.isComplete && snapshot.resultText && (
                    <div className="absolute inset-0 flex items-center justify-center bg-slate-900/80 text-center text-lg font-semibold text-amber-200">
                      {snapshot.resultText}
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  onClick={controls.playPause}
                  className="rounded-full bg-indigo-500 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-indigo-500/30 transition hover:bg-indigo-400"
                >
                  {config.isRunning ? "Pause" : "Resume"}
                </button>
                <button
                  onClick={controls.stepBall}
                  className="rounded-full border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-semibold text-slate-200 transition hover:bg-slate-800"
                >
                  Step Ball
                </button>
                <button
                  onClick={controls.reset}
                  className="rounded-full border border-red-500/40 bg-red-500/10 px-4 py-2 text-sm font-semibold text-red-200 transition hover:bg-red-500/20"
                >
                  Reset Innings
                </button>
                <div className="flex items-center gap-3 rounded-full border border-slate-800 bg-slate-900 px-4 py-2 text-sm text-slate-300">
                  Speed
                  <input
                    type="range"
                    min={0.5}
                    max={3}
                    step={0.25}
                    value={speedSetting}
                    onChange={(event) => handleSpeedChange(parseFloat(event.target.value))}
                    className="w-32 accent-indigo-500"
                  />
                  <span className="text-indigo-200">{speedSetting.toFixed(2)}x</span>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2 text-sm">
                <span className="text-slate-400">Last 12 balls:</span>
                <div className="flex flex-wrap gap-1">
                  {overSequence.length === 0 ? (
                    <span className="text-slate-500">Waiting for first ball…</span>
                  ) : (
                    overSequence.map((entry, idx) => (
                      <span
                        key={`${entry}-${idx}`}
                        className={`inline-flex w-8 items-center justify-center rounded-md border px-2 py-1 text-xs font-semibold ${
                          entry === "W"
                            ? "border-red-500/40 bg-red-500/10 text-red-200"
                            : entry === "·"
                              ? "border-slate-800 bg-slate-900 text-slate-400"
                              : BOUNDARY_MARKERS.has(entry)
                                ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                                : "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                        }`}
                      >
                        {entry}
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>

            <section className="rounded-3xl border border-slate-800 bg-slate-900/60 p-6">
              <h3 className="text-lg font-semibold text-slate-100">Tab Highlights</h3>
              <p className="mt-1 text-sm text-slate-400">{TAB_DESCRIPTIONS[activeTab]}</p>
              <div className="mt-5">{renderTabContent()}</div>
            </section>
          </section>

          <aside className="space-y-5">
            <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-white">Scoreboard</h3>
                <span className="text-xs uppercase tracking-wide text-slate-400">Live chase</span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm text-slate-300">
                <ScoreStat label="Target" value={snapshot.target.toString()} />
                <ScoreStat label="Required" value={formatNumber(snapshot.requiredRate) ?? "–"} />
                <ScoreStat label="Run Rate" value={snapshot.runRate.toFixed(2)} />
                <ScoreStat label="Projected" value={snapshot.projectedScore.toString()} />
                <ScoreStat label="Runs Remaining" value={runsRemaining.toString()} />
                <ScoreStat label="Balls Remaining" value={ballsRemaining.toString()} />
              </div>
            </div>

            <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
              <h3 className="text-lg font-semibold text-white">Batting</h3>
              <div className="mt-3 space-y-3 text-sm">
                <BatterRow batter={snapshot.striker} badge="STR" highlight />
                <BatterRow batter={snapshot.nonStriker} badge="NON" />
              </div>
              <div className="mt-4 text-xs uppercase tracking-wide text-slate-400">
                Partnership: {snapshot.partnership.runs} ({snapshot.partnership.balls})
              </div>
            </div>

            <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
              <h3 className="text-lg font-semibold text-white">Current Bowler</h3>
              <div className="mt-3 flex items-center justify-between text-sm">
                <div>
                  <p className="font-semibold text-slate-100">{snapshot.currentBowler.name}</p>
                  <p className="text-slate-400">
                    Overs {formatOver(snapshot.currentBowler.balls)} • Economy {snapshot.currentBowler.economy.toFixed(2)}
                  </p>
                </div>
                <div className="text-right text-indigo-200">
                  <div className="text-xl font-semibold">
                    {snapshot.currentBowler.runsConceded}/{snapshot.currentBowler.wickets}
                  </div>
                  <p className="text-xs uppercase tracking-wide text-indigo-300">Spell</p>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
              <h3 className="text-lg font-semibold text-white">Commentary Log</h3>
              <ul className="mt-3 space-y-3 text-sm text-slate-300">
                {snapshot.commentary.map((line, idx) => (
                  <li key={`${line}-${idx}`} className="flex items-start gap-2">
                    <span className="mt-1 inline-flex h-1.5 w-1.5 flex-none rounded-full bg-emerald-400" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}

type InfoCardProps = {
  title: string;
  subtitle?: string;
  items: { label: string; value: string }[];
};

function InfoCard({ title, subtitle, items }: InfoCardProps) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
      <h3 className="text-base font-semibold text-slate-100">{title}</h3>
      {subtitle ? <p className="mt-1 text-xs text-slate-400">{subtitle}</p> : null}
      <ul className="mt-4 space-y-2 text-sm text-slate-300">
        {items.map((item) => (
          <li key={item.label} className="flex items-center justify-between">
            <span className="text-slate-400">{item.label}</span>
            <span className="font-semibold text-slate-100">{item.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

type RecordPanelProps = {
  title: string;
  data: Array<Record<string, string | number>>;
};

function RecordPanel({ title, data }: RecordPanelProps) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-5">
      <h3 className="text-lg font-semibold text-slate-100">{title}</h3>
      <ul className="mt-3 space-y-2 text-sm text-slate-300">
        {data.map((entry, index) => (
          <li key={`${title}-${index}`} className="rounded-lg border border-slate-800/60 bg-slate-900/60 p-3">
            {Object.entries(entry).map(([key, value]) => (
              <div key={key} className="flex justify-between text-xs text-slate-400">
                <span className="capitalize">{key.replace(/[A-Z]/g, (match) => ` ${match.toLowerCase()}`)}</span>
                <span className="font-semibold text-slate-200">{String(value)}</span>
              </div>
            ))}
          </li>
        ))}
      </ul>
    </div>
  );
}

type SettingsCardProps = {
  title: string;
  children: React.ReactNode;
};

function SettingsCard({ title, children }: SettingsCardProps) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-5">
      <h3 className="text-base font-semibold text-slate-100">{title}</h3>
      <div className="mt-3 text-sm text-slate-300">{children}</div>
    </div>
  );
}

type BatterRowProps = {
  batter: {
    name: string;
    runs: number;
    ballsFaced: number;
    fours: number;
    sixes: number;
    strikeRate: number;
    status: "not out" | "out";
    dismissal?: string;
  };
  badge: string;
  highlight?: boolean;
};

function BatterRow({ batter, badge, highlight }: BatterRowProps) {
  return (
    <div
      className={`flex items-center justify-between rounded-xl border px-4 py-3 ${
        highlight
          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-100"
          : "border-slate-800 bg-slate-900/60 text-slate-200"
      }`}
    >
      <div>
        <p className="text-sm font-semibold">
          {batter.name}{" "}
          <span className="rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-xs uppercase tracking-wide">
            {badge}
          </span>
        </p>
        <p className="text-xs text-slate-300">
          {batter.runs} ({batter.ballsFaced}) • 4s {batter.fours} • 6s {batter.sixes}
        </p>
        {batter.status === "out" && batter.dismissal ? (
          <p className="text-xs text-red-200">{batter.dismissal}</p>
        ) : (
          <p className="text-xs text-slate-400">SR {batter.strikeRate.toFixed(1)}</p>
        )}
      </div>
    </div>
  );
}

type ScoreStatProps = {
  label: string;
  value: string;
};

function ScoreStat({ label, value }: ScoreStatProps) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-1 text-lg font-semibold text-slate-100">{value}</p>
    </div>
  );
}

function formatNumber(value: number | null | undefined) {
  if (value === undefined || value === null || Number.isNaN(value)) {
    return null;
  }
  return value < 0 ? value.toFixed(2) : value.toFixed(2);
}

function formatDate(date: string) {
  const parsed = new Date(date);
  return parsed.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

const BOUNDARY_MARKERS = new Set(["4", "6"]);

function formatOver(balls: number) {
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}
