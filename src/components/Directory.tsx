import React, { useState, useMemo } from 'react';
import { Agent, Team, User, Role } from '../types';
import { Search, UserPlus, Edit2, Trash2, Mail, Phone, Calendar, Shield, User as UserIcon, X, Lock } from 'lucide-react';
import { db, handleFirestoreError, OperationType, createSecondaryUser, getDoc } from '../firebase';
import { collection, doc, deleteDoc, updateDoc, setDoc } from 'firebase/firestore';
import { cn } from '../utils';

interface DirectoryProps {
  agents: Agent[];
  allUsers: User[];
  currentUser: User;
}

export default function Directory({ agents, allUsers, currentUser }: DirectoryProps) {
  const [search, setSearch] = useState('');
  const [teamFilter, setTeamFilter] = useState<Team | 'All'>('All');
  const [viewMode, setViewMode] = useState<'agents' | 'users'>('agents');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  
  // Create User Form State
  const [newUserForm, setNewUserForm] = useState({
    name: '',
    email: '',
    mobile: '',
    password: '',
    role: 'Agent' as Role,
    team: 'Interact' as Team,
    parentId: ''
  });
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  const filteredAgents = useMemo(() => {
    let visibleAgents = agents;
    if (currentUser.role === 'Admin') {
      const myTLs = allUsers.filter(u => u.parentId === currentUser.uid && u.role === 'TL').map(u => u.uid);
      const myATLs = allUsers.filter(u => myTLs.includes(u.parentId || '') && u.role === 'ATL').map(u => u.uid);
      visibleAgents = agents.filter(a => myATLs.includes(a.atlId || ''));
    } else if (currentUser.role === 'TL') {
      const myATLs = allUsers.filter(u => u.parentId === currentUser.uid && u.role === 'ATL').map(u => u.uid);
      visibleAgents = agents.filter(a => myATLs.includes(a.atlId || ''));
    } else if (currentUser.role === 'ATL') {
      visibleAgents = agents.filter(a => a.atlId === currentUser.uid);
    } else if (currentUser.role === 'Agent') {
      visibleAgents = agents.filter(a => a.id === currentUser.uid);
    }

    return visibleAgents.filter(a => {
      const matchesSearch = a.name.toLowerCase().includes(search.toLowerCase()) || 
                           a.mobile.includes(search) || 
                           a.mail.toLowerCase().includes(search.toLowerCase());
      const matchesTeam = teamFilter === 'All' || a.team === teamFilter;
      return matchesSearch && matchesTeam;
    });
  }, [agents, allUsers, currentUser, search, teamFilter]);

  const filteredUsers = useMemo(() => {
    let visibleUsers = allUsers;
    if (currentUser.role === 'Admin') {
      visibleUsers = allUsers.filter(u => u.parentId === currentUser.uid || u.uid === currentUser.uid);
    } else if (currentUser.role === 'TL') {
      visibleUsers = allUsers.filter(u => u.parentId === currentUser.uid || u.uid === currentUser.uid);
    } else if (currentUser.role === 'ATL') {
      visibleUsers = allUsers.filter(u => u.parentId === currentUser.uid || u.uid === currentUser.uid);
    } else if (currentUser.role !== 'SuperAdmin') {
      visibleUsers = allUsers.filter(u => u.uid === currentUser.uid);
    }

    return visibleUsers.filter(u => 
      u.name.toLowerCase().includes(search.toLowerCase()) || 
      u.email.toLowerCase().includes(search.toLowerCase())
    );
  }, [allUsers, currentUser, search]);

  const deleteUser = async (uid: string, mobile: string) => {
    if (window.confirm("Sir/Ma'am, permanently remove this user?")) {
      try {
        await deleteDoc(doc(db, 'users', uid));
        if (mobile) {
          await deleteDoc(doc(db, 'mobile_to_email', mobile));
        }
        alert("User removed successfully.");
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, 'users');
      }
    }
  };

  const updateUserRole = async (uid: string, newRole: Role) => {
    if (currentUser.role !== 'SuperAdmin' && currentUser.role !== 'Admin') return;
    try {
      await updateDoc(doc(db, 'users', uid), { role: newRole });
      alert("User role updated.");
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'users');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    if (newUserForm.password.length < 6) {
      return setCreateError("Password must be at least 6 characters long.");
    }
    setIsCreating(true);
    try {
      // 1. Check if mobile already exists
      const mobileDoc = await getDoc(doc(db, 'mobile_to_email', newUserForm.mobile));
      if (mobileDoc.exists()) {
        throw new Error(`Mobile number ${newUserForm.mobile} is already registered.`);
      }

      // 2. Create Auth User using secondary instance
      const authUser = await createSecondaryUser(newUserForm.email, newUserForm.password);
      
      // 3. Create Firestore User Doc
      const newUser: User = {
        uid: authUser.uid,
        email: newUserForm.email.toLowerCase().trim(),
        name: newUserForm.name,
        mobile: newUserForm.mobile,
        role: newUserForm.role,
        team: newUserForm.team,
        parentId: newUserForm.parentId || currentUser.uid,
        createdAt: new Date().toISOString()
      };
      
      await setDoc(doc(db, 'users', authUser.uid), newUser);
      await setDoc(doc(db, 'mobile_to_email', newUserForm.mobile), { email: newUserForm.email.toLowerCase().trim() });
      
      alert("User created successfully! They can now log in with their credentials.");
      setIsCreateModalOpen(false);
      setNewUserForm({
        name: '', email: '', mobile: '', password: '', role: 'Agent', team: 'Interact', parentId: ''
      });
    } catch (error: any) {
      console.error(error);
      setCreateError(error.message || "Error creating user account.");
    } finally {
      setIsCreating(false);
    }
  };

  const allowedRoles = useMemo(() => {
    if (currentUser.role === 'SuperAdmin') return ['Admin', 'TL', 'ATL', 'Agent'];
    if (currentUser.role === 'Admin') return ['TL', 'ATL', 'Agent'];
    if (currentUser.role === 'TL') return ['ATL', 'Agent'];
    if (currentUser.role === 'ATL') return ['Agent'];
    return [];
  }, [currentUser.role]);

  const parentOptions = useMemo(() => {
    if (newUserForm.role === 'ATL') {
      return allUsers.filter(u => u.role === 'TL');
    }
    if (newUserForm.role === 'Agent') {
      return allUsers.filter(u => u.role === 'ATL');
    }
    return [];
  }, [newUserForm.role, allUsers]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-2xl font-bold text-slate-800">Directory Management</h1>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 w-full sm:w-auto">
          <div className="flex bg-slate-200 p-1 rounded-lg w-full sm:w-auto">
            <button
              onClick={() => setViewMode('agents')}
              className={cn(
                "flex-1 sm:flex-none px-4 py-1.5 rounded-md text-sm font-bold transition-all",
                viewMode === 'agents' ? "bg-white text-primary shadow-sm" : "text-slate-600 hover:text-slate-800"
              )}
            >
              Agents
            </button>
            <button
              onClick={() => setViewMode('users')}
              className={cn(
                "flex-1 sm:flex-none px-4 py-1.5 rounded-md text-sm font-bold transition-all",
                viewMode === 'users' ? "bg-white text-primary shadow-sm" : "text-slate-600 hover:text-slate-800"
              )}
            >
              System Users
            </button>
          </div>
          {allowedRoles.length > 0 && (
            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="w-full sm:w-auto bg-primary text-white px-4 py-2 rounded-lg font-bold shadow-lg hover:bg-primary-dark transition-all flex items-center justify-center gap-2"
            >
              <UserPlus className="w-4 h-4" />
              Create User
            </button>
          )}
        </div>
      </div>

      <div className="bg-white p-6 rounded-2xl border shadow-sm space-y-6">
        <div className="flex flex-col md:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              placeholder={`Search ${viewMode}...`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-3 border rounded-lg bg-slate-50 focus:ring-2 focus:ring-primary outline-none transition-all"
            />
          </div>
          {viewMode === 'agents' && (
            <select
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value as any)}
              className="border p-3 rounded-lg bg-slate-50 font-semibold outline-none focus:ring-2 focus:ring-primary min-w-[150px]"
            >
              <option value="All">All Teams</option>
              <option value="Interact">Interact</option>
              <option value="Mail">Mail</option>
              <option value="Dialer">Dialer</option>
            </select>
          )}
        </div>

        <div className="overflow-x-auto border rounded-xl">
          {viewMode === 'agents' ? (
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500 border-b">
                <tr>
                  <th className="p-4">Agent Profile</th>
                  <th className="p-4">Team</th>
                  <th className="p-4">Contact Info</th>
                  <th className="p-4">Join Date</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="text-sm divide-y divide-slate-100">
                {filteredAgents.map(agent => (
                  <tr key={agent.id} className="hover:bg-slate-50 transition-colors">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold">
                          {agent.name.charAt(0)}
                        </div>
                        <span className="font-semibold text-slate-800">{agent.name}</span>
                      </div>
                    </td>
                    <td className="p-4">
                      <span className="bg-slate-100 text-slate-600 px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider">
                        {agent.team}
                      </span>
                    </td>
                    <td className="p-4 space-y-1">
                      <div className="flex items-center gap-2 text-slate-600">
                        <Phone className="w-3 h-3" />
                        <span>{agent.mobile}</span>
                      </div>
                      <div className="flex items-center gap-2 text-slate-600">
                        <Mail className="w-3 h-3" />
                        <span>{agent.mail}</span>
                      </div>
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-2 text-slate-600">
                        <Calendar className="w-3 h-3" />
                        <span>{agent.joinDate || '-'}</span>
                      </div>
                    </td>
                    <td className="p-4 text-right">
                      <div className="flex justify-end gap-2">
                        {(currentUser.role === 'SuperAdmin' || currentUser.role === 'Admin' || currentUser.role === 'TL' || currentUser.role === 'ATL') && (
                          <>
                            <button className="p-2 hover:bg-blue-50 text-blue-600 rounded-lg transition-colors">
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => deleteUser(agent.id, agent.mobile)}
                              className="p-2 hover:bg-red-50 text-red-600 rounded-lg transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500 border-b">
                <tr>
                  <th className="p-4">User</th>
                  <th className="p-4">Role</th>
                  <th className="p-4">Parent</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="text-sm divide-y divide-slate-100">
                {filteredUsers.map(u => (
                  <tr key={u.uid} className="hover:bg-slate-50 transition-colors">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center font-bold">
                          {u.name?.charAt(0) || <UserIcon className="w-5 h-5" />}
                        </div>
                        <div>
                          <p className="font-semibold text-slate-800">{u.name || 'New User'}</p>
                          <p className="text-xs text-slate-500">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-2">
                        <Shield className={cn("w-4 h-4", 
                          u.role === 'SuperAdmin' ? "text-red-500" : 
                          u.role === 'Admin' ? "text-orange-500" : 
                          u.role === 'TL' ? "text-blue-500" : 
                          u.role === 'ATL' ? "text-emerald-500" : "text-slate-400"
                        )} />
                        <span className="font-bold text-slate-700">{u.role}</span>
                      </div>
                    </td>
                    <td className="p-4">
                      <span className="text-slate-500 italic">
                        {allUsers.find(p => p.uid === u.parentId)?.name || '-'}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      <div className="flex justify-end gap-2">
                        {currentUser.role === 'SuperAdmin' && u.uid !== currentUser.uid && (
                          <select
                            value={u.role}
                            onChange={(e) => updateUserRole(u.uid, e.target.value as Role)}
                            className="text-xs border rounded p-1"
                          >
                            <option value="SuperAdmin">SuperAdmin</option>
                            <option value="Admin">Admin</option>
                            <option value="TL">TL</option>
                            <option value="ATL">ATL</option>
                            <option value="Agent">Agent</option>
                          </select>
                        )}
                        {(currentUser.role === 'SuperAdmin' || (currentUser.role === 'Admin' && u.role !== 'SuperAdmin')) && u.uid !== currentUser.uid && (
                          <button
                            onClick={() => deleteUser(u.uid, u.mobile)}
                            className="p-2 hover:bg-red-50 text-red-600 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Create User Modal */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4">
          <div className="bg-white w-full h-full sm:h-auto sm:max-w-md sm:rounded-3xl shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200 flex flex-col">
            <div className="p-6 bg-primary text-white flex justify-between items-center shrink-0">
              <h3 className="text-xl font-bold">Create New User</h3>
              <button onClick={() => setIsCreateModalOpen(false)} className="p-1 hover:bg-white/20 rounded-lg">
                <X className="w-6 h-6" />
              </button>
            </div>
            <form onSubmit={handleCreateUser} className="p-6 space-y-4 flex-1 overflow-y-auto">
              {createError && (
                <div className="bg-red-50 border-2 border-red-200 text-red-700 p-4 rounded-xl text-sm font-bold animate-pulse">
                  ⚠️ {createError}
                </div>
              )}
              <div className="space-y-4 px-1">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-500 uppercase">Full Name</label>
                  <div className="relative">
                    <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={newUserForm.name}
                      onChange={e => setNewUserForm({...newUserForm, name: e.target.value})}
                      className="w-full pl-10 pr-4 py-2 border rounded-xl bg-slate-50 focus:ring-2 focus:ring-primary outline-none"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-500 uppercase">Email Address</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={newUserForm.email}
                      onChange={e => setNewUserForm({...newUserForm, email: e.target.value})}
                      className="w-full pl-10 pr-4 py-2 border rounded-xl bg-slate-50 focus:ring-2 focus:ring-primary outline-none"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-500 uppercase">Mobile Number</label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="tel"
                      required
                      value={newUserForm.mobile}
                      onChange={e => setNewUserForm({...newUserForm, mobile: e.target.value})}
                      className="w-full pl-10 pr-4 py-2 border rounded-xl bg-slate-50 focus:ring-2 focus:ring-primary outline-none"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-500 uppercase">Login Password</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="password"
                      required
                      value={newUserForm.password}
                      onChange={e => setNewUserForm({...newUserForm, password: e.target.value})}
                      className="w-full pl-10 pr-4 py-2 border rounded-xl bg-slate-50 focus:ring-2 focus:ring-primary outline-none"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase">Role</label>
                    <select
                      value={newUserForm.role}
                      onChange={e => setNewUserForm({...newUserForm, role: e.target.value as Role, parentId: ''})}
                      className="w-full p-2 border rounded-xl bg-slate-50 outline-none"
                    >
                      {allowedRoles.map(r => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase">Team</label>
                    <select
                      value={newUserForm.team}
                      onChange={e => setNewUserForm({...newUserForm, team: e.target.value as Team})}
                      className="w-full p-2 border rounded-xl bg-slate-50 outline-none"
                    >
                      <option value="Interact">Interact</option>
                      <option value="Mail">Mail</option>
                      <option value="Dialer">Dialer</option>
                    </select>
                  </div>
                </div>
                {parentOptions.length > 0 && (
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase">Assign to Parent ({newUserForm.role === 'ATL' ? 'TL' : 'ATL'})</label>
                    <select
                      required
                      value={newUserForm.parentId}
                      onChange={e => setNewUserForm({...newUserForm, parentId: e.target.value})}
                      className="w-full p-2 border rounded-xl bg-slate-50 outline-none"
                    >
                      <option value="">-- Select Parent --</option>
                      {parentOptions.map(p => <option key={p.uid} value={p.uid}>{p.name}</option>)}
                    </select>
                  </div>
                )}
              </div>
              <button
                type="submit"
                disabled={isCreating}
                className="w-full bg-primary text-white py-3 rounded-xl font-bold shadow-lg hover:bg-primary-dark transition-all disabled:opacity-50 mt-4"
              >
                {isCreating ? 'Creating...' : 'Create User Account'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
