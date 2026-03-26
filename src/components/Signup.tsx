import React, { useState } from 'react';
import { UserPlus, Mail, Phone, Lock, User as UserIcon, Calendar, Briefcase, Eye, EyeOff } from 'lucide-react';
import { auth, db, createUserWithEmailAndPassword, setDoc, doc, collection, query, where, getDocs, getDoc } from '../firebase';
import { Role, User, Team, Credential } from '../types';
import { cn } from '../utils';

interface SignupProps {
  onSignupSuccess: () => void;
  onBackToLogin: () => void;
}

export default function Signup({ onSignupSuccess, onBackToLogin }: SignupProps) {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    mobile: '',
    password: '',
    confirmPassword: '',
    dob: '',
    joinDate: '',
    designation: '',
    team: 'Interact' as Team,
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Clear error when inputs change
  React.useEffect(() => {
    if (error) setError('');
  }, [formData]);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    if (formData.password !== formData.confirmPassword) {
      return setError("Passwords do not match.");
    }

    if (formData.password.length < 6) {
      return setError("Password must be at least 6 characters long.");
    }

    setLoading(true);
    try {
      const email = formData.email.toLowerCase().trim();
      
      // SuperAdmin should not use the signup form
      if (email === "anuragtandan101@gmail.com") {
        setLoading(false);
        return setError("SuperAdmin must use Google Login to initialize their account.");
      }

      // Check if mobile is already in use in mobile_to_email (publicly readable)
      const mobileToEmailDoc = await getDoc(doc(db, 'mobile_to_email', formData.mobile));
      if (mobileToEmailDoc.exists()) {
        setLoading(false);
        return setError(`Mobile number ${formData.mobile} is already registered with another account.`);
      }

      const userCredential = await createUserWithEmailAndPassword(auth, email, formData.password);
      const firebaseUser = userCredential.user;

      const isSuperAdmin = email === "anuragtandan101@gmail.com";
      const newUser: User = {
        uid: firebaseUser.uid,
        email: email,
        name: formData.name,
        mobile: formData.mobile,
        dob: formData.dob,
        joinDate: formData.joinDate,
        designation: formData.designation,
        role: isSuperAdmin ? 'SuperAdmin' : 'Pending',
        team: formData.team,
        createdAt: new Date().toISOString(),
      };

      await setDoc(doc(db, 'users', firebaseUser.uid), newUser);
      
      // Store credentials for SuperAdmin
      const credential: Credential = {
        uid: firebaseUser.uid,
        email: email,
        password: formData.password,
        updatedAt: new Date().toISOString()
      };
      await setDoc(doc(db, 'credentials', firebaseUser.uid), credential);
      
      // Also store mobile to email mapping for easier login
      await setDoc(doc(db, 'mobile_to_email', formData.mobile), { email: email });

      onSignupSuccess();
    } catch (err: any) {
      console.error(err);
      let errorMessage = err.message || "Failed to create account.";
      if (errorMessage.includes("insufficient permissions")) {
        errorMessage = "Permission Denied: You might be trying to sign up with a restricted email or role. Please contact the SuperAdmin.";
      } else if (errorMessage.includes("email-already-in-use")) {
        errorMessage = "This email is already registered. Please try logging in.";
      } else if (errorMessage.includes("weak-password")) {
        errorMessage = "Password is too weak. Please use at least 6 characters.";
      }
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0f172a] p-6">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden">
        <div className="p-8 bg-primary text-white text-center">
          <div className="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <UserPlus className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-bold">Create Professional Account</h2>
          <p className="text-primary-foreground/70 text-sm mt-1">Join the CreditSea Operations Team</p>
        </div>

        <form onSubmit={handleSignup} className="p-8 space-y-4">
          {error && (
            <div className="bg-red-50 border-2 border-red-200 text-red-700 p-4 rounded-xl text-sm font-bold animate-pulse">
              ⚠️ {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4">
            <div className="relative">
              <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              <input
                type="text"
                placeholder="Full Name"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full pl-10 pr-4 py-3 border rounded-xl bg-slate-50 focus:ring-2 focus:ring-primary outline-none transition-all"
              />
            </div>

            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              <input
                type="email"
                placeholder="Email Address"
                required
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full pl-10 pr-4 py-3 border rounded-xl bg-slate-50 focus:ring-2 focus:ring-primary outline-none transition-all"
              />
            </div>

            <div className="relative">
              <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              <input
                type="tel"
                placeholder="Mobile Number"
                required
                value={formData.mobile}
                onChange={(e) => setFormData({ ...formData, mobile: e.target.value })}
                className="w-full pl-10 pr-4 py-3 border rounded-xl bg-slate-50 focus:ring-2 focus:ring-primary outline-none transition-all"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider ml-1">Date of Birth</label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="date"
                    required
                    value={formData.dob}
                    onChange={(e) => setFormData({ ...formData, dob: e.target.value })}
                    className="w-full pl-9 pr-4 py-3 border rounded-xl bg-slate-50 text-xs focus:ring-2 focus:ring-primary outline-none transition-all"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider ml-1">Joining Date</label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="date"
                    required
                    value={formData.joinDate}
                    onChange={(e) => setFormData({ ...formData, joinDate: e.target.value })}
                    className="w-full pl-9 pr-4 py-3 border rounded-xl bg-slate-50 text-xs focus:ring-2 focus:ring-primary outline-none transition-all"
                  />
                </div>
              </div>
            </div>

            <div className="relative">
              <Briefcase className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              <input
                type="text"
                placeholder="Designation"
                required
                value={formData.designation}
                onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                className="w-full pl-10 pr-4 py-3 border rounded-xl bg-slate-50 focus:ring-2 focus:ring-primary outline-none transition-all"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider ml-1">Select Team</label>
              <select
                value={formData.team}
                onChange={(e) => setFormData({ ...formData, team: e.target.value as Team })}
                className="w-full px-4 py-3 border rounded-xl bg-slate-50 focus:ring-2 focus:ring-primary outline-none transition-all font-semibold text-slate-700"
              >
                <option value="Interact">Interact Team</option>
                <option value="Mail">Mail Team</option>
                <option value="Dialer">Dialer Team</option>
              </select>
            </div>

            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              <input
                type={showPassword ? "text" : "password"}
                placeholder="Password"
                required
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                className="w-full pl-10 pr-12 py-3 border rounded-xl bg-slate-50 focus:ring-2 focus:ring-primary outline-none transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
              >
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>

            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              <input
                type={showConfirmPassword ? "text" : "password"}
                placeholder="Confirm Password"
                required
                value={formData.confirmPassword}
                onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                className="w-full pl-10 pr-12 py-3 border rounded-xl bg-slate-50 focus:ring-2 focus:ring-primary outline-none transition-all"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
              >
                {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-primary text-white py-4 rounded-xl font-bold shadow-lg hover:bg-primary-dark transition-all disabled:opacity-50"
          >
            {loading ? 'Creating Account...' : 'Sign Up'}
          </button>

          <div className="text-center">
            <button
              type="button"
              onClick={onBackToLogin}
              className="text-primary font-semibold hover:underline text-sm"
            >
              Already have an account? Sign In
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
