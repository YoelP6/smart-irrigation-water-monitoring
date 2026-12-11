"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

type SensorData = {
  distanceCm: number | null;
  flowLpm: number | null;
  totalLiters: number | null;
  hcsr04Status: number | null;
  flowPulseEver: number | null;
  receivedAt: string;
};
type ApiResponse = { ok: boolean; data?: SensorData; error?: string };
type Sample = { time: number; level: number | null; flow: number | null };

const POLL_MS = 5000;
const defaults = { referenceHeight: 100, targetLevel: 20, targetFlow: 1, targetVolume: 100 };

function fmt(value: number | null | undefined, digits = 1) {
  return value === null || value === undefined || !Number.isFinite(value)
    ? "—"
    : value.toLocaleString("id-ID", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
function readNum(value: string, fallback: number) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}
function timeLabel(date: number) {
  return new Date(date).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}
function Icon({ name, size = 21 }: { name: string; size?: number }) {
  const common = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true as const };
  if (name === "water") return <svg {...common}><path d="M12 2.5S5 10 5 14.5a7 7 0 0 0 14 0C19 10 12 2.5 12 2.5Z"/><path d="M9 15.5c.3 1.5 1.3 2.4 2.8 2.7"/></svg>;
  if (name === "gauge") return <svg {...common}><path d="M4.5 18a8 8 0 1 1 15 0"/><path d="m12 14 4-4"/><path d="M7 18h10"/></svg>;
  if (name === "drop") return <svg {...common}><path d="M12 2.5S5 10 5 14.5a7 7 0 0 0 14 0C19 10 12 2.5 12 2.5Z"/><path d="M8.5 15.5a3.5 3.5 0 0 0 3.5 3"/></svg>;
  if (name === "pulse") return <svg {...common}><path d="M2.5 12h4l2.5-7 4.5 14 2.5-7h5.5"/></svg>;
  if (name === "settings") return <svg {...common}><circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.2.9-1.2 2.1-1.4-.5a8 8 0 0 1-1.5.9l-.2 1.5h-2.4l-.3-1.5a8 8 0 0 1-1.7-.9l-1.3.5-1.2-2.1 1.2-.9a7 7 0 0 1 0-1.9l-1.2-.9 1.2-2.1 1.4.5a8 8 0 0 1 1.5-.9l.2-1.5h2.4l.3 1.5a8 8 0 0 1 1.7.9l1.3-.5 1.2 2.1-1.2.9a7 7 0 0 1 0 1.9Z" transform="translate(-1 -1)"/></svg>;
  if (name === "refresh") return <svg {...common}><path d="M20 7v5h-5"/><path d="M4 17v-5h5"/><path d="M5.6 9a7 7 0 0 1 11.6-2L20 12M4 12l2.8 5a7 7 0 0 0 11.6-2"/></svg>;
  if (name === "check") return <svg {...common}><path d="m5 12 4 4L19 6"/></svg>;
  if (name === "alert") return <svg {...common}><path d="m10.3 3.7-8 14A1.6 1.6 0 0 0 3.7 20h16.6a1.6 1.6 0 0 0 1.4-2.3l-8-14a1.9 1.9 0 0 0-3.4 0Z"/><path d="M12 9v4m0 3h.01"/></svg>;
  if (name === "chart") return <svg {...common}><path d="M3 3v18h18"/><path d="m7 14 4-4 3 3 6-7"/></svg>;
  if (name === "bulb") return <svg {...common}><path d="M9 18h6m-5 3h4m-2-19a7 7 0 0 0-4 12.7c.6.4 1 1.2 1 2.3h6c0-1.1.4-1.9 1-2.3A7 7 0 0 0 12 2Z"/></svg>;
  return <svg {...common}><circle cx="12" cy="12" r="9"/></svg>;
}

function StatusPill({ good, children }: { good: boolean; children: ReactNode }) {
  return <span className={`status-pill ${good ? "good" : "waiting"}`}><span className="status-dot" />{children}</span>;
}

