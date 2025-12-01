import React from 'react';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  PieChart, Pie, Cell, Legend 
} from 'recharts';

const COLORS = ['#10b981', '#ef4444', '#f59e0b', '#0ea5e9'];

const dataProduction = [
  { name: '08:00', pass: 120, fail: 5 },
  { name: '09:00', pass: 132, fail: 8 },
  { name: '10:00', pass: 101, fail: 2 },
  { name: '11:00', pass: 134, fail: 4 },
  { name: '12:00', pass: 90, fail: 1 },
  { name: '13:00', pass: 150, fail: 6 },
  { name: '14:00', pass: 140, fail: 3 },
];

const dataDefects = [
  { name: '良品 (Pass)', value: 850 },
  { name: '尺寸偏差', value: 30 },
  { name: '螺纹损伤', value: 25 },
  { name: '锈蚀', value: 15 },
];

export const ProductionChart: React.FC = () => {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={dataProduction}
          margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
          <XAxis dataKey="name" stroke="#94a3b8" />
          <YAxis stroke="#94a3b8" />
          <Tooltip 
            contentStyle={{ backgroundColor: '#1e293b', borderColor: '#475569', color: '#f8fafc' }}
          />
          <Bar dataKey="pass" name="合格" fill="#10b981" radius={[4, 4, 0, 0]} />
          <Bar dataKey="fail" name="次品" fill="#ef4444" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export const DefectDistributionChart: React.FC = () => {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={dataDefects}
            cx="50%"
            cy="50%"
            innerRadius={60}
            outerRadius={80}
            fill="#8884d8"
            paddingAngle={5}
            dataKey="value"
          >
            {dataDefects.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
            ))}
          </Pie>
          <Tooltip contentStyle={{ backgroundColor: '#1e293b', borderColor: '#475569', color: '#f8fafc' }} />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
};