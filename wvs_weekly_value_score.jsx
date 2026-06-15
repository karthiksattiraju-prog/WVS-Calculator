import React, { useState, useEffect, useMemo } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import {
  Plus,
  Pencil,
  Trash2,
  RotateCcw,
  ChevronDown,
  Sparkles,
  X,
} from "lucide-react";

const STORAGE_KEY = "wvs-weekly-log";

const EXAMPLE = {
  label: "Milestone 1",
  manualTime: "56",
  employeesBefore: "1",
  automationTime: "1",
  employeesAfter: "1",
  futureScope: "6",
  initialBuildDays: "5",
  reworkDays: "4",
};

const EMPTY_FORM = {
  label: "",
  manualTime: "",
  employeesBefore: "",
  automationTime: "",
  employeesAfter: "",
  futureScope: "",
  initialBuildDays: "",
  reworkDays: "",
};

const num = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};

const fmt = (n) => {
  const rounded = Math.round(n * 100) / 100;
  return rounded.toLocaleString("en-US", { maximumFractionDigits: 2 });
};

const REWORK_MILESTONES = [0, 2, 4, 5, 10, 15];

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function statusFor(wvs, drag) {
  if (drag === 0) {
    return { key: "clean", label: "Clean build" };
  }
  if (wvs > 0) {
    return { key: "visible", label: "Rework visible" };
  }
  return { key: "dominated", label: "Rework dominated" };
}