function MetricCard({ title, value, unit, note, icon, tone, footer }: {
  title: string; value: string; unit: string; note: string; icon: string; tone: string; footer?: ReactNode;
}) {
  return <section className={`metric-card tone-${tone}`}>
    <div className="metric-top"><span className="metric-icon"><Icon name={icon} size={22}/></span><span className="metric-label">{title}</span></div>
    <div className="metric-value">{value}<span>{unit}</span></div>
    <div className="metric-note">{note}</div>
    {footer && <div className="metric-footer">{footer}</div>}
  </section>;
}

function Sparkline({ values, color, label }: { values: number[]; color: string; label: string }) {
  const width = 600;
  const height = 100;
  const clean = values.filter((v) => Number.isFinite(v));
  if (clean.length < 2) return <div className="chart-empty">Grafik akan terbentuk setelah data sensor masuk.</div>;
  const min = Math.min(...clean);
  const max = Math.max(...clean);
  const spread = Math.max(max - min, 0.1);
  const points = clean.map((v, i) => {
    const x = (i / Math.max(clean.length - 1, 1)) * width;
    const y = height - 8 - ((v - min) / spread) * (height - 20);
    return `${x},${y}`;
  }).join(" ");
  return <svg className="sparkline" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
    <line x1="0" y1="92" x2={width} y2="92" className="chart-baseline" />
    <polyline points={points} fill="none" stroke={color} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}

