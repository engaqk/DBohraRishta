"use client";
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import DiscoveryCard from './DiscoveryCard';
import CompareProfilesModal from './CompareProfilesModal';
import AppReviewModal from './AppReviewModal';
import UserGuideModal from './UserGuideModal';
import PrivacyToggle from './PrivacyToggle';
import ChatWindow from './ChatWindow';
import SoulSyncTab from './SoulSyncTab';
import DailyCompatibilityPoll from './DailyCompatibilityPoll';
import { computeSharedPolls, COMPATIBILITY_POLLS } from '@/lib/compatibilityPolls';
import { Sparkles, Mic, Zap, Smartphone, MessageCircle, MessageSquare, Menu, ShieldCheck, LogOut, X, Check, Clock, Loader2, CreditCard, ShieldAlert, CheckCircle, Info, Send, PauseCircle, Bell, Search, HelpCircle, Users, Megaphone, Lock, Layers, ChevronLeft, ChevronRight, Eye, ArrowRight, Bookmark, RefreshCw, Download, User, MapPin, GraduationCap, Briefcase, Phone, Mail, Camera, Heart, Video, Compass, Coffee, SlidersHorizontal } from 'lucide-react';
import { notifyInterestSent, notifyRequestAccepted, notifyInterestDeclined, ADMIN_EMAIL } from '@/lib/emailService';
import AdabERaddModal from '@/components/AdabERaddModal';
import { useAuth } from '@/lib/contexts/AuthContext';
import { collection, query, where, getDocs, doc, updateDoc, getDoc, onSnapshot, addDoc, serverTimestamp, orderBy, limit, increment, setDoc } from 'firebase/firestore';
import { db, messaging, storage } from '@/lib/firebase/config';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { requestNotificationPermission, playNotificationChime } from '@/lib/firebase/messaging';
import toast from 'react-hot-toast';
import { formatMobileDisplay, splitMobileParts } from '@/lib/phoneUtils';
import { motion, AnimatePresence } from 'framer-motion';
import { triggerHaptic, HapticPatterns } from '@/lib/uiUtils';
import { driver } from "driver.js";
import "driver.js/dist/driver.css";
import { useLanguage } from '@/lib/contexts/LanguageContext';
// Deep imports are moved to dynamic imports inside the specific handler function
import { QRCodeCanvas } from 'qrcode.react';
import VoIPCallModal from './JitsiCallModal';

const calculateProfileStrength = (profile: any) => {
    if (!profile) return 0;
    let score = 0;
    // Basic Identity (20%)
    if (profile.name) score += 5;
    if (profile.gender) score += 5;
    if (profile.dob) score += 5;
    if (profile.jamaat) score += 5;
    // Contact & Verification (15%)
    if (profile.mobile || profile.verifiedPhone) score += 5;
    if (profile.isEmailVerified) score += 5;
    if (profile.isItsVerified) score += 5;
    // Education & Profession (20%)
    if (profile.education || profile.educationDetails) score += 10;
    if (profile.professionType || profile.profession) score += 10;
    // Personal Details (15%)
    if (profile.maritalStatus) score += 5;
    if (profile.heightFeet) score += 5;
    if (profile.bio) score += 5;
    // Photos & Multimedia (30%)
    if (profile.libasImageUrl) score += 15;
    if (profile.extraImageUrl) score += 5;
    if (profile.isPhotoVerified) score += 5;
    if (profile.voiceIntroUrl || profile.videoIntroUrl) score += 5;
    
    return Math.min(100, score);
};
interface UserProfile {
    id: string;
    name: string;
    dob?: string;
    jamaat?: string;
    education?: string;
    location?: string;
    hizratLocation?: string;
    isItsVerified?: boolean;
    gender?: string;
    libasImageUrl?: string;
    isDummy?: boolean;
    heightFeet?: string;
    heightInch?: string;
    hobbies?: string;
    partnerQualities?: string;
    bio?: string;
    // Enhanced fields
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
    extraImageUrl?: string;
    isBlurSecurityEnabled?: boolean;
    siblings?: string;
    noOfChildren?: string;
    citizenOf?: string;
    ancestralWatan?: string;
    hifzStatus?: string;
    employmentDetails?: string;
    serviceType?: string;
    address?: string;
    completedUpto?: string;
    isOnline?: boolean;
    lastActive?: any;
    isEmailVerified?: boolean;
    loginStreak?: number;
    lastLoginDate?: any;
    referralCount?: number;
    isCommunityContributor?: boolean;
    createdAt?: any;
    verifiedPhone?: string;
    voiceIntroUrl?: string;
    videoIntroUrl?: string;
    interestsCount?: number;
    videoStatus?: string;
    selfieStatus?: string;
    selfieImageUrl?: string;
}

interface RishtaRequest {
    id: string;
    from: string;
    to: string;
    status: string;
    isIncoming: boolean;
    // Resolved Data
    otherUserName: string;
    otherUserAge: number;
    otherUserLocation: string;
    otherUserEducation: string;
    otherUserMobile: string;
    otherUserEmail: string;
    otherUserLibasUrl: string | null;
    otherUserBlurSecurityEnabled: boolean;
    otherUserId: string;
    isOpenChat?: boolean;
    isSoulSync?: boolean;
    soulSyncDate?: string;
    rejectionReason?: string;
    lastSenderId?: string;
    lastMessageAt?: any;
}

