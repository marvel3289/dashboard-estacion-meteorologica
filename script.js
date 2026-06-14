const CHANNEL_ID = "3407515";
const RESULTS = 40;
const API_URL = `https://api.thingspeak.com/channels/${CHANNEL_ID}/feeds.json?results=${RESULTS}`;
const REFRESH_INTERVAL_MS = 20000;

const fields = {
  field1: { label: "Temperatura", unit: "°C", color: "#ff9f45" },
  field2: { label: "Humedad", unit: "%", color: "#39d6d6" },
  field3: { label: "Velocidad del viento", unit: "km/h", color: "#63a7ff" },
  field4: { label: "Luz UV", unit: "%", color: "#ffd166" },
  field5: { label: "Dirección", unit: "°", color: "#a78bfa" },
  field6: { label: "Voltaje del motor", unit: "V", color: "#5ce28a" },
};

let currentField = "field1";
let chart;
let lastFeeds = [];

const $ = (id) => document.getElementById(id);

function toNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function formatNumber(value, decimals = 1) {
  const number = toNumber(value);
  if (number === null) return "--";
  return number.toFixed(decimals);
}

function directionName(degrees) {
  const value = toNumber(degrees);
  if (value === null) return "--";
  const normalized = ((value % 360) + 360) % 360;

  if (normalized >= 338 || normalized < 23) return "Norte";
  if (normalized < 68) return "Noreste";
  if (normalized < 113) return "Este";
  if (normalized < 158) return "Sureste";
  if (normalized < 203) return "Sur";
  if (normalized < 248) return "Suroeste";
  if (normalized < 293) return "Oeste";
  return "Noroeste";
}

function uvLevel(percent) {
  const value = toNumber(percent);
  if (value === null) return "--";
  if (value < 35) return "Baja";
  if (value < 70) return "Media";
  return "Alta";
}

function timeLabel(dateString) {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "--";
  return date.toLocaleTimeString("es-GT", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function dateTimeLabel(dateString) {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "--";
  return date.toLocaleString("es-GT", {
    dateStyle: "medium",
    timeStyle: "medium",
  });
}

function setStatus(text, ok = true) {
  $("connectionStatus").textContent = text;
  $("connectionStatus").style.color = ok ? "#72f0cb" : "#ff5d73";
  $("footerStatus").textContent = ok
    ? "Actualización automática cada 20 segundos."
    : "Revisa conexión, canal público o disponibilidad de ThingSpeak.";
}

async function fetchThingSpeakData() {
  setStatus("Actualizando...", true);

  try {
    const response = await fetch(`${API_URL}&_=${Date.now()}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const data = await response.json();
    lastFeeds = Array.isArray(data.feeds) ? data.feeds.filter(Boolean) : [];

    if (!lastFeeds.length) {
      setStatus("Sin datos", false);
      return;
    }

    const latest = lastFeeds[lastFeeds.length - 1];
    updateCards(latest);
    updateChart();
    setStatus("En línea", true);
  } catch (error) {
    console.error(error);
    setStatus("Error de lectura", false);
  }
}

function updateCards(latest) {
  const temp = toNumber(latest.field1);
  const humidity = toNumber(latest.field2);
  const wind = toNumber(latest.field3);
  const uv = toNumber(latest.field4);
  const direction = toNumber(latest.field5);
  const voltage = toNumber(latest.field6);

  $("tempValue").textContent = `${formatNumber(temp, 1)} °C`;
  $("humidityValue").textContent = `${formatNumber(humidity, 0)} %`;
  $("windValue").textContent = `${formatNumber(wind, 1)} km/h`;
  $("uvValue").textContent = `${formatNumber(uv, 0)} %`;
  $("voltageValue").textContent = `${formatNumber(voltage, 2)} V`;

  $("tempHint").textContent = temp === null ? "Sin lectura" : temp >= 30 ? "Ambiente cálido" : temp <= 20 ? "Ambiente fresco" : "Rango normal";
  $("humidityHint").textContent = humidity === null ? "Sin lectura" : humidity >= 80 ? "Humedad alta" : humidity <= 40 ? "Humedad baja" : "Rango medio";
  $("windHint").textContent = wind === null ? "Sin lectura" : wind > 15 ? "Viento moderado" : wind > 3 ? "Brisa ligera" : "Viento bajo";
  $("uvHint").textContent = `Nivel: ${uvLevel(uv)}`;

  $("directionText").textContent = `${directionName(direction)} · ${formatNumber(direction, 0)}°`;
  $("compassNeedle").style.transform = `rotate(${direction || 0}deg)`;

  const voltagePercent = Math.max(0, Math.min(100, ((voltage || 0) / 3.3) * 100));
  $("voltageBar").style.width = `${voltagePercent}%`;

  $("lastUpdate").textContent = dateTimeLabel(latest.created_at);
}

function createChart() {
  const ctx = $("mainChart");
  chart = new Chart(ctx, {
    type: "line",
    data: {
      labels: [],
      datasets: [
        {
          label: fields[currentField].label,
          data: [],
          borderColor: fields[currentField].color,
          backgroundColor: `${fields[currentField].color}22`,
          borderWidth: 3,
          pointRadius: 4,
          pointHoverRadius: 6,
          tension: 0.38,
          fill: true,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: "index",
        intersect: false,
      },
      plugins: {
        legend: {
          labels: {
            color: "#f8fbff",
            font: { weight: "700" },
          },
        },
        tooltip: {
          backgroundColor: "rgba(8, 17, 31, 0.92)",
          borderColor: "rgba(255,255,255,0.18)",
          borderWidth: 1,
          padding: 12,
          callbacks: {
            label: (context) => `${context.dataset.label}: ${context.parsed.y} ${fields[currentField].unit}`,
          },
        },
      },
      scales: {
        x: {
          grid: { color: "rgba(255,255,255,0.08)" },
          ticks: { color: "#a9b8cc", maxRotation: 0, autoSkip: true },
        },
        y: {
          grid: { color: "rgba(255,255,255,0.08)" },
          ticks: { color: "#a9b8cc" },
        },
      },
    },
  });
}

function updateChart() {
  if (!chart || !lastFeeds.length) return;

  const fieldConfig = fields[currentField];
  const labels = lastFeeds.map((feed) => timeLabel(feed.created_at));
  const data = lastFeeds.map((feed) => toNumber(feed[currentField]));

  chart.data.labels = labels;
  chart.data.datasets[0].label = `${fieldConfig.label} (${fieldConfig.unit})`;
  chart.data.datasets[0].data = data;
  chart.data.datasets[0].borderColor = fieldConfig.color;
  chart.data.datasets[0].backgroundColor = `${fieldConfig.color}22`;
  chart.update();
}

function configureTabs() {
  document.querySelectorAll(".tab").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((tab) => tab.classList.remove("active"));
      button.classList.add("active");
      currentField = button.dataset.field;
      updateChart();
    });
  });
}

$("refreshBtn").addEventListener("click", fetchThingSpeakData);
configureTabs();
createChart();
fetchThingSpeakData();
setInterval(fetchThingSpeakData, REFRESH_INTERVAL_MS);
