"use client";
import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useLanguage } from '@/lib/contexts/LanguageContext';
import { ShieldCheck, MessageCircle, Loader2, ExternalLink, Sparkles, Layers, ChevronLeft, ChevronRight, Bookmark, Clock, Lock, PauseCircle, X, Video, Zap } from 'lucide-react';
import { notifyInterestSent } from '@/lib/emailService';
import { collection, addDoc, query, where, getDocs, serverTimestamp, deleteDoc, doc, onSnapshot, updateDoc, increment } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { useAuth } from '@/lib/contexts/AuthContext';
import toast from 'react-hot-toast';
import { triggerHaptic, HapticPatterns } from '@/lib/uiUtils';
import { formatMobileDisplay } from '@/lib/phoneUtils';

// Toggle to false to revert equal-height card & 2-pill truncation polish
const ENABLE_EQUAL_HEIGHT_CARD_POLISH = true;

interface DiscoveryCardProps {
    id: string;
    name: string;
    dob?: string;
    jamaat?: string;
    education?: string;
    location?: string;
    hizratLocation?: string;
    liveCity?: string;
    openToShareProof?: boolean;
    matchesAgePref?: boolean;
    itsImageUrl?: string;
    libasImageUrl?: string;
    matchScore?: number;
    isMyProfileVerified?: boolean;
    gender?: string;
    heightFeet?: string;
    heightInch?: string;
    hobbies?: string;
    partnerQualities?: string;
    isBlurSecurityEnabled?: boolean;
    isItsVerified?: boolean;
    bio?: string;
    isOnline?: boolean;
    viewerItsNumber?: string;
    extraImageUrl?: string;
    ejamaatId?: string;
    itsNumber?: string;
    maritalStatus?: string;
    mobile?: string;
    mobileCode?: string;
    email?: string;
    fatherName?: string;
    motherName?: string;
    professionType?: string;
    educationDetails?: string;
    city?: string;
    state?: string;
    country?: string;
    createdAt?: any;
    selfieImageUrl?: string;
    selfieStatus?: string;
    voiceIntroUrl?: string;
    videoIntroUrl?: string;
    videoStatus?: string;
    lastActive?: any;
    requestId?: string;
    initialRequestStatus?: string;
    isIncomingRequest?: boolean;
    onAcceptInterest?: (requestId: string) => void;
    onDeclineInterest?: (requestId: string) => void;
    isPhotoVerified?: boolean;
    isEmailVerified?: boolean;
    verifiedPhone?: string;
    isOpenChatActive?: boolean;
    isQuotaExceeded?: boolean;
    onStartDirectChat?: (candidate: { id: string; otherUserId: string; name: string; imageUrl?: string }) => void;
    isMutualBookmark?: boolean;
    sharedPolls?: { label: string; emoji: string }[];
    onBookmarkChange?: (profileId: string, isNowBookmarked: boolean) => void;
}