export default function RishtaDashboard() {
    const { user, loading, logout, verifyEmail, refreshUser, isImpersonating, stopImpersonating } = useAuth();
    const { t } = useLanguage();
    const router = useRouter();
    const searchParams = useSearchParams();
    const tabParam = searchParams.get('tab');
    const adminChatParam = searchParams.get('adminChat');

    // UI State
    // Voice Intro States
    const [isRecording, setIsRecording] = useState(false);
    const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
    const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
    const [recordingTime, setRecordingTime] = useState(0);
    const [isUploadingVoice, setIsUploadingVoice] = useState(false);
    const [isAutoScrolling, setIsAutoScrolling] = useState(false);
    const [isAutoScrollPaused, setIsAutoScrollPaused] = useState(false);
    const [showBoostWidget, setShowBoostWidget] = useState(true);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);

    // Delete & Deactivate Account States
    const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState(false);
    const [deleteConfirmText, setDeleteConfirmText] = useState('');
    const [isDeletingAccount, setIsDeletingAccount] = useState(false);
    const [showDeactivateModal, setShowDeactivateModal] = useState(false);
    const [isDeactivating, setIsDeactivating] = useState(false);
    const [deactivateReason, setDeactivateReason] = useState('');
    const [deleteReason, setDeleteReason] = useState('');

    useEffect(() => {
        const timer = setTimeout(() => {
            setShowBoostWidget(false);
        }, 60000);
        return () => clearTimeout(timer);
    }, []);
    const timerRef = useRef<NodeJS.Timeout | null>(null);

    // Video Intro States
    const [isRecordingVideo, setIsRecordingVideo] = useState(false);
    const [videoBlob, setVideoBlob] = useState<Blob | null>(null);
    const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
    const videoRecorderRef = useRef<MediaRecorder | null>(null);
    const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
    const videoStreamRef = useRef<MediaStream | null>(null);

    // Delete Account Handler
    const handleDeleteAccountSelf = async () => {
        if (!user) return;
        if (deleteConfirmText !== 'DELETE MY ACCOUNT') {
            toast.error("Please type the exact phrase to confirm.");
            return;
        }
        if (!deleteReason.trim()) {
            toast.error("Please share a polite reason before deleting.");
            return;
        }

        try {
            setIsDeletingAccount(true);
            const idToken = await user.getIdToken();
            const response = await fetch('/api/user/delete', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    userId: user.uid,
                    idToken,
                    deleteReason: deleteReason.trim()
                })
            });

            const data = await response.json();
            if (response.ok && data.success) {
                toast.success("Your account and biodata have been permanently deleted.");
                setShowDeleteConfirmModal(false);
                setDeleteConfirmText('');
                await logout();
                router.push('/login');
            } else {
                toast.error(data.error || "Failed to delete account. Please try again.");
            }
        } catch (error: any) {
            console.error("Error during self deletion:", error);
            toast.error(error.message || "An unexpected error occurred. Please try again later.");
        } finally {
            setIsDeletingAccount(false);
        }
    };

    // Deactivate Account Handler
    const handleDeactivateAccountSelf = async () => {
        if (!user) return;
        if (!deactivateReason.trim()) {
            toast.error("Please share a polite reason before deactivating.");
            return;
        }
        try {
            setIsDeactivating(true);
            const { updateDoc, doc } = await import('firebase/firestore');
            const threeMonthsInMs = 90 * 24 * 60 * 60 * 1000;
            const deletionTimestamp = new Date(Date.now() + threeMonthsInMs);

            await updateDoc(doc(db, 'users', user.uid), {
                status: 'deactivated',
                deactivatedAt: new Date(),
                scheduledDeletionAt: deletionTimestamp,
                deactivatedReason: deactivateReason.trim()
            });

            // Log deactivation to permanent audit log
            try {
                const { addDoc, collection } = await import('firebase/firestore');
                await addDoc(collection(db, 'admin_audit_logs'), {
                    adminId: 'self',
                    action: 'candidate_deactivated',
                    targetUserId: user.uid,
                    targetUserName: myProfile?.name || 'Unknown',
                    itsNumber: myProfile?.itsNumber || 'Unknown',
                    reason: deactivateReason.trim(),
                    timestamp: new Date()
                });
            } catch (auditErr) {
                console.error("Audit log write failed for deactivation:", auditErr);
            }

            toast.success("Your profile has been successfully deactivated.");
            setShowDeactivateModal(false);
            refreshUser();
        } catch (error: any) {
            console.error("Error during self deactivation:", error);
            toast.error(error.message || "Failed to deactivate account. Please try again.");
        } finally {
            setIsDeactivating(false);
        }
    };

    // Voice Intro Handlers
    const startRecording = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const mediaRecorder = new MediaRecorder(stream);
            mediaRecorderRef.current = mediaRecorder;
            const chunks: Blob[] = [];

            mediaRecorder.ondataavailable = (e) => chunks.push(e.data);
            mediaRecorder.onstop = () => {
                const blob = new Blob(chunks, { type: 'audio/webm' });
                setAudioBlob(blob);
                setAudioPreviewUrl(URL.createObjectURL(blob));
            };

            mediaRecorder.start();
            setIsRecording(true);
            setRecordingTime(0);
            timerRef.current = setInterval(() => {
                setRecordingTime((prev) => {
                    if (prev >= 30) {
                        stopRecording();
                        return 30;
                    }
                    return prev + 1;
                });
            }, 1000);
        } catch (err) {
            toast.error("Microphone access denied or not available.");
        }
    };

    const stopRecording = () => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
            mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
        }
        setIsRecording(false);
        if (timerRef.current) clearInterval(timerRef.current);
    };

    const handleUploadVoice = async () => {
        if (!audioBlob || !user) return;
        setIsUploadingVoice(true);
        try {
            // Convert Blob to Base64 String
            const reader = new FileReader();
            reader.readAsDataURL(audioBlob);
            reader.onloadend = async () => {
                const base64Audio = reader.result as string;

                // Directly save Base64 string to Firestore (like selfies)
                await updateDoc(doc(db, 'users', user.uid), {
                    voiceIntroUrl: base64Audio
                });

                toast.success("Voice Intro saved to profile! ✨");
                setAudioBlob(null);
                setAudioPreviewUrl(null);
                refreshUser();
                setIsUploadingVoice(false);
            };
        } catch (err) {
            toast.error("Failed to save voice intro.");
            setIsUploadingVoice(false);
        }
    };

    const handleDeleteVoice = async () => {
        if (!user || !window.confirm("Delete your voice intro?")) return;
        try {
            await updateDoc(doc(db, 'users', user.uid), {
                voiceIntroUrl: null
            });
            toast.success("Voice Intro removed.");
            refreshUser();
        } catch (err) {
            toast.error("Failed to delete.");
        }
    };

    // --- VIDEO INTRO HANDLERS ---
    const startVideoRecording = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ 
                video: { 
                    width: { ideal: 480 }, 
                    height: { ideal: 640 },
                    facingMode: "user" 
                }, 
                audio: true 
            });
            videoStreamRef.current = stream;
            
            setIsRecordingVideo(true); 
            // The video element will mount now, and its ref callback will handle srcObject assignment.
            
            const mediaRecorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8' });
            videoRecorderRef.current = mediaRecorder;
            const chunks: Blob[] = [];

            mediaRecorder.ondataavailable = (e) => chunks.push(e.data);
            mediaRecorder.onstop = () => {
                const blob = new Blob(chunks, { type: 'video/webm' });
                setVideoBlob(blob);
                setVideoPreviewUrl(URL.createObjectURL(blob));
                if (videoPreviewRef.current) {
                    videoPreviewRef.current.srcObject = null;
                }
                // Stop all tracks to release camera
                mediaRecorder.stream.getTracks().forEach(track => track.stop());
                videoStreamRef.current = null;
            };

            mediaRecorder.start();
            setIsRecordingVideo(true);
            setRecordingTime(0);
            timerRef.current = setInterval(() => {
                setRecordingTime((prev) => {
                    if (prev >= 15) {
                        stopVideoRecording();
                        return 15;
                    }
                    return prev + 1;
                });
            }, 1000);
        } catch (err) {
            toast.error("Camera access denied.");
        }
    };

    const stopVideoRecording = () => {
        if (videoRecorderRef.current && videoRecorderRef.current.state !== 'inactive') {
            videoRecorderRef.current.stop();
        }
        if (videoStreamRef.current) {
            videoStreamRef.current.getTracks().forEach(track => track.stop());
            videoStreamRef.current = null;
        }
        setIsRecordingVideo(false);
        if (timerRef.current) clearInterval(timerRef.current);
    };

    const handleUploadVideo = async () => {
        if (!videoBlob || !user) return;
        setIsUploadingVoice(true); // Reusing uploading state
        try {
            const reader = new FileReader();
            reader.readAsDataURL(videoBlob);
            reader.onloadend = async () => {
                const base64Video = reader.result as string;
                if (base64Video.length > 1048487) { // 1MB Firestore limit
                    toast.error("Video is too large. Please record a shorter or lower quality video.");
                    setIsUploadingVoice(false);
                    return;
                }
                await updateDoc(doc(db, 'users', user.uid), {
                    videoIntroUrl: base64Video,
                    videoStatus: 'pending'
                });
                toast.success("Video Handshake submitted for verification! 🎥");
                // 🔔 Dispatch push notification to admin only
                fetch('/api/notify/push', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        notifyAdmin: true,
                        title: `🎥 Video Handshake Verification`,
                        body: `${myProfile?.name || 'A candidate'} submitted a video handshake for verification.`,
                        url: '/admin/approvals',
                        data: {
                            userId: user.uid,
                            type: 'video_verification'
                        }
                    })
                }).catch(() => {});
                setVideoBlob(null);
                setVideoPreviewUrl(null);
                refreshUser();
                setIsUploadingVoice(false);
            };
        } catch (err) {
            toast.error("Failed to save video.");
            setIsUploadingVoice(false);
        }
    };

    const handleDeleteVideo = async () => {
        if (!user || !window.confirm("Delete your video handshake intro?")) return;
        try {
            await updateDoc(doc(db, 'users', user.uid), {
                videoIntroUrl: null
            });
            toast.success("Video Handshake removed.");
            refreshUser();
        } catch (err) {
            toast.error("Failed to delete.");
        }
    };

    const [activeTab, setActiveTab] = useState<'mybiodata' | 'discovery' | 'requests' | 'messages' | 'notifications' | 'soulsync'>('discovery');
    const [isSoulSyncActive, setIsSoulSyncActive] = useState<boolean>(false);

    // Sync tab with URL
    useEffect(() => {
        if (tabParam === 'notifications') {
            setActiveTab('notifications');
            router.replace('/', { scroll: false });
        } else if (tabParam === 'discovery') {
            setActiveTab('discovery');
            router.replace('/', { scroll: false });
        }
    }, [tabParam, router]);

    // Handle Admin Chat deep link (Help Icon)
    useEffect(() => {
        if (adminChatParam === 'open') {
            setShowAdminHelpChat(true);
            // Clean up URL to prevent continuous reopening
            const params = new URLSearchParams(searchParams.toString());
            params.delete('adminChat');
            const newQuery = params.toString();
            router.replace(newQuery ? `/?${newQuery}` : '/', { scroll: false });
        }
    }, [adminChatParam, router, searchParams]);

    // Handle Direct Chat deep link from profile page
    const directChatParam = searchParams.get('directChat');
    useEffect(() => {
        if (directChatParam && user) {
            getDoc(doc(db, 'users', directChatParam)).then((snap) => {
                if (snap.exists()) {
                    const d = snap.data();
                    const connectionId = `direct_${[user.uid, directChatParam].sort().join('_')}`;
                    handleStartDirectChat({
                        id: connectionId,
                        otherUserId: directChatParam,
                        name: d.name || 'Candidate',
                        imageUrl: d.libasImageUrl || undefined
                    });
                }
            });
            const params = new URLSearchParams(searchParams.toString());
            params.delete('directChat');
            const newQuery = params.toString();
            router.replace(newQuery ? `/?${newQuery}` : '/', { scroll: false });
        }
    }, [directChatParam, user]);
    const [dataLoading, setDataLoading] = useState(true);
    const [discoveryError, setDiscoveryError] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState("");

    // Live Data State
    const [discoveryProfiles, setDiscoveryProfiles] = useState<UserProfile[]>([]);
    const [allRequests, setAllRequests] = useState<RishtaRequest[]>([]);
    const [myProfile, setMyProfile] = useState<any>(null);

    // Feature Modules State
    const [activeChat, setActiveChat] = useState<{ id: string, otherUserId: string, name: string, imageUrl?: string, isAccepted?: boolean, otherUserMobile?: string, otherUserEmail?: string } | null>(null);
    const [decliningRequest, setDecliningRequest] = useState<{ id: string; requesterName: string; requesterEmail?: string } | null>(null);
    const [isDecliningSubmitting, setIsDecliningSubmitting] = useState(false);
    const [showCompareModal, setShowCompareModal] = useState(false);
    const [showReviewModal, setShowReviewModal] = useState(false);
    const [showUserGuide, setShowUserGuide] = useState(false);

    // Infinite scroll state for Discovery feed (renders 12 initially for fast mobile paint, loads more on scroll)
    const [visibleDiscoveryCount, setVisibleDiscoveryCount] = useState(12);
    const loadMoreRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        const el = loadMoreRef.current;
        if (!el) return;
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0]?.isIntersecting) {
                    setVisibleDiscoveryCount((prev) => prev + 12);
                }
            },
            { rootMargin: '400px' }
        );
        observer.observe(el);
        return () => observer.disconnect();
    });

    // Open Chat Testing Mode State
        // SoulSync Settings Listener
    useEffect(() => {
        getDoc(doc(db, 'system_settings', 'soulsync'))
            .then((snap) => {
                if (snap.exists()) {
                    setIsSoulSyncActive(snap.data()?.isSoulSyncActive === true);
                } else {
                    setIsSoulSyncActive(false);
                }
            })
            .catch(() => setIsSoulSyncActive(false));
    }, []);

    const [openChatData, setOpenChatData] = useState<{
        isOpenChatActive?: boolean;
        expiresAt?: string | null;
        durationLabel?: string;
        customNote?: string;
    }>(() => {
        if (typeof window !== 'undefined') {
            try {
                const cached = localStorage.getItem('cached_open_chat_data');
                if (cached) return JSON.parse(cached);
            } catch (_) {}
        }
        return { isOpenChatActive: true, durationLabel: 'Open Now (Take Benefit ASAP)' };
    });
    const [openChatTimeLeft, setOpenChatTimeLeft] = useState<string>('Open Now — Connect ASAP');
    const [isChatBannerDismissed, setIsChatBannerDismissed] = useState<boolean>(true);
    const [showOpenChatSheet, setShowOpenChatSheet] = useState<boolean>(false);
    const [showDiscoveryFilters, setShowDiscoveryFilters] = useState<boolean>(false);
    const chipsScrollRef = useRef<HTMLDivElement>(null);
    const [chipsCanScrollLeft, setChipsCanScrollLeft] = useState(false);
    const [chipsCanScrollRight, setChipsCanScrollRight] = useState(false);
    const [chipsAtEnd, setChipsAtEnd] = useState(false);

    const updateChipsScrollState = () => {
        const el = chipsScrollRef.current;
        if (!el) return;
        const hasOverflow = el.scrollWidth > el.clientWidth + 2;
        setChipsCanScrollLeft(el.scrollLeft > 4);
        setChipsCanScrollRight(hasOverflow && el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
        setChipsAtEnd(hasOverflow && el.scrollLeft + el.clientWidth >= el.scrollWidth - 6);
    };
    const [isQuotaExceeded, setIsQuotaExceeded] = useState(false);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            try {
                sessionStorage.removeItem('open_chat_banner_dismissed');
            } catch (_) {}
        }

        // 1. Immediate server API fetch (immune to client Firestore rules propagation / cache issues)
        fetch('/api/admin/open-chat')
            .then(res => res.json())
            .then(data => {
                if (data?.settings) {
                    setOpenChatData(data.settings);
                    try { localStorage.setItem('cached_open_chat_data', JSON.stringify(data.settings)); } catch (_) {}
                }
            })
            .catch(() => {});

        // 2. One-time Firestore document fetch
        getDoc(doc(db, 'system_settings', 'chat_window'))
            .then((snap) => {
                if (snap.exists()) {
                    const s = snap.data() as any;
                    setOpenChatData(s);
                    try { localStorage.setItem('cached_open_chat_data', JSON.stringify(s)); } catch (_) {}
                } else {
                    setOpenChatData({ isOpenChatActive: false });
                }
            })
            .catch((err) => {
                console.error('Error fetching chat_window:', err);
            });
    }, []);

    const isOpenChatActive = !!openChatData.isOpenChatActive && (!openChatData.expiresAt || new Date(openChatData.expiresAt).getTime() > Date.now());

    useEffect(() => {
        // First-visit Open Chat announcement modal/sheet (so it's read without pushing cards down)
        if (typeof window !== 'undefined' && isOpenChatActive) {
            try {
                if (!localStorage.getItem('open_chat_sheet_seen_v1')) {
                    setShowOpenChatSheet(true);
                }
            } catch (_) {}
        }
    }, [isOpenChatActive]);

    // Gentle "Waiting for Your Reply" reminder for active conversations where the other person sent the last message
    const awaitingReplyReq = useMemo(() => {
        if (!user) return null;
        const candidates = allRequests.filter(r =>
            (r.status === 'accepted' || (isOpenChatActive && (r.isOpenChat || r.status === 'open_chat'))) &&
            r.lastSenderId &&
            r.lastSenderId !== user.uid
        );
        if (candidates.length === 0) return null;
        return candidates.sort((a, b) => {
            const ta = a.lastMessageAt?.toMillis ? a.lastMessageAt.toMillis() : 0;
            const tb = b.lastMessageAt?.toMillis ? b.lastMessageAt.toMillis() : 0;
            return tb - ta;
        })[0];
    }, [allRequests, user, isOpenChatActive]);

    useEffect(() => {
        if (!isOpenChatActive || !openChatData.expiresAt) {
            setOpenChatTimeLeft(openChatData.expiresAt ? (openChatData.durationLabel || 'Ending Soon') : 'Open Now — Connect ASAP');
            return;
        }
        const tick = () => {
            const diff = new Date(openChatData.expiresAt!).getTime() - Date.now();
            if (diff <= 0) {
                setOpenChatTimeLeft('Ending Soon');
            } else {
                const hours = Math.floor(diff / (1000 * 60 * 60));
                const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
                setOpenChatTimeLeft(`${hours}h ${mins}m remaining`);
            }
        };
        tick();
        const id = setInterval(tick, 10000);
        return () => clearInterval(id);
    }, [isOpenChatActive, openChatData.expiresAt, openChatData.durationLabel]);

    const handleStartDirectChat = async (targetUser: { id: string; otherUserId: string; name: string; imageUrl?: string }) => {
        if (!user) return;
        if (isQuotaExceeded) {
            toast.error("Traffic quota limit reached. Please refresh page to reconnect.");
            return;
        }

        try {
            // First: Attempt Server API (uses Admin SDK - zero permission issues)
            const res = await fetch('/api/chat/initiate-direct', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    currentUserId: user.uid,
                    targetUserId: targetUser.otherUserId
                })
            });

            if (res.status === 403 || res.status === 400) {
                return;
            }

            if (!res.ok) {
                // Fallback to client setDoc with merge: true (never calls getDoc first)
                const reqRef = doc(db, 'rishta_requests', targetUser.id);
                await setDoc(reqRef, {
                    from: user.uid,
                    to: targetUser.otherUserId,
                    participants: [user.uid, targetUser.otherUserId],
                    status: 'open_chat',
                    isOpenChat: true,
                    timestamp: serverTimestamp(),
                    updatedAt: serverTimestamp()
                }, { merge: true });
            }
        } catch (err) {
            console.warn('Direct chat initiation notice:', err);
            try {
                const reqRef = doc(db, 'rishta_requests', targetUser.id);
                await setDoc(reqRef, {
                    from: user.uid,
                    to: targetUser.otherUserId,
                    participants: [user.uid, targetUser.otherUserId],
                    status: 'open_chat',
                    isOpenChat: true,
                    timestamp: serverTimestamp(),
                    updatedAt: serverTimestamp()
                }, { merge: true });
            } catch (clientErr) {
                console.error('Client room setDoc fallback:', clientErr);
            }
        }

        setActiveChat({
            id: targetUser.id,
            otherUserId: targetUser.otherUserId,
            name: targetUser.name,
            imageUrl: targetUser.imageUrl
        });
        setActiveTab('messages');
    };
    const [showPremiumModal, setShowPremiumModal] = useState(false);
    const [paying, setPaying] = useState(false);
    const [adminLastSeen, setAdminLastSeen] = useState<string | null>(null);
    const [userMsgInput, setUserMsgInput] = useState('');
    const [showMyProfileModal, setShowMyProfileModal] = useState(false);
    const [activePreviewPhotoIdx, setActivePreviewPhotoIdx] = useState(0);
    const [showPreviewLightbox, setShowPreviewLightbox] = useState(false);

    // Admin Messaging State
    const [adminMsgThread, setAdminMsgThread] = useState<{ id: string; text: string; from: 'admin' | 'user'; createdAt: any }[]>([]);
    const [showAdminMessages, setShowAdminMessages] = useState(false);
    const [itsReuploadUrl, setItsReuploadUrl] = useState<string | null>(null);
    const [showVerifiedCelebration, setShowVerifiedCelebration] = useState(false);
    const [showAdminHelpChat, setShowAdminHelpChat] = useState(false);
    const [unreadNotifCount, setUnreadNotifCount] = useState(0);
    const [notifications, setNotifications] = useState<any[]>([]);
    const [recentViews, setRecentViews] = useState<any[]>([]);
    const [bookmarkedProfileIds, setBookmarkedProfileIds] = useState<Set<string>>(new Set());

    // Mobile Verification State
    const [showMobileVerifyModal, setShowMobileVerifyModal] = useState(false);
    const [showMobileMenu, setShowMobileMenu] = useState(false);

    // VoIP Call States
    const [isVoIPCallOpen, setIsVoIPCallOpen] = useState(false);
    const [voipRoomName, setVoipRoomName] = useState("");
    const [voipOtherUserName, setVoipOtherUserName] = useState("");

    const handleStartVoIPCall = (connectionId: string, otherName: string) => {
        // Create a unique room name based on connectionId
        const room = `DBohraRishta_Call_${connectionId.substring(0, 12)}_${Date.now().toString().slice(-4)}`;
        setVoipRoomName(room);
        setVoipOtherUserName(otherName);
        setIsVoIPCallOpen(true);
        triggerHaptic(HapticPatterns.SUCCESS);
    };

    useEffect(() => {
        const handleOpenMenu = () => setShowMobileMenu(true);
        window.addEventListener('trigger-mobile-menu', handleOpenMenu);
        return () => window.removeEventListener('trigger-mobile-menu', handleOpenMenu);
    }, []);
    const [newMobileVerifyInput, setNewMobileVerifyInput] = useState('');
    const [mobileVerifyOtpSent, setMobileVerifyOtpSent] = useState(false);
    const [mobileVerifyLoading, setMobileVerifyLoading] = useState(false);
    const [mobileVerifyOtpCode, setMobileVerifyOtpCode] = useState('');

    const handleSendMobileVerify = async () => {
        if (!user?.email) {
            toast.error("No registered email found for verification.");
            return;
        }
        setMobileVerifyLoading(true);
        try {
            const res = await fetch('/api/otp/send', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: user.email }),
            });
            const data = await res.json();
            if (data.success) {
                setMobileVerifyOtpSent(true);
                toast.success("Verification code sent to " + user.email);
            } else {
                toast.error(data.error || "Failed to send code");
            }
        } catch {
            toast.error("Connection error. Try again.");
        } finally {
            setMobileVerifyLoading(false);
        }
    };

    const handleVerifyMobileVerify = async () => {
        if (!mobileVerifyOtpCode || mobileVerifyOtpCode.length !== 6) {
            toast.error("Enter the 6-digit verification code.");
            return;
        }
        if (!user?.email) return;
        setMobileVerifyLoading(true);
        try {
            const res = await fetch('/api/otp/verify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: user.email, code: mobileVerifyOtpCode }),
            });
            const data = await res.json();
            if (!data.success) {
                toast.error(data.error || "Invalid verification code");
                return;
            }
            // OTP verified — save the new mobile to Firestore
            await updateDoc(doc(db, "users", user.uid), {
                mobile: newMobileVerifyInput,
                verifiedPhone: newMobileVerifyInput,
            });

            setMobileVerifyOtpSent(false);
            setShowMobileVerifyModal(false);
            setMobileVerifyOtpCode('');
            toast.success("✅ Mobile number verified successfully!");
        } catch (error: any) {
            toast.error("Error: " + error.message);
        } finally {
            setMobileVerifyLoading(false);
        }
    };
    const [showOnlyBookmarked, setShowOnlyBookmarked] = useState(false);
    const [showOnlySameCity, setShowOnlySameCity] = useState(false);
    const [showOnlyActiveToday, setShowOnlyActiveToday] = useState(false);
    const [agePrefMin, setAgePrefMin] = useState<number | null>(null);
    const [agePrefMax, setAgePrefMax] = useState<number | null>(null);
    const [mutualBookmarkIds, setMutualBookmarkIds] = useState<Set<string>>(new Set());
    const [showOnlyMutualBookmarks, setShowOnlyMutualBookmarks] = useState(false);
    const [seenProfileIds, setSeenProfileIds] = useState<Set<string>>(new Set());
    const [showOnlyUnseen, setShowOnlyUnseen] = useState(false);
    const [showOnlyNewThisWeek, setShowOnlyNewThisWeek] = useState(false);

    useEffect(() => {
        if (!user) return;
        fetch(`/api/views/seen?userId=${user.uid}`)
            .then(r => r.ok ? r.json() : { seenProfileIds: [] })
            .then(data => {
                setSeenProfileIds(new Set(data.seenProfileIds || []));
            })
            .catch(() => {});
    }, [user]);

    const refreshMutualBookmarks = async () => {
        if (!user) return;
        try {
            const res = await fetch(`/api/bookmarks/mutual?userId=${user.uid}`);
            if (res.ok) {
                const data = await res.json();
                setMutualBookmarkIds(new Set(data.mutualProfileIds || []));
            }
        } catch (err) {
            console.warn('Mutual bookmarks refresh notice:', err);
        }
    };

    useEffect(() => {
        if (user) refreshMutualBookmarks();
    }, [user]);
    const [latestBroadcast, setLatestBroadcast] = useState<{ id: string; title?: string; message: string; type?: string } | null>(null);
    
    useEffect(() => {
        if (latestBroadcast) {
            const timer = setTimeout(() => {
                localStorage.setItem(`dismissed_broadcast_${latestBroadcast.id}`, 'true');
                setLatestBroadcast(null);
            }, 15000);
            return () => clearTimeout(timer);
        }
    }, [latestBroadcast]);

    const [generatingBiodata, setGeneratingBiodata] = useState(false);
    const [platformStats, setPlatformStats] = useState({ count: 50, activeNow: 5 });

    useEffect(() => {
        if (loading) return;
        const timer1 = setTimeout(updateChipsScrollState, 50);
        const timer2 = setTimeout(updateChipsScrollState, 400);
        window.addEventListener('resize', updateChipsScrollState);

        let ro: ResizeObserver | null = null;
        if (typeof ResizeObserver !== 'undefined' && chipsScrollRef.current) {
            ro = new ResizeObserver(() => updateChipsScrollState());
            ro.observe(chipsScrollRef.current);
        }

        return () => {
            clearTimeout(timer1);
            clearTimeout(timer2);
            window.removeEventListener('resize', updateChipsScrollState);
            ro?.disconnect();
        };
    }, [loading, myProfile, isOpenChatActive, platformStats]);
    const [performanceData, setPerformanceData] = useState({ views: 0, requests: 0 });
    const biodataRef = useRef<HTMLDivElement>(null);

    // Filter State for Discovery
    const [filters, setFilters] = useState({
        education: '',
        location: '',
        maritalStatus: '',
    });

    const [showSelfieModal, setShowSelfieModal] = useState(false);
    const [selfieImageUrl, setSelfieImageUrl] = useState<string | null>(null);
    const [uploadingSelfie, setUploadingSelfie] = useState(false);
    const selfieInputRef = useRef<HTMLInputElement>(null);

    const computeMatchScore = (me: any, them: any) => {
        if (!me || !them) return 50;

        const myGender = (me.gender || '').toLowerCase().trim();
        const theirGender = (them.gender || '').toLowerCase().trim();
        // Bohra Rishta Matching: Same-gender profiles have zero compatibility
        if (myGender && theirGender && myGender === theirGender) {
            return 0;
        }

        let score = 70;

        const calculateAge = (dobString: string) => {
            if (!dobString) return 25;
            const birthDate = new Date(dobString);
            const today = new Date();
            let age = today.getFullYear() - birthDate.getFullYear();
            const m = today.getMonth() - birthDate.getMonth();
            if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
                age--;
            }
            return age;
        };

        const myAge = calculateAge(me.dob);
        const theirAge = calculateAge(them.dob);
        const ageDiff = Math.abs(myAge - theirAge);

        // Strict Age Compatibility (Premium Matching)
        if (me.gender === 'male') {
            // Male Rule: No more than 7 years older, no more than 12 years younger
            const isOlderThanLimit = theirAge > myAge + 7;
            const isYoungerThanLimit = theirAge < myAge - 12;
            
            if (isOlderThanLimit || isYoungerThanLimit) {
                score -= 60; // Critical penalty for curated matches
            } else if (theirAge <= myAge && theirAge >= myAge - 8) {
                score += 15; // Ideal range
            } else {
                score -= ageDiff * 2;
            }
        } else if (me.gender === 'female') {
            // Female Rule: Usually seek same age or older
            const isTooYoung = theirAge < myAge - 7;
            const isTooOld = theirAge > myAge + 12;
            
            if (isTooYoung || isTooOld) {
                score -= 60;
            } else if (theirAge >= myAge && theirAge <= myAge + 8) {
                score += 15; // Ideal range
            } else {
                score -= ageDiff * 2;
            }
        }

        const myHobbies = (me.hobbies || '').toLowerCase();
        const theirHobbies = (them.hobbies || '').toLowerCase();
        const myReqs = (me.partnerQualities || '').toLowerCase();
        const theirReqs = (them.partnerQualities || '').toLowerCase();

        if (myHobbies && theirHobbies) {
            const hWords = myHobbies.split(/[,\s]+/).filter((w: string) => w.length > 3);
            hWords.forEach((w: string) => {
                if (theirHobbies.includes(w)) score += 5;
            });
        }

        if (myReqs && (them.education || them.profession)) {
            const rWords = myReqs.split(/[,\s]+/).filter((w: string) => w.length > 3);
            let matched = false;
            rWords.forEach((w: string) => {
                if ((them.education || '').toLowerCase().includes(w) || (them.profession || '').toLowerCase().includes(w) || theirHobbies.includes(w)) {
                    matched = true;
                }
            });
            if (matched) score += 10;
        }

        return Math.min(99, Math.max(0, score));
    };

    const dailyPicks = useMemo(() => {
        if (!user || discoveryProfiles.length === 0 || !myProfile) return [];
        
        const myGender = (myProfile.gender || '').toLowerCase().trim();
        const isAdminNonImpersonating = myProfile.role === 'admin' && !isImpersonating;
        const targetGender = myGender === 'male' ? 'female' : (myGender === 'female' ? 'male' : (isAdminNonImpersonating ? 'all' : null));
        if (!targetGender) return [];

        // Stable random seed based on uid + date
        const today = new Date().toISOString().split('T')[0];
        const seedStr = user.uid + today;
        let seed = 0;
        for (let i = 0; i < seedStr.length; i++) seed += seedStr.charCodeAt(i);
        
        const seededRandom = () => {
            seed = (seed * 9301 + 49297) % 233280;
            return seed / 233280;
        };

        // Filter for "High Quality" matches (Strict Opposite Gender & Age Expectations)
        const pool = [...discoveryProfiles].filter(p => {
            if (p.id === user.uid) return false;
            const candGender = (p.gender || '').toLowerCase().trim();
            if (targetGender !== 'all') {
                if (candGender !== targetGender) return false;
            } else if (myGender) {
                if (candGender === myGender) return false;
            }
            const score = computeMatchScore(myProfile, p);
            return score >= 60; // Strictly filter out unsuitable curated matches (e.g., 44yo for 23yo)
        });

        if (pool.length === 0) return [];

        const picks: UserProfile[] = [];
        const poolCopy = [...pool];
        const numToPick = Math.min(4, poolCopy.length);
        
        for (let i = 0; i < numToPick; i++) {
            const idx = Math.floor(seededRandom() * poolCopy.length);
            const picked = poolCopy.splice(idx, 1)[0];
            if (picked) picks.push(picked);
        }
        return picks;
    }, [user, discoveryProfiles, myProfile, isImpersonating]);

    // Compress the selfie on selection (same pattern as libasImageUrl)
    const handleSelfieFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = (event) => {
            const img = new Image();
            img.src = event.target?.result as string;
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const MAX_WIDTH = 600;
                const scaleSize = MAX_WIDTH / img.width;
                if (scaleSize < 1) {
                    canvas.width = MAX_WIDTH;
                    canvas.height = img.height * scaleSize;
                } else {
                    canvas.width = img.width;
                    canvas.height = img.height;
                }
                const ctx = canvas.getContext('2d');
                ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
                setSelfieImageUrl(canvas.toDataURL('image/jpeg', 0.5));
            };
        };
    };

    const handleSelfieUpload = async () => {
        if (!user || !selfieImageUrl) {
            toast.error('Please take a selfie first');
            return;
        }
        setUploadingSelfie(true);
        try {
            await updateDoc(doc(db, 'users', user.uid), {
                selfieImageUrl: selfieImageUrl,
                selfieStatus: 'pending',
                isPhotoVerified: false
            });
            toast.success('Selfie submitted for verification!');
            // 🔔 Dispatch push notification to admin only
            fetch('/api/notify/push', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    notifyAdmin: true,
                    title: `📸 Selfie Verification Request`,
                    body: `${myProfile?.name || 'A candidate'} submitted a selfie for verification.`,
                    url: '/admin/approvals',
                    data: {
                        userId: user.uid,
                        type: 'selfie_verification'
                    }
                })
            }).catch(() => {});
            setShowSelfieModal(false);
            setSelfieImageUrl(null);
        } catch (err: any) {
            toast.error('Upload failed: ' + err.message);
        } finally {
            setUploadingSelfie(false);
        }
    };

    // Unblur Request State

    // Subscribe to latest broadcast
    useEffect(() => {
        if (!user) return;

        // --- Heartbeat Logic ---
        const updateStatus = async (status: boolean) => {
            if (!user || user.uid === 'admin-panel-service-account') return;
            // Ghosting Prevention: Don't track online status if Admin is impersonating
            if (isImpersonating) return;

            try {
                const userRef = doc(db, 'users', user.uid);
                await updateDoc(userRef, {
                    isOnline: status,
                    lastActive: serverTimestamp()
                });
            } catch (e) {
                console.error("Status Update Failed", e);
            }
        };

        updateStatus(true);
        const interval = setInterval(() => updateStatus(true), 3 * 60 * 1000); // Heartbeat every 3m

        // Check Login Streak
        const handleStreakCheck = async () => {
            if (!user || isImpersonating) return;
            const docRef = doc(db, 'users', user.uid);
            const snap = await getDoc(docRef);
            if (!snap.exists()) return;

            const data = snap.data();
            const now = new Date();
            const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            const lastLogin = data.lastLoginDate?.toDate ? data.lastLoginDate.toDate() : (data.lastLoginDate ? new Date(data.lastLoginDate) : null);

            if (!lastLogin) {
                await updateDoc(docRef, { lastLoginDate: serverTimestamp(), loginStreak: 1 });
            } else {
                const lastDay = new Date(lastLogin.getFullYear(), lastLogin.getMonth(), lastLogin.getDate());
                const diff = (today.getTime() - lastDay.getTime()) / (86400000);
                if (diff === 1) await updateDoc(docRef, { lastLoginDate: serverTimestamp(), loginStreak: increment(1) });
                else if (diff > 1) await updateDoc(docRef, { lastLoginDate: serverTimestamp(), loginStreak: 1 });
            }
        };
        handleStreakCheck();

        // Fetch Stats
        const fetchStats = () => {
            fetch('/api/public-stats').then(r => r.json()).then(d => {
                if (d.success) setPlatformStats({ count: d.count, activeNow: d.activeNow });
            }).catch(() => { });
        };
        fetchStats();
        const statsIv = setInterval(fetchStats, 60000);

        // Process Pending Referrals

        // Process Pending Referrals
        const processReferral = async () => {
            if (!user || isImpersonating) return;
            const pendingRef = localStorage.getItem('pending_referral_code');
            if (!pendingRef) return;

            const uDoc = await getDoc(doc(db, 'users', user.uid));
            if (uDoc.exists() && uDoc.data().referredBy) {
                localStorage.removeItem('pending_referral_code');
                return;
            }
            if (pendingRef === user.uid) {
                localStorage.removeItem('pending_referral_code');
                return;
            }

            try {
                await updateDoc(doc(db, 'users', user.uid), { referredBy: pendingRef, referredAt: serverTimestamp() });
                await updateDoc(doc(db, 'users', pendingRef), { referralCount: increment(1), isCommunityContributor: true });
                localStorage.removeItem('pending_referral_code');
                toast.success("Joined via Community Referral! 🤝", { icon: '✨' });
            } catch (e) { localStorage.removeItem('pending_referral_code'); }
        };
        processReferral();

        // Cleanup: Set offline when tab closes/unmounts
        const handleVisibilityChange = () => {
            if (document.visibilityState === 'hidden') updateStatus(false);
            else updateStatus(true);
        };
        document.addEventListener('visibilitychange', handleVisibilityChange);

        const q = query(collection(db, 'broadcasts'), orderBy('createdAt', 'desc'), limit(1));
        const unsub = onSnapshot(q, (snap) => {
            if (!snap.empty) {
                const bDoc = snap.docs[0];
                const bId = bDoc.id;
                const dismissed = localStorage.getItem(`dismissed_broadcast_${bId}`);
                if (!dismissed) {
                    setLatestBroadcast({ id: bId, ...bDoc.data() } as any);
                }
            }
        }, (err) => {
            console.error("Broadcast Listener Error:", err);
        });
        return () => {
            unsub();
            clearInterval(interval);
            clearInterval(statsIv);
            updateStatus(false);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, [user]);

    // Request Notification permission ONLY ONCE on mount
    useEffect(() => {
        if (!user) return;
        const hasRequested = sessionStorage.getItem('notif_requested');
        if (!hasRequested) {
            sessionStorage.setItem('notif_requested', 'true');
            const timer = setTimeout(() => requestNotificationPermission(user.uid), 2500);
            return () => clearTimeout(timer);
        }
    }, [user]);

    // Subscribe to bookmarks (pauses when tab is hidden)
    useEffect(() => {
        if (!user) return;

        const q = query(collection(db, 'bookmarks'), where('userId', '==', user.uid));
        let unsub: (() => void) | null = null;

        const start = () => {
            if (unsub || document.visibilityState === 'hidden') return;
            unsub = onSnapshot(q, (snap) => {
                const ids = new Set<string>();
                snap.docs.forEach(d => ids.add(d.data().profileId));
                setBookmarkedProfileIds(ids);
            }, (err) => {
                console.error("Bookmarks Listener Error:", err);
            });
        };

        const stop = () => {
            if (unsub) {
                unsub();
                unsub = null;
            }
        };

        const onVis = () => {
            if (document.visibilityState === 'hidden') stop();
            else start();
        };

        start();
        document.addEventListener('visibilitychange', onVis);
        return () => {
            document.removeEventListener('visibilitychange', onVis);
            stop();
        };
    }, [user]);

    // Fetch profile views once on mount
    useEffect(() => {
        if (!user) return;
        const q = query(
            collection(db, 'profile_views'),
            where('profileId', '==', user.uid),
            orderBy('timestamp', 'desc'),
            limit(10)
        );
        getDocs(q)
            .then((snap) => {
                // Deduplicate by viewerId to show only valid, named recent visitors
                const unique = new Map();
                snap.docs.forEach(d => {
                    const data = d.data();
                    const vId = data.viewerId;
                    const vName = (data.viewerName || '').trim();
                    if (
                        !vId ||
                        vId === user.uid ||
                        vId.includes('admin-') ||
                        vId.includes('service-account') ||
                        !vName ||
                        vName.toLowerCase() === 'anonymous'
                    ) {
                        return;
                    }
                    if (!unique.has(vId)) {
                        unique.set(vId, { id: d.id, ...data, viewerName: vName });
                    }
                });
                setRecentViews(Array.from(unique.values()));
            })
            .catch((err) => {
                console.error("Profile Views Fetch Error:", err);
            });
    }, [user]);

    // Accept Request Contact Modal
    const [acceptingRequest, setAcceptingRequest] = useState<RishtaRequest | null>(null);
    const [acceptMobile, setAcceptMobile] = useState('');
    const [acceptEmail, setAcceptEmail] = useState('');
    const [acceptError, setAcceptError] = useState('');
    const isInitialNotifLoad = useRef(true);

    // Subscribe to notifications collection
    useEffect(() => {
        if (!user) return;
        const q = query(
            collection(db, 'users', user.uid, 'notifications'),
            orderBy('createdAt', 'desc'),
            limit(30)
        );
        const unsub = onSnapshot(q, (snap) => {
            const notifs = snap.docs
                .map(d => ({ id: d.id, ...d.data() } as any))
                .filter(n => n.audience !== 'admin' && n.data?.audience !== 'admin');
            setNotifications(notifs);

            // Calculate unread
            const unread = notifs.filter(n => !n.isRead).length;
            setUnreadNotifCount(unread);

            // Trigger real-time browser push/pop-up for incoming notifications
            if (!isInitialNotifLoad.current) {
                snap.docChanges().forEach((change) => {
                    if (change.type === 'added') {
                        const data = change.doc.data();
                        if (data.audience === 'admin' || data.data?.audience === 'admin') return;
                        const title = data.title || 'New Notification';
                        const body = data.message || data.body || 'You have an update on 53DBohraRishta';
                        
                        // In-app toast
                        toast(body, { icon: '🔔', duration: 5000 });

                        // Native Browser / PWA Notification
                        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
                            try {
                                new Notification(title, {
                                    body,
                                    icon: '/icon-192.png',
                                    badge: '/icon-192.png'
                                });
                            } catch (_) {}
                        }
                    }
                });
            } else {
                isInitialNotifLoad.current = false;
            }
        }, (err) => {
            console.error("Notifications Listener Error:", err);
        });
        return () => unsub();
    }, [user]);

    // --- 🛡️ ADMIN SUPPORT THREAD LISTENER ---
    useEffect(() => {
        if (!user) return;

        // Listen to the specific thread for this user under admin_messages
        const q = query(
            collection(db, `admin_messages/${user.uid}/thread`),
            orderBy('createdAt', 'asc')
        );

        const unsub = onSnapshot(q, (snap) => {
            const msgs = snap.docs.map(d => {
                const data = d.data();
                return {
                    id: d.id,
                    text: data.text || '',
                    from: data.from || 'admin',
                    createdAt: data.createdAt
                } as any;
            });
            setAdminMsgThread(msgs);
        }, (err) => {
            console.error("Admin Thread Listener Error:", err);
        });

        return () => unsub();
    }, [user]);

    // Fetch Admin Last Seen for Help Chat (one-time fetch)
    useEffect(() => {
        if (!db) return;
        const q = query(collection(db, 'users'), where('role', '==', 'admin'), limit(1));
        getDocs(q).then((snap: any) => {
            if (!snap.empty) {
                const adminData = snap.docs[0].data();
                if (adminData.lastActive) {
                    const lastActive = adminData.lastActive.toDate();
                    const diff = Date.now() - lastActive.getTime();
                    if (diff < 5 * 60 * 1000) setAdminLastSeen('Online');
                    else {
                        setAdminLastSeen(new Intl.DateTimeFormat('en-IN', {
                            hour: 'numeric',
                            minute: 'numeric',
                            hour12: true,
                            day: 'numeric',
                            month: 'short'
                        }).format(lastActive));
                    }
                }
            }
        }).catch(() => {});
    }, []);

    const markAllNotificationsRead = async () => {
        if (!user || notifications.length === 0) return;
        const unread = notifications.filter(n => !n.isRead);
        if (unread.length === 0) return;

        const { writeBatch, doc } = await import('firebase/firestore');
        const batch = writeBatch(db);
        unread.forEach(n => {
            const ref = doc(db, 'users', user.uid, 'notifications', n.id);
            batch.update(ref, { isRead: true });
        });
        await batch.commit();
    };

    const dismissNotification = async (notificationId: string) => {
        if (!user) return;
        try {
            const { deleteDoc, doc } = await import('firebase/firestore');
            await deleteDoc(doc(db, 'users', user.uid, 'notifications', notificationId));
        } catch (e) {
            toast.error("Failed to dismiss notification.");
        }
    };

    // Handle tab change to clear notifications
    useEffect(() => {
        if (activeTab === 'notifications' && user) {
            markAllNotificationsRead();
        }
    }, [activeTab, user]);


    const handleSendMessageToAdmin = async () => {
        if (!userMsgInput.trim() || !user) return;
        const msgText = userMsgInput.trim();
        try {
            const msgRef = collection(db, 'admin_messages', user.uid, 'thread');
            await addDoc(msgRef, {
                text: msgText,
                from: 'user',
                createdAt: serverTimestamp(),
            });

            // Update user document for faster admin dashboard loading
            await updateDoc(doc(db, 'users', user.uid), {
                unreadMsgCountForAdmin: increment(1),
                totalMsgCount: increment(1),
                lastMsgFromUserAt: serverTimestamp()
            });

            // 🔔 Dispatch push notification to admin only
            fetch('/api/notify/push', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    notifyAdmin: true,
                    title: `💬 Help Message: ${myProfile?.name || 'Candidate'}`,
                    body: msgText.length > 80 ? msgText.substring(0, 80) + '...' : msgText,
                    url: '/admin/approvals',
                    data: {
                        userId: user.uid,
                        type: 'help_message'
                    }
                })
            }).catch(() => {});

            setUserMsgInput('');
        } catch (e: any) {
            toast.error('Could not send message.');
        }
    };

    const handleDownloadBiodata = async (format: 'png' | 'pdf' = 'png') => {
        if (!biodataRef.current) return;
        setGeneratingBiodata(true);
        try {
            // Give browser a moment to paint the hidden template
            await new Promise(r => setTimeout(r, 300));

            const { toPng, toBlob } = await import('html-to-image');
            
            if (format === 'png') {
                const dataUrl = await toPng(biodataRef.current, {
                    cacheBust: true,
                    pixelRatio: 5, // Extreme high resolution
                    backgroundColor: '#ffffff'
                });

                const link = document.createElement('a');
                link.href = dataUrl;
                link.download = `Biodata_${myProfile?.name?.replace(/\s+/g, '_') || 'Profile'}.png`;
                link.click();
                toast.success("High-res PNG downloaded! ✨");
            } else {
                // PDF Export
                const blob = await toBlob(biodataRef.current, {
                    cacheBust: true,
                    pixelRatio: 3, // Balanced for PDF
                    backgroundColor: '#ffffff'
                });

                if (!blob) throw new Error("Failed to generate PDF");

                const { jsPDF } = await import('jspdf');
                const img = new Image();
                img.src = URL.createObjectURL(blob);
                
                img.onload = () => {
                    const pdf = new jsPDF({
                        orientation: 'portrait',
                        unit: 'px',
                        format: [img.width / 3, img.height / 3] // Scale back for manageable file size
                    });
                    
                    pdf.addImage(img, 'PNG', 0, 0, img.width / 3, img.height / 3);
                    pdf.save(`Biodata_${myProfile?.name?.replace(/\s+/g, '_') || 'Profile'}.pdf`);
                    toast.success("PDF generated successfully! 📄");
                };
            }
        } catch (err) {
            console.error(err);
            toast.error("Failed to generate biodata.");
        } finally {
            setGeneratingBiodata(false);
        }
    };

    const handleShareImageBiodata = async () => {
        if (!biodataRef.current || !user || !myProfile) return;
        setGeneratingBiodata(true);
        try {
            // Immediate UI feedback
            toast.loading("Generating your Premium Biodata... Please wait.", { id: 'sharing_toast' });
            
            // Give browser a moment to paint the hidden template
            await new Promise(r => setTimeout(r, 500));

            const { toBlob } = await import('html-to-image');

            // Generate a super-high-resolution image for clear zooming (pixelRatio 5)
            const blob = await toBlob(biodataRef.current, {
                cacheBust: true,
                pixelRatio: 5, 
                backgroundColor: '#ffffff'
            });

            if (!blob) throw new Error("Failed to generate image blob");

            const fileName = `Biodata_${myProfile.name?.replace(/\s+/g, '_') || 'Candidate'}.png`;
            const imageFile = new File([blob], fileName, { type: 'image/png' });

            const shareUrl = `${window.location.origin}/profile?id=${user.uid}`;
            const shareText = `Assalamu Alaiykum! 🤝\n\nI am sharing my Official Digital Biodata from the 53DBohraRishta Community Platform. I have attached my verified Image biodata for your review.\n\n🔗 Click here to view my full interactive profile, verified ITS card, and to express interest:\n${shareUrl}\n\nJazak'Allah!`;

            // Check if native sharing with files is supported
            if (navigator.canShare && navigator.canShare({ files: [imageFile] })) {
                await navigator.share({
                    files: [imageFile],
                    text: shareText,
                    title: `Biodata - ${myProfile.name}`
                }).catch(() => { });
            } else {
                // Fallback: download if sharing isn't supported
                const dataUrl = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = dataUrl;
                link.download = fileName;
                link.click();
                URL.revokeObjectURL(dataUrl);
                toast.success("Ready to share! (Biodata saved to gallery)");
                
                // Also open WhatsApp with the text
                const waUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
                window.open(waUrl, '_blank');
            }
        } catch (err) {
            console.error('Image Share failed:', err);
            toast.error("Sharing failed. Try manual download.");
        } finally {
            toast.dismiss('sharing_toast');
            setGeneratingBiodata(false);
        }
    };

    const handleSharePDFOnWhatsApp = async () => {
        if (!biodataRef.current || !user || !myProfile) return;
        setGeneratingBiodata(true);
        try {
            toast.loading("Preparing Premium PDF Biodata...", { id: 'sharing_pdf_toast' });
            
            // Wait for DOM
            await new Promise(r => setTimeout(r, 600));

            const { toBlob } = await import('html-to-image');
            const blob = await toBlob(biodataRef.current, {
                cacheBust: true,
                pixelRatio: 2, 
                backgroundColor: '#ffffff'
            });

            if (!blob) throw new Error("Failed to generate image blob");

            const { jsPDF } = await import('jspdf');
            const img = new Image();
            img.src = URL.createObjectURL(blob);
            
            await new Promise((resolve, reject) => {
                img.onload = async () => {
                    try {
                        const pdf = new jsPDF({
                            orientation: 'portrait',
                            unit: 'px',
                            format: [img.width / 2, img.height / 2]
                        });
                        pdf.addImage(img, 'PNG', 0, 0, img.width / 2, img.height / 2, undefined, 'FAST');
                        
                        const fileName = `Biodata_${myProfile.name?.replace(/\s+/g, '_') || 'Member'}.pdf`;
                        const pdfBlob = pdf.output('blob');
                        const pdfFile = new File([pdfBlob], fileName, { type: 'application/pdf' });

                        const shareUrl = `${window.location.origin}/profile?id=${user.uid}`;
                        const shareText = `Assalamu Alaiykum! 🤝\n\nI am sharing my Official Digital Biodata from the 53DBohraRishta Community Platform. I have attached my verified PDF biodata for your review.\n\n🔗 Click here to view my full interactive profile, verified ITS card, and to express interest:\n${shareUrl}\n\nJazak'Allah!`;

                        const triggerFallback = () => {
                            // Copy to clipboard first as backup
                            if (navigator.clipboard && navigator.clipboard.writeText) {
                                navigator.clipboard.writeText(shareText).catch(console.error);
                            }

                            const link = document.createElement('a');
                            link.href = URL.createObjectURL(pdfBlob);
                            link.download = fileName;
                            link.click();
                            
                            setTimeout(() => {
                                const waUrl = `whatsapp://send?text=${encodeURIComponent(shareText)}`;
                                const fallbackWaUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
                                
                                // Try direct protocol first, then web link
                                window.location.href = waUrl;
                                setTimeout(() => {
                                    if (document.hasFocus()) window.open(fallbackWaUrl, '_blank');
                                }, 500);
                            }, 300);
                            
                            toast.success("Biodata Ready! Message copied to clipboard.", { icon: '👏' });
                        };

                        if (navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
                            try {
                                // Proactively copy message to clipboard so user can "Paste" if text is missing
                                if (navigator.clipboard) await navigator.clipboard.writeText(shareText).catch(() => {});
                                
                                const messageSnippet = `Assalamu Alaiykum! 🤝\n\nI am sharing my Official Digital Biodata from the 53DBohraRishta Community Platform. I have attached my verified PDF biodata for your review. Jazak'Allah!`;

                                await navigator.share({
                                    files: [pdfFile],
                                    text: messageSnippet,
                                    url: shareUrl,
                                    title: `Biodata - ${myProfile.name}`
                                });
                            } catch (shareErr) {
                                console.warn('Native share failed, using fallback:', shareErr);
                                // If user cancelled, don't necessarily fallback to WhatsApp unless it's a real error
                                if ((shareErr as any).name !== 'AbortError') {
                                    triggerFallback();
                                }
                            }
                        } else {
                            triggerFallback();
                        }
                        resolve(null);
                    } catch (e) {
                        reject(e);
                    }
                };
                img.onerror = () => reject(new Error("Image failed to load"));
            });
        } catch (err) {
            console.error('PDF Share failed:', err);
            toast.error("Sharing failed.");
        } finally {
            toast.dismiss('sharing_pdf_toast');
            setGeneratingBiodata(false);
        }
    };

    const handleITSReupload = async (file: File) => {
        if (!user || !file) return;
        if (file.size > 5 * 1024 * 1024) { toast.error('Image must be less than 5MB'); return; }
        try {
            const reader = new FileReader();
            reader.readAsDataURL(file);
            reader.onload = async (event) => {
                const dataUrl = event.target?.result as string;
                setItsReuploadUrl(dataUrl);
                await updateDoc(doc(db, 'users', user.uid), {
                    itsImageUrl: dataUrl,
                    status: 'pending_verification',
                    adminMessage: '',
                    isItsVerified: false,
                });
                toast.success('ITS photo updated! Submitted for re-verification.');
                // 🔔 Dispatch push notification to admin only
                fetch('/api/notify/push', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        notifyAdmin: true,
                        title: `🪪 ITS Card Re-Verification Request`,
                        body: `${myProfile?.name || 'A candidate'} uploaded a new ITS card photo for verification.`,
                        url: '/admin/approvals',
                        data: {
                            userId: user.uid,
                            type: 'its_verification'
                        }
                    })
                }).catch(() => {});
            };
        } catch (e: any) {
            toast.error('Failed to upload: ' + e.message);
        }
    };

    // 🎯 Professional First-time Tour using driver.js
    useEffect(() => {
        const hasSeenTour = localStorage.getItem('hasSeenTour');
        if (hasSeenTour) return;

        // Wait for user data and DOM to render before starting tour
        const startTour = () => {
            const driverObj = driver({
                showProgress: true,
                animate: true,
                allowClose: true,
                overlayColor: '#881337',
                overlayOpacity: 0.6,
                stagePadding: 8,
                nextBtnText: 'Next →',
                prevBtnText: '← Back',
                doneBtnText: '🎉 Let\'s Start!',
                steps: [
                    {
                        popover: {
                            title: '🌟 Welcome to 53DBohraRishta!',
                            description: 'Assalaamu Alaykum! This is your trusted halal matrimonial platform. Let\'s take a quick tour to help you find your perfect match. أمين',
                            align: 'center',
                        }
                    },
                    {
                        element: '#mybiodata-nav-tab',
                        popover: {
                            title: '📋 My Biodata',
                            description: 'This is your profile section. Keep your biodata complete and up to date — a strong profile gets more interest requests!',
                            side: 'bottom',
                            align: 'center',
                        },
                        onHighlightStarted: () => setActiveTab('mybiodata'),
                    },
                    {
                        element: '#profile-completeness-section',
                        popover: {
                            title: '✏️ Complete Your Profile',
                            description: 'Click here to update your biodata, upload your ITS photo and contact details. Your profile must be verified before you can connect with others.',
                            side: 'right',
                            align: 'start',
                        },
                        onHighlightStarted: () => setActiveTab('mybiodata'),
                    },
                    {
                        element: '#selfie-verification-row',
                        popover: {
                            title: '🤳 Selfie Verification',
                            description: 'Boost your profile trust by 100%! Upload a quick selfie to get the Blue Shield badge, which makes your profile stand out in search results.',
                            side: 'bottom',
                            align: 'center',
                        },
                        onHighlightStarted: () => setActiveTab('mybiodata'),
                    },
                    {
                        element: '#download-biodata-btn',
                        popover: {
                            title: '📄 Download Digital Biodata',
                            description: 'Generate a premium, professionally formatted PDF biodata with a secure verification QR code to share with families offline.',
                            side: 'top',
                            align: 'center',
                        },
                        onHighlightStarted: () => setActiveTab('mybiodata'),
                    },
                    {
                        element: '#discovery-nav-tab',
                        popover: {
                            title: '🔍 Search Profile (Discovery)',
                            description: 'Browse verified profiles from the Dawoodi Bohra community worldwide. Filter by name, jamaat, location or education.',
                            side: 'bottom',
                            align: 'center',
                        },
                        onHighlightStarted: () => setActiveTab('discovery'),
                    },
                    {
                        element: '#discovery-search-input',
                        popover: {
                            title: '🔎 Search & Filter',
                            description: 'Use the search bar to quickly find candidates by name, jamaat, or location. All profiles are ITS verified for authenticity.',
                            side: 'bottom',
                            align: 'start',
                        },
                        onHighlightStarted: () => setActiveTab('discovery'),
                    },
                    {
                        element: '#requests-nav-tab',
                        popover: {
                            title: '💌 Interest Requests',
                            description: 'View and manage all your incoming and outgoing interest requests. Accept requests from compatible matches to share contact details.',
                            side: 'bottom',
                            align: 'center',
                        },
                        onHighlightStarted: () => setActiveTab('requests'),
                    },
                    {
                        element: '#messages-nav-tab',
                        popover: {
                            title: '🤝 Accepted Connections',
                            description: 'Once an interest is mutually accepted, photos unblur and contact info is revealed. You can also start a protected chat here.',
                            side: 'bottom',
                            align: 'center',
                        },
                        onHighlightStarted: () => setActiveTab('messages'),
                    },
                ],
                onDestroyStarted: () => {
                    localStorage.setItem('hasSeenTour', 'true');
                    setActiveTab('discovery');
                    driverObj.destroy();
                },
            });
            driverObj.drive();
        };

        // Start after 2.5s so all elements have rendered
        const timer = setTimeout(startTour, 2500);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (loading) return;
        if (!user) {
            router.push('/login');
            return;
        }

        let unsubOutgoing: (() => void) | null = null;
        let unsubIncoming: (() => void) | null = null;
        let currentOutSnap: any = null;
        let currentInSnap: any = null;

        const resolveAndSetRequests = async (outSnap: any, inSnap: any) => {
            let requestsRaw: any[] = [];
            if (outSnap) { outSnap.forEach((d: any) => requestsRaw.push({ id: d.id, ...d.data(), isIncoming: false })); }
            if (inSnap) { inSnap.forEach((d: any) => requestsRaw.push({ id: d.id, ...d.data(), isIncoming: true })); }

            // Deduplicate to show only the latest request per target user
            const latestRequests = new Map();
            for (const req of requestsRaw) {
                const targetId = req.isIncoming ? req.from : req.to;
                const existing = latestRequests.get(targetId);
                const reqTime = req.timestamp?.toMillis ? req.timestamp.toMillis() : (req.timestamp || 0);
                const extTime = existing?.timestamp?.toMillis ? existing.timestamp.toMillis() : (existing?.timestamp || 0);
                if (!existing || reqTime > extTime) {
                    latestRequests.set(targetId, req);
                }
            }
            requestsRaw = Array.from(latestRequests.values());

            const resolvedOrNull = await Promise.all(
                requestsRaw.map(async (req): Promise<RishtaRequest | null> => {
                    const targetId = req.isIncoming ? req.from : req.to;

                    // Ghosting Prevention: Auto-expire pending requests older than 14 days
                    if (req.status === "pending_response" && req.timestamp) {
                        const reqDate = req.timestamp?.toDate ? req.timestamp.toDate() : new Date(req.timestamp);
                        const diffDays = Math.floor((new Date().getTime() - reqDate.getTime()) / (1000 * 3600 * 24));
                        if (diffDays >= 14) {
                            updateDoc(doc(db, "rishta_requests", req.id), { status: "expired" }).catch(() => {});
                            req.status = "expired";
                        }
                    }

                    try {
                        if (!targetId || targetId === user.uid || targetId.includes('service-account') || targetId.includes('admin-')) return null;

                        const uRef = await getDoc(doc(db, "users", targetId));
                        if (!uRef.exists()) return null;
                        const uData = uRef.data();
                        if (uData.role === 'admin' || uData.status === 'hold' || uData.status === 'deactivated' || uData.status === 'archived' || uData.isDeactivated === true || uData.status === 'deleted') {
                            return null;
                        }
                        return {
                            ...req,
                            otherUserName: uData.name || "Bohra Member",
                            otherUserLocation: uData.hizratLocation || uData.city || "Bohra",
                            otherUserEducation: uData.education || "",
                            otherUserMobile: uData.mobile || "Not Shared",
                            otherUserEmail: uData.email || "Not Shared",
                            otherUserLibasUrl: uData.libasImageUrl || null,
                            otherUserBlurSecurityEnabled: uData.isBlurSecurityEnabled !== false,
                            otherUserId: targetId,
                        };
                    } catch {
                        return null;
                    }
                })
            );

            const resolvedRequests = resolvedOrNull.filter((r): r is RishtaRequest => r !== null);
            setAllRequests(resolvedRequests.sort((a, b) => b.status.localeCompare(a.status)));
            setDataLoading(false);
        };

        const setupRequestsListeners = () => {
            const outgoingQ = query(collection(db, "rishta_requests"), where("from", "==", user.uid), limit(50));
            const incomingQ = query(collection(db, "rishta_requests"), where("to", "==", user.uid), limit(50));

            unsubOutgoing = onSnapshot(outgoingQ, (snap) => {
                currentOutSnap = snap;
                if (currentInSnap) resolveAndSetRequests(currentOutSnap, currentInSnap);
            }, (err) => console.error("Outgoing Requests Error:", err));
            unsubIncoming = onSnapshot(incomingQ, (snap) => {
                currentInSnap = snap;
                if (currentOutSnap) resolveAndSetRequests(currentOutSnap, currentInSnap);
            }, (err) => console.error("Incoming Requests Error:", err));
        };

        let unsubDiscovery: (() => void) | null = null;
        let currentSubscribedGender: string | null = null;

        const unsubMe = onSnapshot(doc(db, "users", user.uid), (meRef) => {
            const profileData = meRef.data() || {};

            // Critical Redirection Guard:
            // If doc doesn't exist OR form is incomplete, send to onboarding.
            // SKIP this for Admins or if Impersonating.
            const isAdminSession = typeof window !== 'undefined' && localStorage.getItem('admin_auth_token') === 'secure_admin_session_active';
            if (!isImpersonating && !isAdminSession && profileData.role !== 'admin') {
                const isLegacyVerified = profileData.isItsVerified === true || profileData.status === 'verified' || profileData.status === 'approved';
                if (!meRef.exists() || (!profileData.isCandidateFormComplete && !isLegacyVerified)) {
                    console.log("Redirecting to onboarding: Incomplete profile.");
                    router.push('/onboarding');
                    return;
                }
            }

            setMyProfile({ id: meRef.id, ...profileData } as any);

            // Performance metrics are now derived directly from myProfile fields in the UI
            // to ensure consistency and prevent clobbering from multiple listeners.

            const isVerified = profileData.isItsVerified === true || profileData.status === 'verified' || profileData.status === 'approved';
            const celebCountKey = `verified_celebration_count_${user.uid}`;
            const sessionCountedKey = `verified_celeb_counted_${user.uid}`;
            if (isVerified) {
                const guideKey = `user_guide_seen_${user.uid}`;
                if (!localStorage.getItem(guideKey)) {
                    setShowUserGuide(true);
                    try { localStorage.setItem(guideKey, '1'); } catch {}
                }
            }

            if ((profileData.status === 'rejected' || profileData.status === 'hold' || profileData.status === 'pending_verification') && !isImpersonating) {
                setDataLoading(false);
                return;
            }

            // --- 🔒 STRICT GENDER SEGREGATION LOGIC ---
            // A Male candidate MUST ONLY see Female candidate profiles.
            // A Female candidate MUST ONLY see Male candidate profiles.
            const rawGender = (profileData.gender || '').toLowerCase().trim();
            const isAdminNonImpersonating = profileData.role === 'admin' && !isImpersonating;

            let targetGender: 'male' | 'female' | 'all' | null = null;
            if (rawGender === 'male') {
                targetGender = 'female';
            } else if (rawGender === 'female') {
                targetGender = 'male';
            } else if (isAdminNonImpersonating) {
                targetGender = 'all';
            }

            if (!targetGender) {
                console.warn("[Discovery] Candidate gender not yet set. Waiting for profile to specify gender.");
                setDataLoading(false);
                return;
            }

            // Re-subscribe if opposite gender target has changed or not yet initialized
            if (currentSubscribedGender !== targetGender) {
                if (unsubDiscovery) {
                    unsubDiscovery();
                    unsubDiscovery = null;
                }
                currentSubscribedGender = targetGender;

                // Server-side Firestore query strictly scoped to target opposite gender (one-time getDocs to prevent heartbeat-triggered re-reads)
                const discoveryQuery = targetGender === 'all'
                    ? query(collection(db, "users"), where("isItsVerified", "==", true), limit(60))
                    : query(collection(db, "users"), where("gender", "==", targetGender), where("isItsVerified", "==", true), limit(60));

                getDocs(discoveryQuery).then((snap) => {
                    let profiles: UserProfile[] = [];
                    snap.forEach(d => {
                        const data = d.data();
                        const candGender = (data.gender || '').toLowerCase().trim();
                        const isDeactivated = data.status === 'deactivated' || data.status === 'archived' || data.status === 'deleted';

                        // Multi-tier opposite-gender verification
                        const matchesGender = targetGender === 'all'
                            ? (rawGender ? candGender !== rawGender : true)
                            : candGender === targetGender;

                        if (d.id !== user.uid && !isDeactivated && matchesGender) {
                            profiles.push({ id: d.id, ...data } as UserProfile);
                        }
                    });

                    // Real-time sort: Online first, then by last active time descending
                    profiles.sort((a, b) => {
                        const onlineA = a.isOnline || false;
                        const onlineB = b.isOnline || false;
                        if (onlineA && !onlineB) return -1;
                        if (!onlineA && onlineB) return 1;

                        const getTime = (val: any) => {
                            if (!val) return 0;
                            if (typeof val.toMillis === 'function') return val.toMillis();
                            if (val.seconds) return val.seconds * 1000;
                            const d = new Date(val);
                            return isNaN(d.getTime()) ? 0 : d.getTime();
                        };

                        return getTime(b.lastActive) - getTime(a.lastActive);
                    });

                    setDiscoveryProfiles(profiles);
                    try {
                        const trimmed = profiles.slice(0, 40).map((p: any) => ({
                            id: p.id,
                            name: p.name,
                            gender: p.gender,
                            age: p.age,
                            city: p.city,
                            profilePhotoUrl: p.profilePhotoUrl,
                            isItsVerified: p.isItsVerified,
                            maritalStatus: p.maritalStatus,
                            education: p.education,
                            profession: p.profession,
                            lastActive: p.lastActive
                        }));
                        localStorage.setItem(`cached_discovery_${user.uid}_${targetGender}`, JSON.stringify(trimmed));
                        // Clean up legacy unpartitioned key
                        localStorage.removeItem('cached_discovery_profiles');
                    } catch (storageErr) {
                        console.warn("Storage quota exceeded or storage unavailable:", storageErr);
                    }
                    setDiscoveryError(null);
                    setIsQuotaExceeded(false);
                    setDataLoading(false);
                }, (err: any) => {
                    console.error("Discovery Listener Error:", err);
                    const isQuota = err?.code === 'resource-exhausted' || err?.message?.toLowerCase()?.includes('quota');
                    if (isQuota) {
                        setIsQuotaExceeded(true);
                    }
                    try {
                        const cached = localStorage.getItem(`cached_discovery_${user.uid}_${targetGender}`);
                        if (cached) {
                            const parsed = JSON.parse(cached);
                            const validProfiles = Array.isArray(parsed)
                                ? parsed.filter((p: any) => {
                                    const cg = (p.gender || '').toLowerCase().trim();
                                    return targetGender === 'all' ? (rawGender ? cg !== rawGender : true) : cg === targetGender;
                                })
                                : [];
                            setDiscoveryProfiles(validProfiles);
                            setDiscoveryError("Live updates paused due to high traffic quota. Showing previously saved candidates.");
                        } else {
                            setDiscoveryError("Traffic quota reached. Please refresh page in a moment to resume.");
                        }
                    } catch (_) {
                        setDiscoveryError("Traffic quota reached. Please refresh page to reconnect.");
                    }
                    setDataLoading(false); // At least stop loading
                });
            }
        }, (err) => {
            console.error("Self Profile Listener Error:", err);
            setDataLoading(false);
        });


        // --- Heartbeat Logic ---
        const updateOnlineStatus = async (online: boolean) => {
            if (!user || isImpersonating) return;
            try {
                await updateDoc(doc(db, 'users', user.uid), {
                    isOnline: online,
                    lastActive: serverTimestamp()
                });
            } catch (e) { }
        };

        const heartbeat = setInterval(() => updateOnlineStatus(true), 30000);
        updateOnlineStatus(true);

        const handleVisibilityChange = () => {
            updateOnlineStatus(document.visibilityState === 'visible');
        };
        document.addEventListener('visibilitychange', handleVisibilityChange);

        setupRequestsListeners();

        return () => {
            clearInterval(heartbeat);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            if (unsubOutgoing) unsubOutgoing();
            if (unsubIncoming) unsubIncoming();
            unsubMe();
            unsubDiscovery?.();
        };
    }, [user, loading, router]);


    const handleRequestAction = async (requestId: string, newStatus: string, reason?: string) => {

        try {
            const updatePayload: any = { status: newStatus };
            if (newStatus === 'rejected') {
                updatePayload.rejectionReason = reason || null;
                updatePayload.declinedAt = serverTimestamp();
            }
            await updateDoc(doc(db, "rishta_requests", requestId), updatePayload);

            // Optimistic UI update
            setAllRequests(prev => prev.map(r => r.id === requestId ? { ...r, status: newStatus, rejectionReason: reason } : r));

            // --- 🔔 In-App Notification to Requester ---
            const requestGroup = allRequests.find(r => r.id === requestId);
            if (requestGroup && requestGroup.from && requestGroup.from !== user?.uid) {
                await addDoc(collection(db, 'users', requestGroup.from, 'notifications'), {
                    type: newStatus === 'accepted' ? 'request_accepted' : 'request_declined',
                    title: newStatus === 'accepted' ? 'INTEREST ACCEPTED' : 'REQUEST DECLINED',
                    message: newStatus === 'accepted'
                        ? `${myProfile?.name || 'Someone'} has accepted your interest! You can now view their contact details.`
                        : reason ? `${myProfile?.name || 'Someone'} has responded: "${reason}"` : `${myProfile?.name || 'Someone'} has declined your interest request.`,
                    isRead: false,
                    createdAt: serverTimestamp()
                });

                // 🔔 Real-Time Web & App Push Notification to Requester
                if (newStatus === 'accepted') {
                    fetch('/api/notify/push', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            targetUserId: requestGroup.from,
                            title: '💍 Interest Request Accepted!',
                            body: `Alhamdulillah! ${myProfile?.name || 'Candidate'} accepted your interest request. You can now chat directly!`,
                            url: '/?tab=messages'
                        })
                    }).catch(() => {});
                }

                // --- ✅ Bug Fix: Increment acceptedInterestsCount on the original requester's profile when accepted ---
                if (newStatus === 'accepted') {
                    updateDoc(doc(db, 'users', requestGroup.from), {
                        acceptedInterestsCount: increment(1)
                    }).catch(e => console.error('acceptedInterestsCount update error', e));
                }

                // --- 💌 Email Notification for Declined Requests ---
                if (newStatus === "rejected") {
                    notifyInterestDeclined({
                        declinerName: myProfile?.name || 'Candidate',
                        declinerEmail: myProfile?.email || user?.email || '',
                        requesterName: requestGroup.otherUserName || 'Candidate',
                        requesterEmail: requestGroup.otherUserEmail || '',
                        declineMessage: reason
                    }).catch(e => console.error("Email notify error", e));
                }
            }

            if (newStatus === "rejected") {
                toast.success("Dignified closure sent with deeni adab.");
            } else {
                toast.success(`Request ${newStatus}!`);
            }
        } catch (error: any) {
            toast.error("Action failed: " + error.message);
        }
    };

    const handleDeclineConfirm = async (reason: string) => {
        if (!decliningRequest) return;
        setIsDecliningSubmitting(true);
        try {
            await handleRequestAction(decliningRequest.id, 'rejected', reason);
            setDecliningRequest(null);
        } finally {
            setIsDecliningSubmitting(false);
        }
    };

    const handleAcceptClick = (req: RishtaRequest) => {
        setAcceptError('');
        setAcceptMobile(myProfile?.mobile ? formatMobileDisplay(myProfile.mobileCode, myProfile.mobile) : '');
        setAcceptEmail(myProfile?.email || '');
        setAcceptingRequest(req);
    };

    const confirmAcceptRequest = async () => {
        setAcceptError('');
        if (!acceptMobile || !acceptEmail) {
            setAcceptError("Mobile and Email are compulsory to share when accepting.");
            return;
        }
        if (!user || !acceptingRequest) return;

        try {
            // --- ✅ Use splitMobileParts to correctly separate country code from local number ---
            const { mobileCode: newMobileCode, mobile: newMobile } = splitMobileParts(acceptMobile);

            await updateDoc(doc(db, "users", user.uid), {
                mobileCode: newMobileCode,
                mobile: newMobile,
                email: acceptEmail
            });
            await handleRequestAction(acceptingRequest.id, "accepted");

            // Integrated Hybrid Email Notifications for Acceptance (Dual Party + Admin CC)
            notifyRequestAccepted({
                acceptorName: myProfile?.name || 'Candidate',
                acceptorEmail: acceptEmail,
                acceptorMobile: `${newMobileCode} ${newMobile}`.trim(),
                requesterName: acceptingRequest.otherUserName,
                requesterEmail: acceptingRequest.otherUserEmail,
                requesterMobile: acceptingRequest.otherUserMobile
            }).catch(e => console.error("Email notify error", e));
            setAcceptMobile('');
            setAcceptEmail('');
            setAcceptingRequest(null);
            toast.success("Request accepted! Contacts shared.");
        } catch (err: any) {
            toast.error("Failed to accept: " + err.message);
        }
    };


    const handleUpgradeToPremium = async () => {
        if (!user) return;
        try {
            setPaying(true);
            // MOCK TRANSACTION DB CALL
            await updateDoc(doc(db, "users", user.uid), {
                isPremium: true,
                premiumSince: new Date().toISOString()
            });
            toast.success("Payment Successful! ₹53/mo plan active.", { icon: '🎉' });
            setShowPremiumModal(false);
        } catch (err: any) {
            toast.error("Payment failed: " + err.message);
        } finally {
            setPaying(false);
        }
    };

    const renderTabContent = () => {
        if (dataLoading) {
            return (
                <section className={`${activeTab === 'discovery' ? 'lg:col-span-3' : 'lg:col-span-4'} flex items-center justify-center p-24`}>
                    <Loader2 className="w-12 h-12 text-[#D4AF37] animate-spin" />
                </section>
            );
        }
        if (myProfile?.status === 'rejected' && !isImpersonating) {
            return (
                <section className={`${activeTab === 'discovery' ? 'lg:col-span-3' : 'lg:col-span-4'} flex items-center justify-center p-12`}>
                    <div className="bg-red-50 p-12 rounded-3xl shadow-sm text-center border border-red-100 flex flex-col items-center">
                        <X className="w-16 h-16 text-red-500 mb-4" />
                        <h2 className="text-2xl font-bold text-red-700 mb-2">Biodata Verification Rejected</h2>
                        <p className="text-red-600 mb-6 max-w-md">Your biodata has been reviewed and unfortunately was not approved at this time. Please check your messages from admin for details.</p>
                        <button onClick={() => router.push('/candidate-registration')} className="bg-red-600 text-white px-8 py-3 rounded-xl font-bold shadow-lg hover:bg-red-700 transition-all">Update My Biodata</button>
                    </div>
                </section>
            );
        }

        if (myProfile?.status === 'hold' || myProfile?.status === 'pending_verification') {
            const isPending = myProfile?.status === 'pending_verification';
            return (
                <section className={`${activeTab === 'discovery' ? 'lg:col-span-3' : 'lg:col-span-4'} flex items-center justify-center p-12`}>
                    <div className="bg-yellow-50 p-12 rounded-3xl shadow-sm text-center border border-yellow-100 flex flex-col items-center">
                        <Clock className="w-16 h-16 text-yellow-500 mb-4" />
                        <h2 className="text-2xl font-bold text-yellow-700 mb-2">
                            {isPending ? "Biodata Verification Pending" : "Biodata Verification On Hold"}
                        </h2>
                        <p className="text-yellow-600 mb-6 max-w-md">
                            {isPending 
                                ? "Your biodata has been submitted and is currently being reviewed by our administrators. This usually takes less than 24 hours."
                                : "Please upload your own ITS Card for verification. Once uploaded, it will take around or before 24 hours for verification."}
                        </p>
                        {isPending ? (
                            <button onClick={() => router.push('/candidate-registration')} className="bg-yellow-600 text-white px-8 py-3 rounded-xl font-bold shadow-lg hover:bg-yellow-700 transition-all">
                                View My Biodata
                            </button>
                        ) : (
                            <label className="inline-flex items-center gap-2 bg-[#881337] hover:bg-[#6b0f2b] text-white px-6 py-3 rounded-xl font-black text-sm shadow-lg ring-2 ring-amber-300 cursor-pointer transition-all active:scale-95">
                                <span>🪪 {itsReuploadUrl ? 'ITS Card Uploaded ✓' : 'Upload Your Own ITS Card'}</span>
                                <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => {
                                        const f = e.target.files?.[0];
                                        if (f) handleITSReupload(f);
                                    }}
                                />
                            </label>
                        )}
                    </div>
                </section>
            );
        }

        // Filter out profiles where there is already an accepted connection
        const hiddenProfileIds = new Set<string>();
        (allRequests || []).forEach(r => {
            if (r && r.status === "accepted") {
                const otherId = r.isIncoming ? r.from : r.to;
                if (otherId) hiddenProfileIds.add(otherId);
            }
        });

        const myGender = String(myProfile?.gender || '').toLowerCase().trim();
        const isAdminNonImpersonating = myProfile?.role === 'admin' && !isImpersonating;
        const targetGender = myGender === 'male' ? 'female' : (myGender === 'female' ? 'male' : (isAdminNonImpersonating ? 'all' : null));

        const availableProfiles = (discoveryProfiles || []).filter(p => {
            if (!p || !p.id) return false;
            if (user && p.id === user.uid) return false;
            if (hiddenProfileIds.has(p.id)) return false;
            const candGender = String(p.gender || '').toLowerCase().trim();
            // STRICT OPPOSITE-GENDER FILTER:
            if (targetGender && targetGender !== 'all') {
                if (candGender !== targetGender) return false;
            } else if (myGender) {
                if (candGender === myGender) return false;
            }
            return true;
        });

        switch (activeTab) {
            case 'requests':
                const pendingRequests = (allRequests || []).filter(r => r && (r.status === "pending_response" || (r.status === "pending" && r.isIncoming)) && r.otherUserName && r.otherUserName !== 'Unknown Member');
                return (
                    <section className="lg:col-span-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
                        <div className="flex justify-between items-center mb-6">
                            <h2 className="text-2xl font-bold font-serif">Interest Requests</h2>
                        </div>
                        {pendingRequests.length === 0 ? (
                            <div style={{ backgroundColor: '#ffffff', borderColor: '#f3f4f6' }} className="p-12 rounded-3xl shadow-sm text-center border flex flex-col items-center">
                                <ShieldCheck className="w-12 h-12 text-gray-300 mb-4" />
                                <p className="text-gray-500 font-bold">No active pending requests.</p>
                            </div>
                        ) : (
                            <div className="grid gap-4">
                                {pendingRequests.map((req) => (
                                    <div key={req.id} className="bg-gradient-to-r from-rose-50/80 via-white to-amber-50/70 p-5 rounded-2xl shadow-md border-2 border-rose-200 flex justify-between items-center transition-all hover:shadow-lg">
                                        <div className="flex items-center gap-4">
                                            <div className="w-14 h-14 bg-gradient-to-br from-[#881337] to-[#D4AF37] opacity-80 rounded-full flex items-center justify-center text-white font-bold border-2 border-white shadow-sm text-xl relative overflow-hidden shrink-0">
                                                {req.otherUserLibasUrl ? (
                                                    <img src={req.otherUserLibasUrl} alt="User" className={`absolute inset-0 w-full h-full object-cover transition-all duration-300 ${req.otherUserBlurSecurityEnabled ? 'blur-md scale-110 opacity-70' : 'opacity-100 scale-100'}`} />
                                                ) : (
                                                    <span className="z-10 relative">{(req.otherUserName || 'U').charAt(0)}</span>
                                                )}
                                                {req.otherUserBlurSecurityEnabled && !req.otherUserLibasUrl && <div className="absolute inset-0 backdrop-blur-md"></div>}
                                            </div>
                                            <div>
                                                {req.isSoulSync && (
                                                    <div className="inline-flex items-center gap-1.5 bg-gradient-to-r from-amber-400 to-yellow-400 text-rose-950 text-[10px] font-black px-2.5 py-0.5 rounded-full shadow-xs animate-pulse mb-1">
                                                        <Sparkles className="w-3 h-3 fill-rose-950" />
                                                        <span>✨ Chosen in SoulSync 8:00 PM Drop!</span>
                                                    </div>
                                                )}
                                                <h4 className="font-bold text-lg text-[#881337]">{req.otherUserName || 'Candidate'}{req.otherUserAge ? `, ${req.otherUserAge}` : ''}</h4>
                                                <p className="text-sm text-gray-500">{req.otherUserLocation || ''}</p>
                                            </div>
                                        </div>
                                        {req.isIncoming ? (
                                            <div className="flex gap-2">
                                                <button onClick={() => setDecliningRequest({ id: req.id, requesterName: req.otherUserName || 'Candidate', requesterEmail: req.otherUserEmail })} className="bg-red-50 text-red-600 p-3 rounded-full hover:bg-red-100 transition-colors shadow-sm" title="Decline with Adab-e-Radd"><X className="w-5 h-5" /></button>
                                                <button onClick={() => handleAcceptClick(req)} className="bg-[#881337] text-white p-3 rounded-full hover:bg-[#9F1239] transition-colors shadow-md"><Check className="w-5 h-5" /></button>
                                            </div>
                                        ) : (
                                            <div className="flex gap-2 items-center text-gray-500 text-sm font-bold bg-gray-50 px-4 py-2 rounded-full border border-gray-200">
                                                <Clock className="w-4 h-4" /> Sent
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                );
            case 'soulsync':
                return (
                    <SoulSyncTab
                        currentUser={user}
                        myProfile={myProfile}
                        availableProfiles={availableProfiles}
                        allRequests={allRequests}
                        onRequestSent={async (targetId: string, isSoulSync: boolean) => {
                            if (!user) return;
                            const reqRef = await addDoc(collection(db, 'rishta_requests'), {
                                from: user.uid,
                                to: targetId,
                                status: 'pending_response',
                                isSoulSync: true,
                                soulSyncDate: new Date().toISOString().slice(0, 10),
                                timestamp: serverTimestamp(),
                                updatedAt: serverTimestamp()
                            });
                            setAllRequests(prev => [...prev, {
                                id: reqRef.id,
                                from: user.uid,
                                to: targetId,
                                status: 'pending_response',
                                isIncoming: false,
                                isSoulSync: true
                            } as any]);
                            notifyInterestSent({
                                senderName: myProfile?.name || 'A candidate',
                                senderEmail: user?.email || '',
                                recipientName: 'Candidate',
                                recipientEmail: ''
                            }).catch(() => {});
                            fetch('/api/notify/push', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                    targetUserId: targetId,
                                    title: '✨ Golden SoulSync Alignment!',
                                    body: `${myProfile?.name || 'A verified candidate'} selected you in today's SoulSync 8:00 PM Drop!`,
                                    url: '/?tab=requests'
                                })
                            }).catch(() => {});
                        }}
                        onBrowseDiscovery={() => setActiveTab('discovery')}
                    />
                );
            case 'messages':
                const acceptedRequests = allRequests.filter(r => 
                    r && r.otherUserName && r.otherUserName !== 'Unknown Member' &&
                    (r.status === "accepted" || (isOpenChatActive && (r.isOpenChat || r.status === "open_chat")))
                );

                if (activeChat) {
                    return (
                        <section className="lg:col-span-4">
                            <ChatWindow
                                connectionId={activeChat.id}
                                otherUserId={activeChat.otherUserId}
                                otherUserName={activeChat.name}
                                otherUserImageUrl={activeChat.imageUrl}
                                isInterestAccepted={activeChat.isAccepted}
                                otherUserMobile={activeChat.otherUserMobile}
                                otherUserEmail={activeChat.otherUserEmail}
                                onClose={() => setActiveChat(null)}
                                onStartCall={() => handleStartVoIPCall(activeChat.id, activeChat.name)}
                                onBrowseProfiles={() => {
                                    setActiveChat(null);
                                    setActiveTab('discovery');
                                }}
                            />
                        </section>
                    );
                }

                const incomingInterestRequests = (allRequests || []).filter(
                    r => r && (r.status === 'pending_response' || (r.status === 'pending' && r.isIncoming))
                );
                return (
                    <section className="lg:col-span-4 animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-6">
                        <h2 className="text-2xl font-bold font-serif">Unblurred Alignments</h2>
                        {incomingInterestRequests.length > 0 && (
                            <div className="bg-white rounded-3xl shadow-sm border border-rose-200 overflow-hidden">
                                <div className="px-5 py-3 bg-gradient-to-r from-rose-100/80 to-amber-50 border-b border-rose-200 flex items-center justify-between">
                                    <span className="text-xs font-black uppercase tracking-wider text-[#881337]">
                                        💖 Interest Received ({incomingInterestRequests.length})
                                    </span>
                                    <span className="text-[10px] font-bold text-rose-700">Action Required</span>
                                </div>
                                <div className="divide-y divide-gray-100">
                                    {incomingInterestRequests.map((req) => (
                                        <div key={req.id} className="p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-gradient-to-r from-rose-50/60 via-white to-amber-50/40">
                                            <div
                                                onClick={() => router.push(`/profile?id=${req.otherUserId}&from=chat`)}
                                                className="flex items-center gap-3.5 cursor-pointer"
                                            >
                                                <div className="w-20 h-20 rounded-full bg-rose-50 border-2 border-rose-200 overflow-hidden flex items-center justify-center shrink-0 shadow-sm">
                                                    {req.otherUserLibasUrl ? (
                                                        <img
                                                            src={req.otherUserLibasUrl}
                                                            alt="Candidate"
                                                            className={`w-full h-full object-cover ${myProfile?.gender?.toLowerCase() === 'male' && req.otherUserBlurSecurityEnabled !== false ? 'blur-md scale-105' : ''}`}
                                                        />
                                                    ) : (
                                                        <span className="font-bold text-[#881337]">{(req.otherUserName || 'M').charAt(0)}</span>
                                                    )}
                                                </div>
                                                <div>
                                                    <p className="font-black text-gray-900 text-sm">{req.otherUserName || 'Bohra Member'}</p>
                                                    <p className="text-xs text-gray-500">{req.otherUserLocation || 'Bohra'} {req.otherUserEducation ? `• ${req.otherUserEducation}` : ''}</p>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2 shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={() => handleAcceptClick(req)}
                                                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-sm cursor-pointer"
                                                >
                                                    🤝 Accept Interest
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleRequestAction(req.id, 'rejected')}
                                                    className="px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold cursor-pointer"
                                                >
                                                    Decline
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                        {acceptedRequests.length === 0 ? (
                            isOpenChatActive ? (
                                <div className="bg-gradient-to-br from-rose-50/60 to-amber-50/60 p-8 md:p-12 rounded-3xl shadow-sm text-center border-2 border-dashed border-amber-300 flex flex-col items-center">
                                    <div className="w-16 h-16 bg-gradient-to-r from-emerald-500 to-teal-600 rounded-full flex items-center justify-center text-white mb-4 shadow-lg animate-bounce">
                                        <MessageCircle className="w-8 h-8" />
                                    </div>
                                    <h3 className="text-xl font-bold font-serif text-[#881337] mb-2">
                                        ✨ Direct Chat Window is Currently Active!
                                    </h3>
                                    <p className="text-gray-700 font-medium text-sm max-w-md mb-2">
                                        All registered and verified candidates can currently chat directly without requiring mutual interest approvals.
                                    </p>
                                    <p className="text-gray-500 text-xs max-w-md mb-6">
                                        Browse candidate profiles in Discovery and click <strong>&quot;💬 Open Chat&quot;</strong> on any profile to begin!
                                    </p>
                                    <button
                                        onClick={() => setActiveTab('discovery')}
                                        className="bg-gradient-to-r from-[#881337] to-[#9F1239] hover:from-[#9F1239] hover:to-[#881337] text-white font-bold px-7 py-3.5 rounded-2xl text-sm shadow-lg hover:shadow-xl active:scale-95 transition-all flex items-center gap-2"
                                    >
                                        <Search className="w-4 h-4" /> Browse Candidate Profiles to Chat
                                    </button>
                                </div>
                            ) : (
                                <div className="bg-white p-12 rounded-3xl shadow-sm text-center border border-gray-100 flex flex-col items-center">
                                    <MessageCircle className="w-12 h-12 text-gray-300 mb-4" />
                                    <p className="text-gray-500 font-bold">No accepted interest requests yet.</p>
                                    <p className="text-gray-400 text-sm mt-2">When a request is approved, their photos unblur and you can chat here!</p>
                                </div>
                            )
                        ) : (
                            <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden divide-y divide-gray-100">
                                {(() => {
                                    const incomingInterestIds = new Set(
                                        (allRequests || [])
                                            .filter(r => r && (r.status === 'pending_response' || (r.status === 'pending' && r.isIncoming)))
                                            .map(r => r.otherUserId || r.from)
                                            .filter(Boolean)
                                    );
                                    const interestReceivedList = acceptedRequests.filter(m => incomingInterestIds.has(m.otherUserId));
                                    const normalChatsList = acceptedRequests.filter(m => !incomingInterestIds.has(m.otherUserId));
                                    const renderConversationRow = (msg: any) => {
                                    const isMsgAccepted = msg.status === 'accepted';
                                    const hasIncomingInterest = incomingInterestIds.has(msg.otherUserId);
                                    return (
                                    <div key={msg.id} className={`p-5 flex flex-col md:flex-row items-start md:items-center gap-5 transition-colors relative ${isMsgAccepted ? 'bg-gradient-to-r from-rose-50/90 via-white to-amber-50/70 border-l-4 border-l-[#881337] hover:from-rose-50' : hasIncomingInterest ? 'bg-gradient-to-r from-rose-50/80 via-white to-amber-50/60 border-l-4 border-l-rose-600 hover:from-rose-50' : 'hover:bg-gray-50'}`}>
                                        {isMsgAccepted && (
                                            <span className="absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#881337] text-white text-[10px] font-black shadow-sm">
                                                ❤️ Mutual Match
                                            </span>
                                        )}

                                        <div 
                                            onClick={() => router.push(`/profile?id=${msg.otherUserId}&from=chat`)}
                                            className="flex flex-col items-center shrink-0 cursor-pointer group/card"
                                            title="Click to view full biodata & profile"
                                        >
                                            <div className="w-24 h-24 bg-rose-50 text-[#881337] rounded-full flex items-center justify-center text-xl font-bold border-2 border-rose-100 group-hover/card:border-[#881337] relative overflow-hidden mb-2 transition-all shadow-sm">
                                                {msg.otherUserLibasUrl ? (
                                                    <img
                                                        src={msg.otherUserLibasUrl}
                                                        alt="Match"
                                                        className={`w-full h-full object-cover transition-transform ${
                                                            !isMsgAccepted &&
                                                            myProfile?.gender?.toLowerCase() === 'male' &&
                                                            msg.otherUserBlurSecurityEnabled !== false
                                                                ? 'blur-md scale-105'
                                                                : 'group-hover/card:scale-105'
                                                        }`}
                                                    />
                                                ) : (
                                                    <span>{(msg.otherUserName || 'M').charAt(0)}</span>
                                                )}
                                                {msg.isIncoming && <span className="absolute top-0 right-0 w-3.5 h-3.5 bg-red-500 rounded-full border-2 border-white"></span>}
                                            </div>
                                            <div className="text-center">
                                                <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">{(msg.otherUserLocation || '').split(',')[0] || 'Bohra'}</p>
                                                <p className="text-xs text-[#881337] font-medium max-w-[100px] truncate">{msg.otherUserEducation || ''}</p>
                                                <span className="text-[10px] text-[#881337] font-black group-hover/card:underline mt-0.5 block">View Profile ↗</span>
                                            </div>
                                        </div>

                                        <div className="flex-1 w-full mt-4 md:mt-0">
                                            <div className="flex justify-between items-start md:items-center mb-1">
                                                <div 
                                                    onClick={() => router.push(`/profile?id=${msg.otherUserId}&from=chat`)}
                                                    className="cursor-pointer group/name"
                                                >
                                                    <h4 className="font-bold text-lg text-[#881337] group-hover/name:underline flex items-center gap-1.5 flex-wrap">
                                                        {msg.otherUserName || 'Candidate'}
                                                        {msg.otherUserAge && <span className="text-xs text-gray-400 font-normal">({msg.otherUserAge} yrs)</span>}
                                                        {hasIncomingInterest && (
                                                            <span className="text-[10px] font-black uppercase tracking-wider bg-rose-600 text-white px-2 py-0.5 rounded-full shadow-2xs">
                                                                💌 Interest Received
                                                            </span>
                                                        )}
                                                    </h4>
                                                    {isMsgAccepted ? (
                                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-600 font-medium mt-1">
                                                            <span>📞 {msg.otherUserMobile || 'Contact Private'}</span>
                                                            {msg.otherUserEmail && (
                                                                <>
                                                                    <span className="hidden sm:inline">|</span>
                                                                    <span>✉️ {msg.otherUserEmail}</span>
                                                                </>
                                                            )}
                                                        </div>
                                                    ) : (
                                                        <div className="flex items-center gap-1.5 text-xs text-amber-700 font-semibold mt-1">
                                                            <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                                            <span>Contact private • Unlocks after mutual acceptance</span>
                                                        </div>
                                                    )}
                                                </div>
                                                <div className="flex flex-col items-end gap-1.5">
                                                    {msg.lastSenderId && user?.uid && msg.lastSenderId !== user.uid && (
                                                        <span className="text-[10px] font-black text-emerald-800 bg-emerald-100/90 border border-emerald-300 px-2 py-0.5 rounded-full animate-pulse flex items-center gap-1">
                                                            💬 Replied • Waiting for you
                                                        </span>
                                                    )}
                                                    {isMsgAccepted ? (
                                                        <span className={`text-xs ${msg.isIncoming ? 'text-[#D4AF37] font-bold bg-[#D4AF37]/10 px-2 py-1 rounded-full' : 'text-emerald-700 font-bold bg-emerald-50 px-2 py-1 rounded-full'}`}>Accepted Match</span>
                                                    ) : (
                                                        <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">Open Chat</span>
                                                    )}
                                                    {/* Premium Badges for Matches */}
                                                    <div className="flex gap-1">
                                                        {msg.otherUserEducation?.toLowerCase().includes('hafiz') && <span className="bg-emerald-100 text-emerald-800 text-[8px] font-black px-1.5 py-0.5 rounded shadow-sm border border-emerald-200">Hafiz</span>}
                                                        {(msg.otherUserEducation?.toLowerCase().includes('graduate') || msg.otherUserEducation?.toLowerCase().includes('mba')) && <span className="bg-blue-100 text-blue-800 text-[8px] font-black px-1.5 py-0.5 rounded shadow-sm border border-blue-200">Educated</span>}
                                                        {msg.otherUserLocation?.toLowerCase().includes('mumbai') && <span className="bg-rose-100 text-rose-800 text-[8px] font-black px-1.5 py-0.5 rounded shadow-sm border border-rose-200">Mumbai</span>}
                                                    </div>
                                                </div>
                                            </div>
                                            <p className={`text-sm ${msg.isIncoming ? 'text-gray-900 font-bold' : 'text-gray-500'} mb-4 mt-2`}>
                                                {msg.lastSenderId && user?.uid && msg.lastSenderId !== user.uid
                                                    ? `${(msg.otherUserName || 'Candidate').split(' ')[0]} replied to your conversation. Tap below to reply back.`
                                                    : isMsgAccepted
                                                    ? 'Alhamdulillah, Interest Request Accepted! Direct contact info is now visible.'
                                                    : 'Direct Chat is active. You can chat safely inside the app while contact info stays protected.'}
                                            </p>
                                            <div className="flex flex-wrap gap-2">
                                                <button
                                                    onClick={() => {
                                                        setActiveChat({
                                                            id: msg.id,
                                                            otherUserId: msg.otherUserId,
                                                            name: msg.otherUserName,
                                                            imageUrl: msg.otherUserLibasUrl || undefined,
                                                            isAccepted: isMsgAccepted,
                                                            otherUserMobile: isMsgAccepted ? msg.otherUserMobile : undefined,
                                                            otherUserEmail: isMsgAccepted ? msg.otherUserEmail : undefined
                                                        });
                                                    }}
                                                    className={`px-4 py-2 rounded-xl text-sm font-bold shadow-sm transition-all flex items-center gap-2 cursor-pointer ${
                                                        msg.lastSenderId && user?.uid && msg.lastSenderId !== user.uid
                                                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white animate-pulse'
                                                            : 'bg-[#881337] hover:bg-[#9F1239] text-white'
                                                    }`}
                                                >
                                                    <MessageCircle className="w-4 h-4" />
                                                    {msg.lastSenderId && user?.uid && msg.lastSenderId !== user.uid ? 'Reply Back 💬' : 'Start Protected Chat'}
                                                </button>
                                                <button
                                                    onClick={() => router.push(`/profile?id=${msg.otherUserId}&from=chat`)}
                                                    className="bg-rose-50 hover:bg-rose-100 text-[#881337] border border-rose-200 px-4 py-2 rounded-xl text-sm font-bold shadow-xs transition-all flex items-center gap-1.5"
                                                    title="View full candidate biodata and family details"
                                                >
                                                    <User className="w-4 h-4" /> View Full Biodata
                                                </button>
                                                <button
                                                    onClick={() => {
                                                        if (confirm("Are you sure you want to end this connection?")) {
                                                            handleRequestAction(msg.id, "rejected");
                                                        }
                                                    }}
                                                    className="bg-white border text-red-600 border-red-100 px-4 py-2 rounded-xl text-sm font-bold shadow-sm hover:bg-red-50 transition-all flex items-center gap-2">
                                                    <X className="w-4 h-4" /> End Connection
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                    );
                                };
                                    return (
                                        <>
                                            {interestReceivedList.length > 0 && (
                                                <div>
                                                    <div className="px-5 py-3 bg-gradient-to-r from-rose-100/80 to-amber-50 border-b border-rose-200 flex items-center justify-between">
                                                        <span className="text-xs font-black uppercase tracking-wider text-[#881337]">
                                                            💖 Interest Received ({interestReceivedList.length})
                                                        </span>
                                                        <span className="text-[10px] font-bold text-rose-700">Action Required</span>
                                                    </div>
                                                    <div className="divide-y divide-gray-100">
                                                        {interestReceivedList.map(renderConversationRow)}
                                                    </div>
                                                </div>
                                            )}
                                            {normalChatsList.length > 0 && (
                                                <div>
                                                    {interestReceivedList.length > 0 && (
                                                        <div className="px-5 py-3 bg-gray-50 border-y border-gray-200 flex items-center justify-between">
                                                            <span className="text-xs font-black uppercase tracking-wider text-gray-700">
                                                                💬 Chats ({normalChatsList.length})
                                                            </span>
                                                        </div>
                                                    )}
                                                    <div className="divide-y divide-gray-100">
                                                        {normalChatsList.map(renderConversationRow)}
                                                    </div>
                                                </div>
                                            )}
                                        </>
                                    );
                                })()}
                            </div>
                        )}
                    </section>
                );
            case 'discovery':
            default:
                const filteredProfiles = availableProfiles.filter(p => {
                    const matchesSearch = !searchQuery ||
                        p.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                        p.jamaat?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                        p.location?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                        p.hizratLocation?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                        p.education?.toLowerCase().includes(searchQuery.toLowerCase());

                    const matchesEducation = !filters.education || p.education?.toLowerCase().includes(filters.education.toLowerCase());
                    const matchesLocation = !filters.location || p.location?.toLowerCase().includes(filters.location.toLowerCase()) || p.hizratLocation?.toLowerCase().includes(filters.location.toLowerCase()) || p.city?.toLowerCase().includes(filters.location.toLowerCase());
                    const matchesMarital = !filters.maritalStatus || p.maritalStatus?.toLowerCase() === filters.maritalStatus.toLowerCase();

                    if (showOnlyMutualBookmarks) {
                        return matchesSearch && matchesEducation && matchesLocation && matchesMarital && mutualBookmarkIds.has(p.id);
                    }
                    if (showOnlyActiveToday) {
                        const ts = (p as any)?.lastActive?.toMillis ? (p as any).lastActive.toMillis() : ((p as any)?.lastActive?.seconds ? (p as any).lastActive.seconds * 1000 : ((p as any)?.lastActive ? new Date((p as any).lastActive).getTime() : 0));
                        const isRecent = (p as any)?.isOnline === true || (ts > 0 && Date.now() - ts < 24 * 60 * 60 * 1000);
                        if (!isRecent) return false;
                    }
                    if (showOnlySameCity && myProfile?.liveCity) {
                        if ((p as any).liveCity?.toLowerCase().trim() !== myProfile.liveCity.toLowerCase().trim()) return false;
                    }
                    if (showOnlyBookmarked) {
                        return matchesSearch && matchesEducation && matchesLocation && matchesMarital && bookmarkedProfileIds.has(p.id);
                    }
                    if (showOnlyNewThisWeek) {
                        const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
                        const createdAtTime = p.createdAt?.toMillis ? p.createdAt.toMillis() : (p.createdAt?.seconds ? p.createdAt.seconds * 1000 : new Date(p.createdAt || 0).getTime());
                        return matchesSearch && matchesEducation && matchesLocation && matchesMarital && (createdAtTime >= sevenDaysAgo);
                    }
                    if (showOnlyUnseen) {
                        const alreadyInteracted = allRequests.some(r => !r.isIncoming && r.to === p.id);
                        return matchesSearch && matchesEducation && matchesLocation && matchesMarital && !seenProfileIds.has(p.id) && !alreadyInteracted;
                    }
                    return matchesSearch && matchesEducation && matchesLocation && matchesMarital;
                }).sort((a, b) => {
                    const getTime = (val: any) => {
                        if (!val) return 0;
                        if (typeof val.toMillis === 'function') return val.toMillis();
                        if (val.seconds) return val.seconds * 1000;
                        const d = new Date(val);
                        return isNaN(d.getTime()) ? 0 : d.getTime();
                    };

                    // --- 🚀 STRATEGY 1: Dopamine-First (Interests Received) ---
                    if (user) {
                        const hasIncomingA = allRequests.some(r => r.from === a.id && r.to === user.uid && r.status?.includes('pending'));
                        const hasIncomingB = allRequests.some(r => r.from === b.id && r.to === user.uid && r.status?.includes('pending'));
                        if (hasIncomingA && !hasIncomingB) return -1;
                        if (!hasIncomingA && hasIncomingB) return 1;
                    }

                    // --- 💓 STRATEGY 2: Activity Recency (The Heartbeat) ---
                    const onlineA = a.isOnline || (Date.now() - getTime(a.lastActive)) < 3600000;
                    const onlineB = b.isOnline || (Date.now() - getTime(b.lastActive)) < 3600000;
                    if (onlineA && !onlineB) return -1;
                    if (!onlineA && onlineB) return 1;

                    // --- 💎 STRATEGY 3: Verified Trust Premium ---
                    const getTrustScore = (p: any) => {
                        let score = 0;
                        if (p.isItsVerified) score += 3;
                        if (p.videoStatus === 'verified' || p.videoIntroUrl) score += 2;
                        if (p.selfieStatus === 'verified' || p.selfieImageUrl) score += 1;
                        return score;
                    };
                    const trustA = getTrustScore(a);
                    const trustB = getTrustScore(b);
                    if (trustA !== trustB) return trustB - trustA;

                    // --- ⚡ STRATEGY 4: Response Rate / Engagement Algorithm ---
                    // Using interestsCount and verification as a proxy for engagement
                    const engA = (a.interestsCount || 0) + (a.loginStreak || 0);
                    const engB = (b.interestsCount || 0) + (b.loginStreak || 0);
                    if (engA !== engB) return engB - engA;

                    // --- 🌟 STRATEGY 5: Freshness Pulse (Last 48 Hours) ---
                    const isNewA = (Date.now() - getTime(a.createdAt)) < 172800000;
                    const isNewB = (Date.now() - getTime(b.createdAt)) < 172800000;
                    if (isNewA && !isNewB) return -1;
                    if (!isNewA && isNewB) return 1;

                    // Final Fallback: Match Score
                    if (myProfile) {
                        const scoreA = computeMatchScore(myProfile, a);
                        const scoreB = computeMatchScore(myProfile, b);
                        if (scoreA !== scoreB) return scoreB - scoreA;
                    }

                    return getTime(b.lastActive) - getTime(a.lastActive);
                });

                const isCandidateOnline = (p: any) => {
                    if (p?.isOnline === true) return true;
                    const ts = p?.lastActive?.toMillis ? p.lastActive.toMillis() : (p?.lastActive?.seconds ? p.lastActive.seconds * 1000 : (p?.lastActive ? new Date(p.lastActive).getTime() : 0));
                    return ts > 0 && Date.now() - ts < 5 * 60 * 1000;
                };

                const sortedWithPicksBase = searchQuery || filters.education || filters.location || filters.maritalStatus || showOnlyBookmarked || showOnlyMutualBookmarks || showOnlyUnseen || showOnlySameCity || showOnlyActiveToday 
                    ? filteredProfiles 
                    : (() => {
                        const incomingPendingIds = new Set(allRequests.filter(r => r.to === user?.uid && r.status?.includes('pending')).map(r => r.from));
                        
                        // 1. Members who sent you interest (Absolute Top)
                        const priorityIncoming = filteredProfiles.filter(p => incomingPendingIds.has(p.id));
                        
                        // 2. Daily Picks (Curated matches who haven't sent interest yet)
                        const pickIds = new Set(dailyPicks.map(p => p.id));
                        const validPicks = dailyPicks.filter(p => !hiddenProfileIds.has(p.id) && !incomingPendingIds.has(p.id));
                        
                        // 3. The rest of the sorted feed
                        const remaining = filteredProfiles.filter(p => !pickIds.has(p.id) && !incomingPendingIds.has(p.id));
                        
                        return [...priorityIncoming, ...validPicks, ...remaining];
                    })();

                const sortedWithPicks = [...sortedWithPicksBase].sort((a, b) => (isCandidateOnline(b) ? 1 : 0) - (isCandidateOnline(a) ? 1 : 0));

                if (myProfile?.status === 'hold') return null;
                return (
                    <section className="lg:col-span-3 animate-in fade-in slide-in-from-bottom-4 duration-500">
                        <div className="mb-3">
                            {/* Profile Completeness Meter & Actionable Boosts */}
                            {myProfile && (() => {
                                const checks = [
                                    { ok: Boolean(myProfile.name), label: 'Name' },
                                    { ok: Boolean(myProfile.age), label: 'Age' },
                                    { ok: Boolean(myProfile.hizratLocation || myProfile.city), label: 'City' },
                                    { ok: Boolean(myProfile.education), label: 'Education' },
                                    { ok: Boolean(myProfile.occupation || myProfile.profession), label: 'Occupation' },
                                    { ok: Boolean(myProfile.bio && myProfile.bio.trim().length >= 20), label: 'Add 2-line Bio', action: () => router.push('/candidate-registration') },
                                    { ok: Boolean(myProfile.libasImageUrl), label: 'Primary Photo', action: () => router.push('/candidate-registration') },
                                    { ok: Boolean(myProfile.extraImageUrl), label: 'Upload Extra Photo', action: () => router.push('/candidate-registration') },
                                    { ok: Boolean(myProfile.compatibilityPolls && Object.keys(myProfile.compatibilityPolls).length >= 3), label: 'Answer Mindset Polls', action: () => document.getElementById('infeed-mindset-poll')?.scrollIntoView({ behavior: 'smooth' }) },
                                ];
                                const done = checks.filter(c => c.ok).length;
                                const pct = Math.round((done / checks.length) * 100);
                                const missing = checks.filter(c => !c.ok && c.action);
                                if (pct >= 100) return null;
                                return (
                                    <div className="mb-3 bg-white border border-rose-100 rounded-2xl p-3.5 shadow-2xs">
                                        <div className="flex items-center justify-between gap-2 mb-1.5">
                                            <span className="text-xs font-black text-[#881337]">Profile Completeness: {pct}%</span>
                                            <span className="text-[10px] font-bold text-gray-500">Complete to rank higher in Discovery</span>
                                        </div>
                                        <div className="w-full h-2 bg-rose-100 rounded-full overflow-hidden mb-2.5">
                                            <div className="h-full bg-gradient-to-r from-[#881337] to-amber-500 rounded-full transition-all" style={{ width: `${pct}%` }} />
                                        </div>
                                        {missing.length > 0 && (
                                            <div className="flex flex-wrap gap-1.5">
                                                {missing.map(m => (
                                                    <button
                                                        key={m.label}
                                                        type="button"
                                                        onClick={m.action}
                                                        className="px-2.5 py-1 rounded-full bg-rose-50 hover:bg-rose-100 text-[#881337] text-[10px] font-bold border border-rose-200 transition cursor-pointer"
                                                    >
                                                        + {m.label}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                );
                            })()}

                            {/* Saved Search & Instant Match Alerts */}
                            <div className="flex flex-wrap items-center gap-2 mb-2.5">
                                {(filters.education || filters.location || filters.maritalStatus) && user && (
                                    <button
                                        type="button"
                                        onClick={async () => {
                                            try {
                                                await updateDoc(doc(db, 'users', user.uid), {
                                                    savedSearchFilters: filters,
                                                    savedSearchAlertsEnabled: true,
                                                });
                                                localStorage.setItem(`saved_search_${user.uid}`, JSON.stringify(filters));
                                                toast.success('Search saved! You will get alerts for new matching profiles.');
                                            } catch {
                                                toast.error('Could not save search.');
                                            }
                                        }}
                                        className="px-3 py-1.5 rounded-full bg-[#881337] text-white text-[10px] font-black shadow-2xs hover:bg-[#6b0f2b] transition cursor-pointer"
                                    >
                                        💾 Save Search &amp; Enable Alerts
                                    </button>
                                )}
                                {myProfile?.savedSearchFilters && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setFilters(myProfile.savedSearchFilters);
                                            toast.success('Loaded your saved search filters!');
                                        }}
                                        className="px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-[10px] font-bold hover:bg-amber-100 transition cursor-pointer"
                                    >
                                        🔔 Apply Saved Search
                                    </button>
                                )}
                            </div>

                            {/* Compact Mobile-First Discovery Header */}
                            <div className="flex items-center justify-between gap-2 mb-2.5">
                                <div className="min-w-0">
                                    <h2 className="text-lg sm:text-2xl font-bold font-serif truncate">Community Discovery</h2>
                                    {targetGender && targetGender !== 'all' && (
                                        <p className="text-[11px] sm:text-xs text-gray-500 font-medium truncate">
                                            Verified <span className="text-[#881337] font-bold capitalize">{targetGender}</span> candidates
                                        </p>
                                    )}
                                </div>
                                <button
                                    onClick={() => {
                                        const next = !isAutoScrolling;
                                        setIsAutoScrolling(next);
                                        if (!next) setIsAutoScrollPaused(false);
                                    }}
                                    className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#881337] bg-amber-50 border border-[#D4AF37] px-3 py-1.5 rounded-full hover:bg-[#D4AF37] hover:text-white transition-all cursor-pointer shadow-xs active:scale-95 shrink-0"
                                >
                                    <span>{isAutoScrolling ? "🛑 Stop Scroll" : "▶️ Auto Scroll"}</span>
                                </button>
                            </div>

                            {/* Airbnb-Style 1-Row Search + Filter Toggle + Saved + Mutual */}
                            <div className="flex items-center gap-1.5 sm:gap-2">
                                <div className="relative flex-1 min-w-0">
                                    <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                    <input
                                        id="discovery-search-input"
                                        type="text"
                                        placeholder="Search name, city, jamaat..."
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        className="w-full pl-8 sm:pl-9 pr-7 py-2 rounded-xl text-xs bg-white border border-gray-200 shadow-xs focus:outline-none focus:ring-2 focus:ring-[#881337] focus:border-transparent transition-all"
                                    />
                                    {searchQuery && (
                                        <button
                                            type="button"
                                            onClick={() => setSearchQuery("")}
                                            className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5 cursor-pointer"
                                            title="Clear search"
                                        >
                                            <X className="w-3.5 h-3.5" />
                                        </button>
                                    )}
                                </div>

                                {(() => {
                                    const activeFilterCount = [filters.location, filters.maritalStatus, filters.education].filter(Boolean).length;
                                    return (
                                        <button
                                            type="button"
                                            onClick={() => setShowDiscoveryFilters(!showDiscoveryFilters)}
                                            className={`px-2.5 sm:px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border shadow-xs shrink-0 cursor-pointer ${
                                                showDiscoveryFilters || activeFilterCount > 0
                                                    ? 'bg-rose-50 text-[#881337] border-rose-200'
                                                    : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                                            }`}
                                            title="Filter by location, marital status, education"
                                        >
                                            <SlidersHorizontal className="w-3.5 h-3.5" />
                                            <span className="hidden sm:inline">Filters</span>
                                            {activeFilterCount > 0 && (
                                                <span className="bg-[#881337] text-white text-[9px] font-black w-4 h-4 rounded-full flex items-center justify-center">
                                                    {activeFilterCount}
                                                </span>
                                            )}
                                        </button>
                                    );
                                })()}

                                <button
                                    onClick={() => {
                                        const next = !showOnlyNewThisWeek;
                                        setShowOnlyNewThisWeek(next);
                                        if (next) {
                                            setShowOnlyBookmarked(false);
                                            setShowOnlyMutualBookmarks(false);
                                            setShowOnlyUnseen(false);
                                        }
                                    }}
                                    className={`px-2.5 sm:px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border shadow-xs shrink-0 cursor-pointer ${showOnlyNewThisWeek ? 'bg-amber-600 text-white border-amber-600 shadow-sm' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}
                                    title="Show profiles joined this week"
                                >
                                    <span>🆕</span>
                                    <span className="hidden sm:inline">New This Week</span>
                                </button>

                                <button
                                    onClick={() => {
                                        const next = !showOnlyUnseen;
                                        setShowOnlyUnseen(next);
                                        if (next) {
                                            setShowOnlyBookmarked(false);
                                            setShowOnlyMutualBookmarks(false);
                                            setShowOnlyNewThisWeek(false);
                                        }
                                    }}
                                    className={`px-2.5 sm:px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border shadow-xs shrink-0 cursor-pointer ${showOnlyUnseen ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}
                                    title="Show Unseen Profiles Only"
                                >
                                    <Eye className="w-3.5 h-3.5" />
                                    <span className="hidden sm:inline">Unseen</span>
                                </button>

                                <button
                                    onClick={() => {
                                        const next = !showOnlyBookmarked;
                                        setShowOnlyBookmarked(next);
                                        if (next) {
                                            setShowOnlyMutualBookmarks(false);
                                            setShowOnlyUnseen(false);
                                            setShowOnlyNewThisWeek(false);
                                        }
                                    }}
                                    className={`px-2.5 sm:px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border shadow-xs shrink-0 cursor-pointer ${showOnlyBookmarked ? 'bg-[#881337] text-white border-[#881337]' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}
                                    title="Saved Profiles"
                                >
                                    <Bookmark className="w-3.5 h-3.5" fill={showOnlyBookmarked ? 'currentColor' : 'none'} />
                                    <span className="hidden sm:inline">Saved</span>
                                </button>

                                {mutualBookmarkIds.size > 0 && (
                                    <button
                                        onClick={() => {
                                            const next = !showOnlyMutualBookmarks;
                                            setShowOnlyMutualBookmarks(next);
                                            if (next) {
                                                setShowOnlyBookmarked(false);
                                                setShowOnlyUnseen(false);
                                                setShowOnlyNewThisWeek(false);
                                            }
                                        }}
                                        className={`px-2.5 sm:px-3 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1 border shadow-xs shrink-0 cursor-pointer ${
                                            showOnlyMutualBookmarks
                                                ? 'bg-gradient-to-r from-amber-400 to-[#D4AF37] text-rose-950 border-amber-400'
                                                : 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100'
                                        }`}
                                        title="Mutual Bookmarks"
                                    >
                                        <span>✨ {mutualBookmarkIds.size}</span>
                                    </button>
                                )}
                            </div>

                            {/* Collapsible Smart Filters Drawer */}
                            {(showDiscoveryFilters || filters.location || filters.maritalStatus || filters.education) && (
                                <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-3 gap-2 bg-white/90 backdrop-blur-md p-2.5 rounded-2xl border border-rose-100 shadow-xs animate-in fade-in duration-200">
                                    <select
                                        value={filters.location}
                                        onChange={(e) => setFilters(f => ({ ...f, location: e.target.value }))}
                                        className={`w-full rounded-xl text-xs font-bold p-2 px-3 outline-none transition-all border cursor-pointer ${
                                            filters.location ? 'bg-rose-50/80 border-rose-200 text-[#881337]' : 'bg-gray-50 border-gray-200 text-gray-700 hover:bg-gray-100'
                                        }`}
                                    >
                                        <option value="">📍 All Locations</option>
                                        <option value="Mumbai">Mumbai</option>
                                        <option value="Karachi">Karachi</option>
                                        <option value="Dubai">Dubai & UAE</option>
                                        <option value="London">London & UK</option>
                                        <option value="Surat">Surat</option>
                                        <option value="Pune">Pune</option>
                                        <option value="Indore">Indore</option>
                                        <option value="Ahmedabad">Ahmedabad</option>
                                        <option value="USA">USA & Canada</option>
                                    </select>
                                    <select
                                        value={filters.maritalStatus}
                                        onChange={(e) => setFilters(f => ({ ...f, maritalStatus: e.target.value }))}
                                        className={`w-full rounded-xl text-xs font-bold p-2 px-3 outline-none transition-all border cursor-pointer ${
                                            filters.maritalStatus ? 'bg-rose-50/80 border-rose-200 text-[#881337]' : 'bg-gray-50 border-gray-200 text-gray-700 hover:bg-gray-100'
                                        }`}
                                    >
                                        <option value="">💍 Marital Status</option>
                                        <option value="Single">Unmarried / Single</option>
                                        <option value="Divorced">Divorced</option>
                                        <option value="Widowed">Widowed</option>
                                    </select>
                                    <div className="flex items-center gap-2">
                                        <select
                                            value={filters.education}
                                            onChange={(e) => setFilters(f => ({ ...f, education: e.target.value }))}
                                            className={`flex-1 rounded-xl text-xs font-bold p-2 px-3 outline-none transition-all border cursor-pointer ${
                                                filters.education ? 'bg-rose-50/80 border-rose-200 text-[#881337]' : 'bg-gray-50 border-gray-200 text-gray-700 hover:bg-gray-100'
                                            }`}
                                        >
                                            <option value="">🎓 Education Level</option>
                                            <option value="Masters">Post-Graduate / Masters</option>
                                            <option value="Graduate">Graduate / Degree</option>
                                            <option value="Hafiz">Hafiz-ul-Quran</option>
                                        </select>
                                        {(filters.location || filters.maritalStatus || filters.education) && (
                                            <button
                                                type="button"
                                                onClick={() => setFilters({ location: '', maritalStatus: '', education: '' })}
                                                className="text-xs text-[#881337] font-bold px-2.5 py-2 bg-rose-50 hover:bg-rose-100 rounded-xl transition-all cursor-pointer shrink-0"
                                            >
                                                Clear
                                            </button>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>

                        {discoveryError ? (
                            <div className="bg-white p-12 rounded-3xl shadow-sm text-center border border-gray-100">
                                <p className="text-red-500 font-bold">{discoveryError}</p>
                                <p className="text-gray-500 text-sm mt-2">Database quota might be exceeded. Please try again once restored.</p>
                            </div>
                        ) : filteredProfiles.length === 0 ? (
                            <div className="bg-white p-12 rounded-3xl shadow-sm text-center border border-gray-100">
                                {showOnlyNewThisWeek ? (
                                    <>
                                        <p className="text-gray-700 font-bold">✨ No new candidate profiles joined in the last 7 days matching these filters.</p>
                                        <button
                                            onClick={() => setShowOnlyNewThisWeek(false)}
                                            className="mt-4 px-5 py-2.5 bg-[#881337] text-white rounded-xl text-xs font-black shadow hover:bg-[#9F1239] transition-all cursor-pointer"
                                        >
                                            Show All Profiles
                                        </button>
                                    </>
                                ) : showOnlyUnseen ? (
                                    <>
                                        <p className="text-gray-700 font-bold">✨ Alhamdulillah! You&apos;ve explored all matching unseen profiles.</p>
                                        <button
                                            onClick={() => setShowOnlyUnseen(false)}
                                            className="mt-4 px-5 py-2.5 bg-[#881337] text-white rounded-xl text-xs font-black shadow hover:bg-[#9F1239] transition-all cursor-pointer"
                                        >
                                            Show All Profiles
                                        </button>
                                    </>
                                ) : (
                                    <p className="text-gray-500 font-bold">No new biodatas found dynamically.</p>
                                )}
                            </div>
                        ) : (
                            <>
                                <style>{`
                                    @keyframes scrollUp {
                                        0% { transform: translateY(0); }
                                        100% { transform: translateY(-50%); }
                                    }
                                `}</style>
                                                                {isAutoScrolling ? (
                                    <div
                                        className="w-full max-w-[350px] mx-auto h-[700px] rounded-3xl border-2 border-rose-100 shadow-[0_4px_12px_rgba(140,28,58,0.08)] bg-white overflow-hidden relative mb-6 select-none"
                                        onTouchStart={() => setIsAutoScrollPaused(true)}
                                        onTouchEnd={() => setIsAutoScrollPaused(false)}
                                        onTouchCancel={() => setIsAutoScrollPaused(false)}
                                        onMouseEnter={() => setIsAutoScrollPaused(true)}
                                        onMouseLeave={() => setIsAutoScrollPaused(false)}
                                    >
                                        <div className="absolute top-0 left-0 right-0 h-16 bg-gradient-to-b from-white to-transparent z-10 pointer-events-none"></div>
                                        <div className="absolute bottom-0 left-0 right-0 h-16 bg-gradient-to-t from-white to-transparent z-10 pointer-events-none"></div>

                                        {isAutoScrollPaused && (
                                            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 bg-black/75 text-white text-[10px] font-bold px-3 py-1 rounded-full shadow-md pointer-events-none">
                                                ⏸️ Paused — Release to resume
                                            </div>
                                        )}

                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setIsAutoScrolling(false);
                                                setIsAutoScrollPaused(false);
                                            }}
                                            onTouchStart={(e) => e.stopPropagation()}
                                            className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 bg-[#881337] hover:bg-[#9F1239] text-white text-[11px] font-black px-4 py-1.5 rounded-full shadow-lg border border-white/30 active:scale-95 transition-all cursor-pointer"
                                        >
                                            🛑 Stop Auto Scroll
                                        </button>

                                        <div
                                            className="flex flex-col gap-6 p-4"
                                            style={{
                                                animation: `scrollUp ${Math.max(110, sortedWithPicks.length * 9)}s linear infinite`,
                                                animationPlayState: isAutoScrollPaused ? 'paused' : 'running',
                                            }}
                                        >
                                            {[...sortedWithPicks, ...sortedWithPicks].map((p: UserProfile, idx) => {
                                                const relatedReq = allRequests.find(r => {
                                                    const otherId = r.isIncoming ? r.from : r.to;
                                                    return otherId === p.id;
                                                });
                                                const isAccepted = relatedReq?.status === 'accepted';
                                                const blurEnabled = isAccepted ? false : (p.isBlurSecurityEnabled !== false);
                                                const isPick = dailyPicks.some(dp => dp.id === p.id);

                                                return (
                                                    <div key={`${p.id}-${idx}`} className="relative">
                                                        {isPick && !searchQuery && !showOnlyBookmarked && (
                                                            <div className="absolute -top-3 left-4 z-20 bg-gradient-to-r from-[#D4AF37] to-[#B38F00] text-white text-[8px] font-black px-3 py-1 rounded-full shadow-lg flex items-center gap-1.5 border border-white/20">
                                                                <Sparkles className="w-2.5 h-2.5" /> CURATED MATCH
                                                            </div>
                                                        )}
                                                        <DiscoveryCard
                                                            {...p}
                                                        matchesAgePref={Boolean(agePrefMin && agePrefMax && (p as any).age && (p as any).age >= agePrefMin && (p as any).age <= agePrefMax)}
                                                            matchScore={computeMatchScore(myProfile, p)}
                                                            isMyProfileVerified={myProfile?.isItsVerified === true}
                                                            bio={p.bio}
                                                            isBlurSecurityEnabled={blurEnabled}
                                                            viewerItsNumber={myProfile?.itsNumber || ''}
                                                            createdAt={p.createdAt}
                                                            requestId={relatedReq?.id}
                                                            initialRequestStatus={relatedReq?.status}
                                                            isIncomingRequest={relatedReq?.isIncoming}
                                                            onAcceptInterest={(reqId) => {
                                                                const reqObj = allRequests.find(r => r.id === reqId);
                                                                if (reqObj) handleAcceptClick(reqObj);
                                                            }}
                                                            onDeclineInterest={async (reqId) => {
                                                                await handleRequestAction(reqId, 'rejected');
                                                            }}
                                                            isOpenChatActive={isOpenChatActive}
                                                            isQuotaExceeded={isQuotaExceeded}
                                                            onStartDirectChat={handleStartDirectChat}
                                                            isMutualBookmark={mutualBookmarkIds.has(p.id)}
                                                            sharedPolls={computeSharedPolls(myProfile?.compatibilityPolls, (p as any).compatibilityPolls)}
                                                            onBookmarkChange={() => refreshMutualBookmarks()}
                                                        />
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 gap-6 auto-rows-max">
                                        {sortedWithPicks.slice(0, visibleDiscoveryCount).map((p: UserProfile, gridIdx: number) => {
                                            const relatedReq = allRequests.find(r => {
                                                const otherId = r.isIncoming ? r.from : r.to;
                                                return otherId === p.id;
                                            });
                                            const isAccepted = relatedReq?.status === 'accepted';
                                            const blurEnabled = isAccepted ? false : (p.isBlurSecurityEnabled !== false);
                                            const isPick = dailyPicks.some(dp => dp.id === p.id);

                                            return (
                                                <React.Fragment key={p.id}>
                                                <div className="relative">
                                                    {isPick && !searchQuery && !showOnlyBookmarked && (
                                                        <div className="absolute -top-3 left-4 z-20 bg-gradient-to-r from-[#D4AF37] to-[#B38F00] text-white text-[8px] font-black px-3 py-1 rounded-full shadow-lg flex items-center gap-1.5 border border-white/20">
                                                            <Sparkles className="w-2.5 h-2.5" /> CURATED MATCH
                                                        </div>
                                                    )}
                                                    <DiscoveryCard
                                                        {...p}
                                                        matchesAgePref={Boolean(agePrefMin && agePrefMax && (p as any).age && (p as any).age >= agePrefMin && (p as any).age <= agePrefMax)}
                                                        matchScore={computeMatchScore(myProfile, p)}
                                                        isMyProfileVerified={myProfile?.isItsVerified === true}
                                                        bio={p.bio}
                                                        isBlurSecurityEnabled={blurEnabled}
                                                        viewerItsNumber={myProfile?.itsNumber || ''}
                                                        createdAt={p.createdAt}
                                                        requestId={relatedReq?.id}
                                                        initialRequestStatus={relatedReq?.status}
                                                        isIncomingRequest={relatedReq?.isIncoming}
                                                        onAcceptInterest={(reqId) => {
                                                            const reqObj = allRequests.find(r => r.id === reqId);
                                                            if (reqObj) handleAcceptClick(reqObj);
                                                        }}
                                                        onDeclineInterest={async (reqId) => {
                                                            await handleRequestAction(reqId, 'rejected');
                                                        }}
                                                        isOpenChatActive={isOpenChatActive}
                                                        isQuotaExceeded={isQuotaExceeded}
                                                        onStartDirectChat={handleStartDirectChat}
                                                        isMutualBookmark={mutualBookmarkIds.has(p.id)}
                                                        sharedPolls={computeSharedPolls(myProfile?.compatibilityPolls, (p as any).compatibilityPolls)}
                                                        onBookmarkChange={() => refreshMutualBookmarks()}
                                                    />
                                                </div>
                                                {((sortedWithPicks.length >= 2 && gridIdx === 1) || (sortedWithPicks.length < 2 && gridIdx === sortedWithPicks.length - 1)) && user && myProfile && (
                                                    <div id="infeed-mindset-poll" className="col-span-full">
                                                        <DailyCompatibilityPoll
                                                            userId={user.uid}
                                                            myPolls={myProfile.compatibilityPolls || {}}
                                                            availableProfiles={availableProfiles}
                                                            onPollAnswered={(pollId, optionId) => {
                                                                setMyProfile((prev: any) => prev ? {
                                                                    ...prev,
                                                                    compatibilityPolls: {
                                                                        ...(prev.compatibilityPolls || {}),
                                                                        [pollId]: optionId
                                                                    }
                                                                } : prev);
                                                            }}
                                                        />
                                                    </div>
                                                )}
                                                </React.Fragment>
                                            );
                                        })}
                                    {visibleDiscoveryCount < sortedWithPicks.length && (
                                        <div ref={loadMoreRef} className="mt-8 flex justify-center col-span-full">
                                            <button
                                                type="button"
                                                onClick={() => setVisibleDiscoveryCount((prev) => prev + 12)}
                                                className="px-6 py-2.5 rounded-full bg-rose-50 hover:bg-rose-100 text-[#881337] text-xs font-bold border border-rose-200 transition"
                                            >
                                                Show More Profiles ({sortedWithPicks.length - visibleDiscoveryCount} remaining)
                                            </button>
                                        </div>
                                    )}
                                    {showOnlyBookmarked && sortedWithPicks.length > 0 && (
                                        <div className="col-span-full mt-4 flex flex-wrap items-center justify-center gap-3 bg-rose-50/70 border border-rose-200 rounded-2xl p-4">
                                            {sortedWithPicks.length >= 2 && (
                                                <button
                                                    type="button"
                                                    onClick={() => setShowCompareModal(true)}
                                                    className="px-4 py-2 rounded-xl bg-[#881337] text-white text-xs font-black shadow-sm hover:bg-[#6b0f2b] transition cursor-pointer"
                                                >
                                                    ⚖️ Compare Shortlisted ({Math.min(3, sortedWithPicks.length)})
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const ids = sortedWithPicks.slice(0, 10).map(p => p.id).join(',');
                                                    const url = `${window.location.origin}/wali-view?ids=${encodeURIComponent(ids)}`;
                                                    if (navigator.share) {
                                                        navigator.share({ title: 'Shortlisted Biodatas — 53DBohraRishta', url }).catch(() => {});
                                                    } else {
                                                        navigator.clipboard?.writeText(url);
                                                        toast.success('Wali / Parent view-only link copied!');
                                                    }
                                                }}
                                                className="px-4 py-2 rounded-xl bg-white border border-rose-300 text-[#881337] text-xs font-black shadow-2xs hover:bg-rose-50 transition cursor-pointer"
                                            >
                                                👨‍👩‍👧 Share with Parents (Wali View)
                                            </button>
                                        </div>
                                    )}
                                    <CompareProfilesModal
                                        isOpen={showCompareModal}
                                        onClose={() => setShowCompareModal(false)}
                                        profiles={sortedWithPicks.slice(0, 3)}
                                    />
                                    {user && (
                                        <AppReviewModal
                                            isOpen={showReviewModal}
                                            onClose={() => setShowReviewModal(false)}
                                            userId={user.uid}
                                            userName={myProfile?.name}
                                            userEmail={myProfile?.email || user.email}
                                        />
                                    )}
                                    <UserGuideModal
                                        isOpen={showUserGuide}
                                        onClose={() => setShowUserGuide(false)}
                                    />
                                    </div>
                                )}
                            </>
                        )}
                    </section>
                );
        }
    };

    if (loading) return null;

    if (myProfile && myProfile.status === 'deactivated') {
        return (
            <div className="min-h-screen bg-[#F9FAFB] flex items-center justify-center p-4">
                <div className="bg-white rounded-[2.5rem] w-full max-w-lg p-8 md:p-12 shadow-[0_30px_60px_-15px_rgba(136,19,55,0.15)] border border-gray-100 text-center relative overflow-hidden">
                    <div className="absolute top-0 left-0 right-0 h-3 bg-gradient-to-r from-amber-500 to-[#881337]" />
                    <div className="w-20 h-20 bg-rose-50 rounded-full flex items-center justify-center mx-auto mb-6 text-[#881337] shadow-inner">
                        <ShieldAlert className="w-10 h-10 animate-pulse text-[#881337]" />
                    </div>
                    
                    <h2 className="text-3xl font-black font-serif text-[#881337] mb-3">{t("Profile Deactivated")}</h2>
                    <p className="text-[11px] font-black text-amber-600 uppercase tracking-[0.2em] mb-6">{t("Temporary Archive Mode")}</p>
                    
                    <div className="bg-amber-50/40 border border-amber-100 rounded-3xl p-6 mb-8 text-left space-y-4">
                        <p className="text-sm font-bold text-gray-700 leading-relaxed">
                            {t("Mubarak! Your profile is currently hidden from the platform and cannot be viewed by other candidates.")}
                        </p>
                        <div className="flex gap-3 items-start text-xs text-gray-500 leading-relaxed">
                            <span className="text-base">📅</span>
                            <p>
                                <strong>{t("3-Month Archive Period:")}</strong> {t("We preserve your details, matches, and chats for 3 months from deactivation. If not reactivated, your account will be permanently deleted.")}
                            </p>
                        </div>
                        <div className="flex gap-3 items-start text-xs text-gray-500 leading-relaxed">
                            <span className="text-base">🚀</span>
                            <p>
                                {t("Reactivate anytime within 3 months to instantly restore your visible presence on the community hub.")}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-4 justify-center">
                        <button
                            onClick={async () => {
                                try {
                                    const { updateDoc, doc, addDoc, collection } = await import('firebase/firestore');
                                    await updateDoc(doc(db, 'users', user.uid), {
                                        status: 'verified', // Restore to verified status
                                        deactivatedAt: null,
                                        scheduledDeletionAt: null
                                    });

                                    // Log reactivation to permanent audit log
                                    try {
                                        await addDoc(collection(db, 'admin_audit_logs'), {
                                            adminId: 'self',
                                            action: 'candidate_reactivated',
                                            targetUserId: user.uid,
                                            targetUserName: myProfile?.name || 'Unknown',
                                            itsNumber: myProfile?.itsNumber || 'Unknown',
                                            timestamp: new Date()
                                        });
                                    } catch (auditErr) {
                                        console.error("Audit log write failed for reactivation:", auditErr);
                                    }

                                    toast.success("Welcome back! Your profile has been successfully reactivated.");
                                    refreshUser();
                                } catch (e: any) {
                                    toast.error("Failed to reactivate: " + e.message);
                                }
                            }}
                            className="flex-1 py-4 bg-gradient-to-r from-[#881337] to-[#70102d] text-white rounded-2xl font-black text-sm uppercase tracking-widest shadow-xl shadow-rose-200 active:scale-95 transition-all flex items-center justify-center gap-2"
                        >
                            <Sparkles className="w-4 h-4 text-[#D4AF37]" /> {t("Reactivate Profile")}
                        </button>
                        <button
                            onClick={async () => {
                                await logout();
                                router.push('/login');
                            }}
                            className="px-6 py-4 bg-gray-50 hover:bg-gray-100 text-gray-500 rounded-2xl font-black text-sm uppercase tracking-widest border border-gray-200 transition-all active:scale-95"
                        >
                            {t("Logout")}
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className={`min-h-screen bg-[#F9FAFB] text-[#881337] p-3 pb-24 md:p-12 md:pb-12 ${isImpersonating ? 'pt-12' : ''}`}>
            {/* Impersonation Banner */}
            {isImpersonating && (
                <div className="bg-red-600 text-white px-4 py-2 text-center text-[10px] font-black uppercase tracking-[0.2em] flex items-center justify-center gap-4 shadow-inner fixed top-0 left-0 right-0 z-[1001]">
                    <span className="flex items-center gap-2">
                        <ShieldCheck className="w-3 h-3" /> IMPERSONATION MODE ACTIVE
                    </span>
                    <button
                        onClick={() => {
                            sessionStorage.removeItem('impersonate_user_id');
                            window.location.href = '/admin/users';
                        }}
                        className="bg-white text-red-600 px-3 py-1 rounded-full font-black hover:bg-red-50 transition-colors shadow-sm"
                    >
                        Stop Impersonating
                    </button>
                </div>
            )}
            <header className="max-w-7xl mx-auto mb-6 hidden md:flex items-center">
                <div className="flex-1">
                    <nav className="flex bg-white/95 backdrop-blur-md rounded-2xl shadow-sm border border-rose-100 p-1.5 gap-2">
                        {(() => {
                            const isCandidateVerified = (myProfile?.isItsVerified === true || myProfile?.status === 'verified') && myProfile?.isCandidateFormComplete === true;
                            const canAccessSoulSync = isSoulSyncActive && isCandidateVerified;
                            return [
                                { key: 'discovery' as const, label: 'Discover Matches', icon: Compass, badge: null },
                                ...(canAccessSoulSync ? [{ key: 'soulsync' as const, label: '✨ SoulSync', icon: Sparkles, badge: '8PM DROP' }] : []),
                                { key: 'requests' as const, label: 'Interest Requests', icon: Heart, badge: allRequests.filter(r => r.to === user?.uid && r.status?.includes('pending')).length || null },
                                { key: 'messages' as const, label: 'Conversations', icon: MessageCircle, badge: allRequests.filter(r => r.status === 'accepted').length || null },
                                { key: 'mybiodata' as const, label: 'My Biodata', icon: User, badge: null },
                            ];
                        })().map((item) => {
                            const isCurrent = activeTab === item.key;
                            const IconComponent = item.icon;
                            return (
                                <button
                                    key={item.key}
                                    id={`${item.key}-nav-tab`}
                                    onClick={() => {
                                        setActiveTab(item.key);
                                        triggerHaptic(HapticPatterns.LIGHT);
                                    }}
                                    className={`flex-1 py-3 px-4 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2.5 relative cursor-pointer ${
                                        isCurrent
                                            ? 'bg-gradient-to-r from-[#881337] to-[#9F1239] text-white shadow-md shadow-rose-950/15'
                                            : 'text-gray-500 hover:text-[#881337] hover:bg-rose-50/60'
                                    }`}
                                >
                                    <IconComponent className={`w-4 h-4 ${isCurrent ? 'text-[#D4AF37]' : 'text-gray-400'}`} />
                                    <span>{item.label}</span>
                                    {item.badge && (
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                                            isCurrent ? 'bg-[#D4AF37] text-[#881337]' : 'bg-rose-100 text-[#881337]'
                                        }`}>
                                            {item.badge}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </nav>
                </div>
            </header>
                {/* ── Floating Admin Help Chat Panel ── */}
                {showAdminHelpChat && (
                    <div className="fixed bottom-24 right-4 md:bottom-8 md:right-8 z-50 w-80 md:w-[400px] bg-white rounded-3xl shadow-2xl border border-rose-100 flex flex-col overflow-hidden animate-in slide-in-from-bottom-5 duration-300" style={{ maxHeight: '520px' }}>
                        {/* Header - Premium Style */}
                        <div className="bg-[#881337] px-5 py-4 flex items-center justify-between shrink-0 shadow-sm relative overflow-hidden">
                            <div className="absolute inset-0 bg-gradient-to-br from-white/5 to-transparent pointer-events-none"></div>
                            <div className="flex items-center gap-3 relative z-10">
                                <div className="w-10 h-10 bg-white/20 backdrop-blur-md rounded-2xl flex items-center justify-center text-white shadow-inner border border-white/10">
                                    <ShieldCheck className="w-5 h-5 text-[#D4AF37]" />
                                </div>
                                <div className="flex flex-col">
                                    <p className="text-white font-black text-sm uppercase tracking-wider leading-tight">Support Desk</p>
                                    <div className="flex items-center gap-1.5">
                                        <div className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse"></div>
                                        <p className="text-rose-100 text-[10px] font-bold">Online • Fast Response</p>
                                    </div>
                                </div>
                            </div>
                            <button
                                onClick={() => setShowAdminHelpChat(false)}
                                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-all active:scale-95"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Messages - Matching Admin Dashboard Style */}
                        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4 bg-[#FDFCFD] min-h-[300px]" style={{ backgroundImage: 'radial-gradient(#88133708 1.5px, transparent 0)', backgroundSize: '24px 24px' }}>
                            {adminMsgThread.length === 0 ? (
                                <div className="text-center py-12 flex flex-col items-center">
                                    <div className="w-16 h-16 bg-rose-50 rounded-3xl flex items-center justify-center text-3xl mb-4 border border-rose-100/50">👋</div>
                                    <p className="text-[#881337] text-lg font-black font-serif">Need assistance?</p>
                                    <p className="text-gray-400 text-xs mt-1 max-w-[180px] leading-relaxed">Send a message and our verified admin team will respond shortly.</p>
                                </div>
                            ) : (
                                adminMsgThread.map(msg => {
                                    const isAdmin = msg.from === 'admin';
                                    return (
                                        <div key={msg.id} className={`flex ${isAdmin ? 'justify-start' : 'justify-end'}`}>
                                            <div className={`max-w-[85%] flex flex-col ${isAdmin ? 'items-start' : 'items-end'}`}>
                                                <div className={`px-4 py-3 rounded-2xl text-[13px] shadow-sm relative ${isAdmin
                                                    ? 'bg-white text-gray-800 rounded-tl-sm border border-rose-100 shadow-rose-900/5'
                                                    : 'bg-[#881337] text-white rounded-tr-sm shadow-xl shadow-rose-900/10'
                                                    }`}>
                                                    <p className={`text-[9px] font-black uppercase tracking-widest mb-1 opacity-60 ${isAdmin ? 'text-[#881337]' : 'text-rose-100'}`}>
                                                        {isAdmin ? 'ADMIN' : (myProfile?.name?.split(' ')[0] || 'YOU')}
                                                    </p>
                                                    <p className="leading-relaxed font-medium">{msg.text}</p>
                                                </div>
                                                <p className="text-[8px] text-gray-400 font-bold mt-1 px-1 uppercase tracking-tighter inline-flex items-center gap-1">
                                                    {msg.createdAt?.seconds ? new Date(msg.createdAt.seconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Sending...'}
                                                    {!isAdmin && (
                                                        <span className={`font-black ${(msg as any).readAt || (msg as any).isRead ? 'text-[#34B7F1]' : 'text-gray-400'}`}>
                                                            ✓✓
                                                        </span>
                                                    )}
                                                </p>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                            <div ref={(el) => el?.scrollIntoView({ behavior: 'smooth' })} />
                        </div>

                        {/* Input Area */}
                        <div className="p-4 bg-white border-t border-rose-50 shrink-0">
                            <div className="flex gap-2 items-end">
                                <div className="flex-1 bg-gray-50 border border-rose-100/50 rounded-2xl px-4 py-3 flex items-center gap-2 focus-within:ring-2 focus-within:ring-rose-100 transition-all">
                                    <input
                                        type="text"
                                        value={userMsgInput}
                                        onChange={e => setUserMsgInput(e.target.value)}
                                        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendMessageToAdmin(); } }}
                                        placeholder="Ask admin anything..."
                                        className="flex-1 bg-transparent text-sm outline-none placeholder:text-gray-400 text-gray-800"
                                    />
                                </div>
                                <button
                                    onClick={handleSendMessageToAdmin}
                                    disabled={!userMsgInput.trim()}
                                    className="w-12 h-12 bg-[#881337] text-white rounded-2xl flex items-center justify-center hover:bg-[#9F1239] transition-all shadow-lg shadow-rose-900/20 disabled:opacity-40 active:scale-90 shrink-0"
                                >
                                    <Send className="w-5 h-5" />
                                </button>
                            </div>
                            <p className="text-[8px] text-center text-gray-400 font-bold uppercase tracking-widest mt-3">Verified Support Channel • 53DBohraRishta</p>
                        </div>
                    </div>
                )}

            {/* ⚠️ Quota Fallback Banner */}
            {discoveryError && (
                <div className="max-w-7xl mx-auto mb-5 rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 to-yellow-50 shadow-lg overflow-hidden animate-in slide-in-from-top-4">
                    <div className="flex items-start gap-4 p-5 md:p-6">
                        <div className="w-10 h-10 bg-amber-600 rounded-full flex items-center justify-center shrink-0 shadow-md">
                            <span className="text-white text-xl">⚠️</span>
                        </div>
                        <div className="flex-1">
                            <h3 className="font-black text-xl text-amber-900 mb-1">High Traffic Mode Active</h3>
                            <p className="text-amber-800 text-sm leading-relaxed">
                                {discoveryError}
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {/* 📢 Broadcast Banner */}
            {latestBroadcast && (
                <div className="max-w-7xl mx-auto mb-5 rounded-2xl border-2 border-indigo-300 bg-gradient-to-r from-indigo-50 to-blue-50 shadow-lg overflow-hidden animate-in slide-in-from-top-4">
                    <div className="flex items-start gap-4 p-5 md:p-6">
                        <div className="w-10 h-10 bg-indigo-600 rounded-full flex items-center justify-center shrink-0 shadow-md">
                            <Megaphone className="w-5 h-5 text-white" />
                        </div>
                        <div className="flex-1">
                            <h3 className="font-black text-xl text-indigo-900 mb-1">{latestBroadcast.title || '📣 Official Announcement'}</h3>
                            <p className="text-indigo-800 text-sm leading-relaxed whitespace-pre-wrap">
                                {latestBroadcast.message || (latestBroadcast as any).text}
                            </p>
                            <div className="flex gap-3 mt-3 flex-wrap">
                                <button
                                    onClick={() => {
                                        localStorage.setItem(`dismissed_broadcast_${latestBroadcast.id}`, 'true');
                                        setLatestBroadcast(null);
                                    }}
                                    className="bg-indigo-600 text-white px-5 py-2 rounded-xl text-xs font-bold shadow hover:bg-indigo-700 transition-all"
                                >
                                    Dismiss Message
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* 🎉 Verified Celebration Banner */}
            {showVerifiedCelebration && (
                <div className="max-w-7xl mx-auto mb-5 rounded-2xl border-2 border-emerald-300 bg-gradient-to-r from-emerald-50 to-green-50 shadow-lg overflow-hidden">
                    <div className="flex items-start gap-4 p-5 md:p-6">
                        <div className="text-4xl shrink-0 animate-bounce">🎊</div>
                        <div className="flex-1">
                            <h3 className="font-black text-xl text-emerald-800 mb-1">Mubarak! Your Profile is Successfully Verified ✨</h3>
                            <p className="text-emerald-700 text-sm leading-relaxed">
                                You can now send Rishta requests and access all the amazing features of this application.
                                May Allah bless you and help you find your Soulmate soon. <strong>Shukran! 🤲</strong>
                            </p>
                            <div className="flex gap-3 mt-3 flex-wrap">
                                <button onClick={() => { setActiveTab('discovery'); setShowVerifiedCelebration(false); }} className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2 rounded-xl text-xs font-bold shadow transition-all">
                                    🌟 Start Discovering Matches
                                </button>
                                <button onClick={() => setShowVerifiedCelebration(false)} className="bg-white border border-emerald-200 text-emerald-700 px-4 py-2 rounded-xl text-xs font-bold hover:bg-emerald-50 transition-all">
                                    Dismiss
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ── Admin Notification Banner (shown across all tabs) ── */}
            {myProfile && (myProfile.status === 'rejected' || myProfile.status === 'hold' || myProfile.status === 'pending_verification') && (
                <div className={`max-w-7xl mx-auto mb-5 rounded-2xl border-2 shadow-sm ${myProfile.status === 'rejected' ? 'bg-rose-50 border-rose-300' : 'bg-yellow-50 border-yellow-300'}`}>
                    <div className="flex items-start justify-between gap-3 p-4 md:p-5">
                        <div className="flex gap-3 flex-1">
                            <div className="shrink-0 text-2xl mt-0.5">{myProfile.status === 'rejected' ? '⚠️' : '⏸️'}</div>
                            <div className="flex-1">
                                <h3 className={`font-black text-base mb-1 ${myProfile.status === 'rejected' ? 'text-[#881337]' : 'text-yellow-800'}`}>
                                    {myProfile.status === 'rejected' ? 'Action Required: Profile Needs Updates' : myProfile.status === 'pending_verification' ? '⏳ Your Profile Verification is Pending' : '⏸️ Your Profile is On Hold by Admin'}
                                </h3>
                                <p className="text-gray-700 text-sm mb-2">
                                    {myProfile.status === 'rejected'
                                        ? 'An Admin has reviewed your profile and requested some adjustments. Please fix the issue below and resubmit.'
                                        : myProfile.status === 'pending_verification'
                                        ? 'Your biodata is currently under review. Once verified, you will be able to send interest and connect with others. This typically takes less than 24 hours.'
                                        : 'Please upload your own ITS Card soft copy for verification and profile activation ASAP. You may also send a message to Admin using the chat button below.'}
                                </p>
                                {myProfile.adminMessage && (
                                    <div className={`px-4 py-3 rounded-xl text-sm italic font-medium border ${myProfile.status === 'rejected' ? 'bg-white border-rose-100 text-rose-800' : 'bg-white border-yellow-100 text-yellow-800'}`}>
                                        💬 &quot;{myProfile.adminMessage}&quot;
                                    </div>
                                )}
                                <div className="flex gap-3 mt-3 flex-wrap">
                                    {myProfile.status === 'rejected' && (
                                        <button onClick={() => router.push('/candidate-registration')} className="bg-[#881337] text-white px-4 py-2 rounded-xl text-xs font-bold shadow hover:bg-rose-900 transition-all">
                                            ✏️ Update &amp; Resubmit Profile
                                        </button>
                                    )}
                                    {/* ITS Re-upload in banner for rejected/hold */}
                                    {!myProfile.isItsVerified && (
                                        <label className="cursor-pointer bg-[#881337] hover:bg-[#6b0f2b] text-white px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black shadow-lg ring-2 ring-amber-300 transition-all active:scale-95 flex items-center gap-2">
                                            🪪 {itsReuploadUrl ? 'ITS Card Uploaded ✓' : 'Re-upload Your Own ITS Card (Soft Copy)'}
                                            <input type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) handleITSReupload(f); }} />
                                        </label>
                                    )}
                                    <button
                                        onClick={() => setShowAdminHelpChat(true)}
                                        className="bg-white border border-gray-300 text-gray-700 px-4 py-2 rounded-xl text-xs font-bold hover:bg-gray-50 transition-all flex items-center gap-1.5"
                                    >
                                        <MessageCircle className="w-3.5 h-3.5" />
                                        Message Admin
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setShowReviewModal(true)}
                                        className="bg-amber-50 border border-amber-200 text-amber-900 px-3.5 py-2 rounded-xl text-xs font-bold hover:bg-amber-100 transition-all flex items-center gap-1.5 cursor-pointer"
                                    >
                                        ⭐ Rate App
                                    </button>
                                    {/* Success Stories button hidden for now */}
                                </div>
                            </div>
                        </div>

                        {/* Recent Profile Visitors Section */}
                        {recentViews.length > 0 && (
                            <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100 mb-6 group animate-in slide-in-from-top duration-500">
                                <div className="flex items-center justify-between mb-4">
                                    <div className="flex items-center gap-2">
                                        <div className="w-8 h-8 rounded-full bg-rose-50 flex items-center justify-center">
                                            <Users className="w-4 h-4 text-[#881337]" />
                                        </div>
                                        <h3 className="text-sm font-black text-[#881337] uppercase tracking-wider">Profile Visitors</h3>
                                    </div>
                                    <span className="text-[10px] font-bold text-gray-400 bg-gray-50 px-2 py-0.5 rounded-full uppercase">Last 10 Views</span>
                                </div>
                                <div className="flex items-center gap-4 overflow-x-auto pb-2 scrollbar-none">
                                    {recentViews.map((visitor) => (
                                        <div
                                            key={visitor.id}
                                            onClick={() => router.push(`/profile?id=${visitor.viewerId}`)}
                                            className="flex flex-col items-center gap-1.5 shrink-0 cursor-pointer group/v"
                                        >
                                            <div className="relative">
                                                <div className="w-14 h-14 rounded-full border-2 border-white shadow-sm overflow-hidden ring-2 ring-transparent group-hover/v:ring-[#881337]/20 transition-all">
                                                    {visitor.viewerLibasUrl ? (
                                                        <img src={visitor.viewerLibasUrl} alt={visitor.viewerName || 'Visitor'} className="w-full h-full object-cover grayscale-[0.5] group-hover/v:grayscale-0 transition-all blur-[2px] group-hover/v:blur-0" />
                                                    ) : (
                                                        <div className="w-full h-full bg-rose-50 flex items-center justify-center text-[#881337] font-black text-xl">
                                                            {(visitor.viewerName || 'Visitor')[0]}
                                                        </div>
                                                    )}
                                                </div>
                                                <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-emerald-500 rounded-full border-2 border-white" title="Active" />
                                            </div>
                                            <p className="text-[10px] font-bold text-gray-600 truncate w-16 text-center group-hover/v:text-[#881337]">{(visitor.viewerName || 'Visitor').split(' ')[0]}</p>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                </div>
            )}

            {/* 🚀 ENGAGEMENT HUB — HORIZONTAL CAROUSEL ON MOBILE / GRID ON DESKTOP */}
            {/* 🚀 ENGAGEMENT HUB — SINGLE-LINE SWIPEABLE PILLS STRIP WITH DIRECTIONAL CONTROLS */}
            <div className="relative max-w-7xl mx-auto mb-3">
                {chipsCanScrollLeft && (
                    <button
                        type="button"
                        onClick={() => chipsScrollRef.current?.scrollBy({ left: -220, behavior: 'smooth' })}
                        aria-label="Scroll options left"
                        className="absolute left-0 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-white/95 border border-rose-200 text-[#881337] shadow-md flex items-center justify-center hover:bg-rose-50 active:scale-90 transition-all cursor-pointer"
                    >
                        <ChevronLeft className="w-4 h-4" />
                    </button>
                )}

                <div
                    ref={chipsScrollRef}
                    onScroll={updateChipsScrollState}
                    className={`flex items-center overflow-x-auto no-scrollbar gap-2 pb-1 scroll-smooth ${chipsCanScrollLeft ? 'pl-8' : ''} ${(chipsCanScrollRight || chipsAtEnd) ? 'pr-12' : ''}`}
                >
                {/* 0. Mobile-First Quick Action Pills (Hidden when profile is on hold) */}
                {myProfile?.status !== 'hold' && awaitingReplyReq && activeChat?.id !== awaitingReplyReq.id && (
                    <button
                        onClick={() => {
                            const isAcc = awaitingReplyReq.status === 'accepted';
                            setActiveChat({
                                id: awaitingReplyReq.id,
                                otherUserId: awaitingReplyReq.otherUserId,
                                name: awaitingReplyReq.otherUserName,
                                imageUrl: awaitingReplyReq.otherUserLibasUrl || undefined,
                                isAccepted: isAcc,
                                otherUserMobile: isAcc ? awaitingReplyReq.otherUserMobile : undefined,
                                otherUserEmail: isAcc ? awaitingReplyReq.otherUserEmail : undefined,
                            });
                            setActiveTab('messages');
                        }}
                        className="flex items-center gap-1.5 bg-emerald-600 text-white border border-emerald-400 px-3 py-2 rounded-2xl shadow-sm text-[10px] font-black uppercase tracking-wider shrink-0 hover:bg-emerald-700 active:scale-95 cursor-pointer animate-pulse"
                        title={`Continue conversation with ${awaitingReplyReq.otherUserName}`}
                    >
                        <MessageCircle className="w-3 h-3 fill-white" />
                        <span>💬 {(awaitingReplyReq.otherUserName || 'Candidate').split(' ')[0]} replied</span>
                    </button>
                )}
                {(() => {
                    const pendingIncomingCount = (allRequests || []).filter(r => r && (r.status === "pending_response" || (r.status === "pending" && r.isIncoming)) && r.otherUserName && r.otherUserName !== 'Unknown Member').length;
                    return (
                        <>
                        {user && (
                            <button
                                type="button"
                                onClick={async () => {
                                    const minStr = prompt('Preferred Minimum Age (e.g. 23):', agePrefMin ? String(agePrefMin) : '23');
                                    if (minStr === null) return;
                                    const maxStr = prompt('Preferred Maximum Age (e.g. 30):', agePrefMax ? String(agePrefMax) : '30');
                                    if (maxStr === null) return;
                                    const minVal = parseInt(minStr, 10);
                                    const maxVal = parseInt(maxStr, 10);
                                    if (isNaN(minVal) || isNaN(maxVal) || minVal < 18 || maxVal < minVal) {
                                        toast.error('Please enter a valid age range.');
                                        return;
                                    }
                                    setAgePrefMin(minVal);
                                    setAgePrefMax(maxVal);
                                    try {
                                        localStorage.setItem(`age_pref_${user.uid}`, JSON.stringify({ min: minVal, max: maxVal }));
                                        await updateDoc(doc(db, 'users', user.uid), { agePrefMin: minVal, agePrefMax: maxVal });
                                        toast.success(`Age preference saved: ${minVal}–${maxVal} yrs`);
                                    } catch {
                                        toast.error('Could not save age preference.');
                                    }
                                }}
                                className={`flex items-center gap-1 px-3 py-2 rounded-2xl shadow-sm text-[10px] font-black uppercase tracking-wider shrink-0 active:scale-95 cursor-pointer border transition-all ${
                                    agePrefMin && agePrefMax
                                        ? 'bg-amber-100 border-amber-300 text-amber-900'
                                        : 'bg-white border-amber-200 text-amber-800 hover:bg-amber-50'
                                }`}
                            >
                                🎯 {agePrefMin && agePrefMax ? `Age Pref: ${agePrefMin}–${agePrefMax}` : 'Set Age Preference'}
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setShowOnlyActiveToday(prev => !prev)}
                            className={`flex items-center gap-1 px-3 py-2 rounded-2xl shadow-sm text-[10px] font-black uppercase tracking-wider shrink-0 active:scale-95 cursor-pointer border transition-all ${
                                showOnlyActiveToday
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : 'bg-white border-emerald-200 text-emerald-800 hover:bg-emerald-50'
                            }`}
                        >
                            ⚡ Active Today
                        </button>
                        <button
                            type="button"
                            onClick={() => setShowReviewModal(true)}
                            className="flex items-center gap-1 px-3 py-2 rounded-2xl shadow-sm text-[10px] font-black uppercase tracking-wider shrink-0 active:scale-95 cursor-pointer border bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100 transition-all"
                        >
                            ⭐ Rate App
                        </button>
                        {user && (
                            <button
                                type="button"
                                onClick={() => {
                                    if (!navigator.geolocation) {
                                        toast.error('Location is not supported on this device.');
                                        return;
                                    }
                                    toast.loading('Detecting your city...', { id: 'geo-city' });
                                    navigator.geolocation.getCurrentPosition(
                                        async (pos) => {
                                            try {
                                                const { latitude, longitude } = pos.coords;
                                                const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`);
                                                const data = await res.json();
                                                const addr = data?.address || {};
                                                const city = addr.city || addr.town || addr.village || addr.state_district || addr.state || 'Verified City';
                                                await updateDoc(doc(db, 'users', user.uid), { liveCity: city, liveCityUpdatedAt: serverTimestamp() });
                                                setMyProfile((prev: any) => prev ? { ...prev, liveCity: city } : prev);
                                                toast.success(`City updated: ${city}`, { id: 'geo-city' });
                                            } catch {
                                                toast.error('Could not detect city name.', { id: 'geo-city' });
                                            }
                                        },
                                        () => toast.error('Location permission declined.', { id: 'geo-city' }),
                                        { timeout: 10000 }
                                    );
                                }}
                                className={`flex items-center gap-1 px-3 py-2 rounded-2xl shadow-sm text-[10px] font-black uppercase tracking-wider shrink-0 active:scale-95 cursor-pointer border transition-all ${
                                    myProfile?.liveCity
                                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                                        : 'bg-rose-50 border-rose-200 text-[#881337] hover:bg-rose-100'
                                }`}
                            >
                                📍 {myProfile?.liveCity ? `Currently in ${myProfile.liveCity}` : 'Show Your Location to Prospects?'}
                            </button>
                        )}
                        {user && (
                            <button
                                type="button"
                                onClick={async () => {
                                    const next = !myProfile?.openToShareProof;
                                    try {
                                        await updateDoc(doc(db, 'users', user.uid), { openToShareProof: next });
                                        setMyProfile((prev: any) => prev ? { ...prev, openToShareProof: next } : prev);
                                        toast.success(next ? 'Edu/Work Proof badge enabled!' : 'Edu/Work Proof badge hidden.');
                                    } catch {
                                        toast.error('Could not update setting.');
                                    }
                                }}
                                className={`flex items-center gap-1 px-3 py-2 rounded-2xl shadow-sm text-[10px] font-black uppercase tracking-wider shrink-0 active:scale-95 cursor-pointer border transition-all ${
                                    myProfile?.openToShareProof
                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                        : 'bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100'
                                }`}
                            >
                                🎓 {myProfile?.openToShareProof ? '✓ Edu/Work Proof Enabled' : 'Open to Sharing Edu/Work Proof?'}
                            </button>
                        )}
                        {myProfile?.liveCity && (
                            <button
                                type="button"
                                onClick={() => setShowOnlySameCity(prev => !prev)}
                                className={`flex items-center gap-1 px-3 py-2 rounded-2xl shadow-sm text-[10px] font-black uppercase tracking-wider shrink-0 active:scale-95 cursor-pointer border transition-all ${
                                    showOnlySameCity
                                        ? 'bg-[#881337] text-white border-[#881337]'
                                        : 'bg-white border-rose-200 text-[#881337] hover:bg-rose-50'
                                }`}
                            >
                                📍 Same City
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setActiveTab('requests')}
                            className={`flex items-center gap-1.5 px-3 py-2 rounded-2xl shadow-sm text-[10px] font-black uppercase tracking-wider shrink-0 active:scale-95 cursor-pointer border transition-all ${
                                pendingIncomingCount > 0
                                    ? 'bg-gradient-to-r from-rose-600 to-[#881337] text-white border-[#D4AF37]/80 ring-2 ring-rose-200 hover:brightness-110'
                                    : 'bg-rose-50 text-[#881337] border-rose-200 hover:bg-rose-100'
                            }`}
                            title="View Interest Requests Received"
                        >
                            <Heart className={`w-3.5 h-3.5 ${pendingIncomingCount > 0 ? 'text-[#D4AF37] fill-[#D4AF37]' : 'text-rose-500'}`} />
                            <span>{pendingIncomingCount} {pendingIncomingCount === 1 ? 'Interest' : 'Interests'}</span>
                        </button>
                        </>
                    );
                })()}
                {isOpenChatActive && (
                    <button
                        onClick={() => setShowOpenChatSheet(true)}
                        className="flex items-center gap-1.5 bg-gradient-to-r from-[#881337] to-[#9F1239] text-white border border-[#D4AF37]/60 px-3 py-2 rounded-2xl shadow-sm text-[10px] font-black uppercase tracking-wider shrink-0 active:scale-95 cursor-pointer"
                    >
                        <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse" />
                        <span>⚡ Open Chat</span>
                    </button>
                )}
                {myProfile && calculateProfileStrength(myProfile) < 100 && (
                    <button
                        onClick={() => setActiveTab('mybiodata')}
                        className="flex items-center gap-1.5 bg-amber-50 text-[#881337] border border-amber-200 px-3 py-2 rounded-2xl shadow-sm text-[10px] font-black uppercase tracking-wider shrink-0 hover:bg-amber-100 active:scale-95 cursor-pointer"
                    >
                        <span>🚀 {calculateProfileStrength(myProfile)}% Profile</span>
                    </button>
                )}
                {user && myProfile && (
                    <button
                        onClick={() => {
                            if (activeTab !== 'discovery') setActiveTab('discovery');
                            setTimeout(() => {
                                document.getElementById('infeed-mindset-poll')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            }, 150);
                        }}
                        className="flex items-center gap-1.5 bg-rose-50 text-[#881337] border border-rose-200 px-3 py-2 rounded-2xl shadow-sm text-[10px] font-black uppercase tracking-wider shrink-0 hover:bg-rose-100 active:scale-95 cursor-pointer"
                    >
                        <Sparkles className="w-3 h-3 text-[#D4AF37]" />
                        <span>Mindset {Object.keys(myProfile.compatibilityPolls || {}).filter(k => COMPATIBILITY_POLLS.some(p => p.id === k)).length}/{COMPATIBILITY_POLLS.length}</span>
                    </button>
                )}

                {/* 1. Live Platform Stats */}
                <div className="flex items-center gap-1.5 bg-emerald-50 text-emerald-700 border border-emerald-100 px-3 py-2 rounded-2xl shadow-sm text-[10px] font-black uppercase tracking-wider shrink-0">
                    <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping" /> {platformStats.activeNow} Live
                </div>
                <div className="flex items-center gap-1.5 bg-white border border-gray-100 text-gray-700 px-3 py-2 rounded-2xl shadow-sm text-[10px] font-black uppercase tracking-wider shrink-0">
                    <Users className="w-3.5 h-3.5 text-[#881337]" /> {platformStats.count}+ Candidates
                </div>

                {/* 2. Profile Stats */}
                <div className="flex items-center gap-1.5 bg-white border border-gray-100 text-gray-700 px-3 py-2 rounded-2xl shadow-sm text-[10px] font-black uppercase tracking-wider shrink-0">
                    <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
                    <Eye className="w-3.5 h-3.5 text-emerald-500" /> {myProfile?.viewsCount || 0} Views
                </div>
                {(myProfile?.acceptedInterestsCount || 0) > 0 && (
                    <div className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 text-emerald-700 px-3 py-2 rounded-2xl shadow-sm text-[10px] font-black uppercase tracking-wider shrink-0">
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg>
                        {myProfile.acceptedInterestsCount} Accepted
                    </div>
                )}

                {/* 3. Ranking/Boost */}
                {myProfile?.loginStreak > 0 && (
                    <div className="flex items-center gap-1.5 bg-amber-50 text-amber-700 border border-amber-100 px-3 py-2 rounded-2xl shadow-sm text-[10px] font-black uppercase tracking-wider shrink-0">
                        <Zap className="w-3.5 h-3.5 text-amber-500 animate-pulse" /> {myProfile.loginStreak}D Boost
                    </div>
                )}

                {/* 4. Actions */}
                <button
                    onClick={() => {
                        const text = `Salam e Jameel!
Looking for genuine, serious matches in our Dawoodi Bohra community? 53DBohraRishta.in is a trusted platform app built on respect, privacy, and meaningful connections — with ITS Card Verified Profiles and Matches to ensure authenticity and peace of mind. And the best part: it’s free of cost!
السلام علیکم!
અમારા દાવૂદી બોહરા સમાજમાં સાચા અને ગંભીર સંબંધો શોધી રહ્યા છો? 53DBohraRishta.in એ વિશ્વસનીય પ્લેટફોર્મ છે જે ગોપનીયતા, આદર અને અર્થપૂર્ણ જોડાણો પર આધારિત છે — અહીં ITS કાર્ડ ચકાસેલ પ્રોફાઇલ્સ અને મેચેસ ઉપલબ્ધ છે જેથી વિશ્વાસ અને નિશ્ચિતતા વધે. અને સૌથી સારું એ છે કે, આ મફત ઉપલબ્ધ છે!
👉 Start your journey today: https://www.53dbohrarishta.in
✨ Join now and connect with sincerity!`;
                        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
                    }}
                    className="flex items-center gap-1.5 bg-rose-50 border border-rose-100 text-[#881337] px-3 py-2 rounded-2xl shadow-sm text-[10px] font-black uppercase tracking-wider hover:bg-rose-100 transition-all shrink-0 active:scale-95"
                >
                    <Megaphone className="w-3.5 h-3.5" /> Refer
                </button>

                <button
                    onClick={async () => {
                        const res = await requestNotificationPermission(user?.uid);
                        if (res.success) {
                            playNotificationChime();
                            toast.success("Push notifications enabled on this device!");
                        } else if (res.reason === "Permission denied by user") {
                            toast.error("Notifications blocked in browser settings. Please allow notifications for this site.");
                        } else {
                            toast("Notifications checked.");
                        }
                    }}
                    className="flex items-center gap-1.5 bg-indigo-50 border border-indigo-100 text-indigo-600 px-3 py-2 rounded-2xl shadow-sm text-[10px] font-black uppercase tracking-wider hover:bg-indigo-100 transition-all shrink-0 active:scale-95 cursor-pointer"
                    title="Enable real-time push alerts on this device"
                >
                    <Bell className="w-3.5 h-3.5" /> Notify
                </button>

                <button
                    onClick={() => router.push('/download')}
                    className="flex items-center gap-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 border border-emerald-500 text-white px-3.5 py-2 rounded-2xl shadow-sm text-[10px] font-black uppercase tracking-wider hover:from-emerald-700 hover:to-teal-700 transition-all shrink-0 active:scale-95 cursor-pointer"
                    title="Download Official 53DBohraRishta Mobile App"
                >
                    <Smartphone className="w-3.5 h-3.5" /> Download App
                </button>
                </div>

                {/* Right Scroll Indicator (More tabs on right) */}
                {chipsCanScrollRight && (
                    <div className="absolute right-0 top-0 bottom-1 flex items-center pl-6 bg-gradient-to-l from-[#FFFDF9] via-[#FFFDF9]/90 to-transparent pointer-events-none z-20">
                        <button
                            type="button"
                            onClick={() => chipsScrollRef.current?.scrollBy({ left: 220, behavior: 'smooth' })}
                            aria-label="Scroll more options right"
                            className="pointer-events-auto w-7 h-7 rounded-full bg-white border border-rose-200 text-[#881337] shadow-md flex items-center justify-center hover:bg-rose-50 active:scale-90 transition-all cursor-pointer animate-pulse"
                            title="More options →"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </button>
                    </div>
                )}

                {/* At Last Tab: Quick Return to First Tab */}
                {chipsAtEnd && !chipsCanScrollRight && (
                    <button
                        type="button"
                        onClick={() => chipsScrollRef.current?.scrollTo({ left: 0, behavior: 'smooth' })}
                        aria-label="Back to first option"
                        className="absolute right-0 top-1/2 -translate-y-1/2 z-20 inline-flex items-center gap-0.5 bg-[#881337] text-white border border-[#D4AF37]/70 px-2.5 py-1.5 rounded-full shadow-md text-[10px] font-black hover:bg-[#9F1239] active:scale-90 transition-all cursor-pointer"
                        title="Back to first tab"
                    >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Start</span>
                    </button>
                )}
            </div>

            {/* 🌟 Open Chat Details Sheet / Modal (First-Visit Auto-Popup + Pill Trigger) 🌟 */}
            {isOpenChatActive && showOpenChatSheet && (
                <div
                    className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
                    onClick={() => {
                        setShowOpenChatSheet(false);
                        try { localStorage.setItem('open_chat_sheet_seen_v1', 'true'); } catch (_) {}
                    }}
                >
                    <div
                        className="w-full sm:max-w-lg bg-gradient-to-br from-[#881337] via-[#9F1239] to-[#70102D] text-white rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl border border-[#D4AF37]/60 animate-in slide-in-from-bottom-6 duration-300"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between gap-2 mb-3">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="bg-[#D4AF37] text-rose-950 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                                    <Sparkles className="w-3 h-3 fill-rose-950" /> Open Chat Window
                                </span>
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-200 border border-emerald-400/40">
                                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                                    Live & Active
                                </span>
                            </div>
                            <button
                                onClick={() => {
                                    setShowOpenChatSheet(false);
                                    try { localStorage.setItem('open_chat_sheet_seen_v1', 'true'); } catch (_) {}
                                }}
                                className="p-1.5 rounded-full text-pink-200 hover:text-white hover:bg-white/10 transition-all cursor-pointer"
                                aria-label="Close"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <p className="text-sm text-pink-100 font-medium leading-relaxed mb-3">
                            All registered and verified candidates can currently chat directly without requiring mutual interest approvals. Direct chat window is open now — connect directly with candidates of your choice!
                        </p>

                        <div className="flex flex-wrap items-center gap-2 mb-4">
                            <span className="bg-black/30 border border-white/20 text-yellow-200 px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-yellow-300" /> {openChatTimeLeft}
                            </span>
                            {openChatData.customNote && (
                                <span className="text-xs bg-white/10 border border-white/20 text-yellow-200 px-3 py-1 rounded-xl font-semibold">
                                    📢 {openChatData.customNote}
                                </span>
                            )}
                        </div>

                        <button
                            onClick={() => {
                                setShowOpenChatSheet(false);
                                try { localStorage.setItem('open_chat_sheet_seen_v1', 'true'); } catch (_) {}
                                if (activeTab !== 'discovery' || activeChat) {
                                    setActiveChat(null);
                                    setActiveTab('discovery');
                                }
                            }}
                            className="w-full py-3 rounded-2xl bg-white hover:bg-yellow-50 text-[#881337] font-black text-sm shadow-lg active:scale-95 transition-all cursor-pointer"
                        >
                            Got it • Browse Candidates ✨
                        </button>
                    </div>
                </div>
            )}

            <main className="max-w-7xl mx-auto">
                <AnimatePresence mode="wait">
                    {/* MY BIODATA TAB */}
                    {activeTab === 'mybiodata' && myProfile && (
                        <motion.div
                            key="mybiodata"
                            initial={{ opacity: 0, scale: 0.98, y: 10 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.98, y: -10 }}
                            transition={{ duration: 0.3, ease: "easeOut" }}
                            className="max-w-lg mx-auto pb-12"
                        >
                            <div id="profile-completeness-section" className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100 flex flex-col items-center">
                                {/* ... content starts ... */}

                            <div className="w-28 h-28 rounded-full overflow-hidden border-4 border-rose-50 mb-4 shadow-md relative">
                                {myProfile.isPhotoVerified && myProfile.selfieImageUrl ? (
                                    <img src={myProfile.selfieImageUrl} alt="Biodata" className="w-full h-full object-cover" />
                                ) : myProfile.libasImageUrl || myProfile.extraImageUrl || myProfile.itsImageUrl ? (
                                    <img src={myProfile.libasImageUrl || myProfile.extraImageUrl || myProfile.itsImageUrl} alt="Biodata" className="w-full h-full object-cover" />
                                ) : (
                                    <div className="w-full h-full bg-gray-100 flex items-center justify-center text-gray-400 font-bold text-4xl">
                                        {myProfile.name?.charAt(0)}
                                    </div>
                                )}
                            </div>
                            <h3 className="font-bold text-2xl text-[#881337] text-center font-serif">{myProfile.name}</h3>
                            <p className="text-sm text-gray-500 mb-2">ITS: {myProfile.itsNumber} · {myProfile.jamaat}</p>
                            <div className="flex flex-wrap items-center justify-center gap-2 mt-1 mb-4">
                                {myProfile.isItsVerified && (
                                    <span className="bg-emerald-50 text-emerald-600 px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1 border border-emerald-100"><Check className="w-3 h-3" /> ITS Card Verified</span>
                                )}
                                {user?.emailVerified || myProfile.isEmailVerified ? (
                                    <span className="bg-blue-50 text-blue-600 px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1 border border-blue-100"><Check className="w-3 h-3" /> Email Verified</span>
                                ) : (
                                    <div className="flex flex-col items-center gap-1">
                                        <span onClick={async () => {
                                            try { await verifyEmail(); toast.success("Verification Email Sent!"); } catch (e) { toast.error("Try later."); }
                                        }} className="bg-gray-50 text-gray-600 px-3 py-1 cursor-pointer hover:bg-gray-100 transition-colors rounded-full text-xs font-bold flex items-center gap-1 border border-gray-200">
                                            <Clock className="w-3 h-3" /> Verify Email
                                        </span>
                                        <button onClick={refreshUser} className="text-[10px] text-gray-400 hover:text-[#881337] font-bold underline">Refresh status</button>
                                    </div>
                                )}
                                {myProfile.verifiedPhone ? (
                                    <span className="bg-emerald-50 text-emerald-600 px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1 border border-emerald-100"><Check className="w-3 h-3" /> Mobile Verified</span>
                                ) : (
                                    <span className="bg-amber-50 text-amber-600 px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1 border border-amber-100"><Clock className="w-3 h-3" /> Mobile Pending</span>
                                )}
                            </div>

                            {/* Profile Completeness */}
                            {(() => {
                                const fields = ['name', 'itsNumber', 'gender', 'dob', 'jamaat', 'education', 'location', 'libasImageUrl', 'fatherName', 'motherName', 'maritalStatus', 'mobile', 'verifiedPhone', 'address', 'professionType', 'voiceIntroUrl', 'videoIntroUrl'];
                                let filled = 0;
                                fields.forEach(f => { if (myProfile[f] || (f === 'professionType' && myProfile['profession']) || (f === 'education' && myProfile['educationDetails'])) filled++; });
                                let pct = Math.floor((filled / fields.length) * 100);
                                if (myProfile.isCandidateFormComplete && myProfile.libasImageUrl && myProfile.verifiedPhone) {
                                    // Logic for health bar
                                }
                                return (
                                    <div id="profile-completeness-section" className="w-full bg-gray-50 p-4 border border-gray-100 rounded-xl flex flex-col items-center">
                                        <div className="w-full flex justify-between text-xs font-bold text-gray-500 mb-2">
                                            <span>Biodata Health</span><span className="text-[#881337]">{pct}%</span>
                                        </div>
                                        <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden mb-4">
                                            <div className="h-full bg-gradient-to-r from-[#D4AF37] to-[#881337] transition-all duration-1000" style={{ width: `${pct}%` }} />
                                        </div>

                                        {/* --- INTERACTIVE TO-DO LIST --- */}
                                        <div className="w-full space-y-2 mb-4">
                                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest pl-1 mb-1">Onboarding To-Do</p>

                                            <div className={`p-3 rounded-xl border flex items-center justify-between transition-all ${myProfile.isCandidateFormComplete ? 'bg-emerald-50 border-emerald-100 text-emerald-700' : 'bg-white border-gray-100 text-gray-700'}`}>
                                                <div className="flex items-center gap-2.5">
                                                    <div className={`w-5 h-5 rounded-full flex items-center justify-center ${myProfile.isCandidateFormComplete ? 'bg-emerald-500 text-white' : 'border-2 border-gray-200'}`}>
                                                        {myProfile.isCandidateFormComplete && <Check className="w-3 h-3" />}
                                                    </div>
                                                    <span className="text-xs font-bold">Registration Form</span>
                                                </div>
                                                {!myProfile.isCandidateFormComplete && <ArrowRight className="w-3.5 h-3.5 text-gray-300" />}
                                            </div>

                                            <div className={`p-3 rounded-xl border flex items-center justify-between transition-all ${user?.emailVerified || myProfile.isEmailVerified ? 'bg-emerald-50 border-emerald-100 text-emerald-700' : 'bg-white border-gray-100 text-gray-700'}`}>
                                                <div className="flex items-center gap-2.5">
                                                    <div className={`w-5 h-5 rounded-full flex items-center justify-center ${user?.emailVerified || myProfile.isEmailVerified ? 'bg-emerald-500 text-white' : 'border-2 border-gray-200'}`}>
                                                        {(user?.emailVerified || myProfile.isEmailVerified) && <Check className="w-3 h-3" />}
                                                    </div>
                                                    <span className="text-xs font-bold">Email Verification</span>
                                                </div>
                                                {!(user?.emailVerified || myProfile.isEmailVerified) && <ArrowRight className="w-3.5 h-3.5 text-gray-300" />}
                                            </div>

                                            <div className={`p-3 rounded-xl border flex items-center justify-between transition-all ${myProfile.verifiedPhone ? 'bg-emerald-50 border-emerald-100 text-emerald-700' : 'bg-white border-gray-100 text-gray-700'}`}>
                                                <div className="flex items-center gap-2.5">
                                                    <div className={`w-5 h-5 rounded-full flex items-center justify-center ${myProfile.verifiedPhone ? 'bg-emerald-500 text-white' : 'border-2 border-gray-200'}`}>
                                                        {myProfile.verifiedPhone && <Check className="w-3 h-3" />}
                                                    </div>
                                                    <span className="text-xs font-bold">Mobile Verification</span>
                                                </div>
                                                {!myProfile.verifiedPhone && <button onClick={() => setShowMobileVerifyModal(true)} className="text-[9px] font-black uppercase bg-[#881337] text-white px-2 py-1 rounded-lg">Verify Now</button>}
                                            </div>

                                            <div className={`p-3 rounded-xl border flex items-center justify-between transition-all ${myProfile.libasImageUrl ? 'bg-emerald-50 border-emerald-100 text-emerald-700' : 'bg-white border-gray-100 text-gray-700'}`}>
                                                <div className="flex items-center gap-2.5">
                                                    <div className={`w-5 h-5 rounded-full flex items-center justify-center ${myProfile.libasImageUrl ? 'bg-emerald-500 text-white' : 'border-2 border-gray-200'}`}>
                                                        {myProfile.libasImageUrl && <Check className="w-3 h-3" />}
                                                    </div>
                                                    <span className="text-xs font-bold">Upload Photos</span>
                                                </div>
                                                {!myProfile.libasImageUrl && <ArrowRight className="w-3.5 h-3.5 text-gray-300" />}
                                            </div>

                                            <div 
                                                onClick={() => {
                                                    document.getElementById('video-handshake-section')?.scrollIntoView({ behavior: 'smooth' });
                                                    if (!isRecordingVideo && !videoBlob && !myProfile.videoIntroUrl) {
                                                        startVideoRecording();
                                                    }
                                                }}
                                                className={`p-3 rounded-xl border flex items-center justify-between transition-all cursor-pointer hover:bg-gray-50 active:scale-[0.98] ${myProfile.videoIntroUrl ? 'bg-emerald-50 border-emerald-100 text-emerald-700' : 'bg-white border-gray-100 text-gray-700'}`}
                                            >
                                                <div className="flex items-center gap-2.5">
                                                    <div className={`w-5 h-5 rounded-full flex items-center justify-center ${myProfile.videoIntroUrl ? 'bg-emerald-500 text-white' : 'border-2 border-gray-200'}`}>
                                                        {myProfile.videoIntroUrl && <Check className="w-3 h-3" />}
                                                    </div>
                                                    <span className="text-xs font-bold">Video Handshake</span>
                                                </div>
                                                {!myProfile.videoIntroUrl && <ArrowRight className="w-3.5 h-3.5 text-gray-300" />}
                                                {myProfile.videoIntroUrl && <ArrowRight className="w-3.5 h-3.5 text-emerald-400" />}
                                            </div>

                                            {/* Selfie Verification Item */}
                                            <div
                                                id="selfie-verification-row"
                                                onClick={() => {
                                                    setShowSelfieModal(true);
                                                }}
                                                className={`p-3 rounded-xl border flex items-center justify-between transition-all ${myProfile.isPhotoVerified ? 'bg-blue-50 border-blue-100 text-blue-700' : 'bg-white border-gray-100 text-gray-700'} cursor-pointer hover:bg-gray-50 active:scale-[0.98]`}
                                            >
                                                <div className="flex items-center gap-2.5">
                                                    <div className={`w-5 h-5 rounded-full flex items-center justify-center ${myProfile.isPhotoVerified ? 'bg-blue-500 text-white' : myProfile.selfieStatus === 'pending' ? 'bg-amber-500 text-white' : 'border-2 border-gray-200'}`}>
                                                        {myProfile.isPhotoVerified ? <ShieldCheck className="w-3 h-3" /> : myProfile.selfieStatus === 'pending' ? <Clock className="w-3 h-3" /> : null}
                                                    </div>
                                                    <span className="text-xs font-bold">Selfie Verification {myProfile.selfieStatus === 'pending' && <span className="text-[9px] font-black uppercase text-amber-600 block leading-none mt-0.5">Under Review</span>}</span>
                                                </div>
                                                <button className="text-[10px] font-black bg-[#881337] text-white px-2 py-1 rounded-lg">
                                                    {myProfile.isPhotoVerified ? "Update" : myProfile.selfieStatus === 'pending' ? "Replace" : "Get Verified"}
                                                </button>
                                            </div>

                                            {/* 🎥 Video Handshake (Digital Handshake) Section */}
                                            <div id="video-handshake-section" className="p-4 rounded-xl border border-amber-100 bg-amber-50/30 flex flex-col gap-3">
                                                <div className="flex items-center justify-between">
                                                    <div className="flex items-center gap-2.5">
                                                        <div className={`w-5 h-5 rounded-full flex items-center justify-center ${myProfile.videoIntroUrl ? (myProfile.videoStatus === 'verified' ? 'bg-emerald-500 text-white' : 'bg-amber-500 text-white') : 'border-2 border-gray-200 text-gray-400'}`}>
                                                            {myProfile.videoStatus === 'verified' ? <Check className="w-3 h-3" /> : (myProfile.videoStatus === 'pending' ? <Clock className="w-3 h-3" /> : <Video className="w-3 h-3" />)}
                                                        </div>
                                                        <span className="text-xs font-bold text-gray-700">
                                                            Video Handshake (15s) 
                                                            {myProfile.videoStatus === 'pending' && <span className="text-[8px] text-amber-600 ml-1 font-black uppercase tracking-tighter bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">Pending Approval</span>}
                                                            {myProfile.videoStatus === 'verified' && <span className="text-[8px] text-emerald-600 ml-1 font-black uppercase tracking-tighter bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">Verified</span>}
                                                        </span>
                                                    </div>
                                                    {myProfile.videoIntroUrl && !isRecordingVideo && !videoBlob && (
                                                        <button onClick={handleDeleteVideo} className="text-[10px] font-black text-rose-600 uppercase hover:underline">Delete</button>
                                                    )}
                                                </div>

                                                <p className="text-[10px] text-gray-500 leading-relaxed italic">
                                                    The "Gold Standard" of trust. A short 15-sec video greeting makes you 5x more likely to get accepted.
                                                </p>

                                                {!isRecordingVideo && !videoBlob && !myProfile.videoIntroUrl && (
                                                    <button
                                                        onClick={startVideoRecording}
                                                        className="flex items-center justify-center gap-2 py-2 bg-white border border-amber-200 rounded-xl text-xs font-bold text-[#D4AF37] hover:bg-amber-50 transition-all active:scale-95"
                                                    >
                                                        <Video className="w-4 h-4" /> Start Video Handshake
                                                    </button>
                                                )}

                                                {!isRecordingVideo && !videoBlob && myProfile.videoIntroUrl && (
                                                    <div className="flex flex-col gap-2">
                                                        <video src={myProfile.videoIntroUrl} controls playsInline className="w-full rounded-xl border border-white shadow-sm aspect-video object-cover" />
                                                        <button
                                                            onClick={startVideoRecording}
                                                            className="flex items-center justify-center gap-2 py-2 bg-white border border-gray-200 rounded-xl text-xs font-bold text-[#D4AF37] hover:bg-amber-50"
                                                        >
                                                            <RefreshCw className="w-4 h-4" /> Re-record Handshake
                                                        </button>
                                                    </div>
                                                )}

                                                {isRecordingVideo && (
                                                    <div className="flex flex-col items-center gap-3 py-4 bg-amber-100 rounded-xl">
                                                        <video 
                                                            ref={(el) => {
                                                                if (el && videoStreamRef.current) {
                                                                    el.srcObject = videoStreamRef.current;
                                                                    videoPreviewRef.current = el;
                                                                    el.play().catch(e => console.error("Video play failed", e));
                                                                }
                                                            }} 
                                                            autoPlay 
                                                            muted 
                                                            playsInline
                                                            className="w-2/3 aspect-[9/16] bg-black rounded-xl border-2 border-[#D4AF37] shadow-xl object-cover scale-x-[-1]" 
                                                        />
                                                        <div className="flex flex-col items-center gap-2">
                                                            <div className="flex items-center gap-2 text-[#881337] font-black animate-pulse">
                                                                <div className="w-2 h-2 bg-red-600 rounded-full" />
                                                                RECORDING... {recordingTime}s / 15s
                                                            </div>
                                                            <button
                                                                onClick={stopVideoRecording}
                                                                className="px-8 py-2 bg-[#881337] text-white rounded-full text-xs font-black shadow-lg uppercase tracking-wider scale-110"
                                                            >
                                                                FINISH & SAVE
                                                            </button>
                                                        </div>
                                                    </div>
                                                )}

                                                {videoBlob && !isRecordingVideo && (
                                                    <div className="flex flex-col gap-3 py-2 animate-in slide-in-from-top-4">
                                                        <video src={videoPreviewUrl!} controls playsInline className="w-full rounded-xl shadow-lg aspect-video object-cover border-2 border-amber-300" />
                                                        <div className="grid grid-cols-2 gap-2">
                                                            <button
                                                                onClick={() => { setVideoBlob(null); setVideoPreviewUrl(null); }}
                                                                className="py-2.5 bg-gray-100 text-gray-500 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-gray-200"
                                                            >
                                                                Discard
                                                            </button>
                                                            <button
                                                                onClick={handleUploadVideo}
                                                                disabled={isUploadingVoice}
                                                                className="py-2.5 bg-[#D4AF37] text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-[#B38F00] shadow-md flex items-center justify-center gap-2"
                                                            >
                                                                {isUploadingVoice ? <Loader2 className="w-3 h-3 animate-spin" /> : "Save to Profile"}
                                                            </button>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>

                                            {/* 🔊 Voice Intro Section */}
                                            <div id="voice-intro-section" className="p-4 rounded-xl border border-rose-100 bg-rose-50/30 flex flex-col gap-3">
                                                <div className="flex items-center justify-between">
                                                    <div className="flex items-center gap-2.5">
                                                        <div className={`w-5 h-5 rounded-full flex items-center justify-center ${myProfile.voiceIntroUrl ? 'bg-[#881337] text-white' : 'border-2 border-gray-200 text-gray-400'}`}>
                                                            {myProfile.voiceIntroUrl ? <Check className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
                                                        </div>
                                                        <span className="text-xs font-bold text-gray-700">Voice Intro (30s)</span>
                                                    </div>
                                                    {myProfile.voiceIntroUrl && !isRecording && !audioBlob && (
                                                        <button onClick={handleDeleteVoice} className="text-[10px] font-black text-rose-600 uppercase hover:underline">Delete</button>
                                                    )}
                                                </div>

                                                <p className="text-[10px] text-gray-500 leading-relaxed italic">
                                                    Record a short introduction to let others hear your voice and personality.
                                                </p>

                                                {!isRecording && !audioBlob && !myProfile.voiceIntroUrl && (
                                                    <button
                                                        onClick={startRecording}
                                                        className="flex items-center justify-center gap-2 py-2 bg-white border border-rose-200 rounded-xl text-xs font-bold text-[#881337] hover:bg-rose-50 transition-all active:scale-95"
                                                    >
                                                        <Mic className="w-4 h-4" /> Start Recording
                                                    </button>
                                                )}

                                                {!isRecording && !audioBlob && myProfile.voiceIntroUrl && (
                                                    <div className="flex items-center gap-2">
                                                        <audio src={myProfile.voiceIntroUrl} controls className="h-8 flex-1" />
                                                        <button
                                                            onClick={startRecording}
                                                            className="p-2 bg-white border border-gray-200 rounded-xl text-[#881337] hover:bg-rose-50"
                                                            title="Re-record"
                                                        >
                                                            <RefreshCw className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                )}

                                                {isRecording && (
                                                    <div className="flex flex-col items-center gap-2 py-2 bg-rose-100 rounded-xl animate-pulse">
                                                        <div className="flex items-center gap-2 text-[#881337] font-black">
                                                            <div className="w-2 h-2 bg-[#881337] rounded-full" />
                                                            Recording... {recordingTime}s / 30s
                                                        </div>
                                                        <button
                                                            onClick={stopRecording}
                                                            className="px-6 py-1.5 bg-[#881337] text-white rounded-lg text-xs font-bold shadow-lg"
                                                        >
                                                            Stop & Preview
                                                        </button>
                                                    </div>
                                                )}

                                                {!isRecording && audioBlob && (
                                                    <div className="flex flex-col gap-3">
                                                        <div className="flex items-center gap-2 p-2 bg-white border border-gray-100 rounded-xl">
                                                            <audio src={audioPreviewUrl!} controls className="h-8 flex-1" />
                                                            <button
                                                                onClick={() => { setAudioBlob(null); setAudioPreviewUrl(null); }}
                                                                className="p-2 text-gray-400 hover:text-rose-600"
                                                            >
                                                                <X className="w-4 h-4" />
                                                            </button>
                                                        </div>
                                                        <div className="flex gap-2">
                                                            <button
                                                                onClick={startRecording}
                                                                className="flex-1 py-2 bg-gray-100 text-gray-600 rounded-xl text-xs font-bold"
                                                            >
                                                                Re-record
                                                            </button>
                                                            <button
                                                                onClick={handleUploadVoice}
                                                                disabled={isUploadingVoice}
                                                                className="flex-1 py-2 bg-[#881337] text-white rounded-xl text-xs font-bold shadow-md hover:bg-[#9F1239] flex items-center justify-center gap-2"
                                                            >
                                                                {isUploadingVoice ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                                                                Upload Intro
                                                            </button>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        {pct < 100 && (
                                            <button onClick={() => router.push('/candidate-registration')} className="w-full bg-[#881337] text-white py-2.5 rounded-xl text-sm font-bold shadow hover:bg-[#9F1239] transition-all mt-1">Enhance Your Biodata</button>
                                        )}
                                        {pct >= 100 && !myProfile.isItsVerified && (
                                            <div className="w-full bg-yellow-50 text-yellow-700 py-2 rounded-lg text-xs font-bold text-center border border-yellow-200 mt-1">ITS Verification Pending — you can still browse</div>
                                        )}
                                        <button
                                            onClick={() => setShowMyProfileModal(true)}
                                            className="w-full bg-white text-[#881337] border border-[#881337]/20 hover:bg-rose-50 py-2.5 rounded-xl text-sm font-bold shadow-sm transition-all mt-3 flex items-center justify-center gap-1"
                                        >
                                            <Sparkles className="w-3.5 h-3.5" /> Preview My Public Biodata
                                        </button>
                                        <button
                                            onClick={() => router.push('/candidate-registration')}
                                            className="w-full bg-gray-50 text-gray-700 border border-gray-200 hover:bg-gray-100 py-2.5 rounded-xl text-sm font-bold shadow-sm transition-all mt-2 flex items-center justify-center gap-1"
                                        >
                                            ✏️ Edit My Biodata
                                        </button>

                                        {myProfile.status === 'verified' && (
                                            <div className='flex flex-col gap-3 mt-6'>
                                                <div className="grid grid-cols-2 gap-3">
                                                    <button
                                                        onClick={() => handleDownloadBiodata('png')}
                                                        disabled={generatingBiodata}
                                                        className='w-full bg-emerald-600 text-white py-3 rounded-xl text-xs font-black shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 group active:scale-95'
                                                    >
                                                        {generatingBiodata ? <RefreshCw className='w-3.5 h-3.5 animate-spin' /> : <Download className='w-3.5 h-3.5 group-hover:scale-110 transition-transform' />}
                                                        Download PNG
                                                    </button>
                                                    <button
                                                        onClick={() => handleDownloadBiodata('pdf')}
                                                        disabled={generatingBiodata}
                                                        className='w-full bg-blue-600 text-white py-3 rounded-xl text-xs font-black shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 group active:scale-95'
                                                    >
                                                        {generatingBiodata ? <RefreshCw className='w-3.5 h-3.5 animate-spin' /> : <Layers className='w-3.5 h-3.5 group-hover:scale-110 transition-transform' />}
                                                        Save as PDF
                                                    </button>
                                                </div>
                                                <button
                                                    onClick={() => handleShareImageBiodata()}
                                                    disabled={generatingBiodata}
                                                    className='w-full bg-gradient-to-r from-amber-500 to-orange-600 text-white py-3.5 rounded-xl text-sm font-black shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 group active:scale-95'
                                                >
                                                    {generatingBiodata ? <RefreshCw className='w-4 h-4 animate-spin' /> : <Megaphone className='w-4 h-4 group-hover:scale-110 transition-transform text-[#D4AF37]' />}
                                                    Share BioData on WhatsApp
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                );
                            })()}
                        </div>

                        {/* ── Who Viewed My Profile ── */}
                        <div className="mt-4 bg-white rounded-3xl p-5 shadow-sm border border-gray-100">
                            <div className="flex items-center justify-between mb-3">
                                <div className="flex items-center gap-2">
                                    <div className="w-7 h-7 rounded-full bg-rose-50 flex items-center justify-center">
                                        <Eye className="w-3.5 h-3.5 text-[#881337]" />
                                    </div>
                                    <h3 className="text-xs font-black text-[#881337] uppercase tracking-wider">Who Viewed My Profile</h3>
                                </div>
                                {recentViews.length > 0 && (
                                    <span className="text-[9px] font-bold text-gray-400 bg-gray-50 px-1.5 py-0.5 rounded-full uppercase border border-gray-100">{recentViews.length} recent</span>
                                )}
                            </div>
                            {recentViews.length === 0 ? (
                                <div className="flex flex-col items-center py-6 text-center">
                                    <div className="w-12 h-12 rounded-full bg-gray-50 border border-dashed border-gray-200 flex items-center justify-center mb-2">
                                        <Eye className="w-5 h-5 text-gray-300" />
                                    </div>
                                    <p className="text-xs font-bold text-gray-400">No profile views yet</p>
                                    <p className="text-[10px] text-gray-300 mt-0.5">When someone views your biodata, they&apos;ll appear here</p>
                                </div>
                            ) : (
                                <div className="space-y-1">
                                    {recentViews.map((visitor) => {
                                        const viewedAt = visitor.timestamp?.seconds
                                            ? new Date(visitor.timestamp.seconds * 1000)
                                            : visitor.timestamp ? new Date(visitor.timestamp) : null;
                                        const diffMs = viewedAt ? Date.now() - viewedAt.getTime() : 0;
                                        const diffMins = Math.floor(diffMs / 60000);
                                        const timeAgo = diffMins < 1 ? 'just now'
                                            : diffMins < 60 ? `${diffMins}m ago`
                                                : diffMins < 1440 ? `${Math.floor(diffMins / 60)}h ago`
                                                    : viewedAt ? viewedAt.toLocaleDateString([], { month: 'short', day: 'numeric' }) : '';
                                        return (
                                            <div
                                                key={visitor.id}
                                                onClick={() => router.push(`/profile?id=${visitor.viewerId}`)}
                                                className="flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-rose-50/40 cursor-pointer group border border-transparent hover:border-rose-100 transition-all"
                                            >
                                                <div className="w-9 h-9 rounded-full overflow-hidden shrink-0 border-2 border-white shadow-sm">
                                                    {visitor.viewerLibasUrl ? (
                                                        <img src={visitor.viewerLibasUrl} alt={visitor.viewerName} className="w-full h-full object-cover blur-sm group-hover:blur-0 grayscale group-hover:grayscale-0 transition-all" />
                                                    ) : (
                                                        <div className="w-full h-full bg-rose-50 flex items-center justify-center text-[#881337] font-black text-sm">
                                                            {visitor.viewerName?.[0] || '?'}
                                                        </div>
                                                    )}
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className="font-bold text-sm text-gray-800 truncate group-hover:text-[#881337] transition-colors">{visitor.viewerName || 'Anonymous'}</p>
                                                    <p className="text-[10px] text-gray-400 truncate">{visitor.viewerLocation || visitor.viewerJamaat || ''}</p>
                                                </div>
                                                <div className="flex items-center gap-1 shrink-0">
                                                    <span className="text-[10px] text-gray-400 bg-gray-50 px-1.5 py-0.5 rounded-full border border-gray-100">{timeAgo}</span>
                                                    <ArrowRight className="w-3 h-3 text-gray-300 group-hover:text-[#881337] transition-colors" />
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {/* ⚠️ DANGER ZONE: Deactivate & Delete Account Options */}
                        <div className="mt-4 bg-white rounded-3xl p-5 shadow-sm border border-red-100/50 hover:border-red-200 transition-colors">
                            <div className="flex items-center gap-2 mb-3">
                                <div className="w-7 h-7 rounded-full bg-red-50 flex items-center justify-center">
                                    <ShieldAlert className="w-3.5 h-3.5 text-red-600 animate-pulse" />
                                </div>
                                <h3 className="text-xs font-black text-red-600 uppercase tracking-wider">{t("Danger Zone")}</h3>
                            </div>
                            
                            <div className="space-y-4">
                                {/* Option A: Deactivate Profile */}
                                <div className="bg-amber-50/20 p-4 rounded-2xl border border-amber-100/30 text-left">
                                    <p className="text-[11px] font-black text-amber-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                                        ⏸️ {t("Option A: Deactivate Profile (Archive)")}
                                    </p>
                                    <p className="text-[11px] leading-relaxed text-gray-500 mb-3 font-bold">
                                        {t("Your profile will be hidden immediately and not displayed to any candidate. We will preserve your biodata, matches, and chats for 3 months so you can reactivate at any time.")}
                                    </p>
                                    <button
                                        onClick={() => {
                                            triggerHaptic(HapticPatterns.MEDIUM);
                                            setShowDeactivateModal(true);
                                        }}
                                        className="w-full bg-amber-50 hover:bg-amber-100 text-amber-700 font-black text-xs uppercase tracking-widest py-3 px-4 rounded-xl border border-amber-200 transition-colors flex items-center justify-center gap-2"
                                    >
                                        {t("Pause & Deactivate")}
                                    </button>
                                </div>

                                {/* Option B: Delete Immediately */}
                                <div className="bg-red-50/30 p-4 rounded-2xl border border-red-50 text-left">
                                    <p className="text-[11px] font-black text-red-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                                        💥 {t("Option B: Delete Account (Permanent)")}
                                    </p>
                                    <p className="text-[11px] leading-relaxed text-gray-500 mb-3 font-bold">
                                        {t("Immediately and permanently delete all your data including profile, matches, verified status, and chats. This action cannot be undone.")}
                                    </p>
                                    <button
                                        onClick={() => {
                                            triggerHaptic(HapticPatterns.ERROR);
                                            setShowDeleteConfirmModal(true);
                                        }}
                                        className="w-full bg-red-50 hover:bg-red-100 text-red-700 font-black text-xs uppercase tracking-widest py-3 px-4 rounded-xl border border-red-200 transition-colors flex items-center justify-center gap-2"
                                    >
                                        {t("Delete My Account")}
                                    </button>
                                </div>
                            </div>
                        </div>
                        </motion.div>
                    )}

                {/* NOTIFICATIONS TAB */}
                {activeTab === 'notifications' && (
                    <motion.div
                        key="notifications"
                        initial={{ opacity: 0, x: 20 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -20 }}
                        transition={{ duration: 0.2 }}
                        className="max-w-2xl mx-auto pb-12"
                    >
                        <div className="space-y-4">
                        <h2 className="text-lg font-black text-[#881337] uppercase tracking-widest mb-2 flex items-center justify-between">
                            <span>🔔 Notifications</span>
                            {notifications.length > 0 && <span className="text-[10px] bg-rose-50 text-[#881337] px-2 py-0.5 rounded-full lowercase tracking-normal">showing latest {notifications.length}</span>}
                        </h2>

                        {/* Special Status Notifications */}
                        {showVerifiedCelebration && (
                            <div className="bg-gradient-to-r from-emerald-50 to-green-50 border-2 border-emerald-300 rounded-2xl p-5 shadow-sm flex gap-4 items-start relative overflow-hidden group">
                                <div className="absolute top-0 right-0 p-2 opacity-10 group-hover:rotate-12 transition-transform">✨</div>
                                <div className="text-3xl animate-bounce shrink-0">🎊</div>
                                <div className="flex-1">
                                    <p className="font-black text-emerald-800 text-base">Mubarak! Your Profile is Successfully Verified ✨</p>
                                    <p className="text-emerald-700 text-sm mt-1 leading-relaxed">You can now send Rishta requests and access all the amazing features. May Allah bless you and help you find your Soulmate soon. <strong>Shukran! 🤲</strong></p>
                                    <button onClick={() => { setActiveTab('discovery'); setShowVerifiedCelebration(false); }} className="mt-3 bg-emerald-600 text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-emerald-700 transition-all shadow-md active:scale-95">🌟 Start Discovering</button>
                                </div>
                            </div>
                        )}

                        {/* List dynamic notifications */}
                        {notifications.length > 0 ? (
                            <div className="space-y-3">
                                {notifications.map((n) => (
                                    <div key={n.id} className={`p-4 rounded-2xl border transition-all flex gap-3 items-start relative group ${n.isRead ? 'bg-white border-gray-100' : 'bg-rose-50/30 border-rose-100 shadow-sm ring-1 ring-rose-200/50'}`}>
                                        <button
                                            onClick={(e) => { e.stopPropagation(); dismissNotification(n.id); }}
                                            className="absolute top-3 right-3 p-1 text-gray-300 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity"
                                            title="Dismiss"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>

                                        <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center shadow-sm shrink-0 border border-gray-100 mt-0.5">
                                            {n.type === 'admin_message' && <MessageCircle className="w-5 h-5 text-[#881337]" />}
                                            {n.type === 'request_accepted' && <CheckCircle className="w-5 h-5 text-emerald-500" />}
                                            {n.type === 'request_declined' && <X className="w-5 h-5 text-rose-500" />}
                                            {n.type === 'status_update' && <ShieldCheck className="w-5 h-5 text-[#D4AF37]" />}
                                        </div>
                                        <div className="flex-1 pr-6">
                                            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-1">
                                                <p className="text-xs font-black text-[#881337] uppercase tracking-wider">{n.title || n.type.replace('_', ' ')}</p>
                                                <p className="text-[10px] text-gray-400 font-bold whitespace-nowrap">
                                                    {n.createdAt?.seconds ? new Date(n.createdAt.seconds * 1000).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'just now'}
                                                </p>
                                            </div>
                                            <p className="text-sm text-gray-700 mt-1 leading-relaxed">
                                                {n.message}
                                            </p>
                                            {n.type === 'admin_message' && (
                                                <button onClick={() => setShowAdminHelpChat(true)} className="mt-2 text-[10px] font-black italic text-[#881337] underline decoration-dotted">View Thread →</button>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            !showVerifiedCelebration && myProfile?.status !== 'rejected' && myProfile?.status !== 'hold' && (
                                <div className="text-center py-20 bg-gray-50/50 rounded-3xl border border-dashed border-gray-200">
                                    <div className="text-5xl mb-3 opacity-20">🔔</div>
                                    <p className="font-bold text-sm text-gray-400">All Caught Up!</p>
                                    <p className="text-xs text-gray-400 mt-1">No new notifications right now.</p>
                                </div>
                            )
                        )}

                        {/* Existing Status alerts as fallbacks if not in notification list */}
                        {myProfile?.status === 'rejected' && (
                            <div className="bg-rose-50 border-2 border-rose-300 rounded-2xl p-5 shadow-sm flex gap-4 items-start">
                                <div className="text-3xl shrink-0">⚠️</div>
                                <div className="flex-1">
                                    <p className="font-black text-[#881337] text-base">Profile Verification Rejected</p>
                                    <p className="text-gray-700 text-sm mt-1">Your biodata verification was rejected. Please reapply with correct data to access the Send Request feature and all other features.</p>
                                    {myProfile.adminMessage && <p className="mt-2 italic text-rose-700 text-sm bg-white border border-rose-100 px-3 py-2 rounded-xl">💬 "{myProfile.adminMessage}"</p>}
                                    <button onClick={() => router.push('/candidate-registration')} className="mt-3 bg-[#881337] text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-rose-900 transition-all shadow-md">✏️ Update &amp; Resubmit Profile</button>
                                </div>
                            </div>
                        )}

                        {myProfile?.status === 'hold' && (
                            <div className="bg-gradient-to-br from-yellow-50 via-amber-50 to-rose-50 border-2 border-yellow-400 rounded-2xl p-5 shadow-md flex flex-col sm:flex-row gap-4 items-start">
                                <div className="text-3xl shrink-0">⏸️</div>
                                <div className="flex-1">
                                    <p className="font-black text-yellow-900 text-base">Profile On Hold — Action Required</p>
                                    <p className="text-gray-800 text-sm font-semibold mt-1">
                                        Please upload your own ITS Card soft copy for verification and profile activation ASAP.
                                    </p>
                                    {myProfile.adminMessage && (
                                        <p className="mt-2 italic text-yellow-800 text-xs sm:text-sm bg-white border border-yellow-200 px-3 py-2 rounded-xl whitespace-pre-line">
                                            💬 "{myProfile.adminMessage}"
                                        </p>
                                    )}
                                    <div className="mt-4">
                                        <label className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#881337] hover:bg-[#6b0f2b] text-white font-black text-xs sm:text-sm shadow-lg ring-2 ring-amber-300 cursor-pointer transition-all active:scale-95">
                                            <span>🪪 Re-upload Your Own ITS Card (Soft Copy)</span>
                                            <input
                                                type="file"
                                                accept="image/*"
                                                className="hidden"
                                                onChange={(e) => {
                                                    const f = e.target.files?.[0];
                                                    if (f) handleITSReupload(f);
                                                }}
                                            />
                                        </label>
                                    </div>
                                </div>
                            </div>
                        )}
                        </div>
                        </motion.div>
                    )}

                {/* Discovery / Requests / Messages */}
                {activeTab !== 'mybiodata' && activeTab !== 'notifications' && (
                    <motion.div
                        key="tabs"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.2 }}
                        className="grid grid-cols-1 lg:grid-cols-4 gap-8"
                    >
                        {renderTabContent()}
                    </motion.div>
                )}
                </AnimatePresence>
            </main>


            {/* Mobile Bottom Nav — Modern Floating Dock */}
            <nav className="md:hidden fixed bottom-2 left-2 right-2 bg-white/95 backdrop-blur-xl border border-rose-100/90 py-2 px-1 flex justify-around items-center z-50 shadow-[0_10px_35px_rgba(136,19,55,0.18)] rounded-2xl">
                <button
                    onClick={() => { setActiveTab('discovery'); triggerHaptic(HapticPatterns.LIGHT); }}
                    className={`flex flex-col items-center py-1 px-3 rounded-xl transition-all cursor-pointer ${
                        activeTab === 'discovery' ? 'text-[#881337] bg-rose-50/80 font-black' : 'text-gray-400 hover:text-gray-600'
                    }`}
                >
                    <Compass className="w-5 h-5" />
                    <span className="text-[9px] font-bold mt-0.5 tracking-tight">Matches</span>
                </button>
                {isSoulSyncActive && (myProfile?.isItsVerified === true || myProfile?.status === 'verified') && myProfile?.isCandidateFormComplete === true && (
                    <button
                        onClick={() => { setActiveTab('soulsync'); triggerHaptic(HapticPatterns.LIGHT); }}
                        className={`flex flex-col items-center py-1 px-2.5 rounded-xl transition-all relative cursor-pointer ${
                            activeTab === 'soulsync' ? 'text-[#881337] bg-amber-100/70 font-black' : 'text-amber-600 hover:text-amber-700'
                        }`}
                    >
                        <div className="relative">
                            <Sparkles className="w-5 h-5 text-amber-500 animate-pulse" />
                            <span className="absolute -top-1 -right-1 w-2 h-2 bg-amber-400 rounded-full" />
                        </div>
                        <span className="text-[9px] font-bold mt-0.5 tracking-tight text-amber-900">SoulSync</span>
                    </button>
                )}
                <button
                    onClick={() => { setActiveTab('requests'); triggerHaptic(HapticPatterns.LIGHT); }}
                    className={`flex flex-col items-center py-1 px-3 rounded-xl transition-all relative cursor-pointer ${
                        activeTab === 'requests' ? 'text-[#881337] bg-rose-50/80 font-black' : 'text-gray-400 hover:text-gray-600'
                    }`}
                >
                    <div className="relative">
                        <Heart className="w-5 h-5" />
                        {allRequests.filter(r => r.to === user?.uid && r.status?.includes('pending')).length > 0 && (
                            <span className="absolute -top-1 -right-2 bg-[#881337] text-white text-[8px] font-black w-4 h-4 rounded-full flex items-center justify-center border-2 border-white shadow-xs">
                                {allRequests.filter(r => r.to === user?.uid && r.status?.includes('pending')).length}
                            </span>
                        )}
                    </div>
                    <span className="text-[9px] font-bold mt-0.5 tracking-tight">Requests</span>
                </button>
                <button
                    onClick={() => { setActiveTab('messages'); triggerHaptic(HapticPatterns.LIGHT); }}
                    className={`flex flex-col items-center py-1 px-3 rounded-xl transition-all relative cursor-pointer ${
                        activeTab === 'messages' ? 'text-[#881337] bg-rose-50/80 font-black' : 'text-gray-400 hover:text-gray-600'
                    }`}
                >
                    <div className="relative">
                        <MessageCircle className="w-5 h-5" />
                        {awaitingReplyReq ? (
                            <span className="absolute -top-1 -right-1 w-3 h-3 bg-emerald-500 rounded-full border-2 border-white shadow-2xs animate-pulse" />
                        ) : allRequests.filter(r => r.status === 'accepted').length > 0 && (
                            <span className="absolute -top-0.5 -right-1 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-white shadow-2xs" />
                        )}
                    </div>
                    <span className="text-[9px] font-bold mt-0.5 tracking-tight">Chats</span>
                </button>
                <button
                    onClick={() => { setActiveTab('mybiodata'); triggerHaptic(HapticPatterns.LIGHT); }}
                    className={`flex flex-col items-center py-1 px-3 rounded-xl transition-all cursor-pointer ${
                        activeTab === 'mybiodata' ? 'text-[#881337] bg-rose-50/80 font-black' : 'text-gray-400 hover:text-gray-600'
                    }`}
                >
                    <User className="w-5 h-5" />
                    <span className="text-[9px] font-bold mt-0.5 tracking-tight">My Biodata</span>
                </button>
                <button
                    onClick={() => setShowAdminHelpChat(true)}
                    className="flex flex-col items-center py-1 px-3 rounded-xl transition-all text-gray-400 hover:text-[#881337] cursor-pointer"
                >
                    <div className="relative">
                        <HelpCircle className="w-5 h-5" />
                        <span className="absolute -top-1 -right-1 w-2 h-2 bg-emerald-500 rounded-full border border-white animate-pulse" />
                    </div>
                    <span className="text-[9px] font-bold mt-0.5 tracking-tight">Help</span>
                </button>
            </nav>

            {/* 🍔 Right Side Mobile Menu */}
            {showMobileMenu && (
                <div className="fixed inset-0 z-[100] md:hidden" onClick={() => setShowMobileMenu(false)}>
                    {/* Backdrop */}
                    <div className="absolute inset-0 bg-black/40 backdrop-blur-sm animate-in fade-in duration-300" />

                    {/* Slide-over Content */}
                    <div
                        className="absolute top-0 right-0 bottom-0 w-[280px] bg-white shadow-2xl animate-in slide-in-from-right duration-300 flex flex-col"
                        onClick={e => e.stopPropagation()}
                    >
                        {/* Menu Header (Personalized) */}
                        <div className="p-6 bg-[#881337] text-white flex items-center justify-between">
                            <div className="flex items-center gap-4">
                                <div className="w-12 h-12 rounded-full border-2 border-white/30 overflow-hidden bg-white/20 shadow-lg">
                                    {myProfile.libasImageUrl || myProfile.selfieImageUrl ? (
                                        <img src={myProfile.libasImageUrl || myProfile.selfieImageUrl} alt={myProfile.name} className="w-full h-full object-cover" />
                                    ) : (
                                        <div className="w-full h-full flex items-center justify-center font-black text-xl">
                                            {myProfile.name?.[0]}
                                        </div>
                                    )}
                                </div>
                                <div className="flex flex-col">
                                    <p className="font-serif font-black text-lg leading-tight truncate w-[160px]">{myProfile.name}</p>
                                    {myProfile.isItsVerified && (
                                        <p className="text-[10px] uppercase font-bold text-white/60 tracking-widest mt-0.5">ITS Card Verified</p>
                                    )}
                                </div>
                            </div>
                            <button onClick={() => setShowMobileMenu(false)} className="p-2 hover:bg-white/10 rounded-full transition-colors text-white">
                                <X className="w-6 h-6" />
                            </button>
                        </div>

                        {/* Menu Links */}
                        <div className="flex-1 overflow-y-auto p-4 space-y-2">
                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest pl-2 mb-2 mt-2">Account</p>
                            <button
                                onClick={() => { setActiveTab('mybiodata'); setShowMobileMenu(false); }}
                                className={`w-full flex items-center gap-4 p-4 rounded-2xl transition-all ${activeTab === 'mybiodata' ? 'bg-rose-50 text-[#881337] font-black' : 'text-gray-600 hover:bg-gray-50'}`}
                            >
                                <User className="w-5 h-5" /> My Biodata
                            </button>
                            <button
                                onClick={() => { router.push('/candidate-registration'); setShowMobileMenu(false); }}
                                className="w-full flex items-center gap-4 p-4 rounded-2xl text-gray-600 hover:bg-gray-50 transition-all"
                            >
                                <RefreshCw className="w-5 h-5" /> Update Profile
                            </button>

                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest pl-2 mb-2 mt-6">Discovery</p>
                            <button
                                onClick={() => { setActiveTab('discovery'); setShowMobileMenu(false); }}
                                className={`w-full flex items-center gap-4 p-4 rounded-2xl transition-all ${activeTab === 'discovery' ? 'bg-rose-50 text-[#881337] font-black' : 'text-gray-600 hover:bg-gray-50'}`}
                            >
                                <Search className="w-5 h-5" /> Search Profiles
                            </button>

                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest pl-2 mb-2 mt-6">Support & Khidmat</p>
                            <button
                                onClick={() => { setShowAdminHelpChat(true); setShowMobileMenu(false); }}
                                className="w-full flex items-center gap-4 p-4 rounded-2xl text-rose-700 font-bold bg-rose-50/30 hover:bg-rose-50 transition-all"
                            >
                                <HelpCircle className="w-5 h-5" /> Admin Help
                            </button>
                            <button
                                onClick={() => {
                                    window.dispatchEvent(new CustomEvent('open-coffee-modal'));
                                    setShowMobileMenu(false);
                                }}
                                className="w-full flex items-center gap-4 p-4 rounded-2xl text-amber-900 font-bold bg-amber-50 hover:bg-amber-100 transition-all border border-amber-200 mt-2"
                            >
                                <Zap className="w-5 h-5 text-amber-600 fill-amber-500" /> ⚡ Fuel Platform Tech
                            </button>

                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest pl-2 mb-2 mt-6">Mobile App</p>
                            <button
                                onClick={() => { router.push('/download'); setShowMobileMenu(false); }}
                                className="w-full flex items-center gap-4 p-4 rounded-2xl text-emerald-800 font-bold bg-emerald-50 hover:bg-emerald-100 transition-all border border-emerald-200"
                            >
                                <Smartphone className="w-5 h-5 text-emerald-600" /> Download Mobile App
                            </button>
                        </div>

                        {/* Menu Footer */}
                        <div className="p-6 border-t border-gray-100 bg-gray-50">
                            <button
                                onClick={() => { logout(); setShowMobileMenu(false); }}
                                className="w-full flex items-center justify-center gap-2 py-4 bg-white border border-rose-100 text-[#881337] rounded-2xl font-black text-sm uppercase tracking-widest shadow-sm active:scale-95 transition-all"
                            >
                                <LogOut className="w-4 h-4" /> Sign Out
                            </button>
                            {isImpersonating && (
                                <button
                                    onClick={() => { stopImpersonating(); setShowMobileMenu(false); }}
                                    className="w-full flex items-center justify-center gap-2 py-4 bg-amber-50 border border-amber-200 text-amber-800 rounded-2xl font-black text-sm uppercase tracking-widest shadow-sm active:scale-95 transition-all mt-3"
                                >
                                    <ShieldAlert className="w-4 h-4" /> Stop Impersonating
                                </button>
                            )}
                            <p className="text-center text-[9px] text-gray-400 mt-4 leading-relaxed">
                                Version 2.1.0 (ITS Card Verified)<br />
                                © 2026 53DBohraRishta Online
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {/* Premium Modal — hidden as premium payments are not active yet */}

            {/* My Profile Preview Modal */}
            {
                showMyProfileModal && myProfile && (() => {
                    const photos = [
                        myProfile.libasImageUrl,
                        myProfile.extraImageUrl,
                        (myProfile.isPhotoVerified || myProfile.selfieStatus === 'verified' ? myProfile.selfieImageUrl : null)
                    ].filter(Boolean) as string[];
                    const age = myProfile.dob ? Math.floor((Date.now() - new Date(myProfile.dob).getTime()) / 31557600000) : null;
                    const isFemale = myProfile.gender === 'female';
                    // Show how others see it: Blurred surname for females
                    const firstName = myProfile.name?.split(' ')[0] || 'Member';
                    const displayName = isFemale ? `${firstName} ●●●●` : myProfile.name;

                    return (
                        <div className="fixed inset-0 z-[100] flex items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-md" onClick={() => setShowMyProfileModal(false)}>
                            <div className="relative bg-[#F9FAFB] w-full max-w-lg h-full sm:h-auto sm:max-h-[85vh] sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl animate-in fade-in zoom-in duration-300" onClick={e => e.stopPropagation()}>

                                {/* Header Overlay (Mobile Only) */}
                                <div className="absolute top-4 left-4 right-4 z-50 flex justify-between items-center pointer-events-none">
                                    <div className="bg-white/90 backdrop-blur px-3 py-1.5 rounded-full shadow-lg border border-white/20">
                                        <p className="text-[10px] font-black text-[#881337] uppercase tracking-widest">Public Preview</p>
                                    </div>
                                    <button onClick={() => setShowMyProfileModal(false)} className="w-10 h-10 rounded-full bg-white/90 backdrop-blur shadow-lg flex items-center justify-center text-gray-900 pointer-events-auto active:scale-95 transition-all border border-white/20">
                                        <X className="w-5 h-5" />
                                    </button>
                                </div>

                                {/* Content Area */}
                                <div className="flex-1 overflow-y-auto no-scrollbar pb-24">
                                    {/* 1. PHOTO SECTION */}
                                    <div
                                        className="relative h-96 bg-gray-200 cursor-zoom-in group/photo"
                                        onClick={() => setShowPreviewLightbox(true)}
                                    >
                                        {photos[activePreviewPhotoIdx] ? (
                                            <div className="relative w-full h-full overflow-hidden">
                                                {/* Stacked Effect for Multiple Photos */}
                                                {photos.length > 1 && (
                                                    <div className="absolute top-2 right-2 w-full h-full border-4 border-white/20 rounded-3xl translate-x-2 translate-y-2 -z-10 bg-gray-300/50" />
                                                )}

                                                <img
                                                    src={photos[activePreviewPhotoIdx]}
                                                    alt="Profile"
                                                    className={`w-full h-full object-cover transition-all duration-700 group-hover/photo:scale-105 ${isFemale && myProfile.isBlurSecurityEnabled !== false ? 'blur-[5px] scale-110' : ''}`}
                                                />

                                                {/* Expand Hint */}
                                                <div className="absolute inset-0 flex items-center justify-center bg-black/20 opacity-0 group-hover/photo:opacity-100 transition-opacity">
                                                    <div className="bg-white/20 backdrop-blur-md px-4 py-2 rounded-full border border-white/30 flex items-center gap-2">
                                                        <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                                                        <span className="text-white text-xs font-bold uppercase tracking-widest">Click to Expand</span>
                                                    </div>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="w-full h-full flex items-center justify-center bg-gray-100 text-6xl text-gray-300">👤</div>
                                        )}
                                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent pointer-events-none" />

                                        {/* Name Overlay */}
                                        <div className="absolute bottom-6 left-6 right-6">
                                            <h2 className="text-white text-3xl font-black font-serif drop-shadow-lg">
                                                {displayName}{age && `, ${age}`}
                                            </h2>
                                            <div className="bg-[#D4AF37] px-3 py-1 rounded-lg inline-block mt-2 shadow-sm">
                                                <p className="text-white text-[10px] font-black uppercase tracking-widest">
                                                    {myProfile.jamaat || myProfile.city || 'ITS Verified Profile'}
                                                </p>
                                            </div>
                                        </div>

                                        {/* Multi-Photo Indicator */}
                                        {photos.length > 1 && (
                                            <div className="absolute top-4 right-4 bg-black/60 backdrop-blur-md text-white text-[10px] font-black px-3 py-1.5 rounded-full flex items-center gap-2 border border-white/20 shadow-xl z-50">
                                                <Layers className="w-3.5 h-3.5 text-[#D4AF37]" />
                                                <span>{photos.length} PHOTOS</span>
                                            </div>
                                        )}

                                        {/* Mobile Friendly Navigation Overlays */}
                                        {photos.length > 1 && (
                                            <>
                                                <div
                                                    onClick={(e) => { e.stopPropagation(); setActivePreviewPhotoIdx((activePreviewPhotoIdx - 1 + photos.length) % photos.length); }}
                                                    className="absolute left-0 top-0 bottom-0 w-1/2 z-40 cursor-pointer flex items-center justify-start pl-4 group"
                                                >
                                                    <div className="bg-black/20 backdrop-blur-sm p-1.5 rounded-full text-white md:group-hover:opacity-100 transition-opacity">
                                                        <ChevronLeft className="w-5 h-5" />
                                                    </div>
                                                </div>
                                                <div
                                                    onClick={(e) => { e.stopPropagation(); setActivePreviewPhotoIdx((activePreviewPhotoIdx + 1) % photos.length); }}
                                                    className="absolute right-0 top-0 bottom-0 w-1/4 z-40 cursor-pointer flex items-center justify-end pr-2 group"
                                                >
                                                    <div className="bg-black/20 backdrop-blur-sm p-1.5 rounded-full text-white md:group-hover:opacity-100 transition-opacity">
                                                        <ChevronRight className="w-5 h-5" />
                                                    </div>
                                                </div>
                                            </>
                                        )}

                                        {/* Gallery dots - Mobile Optimized */}
                                        {photos.length > 1 && (
                                            <div className="absolute bottom-12 left-0 right-0 flex justify-center gap-1 z-40">
                                                {photos.map((_, idx) => (
                                                    <div key={idx}
                                                        className={`h-1 rounded-full transition-all duration-300 ${activePreviewPhotoIdx === idx ? 'bg-[#D4AF37] w-6' : 'bg-white/30 w-2'}`} />
                                                ))}
                                            </div>
                                        )}

                                        {/* Verified Badge */}
                                        {myProfile.isItsVerified && (
                                            <div className="absolute top-4 left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-gradient-to-r from-[#D4AF37] to-[#B38F00] text-white text-[10px] font-black px-4 py-1.5 rounded-full shadow-lg border border-white/40">
                                                <ShieldCheck className="w-3.5 h-3.5" /> ITS VERIFIED
                                            </div>
                                        )}
                                        {myProfile.videoStatus === 'verified' && (
                                            <div className={`absolute left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-[10px] font-black px-4 py-1.5 rounded-full shadow-lg border border-white/40 ${myProfile.isItsVerified ? 'top-12' : 'top-4'}`}>
                                                <Video className="w-3.5 h-3.5" /> VIDEO VERIFIED
                                            </div>
                                        )}
                                    </div>

                                    {/* 2. BODY CONTENT */}
                                    <div className="px-6 py-6 space-y-6">
                                        {/* Bio */}
                                        {myProfile.bio && (
                                            <div className="bg-rose-50/50 border-l-4 border-[#881337] p-4 rounded-r-2xl">
                                                <p className="text-sm text-[#881337] font-serif italic leading-relaxed">
                                                    &quot;{myProfile.bio}&quot;
                                                </p>
                                            </div>
                                        )}

                                        {/* Highlights */}
                                        <div className="flex flex-wrap gap-2">
                                            {myProfile.bio?.toLowerCase().includes('hafiz') && (
                                                <div className="bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-full border border-emerald-100 flex items-center gap-2">
                                                    <div className="w-4 h-4 bg-emerald-500 rounded-full flex items-center justify-center text-[8px] text-white">✨</div>
                                                    <span className="text-[10px] font-black uppercase tracking-widest">Hafiz</span>
                                                </div>
                                            )}
                                            {(myProfile.city?.toLowerCase().includes('mumbai')) && (
                                                <div className="bg-blue-50 text-blue-700 px-3 py-1.5 rounded-full border border-blue-100 flex items-center gap-2">
                                                    <div className="w-4 h-4 bg-blue-500 rounded-full flex items-center justify-center text-[8px] text-white">📍</div>
                                                    <span className="text-[10px] font-black uppercase tracking-widest">Mumbai Location</span>
                                                </div>
                                            )}
                                        </div>

                                        {/* info grid — matching DiscoveryCard branded box */}
                                        <div className="bg-gradient-to-br from-rose-50/50 via-white to-amber-50/40 rounded-2xl p-4 border border-rose-200/70 shadow-sm mb-4">
                                            <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
                                            {[
                                                { label: 'Education', value: myProfile.completedUpto || myProfile.education || myProfile.educationDetails },
                                                { label: 'Profession', value: myProfile.professionType },
                                                { label: 'Marital', value: myProfile.maritalStatus || 'Single' },
                                                { label: 'Height', value: myProfile.heightFeet ? `${myProfile.heightFeet}'${myProfile.heightInch || '0'}"` : null },
                                                { label: 'City', value: myProfile.city || myProfile.location || myProfile.hizratLocation },
                                                { label: 'DOB', value: myProfile.dob },
                                            ].filter(d => d.value).map(d => (
                                                <div key={d.label} className="min-w-0">
                                                    <p className="text-[9px] font-black text-[#881337]/70 uppercase tracking-wider leading-none">{d.label}</p>
                                                    <p className="text-xs font-bold text-gray-800 break-words leading-snug mt-0.5">{d.value}</p>
                                                </div>
                                            ))}
                                            </div>
                                        </div>

                                        {/* Family Info */}
                                        {(myProfile.fatherName || myProfile.motherName || myProfile.siblings || myProfile.noOfChildren || myProfile.citizenOf || myProfile.ancestralWatan) && (
                                            <div className="bg-rose-50/50 rounded-2xl p-4 border border-rose-100/50 space-y-3 mb-4">
                                                <div>
                                                    <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">Parents</p>
                                                    <p className="text-xs font-semibold text-gray-600">
                                                        Father: <span className="text-[#881337] font-bold">{myProfile.fatherName || 'N/A'}</span>
                                                        {' '}&nbsp;|&nbsp;{' '}
                                                        Mother: <span className="text-[#881337] font-bold">{myProfile.motherName || 'N/A'}</span>
                                                    </p>
                                                </div>
                                                {(myProfile.siblings || myProfile.noOfChildren) && (
                                                    <div className="grid grid-cols-2 gap-2 border-t border-rose-100/30 pt-3">
                                                        <div>
                                                            <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Siblings</p>
                                                            <p className="text-xs font-bold text-gray-800">{myProfile.siblings || '0'}</p>
                                                        </div>
                                                        <div>
                                                            <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Children</p>
                                                            <p className="text-xs font-bold text-gray-800">{myProfile.noOfChildren || '0'}</p>
                                                        </div>
                                                    </div>
                                                )}
                                                {myProfile.citizenOf && (
                                                    <div className="border-t border-rose-100/30 pt-3">
                                                        <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Citizen Of</p>
                                                        <p className="text-xs font-bold text-gray-800">{myProfile.citizenOf}</p>
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {/* Education Deep Dive */}
                                        {(myProfile.educationDetails || myProfile.hifzStatus) && (
                                            <div className="bg-blue-50/50 rounded-2xl p-4 border border-blue-100/50 mb-4">
                                                <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-2">Education & Deeni Taleem</p>
                                                <p className="text-xs text-gray-800 font-bold mb-1">{myProfile.completedUpto || myProfile.education}</p>
                                                {myProfile.educationDetails && <p className="text-xs text-gray-600 leading-relaxed italic">&quot;{myProfile.educationDetails}&quot;</p>}
                                                {myProfile.hifzStatus && (
                                                    <div className="mt-2 inline-block bg-emerald-100 text-emerald-700 px-2 py-1 rounded-lg text-[10px] font-bold">
                                                        Hifz: {myProfile.hifzStatus}
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {/* Occupation Deep Dive */}
                                        {(myProfile.employmentDetails || myProfile.serviceType) && (
                                            <div className="bg-indigo-50/50 rounded-2xl p-4 border border-indigo-100/50 mb-4">
                                                <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-2">Occupation Details</p>
                                                <p className="text-xs text-gray-800 font-bold mb-1">{myProfile.serviceType || myProfile.professionType}</p>
                                                {myProfile.employmentDetails && <p className="text-xs text-gray-600 leading-relaxed italic">&quot;{myProfile.employmentDetails}&quot;</p>}
                                            </div>
                                        )}

                                        {/* Hobbies */}
                                        {myProfile.hobbies && (
                                            <div className="bg-gray-50 rounded-2xl p-4 border border-gray-100 mb-4">
                                                <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">Hobbies & Interests</p>
                                                <p className="text-xs text-gray-700 font-medium">{myProfile.hobbies}</p>
                                            </div>
                                        )}

                                        {/* Partner Qualities */}
                                        {myProfile.partnerQualities && (
                                            <div className="bg-rose-50/30 rounded-2xl p-4 border border-rose-100/50 relative overflow-hidden mb-6">
                                                <Sparkles className="absolute -right-2 -top-2 w-16 h-16 text-rose-100/50 rotate-12" />
                                                <p className="text-[9px] font-black text-[#881337] uppercase tracking-widest mb-2">Partner Preferences</p>
                                                <p className="text-xs text-rose-900 italic font-medium leading-relaxed relative z-10">&quot;{myProfile.partnerQualities}&quot;</p>
                                            </div>
                                        )}

                                        {/* Security Notice */}
                                        <div className="bg-amber-50 rounded-2xl p-4 border border-amber-100 flex gap-4">
                                            <div className="w-10 h-10 bg-amber-100 rounded-full flex items-center justify-center shrink-0">
                                                <Lock className="w-5 h-5 text-amber-600" />
                                            </div>
                                            <div>
                                                <p className="text-[11px] font-black text-amber-800 uppercase tracking-widest">Privacy Protection Active</p>
                                                <p className="text-[10px] text-amber-700 mt-0.5 leading-relaxed">
                                                    Your **mobile number** and **email address** are hidden. They are only shared automatically when you accept a request.
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Bottom Close CTA */}
                                <div className="absolute bottom-0 left-0 right-0 p-4 bg-white/80 backdrop-blur border-t border-gray-100 sm:rounded-b-3xl">
                                    <button
                                        onClick={() => setShowMyProfileModal(false)}
                                        className="w-full bg-[#881337] text-white py-4 rounded-2xl font-black shadow-lg shadow-rose-900/20 active:scale-95 transition-all text-sm uppercase tracking-widest flex items-center justify-center gap-2"
                                    >
                                        <X className="w-5 h-5" /> Close Public Preview
                                    </button>
                                </div>
                            </div>
                        </div>
                    );
                })()
            }

            {/* Preview Lightbox (Full View) */}
            {
                showPreviewLightbox && myProfile && (() => {
                    const photos = [myProfile.libasImageUrl, myProfile.extraImageUrl].filter(Boolean) as string[];
                    return (
                        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/95 backdrop-blur-xl p-4" onClick={() => setShowPreviewLightbox(false)}>
                            <button
                                className="absolute top-6 right-6 z-[210] w-12 h-12 bg-white rounded-full flex items-center justify-center text-[#881337] shadow-2xl hover:scale-110 transition-all active:scale-95"
                                onClick={(e) => { e.stopPropagation(); setShowPreviewLightbox(false); }}
                            >
                                <X className="w-6 h-6" />
                            </button>
                            <div className="relative max-w-4xl max-h-[90vh] w-full h-full flex items-center justify-center" onClick={e => e.stopPropagation()}>
                                <img src={photos[activePreviewPhotoIdx]} alt="Full View" className="max-w-full max-h-full object-contain shadow-2xl rounded-2xl border border-white/10" />

                                {photos.length > 1 && (
                                    <>
                                        <button onClick={(e) => { e.stopPropagation(); setActivePreviewPhotoIdx(prev => (prev - 1 + photos.length) % photos.length); }} className="absolute left-2 md:-left-20 p-5 bg-white/10 hover:bg-white/20 rounded-full text-white backdrop-blur-md transition-all border border-white/5 shadow-xl">
                                            <ChevronLeft className="w-10 h-10" />
                                        </button>
                                        <button onClick={(e) => { e.stopPropagation(); setActivePreviewPhotoIdx(prev => (prev + 1) % photos.length); }} className="absolute right-2 md:-right-20 p-5 bg-white/10 hover:bg-white/20 rounded-full text-white backdrop-blur-md transition-all border border-white/5 shadow-xl">
                                            <ChevronRight className="w-10 h-10" />
                                        </button>
                                    </>
                                )}
                                <div className="absolute -bottom-12 left-0 right-0 text-center">
                                    <p className="text-white/60 text-[10px] font-black uppercase tracking-[0.3em] bg-white/5 inline-block px-4 py-2 rounded-full border border-white/10">
                                        Photo {activePreviewPhotoIdx + 1} of {photos.length}
                                    </p>
                                </div>
                            </div>
                        </div>
                    );
                })()
            }

            {/* Accept Request Modal */}
            {
                acceptingRequest && (
                    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }}>
                        <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl">
                            <h3 className="text-2xl font-bold font-serif text-[#881337] mb-2">Accept Interest Request</h3>
                            <p className="text-sm text-gray-600 mb-6">Accepting from <span className="font-bold">{acceptingRequest.otherUserName}</span>. Confirm contact details to share.</p>
                            <div className="space-y-4 mb-6">
                                {acceptError && <div className="p-3 bg-red-50 text-red-600 text-sm font-bold rounded-xl border border-red-100">{acceptError}</div>}
                                <div><label className="block text-sm font-bold text-gray-700 mb-1">Mobile Number *</label><input type="number" value={acceptMobile} onInput={(e) => { if (e.currentTarget.value.length > 14) e.currentTarget.value = e.currentTarget.value.slice(0, 14); }} onChange={e => { setAcceptMobile(e.target.value); setAcceptError(''); }} className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-[#881337]" placeholder="e.g. 919876543210" /></div>
                                <div><label className="block text-sm font-bold text-gray-700 mb-1">Email Address *</label><input type="email" value={acceptEmail} onChange={e => { setAcceptEmail(e.target.value); setAcceptError(''); }} className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-[#881337]" placeholder="e.g. you@example.com" /></div>
                                <div className="flex gap-2 bg-red-50 p-3 rounded-lg border border-red-100">
                                    <Info className="w-4 h-4 text-[#881337] shrink-0 mt-0.5" /><p className="text-xs text-[#881337] font-medium">These details will be shared mutually upon acceptance.</p>
                                </div>
                            </div>
                            <div className="flex gap-4">
                                <button onClick={() => setAcceptingRequest(null)} className="flex-1 py-3 text-gray-500 font-bold hover:bg-gray-100 rounded-xl">Cancel</button>
                                <button onClick={confirmAcceptRequest} className="flex-1 py-3 bg-[#D4AF37] text-white font-bold rounded-xl hover:bg-[#c29e2f] shadow-md">Confirm &amp; Accept</button>
                            </div>
                        </div>
                    </div>
                )
            }

            {/* 🛡️ Selfie Verification Modal */}
            {showSelfieModal && (
                <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-300">
                    <div className="bg-white rounded-[2.5rem] max-w-sm w-full p-8 shadow-2xl animate-in zoom-in-95 duration-300 border-t-8 border-blue-600">
                        <div className="flex items-center justify-between mb-2">
                            <h3 className="text-2xl font-black text-gray-900 font-serif">Trust Badge</h3>
                            <button onClick={() => setShowSelfieModal(false)} className="p-2 hover:bg-gray-50 rounded-full">
                                <X className="w-5 h-5 text-gray-400" />
                            </button>
                        </div>
                        <p className="text-[10px] font-black text-blue-600 uppercase tracking-widest mb-6">Selfie Verification</p>

                        <div className="bg-blue-50/50 p-5 rounded-3xl border border-blue-100 flex flex-col items-center text-center mb-8">
                            <div className="w-16 h-16 bg-blue-100 rounded-2xl flex items-center justify-center mb-4 text-blue-600">
                                <Camera size={32} />
                            </div>
                            <h4 className="font-black text-sm text-gray-900 mb-2">Upload a Live Selfie</h4>
                            <p className="text-xs text-gray-500 mb-6 italic">Ensure your face is clearly visible. This will be compared with your Libas profile photo for verification. Private & secure.</p>

                            <input
                                type="file"
                                ref={selfieInputRef}
                                className="hidden"
                                accept="image/*"
                                capture="user"
                                onChange={handleSelfieFileChange}
                            />

                            {selfieImageUrl ? (
                                <div className="space-y-4 w-full">
                                    <img src={selfieImageUrl} alt="Selfie preview" className="w-full h-40 object-cover rounded-2xl border border-blue-100" />
                                    <button
                                        onClick={handleSelfieUpload}
                                        disabled={uploadingSelfie}
                                        className="w-full py-4 bg-blue-600 text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg shadow-blue-200 active:scale-95 transition-all disabled:opacity-50"
                                    >
                                        {uploadingSelfie ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : "Submit for Approval"}
                                    </button>
                                    <button onClick={() => { setSelfieImageUrl(null); selfieInputRef.current?.click(); }} className="w-full py-2 text-gray-400 font-black text-[10px] uppercase tracking-widest">
                                        Retake
                                    </button>
                                </div>
                            ) : (
                                <button
                                    onClick={() => selfieInputRef.current?.click()}
                                    className="w-full py-4 bg-white text-blue-600 rounded-2xl border-2 border-blue-200 border-dashed font-black text-xs uppercase tracking-widest hover:bg-blue-50 transition-all active:scale-95"
                                >
                                    Open Camera
                                </button>
                            )}
                        </div>

                        <button
                            onClick={() => setShowSelfieModal(false)}
                            className="w-full py-3 text-gray-400 font-black text-[10px] uppercase tracking-widest"
                        >
                            I'll do this later
                        </button>
                    </div>
                </div>
            )}
            {/* Mobile Verification Modal */}
            {showMobileVerifyModal && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
                    <div className="bg-white rounded-[2.5rem] w-full max-w-sm overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300">
                        <div className="bg-[#881337] p-6 text-white text-center relative">
                            <button onClick={() => setShowMobileVerifyModal(false)} className="absolute top-4 right-4 text-white/60 hover:text-white"><X className="w-5 h-5" /></button>
                            <div className="w-16 h-16 bg-white/10 rounded-full flex items-center justify-center mx-auto mb-3">
                                <Smartphone className="w-8 h-8 text-[#D4AF37]" />
                            </div>
                            <h3 className="text-xl font-bold font-serif">Verify Mobile Number</h3>
                            <p className="text-white/70 text-[10px] uppercase font-bold tracking-[0.2em] mt-1">Security Verification</p>
                        </div>
                        <div className="p-8">
                            {!mobileVerifyOtpSent ? (
                                <div className="space-y-6">
                                    <div>
                                        <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">My Mobile Number</label>
                                        <input
                                            type="number"
                                            value={newMobileVerifyInput}
                                            onInput={(e) => { if (e.currentTarget.value.length > 14) e.currentTarget.value = e.currentTarget.value.slice(0, 14); }}
                                            onChange={(e) => setNewMobileVerifyInput(e.target.value)}
                                            placeholder="919876543210"
                                            className="w-full bg-gray-50 border border-gray-100 rounded-2xl px-5 py-4 text-sm font-bold focus:ring-2 focus:ring-[#881337] outline-none transition-all"
                                        />
                                    </div>
                                    <p className="text-[11px] text-gray-500 text-center leading-relaxed">
                                        To verify your identity, we'll send a 6-digit code to your registered email: <br />
                                        <span className="text-[#881337] font-bold">{user?.email}</span>
                                    </p>
                                    <button
                                        onClick={handleSendMobileVerify}
                                        disabled={mobileVerifyLoading}
                                        className="w-full bg-[#881337] text-white py-4 rounded-2xl font-black text-sm shadow-xl hover:shadow-2xl active:scale-95 transition-all flex items-center justify-center gap-3 disabled:opacity-50"
                                    >
                                        {mobileVerifyLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-4 h-4" />}
                                        Send Code to Email
                                    </button>
                                </div>
                            ) : (
                                <div className="space-y-6">
                                    <div className="bg-emerald-50 text-emerald-700 p-4 rounded-2xl border border-emerald-100 text-[11px] font-medium leading-relaxed">
                                        ✅ Code sent! Please check your inbox (and spam folder) for the 6-digit verification code.
                                    </div>
                                    <div>
                                        <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">Enter 6-Digit Code</label>
                                        <input
                                            type="text"
                                            maxLength={6}
                                            value={mobileVerifyOtpCode}
                                            onChange={(e) => setMobileVerifyOtpCode(e.target.value.replace(/\D/g, ''))}
                                            className="w-full bg-gray-50 border border-gray-100 rounded-2xl px-5 py-4 text-center text-2xl font-black tracking-[0.5em] focus:ring-2 focus:ring-[#881337] outline-none transition-all"
                                            autoFocus
                                        />
                                    </div>
                                    <button
                                        onClick={handleVerifyMobileVerify}
                                        disabled={mobileVerifyLoading}
                                        className="w-full bg-[#881337] text-white py-4 rounded-2xl font-black text-sm shadow-xl hover:shadow-2xl active:scale-95 transition-all flex items-center justify-center gap-3 disabled:opacity-50"
                                    >
                                        {mobileVerifyLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle className="w-5 h-5 text-[#D4AF37]" />}
                                        Verify & Activate
                                    </button>
                                    <button
                                        onClick={() => setMobileVerifyOtpSent(false)}
                                        className="w-full text-[10px] font-black uppercase text-gray-400 hover:text-[#881337] transition-colors"
                                    >
                                        Change Mobile Number
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* 🛑 self delete account confirmation modal */}
            {showDeleteConfirmModal && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[160] flex items-center justify-center p-4 animate-in fade-in duration-300">
                    <div className="bg-white rounded-[2.5rem] w-full max-w-sm overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300 border-t-8 border-red-600">
                        <div className="bg-red-50 p-6 text-center relative border-b border-red-100">
                            <button 
                                onClick={() => {
                                    setShowDeleteConfirmModal(false);
                                    setDeleteConfirmText('');
                                }} 
                                className="absolute top-4 right-4 text-gray-400 hover:text-red-600 transition-colors"
                            >
                                <X className="w-5 h-5" />
                            </button>
                            <div className="w-16 h-16 bg-red-100/50 rounded-full flex items-center justify-center mx-auto mb-3 text-red-600 animate-bounce">
                                <ShieldAlert className="w-8 h-8" />
                            </div>
                            <h3 className="text-xl font-black font-serif text-red-700">Delete Account?</h3>
                            <p className="text-red-600 text-[10px] uppercase font-black tracking-[0.2em] mt-1">Irreversible Action</p>
                        </div>
                        <div className="p-8">
                            <div className="space-y-6">
                                <p className="text-[11px] text-gray-500 text-center leading-relaxed font-bold">
                                    {t("This will IMMEDIATELY and PERMANENTLY delete your profile, verified status, matchmaking requests, and chat logs. This data cannot be recovered. If you prefer to temporarily pause your search, please choose Deactivate Profile instead.")}
                                </p>

                                <div className="space-y-1.5 text-left bg-red-50/10 p-4 rounded-2xl border border-red-100/20">
                                    <label className="block text-[9px] font-black text-red-600 uppercase tracking-widest">
                                        {t("Why are you deleting? *")}
                                    </label>
                                    <select
                                        value={deleteReason.startsWith('Other: ') ? 'Other' : deleteReason}
                                        onChange={(e) => {
                                            const val = e.target.value;
                                            if (val === 'Other') {
                                                setDeleteReason('Other: ');
                                            } else {
                                                setDeleteReason(val);
                                            }
                                        }}
                                        className="w-full bg-white border border-red-100 rounded-xl px-3 py-2.5 text-xs font-black focus:ring-2 focus:ring-red-500 outline-none transition-all"
                                        required
                                    >
                                        <option value="">{t("-- Select a reason --")}</option>
                                        <option value="Found match on platform">Alhamdulillah, I found my partner here!</option>
                                        <option value="Found match elsewhere">Alhamdulillah, I found my partner elsewhere.</option>
                                        <option value="Taking a break">I am taking a break from matchmaking.</option>
                                        <option value="Technical issues">I experienced technical difficulties.</option>
                                        <option value="Other">Other reason...</option>
                                    </select>

                                    {deleteReason.startsWith('Other:') && (
                                        <textarea
                                            placeholder={t("Please share your reason politely...")}
                                            value={deleteReason.replace('Other: ', '')}
                                            onChange={(e) => setDeleteReason('Other: ' + e.target.value)}
                                            className="w-full mt-2 bg-white border border-red-100 rounded-xl px-3 py-2 text-xs font-black focus:ring-2 focus:ring-red-500 outline-none transition-all h-16 placeholder:text-gray-300"
                                            required
                                        />
                                    )}
                                </div>
                                
                                <div className="bg-red-50/20 p-4 rounded-2xl border border-red-100/30">
                                    <label className="block text-[9px] font-black text-red-600 uppercase tracking-widest mb-2 text-center">
                                        {t("Type DELETE MY ACCOUNT to confirm")}
                                    </label>
                                    <input
                                        type="text"
                                        value={deleteConfirmText}
                                        onChange={(e) => setDeleteConfirmText(e.target.value)}
                                        placeholder={t("Type here...")}
                                        className="w-full bg-white border border-red-100 rounded-xl px-4 py-3 text-center text-xs font-black focus:ring-2 focus:ring-red-500 outline-none transition-all placeholder:text-gray-300"
                                        autoFocus
                                    />
                                </div>

                                <div className="flex gap-3">
                                    <button
                                        onClick={() => {
                                            setShowDeleteConfirmModal(false);
                                            setDeleteConfirmText('');
                                            setDeleteReason('');
                                        }}
                                        className="flex-1 py-3.5 bg-gray-50 text-gray-500 rounded-xl text-[10px] font-black uppercase tracking-wider hover:bg-gray-100 border border-gray-200 transition-all active:scale-95"
                                    >
                                        {t("Cancel")}
                                    </button>
                                    <button
                                        onClick={handleDeleteAccountSelf}
                                        disabled={isDeletingAccount || deleteConfirmText !== 'DELETE MY ACCOUNT' || !deleteReason.trim() || deleteReason === 'Other: '}
                                        className="flex-1 py-3.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-[10px] font-black uppercase tracking-wider shadow-lg shadow-red-200 disabled:opacity-40 disabled:shadow-none transition-all active:scale-95 flex items-center justify-center gap-1.5"
                                    >
                                        {isDeletingAccount ? (
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                            <>
                                                <X className="w-3.5 h-3.5" /> {t("Delete")}
                                            </>
                                        )}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ⏸️ self deactivate account confirmation modal */}
            {showDeactivateModal && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[160] flex items-center justify-center p-4 animate-in fade-in duration-300">
                    <div className="bg-white rounded-[2.5rem] w-full max-w-sm overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300 border-t-8 border-amber-500">
                        <div className="bg-amber-50 p-6 text-center relative border-b border-amber-100">
                            <button 
                                onClick={() => {
                                    setShowDeactivateModal(false);
                                    setDeactivateReason('');
                                }} 
                                className="absolute top-4 right-4 text-gray-400 hover:text-amber-600 transition-colors"
                            >
                                <X className="w-5 h-5" />
                            </button>
                            <div className="w-16 h-16 bg-amber-100/50 rounded-full flex items-center justify-center mx-auto mb-3 text-amber-600 animate-bounce">
                                <ShieldAlert className="w-8 h-8" />
                            </div>
                            <h3 className="text-xl font-black font-serif text-amber-700">{t("Deactivate Profile?")}</h3>
                            <p className="text-amber-600 text-[10px] uppercase font-black tracking-[0.2em] mt-1">{t("Temporary Archive")}</p>
                        </div>
                        <div className="p-8">
                            <div className="space-y-6">
                                <div className="space-y-3 text-left">
                                    <div className="flex gap-2 items-start text-xs font-bold text-gray-600">
                                        <span>🫣</span>
                                        <p>{t("Your profile is hidden immediately from all discovery listings.")}</p>
                                    </div>
                                    <div className="flex gap-2 items-start text-xs font-bold text-gray-600">
                                        <span>💾</span>
                                        <p>{t("All matching history, bio, and chats are archived safely for 3 months.")}</p>
                                    </div>
                                    <div className="flex gap-2 items-start text-xs font-bold text-gray-600">
                                        <span>⚡</span>
                                        <p>{t("You can reactivate instantly within these 3 months by just logging in.")}</p>
                                    </div>
                                    <div className="flex gap-2 items-start text-[10px] font-black text-rose-600 border-t border-amber-100/50 pt-2.5">
                                        <span>⚠️</span>
                                        <p>{t("After 3 months, it will be automatically deleted permanently.")}</p>
                                    </div>
                                </div>

                                <div className="space-y-1.5 text-left bg-amber-50/10 p-4 rounded-2xl border border-amber-100/20">
                                    <label className="block text-[9px] font-black text-amber-700 uppercase tracking-widest">
                                        {t("Why are you deactivating? *")}
                                    </label>
                                    <select
                                        value={deactivateReason.startsWith('Other: ') ? 'Other' : deactivateReason}
                                        onChange={(e) => {
                                            const val = e.target.value;
                                            if (val === 'Other') {
                                                setDeactivateReason('Other: ');
                                            } else {
                                                setDeactivateReason(val);
                                            }
                                        }}
                                        className="w-full bg-white border border-amber-100 rounded-xl px-3 py-2.5 text-xs font-black focus:ring-2 focus:ring-amber-500 outline-none transition-all"
                                        required
                                    >
                                        <option value="">{t("-- Select a reason --")}</option>
                                        <option value="Taking a temporary break">I am taking a temporary break from matchmaking.</option>
                                        <option value="Busy with personal matters">I am busy with work/studies/personal matters.</option>
                                        <option value="Need privacy for a while">I need some profile privacy for a while.</option>
                                        <option value="Other">Other reason...</option>
                                    </select>

                                    {deactivateReason.startsWith('Other:') && (
                                        <textarea
                                            placeholder={t("Please share your reason politely...")}
                                            value={deactivateReason.replace('Other: ', '')}
                                            onChange={(e) => setDeactivateReason('Other: ' + e.target.value)}
                                            className="w-full mt-2 bg-white border border-amber-100 rounded-xl px-3 py-2 text-xs font-black focus:ring-2 focus:ring-amber-500 outline-none transition-all h-16 placeholder:text-gray-300"
                                            required
                                        />
                                    )}
                                </div>

                                <div className="flex gap-3">
                                    <button
                                        onClick={() => {
                                            setShowDeactivateModal(false);
                                            setDeactivateReason('');
                                        }}
                                        className="flex-1 py-3.5 bg-gray-50 text-gray-500 rounded-xl text-[10px] font-black uppercase tracking-wider hover:bg-gray-100 border border-gray-200 transition-all active:scale-95"
                                    >
                                        {t("Cancel")}
                                    </button>
                                    <button
                                        onClick={handleDeactivateAccountSelf}
                                        disabled={isDeactivating || !deactivateReason.trim() || deactivateReason === 'Other: '}
                                        className="flex-1 py-3.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-[10px] font-black uppercase tracking-wider shadow-lg shadow-amber-100 disabled:opacity-40 disabled:shadow-none transition-all active:scale-95 flex items-center justify-center gap-1.5"
                                    >
                                        {isDeactivating ? (
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                            <>
                                                ✓ {t("Confirm")}
                                            </>
                                        )}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* 💬 Admin Help Chat Modal */}
            {showAdminHelpChat && (
                <div className="fixed inset-0 z-[150] flex items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300">
                    <div className="bg-white w-full max-w-lg h-full sm:h-[600px] sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-300">
                        {/* Chat Header */}
                        <div className="p-6 bg-[#881337] text-white flex items-center justify-between shadow-lg">
                            <div className="flex items-center gap-4">
                                <div className="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center border border-white/20">
                                    <ShieldCheck className="w-7 h-7 text-[#D4AF37]" />
                                </div>
                                <div>
                                    <h3 className="font-serif font-black text-lg">Admin Support</h3>
                                    <div className="flex items-center gap-1.5">
                                        <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
                                        <p className="text-[10px] font-bold uppercase tracking-widest text-white/70">
                                            {adminLastSeen ? `Last seen ${adminLastSeen}` : 'Online Support'}
                                        </p>
                                    </div>
                                </div>
                            </div>
                            <button onClick={() => setShowAdminHelpChat(false)} className="p-2 hover:bg-white/10 rounded-full transition-colors">
                                <X className="w-6 h-6" />
                            </button>
                        </div>

                        {/* Messages Area */}
                        <div className="flex-1 overflow-y-auto p-6 bg-gray-50 flex flex-col gap-4">
                            {adminMsgThread.length === 0 ? (
                                <div className="flex-1 flex flex-col items-center justify-center opacity-40">
                                    <MessageSquare className="w-12 h-12 mb-3" />
                                    <p className="text-sm font-bold">Start a conversation with Admin</p>
                                </div>
                            ) : (
                                adminMsgThread.map((msg, i) => (
                                    <div key={msg.id || i} className={`max-w-[85%] flex flex-col ${msg.from === 'user' ? 'ml-auto items-end' : 'mr-auto items-start'}`}>
                                        <div className={`p-4 rounded-2xl text-sm shadow-sm ${msg.from === 'user' ? 'bg-[#881337] text-white rounded-br-none' : 'bg-white text-gray-800 rounded-bl-none border border-gray-100'}`}>
                                            {msg.text}
                                        </div>
                                        <span className="text-[9px] font-bold text-gray-400 mt-1 uppercase">
                                            {msg.createdAt?.toDate ? new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: 'numeric', hour12: true }).format(msg.createdAt.toDate()) : 'Sent'}
                                        </span>
                                    </div>
                                ))
                            )}
                        </div>

                        {/* Input Area */}
                        <div className="p-4 bg-white border-t border-gray-100 flex gap-3 items-center">
                            <input
                                type="text"
                                value={userMsgInput}
                                onChange={(e) => setUserMsgInput(e.target.value)}
                                placeholder="Type your message..."
                                className="flex-1 bg-gray-50 border border-gray-100 rounded-2xl px-5 py-3.5 text-sm focus:ring-2 focus:ring-[#881337] outline-none transition-all"
                                onKeyPress={(e) => e.key === 'Enter' && handleSendMessageToAdmin()}
                            />
                            <button
                                onClick={handleSendMessageToAdmin}
                                disabled={!userMsgInput.trim()}
                                className="w-12 h-12 bg-[#881337] text-white rounded-2xl flex items-center justify-center shadow-lg active:scale-90 transition-all disabled:opacity-50"
                            >
                                <Send className="w-5 h-5" />
                            </button>
                        </div>
                    </div>
                </div>
            )}


            {/* 🎯 Unified Compact Floating Action Column (53 + Coffee + WhatsApp) */}
            {!activeChat && (
            <>
            <div className="fixed bottom-24 right-4 z-[60] flex flex-col items-center gap-2">
                {/* 📄 Compact 53 Button (Verified only) */}
                {myProfile?.status === 'verified' && (
                    <button
                        onClick={handleSharePDFOnWhatsApp}
                        className="relative group flex w-10 h-10 items-center justify-center rounded-full shadow-lg transition-all active:scale-95 bg-[#881337] hover:scale-110 cursor-pointer"
                        title="Download PDF & Share WhatsApp"
                    >
                        {generatingBiodata ? (
                            <Loader2 className="w-4 h-4 animate-spin text-white" />
                        ) : (
                            <div className="text-white font-black text-sm">53</div>
                        )}
                        {!generatingBiodata && (
                            <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 bg-emerald-500 rounded-full border-2 border-white animate-pulse" />
                        )}
                    </button>
                )}

                {/* ☕ Compact Buy Me a Coffee / Fuel Tech Button */}
                <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent('open-coffee-modal'))}
                    className="w-10 h-10 bg-gradient-to-br from-amber-500 to-amber-600 text-white rounded-full shadow-lg hover:scale-110 active:scale-90 transition-all cursor-pointer flex items-center justify-center group border border-amber-300"
                    title="Fuel Tech / Buy a Coffee"
                >
                    <Coffee className="w-5 h-5" />
                    <span className="absolute right-full mr-3 bg-gray-900 text-white text-[10px] px-2.5 py-1 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none shadow-xl font-bold">Fuel Tech / Coffee</span>
                </button>

                {/* 🟢 Compact WhatsApp Share Button */}
                <a
                    href={`https://wa.me/?text=${encodeURIComponent(`Salam e Jameel!
Looking for genuine, serious matches in our Dawoodi Bohra community? 53DBohraRishta.in is a trusted platform app built on respect, privacy, and meaningful connections — with ITS Card Verified Profiles and Matches to ensure authenticity and peace of mind. And the best part: it’s free of cost!
السلام علیکم!
અમારા દાવૂદી બોહરા સમાજમાં સાચા અને ગંભીર સંબંધો શોધી રહ્યા છો? 53DBohraRishta.in એ વિશ્વસનીય પ્લેટફોર્મ છે જે ગોપનીયતા, આદર અને અર્થપૂર્ણ જોડાણો પર આધારિત છે — અહીં ITS કાર્ડ ચકાસેલ પ્રોફાઇલ્સ અને મેચેસ ઉપલબ્ધ છે જેથી વિશ્વાસ અને નિશ્ચિતતા વધે. અને સૌથી સારું એ છે કે, આ મફત ઉપલબ્ધ છે!
👉 Start your journey today: https://www.53dbohrarishta.in
✨ Join now and connect with sincerity!`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="relative w-10 h-10 bg-[#25D366] text-white rounded-full shadow-lg hover:scale-110 active:scale-90 transition-all cursor-pointer flex items-center justify-center group"
                    title="Share with Community"
                >
                    <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" xmlns="http://www.w3.org/2000/svg">
                        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.445 0 .062 5.383.06 11.992c0 2.113.553 4.176 1.604 6.003L0 24l6.163-1.617a11.831 11.831 0 005.883 1.565h.004c6.607 0 11.99-5.383 11.992-11.992a11.78 11.78 0 00-3.486-8.452z" />
                    </svg>
                    <span className="absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-white"></span>
                    </span>
                    <span className="absolute right-full mr-3 bg-gray-900 text-white text-[10px] px-3 py-1.5 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none shadow-xl font-bold">Share with Community</span>
                </a>
            </div>
            </>
            )}

            {/* 🖼️ HIDDEN BIODATA TEMPLATE FOR EXPORT (ULTIMATE VERTICAL OPTIMIZED LAYOUT) */}
            {myProfile && (
                <div className="fixed left-[-9999px] top-0">
                    <div
                        ref={biodataRef}
                        className="w-[850px] p-0 relative overflow-hidden bg-white shadow-2xl"
                        style={{
                            fontFamily: 'serif',
                            color: '#000000'
                        }}
                    >
                        {/* 🏰 Executive Branding Header */}
                        <div className="bg-[#881337] py-16 px-12 text-center relative border-b-[10px] border-[#D4AF37]/30">
                            <div className="relative w-24 h-24 mx-auto mb-10 flex items-center justify-center">
                                <div className="absolute inset-0 bg-white rounded-full opacity-10 blur-xl scale-125" />
                                <div className="relative w-22 h-22 rounded-full border-[3px] border-[#D4AF37]/50 bg-white flex items-center justify-center shadow-2xl">
                                    <span className="text-5xl font-black text-[#D4AF37] font-serif tracking-tighter">53</span>
                                </div>
                            </div>
                            <h1 className="text-7xl font-black tracking-tight mb-4 text-white font-serif leading-none italic">
                                DBohra<span className="text-[#D4AF37]">Rishta</span>
                            </h1>
                            <div className="flex flex-col items-center gap-4 mt-6">
                                <div className="h-[1px] w-64 bg-white/20" />
                                <p className="text-[16px] font-sans font-black tracking-[0.8em] uppercase text-white drop-shadow-lg mb-2">Intelligent Matches</p>
                                <div className="bg-white/10 backdrop-blur-md rounded-xl px-6 py-3 border border-white/20 flex flex-col items-center shadow-inner">
                                    <p className="text-[12px] font-sans font-bold tracking-widest text-white/90 uppercase mb-1.5">
                                        Looking for a Rishta? Join 100% Free
                                    </p>
                                    <a href="https://53dbohrarishta.in" target="_blank" rel="noopener noreferrer" className="text-[15px] font-black tracking-[0.2em] text-[#D4AF37] underline decoration-[#D4AF37]/50 underline-offset-4 cursor-pointer">
                                        www.53dbohrarishta.in
                                    </a>
                                </div>
                            </div>
                        </div>

                        {/* 📜 Document Title & Full Name (Full Width - NO CLIPPING) */}
                        <div className="pt-12 px-16 text-center">
                            <h2 className="text-[24px] font-black uppercase tracking-[0.6em] text-[#881337]/50 mb-6 italic">Official BioData</h2>
                            <div className="inline-block relative">
                                <div className="absolute -inset-x-12 -inset-y-4 bg-[#881337]/5 rounded-full -rotate-16 skew-x-3 pointer-events-none" />
                                <h1 className="relative text-6xl font-black text-black font-serif italic py-4 leading-[1.2] px-4">
                                    {myProfile.name}
                                </h1>
                            </div>
                            <div className="h-[4px] w-48 bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent mx-auto mt-6" />
                        </div>

                        {/* 📸 Visual Identity & Performance Stats */}
                        <div className="p-16 flex gap-12 items-stretch">
                            {/* Left: Mega Portrait (Enhanced Size) */}
                            <div className="w-[420px] shrink-0">
                                <div className="w-[420px] h-[580px] rounded-[4rem] overflow-hidden shadow-[0_40px_80px_-20px_rgba(136,19,55,0.3)] border-[10px] border-white ring-2 ring-gray-100">
                                    {myProfile.libasImageUrl ? (
                                        <img src={myProfile.libasImageUrl} alt="Profile" className="w-full h-full object-cover" />
                                    ) : (
                                        <div className="w-full h-full flex items-center justify-center bg-gray-50 text-gray-200">
                                            <User size={180} />
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Right: Modern Stats Matrix */}
                            <div className="flex-1 flex flex-col justify-between">
                                <div className="grid grid-cols-1 gap-6">
                                    {/* Top Stat Row */}
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="bg-rose-50/50 p-6 rounded-[2rem] border border-rose-100 flex flex-col items-center justify-center text-center">
                                            <span className="text-[10px] font-black uppercase text-rose-400 tracking-[0.2em] mb-2">Current Age</span>
                                            <span className="text-4xl font-black text-[#881337]">{myProfile.dob ? `${new Date().getFullYear() - new Date(myProfile.dob).getFullYear()} Y` : 'N/A'}</span>
                                        </div>
                                        <div className="bg-rose-50/50 p-6 rounded-[2rem] border border-rose-100 flex flex-col items-center justify-center text-center">
                                            <span className="text-[10px] font-black uppercase text-rose-400 tracking-[0.2em] mb-2">Accurate Height</span>
                                            <span className="text-3xl font-black text-[#881337] whitespace-nowrap">{myProfile.heightFeet || 'N'}' {myProfile.heightInch || '0'}"</span>
                                        </div>
                                    </div>

                                    {/* Middle Stat Group */}
                                    <div className="bg-gray-50/80 p-8 rounded-[2.5rem] border border-gray-100 space-y-6">
                                        <div className="flex items-center justify-between border-b border-gray-200/50 pb-4">
                                            <span className="text-[11px] font-black uppercase text-gray-400 tracking-widest">Marital Status</span>
                                            <span className="text-[18px] font-black text-black uppercase">{myProfile.maritalStatus || 'Single'}</span>
                                        </div>
                                        <div className="flex items-center justify-between border-b border-gray-200/50 pb-4">
                                            <span className="text-[11px] font-black uppercase text-gray-400 tracking-widest">Education</span>
                                            <span className="text-[18px] font-black text-[#881337] uppercase text-right line-clamp-1">{myProfile.education || 'Graduate'}</span>
                                        </div>
                                        <div className="flex items-center justify-between pt-2">
                                            <MapPin size={18} className="text-[#881337] shrink-0" />
                                            <span className="text-[20px] font-black text-black uppercase tracking-tight text-right ml-4">
                                                {myProfile.location || myProfile.city || 'India'}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Status Tags */}
                                    <div className="space-y-3">
                                        <div className="py-5 px-8 bg-[#881337] text-white rounded-full text-[13px] font-black uppercase tracking-[0.4em] text-center shadow-lg transform rotate-[-0.5deg]">
                                            {myProfile.gender} Candidate
                                        </div>
                                        <div className="py-5 px-8 bg-emerald-50 text-emerald-800 rounded-full text-[12px] font-black uppercase tracking-[0.3em] text-center border-2 border-emerald-100 shadow-sm flex items-center justify-center gap-3">
                                            <ShieldCheck size={18} /> ITS Verified Profile
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* 📱 High Contrast Contact Bridge */}
                        <div className="px-16 mb-16">
                            <div className="bg-gradient-to-r from-[#881337] to-[#b91c1c] p-10 rounded-[3rem] shadow-xl flex items-center justify-around gap-8 text-white">
                                <div className="flex items-center gap-5">
                                    <div className="bg-white/20 p-4 rounded-2xl backdrop-blur-md"><Phone size={28} /></div>
                                    <div className="flex flex-col">
                                        <span className="text-[10px] font-black text-white/60 uppercase tracking-[0.3em] mb-1">Direct Contact</span>
                                        <span className="text-[24px] font-black leading-none">{formatMobileDisplay(myProfile.mobileCode, myProfile.mobile)}</span>
                                    </div>
                                </div>
                                <div className="h-16 w-[1px] bg-white/20" />
                                <div className="flex items-center gap-5">
                                    <div className="bg-white/20 p-4 rounded-2xl backdrop-blur-md"><Mail size={28} /></div>
                                    <div className="flex flex-col min-w-0">
                                        <span className="text-[10px] font-black text-white/60 uppercase tracking-[0.3em] mb-1">Registration Email</span>
                                        <span className="text-[20px] font-black leading-none break-all">{myProfile.email}</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* 🕯️ Partner Aspirations Section */}
                        <div className="px-16 mb-16">
                            <h3 className="text-[15px] font-black uppercase tracking-[0.5em] mb-6 text-[#881337] flex items-center gap-6">
                                <div className="h-[2px] w-12 bg-[#D4AF37]" /> Partner Expectations & Qualities
                            </h3>
                            <div className="bg-[#fdf2f4] p-12 rounded-[4rem] border-l-[20px] border-[#881337] shadow-xl relative overflow-hidden">
                                <div className="absolute top-0 right-0 p-10 opacity-5 pointer-events-none rotate-12"><Sparkles size={120} /></div>
                                <p className="text-[24px] leading-relaxed italic font-serif text-black font-black relative z-10">
                                    "{myProfile.partnerQualities || "Seeking a compatible soulmate who values our community traditions, respects family values, and maintains a balance between Deen and Dunya."}"
                                </p>
                            </div>
                        </div>

                        {/* 🧬 Advanced Profile Intelligence Grid */}
                        <div className="px-16 grid grid-cols-2 gap-16 mb-20 animate-in fade-in slide-in-from-bottom-4">
                            {/* Heritage Block */}
                            <div className="space-y-10">
                                <h3 className="text-[15px] font-black uppercase tracking-[0.5em] text-[#881337] flex items-center gap-6">
                                    <div className="h-[2px] w-12 bg-[#D4AF37]" /> Heritage & Family Background
                                </h3>
                                <div className="space-y-6 text-[20px] font-black text-gray-800">
                                    <div className="flex justify-between border-b-2 border-gray-50 pb-4"><span className="text-gray-400 text-[11px] uppercase tracking-widest mt-2">Father Full Name</span><span className="text-black text-right">{myProfile.fatherName || 'Not Shared'}</span></div>
                                    <div className="flex justify-between border-b-2 border-gray-50 pb-4"><span className="text-gray-400 text-[11px] uppercase tracking-widest mt-2">Mother Full Name</span><span className="text-black text-right">{myProfile.motherName || 'Not Shared'}</span></div>
                                    <div className="flex justify-between border-b-2 border-gray-50 pb-4"><span className="text-gray-400 text-[11px] uppercase tracking-widest mt-2">Primary Jamaat</span><span className="text-[#881337] italic text-right">{myProfile.jamaat || 'N/A'}</span></div>
                                    <div className="flex justify-between"><span className="text-gray-400 text-[11px] uppercase tracking-widest mt-2">Ancestral Origin</span><span className="text-black text-right">{myProfile.ancestralWatan || 'N/A'}</span></div>
                                </div>
                            </div>

                            {/* Professional & Personality Block */}
                            <div className="space-y-10">
                                <h3 className="text-[15px] font-black uppercase tracking-[0.5em] text-[#881337] flex items-center gap-6">
                                    <div className="h-[2px] w-12 bg-[#D4AF37]" /> Education & Profession
                                </h3>
                                <div className="bg-gray-50/50 p-10 rounded-[3.5rem] border-2 border-gray-100 flex flex-col gap-8 h-full">
                                    <div className="flex items-center gap-6">
                                        <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100"><Briefcase size={32} className="text-[#881337]" /></div>
                                        <div className="flex flex-col">
                                            <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Work Status / Details</span>
                                            <span className="text-[18px] font-black text-black leading-tight uppercase">{myProfile.professionType || 'Professional'}</span>
                                            <span className="text-[14px] font-bold text-[#881337] italic mt-1 line-clamp-2">{myProfile.employmentDetails || 'Verified Profile'}</span>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-6">
                                        <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100"><GraduationCap size={32} className="text-[#881337]" /></div>
                                        <div className="flex flex-col">
                                            <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Academic Background</span>
                                            <span className="text-[15px] font-black text-gray-700 italic leading-relaxed">
                                                {myProfile.educationDetails || "Higher Education credentials verified via community records."}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* 🖊️ Bio Section (Full Width to make it readable) */}
                        <div className="px-16 mb-24">
                            <h3 className="text-[15px] font-black uppercase tracking-[0.5em] mb-6 text-[#881337] flex items-center gap-6">
                                <div className="h-[2px] w-12 bg-[#D4AF37]" /> About Profile / Vision
                            </h3>
                            <div className="bg-amber-50/20 p-12 rounded-[3.5rem] border border-amber-100/50">
                                <p className="text-[19px] leading-[1.8] font-black text-gray-700 italic">
                                    {myProfile.bio || "Searching for a life partner based on mutual respect, deep-rooted community values, and a shared vision for a meaningful future together. Ameen."}
                                </p>
                            </div>
                        </div>

                        {/* 📜 Executive Institutional Footer */}
                        <div className="pt-20 pb-16 px-16 border-t-[8px] border-[#881337]/5 bg-gray-50/30 flex items-center justify-between gap-12 relative">
                            <div className="absolute top-0 left-16 right-0 h-[2px] bg-gradient-to-r from-[#D4AF37] to-transparent" />
                            <div className="flex-1 space-y-8">
                                <div className="space-y-3">
                                    <p className="text-[13px] font-black text-[#881337] uppercase tracking-[0.3em]">Verified Community Identity Doc</p>
                                    <p className="text-[11px] leading-relaxed text-gray-400 max-w-[500px] font-bold">
                                        Note: 53DBohraRishta is a community platform. We assume NO RESPONSIBILITY for the accuracy of information shared in this profile or ANY MISUSE of this biodata by any third party. Users MUST perform independent verification.
                                    </p>
                                </div>
                                <div className="inline-flex items-center gap-6 px-10 py-5 bg-white rounded-[2rem] border-2 border-gray-100 shadow-xl">
                                    <span className="text-[12px] font-black text-gray-500 uppercase tracking-[0.3em]">Institutional ID</span>
                                    <span className="text-[16px] font-black text-[#881337] tracking-[0.4em]">{myProfile.id?.substring(0,8).toUpperCase() || '5049XXXX'}XXXX</span>
                                </div>
                            </div>
                            <div className="shrink-0 text-center space-y-4">
                                <div className="p-6 bg-white rounded-[3rem] border-[10px] border-gray-50 shadow-2xl scale-125 translate-y-[-20px]">
                                    <QRCodeCanvas value={`https://53dbohrarishta.in/profile?id=${myProfile.id || user?.uid}`} size={130} />
                                </div>
                                <p className="text-[10px] font-black uppercase tracking-[0.5em] text-gray-400 pt-6">Scan to Authenticate</p>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* VoIP Call Overlay */}
            <VoIPCallModal 
                isOpen={isVoIPCallOpen}
                onClose={() => setIsVoIPCallOpen(false)}
                roomName={voipRoomName}
                otherUserName={voipOtherUserName}
                userName={myProfile?.name || "User"}
                userEmail={user?.email || myProfile?.email || ""}
            />

            {/* Pillar 4: Adab-e-Radd Dignified Closure Modal */}
            <AdabERaddModal
                isOpen={!!decliningRequest}
                requesterName={decliningRequest?.requesterName || 'Candidate'}
                onClose={() => setDecliningRequest(null)}
                onConfirm={handleDeclineConfirm}
                isSubmitting={isDecliningSubmitting}
            />
        </div>
    );
}



