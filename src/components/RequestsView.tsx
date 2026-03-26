import React, { useState } from 'react';
import { Bell, CheckCircle, XCircle, Clock, Search, Mail, User as UserIcon, Key } from 'lucide-react';
import { PasswordRequest, Credential } from '../types';
import { db, updateDoc, doc, handleFirestoreError, OperationType, resetUserPassword, getDoc } from '../firebase';
import { cn } from '../utils';

interface RequestsViewProps {
  requests: PasswordRequest[];
}

export default function RequestsView({ requests }: RequestsViewProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState<string | null>(null);
  const [newPasswords, setNewPasswords] = useState<{ [key: string]: string }>({});

  const handleAction = async (requestId: string, status: 'Approved' | 'Rejected') => {
    setLoading(requestId);
    try {
      if (status === 'Approved') {
        const newPass = newPasswords[requestId];
        if (!newPass || newPass.length < 6) {
          throw new Error('Please enter a valid new password (min 6 chars).');
        }

        const request = requests.find(r => r.id === requestId);
        if (!request) throw new Error('Request not found.');

        // Get current credentials
        const credDoc = await getDoc(doc(db, 'credentials', request.uid));
        if (!credDoc.exists()) throw new Error('User credentials not found in secure storage.');
        const currentCred = credDoc.data() as Credential;

        // Reset in Auth
        await resetUserPassword(request.email, currentCred.password, newPass);

        // Update credentials in Firestore
        await updateDoc(doc(db, 'credentials', request.uid), {
          password: newPass,
          updatedAt: new Date().toISOString()
        });
      }

      await updateDoc(doc(db, 'passwordRequests', requestId), {
        status,
        updatedAt: new Date().toISOString()
      });

      alert(`Request ${status.toLowerCase()} successfully!`);
    } catch (error: any) {
      alert(error.message);
      handleFirestoreError(error, OperationType.WRITE, 'passwordRequests');
    } finally {
      setLoading(null);
    }
  };

  const filteredRequests = requests.filter(req => {
    const searchStr = `${req.name} ${req.email}`.toLowerCase();
    return searchStr.includes(searchTerm.toLowerCase());
  }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-2xl border shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-primary/10 rounded-lg">
              <Bell className="w-6 h-6 text-primary" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-800">Password Reset Requests</h3>
              <p className="text-sm text-slate-500">Manage user requests for password resets (SuperAdmin & Admin only)</p>
            </div>
          </div>
          <div className="relative max-w-md w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by name or email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border rounded-xl bg-slate-50 focus:ring-2 focus:ring-primary outline-none"
            />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">User</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Email</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Status</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider text-right">Requested At</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRequests.map((req) => (
                <tr key={req.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center">
                        <UserIcon className="w-4 h-4 text-slate-500" />
                      </div>
                      <span className="font-semibold text-slate-700">{req.name}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2 text-slate-600">
                      <Mail className="w-4 h-4" />
                      <span>{req.email}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className={cn(
                      "px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider",
                      req.status === 'Pending' ? "bg-amber-100 text-amber-700" :
                      req.status === 'Approved' ? "bg-emerald-100 text-emerald-700" :
                      "bg-rose-100 text-rose-700"
                    )}>
                      {req.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right text-sm text-slate-500">
                    {new Date(req.createdAt).toLocaleString()}
                  </td>
                  <td className="px-6 py-4 text-right">
                    {req.status === 'Pending' && (
                      <div className="flex flex-col items-end gap-2">
                        <div className="relative">
                          <Key className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400" />
                          <input
                            type="text"
                            placeholder="New Password"
                            value={newPasswords[req.id] || ''}
                            onChange={(e) => setNewPasswords({ ...newPasswords, [req.id]: e.target.value })}
                            className="pl-7 pr-2 py-1 text-xs border rounded bg-slate-50 outline-none focus:ring-1 focus:ring-primary w-32"
                          />
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleAction(req.id, 'Approved')}
                            disabled={loading === req.id}
                            className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                            title="Approve & Reset"
                          >
                            <CheckCircle className="w-5 h-5" />
                          </button>
                          <button
                            onClick={() => handleAction(req.id, 'Rejected')}
                            disabled={loading === req.id}
                            className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                            title="Reject"
                          >
                            <XCircle className="w-5 h-5" />
                          </button>
                        </div>
                      </div>
                    )}
                    {req.status !== 'Pending' && (
                      <span className="text-xs text-slate-400 italic">Processed</span>
                    )}
                  </td>
                </tr>
              ))}
              {filteredRequests.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-slate-500">
                    No password reset requests found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
