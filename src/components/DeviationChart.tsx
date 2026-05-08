import React from 'react';
import { 
  ComposedChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend, 
  ResponsiveContainer,
  Cell,
  Line,
  LabelList
} from 'recharts';
import { formatKg } from '../utils';

interface ChartDataPoint {
  month: string;
  pronosticoAnterior: number;
  pronosticoActual: number;
  ventaReal: number;
  gap: number;
}

interface DeviationChartProps {
  data: ChartDataPoint[];
  selectedCategory: string;
  allSectors: string[];
  onSectorChange: (sector: string) => void;
}

export const DeviationChart: React.FC<DeviationChartProps> = ({ 
  data, 
  selectedCategory, 
  allSectors, 
  onSectorChange 
}) => {
  return (
    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 h-[500px]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-2">
        <div className="flex flex-col">
          <h3 className="text-lg font-bold text-slate-900">Desvíos Venta Pronóstico</h3>
          <p className="text-[11px] text-slate-600 mt-1 max-w-2xl leading-relaxed">
            Analiza el cumplimiento comercial comparando la <strong>Venta Real</strong> contra los dos planes de demanda para ese periodo: el <strong>Pronóstico del Mes Anterior</strong> y el <strong>Mes Corriente</strong>. El <strong>GAP %</strong> muestra el desvío relativo.
          </p>
        </div>
        
        <div className="flex items-center gap-3">
          <select 
            value={selectedCategory}
            onChange={(e) => onSectorChange(e.target.value)}
            className="text-xs font-medium bg-slate-50 border-none rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-100 min-w-[180px]"
          >
            <option value="ALL">Todos los sectores</option>
            {allSectors.map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <span className="text-[10px] font-normal text-slate-400 bg-slate-50 px-2 py-1 rounded">Valores en KG</span>
        </div>
      </div>
      
      <ResponsiveContainer width="100%" height="85%">
        <ComposedChart
          data={data}
          margin={{ top: 20, right: 30, left: 20, bottom: 5 }}
          barGap={8}
        >
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
          <XAxis 
            dataKey="month" 
            axisLine={false}
            tickLine={false}
            tick={{ fill: '#64748b', fontSize: 11 }}
            dy={10}
          />
          <YAxis 
            axisLine={false}
            tickLine={false}
            tick={{ fill: '#94a3b8', fontSize: 10 }}
            tickFormatter={(value) => `${value / 1000}k`}
          />
          <YAxis 
            yAxisId="percentage"
            orientation="right"
            axisLine={false}
            tickLine={false}
            tick={{ fill: '#3b82f6', fontSize: 10 }}
            tickFormatter={(value) => `${value}%`}
          />
          <Tooltip 
            cursor={{ fill: '#f8fafc' }}
            contentStyle={{ 
              borderRadius: '12px', 
              border: 'none', 
              boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)',
              padding: '12px'
            }}
            formatter={(value: number) => [formatKg(value), '']}
            labelStyle={{ fontWeight: 'bold', marginBottom: '8px', color: '#1e293b' }}
          />
          <Legend 
            verticalAlign="top" 
            align="right" 
            iconType="circle"
            wrapperStyle={{ paddingBottom: '20px', fontSize: '11px', fontWeight: 500 }}
          />
          
          <Bar 
            name="Pronóstico Mes Ant." 
            dataKey="pronosticoAnterior" 
            fill="#cbd5e1" 
            radius={[4, 4, 0, 0]} 
            barSize={15}
          />
          <Bar 
            name="Pronóstico Mes Corr." 
            dataKey="pronosticoActual" 
            fill="#3b82f6" 
            radius={[4, 4, 0, 0]} 
            barSize={15}
          />
          <Bar 
            name="Venta Real" 
            dataKey="ventaReal" 
            fill="#10b981" 
            radius={[4, 4, 0, 0]} 
            barSize={15}
          >
            <LabelList 
              dataKey="gap" 
              position="top" 
              formatter={(val: number) => `${val > 0 ? '+' : ''}${val.toFixed(1)}%`} 
              style={{ fontSize: '10px', fontWeight: 'bold', fill: '#059669' }}
            />
          </Bar>
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
};
