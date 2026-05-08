import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  ChartData,
  ChartOptions
} from 'chart.js';
import ChartDataLabels from 'chartjs-plugin-datalabels';
import { Bar } from 'react-chartjs-2';
import { ProcessedFile } from '../types';
import { formatKg } from '../utils';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  ChartDataLabels
);

interface TrendChartProps {
  filesData: Record<string, ProcessedFile>;
  sortedKeys: string[];
  dataOverride?: number[];
  labelOverride?: string;
  sector?: string;
  height?: string;
}

const SECTOR_COLORS: Record<string, string> = {
  'CAFE': '#78350f',      // Brown
  'ESPECIAS': '#16a34a',  // Green
  'TE': '#0891b2',        // Cyan
  'YERBA': '#ca8a04',     // Ochre
  'EQUIPOS': '#4b5563',   // Slate
  'REPOSTERIA': '#be185d', // Pink
  'OTROS': '#6d28d9',     // Purple
};

export default function TrendChart({ filesData, sortedKeys, dataOverride, labelOverride, sector, height = "350px" }: TrendChartProps) {
  const labels = sortedKeys.map(key => filesData[key].displayName);
  const data = dataOverride || sortedKeys.map(key => Math.round(filesData[key].grandTotal));

  const barColor = sector ? (SECTOR_COLORS[sector.toUpperCase()] || '#6366f1') : '#2563eb';

  // Simple Linear Regression for Trend Line
  const n = data.length;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += data[i];
    sumXY += i * data[i];
    sumXX += i * i;
  }
  
  const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
  const intercept = (sumY - slope * sumX) / n;
  const trendLineData = data.map((_, i) => slope * i + intercept);

  const chartData: ChartData<'bar' | 'line'> = {
    labels: labels,
    datasets: [
      {
        type: 'line' as const,
        label: 'Tendencia',
        data: trendLineData,
        borderColor: '#f59e0b',
        borderWidth: 2,
        borderDash: [5, 5],
        pointRadius: 0,
        fill: false,
        datalabels: {
          display: false
        }
      },
      {
        type: 'bar' as const,
        label: labelOverride || 'Kilos Totales (12 meses)',
        data: data,
        backgroundColor: barColor,
        borderRadius: 4,
        barThickness: sector ? 25 : 35,
        maxBarThickness: sector ? 35 : 50,
        datalabels: {
          display: true,
          formatter: (v: number, context: any) => {
            const idx = context.dataIndex;
            let label = formatKg(v);
            
            if (idx > 0) {
              const prev = data[idx - 1];
              if (prev > 0) {
                const diff = Math.round(((v - prev) / prev) * 100);
                const sign = diff > 0 ? '+' : '';
                label += `\n(${sign}${diff}%)`;
              }
            }
            return label;
          },
          color: (context: any) => {
            const v = context.dataset.data[context.dataIndex];
            const idx = context.dataIndex;
            if (idx > 0) {
              const prev = data[idx - 1];
              const diff = Math.round(((v - prev) / prev) * 100);
              if (diff > 0) return '#059669'; // darker green
              if (diff < 0) return '#dc2626'; // red
            }
            return '#475569';
          },
          font: { weight: 'bold' as const, size: sector ? 9 : 11 },
          anchor: 'end' as const,
          align: 'top' as const,
          offset: 4
        }
      }
    ]
  };

  const options: ChartOptions<'bar' | 'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    layout: {
      padding: {
        top: 30 // Extra space for labels
      }
    },
    plugins: {
      legend: { 
        display: !sector, // Hide legend for small sector charts to save space
        position: 'top' as const,
        labels: {
          usePointStyle: true,
          boxWidth: 10,
          font: { size: 10 }
        }
      },
      tooltip: {
        enabled: true,
        callbacks: {
          label: (context: any) => {
            if (context.dataset.label === 'Tendencia') {
              return `Tendencia: ${formatKg(Math.round(context.raw))} Kg`;
            }
            return `Total: ${formatKg(context.raw as number)} Kg`;
          }
        }
      }
    },
    scales: {
      y: {
        beginAtZero: true,
        grid: {
          display: true,
          color: '#f1f5f9'
        },
        ticks: {
          font: { size: 10 },
          callback: (value: any) => formatKg(value)
        }
      },
      x: {
        grid: {
          display: false
        },
        ticks: {
          font: { size: 10 },
          maxRotation: 0,
          minRotation: 0
        }
      }
    }
  };

  return (
    <div className="flex flex-col" style={{ height }}>
      {(!sector || labelOverride) && (
        <p className="text-[10px] text-slate-500 mb-2 italic leading-tight px-1">
          <strong>Tendencia:</strong> La línea punteada naranja representa la proyección lineal de los datos. 
          Los porcentajes sobre las barras indican la variación de volumen contra el archivo cargado anteriormente.
        </p>
      )}
      <div className="flex-1 relative">
        <Bar data={chartData as any} options={options as any} />
      </div>
    </div>
  );
}