export default function WVSDashboard() {
  const [weeks, setWeeks] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [refOpen, setRefOpen] = useState(false);
  const [saveFlash, setSaveFlash] = useState(false);

  // Load saved weeks on mount
  useEffect(() => {
    (async () => {
      try {
        const result = await window.storage.get(STORAGE_KEY);
        if (result && result.value) {
          const parsed = JSON.parse(result.value);
          if (Array.isArray(parsed)) setWeeks(parsed);
        }
      } catch (e) {
        // no saved data yet, that's fine
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  // Persist weeks whenever they change (after initial load)
  useEffect(() => {
    if (!loaded) return;
    (async () => {
      try {
        await window.storage.set(STORAGE_KEY, JSON.stringify(weeks));
      } catch (e) {
        // ignore storage errors
      }
    })();
  }, [weeks, loaded]);

  const setField = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
  };

  const calc = useMemo(() => {
    const mpt = num(form.manualTime);
    const eb = num(form.employeesBefore);
    const at = num(form.automationTime);
    const ea = num(form.employeesAfter);
    const fsm = num(form.futureScope);
    const ibd = num(form.initialBuildDays);
    const rd = num(form.reworkDays);

    const businessValue = mpt * eb - at * ea;
    const totalDevDays = ibd + rd;
    const reworkDrag = Math.pow(rd, 3);
    const potential = businessValue * fsm;
    const wvs = potential - reworkDrag;

    return {
      mpt,
      eb,
      at,
      ea,
      fsm,
      ibd,
      rd,
      businessValue,
      totalDevDays,
      reworkDrag,
      potential,
      wvs,
    };
  }, [form]);

  const status = statusFor(calc.wvs, calc.reworkDrag);

  const reworkScaleRows = useMemo(() => {
    const milestones = new Set(REWORK_MILESTONES);
    if (calc.rd > 0) milestones.add(Math.round(calc.rd * 100) / 100);
    return Array.from(milestones)
      .sort((a, b) => a - b)
      .map((r) => {
        const total = calc.ibd + r;
        const drag = Math.pow(r, 3);
        const score = calc.potential - drag;
        return {
          r,
          total,
          drag,
          score,
          isCurrent: Math.abs(r - calc.rd) < 1e-9,
        };
      });
  }, [calc.rd, calc.ibd, calc.potential]);

  const handleSave = () => {
    const label =
      form.label.trim() ||
      (editingId
        ? weeks.find((w) => w.id === editingId)?.label
        : `Week ${weeks.length + 1}`) ||
      `Week ${weeks.length + 1}`;

    const entry = {
      id: editingId || uid(),
      label,
      ...form,
      label,
      businessValue: calc.businessValue,
      potential: calc.potential,
      reworkDrag: calc.reworkDrag,
      wvs: calc.wvs,
      savedAt: new Date().toISOString(),
    };

    if (editingId) {
      setWeeks((ws) => ws.map((w) => (w.id === editingId ? entry : w)));
    } else {
      setWeeks((ws) => [...ws, entry]);
    }

    setSaveFlash(true);
    setTimeout(() => setSaveFlash(false), 1200);

    setEditingId(null);
    setForm((f) => ({ ...f, label: "" }));
  };

  const handleEdit = (week) => {
    setEditingId(week.id);
    setForm({
      label: week.label,
      manualTime: week.manualTime,
      employeesBefore: week.employeesBefore,
      automationTime: week.automationTime,
      employeesAfter: week.employeesAfter,
      futureScope: week.futureScope,
      initialBuildDays: week.initialBuildDays,
      reworkDays: week.reworkDays,
    });
  };

  const handleDelete = (id) => {
    setWeeks((ws) => ws.filter((w) => w.id !== id));
    if (editingId === id) {
      setEditingId(null);
      setForm(EMPTY_FORM);
    }
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
  };

  const handleLoadExample = () => {
    setEditingId(null);
    setForm(EXAMPLE);
  };

  const handleClearForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
  };

  const chartData = weeks.map((w) => ({
    label: w.label,
    wvs: Math.round(w.wvs * 100) / 100,
    potential: Math.round(w.potential * 100) / 100,
  }));

  return (
    <div className="wvs-app">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500;600&display=swap');

        .wvs-app {
          --bg: #0f1319;
          --surface: #171d27;
          --surface-2: #1f2733;
          --surface-3: #28323f;
          --border: rgba(255,255,255,0.08);
          --ink: #e8edf3;
          --muted: #8b96a5;
          --muted-2: #5e6878;
          --value: #ffb84d;
          --scope: #5fd6c4;
          --drag: #ff6b6b;

          background: var(--bg);
          color: var(--ink);
          font-family: 'Inter', sans-serif;
          min-height: 100vh;
          padding: 32px 20px 64px;
        }
        .wvs-app * { box-sizing: border-box; }
        .wvs-app input:focus { outline: none; }

        .wvs-shell { max-width: 1180px; margin: 0 auto; }

        /* Header */
        .wvs-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
          flex-wrap: wrap;
          gap: 16px;
          padding-bottom: 20px;
          border-bottom: 1px solid var(--border);
          margin-bottom: 18px;
        }
        .wvs-eyebrow {
          font-family: 'JetBrains Mono', monospace;
          font-size: 11px;
          letter-spacing: 0.2em;
          color: var(--scope);
          text-transform: uppercase;
          margin: 0 0 8px;
        }
        .wvs-title {
          font-family: 'Space Grotesk', sans-serif;
          font-size: 32px;
          font-weight: 700;
          margin: 0 0 6px;
          letter-spacing: -0.01em;
        }
        .wvs-tagline {
          font-family: 'JetBrains Mono', monospace;
          font-size: 12.5px;
          color: var(--muted);
          margin: 0;
        }
        .wvs-tagline b.v { color: var(--value); font-weight: 600; }
        .wvs-tagline b.s { color: var(--scope); font-weight: 600; }
        .wvs-tagline b.d { color: var(--drag); font-weight: 600; }

        .wvs-week-field { display: flex; flex-direction: column; gap: 6px; min-width: 220px; }
        .wvs-week-field span {
          font-size: 11px; text-transform: uppercase; letter-spacing: .14em;
          color: var(--muted-2); font-family: 'JetBrains Mono', monospace;
        }

        /* Inputs */
        .wvs-input {
          background: var(--surface-2);
          border: 1px solid var(--border);
          border-radius: 8px;
          color: var(--ink);
          font-family: 'JetBrains Mono', monospace;
          font-size: 14px;
          padding: 10px 12px;
          width: 100%;
          transition: border-color .15s, background .15s;
        }
        .wvs-input:focus { border-color: var(--scope); background: var(--surface-3); }
        .wvs-input::placeholder { color: var(--muted-2); }

        /* About panel */
        .wvs-about {
          margin-bottom: 18px;
        }
        .wvs-about-toggle {
          display: flex; align-items: center; gap: 8px;
          background: none; border: none; color: var(--muted);
          font-family: 'JetBrains Mono', monospace; font-size: 12.5px;
          cursor: pointer; padding: 6px 0; letter-spacing: .04em;
        }
        .wvs-about-toggle:hover { color: var(--ink); }
        .wvs-about-toggle svg { transition: transform .15s; }
        .wvs-about-toggle.open svg { transform: rotate(180deg); }
        .wvs-about-body {
          margin-top: 12px;
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 14px;
          padding: 20px 22px;
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 18px;
        }
        @media (max-width: 880px) { .wvs-about-body { grid-template-columns: 1fr; } }
        .wvs-about-card h4 {
          font-family: 'Space Grotesk', sans-serif; font-size: 14px; margin: 0 0 6px;
        }
        .wvs-about-card h4 .tag { font-family: 'JetBrains Mono', monospace; font-size: 11px; margin-right: 6px; }
        .wvs-about-card p { font-size: 13px; line-height: 1.5; color: var(--muted); margin: 0; }
        .tag.v { color: var(--value); } .tag.s { color: var(--scope); } .tag.d { color: var(--drag); }

        /* Main grid */
        .wvs-grid {
          display: grid;
          grid-template-columns: 1.6fr 1fr;
          gap: 18px;
          align-items: start;
        }
        @media (max-width: 880px) { .wvs-grid { grid-template-columns: 1fr; } }

        /* Step cards */
        .wvs-step {
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 14px;
          padding: 20px 22px;
          margin-bottom: 16px;
        }
        .wvs-step-head { display: flex; align-items: center; gap: 12px; margin-bottom: 2px; }
        .wvs-step-num {
          font-family: 'Space Grotesk', sans-serif; font-weight: 700; font-size: 13px;
          width: 28px; height: 28px; border-radius: 8px; flex-shrink: 0;
          display: flex; align-items: center; justify-content: center;
          background: var(--surface-3);
        }
        .wvs-step--value .wvs-step-num { color: var(--value); }
        .wvs-step--scope .wvs-step-num { color: var(--scope); }
        .wvs-step--drag .wvs-step-num { color: var(--drag); }
        .wvs-step-title { font-family: 'Space Grotesk', sans-serif; font-weight: 600; font-size: 16px; margin: 0; }
        .wvs-step-formula {
          font-family: 'JetBrains Mono', monospace; font-size: 12.5px; color: var(--muted);
          margin: 4px 0 16px 40px;
        }
        .wvs-field-grid {
          display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; margin-left: 40px;
        }
        .wvs-field label {
          display: block; font-size: 10.5px; color: var(--muted-2); margin-bottom: 6px;
          font-family: 'JetBrains Mono', monospace; text-transform: uppercase; letter-spacing: .08em;
        }
        .wvs-step-result {
          margin: 16px 0 0 40px; padding-top: 14px; border-top: 1px dashed var(--border);
          font-family: 'JetBrains Mono', monospace; font-size: 13px; color: var(--muted);
          display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 8px;
        }
        .wvs-step-result strong { font-size: 22px; font-family: 'Space Grotesk', sans-serif; color: var(--ink); }
        .wvs-step--value .wvs-step-result strong { color: var(--value); }
        .wvs-step--scope .wvs-step-result strong { color: var(--scope); }
        .wvs-step--drag .wvs-step-result strong { color: var(--drag); }

        /* Side column */
        .wvs-side { display: flex; flex-direction: column; gap: 16px; position: sticky; top: 20px; }
        @media (max-width: 880px) { .wvs-side { position: static; } }

        .wvs-ticker {
          background: linear-gradient(150deg, var(--surface-2), var(--surface));
          border: 1px solid var(--border); border-radius: 14px; padding: 20px 22px;
        }
        .wvs-ticker-label {
          font-family: 'JetBrains Mono', monospace; font-size: 11px; letter-spacing: .16em;
          text-transform: uppercase; color: var(--muted-2); margin: 0 0 12px;
        }
        .wvs-ticker-eq {
          font-family: 'JetBrains Mono', monospace; font-size: 18px; line-height: 1.7; word-break: break-word;
        }
        .wvs-ticker-eq .num-v { color: var(--value); font-weight: 600; }
        .wvs-ticker-eq .num-s { color: var(--scope); font-weight: 600; }
        .wvs-ticker-eq .num-d { color: var(--drag); font-weight: 600; }
        .wvs-ticker-eq .num-w { font-weight: 700; }
        .wvs-ticker-eq .num-w.positive { color: var(--scope); }
        .wvs-ticker-eq .num-w.negative { color: var(--drag); }
        .wvs-ticker-eq .op { color: var(--muted-2); padding: 0 2px; }

        .wvs-score-card {
          background: var(--surface); border: 1px solid var(--border); border-radius: 14px;
          padding: 26px 22px; text-align: center;
        }
        .wvs-score-eyebrow {
          font-family: 'JetBrains Mono', monospace; font-size: 11px; letter-spacing: .18em;
          text-transform: uppercase; color: var(--muted-2); margin: 0 0 10px;
        }
        .wvs-score-value { font-family: 'Space Grotesk', sans-serif; font-size: 56px; font-weight: 700; line-height: 1; margin: 0; }
        .wvs-score-value.positive { color: var(--scope); }
        .wvs-score-value.negative { color: var(--drag); }
        .wvs-score-status {
          display: inline-block; margin-top: 14px; padding: 6px 16px; border-radius: 100px;
          font-family: 'JetBrains Mono', monospace; font-size: 12px; letter-spacing: .05em;
        }
        .wvs-score-status.clean { background: rgba(95,214,196,0.12); color: var(--scope); }
        .wvs-score-status.visible { background: rgba(255,184,77,0.12); color: var(--value); }
        .wvs-score-status.dominated { background: rgba(255,107,107,0.12); color: var(--drag); }
        .wvs-score-meta {
          margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--border);
          font-family: 'JetBrains Mono', monospace; font-size: 12px; color: var(--muted);
          display: flex; justify-content: space-between;
        }
        .wvs-score-meta span:last-child { color: var(--ink); }

        .wvs-actions { display: flex; gap: 10px; }
        .wvs-btn {
          flex: 1; padding: 12px 14px; border-radius: 10px; border: 1px solid var(--border);
          background: var(--surface-2); color: var(--ink); font-family: 'Space Grotesk', sans-serif;
          font-weight: 600; font-size: 14px; cursor: pointer; transition: all .15s;
          display: flex; align-items: center; justify-content: center; gap: 8px;
        }
        .wvs-btn:hover { border-color: var(--scope); }
        .wvs-btn-primary { background: var(--scope); color: #0b1410; border-color: var(--scope); }
        .wvs-btn-primary:hover { background: #7ce0d2; }
        .wvs-btn-ghost { background: transparent; }
        .wvs-btn-secondary-row { display: flex; gap: 10px; }
        .wvs-btn-small {
          font-size: 12.5px; padding: 9px 12px; flex: 1;
          background: transparent; color: var(--muted); font-family: 'JetBrains Mono', monospace; font-weight: 500;
        }
        .wvs-btn-small:hover { color: var(--ink); }

        .wvs-flash {
          font-family: 'JetBrains Mono', monospace; font-size: 12px; color: var(--scope);
          text-align: center; margin: -4px 0 0;
          transition: opacity .3s;
        }

        /* Sections below grid */
        .wvs-section { margin-top: 28px; }
        .wvs-section-head { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 14px; flex-wrap: wrap; gap: 8px; }
        .wvs-section-title { font-family: 'Space Grotesk', sans-serif; font-size: 18px; font-weight: 600; margin: 0; }
        .wvs-section-sub { font-family: 'JetBrains Mono', monospace; font-size: 12px; color: var(--muted-2); margin: 0; }

        .wvs-card { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; overflow: hidden; }

        /* Table */
        .wvs-table-wrap { overflow-x: auto; }
        .wvs-table { width: 100%; border-collapse: collapse; font-size: 13px; min-width: 560px; }
        .wvs-table th {
          text-align: left; font-family: 'JetBrains Mono', monospace; font-size: 10.5px;
          text-transform: uppercase; letter-spacing: .08em; color: var(--muted-2);
          padding: 12px 16px; border-bottom: 1px solid var(--border);
        }
        .wvs-table td { padding: 12px 16px; border-bottom: 1px solid var(--border); font-family: 'JetBrains Mono', monospace; }
        .wvs-table tr:last-child td { border-bottom: none; }
        .wvs-table .num { text-align: right; }
        .wvs-table .wvs-cell.positive { color: var(--scope); font-weight: 600; }
        .wvs-table .wvs-cell.negative { color: var(--drag); font-weight: 600; }
        .wvs-table tr.current-row td { background: rgba(95,214,196,0.06); }
        .wvs-row-actions { display: flex; gap: 6px; justify-content: flex-end; }
        .wvs-icon-btn {
          background: transparent; border: 1px solid var(--border); border-radius: 8px;
          padding: 6px; color: var(--muted); cursor: pointer; display: flex;
        }
        .wvs-icon-btn:hover { color: var(--ink); border-color: var(--scope); }

        .wvs-empty {
          padding: 44px 20px; text-align: center; color: var(--muted);
          font-family: 'JetBrains Mono', monospace; font-size: 13px; line-height: 1.6;
        }

        /* Chart */
        .wvs-chart-card { padding: 18px 18px 6px; }
        .wvs-legend { display: flex; gap: 18px; padding: 0 8px 12px; font-family: 'JetBrains Mono', monospace; font-size: 11.5px; color: var(--muted); flex-wrap: wrap; }
        .wvs-legend-dot { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 6px; vertical-align: middle; }

        /* Reference table */
        .wvs-reference-intro {
          padding: 16px 16px 0; font-size: 13px; color: var(--muted); line-height: 1.6;
        }
        .wvs-reference-intro b { color: var(--ink); font-family: 'JetBrains Mono', monospace; }

        /* Footer note */
        .wvs-footnote {
          max-width: 1180px; margin: 28px auto 0; font-family: 'JetBrains Mono', monospace;
          font-size: 11.5px; color: var(--muted-2); text-align: center; line-height: 1.7;
        }
      `}</style>

      <div className="wvs-shell">
        <header className="wvs-header">
          <div>
            <p className="wvs-eyebrow">Weekly Value Score</p>
            <h1 className="wvs-title">WVS Calculator</h1>
            <p className="wvs-tagline">
              <b className="v">Business Value</b> × <b className="s">Future Scope</b> −{" "}
              <b className="d">Rework Drag³</b> = WVS
            </p>
          </div>
          <label className="wvs-week-field">
            <span>Week label</span>
            <input
              className="wvs-input"
              type="text"
              placeholder={editingId ? "Editing existing week..." : `Week ${weeks.length + 1}`}
              value={form.label}
              onChange={setField("label")}
            />
          </label>
        </header>

        <div className="wvs-about">
          <button
            className={`wvs-about-toggle ${aboutOpen ? "open" : ""}`}
            onClick={() => setAboutOpen((o) => !o)}
          >
            <ChevronDown size={14} />
            {aboutOpen ? "Hide" : "How does this score work?"}
          </button>
          {aboutOpen && (
            <div className="wvs-about-body">
              <div className="wvs-about-card">
                <h4><span className="tag v">01</span>How much time did you save?</h4>
                <p>
                  Business Value is the hours saved by automating a manual process:
                  (Manual Process Time × Employees Before) − (Automation Time × Employees After).
                </p>
              </div>
              <div className="wvs-about-card">
                <h4><span className="tag s">02</span>How far does it reach?</h4>
                <p>
                  Future Scope Multiplier is how many other projects can use what you built
                  without anyone having to rebuild it. If only your project uses it, this is 1.
                </p>
              </div>
              <div className="wvs-about-card">
                <h4><span className="tag d">03</span>How cleanly was it built?</h4>
                <p>
                  Rework Drag³ is the penalty for time spent redoing work — it's the cube of
                  rework days, so it gets much worse the more rework piles up.
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="wvs-grid">
          {/* LEFT: input steps */}
          <div>
            <div className="wvs-step wvs-step--value">
              <div className="wvs-step-head">
                <div className="wvs-step-num">01</div>
                <h3 className="wvs-step-title">Business Value</h3>
              </div>
              <p className="wvs-step-formula">
                (Manual Process Time × Employees Before) − (Automation Time × Employees After)
              </p>
              <div className="wvs-field-grid">
                <div className="wvs-field">
                  <label>Manual process time (hrs)</label>
                  <input className="wvs-input" type="number" step="any" placeholder="56"
                    value={form.manualTime} onChange={setField("manualTime")} />
                </div>
                <div className="wvs-field">
                  <label>Employees before</label>
                  <input className="wvs-input" type="number" step="any" placeholder="1"
                    value={form.employeesBefore} onChange={setField("employeesBefore")} />
                </div>
                <div className="wvs-field">
                  <label>Automation time (hrs)</label>
                  <input className="wvs-input" type="number" step="any" placeholder="1"
                    value={form.automationTime} onChange={setField("automationTime")} />
                </div>
                <div className="wvs-field">
                  <label>Employees after</label>
                  <input className="wvs-input" type="number" step="any" placeholder="1"
                    value={form.employeesAfter} onChange={setField("employeesAfter")} />
                </div>
              </div>
              <div className="wvs-step-result">
                <span>Business Value = ({fmt(calc.mpt)} × {fmt(calc.eb)}) − ({fmt(calc.at)} × {fmt(calc.ea)})</span>
                <strong>{fmt(calc.businessValue)} hrs</strong>
              </div>
            </div>

            <div className="wvs-step wvs-step--scope">
              <div className="wvs-step-head">
                <div className="wvs-step-num">02</div>
                <h3 className="wvs-step-title">Future Scope Multiplier</h3>
              </div>
              <p className="wvs-step-formula">
                No. of projects that will benefit without any rebuild work
              </p>
              <div className="wvs-field-grid">
                <div className="wvs-field">
                  <label>Projects benefiting (incl. this one)</label>
                  <input className="wvs-input" type="number" step="any" placeholder="6"
                    value={form.futureScope} onChange={setField("futureScope")} />
                </div>
              </div>
              <div className="wvs-step-result">
                <span>If only this project uses it, the multiplier is 1</span>
                <strong>× {fmt(calc.fsm)}</strong>
              </div>
            </div>

            <div className="wvs-step wvs-step--drag">
              <div className="wvs-step-head">
                <div className="wvs-step-num">03</div>
                <h3 className="wvs-step-title">Rework Drag³</h3>
              </div>
              <p className="wvs-step-formula">
                (Total Dev Days − Initial Build Days)³ — which is just (Rework Days)³
              </p>
              <div className="wvs-field-grid">
                <div className="wvs-field">
                  <label>Initial build days</label>
                  <input className="wvs-input" type="number" step="any" min="0" placeholder="5"
                    value={form.initialBuildDays} onChange={setField("initialBuildDays")} />
                </div>
                <div className="wvs-field">
                  <label>Rework days (this week)</label>
                  <input className="wvs-input" type="number" step="any" min="0" placeholder="4"
                    value={form.reworkDays} onChange={setField("reworkDays")} />
                </div>
              </div>
              <div className="wvs-step-result">
                <span>Total dev days = {fmt(calc.totalDevDays)} &nbsp;·&nbsp; Drag = {fmt(calc.rd)}³</span>
                <strong>− {fmt(calc.reworkDrag)}</strong>
              </div>
            </div>
          </div>

          {/* RIGHT: live result */}
          <div className="wvs-side">
            <div className="wvs-ticker">
              <p className="wvs-ticker-label">Final calculation</p>
              <div className="wvs-ticker-eq">
                <span className="num-v">{fmt(calc.businessValue)}</span>
                <span className="op">×</span>
                <span className="num-s">{fmt(calc.fsm)}</span>
                <span className="op">−</span>
                <span className="num-d">{fmt(calc.rd)}³</span>
                <span className="op">=</span>
                <span className={`num-w ${calc.wvs >= 0 ? "positive" : "negative"}`}>{fmt(calc.wvs)}</span>
              </div>
            </div>

            <div className="wvs-score-card">
              <p className="wvs-score-eyebrow">Weekly Value Score</p>
              <p className={`wvs-score-value ${calc.wvs >= 0 ? "positive" : "negative"}`}>
                {fmt(calc.wvs)}
              </p>
              <span className={`wvs-score-status ${status.key}`}>{status.label}</span>
              <div className="wvs-score-meta">
                <span>Potential (before drag)</span>
                <span>{fmt(calc.potential)}</span>
              </div>
              <div className="wvs-score-meta">
                <span>Rework drag</span>
                <span>− {fmt(calc.reworkDrag)}</span>
              </div>
            </div>

            <div className="wvs-actions">
              <button className="wvs-btn wvs-btn-primary" onClick={handleSave}>
                {editingId ? <Pencil size={16} /> : <Plus size={16} />}
                {editingId ? "Update week" : "Save this week"}
              </button>
            </div>
            <div className="wvs-btn-secondary-row">
              {editingId ? (
                <button className="wvs-btn wvs-btn-small" onClick={handleCancelEdit}>
                  <X size={14} /> Cancel edit
                </button>
              ) : (
                <button className="wvs-btn wvs-btn-small" onClick={handleClearForm}>
                  <RotateCcw size={14} /> Clear form
                </button>
              )}
              <button className="wvs-btn wvs-btn-small" onClick={handleLoadExample}>
                <Sparkles size={14} /> Load runbook example
              </button>
            </div>
            <p className="wvs-flash" style={{ opacity: saveFlash ? 1 : 0 }}>
              {editingId ? "" : "Saved to your weekly log ✓"}
            </p>
          </div>
        </div>

        {/* Weekly log */}
        <section className="wvs-section">
          <div className="wvs-section-head">
            <h2 className="wvs-section-title">Weekly log</h2>
            <p className="wvs-section-sub">
              {weeks.length} {weeks.length === 1 ? "week" : "weeks"} saved · stored on this device
            </p>
          </div>
          <div className="wvs-card">
            {weeks.length === 0 ? (
              <div className="wvs-empty">
                No weeks logged yet.<br />
                Fill in the calculator above and click "Save this week" to start your trend.
              </div>
            ) : (
              <div className="wvs-table-wrap">
                <table className="wvs-table">
                  <thead>
                    <tr>
                      <th>Week</th>
                      <th className="num">Business value</th>
                      <th className="num">Scope ×</th>
                      <th className="num">Rework drag³</th>
                      <th className="num">WVS</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {weeks.map((w) => (
                      <tr key={w.id}>
                        <td>{w.label}</td>
                        <td className="num">{fmt(w.businessValue)}</td>
                        <td className="num">× {fmt(num(w.futureScope))}</td>
                        <td className="num">− {fmt(w.reworkDrag)}</td>
                        <td className={`num wvs-cell ${w.wvs >= 0 ? "positive" : "negative"}`}>
                          {fmt(w.wvs)}
                        </td>
                        <td>
                          <div className="wvs-row-actions">
                            <button className="wvs-icon-btn" onClick={() => handleEdit(w)} title="Edit">
                              <Pencil size={14} />
                            </button>
                            <button className="wvs-icon-btn" onClick={() => handleDelete(w.id)} title="Delete">
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {/* Trend chart */}
        {weeks.length > 0 && (
          <section className="wvs-section">
            <div className="wvs-section-head">
              <h2 className="wvs-section-title">Trend</h2>
              <p className="wvs-section-sub">WVS vs. potential score, per logged week</p>
            </div>
            <div className="wvs-card wvs-chart-card">
              <div className="wvs-legend">
                <span><span className="wvs-legend-dot" style={{ background: "#5fd6c4" }} />WVS (actual)</span>
                <span><span className="wvs-legend-dot" style={{ background: "#5e6878" }} />Potential (before drag)</span>
                <span><span className="wvs-legend-dot" style={{ background: "#ff6b6b" }} />Zero line</span>
              </div>
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#8b96a5", fontSize: 11, fontFamily: "JetBrains Mono, monospace" }}
                    axisLine={{ stroke: "rgba(255,255,255,0.08)" }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "#8b96a5", fontSize: 11, fontFamily: "JetBrains Mono, monospace" }}
                    axisLine={{ stroke: "rgba(255,255,255,0.08)" }}
                    tickLine={false}
                  />
                  <ReferenceLine y={0} stroke="#ff6b6b" strokeDasharray="3 3" />
                  <Tooltip
                    contentStyle={{
                      background: "#1f2733",
                      border: "1px solid rgba(255,255,255,0.08)",
                      borderRadius: 8,
                      fontFamily: "JetBrains Mono, monospace",
                      fontSize: 12,
                    }}
                    labelStyle={{ color: "#e8edf3" }}
                  />
                  <Line type="monotone" dataKey="potential" stroke="#5e6878" strokeWidth={1.5} strokeDasharray="4 4" dot={false} />
                  <Line type="monotone" dataKey="wvs" stroke="#5fd6c4" strokeWidth={2.5} dot={{ r: 4, fill: "#5fd6c4" }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>
        )}

        {/* Reference: how rework drag scales */}
        <section className="wvs-section">
          <div className="wvs-section-head">
            <h2 className="wvs-section-title">How rework drag scales</h2>
            <p className="wvs-section-sub">Based on this week's numbers above</p>
          </div>
          <div className="wvs-card">
            <p className="wvs-reference-intro">
              With a potential score of <b>{fmt(calc.potential)}</b> (Business Value × Future Scope)
              and an initial build of <b>{fmt(calc.ibd)}</b> days, here's how each extra day of
              rework changes the score. The row marked "this week" matches what you entered above.
            </p>
            <div className="wvs-table-wrap">
              <table className="wvs-table">
                <thead>
                  <tr>
                    <th>Rework days</th>
                    <th className="num">Total dev days</th>
                    <th className="num">Drag (rework³)</th>
                    <th className="num">WVS</th>
                  </tr>
                </thead>
                <tbody>
                  {reworkScaleRows.map((row) => (
                    <tr key={row.r} className={row.isCurrent ? "current-row" : ""}>
                      <td>
                        {fmt(row.r)} {row.r === 0 ? "(clean build)" : ""}
                        {row.isCurrent ? " ← this week" : ""}
                      </td>
                      <td className="num">{fmt(row.total)}</td>
                      <td className="num">{fmt(row.drag)}</td>
                      <td className={`num wvs-cell ${row.score >= 0 ? "positive" : "negative"}`}>
                        {fmt(row.score)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <p className="wvs-footnote">
          Higher score = more value delivered cleanly · Lower score = rework is eating into output ·
          Negative = rework dominated the week
        </p>
      </div>
    </div>
  );
}
