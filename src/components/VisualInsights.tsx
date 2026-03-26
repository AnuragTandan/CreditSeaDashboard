import React, { useState, useMemo } from 'react';
import { Agent, PerformanceRecord, TeamTargets, Team, User } from '../types';
import { Bar, Doughnut, Pie, PolarArea } from 'react-chartjs-2';
import { Calendar } from 'lucide-react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
  RadialLinearScale,
} from 'chart.js';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
  RadialLinearScale
);

interface VisualInsightsProps {
  performance: PerformanceRecord[];
  agents: Agent[];
  targets: TeamTargets;
  globalDate: string;
  user: User;
  allUsers: User[];
}

export default function VisualInsights({ performance, agents, targets, globalDate, user, allUsers }: VisualInsightsProps) {
  const [currentTeam, setCurrentTeam] = useState<Team | 'All'>('All');

  // Hierarchical Filtering
  const visibleAgents = useMemo(() => {
    if (user.role === 'SuperAdmin') return agents;
    if (user.role === 'Admin') {
      const myTLs = allUsers.filter(u => u.parentId === user.uid && u.role === 'TL').map(u => u.uid);
      const myATLs = allUsers.filter(u => myTLs.includes(u.parentId || '') && u.role === 'ATL').map(u => u.uid);
      return agents.filter(a => myATLs.includes(a.atlId || ''));
    }
    if (user.role === 'TL') {
      const myATLs = allUsers.filter(u => u.parentId === user.uid && u.role === 'ATL').map(u => u.uid);
      return agents.filter(a => myATLs.includes(a.atlId || ''));
    }
    if (user.role === 'ATL') {
      return agents.filter(a => a.atlId === user.uid);
    }
    if (user.role === 'Agent') {
      return agents.filter(a => a.id === user.uid);
    }
    return [];
  }, [user, agents, allUsers]);

  const filteredAgents = visibleAgents.filter(a => currentTeam === 'All' || a.team === currentTeam);
  const todayRecords = performance.filter(r => r.date === globalDate);

  const chartData = useMemo(() => {
    const labels: string[] = [];
    const outputData: number[] = [];
    const targetData: number[] = [];
    const teamOutput: Record<string, number> = { Interact: 0, Mail: 0, Dialer: 0 };
    const typeDist: Record<string, number> = {};
    const attData = { P: 0, A: 0 };

    filteredAgents.forEach(a => {
      labels.push(a.name);
      const records = todayRecords.filter(r => r.agentId === a.id);
      let cOut = 0;
      let pFlag = false;

      records.forEach(r => {
        cOut += r.count;
        if (r.att === 'P') pFlag = true;

        if (a.team === 'Dialer') {
          typeDist['Incoming'] = (typeDist['Incoming'] || 0) + (r.inCalls || 0);
          typeDist['Outgoing'] = (typeDist['Outgoing'] || 0) + (r.outCalls || 0);
        } else if (r.caseType) {
          typeDist[r.caseType] = (typeDist[r.caseType] || 0) + r.count;
        }
      });

      outputData.push(cOut);
      targetData.push(targets[a.team]);
      teamOutput[a.team] += cOut;
      if (pFlag) attData.P++; else attData.A++;
    });

    return {
      bar: {
        labels,
        datasets: [
          { label: 'Output', data: outputData, backgroundColor: '#008751' },
          { label: 'Target', data: targetData, backgroundColor: '#cbd5e1' }
        ]
      },
      doughnut: {
        labels: Object.keys(teamOutput).filter(k => teamOutput[k] > 0),
        datasets: [{
          data: Object.values(teamOutput).filter(v => v > 0),
          backgroundColor: ['#0ea5e9', '#f59e0b', '#8b5cf6']
        }]
      },
      pie: {
        labels: Object.keys(typeDist),
        datasets: [{
          data: Object.values(typeDist),
          backgroundColor: ['#ef4444', '#3b82f6', '#10b981', '#f97316', '#6366f1']
        }]
      },
      polar: {
        labels: ['Present', 'Absent'],
        datasets: [{
          data: [attData.P, attData.A],
          backgroundColor: ['#10b981', '#ef4444']
        }]
      }
    };
  }, [filteredAgents, todayRecords, targets]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-2xl font-bold text-slate-800">Visual Insights</h1>
        <div className="flex items-center gap-2 bg-white px-4 py-2 rounded-xl border shadow-sm w-full sm:w-auto justify-center">
          <Calendar className="w-4 h-4 text-primary" />
          <span className="font-bold text-slate-700">{globalDate}</span>
        </div>
      </div>
      
      <div className="flex gap-3 border-b border-slate-200 pb-4 overflow-x-auto">
        {['All', 'Interact', 'Mail', 'Dialer'].map((team) => (
          <button
            key={team}
            onClick={() => setCurrentTeam(team as any)}
            className={`px-6 py-2 rounded-full border font-semibold text-sm transition-all whitespace-nowrap ${
              currentTeam === team ? 'active-tab' : 'bg-white text-slate-600 hover:bg-slate-100 border-slate-300'
            }`}
          >
            {team}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pb-10">
        <ChartWrapper title="Output vs Target (Bar)">
          <Bar data={chartData.bar} options={{ responsive: true, maintainAspectRatio: false }} />
        </ChartWrapper>
        
        <ChartWrapper title="Team Contribution (Doughnut)">
          <Doughnut data={chartData.doughnut} options={{ responsive: true, maintainAspectRatio: false }} />
        </ChartWrapper>
        
        <ChartWrapper title="Case/Call Distribution (Pie)">
          <Pie data={chartData.pie} options={{ responsive: true, maintainAspectRatio: false }} />
        </ChartWrapper>
        
        <ChartWrapper title="Attendance Ratio (Polar)">
          <PolarArea data={chartData.polar} options={{ responsive: true, maintainAspectRatio: false }} />
        </ChartWrapper>
      </div>
    </div>
  );
}

function ChartWrapper({ title, children }: { title: string, children: React.ReactNode }) {
  return (
    <div className="bg-white p-6 rounded-2xl border shadow-sm flex flex-col h-[400px]">
      <h3 className="text-center font-bold text-slate-700 mb-6">{title}</h3>
      <div className="flex-1 relative">
        {children}
      </div>
    </div>
  );
}
