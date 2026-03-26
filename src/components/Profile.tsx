import React, { useState } from 'react';
import { User as UserIcon, Mail, Phone, Calendar, Briefcase, Save, Lock, Eye, EyeOff } from 'lucide-react';
import { User, Team, Credential } from '../types';
import { db, auth, updateDoc, doc, updatePassword, handleFirestoreError, OperationType, setDoc } from '../firebase';
import { cn } from '../utils';

interface ProfileProps {
  user: User;
  onUpdate: (updatedUser: User) => void;
}

export default function Profile({ user, onUpdate }: ProfileProps) {
  const [formData, setFormData] = useState({
    name: user.name,
    mobile: user.mobile,
    dob: user.dob || '',
    joinDate: user.joinDate || '',
    designation: user.designation || '',
    team: user.team || 'Interact' as Team,
  });
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, formData);
      
      // Update mobile mapping if mobile changed
      if (formData.mobile && formData.mobile !== user.mobile) {
        await setDoc(doc(db, 'mobile_to_email', formData.mobile), { email: user.email });
      }

      onUpdate({ ...user, ...formData });
      setMessage({ type: 'success', text: 'Profile updated successfully!' });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'users');
      setMessage({ type: 'error', text: 'Failed to update profile.' });
    } finally {
      setLoading(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword) return;
    if (newPassword.length < 6) {
      return setMessage({ type: 'error', text: 'Password must be at least 6 characters long.' });
    }
    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      if (auth.currentUser) {
        await updatePassword(auth.currentUser, newPassword);
        
        // Update credentials for SuperAdmin
        const credential: Partial<Credential> = {
          password: newPassword,
          updatedAt: new Date().toISOString()
        };
        await updateDoc(doc(db, 'credentials', user.uid), credential);

        setNewPassword('');
        setMessage({ type: 'success', text: 'Password updated successfully!' });
      }
    } catch (error: any) {
      console.error(error);
      setMessage({ type: 'error', text: error.message || 'Failed to update password.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 border-b pb-6 text-center sm:text-left">
        <div className="w-20 h-20 rounded-2xl bg-primary/10 text-primary flex items-center justify-center font-bold text-3xl shrink-0">
          {user.name.charAt(0)}
        </div>
        <div>
          <h1 className="text-3xl font-bold text-slate-800">{user.name}</h1>
          <p className="text-slate-500 font-medium">{user.role} • {user.designation || 'Member'}</p>
        </div>
      </div>

      {message.text && (
        <div className={cn(
          "p-4 rounded-xl text-sm font-bold border-2 animate-in slide-in-from-top-2 duration-300",
          message.type === 'success' 
            ? "bg-emerald-50 text-emerald-700 border-emerald-200" 
            : "bg-red-50 text-red-700 border-red-200 animate-pulse"
        )}>
          {message.type === 'success' ? '✅ ' : '⚠️ '}
          {message.text}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* Profile Info */}
        <div className="bg-white p-8 rounded-2xl border shadow-sm space-y-6">
          <div className="flex items-center gap-2 text-primary border-b pb-4">
            <UserIcon className="w-5 h-5" />
            <h3 className="text-lg font-bold">Personal Information</h3>
          </div>
          
          <form onSubmit={handleUpdateProfile} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-500 uppercase">Full Name</label>
              <div className="relative">
                <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full pl-10 pr-4 py-2.5 border rounded-lg bg-slate-50 outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-500 uppercase">Email Address (Read-only)</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="email"
                  value={user.email}
                  readOnly
                  className="w-full pl-10 pr-4 py-2.5 border rounded-lg bg-slate-100 text-slate-500 outline-none cursor-not-allowed"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-500 uppercase">Mobile Number</label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="tel"
                  value={formData.mobile}
                  onChange={(e) => setFormData({ ...formData, mobile: e.target.value })}
                  className="w-full pl-10 pr-4 py-2.5 border rounded-lg bg-slate-50 outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500 uppercase">Date of Birth (DOB)</label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="date"
                    value={formData.dob}
                    onChange={(e) => setFormData({ ...formData, dob: e.target.value })}
                    className="w-full pl-10 pr-4 py-2.5 border rounded-lg bg-slate-50 outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500 uppercase">Joining Date</label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="date"
                    value={formData.joinDate}
                    onChange={(e) => setFormData({ ...formData, joinDate: e.target.value })}
                    className="w-full pl-10 pr-4 py-2.5 border rounded-lg bg-slate-50 outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-500 uppercase">Designation</label>
              <div className="relative">
                <Briefcase className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={formData.designation}
                  onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                  className="w-full pl-10 pr-4 py-2.5 border rounded-lg bg-slate-50 outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-500 uppercase">Team</label>
              <select
                value={formData.team}
                onChange={(e) => setFormData({ ...formData, team: e.target.value as Team })}
                className="w-full p-2.5 border rounded-lg bg-slate-50 outline-none focus:ring-2 focus:ring-primary font-semibold text-slate-700"
              >
                <option value="Interact">Interact Team</option>
                <option value="Mail">Mail Team</option>
                <option value="Dialer">Dialer Team</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-primary text-white py-3 rounded-xl font-bold shadow-md hover:bg-primary-dark transition-all flex items-center justify-center gap-2"
            >
              <Save className="w-4 h-4" />
              Update Profile
            </button>
          </form>
        </div>

        {/* Security / Password */}
        <div className="space-y-8">
          <div className="bg-white p-8 rounded-2xl border shadow-sm space-y-6">
            <div className="flex items-center gap-2 text-orange-600 border-b pb-4">
              <Lock className="w-5 h-5" />
              <h3 className="text-lg font-bold">Security</h3>
            </div>
            
            <form onSubmit={handleUpdatePassword} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500 uppercase">New Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter new password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full pl-10 pr-12 py-2.5 border rounded-lg bg-slate-50 outline-none focus:ring-2 focus:ring-orange-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={loading || !newPassword}
                className="w-full bg-slate-800 text-white py-3 rounded-xl font-bold shadow-md hover:bg-slate-900 transition-all disabled:opacity-50"
              >
                Change Password
              </button>
            </form>
          </div>

          <div className="bg-slate-100 p-6 rounded-2xl border border-slate-200">
            <h4 className="text-sm font-bold text-slate-700 mb-2">Account Status</h4>
            <div className="flex items-center gap-2">
              <div className={cn("w-2 h-2 rounded-full", user.role === 'Pending' ? "bg-orange-500" : "bg-emerald-500")}></div>
              <span className="text-sm font-medium text-slate-600">
                {user.role === 'Pending' ? "Awaiting Admin Approval" : "Active Account"}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-2">
              {user.role === 'Pending' 
                ? "Your account is currently restricted. A SuperAdmin or Admin must promote you before you can access all features."
                : "Your account is fully active with " + user.role + " privileges."}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
