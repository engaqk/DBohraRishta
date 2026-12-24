"use client";
import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { db } from '@/lib/firebase/config';
import { doc, getDoc, onSnapshot, collection, query, where, getDocs, addDoc, serverTimestamp, updateDoc, increment } from 'firebase/firestore';
import { useAuth } from '@/lib/contexts/AuthContext';
import { formatMobileDisplay } from '@/lib/phoneUtils';
import { useLanguage } from '@/lib/contexts/LanguageContext';
import { ArrowLeft, MessageCircle, Loader2, ShieldCheck, ExternalLink, Lock, Sparkles, User, Mail, Phone, Heart, Send, X, CheckCircle, MapPin, Play, Pause, Volume2, Zap } from 'lucide-react';
import toast from 'react-hot-toast';
import { notifyInterestSent, notifyInterestDeclined } from '@/lib/emailService';
import AdabERaddModal from '@/components/AdabERaddModal';
import { computeMatchScore } from '@/lib/matchUtils';
import { COMPATIBILITY_POLLS } from '@/lib/compatibilityPolls';


function ProfileContent() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const { user } = useAuth();
    const { t } = useLanguage();
    const id = searchParams?.get('id') || '';
    const fromChat = searchParams?.get('from') === 'chat';
    const fromSoulSync = searchParams?.get('from') === 'soulsync';

    const [profile, setProfile] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [requestStatus, setRequestStatus] = useState<string | null>(null);
    const [openChatData, setOpenChatData] = useState<any>(null);
    const [showAdabModal, setShowAdabModal] = useState(false);
    const [showMatchBreakdown, setShowMatchBreakdown] = useState(false);

    const isFastResponder = useMemo(() => {
        if (profile?.isOnline) return true;
        if (!profile?.lastActive) return false;
        const activeDate = profile.lastActive?.toDate ? profile.lastActive.toDate() : new Date(profile.lastActive);
        return (Date.now() - activeDate.getTime()) < (48 * 60 * 60 * 1000); // 48 hours
    }, [profile?.isOnline, profile?.lastActive]);

    useEffect(() => {
        fetch('/api/admin/open-chat')
            .then(res => res.json())
            .then(data => {
                if (data?.settings) setOpenChatData(data.settings);
            })
            .catch(() => {});

        const unsub = onSnapshot(doc(db, 'system_settings', 'chat_window'), (snap) => {
            if (snap.exists()) {
                setOpenChatData(snap.data());
            } else {
                setOpenChatData(null);
            }
        });
        return () => unsub();
    }, []);

    const isOpenChatActive = !!openChatData?.isOpenChatActive && (!openChatData.expiresAt || new Date(openChatData.expiresAt).getTime() > Date.now());
    const [requestSent, setRequestSent] = useState(false);
    const [rejectCount, setRejectCount] = useState(0);
    const [isMyProfileVerified, setIsMyProfileVerified] = useState(false);
    const [actionLoading, setActionLoading] = useState(false);
    const [isIncoming, setIsIncoming] = useState(false);
    const [viewerItsNumber, setViewerItsNumber] = useState('');
    const [viewerProfile, setViewerProfile] = useState<any>(null);
    const [showInterestModal, setShowInterestModal] = useState(false);
    const [icebreaker, setIcebreaker] = useState('');
    const [activePhotoIdx, setActivePhotoIdx] = useState(0);
    const [showLightbox, setShowLightbox] = useState(false);
    const [isPlayingVoice, setIsPlayingVoice] = useState(false);
    const [audioInstance, setAudioInstance] = useState<HTMLAudioElement | null>(null);

    useEffect(() => {
        const fetchAllData = async () => {
            try {
                let meData: any = null;
                if (user) {
                    const meDoc = await getDoc(doc(db, 'users', user.uid));
                    if (meDoc.exists()) {
                        meData = meDoc.data();
                        setViewerProfile(meData);
                        setIsMyProfileVerified(meData.status === 'verified' || meData.status === 'approved' || meData.isItsVerified === true);
                        setViewerItsNumber(meData.itsNumber || '');
                    }
                }

                    if (id) {
                        let profileData: any = null;
                        const profileDoc = await getDoc(doc(db, 'users', id));
                        if (profileDoc.exists()) profileData = profileDoc.data();
                        if (!profileData) { toast.error('Profile not found'); router.push('/'); return; }

                        // Check gender compatibility (same-gender viewing prevention)
                        const isImpersonatingSession = typeof window !== 'undefined' ? sessionStorage.getItem('impersonate_user_id') : null;
                        if (user && meData && user.uid !== id && meData.role !== 'admin' && !isImpersonatingSession) {
                            const myGender = (meData.gender || '').toLowerCase().trim();
                            const theirGender = (profileData.gender || '').toLowerCase().trim();
                            if (myGender && theirGender && myGender === theirGender) {
                                toast.error('Same-gender candidate profiles cannot be viewed.');
                                router.push('/');
                                return;
                            }
                        }

                        setProfile(profileData);

                    if (user) {
                        // Check request status
                        const qOut = query(collection(db, 'rishta_requests'), where('from', '==', user.uid), where('to', '==', id));
                        const qIn = query(collection(db, 'rishta_requests'), where('from', '==', id), where('to', '==', user.uid));
                        const [sOut, sIn] = await Promise.all([getDocs(qOut), getDocs(qIn)]);
                        let active = false; let rejects = 0; let status: string | null = null;
                        let incoming = false;
                        const check = (d: any, isInc: boolean) => {
                            const s = d.data().status;
                            if (s === 'rejected' || s === 'ended') { rejects++; }
                            else { active = true; status = s; incoming = isInc; }
                        };
                        sOut.forEach(d => check(d, false)); 
                        sIn.forEach(d => check(d, true));
                        
                        setIsIncoming(active && incoming);
                        setRequestSent(active && !incoming); 
                        setRejectCount(rejects); 
                        setRequestStatus(status);

                        // 👁️ Record Profile View (if not me and NOT impersonating)
                        const isImpersonating = typeof window !== 'undefined' ? sessionStorage.getItem('impersonate_user_id') : null;
                        
                        if (user.uid !== id && meData && !isImpersonating) {
                            const viewRef = collection(db, 'profile_views');
                            const viewKey = `${user.uid}_${id}`;
                            addDoc(viewRef, {
                                viewerId: user.uid,
                                viewerName: meData.name || 'Anonymous',
                                viewerLibasUrl: meData.libasImageUrl || null,
                                profileId: id,
                                timestamp: serverTimestamp(),
                                viewKey: viewKey
                            }).catch(e => console.error("Error logging profile view", e));

                            // Increment view count on target profile
                            updateDoc(doc(db, 'users', id), {
                                viewsCount: increment(1)
                            }).catch(() => {});
                        }
                    }
                }
            } catch (e) {
                toast.error('Failed to load profile');
            } finally {
                setLoading(false);
            }
        };
        fetchAllData();
    }, [user, id, router]);

    const isAccepted = requestStatus === 'accepted';
    const isFemale = profile?.gender === 'female';
    const canZoom = profile && (profile.isBlurSecurityEnabled === false || isAccepted || !isFemale);

    // 🔒 Hide female surname until accepted
    const displayName = (() => {
        if (!profile) return '';
        const isFemale = profile.gender === 'female';
        if (isFemale && !isAccepted) {
            // Show only first name
            const firstName = profile.firstName || profile.name?.split(' ')[0] || profile.name || '';
            return `${firstName} ●●●●`;
        }
        return profile.name || profile.firstName || '';
    })();

    const photos = [
        profile?.libasImageUrl, 
        profile?.extraImageUrl,
        (profile?.isPhotoVerified || profile?.selfieStatus === 'verified' ? profile?.selfieImageUrl : null)
    ].filter(Boolean) as string[];
    const currentPhoto = photos[activePhotoIdx] || null;
    const age = profile?.dob ? Math.floor((Date.now() - new Date(profile.dob).getTime()) / 31557600000) : null;

    // 🤖 AI Compatibility Engine
    const matchScore = useMemo(() => {
        if (!viewerProfile || !profile || user?.uid === id) return null;
        return computeMatchScore(viewerProfile, profile);
    }, [viewerProfile, profile, id, user?.uid]);

    const sharedPolls = useMemo(() => {
        if (!viewerProfile?.pollResponses || !profile?.pollResponses) return [];
        const list: { emoji: string; label: string }[] = [];
        COMPATIBILITY_POLLS.forEach(p => {
            const myAns = viewerProfile.pollResponses?.[p.id];
            const theirAns = profile.pollResponses?.[p.id];
            if (myAns && theirAns && myAns === theirAns) {
                const opt = p.options.find(o => o.id === myAns);
                if (opt) {
                    list.push({ emoji: opt.emoji, label: opt.label });
                }
            }
        });
        return list;
    }, [viewerProfile?.pollResponses, profile?.pollResponses]);

    // 💌 Icebreaker Content Validation
    const icebreakerError = useMemo(() => {
        if (!icebreaker) return null;
        if (icebreaker.length > 160) return "Message too long (max 160)";
        if (icebreaker.includes('@')) return "Email addresses are not allowed for security";
        const digits = icebreaker.replace(/\D/g, '');
        if (digits.length >= 8) return "Phone numbers/Contact info not allowed";
        const linkPattern = /(?:www\.|https?:\/\/|[a-z0-9]+\.[a-z]{2,})/i;
        if (linkPattern.test(icebreaker)) return "Website links are not allowed";
        return null;
    }, [icebreaker]);

    const toggleVoicePlay = () => {
        if (!profile?.voiceIntroUrl) return;

        if (isPlayingVoice) {
            audioInstance?.pause();
            setIsPlayingVoice(false);
        } else {
            if (audioInstance) {
                audioInstance.play();
                setIsPlayingVoice(true);
            } else {
                const audio = new Audio(profile.voiceIntroUrl);
                audio.onended = () => setIsPlayingVoice(false);
                audio.play();
                setAudioInstance(audio);
                setIsPlayingVoice(true);
            }
        }
    };

    // 🔊 Liquid Voice Intro - Autoplay with Gentle Delay
    useEffect(() => {
        if (profile?.voiceIntroUrl && !loading) {
            const timer = setTimeout(() => {
                // Only autoplay if nothing is playing already
                if (!audioInstance) {
                    const audio = new Audio(profile.voiceIntroUrl);
                    audio.onended = () => setIsPlayingVoice(false);
                    audio.play()
                        .then(() => {
                            setAudioInstance(audio);
                            setIsPlayingVoice(true);
                        })
                        .catch(e => {
                            console.log("Autoplay blocked by browser policy - user interaction required");
                            // Fallback: the play button is already visible and functional
                        });
                }
            }, 1200); // 1.2s delay for visual immersion first
            return () => clearTimeout(timer);
        }
    }, [profile?.voiceIntroUrl, loading]);

    // Cleanup audio on unmount
    useEffect(() => {
        return () => {
            if (audioInstance) {
                audioInstance.pause();
                audioInstance.src = "";
            }
        };
    }, [audioInstance]);

    const handleSendRequest = () => {
        if (!user || !id) return;
        if (!isMyProfileVerified) { toast.error('Your ITS must be verified before sending requests'); return; }
        setShowInterestModal(true);
    };

    const executeRequestSubmission = async () => {
        if (!user || !id) return;
        if (icebreakerError) { toast.error(icebreakerError); return; }

        try {
            setActionLoading(true);
            const spamQ = query(collection(db, 'rishta_requests'), where('from', '==', user.uid));
            const spamSnap = await getDocs(spamQ);
            let recent = 0; const cutoff = Date.now() - 86400000;
            spamSnap.forEach(d => {
                const ts = d.data().timestamp?.toDate?.()?.getTime?.() || 0;
                if (ts > cutoff) recent++;
            });
            if (recent >= 20) { toast.error('Max 20 requests per 24 hours', { icon: '🛡️' }); return; }

            const isImpersonating = typeof window !== 'undefined' ? sessionStorage.getItem('impersonate_user_id') : null;

            await addDoc(collection(db, 'rishta_requests'), {
                from: user.uid, to: id, status: 'pending_response',
                icebreaker: icebreaker || '', 
                timestamp: serverTimestamp(),
            });

            // Increment interest count on target profile (only if not admin/impersonating)
            if (!isImpersonating) {
                await updateDoc(doc(db, 'users', id), {
                    interestsCount: increment(1)
                }).catch(() => {});
            }

            if (profile?.email) {
                notifyInterestSent({
                    senderName: user.displayName || user.email || 'A Participant',
                    senderEmail: user.email || '',
                    recipientEmail: profile.email,
                    recipientName: displayName,
                }).catch(() => { });

                // --- 🔔 In-App Notification to Recipient ---
                await addDoc(collection(db, 'users', id, 'notifications'), {
                    type: 'interest_received',
                    title: 'NEW INTEREST REQUEST',
                    message: `${user.displayName || 'A Candidate'} has sent you an interest request. Login to your dashboard to review.`,
                    isRead: false,
                    createdAt: serverTimestamp()
                });
            }

            // 🔔 Real-Time Web & App Push Notification to Recipient
            fetch('/api/notify/push', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    targetUserId: id,
                    title: '💌 New Rishta Interest Request',
                    body: `${user.displayName || 'A Candidate'} has expressed interest in your profile on 53DBohraRishta.`,
                    url: '/?tab=requests'
                })
            }).catch(() => {});

            setRequestSent(true);
            toast.success('Interest request sent!');
            setShowInterestModal(false);
        } catch (e: any) {
            toast.error('Failed: ' + e.message);
        } finally {
            setActionLoading(false);
        }
    };

    if (loading) return (
        <div className="min-h-screen bg-[#F9FAFB] flex items-center justify-center">
            <Loader2 className="w-10 h-10 text-[#881337] animate-spin" />
        </div>
    );

    if (!profile) return (
        <div className="min-h-screen bg-[#F9FAFB] flex items-center justify-center text-gray-400 font-bold">Profile Not Found</div>
    );

    const isDeactivated = profile.status === 'deactivated';
    const isSelfView = user && user.uid === profile.id;
    const isAdminView = viewerProfile?.role === 'admin';

    if (isDeactivated && !isSelfView && !isAdminView) return (
        <div className="min-h-screen bg-[#F9FAFB] flex flex-col items-center justify-center text-gray-400 font-bold p-6 text-center">
            <div className="w-16 h-16 bg-rose-50 rounded-full flex items-center justify-center mb-4 text-[#881337] shadow-inner">
                <ShieldCheck className="w-8 h-8 text-[#881337] animate-pulse" />
            </div>
            <p className="text-gray-600 text-lg font-black font-serif">{t("Profile Deactivated")}</p>
            <p className="text-gray-400 text-xs mt-1 max-w-sm leading-relaxed">{t("This candidate profile has been temporarily deactivated by the user.")}</p>
        </div>
    );

    const { jamaat, location, hizratLocation, libasImageUrl, extraImageUrl, gender,
        hobbies, partnerQualities, bio, isItsVerified, heightFeet, heightInch,
        maritalStatus, educationDetails, education, professionType, fatherName,
        motherName, city, state, country, mobile, mobileCode, email, dob,
        siblings, noOfChildren, citizenOf, ancestralWatan, address,
        hifzStatus, completedUpto, serviceType, employmentDetails, isPhotoVerified } = profile || {};

    if (!user) {
        return (
            <div className="min-h-screen bg-[#fcf8f9] flex flex-col items-center select-none pb-24">
                {/* 🏰 High-Definition Branding Header */}
                <div className="w-full bg-gradient-to-b from-[#881337] to-[#70102d] pt-20 pb-24 text-center relative overflow-hidden border-b-[6px] border-[#D4AF37] shadow-2xl">
                    <div className="absolute inset-0 opacity-10 pointer-events-none">
                        <div className="absolute top-0 right-0 w-80 h-80 bg-white/20 rounded-full blur-[100px] -tr-32 -tt-32" />
                        <div className="absolute bottom-0 left-0 w-80 h-80 bg-[#D4AF37]/30 rounded-full blur-[100px] -bl-32 -bb-32" />
                    </div>

                    <p className="relative z-10 text-[10px] font-black tracking-[1em] text-white/40 uppercase mb-10">www.53dbohrarishta.in</p>
                    
                    {/* Iconic 53 Badge */}
                    <div className="relative w-28 h-28 mx-auto mb-10 flex items-center justify-center z-10">
                        <div className="absolute inset-0 bg-[#D4AF37]/40 rounded-full blur-3xl animate-pulse scale-150" />
                        <div className="relative w-28 h-28 rounded-full border-[4px] border-[#D4AF37] bg-white flex items-center justify-center shadow-[0_20px_50px_rgba(0,0,0,0.5)]">
                            <span className="text-6xl font-black text-[#D4AF37] font-serif tracking-tighter">53</span>
                        </div>
                    </div>

                    <h1 className="relative z-10 text-6xl font-black tracking-tight mb-4 text-white font-serif drop-shadow-2xl">
                        DBohra<span className="text-[#D4AF37]">Rishta</span>
                    </h1>

                    <div className="relative z-10 flex flex-col items-center gap-4 mt-4">
                        <div className="h-[2px] w-32 bg-white/30" />
                        <p className="text-[14px] font-sans font-black tracking-[0.7em] uppercase text-[#D4AF37] drop-shadow-lg">Intelligence • Heritage • Trust</p>
                    </div>
                </div>

                {/* 📜 The Digital Masterpiece Card (Preview) */}
                <div className="w-full max-w-[580px] -mt-16 bg-white rounded-[4rem] shadow-[0_60px_120px_-20px_rgba(136,19,55,0.3)] border border-white/50 overflow-hidden relative group p-1 z-30 ring-[12px] ring-white/30 backdrop-blur-md">
                    <div className="p-10 md:p-14 relative z-10 bg-white rounded-[3.8rem]">
                        
                        {/* Status Label (Bio Preview) */}
                        <div className="flex items-center justify-center gap-6 mb-12">
                            <div className="h-[1.5px] flex-1 bg-gradient-to-r from-transparent to-[#D4AF37]/40" />
                            <h2 className="text-[16px] font-black uppercase tracking-[0.6em] text-[#881337] italic">Profile Preview</h2>
                            <div className="h-[1.5px] flex-1 bg-gradient-to-l from-transparent to-[#D4AF37]/40" />
                        </div>

                        <div className="flex flex-col md:flex-row gap-12 mb-14">
                            {/* Dominant Portrait (Safety Blurred) */}
                            <div className="w-56 h-72 mx-auto md:mx-0 rounded-[50px] overflow-hidden shadow-[0_40px_80px_-15px_rgba(136,19,55,0.3)] shrink-0 relative bg-gray-50 border-[6px] border-rose-50/50">
                                {profile.libasImageUrl ? (
                                    <img src={profile.libasImageUrl} className="w-full h-full object-cover blur-[12px] scale-110 opacity-60 grayscale-[0.3]" />
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center text-gray-200"><User size={80} /></div>
                                )}
                                <div className="absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-transparent" />
                                <div className="absolute top-4 left-0 right-0 px-4">
                                    <div className="px-3 py-1.5 bg-white/90 backdrop-blur-md rounded-xl text-[9px] font-black text-[#881337] uppercase tracking-widest text-center shadow-lg border border-rose-100/50">LOCKED FOR PRIVACY</div>
                                </div>
                            </div>

                            <div className="flex-1 pt-4 text-center md:text-left">
                                <h2 className="text-4xl font-black text-black font-serif mb-4 leading-tight italic">
                                    {profile.name?.split(' ')[0] || 'Member'} ●●●●
                                </h2>
                                <div className="inline-flex items-center gap-3 px-5 py-2 rounded-full bg-emerald-50 text-emerald-800 border-2 border-emerald-100 mb-8 shadow-md">
                                    <ShieldCheck size={18} className="fill-emerald-800/10 text-emerald-600" />
                                    <span className="text-[11px] font-black uppercase tracking-widest">ITS Verified Profile</span>
                                </div>
                                
                                <div className="space-y-6">
                                    <div className="grid grid-cols-2 gap-5 text-center">
                                        <div className="flex flex-col p-4 bg-gray-50 rounded-[2rem] border-b-4 border-gray-100/50 shadow-inner">
                                            <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-2">Age</span>
                                            <span className="text-lg font-black text-[#881337]">{profile.dob ? `${new Date().getFullYear() - new Date(profile.dob).getFullYear()} Yrs` : 'N/A'}</span>
                                        </div>
                                        <div className="flex flex-col p-4 bg-gray-50 rounded-[2rem] border-b-4 border-gray-100/50 shadow-inner">
                                            <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-2">Marital Status</span>
                                            <span className="text-lg font-black text-[#881337]">{profile.maritalStatus || 'Single'}</span>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-4 p-5 bg-[#fdf2f4]/40 rounded-[2rem] border-2 border-rose-100/30 shadow-sm">
                                        <div className="w-10 h-10 rounded-2xl bg-[#881337] flex items-center justify-center text-white shadow-lg"><MapPin size={20} /></div>
                                        <div className="flex flex-col text-left">
                                            <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Base Location</span>
                                            <span className="text-[14px] font-black text-black leading-tight uppercase truncate max-w-[180px]">{profile.location || profile.hizratLocation || profile.city || 'Confidential'}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* High-Contrast Bio Preview */}
                        <div className="mb-12 p-8 bg-[#fdf2f4]/60 rounded-[40px] border-l-[12px] border-[#881337] shadow-xl relative overflow-hidden group-hover:scale-[1.02] transition-transform duration-500">
                            <div className="absolute top-0 right-0 p-10 opacity-[0.03] pointer-events-none group-hover:rotate-12 transition-transform duration-1000">
                                <Sparkles size={120} />
                            </div>
                            <p className="text-[20px] leading-relaxed italic font-serif text-black font-black text-center relative z-10 antialiased">
                                &ldquo;{profile.bio && profile.bio.length > 200 ? `${profile.bio.substring(0, 200)}...` : profile.bio || "Searching for a compatible soulmate based on mutual respect for deen, tradition, and family values."}&rdquo;
                            </p>
                        </div>

                        {/* Executive CTA Block */}
                        <div className="text-center pt-8 border-t-2 border-gray-100 mt-4">
                             <div className="inline-flex items-center gap-3 px-6 py-3 bg-amber-50 rounded-2xl text-amber-800 border-2 border-amber-200 mb-10 mx-auto shadow-md animate-pulse">
                                <Lock size={18} className="fill-amber-800/10 text-amber-600" />
                                <span className="text-[12px] font-black uppercase tracking-widest">Access Full Details (Private)</span>
                            </div>
                            
                            <h3 className="text-3xl font-black text-[#881337] font-serif mb-4 italic leading-tight">Proceed to Full Disclosure?</h3>
                            <p className="text-gray-500 text-[15px] mb-12 max-w-[380px] mx-auto leading-relaxed font-bold">
                                Contact details, ancestral Watans, and detailed educational history are exclusively available to verified members only.
                            </p>

                            <button 
                                onClick={() => router.push('/login')}
                                className="w-full py-6 bg-gradient-to-r from-[#881337] to-[#500b1d] text-white rounded-[2rem] font-black text-[15px] uppercase tracking-[0.3em] shadow-[0_30px_60px_-15px_rgba(80,11,29,0.5)] hover:shadow-[0_40px_80px_-15px_rgba(80,11,29,0.6)] active:scale-[0.97] transition-all flex items-center justify-center gap-4 group"
                            >
                                <Sparkles size={24} className="group-hover:rotate-12 transition-transform" />
                                Unlock Official BioData
                            </button>
                            
                            <p className="mt-10 text-[13px] text-gray-400 font-black uppercase tracking-widest">
                                Not registered? <button onClick={() => router.push('/login')} className="text-[#D4AF37] border-b-2 border-[#D4AF37]/50 hover:border-[#D4AF37] pb-1 transition-all">Join the Community</button>
                            </p>
                        </div>
                    </div>
                </div>

                {/* Eternal Branding Footer */}
                <div className="mt-20 text-center opacity-40 group cursor-default">
                    <div className="flex items-center justify-center gap-6 mb-4">
                        <div className="h-[1px] w-16 bg-[#881337]/50" />
                        <p className="text-[14px] font-black text-[#881337] uppercase tracking-[0.6em] group-hover:tracking-[1em] transition-all duration-700">
                            53DBOHRARISHTA.IN
                        </p>
                        <div className="h-[1px] w-16 bg-[#881337]/50" />
                    </div>
                    <p className="text-[11px] text-[#881337] font-black tracking-widest">Trusted Heritage & Matrimonial Hub</p>
                </div>
            </div>
        );
    }


    const handleDeclineWithAdab = async (reason: string) => {
        if (!user || !id) return;
        const q = query(collection(db, 'rishta_requests'), where('from', '==', id), where('to', '==', user.uid), where('status', '==', 'pending_response'));
        const snap = await getDocs(q);
        if (!snap.empty) {
            const reqId = snap.docs[0].id;
            setActionLoading(true);
            try {
                await updateDoc(doc(db, 'rishta_requests', reqId), { 
                    status: 'rejected',
                    rejectionReason: reason,
                    declinedAt: serverTimestamp()
                });
                notifyInterestDeclined({
                    declinerName: user?.displayName || 'Candidate',
                    declinerEmail: user?.email || '',
                    requesterName: profile?.name || 'Candidate',
                    requesterEmail: profile?.email || '',
                    declineMessage: reason
                }).catch(e => console.error('Email error:', e));
                toast.success('Dignified closure sent with deeni adab.');
                setRequestStatus('rejected');
                setIsIncoming(false);
                setShowAdabModal(false);
            } catch (err: any) {
                toast.error('Failed to decline: ' + err.message);
            } finally { 
                setActionLoading(false); 
            }
        }
    };

    return (
        <div className="min-h-screen bg-[#F9FAFB]">
            {/* Impersonation Banner */}
            {typeof window !== 'undefined' && sessionStorage.getItem('impersonate_user_id') && (
                <div className="bg-red-600 text-white px-4 py-2 text-center text-[10px] font-black uppercase tracking-[0.2em] flex items-center justify-center gap-4 shadow-inner sticky top-0 z-[100]">
                    <span className="flex items-center gap-2">
                        <ShieldCheck className="w-3 h-3" /> IMPERSONATION MODE ACTIVE
                    </span>
                    <button 
                        onClick={() => {
                            sessionStorage.removeItem('impersonate_user_id');
                            window.location.href = '/admin/users';
                        }}
                        className="bg-white text-red-600 px-3 py-1 rounded-full font-black hover:bg-red-50 transition-colors"
                    >
                        Return to Admin
                    </button>
                </div>
            )}

            {/* Sticky Nav */}
            <div className={`bg-white border-b border-gray-100 shadow-sm sticky top-0 z-40 ${typeof window !== 'undefined' && sessionStorage.getItem('impersonate_user_id') ? 'mt-0' : ''}`}>
                <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
                    <button 
                        onClick={() => {
                            if (fromSoulSync) {
                                router.push('/?tab=soulsync');
                            } else if (fromChat) {
                                router.push(`/?tab=messages&directChat=${id}`);
                            } else {
                                router.back();
                            }
                        }} 
                        className="flex items-center gap-1.5 text-gray-600 hover:text-[#881337] font-bold transition-colors text-sm shrink-0"
                    >
                        <ArrowLeft className="w-4 h-4" /> 
                        <span>{fromSoulSync ? '← Return to SoulSync Alignment ✨' : fromChat ? 'Back to Chat' : 'Back'}</span>
                    </button>
                    <p className="font-serif font-bold text-[#881337] truncate">Profile Details</p>
                    {(isOpenChatActive || isAccepted) ? (
                        <button
                            onClick={() => router.push(`/?tab=messages&directChat=${id}`)}
                            className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 active:scale-95 text-white text-xs font-black px-4 py-2 rounded-full shadow-md flex items-center gap-1.5 transition-all shrink-0 animate-pulse"
                        >
                            <MessageCircle className="w-3.5 h-3.5" /> 
                            <span>{fromChat ? 'Return to Chat' : 'Chat Now'}</span>
                        </button>
                    ) : (
                        <div className="w-16 shrink-0" />
                    )}
                </div>
            </div>

            {fromSoulSync && (
                <div className="bg-gradient-to-r from-amber-500 via-[#881337] to-[#4c0519] text-white text-xs font-bold py-2.5 px-4 text-center flex flex-wrap items-center justify-center gap-2 shadow-sm sticky top-14 z-30">
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    <span>You are reviewing an alignment from today&apos;s SoulSync 8:00 PM Drop</span>
                    <button
                        onClick={() => router.push('/?tab=soulsync')}
                        className="ml-2 bg-white/20 hover:bg-white/30 text-white text-[10px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider transition-all cursor-pointer"
                    >
                        ← Return to Card
                    </button>
                </div>
            )}

            <main className="max-w-2xl mx-auto px-3 py-5 pb-16">
                <div className="bg-white rounded-2xl shadow-lg border border-gray-100 overflow-hidden">

                    {/* ── HERO PHOTO ── */}
                    <div className="relative h-80 bg-gray-200 overflow-hidden">
                        {currentPhoto ? (
                            <>
                                <img
                                    src={currentPhoto}
                                    alt="Profile"
                                    onClick={() => { if (canZoom) setShowLightbox(true); }}
                                    className={`absolute inset-0 w-full h-full object-cover transition-all duration-500
                                        ${canZoom ? 'cursor-zoom-in filter-none scale-100' : 'blur-[5px] scale-105'}`}
                                />
                                {/* Dark overlay reinforces blur privacy effect */}
                                {!canZoom && (
                                    <div className="absolute inset-0 bg-black/10 z-10 pointer-events-none" />
                                )}
                            </>
                        ) : (
                            <div className="absolute inset-0 bg-gradient-to-br from-gray-200 to-gray-300 flex items-center justify-center">
                                <span className="text-6xl opacity-30">👤</span>
                            </div>
                        )}

                        {/* Gradient overlay */}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent z-20 pointer-events-none" />

                        {/* Top badges */}
                        <div className="absolute top-3 left-3 z-30 flex flex-col items-start gap-2">
                            {!canZoom && currentPhoto && (
                                <div className="bg-black/60 backdrop-blur-md rounded-full px-2.5 py-1 flex items-center gap-1.5 shadow border border-white/20">
                                    <ShieldCheck className="w-3 h-3 text-white/90" />
                                    <span className="text-white text-[9px] font-bold whitespace-nowrap uppercase tracking-wider">Unlocks after acceptance</span>
                                </div>
                            )}
                        </div>

                        {/* Top badges */}
                        <div className="absolute top-3 right-3 z-30 flex flex-col items-end gap-2">
                            {isItsVerified && (
                                <div className="flex items-center gap-1 bg-gradient-to-r from-[#D4AF37] to-[#B38F00] text-white text-[10px] font-black px-2.5 py-1 rounded-full shadow border border-white/30">
                                    <ShieldCheck className="w-3 h-3" /> ITS Verified
                                </div>
                            )}
                            {isAccepted && (
                                <div className="flex items-center gap-1 bg-[#D4AF37] text-white text-[10px] font-black px-2.5 py-1 rounded-full shadow">
                                    ✓ Connection Accepted
                                </div>
                            )}
                        </div>

                        {/* Name overlay */}
                        <div className="absolute bottom-0 left-0 right-0 z-30 px-5 pb-4">
                            <div className="flex items-end justify-between gap-2">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <h1 className="text-white font-black text-2xl font-serif leading-tight drop-shadow">
                                            {displayName}{age ? `, ${age}` : ''}
                                        </h1>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2 mt-2">
                                        <div className="bg-[#D4AF37]/20 backdrop-blur-sm border border-white/20 px-2.5 py-1 rounded-lg">
                                            <p className="text-white text-[11px] font-black uppercase tracking-widest leading-none">
                                                {jamaat || city || 'Bohra Community'} • {location || hizratLocation || 'Global'}
                                            </p>
                                        </div>
                                        {matchScore !== null && (
                                            <button
                                                type="button"
                                                onClick={() => setShowMatchBreakdown(true)}
                                                title="Tap to see compatibility breakdown"
                                                className="bg-emerald-500/25 hover:bg-emerald-500/40 active:scale-95 transition-all backdrop-blur-sm border border-emerald-400/40 px-2.5 py-1 rounded-lg flex items-center gap-1.5 shadow-lg cursor-pointer"
                                            >
                                                <Heart className="w-2.5 h-2.5 text-emerald-300 fill-emerald-300" />
                                                <span className="text-emerald-50 text-[10px] font-black uppercase tracking-widest leading-none">
                                                    {matchScore}% Match ⓘ
                                                </span>
                                            </button>
                                        )}
                                        {isPhotoVerified && (
                                            <div className="bg-blue-500/20 backdrop-blur-sm border border-blue-400/30 px-2.5 py-1 rounded-lg flex items-center gap-1.5 shadow-lg">
                                                <ShieldCheck className="w-2.5 h-2.5 text-blue-300 fill-blue-300" />
                                                <p className="text-blue-50 text-[10px] font-black uppercase tracking-widest leading-none">
                                                    Selfie Verified
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Gallery dots */}
                            {photos.length > 1 && (
                                <div className="absolute bottom-16 left-0 right-0 flex justify-center gap-2 z-30">
                                    {photos.map((_, idx) => (
                                        <button key={idx} onClick={() => setActivePhotoIdx(idx)}
                                            className={`w-2 h-2 rounded-full transition-all ${activePhotoIdx === idx ? 'bg-[#D4AF37] w-4' : 'bg-white/50 hover:bg-white'}`} />
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* ── DETAILS ── */}
                    <div className="p-4 flex flex-col gap-4">
                        {/* Premium Highlights Section */}
                        <div className="flex flex-wrap gap-2.5 py-1">
                            {isFastResponder && (
                                <div className="flex items-center gap-2 bg-gradient-to-r from-amber-50 to-yellow-50 text-amber-900 px-3 py-1.5 rounded-xl border border-amber-200 shadow-sm animate-in zoom-in duration-300">
                                    <div className="w-5 h-5 bg-amber-500 text-white rounded-full flex items-center justify-center text-[10px]">⚡</div>
                                    <span className="text-[10px] font-black uppercase tracking-widest leading-none">Fast Responder ⚡</span>
                                </div>
                            )}
                            {bio?.toLowerCase().includes('hafiz') && (
                                <div className="flex items-center gap-2 bg-emerald-50 text-emerald-800 px-3 py-1.5 rounded-xl border border-emerald-100 shadow-sm animate-in zoom-in duration-300">
                                    <div className="w-5 h-5 bg-emerald-500 text-white rounded-full flex items-center justify-center text-[10px]">✨</div>
                                    <span className="text-[10px] font-black uppercase tracking-widest leading-none">Holy Quran Hafiz</span>
                                </div>
                            )}
                            {(education?.toLowerCase().includes('graduate') || education?.toLowerCase().includes('mba') || education?.toLowerCase().includes('master')) && (
                                <div className="flex items-center gap-2 bg-blue-50 text-blue-800 px-3 py-1.5 rounded-xl border border-blue-100 shadow-sm animate-in zoom-in duration-300 delay-75">
                                    <div className="w-5 h-5 bg-blue-500 text-white rounded-full flex items-center justify-center text-[10px]">🎓</div>
                                    <span className="text-[10px] font-black uppercase tracking-widest leading-none">Highly Educated</span>
                                </div>
                            )}
                            {(city?.toLowerCase().includes('mumbai') || jamaat?.toLowerCase().includes('mumbai')) && (
                                <div className="flex items-center gap-2 bg-rose-50 text-rose-800 px-3 py-1.5 rounded-xl border border-rose-100 shadow-sm animate-in zoom-in duration-300 delay-100">
                                    <div className="w-5 h-5 bg-rose-500 text-white rounded-full flex items-center justify-center text-[10px]">📍</div>
                                    <span className="text-[10px] font-black uppercase tracking-widest leading-none">Mumbai Based</span>
                                </div>
                            )}
                            {bio?.toLowerCase().includes('settled') && (
                                <div className="flex items-center gap-2 bg-amber-50 text-amber-800 px-3 py-1.5 rounded-xl border border-amber-100 shadow-sm animate-in zoom-in duration-300 delay-150">
                                    <div className="w-5 h-5 bg-amber-500 text-white rounded-full flex items-center justify-center text-[10px]">💰</div>
                                    <span className="text-[10px] font-black uppercase tracking-widest leading-none">Well Settled</span>
                                </div>
                            )}
                        </div>

                        {/* 🔊 Voice Intro Playback */}
                        {profile?.voiceIntroUrl && (
                            <div 
                                onClick={toggleVoicePlay}
                                className={`flex items-center gap-4 px-5 py-4 rounded-2xl border transition-all cursor-pointer active:scale-95 shadow-sm
                                ${isPlayingVoice ? 'bg-[#881337] border-[#881337] text-white' : 'bg-rose-50 border-rose-100 text-[#881337] hover:bg-rose-100'}`}
                            >
                                <div className={`w-10 h-10 rounded-full flex items-center justify-center ${isPlayingVoice ? 'bg-white/20' : 'bg-[#881337] text-white'}`}>
                                    {isPlayingVoice ? (
                                        <Pause className="w-5 h-5" />
                                    ) : (
                                        <div className="flex items-center gap-0.5">
                                            <div className="w-0.5 h-3 bg-white rounded-full animate-[bounce_1s_infinite]" />
                                            <div className="w-0.5 h-4 bg-white rounded-full animate-[bounce_1.2s_infinite]" />
                                            <div className="w-0.5 h-3 bg-white rounded-full animate-[bounce_0.8s_infinite]" />
                                        </div>
                                    )}
                                </div>
                                <div className="flex flex-col flex-1">
                                    <span className={`text-[10px] font-black uppercase tracking-wider ${isPlayingVoice ? 'text-white/80' : 'text-[#881337]/60'}`}>
                                        {isPlayingVoice ? 'Now Playing' : 'Voice Introduction'}
                                    </span>
                                    <span className="text-sm font-black">Listen to {profile.name?.split(' ')[0]}'s Intro</span>
                                </div>
                                {isPlayingVoice && (
                                    <div className="flex items-center gap-1 px-3 py-1 bg-white/10 rounded-full">
                                        <Volume2 className="w-3.5 h-3.5 animate-pulse" />
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Bio / Tagline */}
                        {bio && (
                            <div className="bg-[#D4AF37]/5 border-l-4 border-[#D4AF37] p-4 rounded-r-2xl relative overflow-hidden">
                                <div className="absolute top-0 right-0 p-2 opacity-10">
                                    <Sparkles className="w-10 h-10 text-[#D4AF37]" />
                                </div>
                                <p className="text-sm text-[#881337] font-serif italic leading-relaxed relative z-10 font-medium">
                                    "{bio}"
                                </p>
                            </div>
                        )}

                        {/* Info grid — always visible, matches DiscoveryCard EXACTLY */}
                        <div className="bg-gradient-to-br from-rose-50/50 via-white to-amber-50/40 rounded-2xl p-4 border border-rose-200/70 shadow-sm">
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3">
                                {[
                                    { label: 'Education', value: completedUpto || education || educationDetails },
                                    { label: 'Profession', value: professionType },
                                    { label: 'Marital', value: maritalStatus || 'Single' },
                                    { label: 'Height', value: heightFeet ? `${heightFeet}'${heightInch || '0'}"` : null },
                                    { label: 'City', value: city || location || hizratLocation },
                                    { label: 'DOB', value: dob },
                                ].filter(d => d.value).map(d => (
                                    <div key={d.label} className="min-w-0">
                                        <p className="text-[9px] font-black text-[#881337]/70 uppercase tracking-wider leading-none">{d.label}</p>
                                        <p className="text-xs font-bold text-gray-800 break-words leading-snug mt-0.5">{d.value}</p>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Parents & Family Details */}
                        {(fatherName || motherName || siblings || noOfChildren || citizenOf || ancestralWatan) && (isAccepted || gender !== 'female') && (
                            <div className="bg-rose-50/50 rounded-xl px-3 py-3 border border-rose-100/50 space-y-2">
                                <div>
                                    <p className="text-[8px] font-bold text-gray-400 uppercase tracking-wider mb-0.5">Parents</p>
                                    <p className="text-xs font-semibold text-gray-600">
                                        Father: <span className="text-[#881337]">{fatherName || 'N/A'}</span>
                                        {' '}&nbsp;|&nbsp;{' '}
                                        Mother: <span className="text-[#881337]">{motherName || 'N/A'}</span>
                                    </p>
                                </div>
                                {(siblings || noOfChildren) && (
                                    <div className="flex gap-4 border-t border-rose-100/50 pt-2">
                                        {siblings && (
                                            <div>
                                                <p className="text-[8px] font-bold text-gray-400 uppercase tracking-wider">Siblings</p>
                                                <p className="text-xs font-semibold text-gray-600">{siblings}</p>
                                            </div>
                                        )}
                                        {noOfChildren && (
                                            <div>
                                                <p className="text-[8px] font-bold text-gray-400 uppercase tracking-wider">Children</p>
                                                <p className="text-xs font-semibold text-gray-600">{noOfChildren}</p>
                                            </div>
                                        )}
                                    </div>
                                )}
                                {(citizenOf || ancestralWatan) && (
                                    <div className="flex gap-4 border-t border-rose-100/50 pt-2">
                                        {citizenOf && (
                                            <div>
                                                <p className="text-[8px] font-bold text-gray-400 uppercase tracking-wider">Citizen Of</p>
                                                <p className="text-xs font-semibold text-gray-600">{citizenOf}</p>
                                            </div>
                                        )}
                                        {ancestralWatan && (
                                            <div>
                                                <p className="text-[8px] font-bold text-gray-400 uppercase tracking-wider">Ancestral Watan</p>
                                                <p className="text-xs font-semibold text-gray-600">{ancestralWatan}</p>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Education Deep Dive */}
                        {(educationDetails || hifzStatus) && (
                            <div className="bg-blue-50/50 rounded-xl px-3 py-2.5 border border-blue-100/50">
                                <p className="text-[8px] font-bold text-gray-400 uppercase tracking-wider mb-1">Education & Deeni Taleem</p>
                                {completedUpto && <p className="text-xs text-gray-700 font-bold mb-1">{completedUpto}</p>}
                                {educationDetails && <p className="text-xs text-gray-600 leading-relaxed mb-1">{educationDetails}</p>}
                                {hifzStatus && <p className="text-xs font-medium text-emerald-700 bg-emerald-100/50 inline-block px-1.5 py-0.5 rounded mt-1">Hifz: {hifzStatus}</p>}
                            </div>
                        )}

                        {/* Occupation Deep Dive */}
                        {(employmentDetails || serviceType) && (
                            <div className="bg-indigo-50/50 rounded-xl px-3 py-2.5 border border-indigo-100/50">
                                <p className="text-[8px] font-bold text-gray-400 uppercase tracking-wider mb-1">Occupation Details</p>
                                {serviceType && <p className="text-xs text-gray-700 font-bold mb-1">{serviceType}</p>}
                                {employmentDetails && <p className="text-xs text-gray-600 leading-relaxed">{employmentDetails}</p>}
                            </div>
                        )}

                        {/* Hobbies */}
                        {hobbies && (
                            <div className="bg-blue-50/50 rounded-xl px-3 py-2.5 border border-blue-100/50">
                                <p className="text-[8px] font-bold text-gray-400 uppercase tracking-wider mb-0.5">Hobbies & Interests</p>
                                <p className="text-xs text-gray-700 font-medium">{hobbies}</p>
                            </div>
                        )}

                        {/* Partner Preferences */}
                        {partnerQualities && (
                            <div className="bg-amber-50/50 rounded-2xl p-4 border border-amber-200/60 text-xs leading-relaxed my-1">
                                <p className="text-[10px] font-black text-[#881337] uppercase tracking-wider mb-1 flex items-center gap-1.5">
                                    <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" /> Partner Preferences
                                </p>
                                <p className="text-gray-700 italic font-medium leading-relaxed">"{partnerQualities}"</p>
                            </div>
                        )}

                        {/* General Contact Info (No Mobile/Email) */}
                        {address && (
                            <div className="bg-gray-50 rounded-xl px-3 py-2.5 border border-gray-100 mt-2">
                                <p className="text-[8px] font-bold text-gray-400 uppercase tracking-wider mb-1">General Info</p>
                                <p className="text-xs text-gray-600"><strong>Address:</strong> {address}</p>
                            </div>
                        )}

                        {/* Contact — only after accepted */}
                        {isAccepted && (
                            <div className="bg-emerald-50 rounded-xl px-3 py-3 border border-emerald-200 mt-2">
                                <p className="text-[8px] font-black text-emerald-700 uppercase tracking-wider mb-1.5">✓ Contact Details (Shared)</p>
                                {mobile && <p className="text-sm font-bold text-emerald-700">📞 {formatMobileDisplay(mobileCode, mobile)}</p>}
                                {email && <p className="text-sm font-bold text-emerald-700">✉️ {email}</p>}
                            </div>
                        )}

                        {/* Social Credibility: Male LinkedIn always visible if added; Instagram & Facebook visible after acceptance */}
                        {(() => {
                            const showLinkedin = Boolean((isAccepted || !isFemale) && profile?.linkedinUrl?.trim());
                            const showInstagram = Boolean(isAccepted && profile?.instagramHandle?.trim());
                            const showFacebook = Boolean(isAccepted && profile?.facebookName?.trim());
                            if (!showLinkedin && !showInstagram && !showFacebook) return null;
                            const linkedinHref = profile.linkedinUrl.trim().startsWith('http')
                                ? profile.linkedinUrl.trim()
                                : `https://${profile.linkedinUrl.trim()}`;
                            return (
                                <div className="bg-blue-50/60 rounded-xl px-3 py-3 border border-blue-100 mt-2 space-y-1.5">
                                    <p className="text-[8px] font-black text-blue-800 uppercase tracking-wider">Social Credibility</p>
                                    {showLinkedin && (
                                        <p className="text-xs font-bold text-blue-700 truncate">
                                            🔗 LinkedIn:{' '}
                                            <a href={linkedinHref} target="_blank" rel="noopener noreferrer" className="underline hover:text-blue-900">
                                                {profile.linkedinUrl.trim()}
                                            </a>
                                        </p>
                                    )}
                                    {showInstagram && (
                                        <p className="text-xs font-bold text-rose-700 truncate">
                                            📸 Instagram: {profile.instagramHandle.trim()}
                                        </p>
                                    )}
                                    {showFacebook && (
                                        <p className="text-xs font-bold text-indigo-700 truncate">
                                            📘 Facebook: {profile.facebookName.trim()}
                                        </p>
                                    )}
                                </div>
                            );
                        })()}

                        {/* Mindset & Values Alignment */}
                        {(() => {
                            const theirPolls = profile?.pollResponses || {};
                            const myPolls = viewerProfile?.pollResponses || {};
                            const answered = COMPATIBILITY_POLLS.filter(p => theirPolls[p.id]);
                            if (answered.length === 0) return null;

                            const shared = answered.filter(p => myPolls[p.id] && myPolls[p.id] === theirPolls[p.id]);
                            const others = answered.filter(p => !myPolls[p.id] || myPolls[p.id] !== theirPolls[p.id]);

                            return (
                                <div className="bg-rose-50/40 rounded-xl px-3 py-3 border border-rose-100 mt-2 space-y-2">
                                    <div className="flex items-center justify-between">
                                        <p className="text-[8px] font-black text-[#881337] uppercase tracking-wider">✨ Mindset &amp; Values</p>
                                        {shared.length > 0 && (
                                            <span className="text-[9px] font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                                                {shared.length}/{answered.length} Aligned
                                            </span>
                                        )}
                                    </div>
                                    {shared.length > 0 && (
                                        <div className="flex flex-wrap gap-1.5">
                                            {shared.map(p => {
                                                const opt = p.options.find(o => o.id === theirPolls[p.id]);
                                                if (!opt) return null;
                                                return (
                                                    <span key={p.id} className="inline-flex items-center gap-1 text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-full">
                                                        ✅ {opt.emoji} {opt.label}
                                                    </span>
                                                );
                                            })}
                                        </div>
                                    )}
                                    {others.length > 0 && (
                                        <div className="space-y-1 pt-1">
                                            {others.slice(0, 4).map(p => {
                                                const opt = p.options.find(o => o.id === theirPolls[p.id]);
                                                if (!opt) return null;
                                                return (
                                                    <p key={p.id} className="text-[11px] text-gray-700 leading-snug">
                                                        <span className="font-bold text-gray-500">{p.question}:</span> {opt.emoji} {opt.label}
                                                    </p>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            );
                        })()}

                        {/* Privacy notice if not accepted */}
                        {!canZoom && (
                            <div className="bg-amber-50 rounded-xl p-3 border border-amber-100 flex gap-3 items-start">
                                <ShieldCheck className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                                <div>
                                    <p className="font-bold text-amber-800 text-xs mb-0.5">Privacy Protected</p>
                                    <p className="text-[10px] text-amber-700 leading-relaxed">
                                        Photos remain blurred and surname is hidden until this candidate accepts your interest request.
                                    </p>
                                </div>
                            </div>
                        )}                            {rejectCount >= 2 && !requestSent && !isIncoming ? (
                                <div className="w-full py-4 bg-gray-50 text-gray-400 font-bold rounded-xl border border-gray-100 text-sm text-center">
                                    Request limit reached for this profile
                                </div>
                            ) : !isMyProfileVerified ? (
                                <div className="w-full bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-center">
                                    <p className="text-amber-800 font-bold text-xs">🔐 ITS Verification required to send requests</p>
                                    <p className="text-amber-600 text-[10px] mt-0.5">Awaiting admin approval</p>
                                </div>
                            ) : (
                                <div className="flex flex-col gap-3">
                                    {isAccepted ? (
                                        <div className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-[#881337] to-[#9F1239] text-white font-black text-sm text-center shadow-md flex items-center justify-center gap-2">
                                            <span>❤️ Mutual Match — Interest Accepted</span>
                                        </div>
                                    ) : (isIncoming && requestStatus?.toLowerCase().includes('pending')) ? (
                                        <div className="flex gap-2">
                                            <button
                                                onClick={async () => {
                                                    const q = query(collection(db, 'rishta_requests'), where('from', '==', id), where('to', '==', user.uid), where('status', '==', 'pending_response'));
                                                    const snap = await getDocs(q);
                                                    if (!snap.empty) {
                                                        const reqId = snap.docs[0].id;
                                                        // Using the existing dashboard logic implicitly or just updating here
                                                        setActionLoading(true);
                                                        try {
                                                            await updateDoc(doc(db, 'rishta_requests', reqId), { status: 'accepted' });
                                                            toast.success('Interest Accepted!');
                                                            setRequestStatus('accepted');
                                                            setIsIncoming(false);
                                                        } finally { setActionLoading(false); }
                                                    }
                                                }}
                                                className="flex-[2] py-4 rounded-xl font-black text-base bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-md active:scale-95 animate-pulse"
                                            >
                                                {actionLoading ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : '🤝 Accept Interest'}
                                            </button>
                                            <button
                                                onClick={() => setShowAdabModal(true)}
                                                className="flex-1 py-4 rounded-xl font-black text-sm bg-gray-50 text-gray-500 border border-gray-200 hover:bg-rose-50 hover:text-red-600 transition-colors"
                                                title="Decline with Adab-e-Radd"
                                            >
                                                Decline with Adab
                                            </button>
                                        </div>
                                    ) : (
                                        <button
                                            onClick={handleSendRequest}
                                            disabled={(requestSent || isIncoming) || actionLoading}
                                            className={`w-full py-4 rounded-xl font-black text-base transition-all shadow-md active:scale-95 flex items-center justify-center gap-2
                                                ${isAccepted
                                                    ? 'bg-emerald-50 text-emerald-600 cursor-not-allowed border border-emerald-200'
                                                    : (requestSent || isIncoming)
                                                        ? 'bg-gray-100 text-gray-500 cursor-not-allowed border border-gray-200'
                                                        : 'bg-gradient-to-r from-[#881337] to-[#9F1239] text-white hover:shadow-xl'}`}
                                        >
                                            {actionLoading && <Loader2 className="w-5 h-5 animate-spin" />}
                                            {isAccepted ? '✓ Interest Accepted'
                                                : requestSent ? '✓ Request Sent'
                                                    : rejectCount >= 1 ? '↩ Retry Interest Request'
                                                        : 'Send Interest Request'}
                                        </button>
                                    )}

                                    {/* Open Chat Direct Button on Profile */}
                                    {(isOpenChatActive || isAccepted) && (
                                        <button
                                            onClick={() => {
                                                router.push(`/?tab=messages&directChat=${id}`);
                                            }}
                                            className="w-full mt-3 py-4 rounded-2xl font-black text-sm bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-700 hover:to-teal-800 text-white shadow-lg active:scale-95 flex items-center justify-center gap-2 transition-all border border-emerald-400 animate-pulse"
                                        >
                                            <MessageCircle className="w-5 h-5 text-white" />
                                            <span>💬 {fromChat ? `Return to Chat with ${displayName}` : `Open Chat with ${displayName}`}</span>
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </main>

            {/* Mobile Floating Chat Quick-Access Button */}
            {(isOpenChatActive || isAccepted) && (
                <div className="fixed bottom-6 right-5 z-40 md:hidden">
                    <button
                        onClick={() => router.push(`/?tab=messages&directChat=${id}`)}
                        className="bg-gradient-to-r from-emerald-600 to-teal-600 text-white font-black text-xs px-4 py-3 rounded-full shadow-2xl flex items-center gap-2 border-2 border-white/80 active:scale-95"
                    >
                        <MessageCircle className="w-4 h-4" />
                        <span>{fromChat ? 'Return to Chat' : 'Chat with Candidate'}</span>
                    </button>
                </div>
            )}

            {/* ── LIGHTBOX ── */}
            {showLightbox && canZoom && currentPhoto && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 backdrop-blur-md p-4" onClick={() => setShowLightbox(false)}>
                    <button onClick={e => { e.stopPropagation(); setShowLightbox(false); }}
                        className="absolute top-5 right-5 w-11 h-11 bg-white rounded-full flex items-center justify-center text-[#881337] shadow-2xl hover:scale-110 transition-all z-10">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                    <div className="relative max-w-3xl max-h-[90vh] w-full flex items-center justify-center" onClick={e => e.stopPropagation()}>
                        <img src={currentPhoto} alt="Full view" className="max-w-full max-h-full object-contain shadow-2xl rounded-lg" />
                        {photos.length > 1 && (
                            <>
                                <button onClick={() => setActivePhotoIdx(p => (p - 1 + photos.length) % photos.length)}
                                    className="absolute left-2 md:-left-14 p-3 bg-white/10 hover:bg-white/20 rounded-full text-white backdrop-blur-sm">
                                    <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M15 19l-7-7 7-7" /></svg>
                                </button>
                                <button onClick={() => setActivePhotoIdx(p => (p + 1) % photos.length)}
                                    className="absolute right-2 md:-right-14 p-3 bg-white/10 hover:bg-white/20 rounded-full text-white backdrop-blur-sm">
                                    <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M9 5l7 7-7 7" /></svg>
                                </button>
                            </>
                        )}
                    </div>
                </div>
            )}

            {/* 💌 Custom Interest Request Modal (Icebreaker) */}
            {showInterestModal && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-300">
                    <div className="bg-white rounded-[2.5rem] max-w-md w-full p-8 shadow-2xl animate-in slide-in-from-bottom-8 duration-500 border-t-8 border-[#881337]">
                        <div className="flex items-center justify-between mb-2">
                            <h3 className="text-2xl font-black text-[#881337] font-serif leading-tight">Send Interest</h3>
                            <button onClick={() => setShowInterestModal(false)} className="p-2 hover:bg-rose-50 rounded-full transition-colors">
                                <X className="w-6 h-6 text-[#881337]" />
                            </button>
                        </div>
                        <p className="text-[10px] font-black text-rose-500 uppercase tracking-widest mb-6 block">Target Profile: {displayName}</p>
                        
                        <div className="space-y-4 mb-8">
                            <div className="bg-rose-50/50 p-4 rounded-2xl border border-rose-100/50">
                                <p className="text-[11px] font-bold text-rose-600 uppercase tracking-wider mb-2 flex items-center gap-2">
                                    <Sparkles size={12} /> Why send a personal message?
                                </p>
                                <p className="text-xs text-gray-500 italic">Adding a short icebreaker message helps you stand out and increases the chance of acceptance by 40%. Keep it professional and deeni-centric!</p>
                            </div>

                            <div className="relative">
                                <textarea
                                    value={icebreaker}
                                    onChange={(e) => setIcebreaker(e.target.value)}
                                    placeholder="Introduce yourself briefly (no contact info)... e.g. Assalamu alaykum, I found your education and background alignment very appealing..."
                                    className={`w-full h-40 bg-gray-50/50 border ${icebreakerError ? 'border-rose-300' : 'border-gray-100'} rounded-[1.5rem] p-6 text-sm outline-none focus:ring-4 focus:ring-rose-100 transition-all resize-none font-medium text-gray-700`}
                                    maxLength={160}
                                />
                                <div className={`absolute bottom-4 right-6 text-[10px] font-black ${icebreaker.length > 150 ? 'text-rose-500' : 'text-gray-400'}`}>
                                    {icebreaker.length} / 160
                                </div>
                            </div>
                        </div>

                        <div className="flex flex-col gap-4">
                            <button 
                                onClick={executeRequestSubmission}
                                disabled={actionLoading || !!icebreakerError}
                                className="w-full py-5 bg-[#881337] text-white rounded-[1.2rem] font-black text-xs uppercase tracking-[0.2em] shadow-xl shadow-rose-900/30 active:scale-95 hover:bg-[#6b0f2c] transition-all disabled:opacity-40 disabled:grayscale flex items-center justify-center gap-3"
                            >
                                {actionLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : (
                                    <>
                                        Confirm & Send Interest <Send size={16} />
                                    </>
                                )}
                            </button>
                            
                            {icebreakerError && (
                                <p className="text-center text-[10px] font-black text-rose-600 bg-rose-50 py-2 rounded-lg border border-rose-100 px-4 animate-bounce">
                                    ⚠️ {icebreakerError}
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            )}
            {/* Compatibility Breakdown Modal */}
            {showMatchBreakdown && matchScore !== null && (
                <div
                    className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
                    onClick={() => setShowMatchBreakdown(false)}
                >
                    <div
                        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl border border-rose-100 animate-in slide-in-from-bottom-6 duration-200 text-left"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between gap-3 mb-4">
                            <div className="flex items-center gap-2.5">
                                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#881337] to-[#9F1239] text-[#D4AF37] font-black text-sm flex items-center justify-center shadow-md shrink-0">
                                    {matchScore}%
                                </div>
                                <div>
                                    <h4 className="text-base font-black text-[#881337] leading-tight">Compatibility Breakdown</h4>
                                    <p className="text-[11px] text-gray-500 font-medium">Alignment insights with {displayName}</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowMatchBreakdown(false)}
                                className="p-1.5 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Shared Mindset Poll Values */}
                        <div className="mb-4">
                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">
                                Shared Mindset Values
                            </p>
                            {sharedPolls && sharedPolls.length > 0 ? (
                                <div className="flex flex-wrap gap-1.5">
                                    {sharedPolls.map((sp, idx) => (
                                        <span
                                            key={idx}
                                            className="inline-flex items-center gap-1.5 bg-indigo-50 text-indigo-800 border border-indigo-200/80 text-xs font-bold px-3 py-1.5 rounded-xl"
                                        >
                                            <span>{sp.emoji}</span>
                                            <span>{sp.label}</span>
                                        </span>
                                    ))}
                                </div>
                            ) : (
                                <p className="text-xs text-gray-500 bg-gray-50 border border-gray-100 rounded-xl p-3">
                                    Answer the 1-Tap Mindset Polls to unlock shared lifestyle &amp; family value highlights!
                                </p>
                            )}
                        </div>

                        {/* Key Profile Alignment */}
                        <div className="mb-5">
                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">
                                Profile &amp; Trust Highlights
                            </p>
                            <div className="grid grid-cols-2 gap-2 text-xs">
                                <div className="bg-rose-50/60 border border-rose-100 rounded-xl p-2.5">
                                    <p className="text-[9px] font-bold text-gray-400 uppercase">City / Jamaat</p>
                                    <p className="font-bold text-gray-800 truncate">{jamaat || city || location || hizratLocation || 'Verified'}</p>
                                </div>
                                <div className="bg-rose-50/60 border border-rose-100 rounded-xl p-2.5">
                                    <p className="text-[9px] font-bold text-gray-400 uppercase">Education</p>
                                    <p className="font-bold text-gray-800 truncate">{profile?.education || profile?.educationDetails || 'Verified'}</p>
                                </div>
                                <div className="bg-rose-50/60 border border-rose-100 rounded-xl p-2.5">
                                    <p className="text-[9px] font-bold text-gray-400 uppercase">Profession</p>
                                    <p className="font-bold text-gray-800 truncate">{profile?.profession || profile?.professionType || 'Verified'}</p>
                                </div>
                                <div className="bg-rose-50/60 border border-rose-100 rounded-xl p-2.5">
                                    <p className="text-[9px] font-bold text-gray-400 uppercase">Verification</p>
                                    <p className="font-bold text-emerald-700 truncate">
                                        {profile?.isItsVerified ? '✓ ITS Verified' : 'Community Member'}
                                        {profile?.selfieStatus === 'verified' ? ' • Selfie ✓' : ''}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={() => setShowMatchBreakdown(false)}
                            className="w-full py-2.5 rounded-xl text-xs font-bold bg-gray-100 hover:bg-gray-200 text-gray-700 cursor-pointer"
                        >
                            Close
                        </button>
                    </div>
                </div>
            )}
            {/* Adab-e-Radd Dignified Closure Modal */}
            <AdabERaddModal
                isOpen={showAdabModal}
                requesterName={profile?.name || 'Candidate'}
                onClose={() => setShowAdabModal(false)}
                onConfirm={handleDeclineWithAdab}
                isSubmitting={actionLoading}
            />
        </div>
    );
}

export default function ProfilePage() {
    return (
        <React.Suspense fallback={<div className="min-h-screen flex items-center justify-center"><Loader2 className="w-10 h-10 animate-spin text-[#881337]" /></div>}>
            <ProfileContent />
        </React.Suspense>
    );
}
