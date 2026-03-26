import React, { useState, useMemo } from 'react';
import { Agent, PerformanceRecord, TeamTargets, Team, User } from '../types';
import { FileText, Search, Filter, Eye, Trash2, X } from 'lucide-react';
import { db, deleteDoc, doc, handleFirestoreError, OperationType } from '../firebase';
import { cn } from '../utils';
import { format, startOfMonth } from 'date-fns';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';

interface PeriodicReportsProps {
  performance: PerformanceRecord[];
  agents: Agent[];
  targets: TeamTargets;
  currentUser: User;
  allUsers: User[];
}

export default function PeriodicReports({ performance, agents, targets, currentUser, allUsers }: PeriodicReportsProps) {
  const [startDate, setStartDate] = useState(format(startOfMonth(new Date()), 'yyyy-MM-dd'));
  const [endDate, setEndDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [search, setSearch] = useState('');
  const [teamFilter, setTeamFilter] = useState<Team | 'All'>('All');
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState<string | null>(null);

  const canManage = currentUser.role === 'SuperAdmin' || currentUser.role === 'ATL';

  // Hierarchical Filtering
  const visibleAgents = useMemo(() => {
    if (currentUser.role === 'SuperAdmin') return agents;
    if (currentUser.role === 'Admin') {
      const myTLs = allUsers.filter(u => u.parentId === currentUser.uid && u.role === 'TL').map(u => u.uid);
      const myATLs = allUsers.filter(u => myTLs.includes(u.parentId || '') && u.role === 'ATL').map(u => u.uid);
      return agents.filter(a => myATLs.includes(a.atlId || ''));
    }
    if (currentUser.role === 'TL') {
      const myATLs = allUsers.filter(u => u.parentId === currentUser.uid && u.role === 'ATL').map(u => u.uid);
      return agents.filter(a => myATLs.includes(a.atlId || ''));
    }
    if (currentUser.role === 'ATL') {
      return agents.filter(a => a.atlId === currentUser.uid);
    }
    if (currentUser.role === 'Agent') {
      return agents.filter(a => a.id === currentUser.uid);
    }
    return [];
  }, [currentUser, agents, allUsers]);

  const reportData = useMemo(() => {
    return visibleAgents
      .filter(a => {
        const matchesSearch = a.name.toLowerCase().includes(search.toLowerCase()) || a.mobile.includes(search);
        const matchesTeam = teamFilter === 'All' || a.team === teamFilter;
        return matchesSearch && matchesTeam;
      })
      .map(agent => {
        const records = performance.filter(r => r.agentId === agent.id && r.date >= startDate && r.date <= endDate);
        
        const daysMap: Record<string, boolean> = {};
        let totalOutput = 0;
        records.forEach(r => {
          if (r.att === 'P') daysMap[r.date] = true;
          totalOutput += r.count;
        });
        
        const daysPresent = Object.keys(daysMap).length;
        const totalTarget = daysPresent * targets[agent.team];
        const performancePercent = totalTarget > 0 ? Math.round((totalOutput / totalTarget) * 100) : 0;

        return {
          ...agent,
          daysPresent,
          totalOutput,
          totalTarget,
          performancePercent
        };
      });
  }, [visibleAgents, performance, targets, startDate, endDate, search, teamFilter]);

  const exportPDF = () => {
    const doc = new jsPDF() as any;
    doc.setFontSize(18);
    doc.text(`Periodic Performance Report`, 14, 20);
    doc.setFontSize(11);
    doc.text(`Period: ${startDate} to ${endDate} | Role: ${currentUser.role}`, 14, 28);

    const tableData = reportData.map(row => [
      row.name,
      row.team,
      row.daysPresent,
      row.totalTarget,
      row.totalOutput,
      `${row.performancePercent}%`
    ]);

    doc.autoTable({
      head: [['Agent Name', 'Team', 'Days Present', 'Total Target', 'Total Output', 'Perf %']],
      body: tableData,
      startY: 35,
      theme: 'grid',
      headStyles: { fillColor: [79, 70, 229] }
    });

    doc.save(`Periodic_Report_${startDate}_to_${endDate}.pdf`);
  };

  const handleDeleteRecord = async (recordId: string) => {
    if (!window.confirm("Are you sure you want to delete this specific performance record?")) return;
    setIsDeleting(recordId);
    try {
      await deleteDoc(doc(db, 'performance', recordId));
      alert("Record deleted successfully.");
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'performance');
    } finally {
      setIsDeleting(null);
    }
  };

  const selectedAgentRecords = useMemo(() => {
    if (!selectedAgentId) return [];
    return performance
      .filter(r => r.agentId === selectedAgentId && r.date >= startDate && r.date <= endDate)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [selectedAgentId, performance, startDate, endDate]);

  const selectedAgent = useMemo(() => {
    return agents.find(a => a.id === selectedAgentId);
  }, [selectedAgentId, agents]);

  return (
    <div className="space-y-6">
      {/* Details Modal */}
      {selectedAgentId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white w-full h-full sm:h-auto sm:max-w-4xl sm:max-h-[90vh] sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">
            <div className="p-6 border-b flex items-center justify-between bg-slate-50 shrink-0">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center font-bold text-lg sm:text-xl">
                  {selectedAgent?.name.charAt(0)}
                </div>
                <div>
                  <h3 className="text-lg sm:text-xl font-bold text-slate-800">{selectedAgent?.name}</h3>
                  <p className="text-xs sm:text-sm text-slate-500">Performance Details: {startDate} to {endDate}</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedAgentId(null)}
                className="p-2 hover:bg-slate-200 rounded-xl transition-colors"
              >
                <X className="w-6 h-6 text-slate-500" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              <div className="overflow-x-auto border rounded-2xl">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b text-[10px] uppercase font-bold text-slate-500">
                    <tr>
                      <th className="px-6 py-4">Date</th>
                      <th className="px-6 py-4">Status</th>
                      <th className="px-6 py-4">Target</th>
                      <th className="px-6 py-4">Achieved</th>
                      <th className="px-6 py-4">Perf %</th>
                      {canManage && <th className="px-6 py-4 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y text-sm">
                    {selectedAgentRecords.map(record => {
                      const perf = record.target > 0 ? Math.round((record.count / record.target) * 100) : 0;
                      return (
                        <tr key={record.id} className="hover:bg-slate-50 transition-colors">
                          <td className="px-6 py-4 font-medium text-slate-700">{record.date}</td>
                          <td className="px-6 py-4">
                            <span className={cn(
                              "px-2 py-0.5 rounded-full text-[10px] font-bold uppercase",
                              record.att === 'P' ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
                            )}>
                              {record.att === 'P' ? 'Present' : 'Absent'}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-slate-500">{record.target}</td>
                          <td className="px-6 py-4 font-bold text-slate-800">{record.count}</td>
                          <td className="px-6 py-4">
                            <span className={cn(
                              "font-bold",
                              perf >= 100 ? "text-emerald-600" : "text-rose-500"
                            )}>
                              {perf}%
                            </span>
                          </td>
                          {canManage && (
                            <td className="px-6 py-4 text-right">
                              <button
                                onClick={() => record.id && handleDeleteRecord(record.id)}
                                disabled={isDeleting === record.id}
                                className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors disabled:opacity-50"
                                title="Delete Record"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                    {selectedAgentRecords.length === 0 && (
                      <tr>
                        <td colSpan={canManage ? 6 : 5} className="px-6 py-12 text-center text-slate-400 italic">
                          No daily records found for this period.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            
            <div className="p-6 bg-slate-50 border-t flex justify-end">
              <button
                onClick={() => setSelectedAgentId(null)}
                className="px-6 py-2 bg-slate-800 text-white rounded-xl font-bold hover:bg-slate-900 transition-all"
              >
                Close Details
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-2xl font-bold text-slate-800">Periodic Performance Reports</h1>
        <button
          onClick={exportPDF}
          className="w-full sm:w-auto bg-indigo-600 text-white px-4 py-2 rounded-lg font-semibold hover:bg-indigo-700 transition-all shadow-sm flex items-center justify-center gap-2"
        >
          <FileText className="w-4 h-4" />
          Export PDF
        </button>
      </div>

      <div className="bg-white p-6 rounded-2xl border shadow-sm space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Start Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full p-2 border rounded-lg bg-slate-50 outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">End Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full p-2 border rounded-lg bg-slate-50 outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Search Agent</label>
            <div className="relative">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Name or number..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-8 pr-2 py-2 border rounded-lg bg-slate-50 outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Team Filter</label>
            <select
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value as any)}
              className="w-full p-2 border rounded-lg bg-slate-50 outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="All">All Teams</option>
              <option value="Interact">Interact</option>
              <option value="Mail">Mail</option>
              <option value="Dialer">Dialer</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto border rounded-xl">
          <table className="w-full text-left min-w-[800px]">
            <thead className="bg-indigo-50 text-indigo-900 text-[10px] uppercase tracking-wider font-bold border-b">
              <tr>
                <th className="p-4">Agent Name</th>
                <th className="p-4">Team</th>
                <th className="p-4">Days Present</th>
                <th className="p-4">Total Target</th>
                <th className="p-4">Total Output</th>
                <th className="p-4">Performance %</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="text-sm divide-y divide-slate-100">
              {reportData.map(row => (
                <tr key={row.id} className="hover:bg-slate-50 transition-colors">
                  <td className="p-4 font-semibold text-slate-800">{row.name}</td>
                  <td className="p-4 text-xs font-bold text-slate-500">{row.team}</td>
                  <td className="p-4">{row.daysPresent}</td>
                  <td className="p-4">{row.totalTarget}</td>
                  <td className="p-4 font-bold text-slate-800">{row.totalOutput}</td>
                  <td className={`p-4 font-bold ${row.performancePercent >= 100 ? 'text-green-600' : 'text-red-500'}`}>
                    {row.performancePercent}%
                  </td>
                  <td className="p-4 text-right">
                    <button
                      onClick={() => setSelectedAgentId(row.id)}
                      className="p-2 text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                      title="View Daily Details"
                    >
                      <Eye className="w-5 h-5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
