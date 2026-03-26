import React, { useState, useMemo } from 'react';
import { Task, User, Role } from '../types';
import { Plus, CheckCircle2, Clock, AlertCircle, Send, User as UserIcon, Calendar, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { collection, addDoc, updateDoc, doc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { format } from 'date-fns';
import { cn } from '../utils';

interface TaskManagerProps {
  tasks: Task[];
  currentUser: User;
  allUsers: User[];
}

export default function TaskManager({ tasks, currentUser, allUsers }: TaskManagerProps) {
  const [isAddingTask, setIsAddingTask] = useState(false);
  const [newTask, setNewTask] = useState({
    assignedTo: '',
    description: '',
    dueDate: format(new Date(), 'yyyy-MM-dd'),
    priority: 'Medium' as 'Low' | 'Medium' | 'High'
  });

  const assignableUsers = useMemo(() => {
    // Hierarchical assignment: can only assign to roles below you
    const roleHierarchy: Record<Role, number> = {
      'SuperAdmin': 5,
      'Admin': 4,
      'TL': 3,
      'ATL': 2,
      'Agent': 1,
      'Pending': 0
    };

    return allUsers.filter(u => 
      u.uid !== currentUser.uid && 
      roleHierarchy[u.role] < roleHierarchy[currentUser.role]
    );
  }, [allUsers, currentUser]);

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTask.assignedTo || !newTask.description) return alert("Please fill all fields");
    
    try {
      await addDoc(collection(db, 'tasks'), {
        ...newTask,
        assignedBy: currentUser.uid,
        status: 'Pending',
        createdAt: new Date().toISOString(),
      });
      setIsAddingTask(false);
      setNewTask({ assignedTo: '', description: '', dueDate: format(new Date(), 'yyyy-MM-dd'), priority: 'Medium' });
      alert("Task assigned successfully.");
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'tasks');
    }
  };

  const updateTaskStatus = async (taskId: string, status: Task['status']) => {
    try {
      await updateDoc(doc(db, 'tasks', taskId), { status });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'tasks');
    }
  };

  const deleteTask = async (taskId: string) => {
    if (!window.confirm("Sir/Ma'am, delete this task?")) return;
    try {
      await deleteDoc(doc(db, 'tasks', taskId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'tasks');
    }
  };

  const myTasks = tasks.filter(t => t.assignedTo === currentUser.uid);
  const assignedTasks = tasks.filter(t => t.assignedBy === currentUser.uid);

  return (
    <div className="space-y-8">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-slate-800">Task Management</h1>
        {currentUser.role !== 'Agent' && (
          <button
            onClick={() => setIsAddingTask(true)}
            className="bg-primary text-white px-4 py-2 rounded-lg font-bold shadow-lg hover:bg-primary/90 transition-all flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Assign New Task
          </button>
        )}
      </div>

      {isAddingTask && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-xl space-y-4 animate-in zoom-in-95 duration-200">
            <h2 className="text-xl font-bold text-slate-800">Assign New Task</h2>
            <form onSubmit={handleCreateTask} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500 uppercase">Assign To</label>
                <select
                  required
                  value={newTask.assignedTo}
                  onChange={(e) => setNewTask({ ...newTask, assignedTo: e.target.value })}
                  className="w-full p-2 border rounded-lg bg-slate-50 outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="">-- Select User --</option>
                  {assignableUsers.map(u => (
                    <option key={u.uid} value={u.uid}>{u.name} ({u.role})</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500 uppercase">Due Date</label>
                <input
                  required
                  type="date"
                  value={newTask.dueDate}
                  onChange={(e) => setNewTask({ ...newTask, dueDate: e.target.value })}
                  className="w-full p-2 border rounded-lg bg-slate-50 outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500 uppercase">Description</label>
                <textarea
                  required
                  value={newTask.description}
                  onChange={(e) => setNewTask({ ...newTask, description: e.target.value })}
                  placeholder="Describe the task..."
                  className="w-full p-2 border rounded-lg bg-slate-50 outline-none focus:ring-2 focus:ring-primary h-24"
                />
              </div>
              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setIsAddingTask(false)}
                  className="flex-1 py-2 border rounded-lg font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 bg-primary text-white rounded-lg font-bold hover:bg-primary/90 shadow-md"
                >
                  Send Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-slate-700 flex items-center gap-2 px-2">
            <Clock className="w-5 h-5 text-orange-500" />
            Tasks Assigned to Me
          </h2>
          <div className="space-y-4">
            {myTasks.length === 0 ? (
              <div className="bg-slate-50 border-2 border-dashed border-slate-200 rounded-2xl p-8 text-center">
                <p className="text-slate-400 italic text-sm">No tasks assigned to you.</p>
              </div>
            ) : (
              myTasks.map(task => (
                <TaskCard 
                  task={task} 
                  onStatusUpdate={updateTaskStatus} 
                  isAssignee 
                  allUsers={allUsers}
                />
              ))
            )}
          </div>
        </div>

        <div className="space-y-4">
          <h2 className="text-lg font-bold text-slate-700 flex items-center gap-2 px-2">
            <Send className="w-5 h-5 text-blue-500" />
            Tasks I've Assigned
          </h2>
          <div className="space-y-4">
            {assignedTasks.length === 0 ? (
              <div className="bg-slate-50 border-2 border-dashed border-slate-200 rounded-2xl p-8 text-center">
                <p className="text-slate-400 italic text-sm">You haven't assigned any tasks yet.</p>
              </div>
            ) : (
              assignedTasks.map(task => (
                <TaskCard 
                  task={task} 
                  onDelete={deleteTask}
                  allUsers={allUsers}
                />
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

interface TaskCardProps {
  task: Task;
  onStatusUpdate?: (id: string, status: Task['status']) => void;
  onDelete?: (id: string) => void;
  isAssignee?: boolean;
  allUsers: User[];
}

function TaskCard({ task, onStatusUpdate, onDelete, isAssignee, allUsers }: TaskCardProps) {
  const statusColors = {
    'Pending': 'bg-orange-100 text-orange-700 border-orange-200',
    'In Progress': 'bg-blue-100 text-blue-700 border-blue-200',
    'Completed': 'bg-emerald-100 text-emerald-700 border-emerald-200',
  };

  const assignedBy = allUsers.find(u => u.uid === task.assignedBy);
  const assignedTo = allUsers.find(u => u.uid === task.assignedTo);

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-all space-y-4">
      <div className="flex justify-between items-start">
        <div className="flex flex-col gap-1">
          <span className={cn("inline-flex w-fit px-2 py-0.5 rounded text-[10px] font-bold uppercase border", statusColors[task.status])}>
            {task.status}
          </span>
          <div className="flex items-center gap-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-1">
            <Calendar className="w-3 h-3" />
            Due: {task.dueDate}
          </div>
        </div>
        {!isAssignee && onDelete && (
          <button 
            onClick={() => onDelete(task.id)}
            className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="space-y-2">
        <p className="text-sm text-slate-700 font-medium leading-relaxed">{task.description}</p>
        <div className="flex items-center gap-2 pt-2 border-t border-slate-50">
          <div className="w-6 h-6 rounded-full bg-slate-100 flex items-center justify-center">
            <UserIcon className="w-3 h-3 text-slate-500" />
          </div>
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
            {isAssignee ? `From: ${assignedBy?.name || 'Unknown'}` : `To: ${assignedTo?.name || 'Unknown'}`}
          </span>
        </div>
      </div>
      
      {isAssignee && task.status !== 'Completed' && (
        <div className="flex gap-2 pt-2">
          {task.status === 'Pending' && (
            <button
              onClick={() => onStatusUpdate?.(task.id, 'In Progress')}
              className="flex-1 py-2 bg-blue-600 text-white rounded-lg text-xs font-bold hover:bg-blue-700 transition-all shadow-sm"
            >
              Start Task
            </button>
          )}
          {task.status === 'In Progress' && (
            <button
              onClick={() => onStatusUpdate?.(task.id, 'Completed')}
              className="flex-1 py-2 bg-emerald-600 text-white rounded-lg text-xs font-bold hover:bg-emerald-700 transition-all shadow-sm"
            >
              Mark Completed
            </button>
          )}
        </div>
      )}
    </div>
  );
}
