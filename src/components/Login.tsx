import React, { useState, useEffect } from 'react';
import { LogIn, Lock, User as UserIcon, Eye, EyeOff, Mail, AlertCircle, RotateCcw } from 'lucide-react';
import { auth, db, signInWithEmailAndPassword, signInWithPopup, googleProvider, doc, getDoc, setDoc, collection, query, where, getDocs, addDoc } from '../firebase';
import { User, PasswordRequest } from '../types';
import { cn } from '../utils';

interface LoginProps {
  onLogin: () => void;
  onSignup: () => void;
}

export default function Login({ onLogin, onSignup }: LoginProps) {
  const [identifier, setIdentifier] = useState(''); // Email or Mobile
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSuccess, setResetSuccess] = useState(false);

  // Clear error when inputs change
  useEffect(() => {
    if (error) setError('');
  }, [identifier, password]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      let email = identifier.trim();
      
      // If identifier is not an email, assume it's a mobile number
      if (!email.includes('@')) {
        const mobileDoc = await getDoc(doc(db, 'mobile_to_email', email));
        if (mobileDoc.exists()) {
          email = mobileDoc.data().email;
        } else {
          setLoading(false);
          return setError("Mobile number not found.");
        }
      } else {
        email = email.toLowerCase();
      }

      await signInWithEmailAndPassword(auth, email, password);
      onLogin();
    } catch (err: any) {
      console.error(err);
      let errorMessage = "Invalid credentials. Please check your email/mobile and password.";
      if (err.message?.includes("user-not-found") || err.message?.includes("wrong-password")) {
        errorMessage = "Incorrect email/mobile or password. Please try again.";
      } else if (err.message?.includes("too-many-requests")) {
        errorMessage = "Too many failed attempts. Please try again later.";
      }
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const firebaseUser = result.user;
      const email = firebaseUser.email?.toLowerCase() || '';

      // Check if user document exists
      const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
      
      if (!userDoc.exists()) {
        const isSuperAdmin = email === "anuragtandan101@gmail.com";
        const newUser: any = {
          uid: firebaseUser.uid,
          email: email,
          name: firebaseUser.displayName || 'New User',
          role: isSuperAdmin ? 'SuperAdmin' : 'Pending',
          createdAt: new Date().toISOString(),
          mobile: '', // SuperAdmin can set this later in profile
        };
        await setDoc(doc(db, 'users', firebaseUser.uid), newUser);
      }

      onLogin();
    } catch (err: any) {
      console.error(err);
      setError("Google sign-in failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      // Find user by email
      const usersRef = collection(db, 'users');
      const q = query(usersRef, where('email', '==', resetEmail));
      const querySnapshot = await getDocs(q);
      
      if (querySnapshot.empty) {
        throw new Error('No user found with this email address.');
      }

      const userData = querySnapshot.docs[0].data() as User;
      
      // Create a password reset request
      const request: Omit<PasswordRequest, 'id'> = {
        uid: userData.uid,
        email: userData.email,
        name: userData.name,
        status: 'Pending',
        createdAt: new Date().toISOString()
      };

      await addDoc(collection(db, 'passwordRequests'), request);
      setResetSuccess(true);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (isResetting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="max-w-md w-full space-y-8 bg-white p-8 rounded-3xl border shadow-xl">
          <div className="text-center">
            <div className="mx-auto w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center mb-4">
              <RotateCcw className="w-8 h-8 text-primary" />
            </div>
            <h2 className="text-3xl font-bold text-slate-800">Reset Password</h2>
            <p className="mt-2 text-slate-500">
              {resetSuccess 
                ? "Your request has been sent to SuperAdmin for approval." 
                : "Enter your email to request a password reset from SuperAdmin."}
            </p>
          </div>

          {error && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-3 text-rose-700 animate-in fade-in slide-in-from-top-2">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <p className="text-sm font-medium">{error}</p>
            </div>
          )}

          {resetSuccess ? (
            <button
              onClick={() => {
                setIsResetting(false);
                setResetSuccess(false);
                setResetEmail('');
              }}
              className="w-full py-3 px-4 bg-primary text-white rounded-xl font-bold hover:bg-primary/90 transition-all shadow-lg shadow-primary/25"
            >
              Back to Login
            </button>
          ) : (
            <form className="mt-8 space-y-6" onSubmit={handleForgotPassword}>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 border rounded-xl bg-slate-50 focus:ring-2 focus:ring-primary outline-none transition-all"
                  placeholder="Email address"
                />
              </div>

              <div className="flex gap-4">
                <button
                  type="button"
                  onClick={() => setIsResetting(false)}
                  className="flex-1 py-3 px-4 border border-slate-200 text-slate-600 rounded-xl font-bold hover:bg-slate-50 transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-[2] py-3 px-4 bg-primary text-white rounded-xl font-bold hover:bg-primary/90 transition-all shadow-lg shadow-primary/25 disabled:opacity-50"
                >
                  {loading ? 'Sending...' : 'Send Request'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0f172a] p-6">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden">
        <div className="p-8 bg-primary text-white text-center">
          <div className="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <LogIn className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-bold">CreditSea Operations</h2>
          <p className="text-primary-foreground/70 text-sm mt-1">Professional Portal Login</p>
        </div>

        <form onSubmit={handleLogin} className="p-8 space-y-6">
          {error && (
            <div className="bg-red-50 border-2 border-red-200 text-red-700 p-4 rounded-xl text-sm font-bold animate-pulse">
              ⚠️ {error}
            </div>
          )}

          <div className="space-y-4">
            <div className="relative">
              <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              <input
                type="text"
                placeholder="Email or Mobile Number"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                className="w-full pl-10 pr-4 py-3 border rounded-xl bg-slate-50 focus:ring-2 focus:ring-primary outline-none transition-all"
              />
            </div>

            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              <input
                type={showPassword ? "text" : "password"}
                placeholder="Password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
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
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-primary text-white py-4 rounded-xl font-bold shadow-lg hover:bg-primary-dark transition-all disabled:opacity-50"
          >
            {loading ? 'Signing In...' : 'Sign In'}
          </button>

          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() => setIsResetting(true)}
              className="text-sm font-semibold text-primary hover:text-primary/80 transition-colors"
            >
              Forgot password?
            </button>
          </div>

          <div className="relative py-4">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200"></div>
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-white px-2 text-slate-400 font-bold">Or continue with</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGoogleLogin}
            className="w-full border-2 border-slate-100 py-3 rounded-xl font-bold text-slate-600 hover:bg-slate-50 transition-all flex items-center justify-center gap-3"
          >
            <img src="https://www.google.com/favicon.ico" className="w-5 h-5" alt="Google" />
            Sign in with Google
          </button>

          <div className="text-center space-y-2 pt-4">
            <button
              type="button"
              onClick={onSignup}
              className="text-primary font-semibold hover:underline text-sm"
            >
              Don't have an account? Sign Up
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