export default function Dashboard() {
  const [data, setData] = useState<SensorData | null>(null);
  const [error, setError] = useState("");
  const [fetching, setFetching] = useState(true);
  const [history, setHistory] = useState<Sample[]>([]);
  const [lastFetch, setLastFetch] = useState<number | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [referenceHeight, setReferenceHeight] = useState(defaults.referenceHeight);
  const [targetLevel, setTargetLevel] = useState(defaults.targetLevel);
  const [targetFlow, setTargetFlow] = useState(defaults.targetFlow);
  const [targetVolume, setTargetVolume] = useState(defaults.targetVolume);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("irrigation-dashboard-settings");
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<typeof defaults>;
        if (parsed.referenceHeight) setReferenceHeight(parsed.referenceHeight);
        if (parsed.targetLevel) setTargetLevel(parsed.targetLevel);
        if (parsed.targetFlow) setTargetFlow(parsed.targetFlow);
        if (parsed.targetVolume) setTargetVolume(parsed.targetVolume);
      }
    } catch { /* gunakan nilai awal jika penyimpanan tidak tersedia */ }
    const handler = (event: Event) => {
      const promptEvent = event as BeforeInstallPromptEvent;
      promptEvent.preventDefault();
      setInstallPrompt(promptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    window.addEventListener("appinstalled", () => setInstalled(true));
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const refresh = useCallback(async () => {
    setFetching(true);
    try {
      const response = await fetch("/api/sensors", { cache: "no-store" });
      const result = await response.json() as ApiResponse;
      if (!response.ok || !result.ok || !result.data) throw new Error(result.error || "Gagal mengambil data sensor.");
      setData(result.data);
      setError("");
      const now = Date.now();
      setLastFetch(now);
      const calculatedLevel = result.data.hcsr04Status !== 1 || result.data.distanceCm === null
        ? null
        : Math.max(0, referenceHeight - result.data.distanceCm);
      setHistory((previous) => [...previous, { time: now, level: calculatedLevel, flow: result.data!.flowLpm }].slice(-36));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan saat mengambil data.");
    } finally {
      setFetching(false);
    }
  }, [referenceHeight]);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, POLL_MS);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const levelCm = data?.hcsr04Status !== 1 || data.distanceCm === null || data.distanceCm === undefined
    ? null
    : Math.max(0, referenceHeight - data.distanceCm);
  const distanceDisplay = data?.hcsr04Status === 1 ? data.distanceCm : null;
  const hcsrOk = data?.hcsr04Status === 1;
  const flowPulseSeen = data?.flowPulseEver === 1;
  const levelProgress = levelCm === null ? 0 : Math.min(100, (levelCm / Math.max(targetLevel, 0.1)) * 100);
  const volumeProgress = data?.totalLiters === null || data?.totalLiters === undefined
    ? 0
    : Math.min(100, (data.totalLiters / Math.max(targetVolume, 0.1)) * 100);
  const flowProgress = data?.flowLpm === null || data?.flowLpm === undefined
    ? 0
    : Math.min(100, (data.flowLpm / Math.max(targetFlow, 0.1)) * 100);
  const levelStatus = levelCm === null ? "Belum ada data" : levelCm >= targetLevel ? "Mencapai target" : "Di bawah target";
  const flowStatus = data?.flowLpm === null || data?.flowLpm === undefined
    ? "Belum ada data"
    : data.flowLpm >= targetFlow ? "Debit mencapai target" : data.flowLpm > 0 ? "Debit di bawah target" : "Tidak ada aliran terukur";
  const knowledge = useMemo(() => {
    if (!data || levelCm === null) return "Belum cukup data pembacaan HC-SR04 yang valid untuk menilai ketinggian air.";
    if (levelCm < targetLevel) return `Ketinggian air ${fmt(levelCm, 1)} cm berada di bawah target ${fmt(targetLevel, 1)} cm.`;
    return `Ketinggian air ${fmt(levelCm, 1)} cm telah mencapai atau melampaui target ${fmt(targetLevel, 1)} cm.`;
  }, [data, levelCm, targetLevel]);
  const recommendation = useMemo(() => {
    if (!data || levelCm === null) return "Periksa posisi sensor, sambungan HC-SR04, koneksi ESP32, dan pembaruan data Blynk sebelum mengambil keputusan irigasi.";
    if (levelCm < targetLevel && (data.flowLpm ?? 0) === 0) return "Ketinggian air di bawah target dan belum ada aliran terukur. Periksa saluran masuk, pompa, atau pintu irigasi.";
    if (levelCm < targetLevel && (data.flowLpm ?? 0) > 0) return "Air sedang mengalir, tetapi ketinggian belum mencapai target. Pantau perubahan level secara berkala.";
    if (levelCm >= targetLevel && (data.flowLpm ?? 0) > targetFlow) return "Ketinggian telah mencapai target dan debit masih tinggi. Pantau agar pengairan tidak berlebihan.";
    if (levelCm >= targetLevel) return "Ketinggian air telah mencapai target. Pertahankan pemantauan dan sesuaikan aliran sesuai kebutuhan lahan.";
    return "Pantau data ketinggian dan debit secara berkala untuk menentukan tindakan irigasi.";
  }, [data, levelCm, targetLevel, targetFlow]);

  function saveSettings() {
    const settings = { referenceHeight, targetLevel, targetFlow, targetVolume };
    localStorage.setItem("irrigation-dashboard-settings", JSON.stringify(settings));
    setSettingsOpen(false);
    setHistory([]);
    refresh();
  }

  async function installApp() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }

  return <main className="app-shell">
    <header className="topbar">
      <div className="brand-wrap">
        <div className="brand-mark"><Icon name="water" size={25}/></div>
        <div><div className="brand-name">SMART <span>IRRIGATION</span></div><div className="brand-subtitle">WATER MONITORING SYSTEM</div></div>
      </div>
      <div className="top-actions">
        <div className="connection-indicator"><span className={`connection-dot ${error ? "offline" : data ? "online" : "pending"}`} />{error ? "Blynk terputus" : data ? "Terhubung ke Blynk" : "Menghubungkan"}</div>
        <button className="icon-button" onClick={() => setSettingsOpen(true)} aria-label="Pengaturan" title="Pengaturan"><Icon name="settings"/></button>
        <button className="refresh-button" onClick={refresh} disabled={fetching}><Icon name="refresh" size={17}/><span>{fetching ? "Memuat" : "Refresh"}</span></button>
      </div>
    </header>

    <section className="hero-row">
      <div><div className="eyebrow">DASHBOARD MONITORING IoT</div><h1>Pengelolaan Air <span>Irigasi</span></h1><p>Pemantauan ketinggian air dan debit air untuk mendukung budidaya tanaman padi.</p></div>
      <div className="hero-meta"><span className="live-indicator"><span/> LIVE MONITORING</span><span className="last-updated">Pembaruan: {lastFetch ? timeLabel(lastFetch) : "menunggu data"}</span></div>
    </section>

    {error && <div className="error-banner"><Icon name="alert"/><div><strong>Data Blynk belum dapat diambil</strong><span>{error}</span></div><button onClick={refresh}>Coba lagi</button></div>}

    <section className="section-block">
      <div className="section-heading"><div><span className="section-kicker">REAL-TIME DATA</span><h2>Ringkasan Sensor</h2></div><span className="auto-refresh">Otomatis setiap 5 detik</span></div>
      <div className="metrics-grid">
        <MetricCard title="Ketinggian Air" value={fmt(levelCm, 1)} unit="cm" note={`HC-SR04 · Jarak terukur ${fmt(distanceDisplay, 1)} cm`} icon="water" tone="blue" footer={<span className="mini-tag">{levelStatus}</span>}/>
        <MetricCard title="Debit Air" value={fmt(data?.flowLpm, 2)} unit="L/min" note="YF-S401 · Laju aliran air" icon="gauge" tone="teal" footer={<span className="mini-tag">{flowStatus}</span>}/>
        <MetricCard title="Total Volume Air" value={fmt(data?.totalLiters, 3)} unit="L" note="Akumulasi volume dari pulsa YF-S401" icon="drop" tone="violet" footer={<span className="mini-tag">Target {fmt(targetVolume, 0)} L</span>}/>
      </div>
    </section>

    <section className="two-column section-block">
      <div className="panel sensor-panel">
        <div className="panel-heading"><div><span className="section-kicker">HARDWARE STATUS</span><h2>Status Perangkat</h2></div><Icon name="pulse"/></div>
        <div className="sensor-status-row"><div className="sensor-symbol blue-symbol"><Icon name="water" size={22}/></div><div className="sensor-info"><strong>HC-SR04</strong><span>Sensor jarak / permukaan air</span></div><StatusPill good={!!hcsrOk}>{!data ? "Menunggu data" : hcsrOk ? "Pembacaan valid" : "Tidak terbaca"}</StatusPill></div>
        <div className="sensor-status-row"><div className="sensor-symbol teal-symbol"><Icon name="gauge" size={22}/></div><div className="sensor-info"><strong>YF-S401</strong><span>Sensor pulsa aliran air</span></div><StatusPill good={!!flowPulseSeen}>{!data ? "Menunggu data" : flowPulseSeen ? "Pulsa pernah diterima" : "Menunggu pulsa"}</StatusPill></div>
        <p className="sensor-footnote">Catatan: YF-S401 tidak mengirim sinyal identifikasi saat air berhenti. Status di atas menunjukkan apakah pulsa pernah diterima sejak ESP32 dinyalakan, bukan konfirmasi koneksi fisik sensor.</p>
      </div>
      <div className="panel calibration-panel">
        <div className="panel-heading"><div><span className="section-kicker">MEASUREMENT BASIS</span><h2>Kalibrasi Ketinggian</h2></div><span className="calibration-badge">HC-SR04</span></div>
        <div className="calibration-equation"><div><span>Tinggi acuan</span><strong>{fmt(referenceHeight, 1)} <small>cm</small></strong></div><b>−</b><div><span>Jarak sensor</span><strong>{fmt(distanceDisplay, 1)} <small>cm</small></strong></div><b>=</b><div className="equation-result"><span>Ketinggian air</span><strong>{fmt(levelCm, 1)} <small>cm</small></strong></div></div>
        <button className="text-button" onClick={() => setSettingsOpen(true)}>Atur tinggi acuan dan target <span>→</span></button>
        <p className="sensor-footnote">Masukkan jarak vertikal dari muka sensor ke titik dasar pengukuran. Jangan memakai angka contoh tanpa mengukur prototipe.</p>
      </div>
    </section>

    <section className="section-block">
      <div className="section-heading"><div><span className="section-kicker">PERFORMANCE INDICATORS</span><h2>Key Performance Indicators (KPI)</h2></div><span className="auto-refresh">Target dapat diubah di Pengaturan</span></div>
      <div className="kpi-grid">
        <div className="panel kpi-card"><div className="kpi-heading"><span>Ketinggian terhadap target</span><span className="kpi-icon blue-icon"><Icon name="water" size={18}/></span></div><div className="kpi-main">{fmt(levelCm, 1)} <small>/ {fmt(targetLevel, 1)} cm</small></div><div className="progress-track"><div className="progress-fill blue-fill" style={{ width: `${levelProgress}%` }}/></div><div className="kpi-foot"><span>{levelStatus}</span><strong>{levelCm === null ? "—" : `${fmt(levelProgress, 0)}%`}</strong></div></div>
        <div className="panel kpi-card"><div className="kpi-heading"><span>Pencapaian debit</span><span className="kpi-icon teal-icon"><Icon name="gauge" size={18}/></span></div><div className="kpi-main">{fmt(data?.flowLpm, 2)} <small>/ {fmt(targetFlow, 2)} L/min</small></div><div className="progress-track"><div className="progress-fill teal-fill" style={{ width: `${flowProgress}%` }}/></div><div className="kpi-foot"><span>{flowStatus}</span><strong>{data?.flowLpm === null || data?.flowLpm === undefined ? "—" : `${fmt(flowProgress, 0)}%`}</strong></div></div>
        <div className="panel kpi-card"><div className="kpi-heading"><span>Pencapaian volume</span><span className="kpi-icon violet-icon"><Icon name="drop" size={18}/></span></div><div className="kpi-main">{fmt(data?.totalLiters, 2)} <small>/ {fmt(targetVolume, 1)} L</small></div><div className="progress-track"><div className="progress-fill violet-fill" style={{ width: `${volumeProgress}%` }}/></div><div className="kpi-foot"><span>{volumeProgress >= 100 ? "Target volume tercapai" : "Menuju target volume"}</span><strong>{data?.totalLiters === null || data?.totalLiters === undefined ? "—" : `${fmt(volumeProgress, 0)}%`}</strong></div></div>
      </div>
      <p className="small-disclaimer">KPI adalah indikator pemantauan berdasarkan target yang Anda masukkan, bukan standar agronomi universal. Sesuaikan target dengan kondisi lahan, fase pertumbuhan padi, dan rancangan pengujian.</p>
    </section>

    <section className="section-block">
      <div className="section-heading"><div><span className="section-kicker">TREND ANALYSIS</span><h2>Grafik Perubahan Sensor</h2></div><span className="auto-refresh">Maks. 36 titik terakhir</span></div>
      <div className="charts-grid">
        <div className="panel chart-panel"><div className="chart-title"><div><strong>Ketinggian Air</strong><span>cm · HC-SR04</span></div><span className="chart-current blue-text">{fmt(levelCm, 1)} cm</span></div><Sparkline values={history.map((p) => p.level ?? Number.NaN)} color="#29a9e8" label="Grafik tren ketinggian air"/><div className="chart-axis"><span>Data awal</span><span>Terbaru</span></div></div>
        <div className="panel chart-panel"><div className="chart-title"><div><strong>Debit Air</strong><span>L/min · YF-S401</span></div><span className="chart-current teal-text">{fmt(data?.flowLpm, 2)} L/min</span></div><Sparkline values={history.map((p) => p.flow ?? Number.NaN)} color="#13b89b" label="Grafik tren debit air"/><div className="chart-axis"><span>Data awal</span><span>Terbaru</span></div></div>
      </div>
    </section>

    <section className="section-block dikw-section">
      <div className="section-heading"><div><span className="section-kicker">DATA-DRIVEN DECISION</span><h2>Analisis DIKW</h2><p>Data → Information → Knowledge → Wisdom</p></div></div>
      <div className="dikw-grid">
        <article className="panel dikw-card"><div className="dikw-letter data-letter">D</div><div className="dikw-title">Data</div><p>Data mentah yang dikirim ESP32 melalui Blynk.</p><ul><li>Jarak HC-SR04: <b>{fmt(distanceDisplay, 1)} cm</b></li><li>Debit YF-S401: <b>{fmt(data?.flowLpm, 2)} L/min</b></li><li>Total volume: <b>{fmt(data?.totalLiters, 3)} L</b></li></ul></article>
        <article className="panel dikw-card"><div className="dikw-letter info-letter">I</div><div className="dikw-title">Information</div><p>Data diolah menjadi informasi yang mudah dibaca.</p><ul><li>Ketinggian air: <b>{fmt(levelCm, 1)} cm</b></li><li>Kondisi ketinggian: <b>{levelStatus}</b></li><li>Kondisi aliran: <b>{flowStatus}</b></li></ul></article>
        <article className="panel dikw-card"><div className="dikw-letter knowledge-letter">K</div><div className="dikw-title">Knowledge</div><p>Interpretasi kondisi berdasarkan target operasional.</p><div className="knowledge-callout">{knowledge}</div></article>
        <article className="panel dikw-card"><div className="dikw-letter wisdom-letter">W</div><div className="dikw-title">Wisdom</div><p>Rekomendasi tindakan berdasarkan pembacaan saat ini.</p><div className="wisdom-callout"><Icon name="bulb" size={18}/><span>{recommendation}</span></div></article>
      </div>
    </section>

    <footer className="footer"><div className="footer-brand"><div className="brand-mark small-mark"><Icon name="water" size={17}/></div><span>SMART IRRIGATION</span></div><span>IoT Prototype · ESP32 · HC-SR04 · YF-S401 · Blynk IoT</span><span className="footer-time">{lastFetch ? `Terakhir diterima ${timeLabel(lastFetch)}` : "Menunggu data sensor"}</span></footer>

    {installPrompt && !installed && <button className="install-floating" onClick={installApp}>Pasang aplikasi PWA</button>}

    {settingsOpen && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSettingsOpen(false); }}><section className="settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title"><div className="modal-heading"><div><span className="section-kicker">CONFIGURATION</span><h2 id="settings-title">Pengaturan Dashboard</h2></div><button className="icon-button close-button" onClick={() => setSettingsOpen(false)} aria-label="Tutup">×</button></div><p className="modal-intro">Nilai disimpan di browser perangkat ini dan tidak mengubah konfigurasi sensor di ESP32.</p>
      <label className="field-label">Tinggi acuan sensor (cm)<input type="number" min="1" step="0.1" value={referenceHeight} onChange={(e) => setReferenceHeight(readNum(e.target.value, defaults.referenceHeight))}/><small>Ukur jarak vertikal dari muka sensor ke titik dasar pengukuran air.</small></label>
      <div className="form-divider"/>
      <div className="field-grid"><label className="field-label">Target ketinggian (cm)<input type="number" min="0.1" step="0.1" value={targetLevel} onChange={(e) => setTargetLevel(readNum(e.target.value, defaults.targetLevel))}/></label><label className="field-label">Target debit (L/min)<input type="number" min="0.1" step="0.1" value={targetFlow} onChange={(e) => setTargetFlow(readNum(e.target.value, defaults.targetFlow))}/></label></div>
      <label className="field-label">Target volume (L)<input type="number" min="0.1" step="0.1" value={targetVolume} onChange={(e) => setTargetVolume(readNum(e.target.value, defaults.targetVolume))}/></label>
      <div className="modal-note"><Icon name="alert" size={17}/> Nilai target awal hanya contoh. Ganti sesuai kebutuhan pengujian prototipe dan kondisi lahan.</div>
      <div className="modal-actions"><button className="cancel-button" onClick={() => setSettingsOpen(false)}>Batal</button><button className="save-button" onClick={saveSettings}><Icon name="check" size={17}/> Simpan pengaturan</button></div>
    </section></div>}
  </main>;
}

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};