const DiscoveryCard = React.memo(function DiscoveryCard({
    id, name, dob, jamaat, education, location, hizratLocation, liveCity, openToShareProof, matchesAgePref, libasImageUrl, matchScore = 85,
    isMyProfileVerified = false, heightFeet, heightInch,
    partnerQualities, isBlurSecurityEnabled = true, isItsVerified = false, bio,
    isOnline = false, viewerItsNumber = '', extraImageUrl,
    ejamaatId, itsNumber, maritalStatus, mobile, mobileCode, email,
    fatherName, motherName, professionType, educationDetails,
    city, state, gender, createdAt, selfieImageUrl, selfieStatus, voiceIntroUrl, videoIntroUrl, videoStatus, lastActive,
    requestId, initialRequestStatus, isIncomingRequest, onAcceptInterest, onDeclineInterest,
    isPhotoVerified, isEmailVerified, verifiedPhone,
    isOpenChatActive = false, isQuotaExceeded = false, onStartDirectChat,
    isMutualBookmark = false, sharedPolls = [], onBookmarkChange
}: DiscoveryCardProps) {
    const { user } = useAuth();
    const { t } = useLanguage();
    const router = useRouter();
    const [requestSent, setRequestSent] = useState(false);
    const [requestStatus, setRequestStatus] = useState<string | null | undefined>(null);
    const [isRejectedRecipient, setIsRejectedRecipient] = useState(false);
    const [loading, setLoading] = useState(false);
    const [localIsIncoming, setLocalIsIncoming] = useState<boolean | undefined>(isIncomingRequest);
    const [rejectCount, setRejectCount] = useState(0);
    const [isBookmarked, setIsBookmarked] = useState(false);
    const [showIcebreakerModal, setShowIcebreakerModal] = useState(false);
    const [showMatchBreakdown, setShowMatchBreakdown] = useState(false);
    const [fullTextModal, setFullTextModal] = useState<{ title: string; text: string } | null>(null);
    const [icebreakerText, setIcebreakerText] = useState('');
    const [activePhotoIdx, setActivePhotoIdx] = useState(0);
    const [showLightbox, setShowLightbox] = useState(false);
    const [isPlayingVoice, setIsPlayingVoice] = useState(false);
    const [audioInstance, setAudioInstance] = useState<HTMLAudioElement | null>(null);
    const [showVideoIntro, setShowVideoIntro] = useState(false);
    const [privateNote, setPrivateNote] = useState<string>(() => {
        if (typeof window === 'undefined') return '';
        try { return localStorage.getItem(`profile_note_${id}`) || ''; } catch { return ''; }
    });
    const [editingNote, setEditingNote] = useState(false);

    // Voice Playback Handler
    const toggleVoicePlay = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (!voiceIntroUrl) return;

        if (isPlayingVoice) {
            audioInstance?.pause();
            setIsPlayingVoice(false);
        } else {
            if (audioInstance) {
                audioInstance.play();
                setIsPlayingVoice(true);
            } else {
                const audio = new Audio(voiceIntroUrl);
                audio.onended = () => setIsPlayingVoice(false);
                audio.play();
                setAudioInstance(audio);
                setIsPlayingVoice(true);
            }
        }
    };

    const photos = [
        videoIntroUrl,
        libasImageUrl,
        extraImageUrl,
        (isPhotoVerified || selfieStatus === 'verified' ? selfieImageUrl : null)
    ].filter(Boolean) as string[];
    const currentPhoto = photos[activePhotoIdx];
    const isVideo = currentPhoto?.startsWith('data:video') || currentPhoto?.endsWith('.mp4') || currentPhoto?.endsWith('.webm');
    const age = dob ? Math.floor((Date.now() - new Date(dob).getTime()) / 31557600000) : 25;
    const isFemale = gender === 'female';
    const canZoom = !isBlurSecurityEnabled || requestStatus === 'accepted' || !isFemale;

    const firstName = name?.split(' ')[0] || 'Member';
    const displaySurname = (gender === 'female' && requestStatus !== 'accepted') ? '●●●●' : name?.split(' ').slice(1).join(' ');
    const displayName = `${firstName} ${displaySurname}`.trim();

    // Activity Ribbon Logic
    const isNewMember = useMemo(() => {
        if (!createdAt) return false;
        const createdDate = createdAt?.toDate ? createdAt.toDate() : new Date(createdAt);
        return (Date.now() - createdDate.getTime()) < 172800000; // 48 Hours
    }, [createdAt]);

    const isFastResponder = useMemo(() => {
        if (isOnline) return true;
        if (!lastActive) return false;
        const activeDate = lastActive?.toDate ? lastActive.toDate() : new Date(lastActive);
        return (Date.now() - activeDate.getTime()) < 172800000; // Active within 48 hours
    }, [isOnline, lastActive]);
    const isHighlyResponsive = isFastResponder;

    const profileStrength = useMemo(() => {
        let score = 0;
        if (name) score += 5;
        if (gender) score += 5;
        if (dob) score += 5;
        if (jamaat) score += 5;
        if (mobile || verifiedPhone) score += 5;
        if (isEmailVerified) score += 5;
        if (isItsVerified) score += 5;
        if (education || educationDetails) score += 10;
        if (professionType) score += 10;
        if (maritalStatus) score += 5;
        if (heightFeet) score += 5;
        if (bio) score += 5;
        if (libasImageUrl) score += 15;
        if (extraImageUrl) score += 5;
        if (isPhotoVerified || selfieStatus === 'verified') score += 5;
        if (voiceIntroUrl || videoIntroUrl) score += 5;
        return Math.min(100, score);
    }, [name, gender, dob, jamaat, mobile, verifiedPhone, isEmailVerified, isItsVerified, education, educationDetails, professionType, maritalStatus, heightFeet, bio, libasImageUrl, extraImageUrl, isPhotoVerified, selfieStatus, voiceIntroUrl, videoIntroUrl]);

    const isVerifiedContributor = profileStrength >= 95;

    useEffect(() => {
        const check = async () => {
            if (!user) return;
            
            // Sync with Dashboard-provided data
            if (requestId) {
                setRequestSent(true);
                if (initialRequestStatus) setRequestStatus(initialRequestStatus);
                setLocalIsIncoming(isIncomingRequest ?? false);
                
                // Handle reject state from initial data
                if (initialRequestStatus === 'rejected' || initialRequestStatus === 'ended') {
                    if (isIncomingRequest === true) setIsRejectedRecipient(true);
                    else setRejectCount(1);
                }
            } else {
                setRequestSent(false);
                setRequestStatus(undefined);
                setLocalIsIncoming(false);
                setIsRejectedRecipient(false);
                setRejectCount(0);
            }

            // Fetch Bookmark Status (Keep this local as it's independent)
            try {
                const qB = query(collection(db, 'bookmarks'), where('userId', '==', user.uid), where('profileId', '==', id));
                const sB = await getDocs(qB);
                setIsBookmarked(!sB.empty);
            } catch (e) { console.error("Bookmark fetch failed", e); }
        };
        check();

        // Removed redundant listener to save reads. Props are updated by parent listener.
    }, [user, id, initialRequestStatus, requestId, isIncomingRequest]);
 
    const icebreakerError = useMemo(() => {
        if (!icebreakerText) return null;
        if (icebreakerText.includes('@')) return "Email addresses are not allowed for security";
        const digits = icebreakerText.replace(/\D/g, '');
        if (digits.length >= 8) return "Phone numbers/Contact info not allowed in message";
        const linkPattern = /(?:www\.|https?:\/\/|[a-z0-9]+\.[a-z]{2,})/i;
        const socialPattern = /\b(insta|fb|facebook|instagram|snapchat|snap|telegram|linkedin|whatsapp|wa)\b/i;
        if (linkPattern.test(icebreakerText)) return "Website links are not allowed in message";
        if (socialPattern.test(icebreakerText)) return "Social handles/links are not allowed in message";
        return null;
    }, [icebreakerText]);
 
    const handleToggleBookmark = async (e: React.MouseEvent) => {
        e.stopPropagation();
        if (!user) { toast.error('Log in to bookmark'); return; }

        try {
            const q = query(collection(db, 'bookmarks'), where('userId', '==', user.uid), where('profileId', '==', id));
            const snap = await getDocs(q);

            if (!snap.empty) {
                // Remove
                await deleteDoc(doc(db, 'bookmarks', snap.docs[0].id));
                setIsBookmarked(false);
                onBookmarkChange?.(id, false);
                toast.success('Removed from bookmarks');
            } else {
                // Add
                await addDoc(collection(db, 'bookmarks'), {
                    userId: user.uid,
                    profileId: id,
                    timestamp: serverTimestamp()
                });
                setIsBookmarked(true);
                triggerHaptic(HapticPatterns.LIGHT);
                onBookmarkChange?.(id, true);

                // Check Mutual Bookmark Spark (non-blocking)
                try {
                    const res = await fetch('/api/bookmarks/mutual', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            userId: user.uid,
                            targetProfileId: id,
                            userName: user.displayName || ''
                        })
                    });
                    const data = await res.json();
                    if (data?.isMutual) {
                        toast.success(`✨ Mutual Bookmark Spark! Both you and ${firstName} saved each other's profiles!`, { duration: 5000 });
                    } else {
                        toast.success('Profile bookmarked!');
                    }
                } catch {
                    toast.success('Profile bookmarked!');
                }
            }
        } catch (e: any) {
            toast.error('Bookmark failed');
        }
    };

    const handleSendRequest = async () => {
        if (!user) { toast.error('You must be logged in'); return; }
        if (!isMyProfileVerified) { toast.error('Your ITS must be verified by Admin before sending requests'); return; }

        // --- 🛡️ Contact Leakage Prevention (Icebreaker) ---
        if (icebreakerText) {
            if (icebreakerText.includes('@')) {
                toast.error("Email addresses are not allowed for security");
                return;
            }
            const digits = icebreakerText.replace(/\D/g, '');
            if (digits.length >= 8) {
                toast.error("Phone numbers/Contact info not allowed in message");
                return;
            }
            const linkPattern = /(?:www\.|https?:\/\/|[a-z0-9]+\.[a-z]{2,})/i;
            if (linkPattern.test(icebreakerText)) {
                toast.error("Website links are not allowed in message");
                return;
            }
        }

        try {
            setLoading(true);

            // Prevent duplicate requests
            const checkQ = query(collection(db, 'rishta_requests'), where('from', '==', user.uid), where('to', '==', id));
            const checkSnap = await getDocs(checkQ);
            let hasActive = false;
            checkSnap.forEach(d => {
                if (d.data().status !== 'rejected' && d.data().status !== 'ended') hasActive = true;
            });
            if (hasActive) {
                toast.error('An active request already exists.');
                setRequestSent(true);
                setLoading(false);
                return;
            }

            const spamQ = query(collection(db, 'rishta_requests'), where('from', '==', user.uid));
            const spamSnap = await getDocs(spamQ);
            const cutoff = Date.now() - 86400000;
            let recent = 0;
            spamSnap.forEach(d => {
                const ts = d.data().timestamp?.toDate?.() ? d.data().timestamp.toDate().getTime() : 0;
                if (ts > cutoff) recent++;
            });
            if (recent >= 20) { toast.error('Request limit: max 20 per 24 hours', { icon: '🛡️' }); return; }

            const isImpersonating = typeof window !== 'undefined' ? sessionStorage.getItem('impersonate_user_id') : null;

            await addDoc(collection(db, 'rishta_requests'), {
                from: user.uid, to: id, status: 'pending_response',
                icebreaker: icebreakerText.trim(), timestamp: serverTimestamp(),
            });

            // Increment interest count on target profile (only if not impersonating)
            if (!isImpersonating) {
                await updateDoc(doc(db, 'users', id), {
                    interestsCount: increment(1)
                }).catch(() => {});
                triggerHaptic(HapticPatterns.SUCCESS);
            }

            // Email notification via Gmail SMTP API
            if (email) {
                notifyInterestSent({
                    senderName: user.displayName || user.email || 'A Candidate',
                    senderEmail: user.email || '',
                    recipientEmail: email,
                    recipientName: name,
                    icebreaker: icebreakerText.trim() || undefined,
                }).catch(() => { });

                // --- 🔔 In-App Notification to Recipient ---
                await addDoc(collection(db, `users/${id}/notifications`), {
                    type: 'interest_received',
                    title: 'NEW INTEREST REQUEST',
                    message: `${user.displayName || 'A Candidate'} has sent you an interest request. Login to your dashboard to review.`,
                    isRead: false,
                    createdAt: serverTimestamp()
                });
            }

            setRequestSent(true);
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

            setShowIcebreakerModal(false);
            toast.success('Interest sent successfully!');
        } catch (err: any) {
            toast.error('Failed: ' + err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleDeclineClick = async (e: React.MouseEvent) => {
        e.stopPropagation();
        if (!requestId || !onDeclineInterest) return;
        
        if (window.confirm("Are you sure you want to decline this interest? This action cannot be easily undone.")) {
            setLoading(true);
            try {
                await onDeclineInterest(requestId);
                setIsRejectedRecipient(true);
                setRequestStatus('rejected');
            } finally {
                setLoading(false);
            }
        }
    };

    return (
        <>
            <div
                onClick={() => router.push(`/profile?id=${id}`)}
                className={`bg-white rounded-2xl shadow-lg border overflow-hidden w-full h-full flex flex-col transition-transform duration-200 cursor-pointer
                ${requestStatus === 'accepted'
                        ? 'border-[#D4AF37] ring-2 ring-[#D4AF37]/30 shadow-[0_0_20px_rgba(212,175,55,0.15)]'
                        : 'border-gray-100 hover:shadow-xl hover:-translate-y-0.5'}`}>

                {/* ── PHOTO (50-50 balanced ratio) ── */}
                <div className="relative h-[380px] sm:h-[400px] shrink-0 cursor-pointer overflow-hidden group/image" onClick={() => canZoom && setShowLightbox(true)}>
                    {currentPhoto ? (
                        <>
                            {/* Stacked Effect for Multiple Photos */}
                            {photos.length > 1 && (
                                <div className="absolute top-1.5 right-1.5 w-full h-full border-2 border-white/10 rounded-2xl translate-x-1.5 translate-y-1.5 -z-10 bg-gray-200/50" />
                            )}

                            {isVideo ? (
                                <video
                                    src={currentPhoto}
                                    autoPlay
                                    muted
                                    loop
                                    playsInline
                                    className={`w-full h-full object-cover transition-all duration-700 ${!canZoom ? 'blur-[8px] scale-105 opacity-60' : ''}`}
                                />
                            ) : (
                                <img
                                    src={currentPhoto}
                                    alt={displayName}
                                    loading="lazy" className={`w-full h-full object-cover transition-all duration-700 group-hover/image:scale-110 ${!canZoom ? 'blur-[3px] scale-105' : ''}`}
                                />
                            )}

                            {/* Center Expand Hint */}
                            {canZoom && (
                                <div className="absolute inset-0 flex items-center justify-center bg-black/10 opacity-0 group-hover/image:opacity-100 transition-opacity z-10 pointer-events-none">
                                    <div className="bg-white/30 backdrop-blur-md p-3 rounded-full border border-white/20">
                                        <Sparkles className="w-5 h-5 text-white" />
                                    </div>
                                </div>
                            )}
                            {/* Dark overlay reinforces blur privacy effect */}
                            {!canZoom && (
                                <div className="absolute inset-0 bg-black/20 z-10 pointer-events-none" />
                            )}
                        </>
                    ) : (
                        <div className="absolute inset-0 bg-gradient-to-br from-gray-200 to-gray-300 flex items-center justify-center">
                            <span className="text-5xl opacity-30">👤</span>
                        </div>
                    )}

                    {/* Bottom-to-top gradient */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent z-20 pointer-events-none" />

                    {/* Unobstructed Top Navigation & Privacy Overlay */}
                    <div className="absolute top-3 left-3 right-3 z-30 flex items-center justify-between pointer-events-none">
                        <div className="flex items-center gap-2 pointer-events-auto">
                            {!canZoom && (
                                <div className="bg-black/60 backdrop-blur-md rounded-full px-2.5 py-1 flex items-center gap-1.5 shadow border border-white/20">
                                    <Lock className="w-3 h-3 text-white/90" />
                                    <span className="text-white text-[9px] font-bold whitespace-nowrap uppercase tracking-wider">{t("Unlocks after acceptance")}</span>
                                </div>
                            )}
                            {isOnline && (
                                <span className="bg-black/50 backdrop-blur-md text-emerald-400 text-[10px] font-black px-2.5 py-1 rounded-full flex items-center gap-1.5 border border-emerald-500/30 shadow-md">
                                    <span className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse shadow-sm shadow-emerald-400" />
                                    <span>Online</span>
                                </span>
                            )}
                        </div>

                        <div className="flex items-center gap-2 pointer-events-auto">
                            {/* Bookmark Button */}
                            <button
                                onClick={handleToggleBookmark}
                                className={`p-2 rounded-full shadow-lg backdrop-blur-md transition-all active:scale-90 cursor-pointer ${
                                    isBookmarked 
                                        ? 'bg-[#881337] text-white shadow-rose-900/40' 
                                        : 'bg-black/40 text-white/90 hover:bg-black/60 border border-white/20'
                                }`}
                                title={isBookmarked ? "Remove Bookmark" : "Bookmark Candidate"}
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill={isBookmarked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" /></svg>
                            </button>
                        </div>
                    </div>

                    {/* Video Intro Play Button */}
                    {videoIntroUrl && !showVideoIntro && (
                        <button 
                            onClick={(e) => { e.stopPropagation(); setShowVideoIntro(true); }}
                            className="absolute bottom-24 right-4 z-40 bg-black/40 backdrop-blur-xl border border-white/20 p-4 rounded-full text-white shadow-2xl hover:scale-110 active:scale-95 transition-all group overflow-hidden"
                        >
                            <div className="absolute inset-0 bg-gradient-to-br from-[#881337]/40 to-[#D4AF37]/40 opacity-100 group-hover:opacity-70 transition-opacity" />
                            <PauseCircle className="w-6 h-6 relative z-10 rotate-90" />
                            <span className="absolute -top-1 -right-1 flex h-3 w-3">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-500 border border-white"></span>
                            </span>
                        </button>
                    )}

                    {/* Video Intro Modal Overlay */}
                    {showVideoIntro && (
                        <div className="absolute inset-0 z-[100] bg-black flex flex-col items-center justify-center animate-in fade-in duration-300">
                            <button 
                                onClick={(e) => { e.stopPropagation(); setShowVideoIntro(false); }} 
                                className="absolute top-6 right-6 p-4 bg-white/10 hover:bg-white/20 rounded-full text-white backdrop-blur-md z-[110]"
                            >
                                <X className="w-6 h-6" />
                            </button>
                            <div className="w-full h-full relative">
                                <video 
                                    src={videoIntroUrl} 
                                    autoPlay 
                                    loop 
                                    className="w-full h-full object-cover"
                                    playsInline
                                />
                                <div className="absolute bottom-24 left-8 right-8 pointer-events-none">
                                    <p className="text-white font-black text-2xl drop-shadow-lg mb-2">{firstName}'s Digital Handshake</p>
                                    <p className="text-white/80 text-sm drop-shadow-md">Video Intro • 15 Secs</p>
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="absolute bottom-0 left-0 right-0 z-30 px-4 pb-3 pt-8">
                        <div className="flex items-end justify-between gap-2">
                            <div>
                                <h3 className="text-white font-black text-xl font-serif leading-tight drop-shadow">
                                    {displayName}, {age}
                                </h3>
                                {heightFeet && (
                                    <p className="text-[#D4AF37] text-[11px] font-black mt-0.5 drop-shadow leading-none">
                                        {heightFeet}'{heightInch || '0'}"
                                    </p>
                                )}
                            </div>
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setShowMatchBreakdown(true);
                                }}
                                title="Tap to see compatibility breakdown"
                                className={`px-2.5 py-1.5 rounded-xl text-xs font-black shadow-lg shrink-0 cursor-pointer active:scale-95 transition-transform flex items-center gap-1
                                ${requestStatus === 'accepted' ? 'bg-[#D4AF37] text-white hover:bg-[#c29e2f]' : rejectCount > 0 ? 'bg-red-500 text-white' : 'bg-black/60 hover:bg-black/80 text-[#D4AF37] backdrop-blur-sm border border-[#D4AF37]/40'}`}>
                                <span>{requestStatus === 'accepted' ? `✓ Accepted (${matchScore}%)` : `${matchScore}% Match`}</span>
                                <span className="text-[10px] opacity-80">ⓘ</span>
                            </button>
                        </div>
                    </div>

                    {/* Photo count indicator */}
                    {photos.length > 1 && (
                        <div className="absolute top-3 right-12 bg-black/60 backdrop-blur-md text-white text-[9px] font-black px-2.5 py-1.5 rounded-full border border-white/10 flex items-center gap-1.5 z-30 shadow-lg">
                            <Layers className="w-3 h-3 text-[#D4AF37]" />
                            <span>{photos.length}</span>
                        </div>
                    )}

                    {/* Mobile Friendly Navigation Overlays */}
                    {photos.length > 1 && (
                        <>
                            <div
                                onClick={(e) => { e.stopPropagation(); setActivePhotoIdx((activePhotoIdx - 1 + photos.length) % photos.length); }}
                                className="absolute left-0 top-0 bottom-0 w-1/3 z-40 cursor-pointer flex items-center justify-start pl-2 group"
                            >
                                <div className="bg-black/20 backdrop-blur-sm p-1.5 rounded-full text-white opacity-0 group-hover:opacity-100 transition-opacity">
                                    <ChevronLeft className="w-5 h-5" />
                                </div>
                            </div>
                            <div
                                onClick={(e) => { e.stopPropagation(); setActivePhotoIdx((activePhotoIdx + 1) % photos.length); }}
                                className="absolute right-0 top-0 bottom-0 w-1/3 z-40 cursor-pointer flex items-center justify-end pr-2 group"
                            >
                                <div className="bg-black/20 backdrop-blur-sm p-1.5 rounded-full text-white opacity-0 group-hover:opacity-100 transition-opacity">
                                    <ChevronRight className="w-5 h-5" />
                                </div>
                            </div>
                        </>
                    )}

                    {/* Gallery dots - Mobile Optimized */}
                    {photos.length > 1 && (
                        <div className="absolute bottom-12 left-0 right-0 flex justify-center gap-1.5 z-40">
                            {photos.map((_, idx) => (
                                <div key={idx}
                                    className={`h-1 rounded-full transition-all duration-300 ${activePhotoIdx === idx ? 'bg-[#D4AF37] w-4' : 'bg-white/40 w-1.5'}`} />
                            ))}
                        </div>
                    )}
                </div>

                <div className="p-4 flex flex-col gap-3 flex-grow">
                    {/* ── HIGHLIGHTED TRUST & VERIFICATION STRIP (BELOW IMAGE) ── */}
                    {(isItsVerified || isFastResponder || videoStatus === 'verified' || isVerifiedContributor || isNewMember || (!isOnline && lastActive)) && (
                        <div className="flex flex-wrap items-center gap-1.5 pb-2.5 border-b border-rose-100/60">
                            {isItsVerified && (
                                <span className="inline-flex items-center gap-1 bg-gradient-to-r from-amber-500 to-[#D4AF37] text-white text-[10px] font-black px-2.5 py-1 rounded-full shadow-xs border border-amber-200">
                                    <ShieldCheck className="w-3 h-3 fill-white" />
                                    <span>{t("ITS VERIFIED")}</span>
                                </span>
                            )}
                            {isFastResponder && (
                                <span className="inline-flex items-center gap-1 bg-gradient-to-r from-orange-500 to-amber-500 text-white text-[10px] font-black px-2.5 py-1 rounded-full shadow-xs border border-orange-200">
                                    <Zap className="w-3 h-3 fill-white" />
                                    <span>Fast Responder ⚡</span>
                                </span>
                            )}
                            {videoStatus === 'verified' && (
                                <span className="inline-flex items-center gap-1 bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-[10px] font-black px-2.5 py-1 rounded-full shadow-xs border border-emerald-200">
                                    <Video className="w-3 h-3" />
                                    <span>{t("VIDEO VERIFIED")}</span>
                                </span>
                            )}
                            {isVerifiedContributor && (
                                <span className="inline-flex items-center gap-1 bg-rose-50 text-[#881337] border border-rose-200 text-[10px] font-black px-2.5 py-0.5 rounded-full shadow-xs">
                                    <ShieldCheck className="w-2.5 h-2.5" />
                                    <span>{t("100% COMPLETE")}</span>
                                </span>
                            )}
                            {isNewMember && (
                                <span className="inline-flex items-center gap-1 bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-black px-2.5 py-0.5 rounded-full shadow-xs">
                                    <Sparkles className="w-2.5 h-2.5" />
                                    <span>{t("NEW")}</span>
                                </span>
                            )}
                            {!isOnline && lastActive && (
                                <span className="inline-flex items-center gap-1 bg-gray-100 text-gray-500 text-[9px] font-bold px-2 py-0.5 rounded-full">
                                    <Clock className="w-2.5 h-2.5" />
                                    <span>
                                        {(() => {
                                            const last = lastActive?.toDate ? lastActive.toDate() : new Date(lastActive);
                                            const diff = Math.floor((Date.now() - last.getTime()) / 60000);
                                            if (diff < 60) return `${diff}m ${t("ago")}`;
                                            if (diff < 1440) return `${Math.floor(diff / 60)}h ${t("ago")}`;
                                            return `${Math.floor(diff / 1440)}d ${t("ago")}`;
                                        })()}
                                    </span>
                                </span>
                            )}
                        </div>
                    )}

                    {/* Mutual Bookmark Spark & Shared Mindset Values */}
                    {(isMutualBookmark || (sharedPolls && sharedPolls.length > 0)) && (
                        <div className="flex flex-wrap gap-1.5">
                            {isMutualBookmark && (
                                <span className="inline-flex items-center gap-1 bg-gradient-to-r from-amber-400 via-[#D4AF37] to-amber-500 text-rose-950 text-[10px] font-black px-2.5 py-1 rounded-lg shadow-xs border border-amber-300">
                                    ✨ {t("Mutual Bookmark")}
                                </span>
                            )}
                            {sharedPolls && sharedPolls.length > 0 && (
                                ENABLE_EQUAL_HEIGHT_CARD_POLISH ? (
                                    <>
                                        {sharedPolls.slice(0, 2).map((s, idx) => (
                                            <span
                                                key={idx}
                                                className="inline-flex items-center gap-1 bg-indigo-50 text-indigo-800 border border-indigo-200/80 text-[10px] font-bold px-2.5 py-1 rounded-lg shadow-2xs"
                                            >
                                                <span>{s.emoji}</span>
                                                <span className="truncate max-w-[120px]">{s.label}</span>
                                            </span>
                                        ))}
                                        {sharedPolls.length > 2 && (
                                            <button
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); setShowMatchBreakdown(true); }}
                                                className="inline-flex items-center bg-indigo-100/80 hover:bg-indigo-200/80 text-indigo-900 border border-indigo-200 text-[10px] font-black px-2 py-1 rounded-lg cursor-pointer"
                                            >
                                                +{sharedPolls.length - 2} more
                                            </button>
                                        )}
                                    </>
                                ) : (
                                    <span
                                        className="inline-flex items-center gap-1 bg-indigo-50 text-indigo-800 border border-indigo-200/80 text-[10px] font-bold px-2.5 py-1 rounded-lg shadow-2xs"
                                        title={sharedPolls.map(s => `${s.emoji} ${s.label}`).join(' • ')}
                                    >
                                        <span>🤝 {sharedPolls.length} {sharedPolls.length === 1 ? 'Shared Value' : 'Shared Values'}:</span>
                                        <span className="font-black">{sharedPolls[0].emoji} {sharedPolls[0].label}</span>
                                    </span>
                                )
                            )}
                        </div>
                    )}

                    {/* Smart Highlights */}
                    <div className="flex flex-col gap-2">
                        {!ENABLE_EQUAL_HEIGHT_CARD_POLISH && (
                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{t("Key Highlights")}</p>
                        )}
                        <div className="flex flex-wrap gap-2">
                            {(bio?.toLowerCase().includes('hafiz') || education?.toLowerCase().includes('hafiz')) && (
                                <div className="flex items-center gap-1.5 bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-lg border border-emerald-100 shadow-sm transition-transform hover:scale-105">
                                    <span className="text-[10px] font-black uppercase tracking-widest">{t("Hafiz")}</span>
                                </div>
                            )}
                            {(education?.toLowerCase().includes('graduate') || education?.toLowerCase().includes('mba') || education?.toLowerCase().includes('master')) && (
                                <div className="flex items-center gap-1.5 bg-blue-50 text-blue-700 px-2.5 py-1 rounded-lg border border-blue-100 shadow-sm transition-transform hover:scale-105">
                                    <span className="text-[10px] font-black uppercase tracking-widest">{t("Educated")}</span>
                                </div>
                            )}
                            {(city?.toLowerCase().includes('mumbai') || jamaat?.toLowerCase().includes('mumbai')) && (
                                <div className="flex items-center gap-1.5 bg-rose-50 text-rose-700 px-2.5 py-1 rounded-lg border border-rose-100 shadow-sm transition-transform hover:scale-105">
                                    <span className="text-[10px] font-black uppercase tracking-widest">{t("Mumbai Location")}</span>
                                </div>
                            )}
                            {(bio?.toLowerCase().includes('settled') || professionType?.toLowerCase().includes('settled')) && (
                                <div className="flex items-center gap-1.5 bg-amber-50 text-amber-700 px-2.5 py-1 rounded-lg border border-amber-100 shadow-sm transition-transform hover:scale-105">
                                    <span className="text-[10px] font-black uppercase tracking-widest">{t("Well Settled")}</span>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* 🔊 Voice Intro Playback */}
                    {voiceIntroUrl && (
                        <div 
                            onClick={toggleVoicePlay}
                            className={`flex items-center gap-3 px-4 py-2.5 rounded-2xl border transition-all cursor-pointer active:scale-95 shadow-sm
                            ${isPlayingVoice ? 'bg-[#881337] border-[#881337] text-white' : 'bg-rose-50 border-rose-100 text-[#881337] hover:bg-rose-100'}`}
                        >
                            <div className={`w-8 h-8 rounded-full flex items-center justify-center ${isPlayingVoice ? 'bg-white/20' : 'bg-[#881337] text-white'}`}>
                                {isPlayingVoice ? (
                                    <PauseCircle className="w-5 h-5" />
                                ) : (
                                    <div className="flex items-center gap-0.5">
                                        <div className="w-0.5 h-3 bg-white rounded-full animate-[bounce_1s_infinite]" />
                                        <div className="w-0.5 h-4 bg-white rounded-full animate-[bounce_1.2s_infinite]" />
                                        <div className="w-0.5 h-2 bg-white rounded-full animate-[bounce_0.8s_infinite]" />
                                    </div>
                                )}
                            </div>
                            <div className="flex flex-col">
                                <span className={`text-[10px] font-black uppercase tracking-wider ${isPlayingVoice ? 'text-white/80' : 'text-[#881337]/60'}`}>
                                    {isPlayingVoice ? t("Now Playing") : t("Voice Intro")}
                                </span>
                                <span className="text-xs font-bold">{t("Hear {name}'s Introduction", { name: firstName })}</span>
                            </div>
                            {isPlayingVoice && (
                                <div className="ml-auto w-12 h-4 flex items-center gap-0.5">
                                    {[1,2,3,4,5].map(i => (
                                        <div key={i} className={`flex-1 bg-white rounded-full animate-pulse`} style={{ height: `${Math.random()*100}%`, animationDelay: `${i*0.1}s` }} />
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {!ENABLE_EQUAL_HEIGHT_CARD_POLISH && bio && (
                        <div className="bg-[#D4AF37]/5 border-l-4 border-[#D4AF37] p-3 rounded-r-xl relative overflow-hidden group/bio">
                            <div className="absolute top-0 right-0 p-1 opacity-10">
                                <Sparkles className="w-8 h-8 text-[#D4AF37]" />
                            </div>
                            <p className="text-[13px] text-[#881337] font-serif italic leading-relaxed line-clamp-2 relative z-10 transition-colors group-hover/bio:text-black">
                                "{bio}"
                            </p>
                        </div>
                    )
                    }

                    {/* Details grid — always visible, no collapsible */}
                    {ENABLE_EQUAL_HEIGHT_CARD_POLISH ? (
                        <div className="bg-gradient-to-br from-rose-50/50 via-white to-amber-50/40 rounded-2xl p-3.5 border border-rose-200/70 space-y-2.5 shadow-sm">
                            {bio && (
                                <div className="pb-2 border-b border-rose-100/80">
                                    <div className="flex items-center justify-between gap-2 mb-0.5">
                                        <p className="text-[9px] font-black text-[#881337]/70 uppercase tracking-wider leading-none">{t("About")}</p>
                                        {bio.length > 65 && (
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setFullTextModal({ title: t("About"), text: bio });
                                                }}
                                                className="text-[9px] font-black text-[#881337] bg-white border border-rose-200 px-1.5 py-0.5 rounded-md hover:bg-rose-50 cursor-pointer shrink-0"
                                            >
                                                Full
                                            </button>
                                        )}
                                    </div>
                                    <p className="text-[13px] text-gray-800 font-medium line-clamp-2 leading-snug">
                                        {bio}
                                    </p>
                                </div>
                            )}
                            <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
                                {[
                                    { label: t('Education'), value: education || educationDetails },
                                    { label: t('Profession'), value: professionType },
                                    { label: t('Marital'), value: maritalStatus || 'Single' },
                                    { label: t('Height'), value: heightFeet ? `${heightFeet}'${heightInch || '0'}"` : null },
                                    { label: t('City'), value: liveCity ? `📍 ${liveCity}` : (city || location || hizratLocation) },
                                    ...(privateNote ? [{ label: '📝 My Note', value: privateNote }] : []),
                                    ...(openToShareProof ? [{ label: '🎓 Transparency', value: '✓ Open to Sharing Edu/Work Proof' }] : []),
                                    ...(matchesAgePref ? [{ label: '🎯 Age Match', value: 'Matches Your Age Preference' }] : []),
                                    { label: t('DOB'), value: dob },
                                ].filter(d => d.value).map(d => (
                                    <div key={d.label} className="min-w-0">
                                        <p className="text-[9px] font-black text-[#881337]/70 uppercase tracking-wider leading-none">{d.label}</p>
                                        <p className="text-xs font-bold text-gray-800 break-words leading-snug mt-0.5">{d.value}</p>
                                    </div>
                                ))}
                            </div>
                            {(fatherName || motherName) && (
                                <div className="pt-2 border-t border-rose-100/80">
                                    <p className="text-[9px] font-black text-[#881337]/70 uppercase tracking-wider leading-none mb-0.5">{t("Parents")}</p>
                                    <p className="text-xs font-semibold text-gray-700 break-words leading-snug">
                                        {t("Father:")} <span className="text-[#881337] font-bold">{fatherName || 'N/A'}</span>
                                        <span className="mx-1.5 text-gray-300">|</span>
                                        {t("Mother:")} <span className="text-[#881337] font-bold">{motherName || 'N/A'}</span>
                                    </p>
                                </div>
                            )}
                            {partnerQualities && (
                                <div className="pt-2 border-t border-amber-200/60 bg-amber-50/40 -mx-1 px-2.5 py-2 rounded-xl">
                                    <div className="flex items-center justify-between gap-2 mb-0.5">
                                        <p className="text-[9px] font-black text-[#881337] uppercase tracking-wider flex items-center gap-1">
                                            <Sparkles className="w-3 h-3 text-[#D4AF37]" /> {t("Partner Preferences")}
                                        </p>
                                        {partnerQualities.length > 65 && (
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setFullTextModal({ title: t("Partner Preferences"), text: partnerQualities });
                                                }}
                                                className="text-[9px] font-black text-[#881337] bg-white border border-rose-200 px-1.5 py-0.5 rounded-md hover:bg-rose-50 cursor-pointer shrink-0"
                                            >
                                                Full
                                            </button>
                                        )}
                                    </div>
                                    <p className="text-[13px] text-gray-800 font-medium line-clamp-2 leading-snug">
                                        {partnerQualities}
                                    </p>
                                </div>
                            )}
                        </div>
                    ) : (
                        <>
                            <div className="grid grid-cols-2 gap-1.5">
                                {[
                                    { label: t('Education'), value: education || educationDetails },
                                    { label: t('Profession'), value: professionType },
                                    { label: t('Marital'), value: maritalStatus || 'Single' },
                                    { label: t('Height'), value: heightFeet ? `${heightFeet}'${heightInch || '0'}"` : null },
                                    { label: t('City'), value: liveCity ? `📍 ${liveCity}` : (city || location || hizratLocation) },
                                    ...(privateNote ? [{ label: '📝 My Note', value: privateNote }] : []),
                                    ...(openToShareProof ? [{ label: '🎓 Transparency', value: '✓ Open to Sharing Edu/Work Proof' }] : []),
                                    ...(matchesAgePref ? [{ label: '🎯 Age Match', value: 'Matches Your Age Preference' }] : []),
                                    { label: t('DOB'), value: dob },
                                    {
                                        label: t('Created'), value: createdAt ? (() => {
                                            const d = createdAt.toDate ? createdAt.toDate() : new Date(createdAt);
                                            return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
                                        })() : null
                                    },
                                ].filter(d => d.value).map(d => (
                                    <div key={d.label} className="bg-gray-50 rounded-xl px-3 py-2 border border-gray-100">
                                        <p className="text-[8px] font-bold text-gray-400 uppercase tracking-wider">{d.label}</p>
                                        <p className="text-xs font-bold text-gray-700 truncate">{d.value}</p>
                                    </div>
                                ))}
                            </div>

                            {/* Parents */}
                            {
                                (fatherName || motherName) && (
                                    <div className="bg-rose-50/50 rounded-xl px-3 py-2 border border-rose-100/50">
                                        <p className="text-[8px] font-bold text-gray-400 uppercase tracking-wider mb-0.5">{t("Parents")}</p>
                                        <p className="text-xs font-semibold text-gray-600">
                                            {t("Father:")} <span className="text-[#881337]">{fatherName || 'N/A'}</span>
                                            {' '}&nbsp;|&nbsp;{' '}
                                            {t("Mother:")} <span className="text-[#881337]">{motherName || 'N/A'}</span>
                                        </p>
                                    </div>
                                )
                            }

                            {/* Partner Preferences */}
                            {
                                partnerQualities && (
                                    <div className="bg-amber-50/50 rounded-xl p-3 border border-amber-200/60 text-xs leading-relaxed mt-1">
                                        <p className="text-[9px] font-black text-[#881337] uppercase tracking-wider mb-1 flex items-center gap-1">
                                            <Sparkles className="w-3 h-3 text-[#D4AF37]" /> {t("Partner Preferences")}
                                        </p>
                                        <p className="text-gray-700 italic font-medium">"{partnerQualities}"</p>
                                    </div>
                                )
                            }
                        </>
                    )}

                    {/* Contact — only after accepted */}
                    {
                        requestStatus === 'accepted' && (
                            <div className="bg-emerald-50 rounded-xl px-3 py-2.5 border border-emerald-200">
                                <p className="text-[8px] font-black text-emerald-700 uppercase tracking-wider mb-1">✓ {t("Contact Shared")}</p>
                                {mobile && <p className="text-xs font-bold text-emerald-700">📞 {formatMobileDisplay(mobileCode, mobile)}</p>}
                                {email && <p className="text-xs font-bold text-emerald-700">✉️ {email}</p>}
                            </div>
                        )
                    }

                    {/* Profile link */}
                    <button
                        onClick={(e) => { e.stopPropagation(); router.push(`/profile?id=${id}`); }}
                        className="text-[10px] font-bold text-[#881337]/60 hover:text-[#881337] flex items-center gap-1 mx-auto transition-colors mt-auto pt-3 mb-2 relative z-40">
                        <ExternalLink className="w-3 h-3" /> {t("View Full Profile")}
                    </button>

                    {/* ── WORLD-STANDARD UNIFIED ACTION BAR ── */}
                    {rejectCount >= 2 && !requestSent ? (
                        <div className="w-full py-3 bg-gray-50 text-gray-400 font-bold rounded-xl border border-gray-100 text-xs text-center">
                            {t("Request limit reached for this profile")}
                        </div>
                    ) : !isMyProfileVerified ? (
                        <div className="w-full bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-center">
                            <p className="text-amber-800 font-bold text-xs">🔐 {t("Your ITS Verification required to send requests")}</p>
                            <p className="text-amber-600 text-[10px] mt-0.5">{t("Awaiting admin approval")}</p>
                        </div>
                    ) : (
                        <div className="flex flex-col gap-2">
                            {/* 1. Incoming Request: Accept or Reject */}
                            {(((localIsIncoming ?? isIncomingRequest) === true) && (requestStatus?.toLowerCase()?.includes('pending') || (!requestStatus && (initialRequestStatus?.toLowerCase()?.includes('pending'))))) ? (
                                <div className="flex flex-col gap-2">
                                    <div className="flex gap-2">
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                if (onAcceptInterest && requestId) onAcceptInterest(requestId);
                                            }}
                                            className="flex-[2] py-3.5 rounded-xl font-black text-sm bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 text-white shadow-md active:scale-95 flex items-center justify-center gap-2 animate-pulse hover:shadow-lg transition-all"
                                        >
                                            {t("🤝 Accept Interest")}
                                        </button>
                                        <button
                                            onClick={handleDeclineClick}
                                            disabled={loading}
                                            className="flex-1 py-3.5 rounded-xl font-black text-xs bg-slate-50 text-slate-500 border border-slate-100 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition-all flex items-center justify-center gap-1.5"
                                        >
                                            {loading ? <Loader2 className="w-3 h-3 animate-spin" /> : <>{t("Reject")}</>}
                                        </button>
                                    </div>
                                    {isOpenChatActive && (
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                if (onStartDirectChat && user) {
                                                    const connectionId = `direct_${[user.uid, id].sort().join('_')}`;
                                                    onStartDirectChat({
                                                        id: connectionId,
                                                        otherUserId: id,
                                                        name: name,
                                                        imageUrl: libasImageUrl || undefined
                                                    });
                                                }
                                            }}
                                            className="w-full py-2.5 rounded-xl font-bold text-xs bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-300 shadow-xs flex items-center justify-center gap-1.5 transition-all"
                                        >
                                            <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                                            <span>💬 Chat with {firstName} before deciding</span>
                                        </button>
                                    )}
                                </div>
                            ) : requestStatus === 'accepted' ? (
                                /* 2. Accepted Connection: Single Clean Direct Chat Button */
                                <button
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        if (onStartDirectChat && user) {
                                            const connectionId = `direct_${[user.uid, id].sort().join('_')}`;
                                            onStartDirectChat({
                                                id: connectionId,
                                                otherUserId: id,
                                                name: name,
                                                imageUrl: libasImageUrl || undefined
                                            });
                                        }
                                    }}
                                    className="w-full py-3.5 rounded-xl font-black text-xs bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-700 text-white shadow-lg active:scale-95 flex items-center justify-center gap-2 transition-all border border-emerald-400"
                                >
                                    <MessageCircle className="w-4 h-4 text-white" />
                                    <span>💬 Connected • Chat Now with {firstName}</span>
                                </button>
                            ) : (requestSent && (localIsIncoming ?? isIncomingRequest) === false) ? (
                                /* 3. Interest Already Sent: Status Pill + Clean Chat Button */
                                <div className="flex flex-col gap-1.5">
                                    <div className="w-full py-2 bg-amber-50 border border-amber-200/80 rounded-xl text-center text-amber-700 font-bold text-xs flex items-center justify-center gap-1.5">
                                        <span>✓ {t("Interest Sent")}</span>
                                        <span className="text-[10px] text-amber-600 font-normal">({t("Awaiting Response")})</span>
                                    </div>
                                    {isOpenChatActive && (
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                if (onStartDirectChat && user) {
                                                    const connectionId = `direct_${[user.uid, id].sort().join('_')}`;
                                                    onStartDirectChat({
                                                        id: connectionId,
                                                        otherUserId: id,
                                                        name: name,
                                                        imageUrl: libasImageUrl || undefined
                                                    });
                                                }
                                            }}
                                            className="w-full py-2.5 rounded-xl font-black text-xs bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-700 text-white shadow-md active:scale-95 flex items-center justify-center gap-2 border border-emerald-400"
                                        >
                                            <MessageCircle className="w-3.5 h-3.5 text-white" />
                                            <span>💬 Open Chat with {firstName}</span>
                                        </button>
                                    )}
                                </div>
                            ) : isRejectedRecipient ? (
                                /* 4. Rejected */
                                <div className="w-full py-3.5 bg-gray-100 text-gray-400 font-bold rounded-xl border border-gray-200 text-xs text-center">
                                    {t("Not Interested")}
                                </div>
                            ) : (
                                /* 5. Fresh Candidate: Sleek Side-by-Side [ Chat ] + [ Send Interest ] Dock */
                                isOpenChatActive ? (
                                    <div className="flex items-center gap-2">
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                if (onStartDirectChat && user) {
                                                    const connectionId = `direct_${[user.uid, id].sort().join('_')}`;
                                                    onStartDirectChat({
                                                        id: connectionId,
                                                        otherUserId: id,
                                                        name: name,
                                                        imageUrl: libasImageUrl || undefined
                                                    });
                                                }
                                            }}
                                            className="flex-1 py-3.5 rounded-xl font-black text-xs bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-700 text-white shadow-md active:scale-95 flex items-center justify-center gap-1.5 transition-all border border-emerald-400"
                                            title={`Chat directly with ${name}`}
                                        >
                                            <MessageCircle className="w-4 h-4 text-white" />
                                            <span>💬 Chat</span>
                                        </button>
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                if (isMyProfileVerified && !requestSent) {
                                                    setShowIcebreakerModal(true);
                                                } else if (!requestSent) {
                                                    handleSendRequest();
                                                }
                                            }}
                                            disabled={loading}
                                            className="flex-[1.5] py-3.5 rounded-xl font-black text-xs bg-gradient-to-r from-[#881337] to-[#9F1239] hover:from-[#9F1239] text-white shadow-md active:scale-95 flex items-center justify-center gap-1.5 transition-all hover:shadow-lg"
                                        >
                                            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                            <span>💍 {rejectCount > 0 ? t("↩ Retry Request") : t("Send Interest")}</span>
                                        </button>
                                    </div>
                                ) : (
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            if (isMyProfileVerified && !requestSent) {
                                                setShowIcebreakerModal(true);
                                            } else if (!requestSent) {
                                                handleSendRequest();
                                            }
                                        }}
                                        disabled={loading}
                                        className="w-full py-3.5 rounded-xl font-black text-sm bg-gradient-to-r from-[#881337] to-[#9F1239] hover:from-[#9F1239] text-white shadow-md active:scale-95 flex items-center justify-center gap-2 transition-all hover:shadow-lg"
                                    >
                                        {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                                        <span>{rejectCount > 0 ? t("↩ Retry Request") : t("Send Interest")}</span>
                                    </button>
                                )
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* Icebreaker Modal */}
            {
                showIcebreakerModal && (
                    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setShowIcebreakerModal(false)}>
                        <div className="bg-white rounded-3xl w-full max-w-sm p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
                            <h3 className="text-xl font-bold font-serif text-[#881337] mb-2">Send Interest Request</h3>
                            <p className="text-sm text-gray-500 mb-4 leading-relaxed">An optional halal icebreaker increases your chances of being accepted!</p>
                            <textarea
                                value={icebreakerText}
                                onChange={e => setIcebreakerText(e.target.value)}
                                placeholder="e.g. I see we both value our Deeni & Dunyawi balance..."
                                className={`w-full bg-gray-50 border ${icebreakerError ? 'border-red-400 focus:ring-red-400' : 'border-gray-200 focus:ring-[#D4AF37]'} rounded-xl px-4 py-3 outline-none resize-none focus:ring-2 text-sm mb-2 h-24`}
                                maxLength={120}
                            />
                            {icebreakerError && <p className="text-red-500 text-[10px] font-black uppercase tracking-tight mb-3 ml-1 animate-in fade-in">{icebreakerError}</p>}
                            <div className="flex gap-3">
                                <button onClick={() => setShowIcebreakerModal(false)} className="flex-1 py-3 bg-gray-100 text-gray-600 rounded-xl font-bold hover:bg-gray-200 text-sm">Cancel</button>
                                <button 
                                    onClick={handleSendRequest} 
                                    disabled={!!icebreakerError}
                                    className={`flex-1 py-3 ${!!icebreakerError ? 'bg-gray-200 text-gray-400 cursor-not-allowed' : 'bg-[#D4AF37] text-white hover:bg-[#c29e2f]'} rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all`}
                                >
                                    {loading && <Loader2 className="w-4 h-4 animate-spin" />} Send
                                </button>
                            </div>
                        </div>
                    </div>
                )
            }

            {/* Lightbox */}
            {
                showLightbox && canZoom && currentPhoto && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 backdrop-blur-md p-4" onClick={() => setShowLightbox(false)}>
                        <button
                            className="absolute top-6 right-6 z-[110] w-12 h-12 bg-white rounded-full flex items-center justify-center text-[#881337] shadow-2xl hover:scale-110 transition-all"
                            onClick={e => { e.stopPropagation(); setShowLightbox(false); }}
                        >
                            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M6 18L18 6M6 6l12 12" /></svg>
                        </button>
                        <div className="relative max-w-4xl max-h-[90vh] w-full h-full flex items-center justify-center" onClick={e => e.stopPropagation()}>
                            <img src={currentPhoto} alt="Full View" loading="lazy" className="max-w-full max-h-full object-contain shadow-2xl rounded-lg" />
                            {photos.length > 1 && (
                                <>
                                    <button onClick={(e) => { e.stopPropagation(); setActivePhotoIdx(prev => (prev - 1 + photos.length) % photos.length); }} className="absolute left-2 md:-left-16 p-4 bg-white/10 hover:bg-white/20 rounded-full text-white backdrop-blur-sm transition-all">
                                        <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M15 19l-7-7 7-7" /></svg>
                                    </button>
                                    <button onClick={(e) => { e.stopPropagation(); setActivePhotoIdx(prev => (prev + 1) % photos.length); }} className="absolute right-2 md:-right-16 p-4 bg-white/10 hover:bg-white/20 rounded-full text-white backdrop-blur-sm transition-all">
                                        <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M9 5l7 7-7 7" /></svg>
                                    </button>
                                </>
                            )}
                            <div className="absolute -bottom-10 left-0 right-0 text-center text-white/50 text-sm font-bold tracking-widest uppercase">
                                Photo {activePhotoIdx + 1} of {photos.length}
                            </div>
                        </div>
                    </div>
                )
            }
            {/* Compatibility Breakdown Modal */}
            {/* Full Text Popup Modal */}
            {fullTextModal && (
                <div
                    className="fixed inset-0 z-[130] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
                    onClick={(e) => { e.stopPropagation(); setFullTextModal(null); }}
                >
                    <div
                        className="bg-white rounded-3xl max-w-md w-full p-5 shadow-2xl border border-rose-100"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between mb-3 pb-2 border-b border-gray-100">
                            <h4 className="text-sm font-black text-[#881337] uppercase tracking-wider">{fullTextModal.title}</h4>
                            <button
                                type="button"
                                onClick={() => setFullTextModal(null)}
                                className="text-xs font-bold text-gray-500 hover:text-gray-800 px-2 py-1 rounded-lg bg-gray-100 cursor-pointer"
                            >
                                Close
                            </button>
                        </div>
                        <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">{fullTextModal.text}</p>
                    </div>
                </div>
            )}

            {showMatchBreakdown && (
                <div
                    className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
                    onClick={(e) => { e.stopPropagation(); setShowMatchBreakdown(false); }}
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
                                    <p className="text-[11px] text-gray-500 font-medium">Alignment insights with {firstName}</p>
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
                                    Answer the 1-Tap Mindset Polls in Discovery to unlock shared lifestyle &amp; family value highlights!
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
                                    <p className="font-bold text-gray-800 truncate">{city || location || hizratLocation || jamaat || 'Verified'}</p>
                                </div>
                                <div className="bg-rose-50/60 border border-rose-100 rounded-xl p-2.5">
                                    <p className="text-[9px] font-bold text-gray-400 uppercase">Education</p>
                                    <p className="font-bold text-gray-800 truncate">{education || educationDetails || 'Verified'}</p>
                                </div>
                                <div className="bg-rose-50/60 border border-rose-100 rounded-xl p-2.5">
                                    <p className="text-[9px] font-bold text-gray-400 uppercase">Profession</p>
                                    <p className="font-bold text-gray-800 truncate">{professionType || 'Verified'}</p>
                                </div>
                                <div className="bg-rose-50/60 border border-rose-100 rounded-xl p-2.5">
                                    <p className="text-[9px] font-bold text-gray-400 uppercase">Verification</p>
                                    <p className="font-bold text-emerald-700 truncate">
                                        {isItsVerified ? '✓ ITS Verified' : 'Community Member'}
                                        {selfieStatus === 'verified' ? ' • Selfie ✓' : ''}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={() => setShowMatchBreakdown(false)}
                                className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-gray-100 hover:bg-gray-200 text-gray-700 cursor-pointer"
                            >
                                Close
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setShowMatchBreakdown(false);
                                    router.push(`/profile?id=${id}`);
                                }}
                                className="flex-[1.5] py-2.5 rounded-xl text-xs font-black bg-gradient-to-r from-[#881337] to-[#9F1239] text-white shadow hover:shadow-md cursor-pointer"
                            >
                                View Full Biodata →
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
});

export default React.memo(DiscoveryCard);
