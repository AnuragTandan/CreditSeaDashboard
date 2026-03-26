import React, { useState, useMemo } from 'react';
import { Agent, PerformanceRecord, ChatFlow, TeamTargets, Team, User } from '../types';
import { Save, Plus, Settings, UserPlus, Target as TargetIcon, MessageSquare, Calendar } from 'lucide-react';
import { cn } from '../utils';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { collection, doc, setDoc, addDoc, updateDoc } from 'firebase/firestore';

interface DataEntryProps {
  agents: Agent[];
  performance: PerformanceRecord[];
  chatFlows: ChatFlow[];
  targets: TeamTargets;
  setTargets: React.Dispatch<React.SetStateAction<TeamTargets>>;
  globalDate: string;
  currentUser: User;
  allUsers: User[];
}

export default function DataEntry({
  agents,
  performance,
  chatFlows,
  targets,
  setTargets,
  globalDate,
  currentUser,
  allUsers
}: DataEntryProps) {
  const [activeTab, setActiveTab] = useState<Team | 'Settings'>(
    currentUser.role === 'Agent' && currentUser.team ? currentUser.team : 'Interact'
  );
  
  // Form States
  const [perfForm, setPerfForm] = useState({
    agentId: currentUser.role === 'Agent' ? currentUser.uid : '',
    att: 'P' as 'P' | 'A',
    caseType: 'Assign to me',
    count: '',
    inCalls: '',
    outCalls: '',
    remarks: ''
  });

  const [flowForm, setFlowForm] = useState({
    unR: '', unT: '', asR: '', asT: '', yeT: '', yeR: '', s7T: '', s7R: ''
  });

  // Hierarchical Filtering for Data Entry
  const assignableAgents = useMemo(() => {
    if (currentUser.role === 'SuperAdmin' || currentUser.role === 'Admin') return agents;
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

  const savePerformance = async () => {
    if (!perfForm.agentId) return alert("Please select an agent.");
    const selectedAgent = agents.find(a => a.id === perfForm.agentId);
    if (!selectedAgent) return;

    const newRecord: Partial<PerformanceRecord> = {
      date: globalDate,
      agentId: perfForm.agentId,
      agentName: selectedAgent.name,
      team: activeTab as Team,
      att: perfForm.att,
      target: targets[activeTab as Team],
      count: parseInt(perfForm.count) || 0,
      remarks: perfForm.remarks,
      atlId: selectedAgent.atlId
    };

    if (activeTab === 'Interact' || activeTab === 'Mail') {
      newRecord.caseType = perfForm.caseType;
    } else if (activeTab === 'Dialer') {
      newRecord.inCalls = parseInt(perfForm.inCalls) || 0;
      newRecord.outCalls = parseInt(perfForm.outCalls) || 0;
      newRecord.count = (newRecord.inCalls || 0) + (newRecord.outCalls || 0);
    }

    try {
      const docId = `${globalDate}_${perfForm.agentId}_${newRecord.caseType || 'default'}`;
      await setDoc(doc(db, 'performance', docId), newRecord);
      alert("Record saved successfully!");
      setPerfForm({ ...perfForm, count: '', inCalls: '', outCalls: '', remarks: '' });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'performance');
    }
  };

  const saveFlow = async () => {
    const newFlow: ChatFlow = {
      date: globalDate,
      unR: parseInt(flowForm.unR) || 0,
      unT: parseInt(flowForm.unT) || 0,
      asR: parseInt(flowForm.asR) || 0,
      asT: parseInt(flowForm.asT) || 0,
      yeT: parseInt(flowForm.yeT) || 0,
      yeR: parseInt(flowForm.yeR) || 0,
      s7T: parseInt(flowForm.s7T) || 0,
      s7R: parseInt(flowForm.s7R) || 0,
    };
    try {
      await setDoc(doc(db, 'chatFlows', globalDate), newFlow);
      alert("Chat flow updated!");
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'chatFlows');
    }
  };

  const updateGlobalTargets = async () => {
    try {
      await setDoc(doc(db, 'settings', 'targets'), targets);
      alert("Targets updated globally!");
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'settings/targets');
    }
  };

  const canManageSettings = currentUser.role === 'SuperAdmin' || currentUser.role === 'Admin';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-2xl font-bold text-slate-800">Data & Performance Entry</h1>
        <div className="flex items-center gap-2 bg-white px-4 py-2 rounded-xl border shadow-sm w-full sm:w-auto justify-center">
          <Calendar className="w-4 h-4 text-primary" />
          <span className="font-bold text-slate-700">{globalDate}</span>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 sm:gap-3">
        {(currentUser.role === 'Agent' && currentUser.team 
          ? [currentUser.team] 
          : ['Interact', 'Mail', 'Dialer', ...(canManageSettings ? ['Settings'] : [])]
        ).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab as any)}
            className={`px-6 py-2 rounded-lg border font-semibold text-sm transition-all ${
              activeTab === tab ? 'active-tab' : 'bg-white text-slate-600 hover:bg-slate-50 border-slate-200'
            }`}
          >
            {tab} {tab !== 'Settings' ? 'Entry' : ''}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {activeTab !== 'Settings' && (
          <>
            <div className={cn(
              "bg-white p-8 rounded-2xl border shadow-sm space-y-6 transition-all duration-300",
              (activeTab !== 'Interact' || currentUser.role !== 'ATL') && "lg:col-span-2 max-w-4xl mx-auto w-full"
            )}>
              <div className="flex items-center justify-between border-b pb-4">
                <h3 className="text-xl font-bold text-slate-800">
                  {currentUser.role === 'Agent' ? '✨ My Daily Performance' : `${activeTab} Performance Form`}
                </h3>
                {currentUser.role === 'Agent' && (
                  <span className="px-3 py-1 bg-primary/10 text-primary text-xs font-bold rounded-full uppercase tracking-wider">
                    Personal Entry
                  </span>
                )}
              </div>
              
              <div className="space-y-4">
                {currentUser.role !== 'Agent' ? (
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase">Select Agent</label>
                    <select
                      value={perfForm.agentId}
                      onChange={(e) => setPerfForm({ ...perfForm, agentId: e.target.value })}
                      className="w-full p-3 border rounded-lg bg-slate-50 outline-none focus:ring-2 focus:ring-primary"
                    >
                      <option value="">-- Choose Agent --</option>
                      {assignableAgents.filter(a => a.team === activeTab).map(a => (
                        <option key={a.id} value={a.id}>{a.name}</option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 flex items-center gap-4">
                    <div className="w-12 h-12 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold text-lg">
                      {currentUser.name.charAt(0)}
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-800">{currentUser.name}</p>
                      <p className="text-xs text-slate-500">{currentUser.email} • {activeTab} Team</p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase">Attendance Status</label>
                    <select
                      value={perfForm.att}
                      onChange={(e) => setPerfForm({ ...perfForm, att: e.target.value as any })}
                      className="w-full p-3 border rounded-lg bg-slate-50 outline-none focus:ring-2 focus:ring-primary font-medium"
                    >
                      <option value="P">✅ Present</option>
                      <option value="A">❌ Absent</option>
                    </select>
                  </div>

                  {activeTab !== 'Dialer' && (
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-500 uppercase">Case Category</label>
                      <select
                        value={perfForm.caseType}
                        onChange={(e) => setPerfForm({ ...perfForm, caseType: e.target.value })}
                        className="w-full p-3 border rounded-lg bg-slate-50 outline-none focus:ring-2 focus:ring-primary font-medium"
                      >
                        {activeTab === 'Interact' ? (
                          <>
                            <option value="Assign to me">Assign to me</option>
                            <option value="Unassign">Unassign</option>
                            <option value="Yesterday">Yesterday</option>
                          </>
                        ) : (
                          <>
                            <option value="Yesterday">Yesterday</option>
                            <option value="Today">Today</option>
                            <option value="Popups">Popups</option>
                          </>
                        )}
                      </select>
                    </div>
                  )}
                </div>

                {activeTab !== 'Dialer' ? (
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase">Achieved Count</label>
                    <div className="relative">
                      <input
                        type="number"
                        placeholder="Enter your count for today"
                        value={perfForm.count}
                        onChange={(e) => setPerfForm({ ...perfForm, count: e.target.value })}
                        className="w-full p-4 border rounded-xl bg-slate-50 outline-none focus:ring-2 focus:ring-primary text-lg font-bold"
                      />
                      <div className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold">
                        Units
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-6">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-500 uppercase">Incoming Calls</label>
                      <input
                        type="number"
                        placeholder="In"
                        value={perfForm.inCalls}
                        onChange={(e) => setPerfForm({ ...perfForm, inCalls: e.target.value })}
                        className="w-full p-4 border rounded-xl bg-slate-50 outline-none focus:ring-2 focus:ring-primary text-lg font-bold text-center"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-500 uppercase">Outgoing Calls</label>
                      <input
                        type="number"
                        placeholder="Out"
                        value={perfForm.outCalls}
                        onChange={(e) => setPerfForm({ ...perfForm, outCalls: e.target.value })}
                        className="w-full p-4 border rounded-xl bg-slate-50 outline-none focus:ring-2 focus:ring-primary text-lg font-bold text-center"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-500 uppercase">Daily Remarks / Notes</label>
                  <textarea
                    placeholder="Describe your day or explain any target variances..."
                    value={perfForm.remarks}
                    onChange={(e) => setPerfForm({ ...perfForm, remarks: e.target.value })}
                    className="w-full p-4 border rounded-xl bg-slate-50 outline-none focus:ring-2 focus:ring-primary min-h-[120px] resize-none"
                  />
                </div>
              </div>

              <button
                onClick={savePerformance}
                disabled={perfForm.att === 'P' && !perfForm.count && activeTab !== 'Dialer'}
                className="w-full bg-primary text-white p-5 rounded-2xl font-bold shadow-xl hover:bg-primary-dark transition-all flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed group"
              >
                <Save className="w-6 h-6 group-hover:scale-110 transition-transform" />
                {currentUser.role === 'Agent' ? 'Submit My Daily Report' : 'Save Agent Record'}
              </button>
            </div>

            {activeTab === 'Interact' && currentUser.role === 'ATL' && (
              <div className="bg-white p-8 rounded-2xl border shadow-sm space-y-6 border-emerald-100">
                <div className="flex items-center gap-2 text-emerald-700 border-b pb-4">
                  <MessageSquare className="w-6 h-6" />
                  <h3 className="text-xl font-bold">Website Chat Flow Form</h3>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <InputField label="Unasgn Unread" value={flowForm.unR} onChange={v => setFlowForm({...flowForm, unR: v})} />
                  <InputField label="Unasgn Total" value={flowForm.unT} onChange={v => setFlowForm({...flowForm, unT: v})} />
                  <InputField label="Asgn Unread" value={flowForm.asR} onChange={v => setFlowForm({...flowForm, asR: v})} />
                  <InputField label="Asgn Total" value={flowForm.asT} onChange={v => setFlowForm({...flowForm, asT: v})} />
                  <InputField label="Yest. Total" value={flowForm.yeT} onChange={v => setFlowForm({...flowForm, yeT: v})} />
                  <InputField label="Yest. Rep." value={flowForm.yeR} onChange={v => setFlowForm({...flowForm, yeR: v})} />
                  <InputField label="7D Total" value={flowForm.s7T} onChange={v => setFlowForm({...flowForm, s7T: v})} />
                  <InputField label="7D Rep." value={flowForm.s7R} onChange={v => setFlowForm({...flowForm, s7R: v})} />
                </div>
                <button
                  onClick={saveFlow}
                  className="w-full bg-slate-800 text-white p-4 rounded-xl font-bold shadow-lg hover:bg-slate-900 transition-all"
                >
                  Update Chat Flow
                </button>
              </div>
            )}
          </>
        )}

        {activeTab === 'Settings' && canManageSettings && (
          <div className="bg-white p-8 rounded-2xl border shadow-sm space-y-8 col-span-2">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
              <div className="space-y-6">
                <div className="flex items-center gap-2 text-orange-700 border-b pb-4">
                  <TargetIcon className="w-6 h-6" />
                  <h3 className="text-xl font-bold">Global Team Targets</h3>
                </div>
                <div className="space-y-4">
                  <TargetInput label="Interact Team" value={targets.Interact} onChange={v => setTargets({...targets, Interact: v})} />
                  <TargetInput label="Mail Team" value={targets.Mail} onChange={v => setTargets({...targets, Mail: v})} />
                  <TargetInput label="Dialer Team" value={targets.Dialer} onChange={v => setTargets({...targets, Dialer: v})} />
                  <button
                    onClick={updateGlobalTargets}
                    className="w-full bg-orange-600 text-white p-4 rounded-xl font-bold shadow hover:bg-orange-700 transition-all"
                  >
                    Update All Targets
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function InputField({ label, value, onChange }: any) {
  return (
    <div className="space-y-1">
      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{label}</label>
      <input
        type="number"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full p-3 border rounded-lg bg-slate-50 outline-none focus:ring-2 focus:ring-emerald-500"
      />
    </div>
  );
}

function TargetInput({ label, value, onChange }: any) {
  return (
    <div className="flex justify-between items-center border p-4 rounded-xl bg-slate-50">
      <span className="font-bold text-slate-700">{label}</span>
      <input
        type="number"
        value={value}
        onChange={(e) => onChange(parseInt(e.target.value) || 0)}
        className="border p-2 rounded w-24 text-center font-bold focus:ring-2 focus:ring-orange-500 outline-none"
      />
    </div>
  );
}
