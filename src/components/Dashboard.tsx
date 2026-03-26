import React, { useState, useMemo } from 'react';
import { Agent, PerformanceRecord, ChatFlow, TeamTargets, Team, User } from '../types';
import { TrendingUp, TrendingDown, Users, Target, BarChart2, FileText, MessageSquare } from 'lucide-react';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import { cn } from '../utils';

interface DashboardProps {
  performance: PerformanceRecord[];
  chatFlows: ChatFlow[];
  agents: Agent[];
  targets: TeamTargets;
  globalDate: string;
  user: User;
  allUsers: User[];
}

export default function Dashboard({ performance, chatFlows, agents, targets, globalDate, user, allUsers }: DashboardProps) {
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
  const todayPerformance = performance.filter(p => p.date === globalDate);
  const todayFlow = chatFlows.find(f => f.date === globalDate) || { unR: 0, unT: 0, asR: 0, asT: 0, yeT: 0, yeR: 0, s7T: 0, s7R: 0 };

  const stats = useMemo(() => {
    let totalOutput = 0;
    let metTargets = 0;
    let activeAgents = 0;
    
    filteredAgents.forEach(agent => {
      const records = todayPerformance.filter(p => p.agentId === agent.id);
      const count = records.reduce((sum, r) => sum + r.count, 0);
      const isPresent = records.some(r => r.att === 'P');
      
      if (isPresent) {
        activeAgents++;
        totalOutput += count;
        if (count >= targets[agent.team]) metTargets++;
      }
    });

    const successRate = activeAgents > 0 ? Math.round((metTargets / activeAgents) * 100) : 0;
    const backlog = Math.max(0, todayFlow.yeT - todayFlow.yeR);

    return { totalOutput, successRate, backlog, activeAgents };
  }, [filteredAgents, todayPerformance, targets, todayFlow]);

  const exportPDF = () => {
    const doc = new jsPDF() as any;
    doc.setFontSize(18);
    doc.text(`CreditSea Operations Report - ${currentTeam}`, 14, 20);
    doc.setFontSize(11);
    doc.text(`Date: ${globalDate} | Role: ${user.role}`, 14, 28);
    
    const tableData = filteredAgents.map(agent => {
      const records = todayPerformance.filter(p => p.agentId === agent.id);
      const count = records.reduce((sum, r) => sum + r.count, 0);
      const att = records.some(r => r.att === 'P') ? 'P' : 'A';
      const remarks = records.find(r => r.remarks)?.remarks || '-';
      return [
        agent.name,
        agent.team,
        att === 'P' ? 'Present' : 'Absent',
        count,
        targets[agent.team],
        count >= targets[agent.team] ? 'MET' : 'MISS',
        remarks
      ];
    });

    doc.autoTable({
      head: [['Agent Name', 'Team', 'Attendance', 'Achieved', 'Target', 'Status', 'Remarks']],
      body: tableData,
      startY: 35,
      theme: 'striped',
      headStyles: { fillColor: [0, 135, 81] }
    });

    doc.save(`Operations_Report_${currentTeam}_${globalDate}.pdf`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-2xl font-bold text-slate-800">Operational Dashboard</h1>
        <button
          onClick={exportPDF}
          className="w-full sm:w-auto bg-blue-600 text-white px-4 py-2 rounded-lg font-semibold hover:bg-blue-700 transition-all shadow-sm flex items-center justify-center gap-2"
        >
          <FileText className="w-4 h-4" />
          Export PDF
        </button>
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
            {team} {team !== 'All' ? 'Team' : 'Teams'}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard title="Total Output" value={stats.totalOutput} icon={BarChart2} color="text-blue-600" />
        <StatCard title="Success Rate" value={`${stats.successRate}%`} icon={TrendingUp} color="text-emerald-600" />
        <StatCard title="Active Agents" value={stats.activeAgents} icon={Users} color="text-indigo-600" />
        <StatCard title="Yesterday Backlog" value={stats.backlog} icon={TrendingDown} color="text-red-600" />
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-5 border-b font-bold text-slate-700 bg-slate-50">Agent Daily Performance</div>
        <div className="overflow-x-auto">
          <table className="w-full text-left min-w-[800px]">
            <thead className="bg-slate-100 text-xs uppercase tracking-wider text-slate-600">
              <tr>
                <th className="p-4">Agent Name</th>
                <th className="p-4">Team</th>
                <th className="p-4">Attendance</th>
                <th className="p-4">Achieved</th>
                <th className="p-4">Target</th>
                <th className="p-4">Status</th>
                <th className="p-4">Remarks</th>
              </tr>
            </thead>
            <tbody className="text-sm divide-y divide-slate-100">
              {filteredAgents.map(agent => {
                const records = todayPerformance.filter(p => p.agentId === agent.id);
                const count = records.reduce((sum, r) => sum + r.count, 0);
                const isPresent = records.some(r => r.att === 'P');
                const target = targets[agent.team];
                const remarks = records.find(r => r.remarks)?.remarks;
                
                return (
                  <tr key={agent.id} className="hover:bg-slate-50">
                    <td className="p-4 font-semibold text-slate-800">{agent.name}</td>
                    <td className="p-4 text-xs font-bold text-slate-500">{agent.team}</td>
                    <td className="p-4">
                      <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        isPresent ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                      }`}>
                        {isPresent ? 'Present' : 'Absent'}
                      </span>
                    </td>
                    <td className="p-4 font-bold text-slate-800">{count}</td>
                    <td className="p-4 font-bold text-slate-400">{target}</td>
                    <td className={`p-4 font-bold ${count >= target ? 'text-green-600' : 'text-red-500'}`}>
                      {count >= target ? 'MET' : 'MISS'}
                    </td>
                    <td className="p-4">
                      {remarks ? (
                        <div className="flex items-center gap-2 text-slate-500 italic text-xs max-w-[200px] truncate" title={remarks}>
                          <MessageSquare className="w-3 h-3 shrink-0" />
                          {remarks}
                        </div>
                      ) : (
                        <span className="text-slate-300">-</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {(currentTeam === 'All' || currentTeam === 'Interact') && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-5 bg-primary text-white font-bold text-center">Interact Chat Flows</div>
            <div className="overflow-x-auto">
              <table className="w-full text-center text-xs border-collapse min-w-[500px]">
                <thead className="bg-emerald-50 font-bold text-emerald-900">
                  <tr className="border-b">
                    <th className="p-3 border-r" colSpan={2}>Unassigned</th>
                    <th className="p-3 border-r" colSpan={2}>Assigned to Me</th>
                    <th className="p-3 border-r" colSpan={3}>Yesterday</th>
                  </tr>
                  <tr className="border-b">
                    <th className="p-2 border-r">Unread</th><th className="p-2 border-r">Total</th>
                    <th className="p-2 border-r">Unread</th><th className="p-2 border-r">Total</th>
                    <th className="p-2 border-r">Total</th><th className="p-2 border-r">Responds</th><th className="p-2 text-red-600">Rem.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="p-3 border-r text-red-500 font-semibold">{todayFlow.unR}</td>
                    <td className="p-3 border-r font-semibold">{todayFlow.unT}</td>
                    <td className="p-3 border-r text-red-500 font-semibold">{todayFlow.asR}</td>
                    <td className="p-3 border-r font-semibold">{todayFlow.asT}</td>
                    <td className="p-3 border-r font-semibold">{todayFlow.yeT}</td>
                    <td className="p-3 border-r text-green-600 font-semibold">{todayFlow.yeR}</td>
                    <td className="p-3 text-red-600 font-bold bg-red-50">{Math.max(0, todayFlow.yeT - todayFlow.yeR)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-5 bg-slate-800 text-white font-bold text-center">Efficiency Breakdown</div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm min-w-[400px]">
                <thead className="bg-slate-100 font-bold text-slate-600">
                  <tr>
                    <th className="p-4">Category</th>
                    <th className="p-4 text-center">Opening</th>
                    <th className="p-4 text-center">Replied</th>
                    <th className="p-4 text-center">Backlog</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <BreakdownRow 
                    label="Assigned to Me" 
                    total={todayFlow.asT} 
                    replied={todayPerformance.filter(p => p.caseType === 'Assign to me').reduce((s, r) => s + r.count, 0)} 
                  />
                  <BreakdownRow 
                    label="Unassigned" 
                    total={todayFlow.unT} 
                    replied={todayPerformance.filter(p => p.caseType === 'Unassign').reduce((s, r) => s + r.count, 0)} 
                  />
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ title, value, icon: Icon, color }: any) {
  return (
    <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
      <div className={cn("p-3 rounded-lg bg-slate-50", color)}>
        <Icon className="w-6 h-6" />
      </div>
      <div>
        <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">{title}</h4>
        <p className="text-2xl font-bold text-slate-800 mt-1">{value}</p>
      </div>
    </div>
  );
}

function BreakdownRow({ label, total, replied }: any) {
  const backlog = Math.max(0, total - replied);
  return (
    <tr>
      <td className="p-4 font-bold text-slate-700">{label}</td>
      <td className="p-4 text-center font-semibold">{total}</td>
      <td className="p-4 text-center font-bold text-green-600">{replied}</td>
      <td className={cn("p-4 text-center font-bold", backlog > 0 ? "text-red-600 bg-red-50" : "text-slate-400")}>{backlog}</td>
    </tr>
  );
}
