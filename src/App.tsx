import React, { useState, useEffect, useMemo } from 'react';
import { LayoutDashboard, Users, Database, FileText, BarChart3, RotateCcw, Menu, X, LogOut, CheckSquare, UserCircle, Shield, Bell } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { format } from 'date-fns';

import { Agent, PerformanceRecord, ChatFlow, TeamTargets, Team, User, Role, Task, Credential, PasswordRequest } from './types';
import { DEFAULT_TARGETS } from './constants';
import { auth, db, onAuthStateChanged, signOut, doc, getDoc, setDoc, onSnapshot, collection, OperationType, handleFirestoreError } from './firebase';

import Dashboard from './components/Dashboard';
import Directory from './components/Directory';
import DataEntry from './components/DataEntry';
import PeriodicReports from './components/PeriodicReports';
import VisualInsights from './components/VisualInsights';
import Login from './components/Login';
import Signup from './components/Signup';
import Profile from './components/Profile';
import TaskManager from './components/TaskManager';
import CredentialsView from './components/CredentialsView';
import RequestsView from './components/RequestsView';

import { cn } from './utils';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [activePage, setActivePage] = useState<string>('Dashboard');
  const [globalDate, setGlobalDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [isSidebarOpen, setIsSidebarOpen] = useState(window.innerWidth > 1024);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');

  // Handle window resize for sidebar
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth > 1024) {
        setIsSidebarOpen(true);
        setIsMobileMenuOpen(false);
      } else {
        setIsSidebarOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Firestore State
  const [agents, setAgents] = useState<Agent[]>([]);
  const [performance, setPerformance] = useState<PerformanceRecord[]>([]);
  const [chatFlows, setChatFlows] = useState<ChatFlow[]>([]);
  const [targets, setTargets] = useState<TeamTargets>(DEFAULT_TARGETS);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [credentials, setCredentials] = useState<Credential[]>([]);
  const [passwordRequests, setPasswordRequests] = useState<PasswordRequest[]>([]);

  // Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
        if (userDoc.exists()) {
          setUser(userDoc.data() as User);
        } else {
          // This should only happen for the SuperAdmin if they log in via Google (if we still allowed it)
          // or if the user document was deleted.
          const isSuperAdmin = firebaseUser.email === "anuragtandan101@gmail.com";
          if (isSuperAdmin) {
            const newUser: User = {
              uid: firebaseUser.uid,
              email: firebaseUser.email || '',
              name: firebaseUser.displayName || 'Super Admin',
              role: 'SuperAdmin',
              mobile: '0000000000',
              createdAt: new Date().toISOString(),
            };
            await setDoc(doc(db, 'users', firebaseUser.uid), newUser);
            setUser(newUser);
          } else {
            // Should not happen with the new signup flow, but for safety:
            setUser(null);
          }
        }
      } else {
        setUser(null);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // Firestore Listeners
  useEffect(() => {
    if (!user || user.role === 'Pending') return;

    const unsubAgents = onSnapshot(collection(db, 'users'), (snapshot) => {
      const usersList = snapshot.docs.map(doc => doc.data() as User);
      setAllUsers(usersList);
      setAgents(usersList.filter(u => u.role === 'Agent').map(u => ({
        id: u.uid,
        name: u.name,
        team: u.team || 'Interact',
        mobile: u.mobile || '',
        mail: u.email,
        joinDate: u.joinDate || '',
        atlId: u.parentId
      })));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'users'));

    const unsubPerf = onSnapshot(collection(db, 'performance'), (snapshot) => {
      setPerformance(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as PerformanceRecord)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'performance'));

    const unsubFlows = onSnapshot(collection(db, 'chatFlows'), (snapshot) => {
      setChatFlows(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as ChatFlow)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'chatFlows'));

    const unsubTasks = onSnapshot(collection(db, 'tasks'), (snapshot) => {
      setTasks(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as Task)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'tasks'));

    let unsubCreds = () => {};
    if (user.role === 'SuperAdmin') {
      unsubCreds = onSnapshot(collection(db, 'credentials'), (snapshot) => {
        setCredentials(snapshot.docs.map(doc => doc.data() as Credential));
      }, (err) => handleFirestoreError(err, OperationType.LIST, 'credentials'));
    }

    let unsubRequests = () => {};
    if (user.role === 'SuperAdmin' || user.role === 'Admin') {
      unsubRequests = onSnapshot(collection(db, 'passwordRequests'), (snapshot) => {
        setPasswordRequests(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as PasswordRequest)));
      }, (err) => handleFirestoreError(err, OperationType.LIST, 'passwordRequests'));
    }

    return () => {
      unsubAgents();
      unsubPerf();
      unsubFlows();
      unsubTasks();
      unsubCreds();
      unsubRequests();
    };
  }, [user]);

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setActivePage('Dashboard');
      setAuthMode('login');
    } catch (error) {
      console.error("Logout failed", error);
    }
  };

  const navItems = useMemo(() => {
    const items = [
      { id: 'Dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['SuperAdmin', 'Admin', 'TL', 'ATL', 'Agent'] },
      { id: 'Directory', label: 'Hierarchical Directory', icon: Users, roles: ['SuperAdmin', 'Admin', 'TL', 'ATL'] },
      { id: 'DataEntry', label: 'Data Entry', icon: Database, roles: ['SuperAdmin', 'Admin', 'TL', 'ATL', 'Agent'] },
      { id: 'Tasks', label: 'Task Manager', icon: CheckSquare, roles: ['SuperAdmin', 'Admin', 'TL', 'ATL', 'Agent'] },
      { id: 'PeriodicReports', label: 'Periodic Reports', icon: FileText, roles: ['SuperAdmin', 'Admin', 'TL', 'ATL', 'Agent'] },
      { id: 'VisualInsights', label: 'Visual Insights', icon: BarChart3, roles: ['SuperAdmin', 'Admin', 'TL', 'ATL'] },
      { id: 'Credentials', label: 'User Credentials', icon: Shield, roles: ['SuperAdmin'] },
      { id: 'Requests', label: 'Requests', icon: Bell, roles: ['SuperAdmin', 'Admin'] },
      { id: 'Profile', label: 'My Profile', icon: UserCircle, roles: ['SuperAdmin', 'Admin', 'TL', 'ATL', 'Agent', 'Pending'] },
    ];
    return items.filter(item => user && item.roles.includes(user.role));
  }, [user]);

  if (loading) {
    return (
      <div className="h-screen flex items-center justify-center bg-slate-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!user) {
    return authMode === 'login' ? (
      <Login onLogin={() => {}} onSignup={() => setAuthMode('signup')} />
    ) : (
      <Signup onSignupSuccess={() => setAuthMode('login')} onBackToLogin={() => setAuthMode('login')} />
    );
  }

  if (user.role === 'Pending' && activePage !== 'Profile') {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-slate-50 p-6 text-center">
        <div className="w-20 h-20 bg-orange-100 text-orange-600 rounded-full flex items-center justify-center mb-6">
          <RotateCcw className="w-10 h-10 animate-spin-slow" />
        </div>
        <h1 className="text-3xl font-bold text-slate-800 mb-2">Account Pending Approval</h1>
        <p className="text-slate-500 max-w-md mb-8">
          Welcome, {user.name}! Your professional account has been created successfully. 
          A SuperAdmin or Admin needs to verify and promote your profile before you can access the operational dashboard.
        </p>
        <button
          onClick={() => setActivePage('Profile')}
          className="bg-primary text-white px-8 py-3 rounded-xl font-bold shadow-lg hover:bg-primary-dark transition-all flex items-center gap-2"
        >
          <UserCircle className="w-5 h-5" />
          View My Profile
        </button>
        <button
          onClick={handleLogout}
          className="mt-4 text-slate-400 hover:text-slate-600 font-semibold text-sm"
        >
          Logout
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 relative">
      {/* Mobile Sidebar Overlay */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsMobileMenuOpen(false)}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-30 lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <aside className={cn(
        "bg-[#0f172a] text-slate-300 flex flex-col shrink-0 z-40 shadow-xl transition-all duration-300 fixed inset-y-0 left-0 lg:relative",
        isSidebarOpen ? "w-64" : "w-20",
        !isSidebarOpen && "lg:flex hidden",
        isMobileMenuOpen ? "translate-x-0 w-64 flex" : "-translate-x-full lg:translate-x-0"
      )}>
        <div className="p-6 text-2xl font-bold text-primary text-center border-b border-slate-800 tracking-wider overflow-hidden whitespace-nowrap flex items-center justify-center gap-2">
          {isSidebarOpen || isMobileMenuOpen ? 'CREDITSEA' : 'CS'}
          {isMobileMenuOpen && (
            <button onClick={() => setIsMobileMenuOpen(false)} className="lg:hidden ml-auto p-1 hover:bg-slate-800 rounded">
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
        <nav className="flex-1 mt-6 overflow-y-auto scrollbar-hide">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                setActivePage(item.id);
                if (window.innerWidth < 1024) setIsMobileMenuOpen(false);
              }}
              className={cn(
                "w-full p-4 px-6 cursor-pointer hover:bg-slate-800 flex items-center gap-3 transition-all",
                activePage === item.id && "active-nav"
              )}
            >
              <item.icon className="w-5 h-5 shrink-0" />
              {(isSidebarOpen || isMobileMenuOpen) && <span className="font-medium">{item.label}</span>}
            </button>
          ))}
        </nav>
        <div className="p-4 border-t border-slate-800 space-y-2">
          <div className={cn("flex items-center gap-3 px-2 mb-4", (!isSidebarOpen && !isMobileMenuOpen) && "justify-center")}>
            <div className="w-8 h-8 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold shrink-0">
              {user.name.charAt(0)}
            </div>
            {(isSidebarOpen || isMobileMenuOpen) && (
              <div className="overflow-hidden">
                <p className="text-sm font-bold text-white truncate">{user.name}</p>
                <p className="text-[10px] text-slate-500 uppercase tracking-widest">{user.role}</p>
              </div>
            )}
          </div>
          <button
            onClick={handleLogout}
            className={cn(
              "w-full bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white py-2 rounded-lg text-sm font-semibold transition-all flex items-center justify-center gap-2",
              (!isSidebarOpen && !isMobileMenuOpen) && "px-0"
            )}
          >
            <LogOut className="w-4 h-4" />
            {(isSidebarOpen || isMobileMenuOpen) && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto relative w-full">
        <header className="sticky top-0 z-20 bg-white/80 backdrop-blur-md border-b border-slate-200 px-4 lg:px-8 py-4 flex justify-between items-center gap-4">
          <div className="flex items-center gap-2 lg:gap-4 min-w-0">
            <button
              onClick={() => {
                if (window.innerWidth < 1024) {
                  setIsMobileMenuOpen(true);
                } else {
                  setIsSidebarOpen(!isSidebarOpen);
                }
              }}
              className="p-2 hover:bg-slate-100 rounded-lg text-slate-600 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h2 className="text-lg lg:text-xl font-bold text-slate-800 capitalize truncate">
              {navItems.find(n => n.id === activePage)?.label}
            </h2>
          </div>
          <div className="flex items-center gap-2 lg:gap-4 shrink-0">
            <label className="text-xs lg:text-sm font-semibold text-slate-600 hidden sm:block">Global Date:</label>
            <input
              type="date"
              value={globalDate}
              onChange={(e) => setGlobalDate(e.target.value)}
              className="border border-slate-300 p-1.5 lg:p-2 rounded-lg shadow-sm font-semibold text-xs lg:text-sm text-slate-700 bg-white focus:ring-2 focus:ring-primary outline-none w-32 lg:w-auto"
            />
          </div>
        </header>

        <div className="p-4 lg:p-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={activePage}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              {activePage === 'Dashboard' && (
                <Dashboard
                  performance={performance}
                  chatFlows={chatFlows}
                  agents={agents}
                  targets={targets}
                  globalDate={globalDate}
                  user={user}
                  allUsers={allUsers}
                />
              )}
              {activePage === 'Directory' && (
                <Directory
                  agents={agents}
                  allUsers={allUsers}
                  currentUser={user}
                />
              )}
              {activePage === 'DataEntry' && (
                <DataEntry
                  agents={agents}
                  performance={performance}
                  chatFlows={chatFlows}
                  targets={targets}
                  setTargets={setTargets}
                  globalDate={globalDate}
                  currentUser={user}
                  allUsers={allUsers}
                />
              )}
              {activePage === 'Tasks' && (
                <TaskManager
                  tasks={tasks}
                  currentUser={user}
                  allUsers={allUsers}
                />
              )}
              {activePage === 'PeriodicReports' && (
                <PeriodicReports
                  performance={performance}
                  agents={agents}
                  targets={targets}
                  currentUser={user}
                  allUsers={allUsers}
                />
              )}
              {activePage === 'VisualInsights' && (
                <VisualInsights
                  performance={performance}
                  agents={agents}
                  targets={targets}
                  globalDate={globalDate}
                  user={user}
                  allUsers={allUsers}
                />
              )}
              {activePage === 'Credentials' && (
                <CredentialsView
                  credentials={credentials}
                  allUsers={allUsers}
                />
              )}
              {activePage === 'Requests' && (
                <RequestsView
                  requests={passwordRequests}
                />
              )}
              {activePage === 'Profile' && (
                <Profile
                  user={user}
                  onUpdate={(updated) => setUser(updated)}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}

