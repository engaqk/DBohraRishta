"use client";

import React, { useEffect, useState, useMemo, useCallback } from "react";
import { collection, query, getDocs, doc, updateDoc, onSnapshot, addDoc, serverTimestamp, orderBy, collectionGroup, writeBatch, where, limit } from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { auth } from "@/lib/firebase/config";
import { onAuthStateChanged, signInAnonymously } from "firebase/auth";
import { ShieldAlert, CheckCircle, XCircle, BarChart3, Clock, ArrowRight, Key, MessageCircle, Send, PauseCircle, LogOut, Archive, Users, Smartphone, Trash2, ShieldCheck, Camera, Video, Mail, RefreshCw, Database, User, Bell, SlidersHorizontal, ChevronDown, ChevronUp } from "lucide-react";
import toast from "react-hot-toast";
import { useAuth } from '@/lib/contexts/AuthContext';
import { useRouter } from 'next/navigation';
import { ADMIN_EMAIL } from '@/lib/emailService';
import BroadcastTab from "@/components/admin/BroadcastTab";
import SmsBroadcastTab from "@/components/admin/SmsBroadcastTab";
import PushNotificationTab from "@/components/admin/PushNotificationTab";
import AuditLogsTab from "@/components/admin/AuditLogsTab";
import AdminNotificationsTab from "@/components/admin/AdminNotificationsTab";
import RecentCommunicationsTab from "@/components/admin/RecentCommunicationsTab";
import OpenChatController from "@/components/admin/OpenChatController";
import SoulSyncController from "@/components/admin/SoulSyncController";
import CoffeeController from "@/components/admin/CoffeeController";

interface PendingUser {
    id: string;
    name: string;
    itsNumber: string;
    jamaat: string;
    itsImageUrl: string | null;
    libasImageUrl: string | null;
    status: string;
    location?: string;
    hizratLocation?: string;
    mobileNumber?: string;
    adminMessage?: string;
    [key: string]: any;
}

interface AdminMessage {
    id: string;
    text: string;
    from: 'admin' | 'user';
    createdAt: any;
}

const getTimestamp = (createdAt: any) => {
    if (!createdAt) return 0;
    if (createdAt._seconds) return createdAt._seconds * 1000;
    if (createdAt.seconds) return createdAt.seconds * 1000;
    const date = new Date(createdAt);
    return isNaN(date.getTime()) ? 0 : date.getTime();
};

const formatDate = (createdAt: any) => {
    if (!createdAt) return "N/A";
    if (createdAt._seconds) return new Date(createdAt._seconds * 1000).toLocaleDateString();
    if (createdAt.seconds) return new Date(createdAt.seconds * 1000).toLocaleDateString();
    const date = new Date(createdAt);
    return isNaN(date.getTime()) ? "Invalid Date" : date.toLocaleDateString();
};

export default function AdminVerificationPage() {
    const [allUsers, setAllUsers] = useState<PendingUser[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedUser, setSelectedUser] = useState<PendingUser | null>(null);
    const [adminComment, setAdminComment] = useState("");
    const [activeDetailTab, setActiveDetailTab] = useState<'biodata' | 'messages'>('biodata');
    const [adminMessages, setAdminMessages] = useState<AdminMessage[]>([]);
    const [newAdminMsg, setNewAdminMsg] = useState("");
    const [msgCounts, setMsgCounts] = useState<Record<string, { total: number, userMsgs: number }>>({});
    const [requestStats, setRequestStats] = useState({ total: 0, accepted: 0 });
    const [searchQuery, setSearchQuery] = useState("");
    const [localSearchQuery, setLocalSearchQuery] = useState("");

    // Debounce search input
    useEffect(() => {
        const timer = setTimeout(() => {
            setSearchQuery(localSearchQuery);
        }, 300);
        return () => clearTimeout(timer);
    }, [localSearchQuery]);

    const [fullscreenImage, setFullscreenImage] = useState<string | null>(null);
    const [filterGender, setFilterGender] = useState<string>('male');
    const [visibleCount, setVisibleCount] = useState(50); // Pagination
    const [activeMainViewTab, setActiveMainViewTab] = useState<'complete' | 'pending' | 'verified_only' | 'incomplete' | 'hold' | 'deactivated'>('complete');
    const { user, impersonateUser } = useAuth();
    const router = useRouter();

    const [sortConfig, setSortConfig] = useState<{ key: keyof PendingUser; direction: 'asc' | 'desc' }>({ key: 'createdAt', direction: 'desc' });

    // Auth Directory States
    const [authUsers, setAuthUsers] = useState<any[]>([]);
    const [loadingAuth, setLoadingAuth] = useState(false);
    const [activeMainTab, setActiveMainTab] = useState<'firestore' | 'push' | 'broadcast' | 'auth' | 'sms' | 'audit' | 'notifications' | 'recent_comms' | 'reviews'>('firestore');
    const [adminReviews, setAdminReviews] = useState<any[]>([]);
    const [loadingReviews, setLoadingReviews] = useState(false);
    const [newChatsCount, setNewChatsCount] = useState(0);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const tab = new URLSearchParams(window.location.search).get('tab');
            if (tab === 'notifications') {
                setActiveMainTab('notifications');
            }
            const handleOpenNotifs = () => setActiveMainTab('notifications');
            window.addEventListener('open-admin-notifications', handleOpenNotifs);
            return () => window.removeEventListener('open-admin-notifications', handleOpenNotifs);
        }
    }, []);

    useEffect(() => {
        if (activeMainTab === 'recent_comms') {
            localStorage.setItem('admin_last_seen_recent_chats', String(Date.now()));
            setNewChatsCount(0);
        }
    }, [activeMainTab]);

    useEffect(() => {
        const q = query(
            collection(db, 'rishta_requests'),
            orderBy('updatedAt', 'desc'),
            limit(50)
        );
        const unsub = onSnapshot(q, (snap) => {
            if (activeMainTab === 'recent_comms') {
                setNewChatsCount(0);
                return;
            }
            const lastSeen = Number(localStorage.getItem('admin_last_seen_recent_chats') || 0);
            const count = snap.docs.filter(d => {
                const r = d.data();
                const isActive = r.status === 'accepted' || r.status === 'open_chat' || r.isOpenChat || !!r.lastMessage;
                if (!isActive) return false;
                const ts = r.lastMessageAt?.seconds ? r.lastMessageAt.seconds * 1000 : r.updatedAt?.seconds ? r.updatedAt.seconds * 1000 : 0;
                return ts > lastSeen;
            }).length;
            setNewChatsCount(count);
        }, () => {});
        return () => unsub();
    }, [activeMainTab]);
    const [showFeatureControls, setShowFeatureControls] = useState(false);
    const [adminSection, setAdminSection] = useState<'pipeline' | 'selfie' | 'video' | 'latest'>('pipeline');
    const [isSyncing, setIsSyncing] = useState(false);
    const [visibleCountAuth, setVisibleCountAuth] = useState(50); // Pagination for Auth tab

    const sortedUsers = useMemo(() => {
        const filtered = allUsers.filter(u => {
            const matchesSearch = !searchQuery ||
                u.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                u.itsNumber?.includes(searchQuery) ||
                u.location?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                u.hizratLocation?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                u.jamaat?.toLowerCase().includes(searchQuery.toLowerCase());
            
            const matchesGender = u.gender?.toLowerCase() === filterGender;
            
            const isDeactivated = u.status === 'deactivated' || u.status === 'archived' || u.isDeactivated === true;
            const isPendingVerif = u.status === 'pending_verification' || u.selfieStatus === 'pending' || u.videoStatus === 'pending';
            const isVerified = u.status === 'verified' || u.status === 'approved';
            const isCompletedCandidate = u.isCandidateFormComplete || isVerified || isPendingVerif || u.status === 'hold';

            let matchesTab = true;
            if (activeMainViewTab === 'deactivated') {
                matchesTab = isDeactivated;
            } else if (activeMainViewTab === 'pending') {
                matchesTab = !isDeactivated && isPendingVerif;
            } else if (activeMainViewTab === 'verified_only') {
                matchesTab = !isDeactivated && isVerified;
            } else if (activeMainViewTab === 'incomplete') {
                matchesTab = !isDeactivated && !isCompletedCandidate;
            } else if (activeMainViewTab === 'hold') {
                matchesTab = !isDeactivated && u.status === 'hold';
            } else {
                // 'complete' (All Pipeline): includes both pending verification (prioritized at the top) and verified members
                matchesTab = !isDeactivated && isCompletedCandidate;
            }

            return matchesSearch && matchesGender && matchesTab;
        });

        const sorted = [...filtered].sort((a, b) => {
            // 🌟 SMART ADMIN PRIORITY BOOST 🌟
            // Priority 1: Help message sent by user in help section
            const unreadA = (msgCounts[a.id]?.userMsgs || a.unreadMsgCountForAdmin || 0) > 0 ? 1 : 0;
            const unreadB = (msgCounts[b.id]?.userMsgs || b.unreadMsgCountForAdmin || 0) > 0 ? 1 : 0;
            if (unreadA !== unreadB) return unreadB - unreadA;

            // Priority 2: User requested verification (re-verification, selfie, or video handshake)
            const isPendingVerifA = (a.status === 'pending_verification' || a.selfieStatus === 'pending' || a.videoStatus === 'pending') ? 1 : 0;
            const isPendingVerifB = (b.status === 'pending_verification' || b.selfieStatus === 'pending' || b.videoStatus === 'pending') ? 1 : 0;
            if (isPendingVerifA !== isPendingVerifB) return isPendingVerifB - isPendingVerifA;

            // Priority 3: Fallback to selected column sort (default: newest createdAt first)
            let valA = a[sortConfig.key];
            let valB = b[sortConfig.key];

            if (sortConfig.key === 'createdAt') {
                valA = getTimestamp(a.createdAt);
                valB = getTimestamp(b.createdAt);
            }

            if (!valA) return 1;
            if (!valB) return -1;

            if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
            if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
            return 0;
        });

        return sorted;
    }, [allUsers, searchQuery, sortConfig, filterGender, activeMainViewTab, msgCounts]);

    // Reset pagination when filter/search changes
    useEffect(() => {
        setVisibleCount(50);
    }, [searchQuery, filterGender]);

    useEffect(() => {
        if (activeMainTab === 'auth') {
            fetchAuthUsers();
        }
    }, [activeMainTab]);

    const genderCounts = useMemo(() => {
        const isDeactivated = (u: any) => u.status === 'deactivated' || u.status === 'archived' || u.isDeactivated === true;
        const isPending = (u: any) => u.status === 'pending_verification' || u.selfieStatus === 'pending' || u.videoStatus === 'pending';
        const isVerified = (u: any) => u.status === 'verified' || u.status === 'approved';
        const isCompletedCandidate = (u: any) => u.isCandidateFormComplete || isVerified(u) || isPending(u) || u.status === 'hold';

        const filteredByTab = allUsers.filter(u => {
            if (activeMainViewTab === 'hold') return !isDeactivated(u) && u.status === 'hold';
            if (activeMainViewTab === 'deactivated') return isDeactivated(u);
            if (activeMainViewTab === 'pending') return !isDeactivated(u) && isPending(u);
            if (activeMainViewTab === 'verified_only') return !isDeactivated(u) && isVerified(u);
            if (activeMainViewTab === 'incomplete') return !isDeactivated(u) && !isCompletedCandidate(u);
            return !isDeactivated(u) && isCompletedCandidate(u);
        });

        return {
            male: filteredByTab.filter(u => u.gender?.toLowerCase() === 'male').length,
            female: filteredByTab.filter(u => u.gender?.toLowerCase() === 'female').length,
            pendingTotal: allUsers.filter(isPending).length
        };
    }, [allUsers, activeMainViewTab]);

    const analytics = useMemo(() => {
        return {
            totalUsers: allUsers.length,
            liveCount: allUsers.filter(u => u.isOnline).length,
            pendingCount: allUsers.filter(u => !u.status || u.status === 'pending' || u.status === 'pending_verification').length,
            holdCount: allUsers.filter(u => u.status === 'hold').length,
            acceptedRatio: requestStats.total > 0 ? Math.round((requestStats.accepted / requestStats.total) * 100) : 0,
        };
    }, [allUsers, requestStats]);

    const fetchDashboardData = useCallback(async (forceRefresh = false) => {
        // Hydrate immediately from sessionStorage cache if available (< 60s old) to reduce server/Firestore calls
        if (!forceRefresh && typeof window !== 'undefined') {
            try {
                const raw = sessionStorage.getItem('admin_dashboard_cache_v1');
                if (raw) {
                    const parsed = JSON.parse(raw);
                    if (parsed?.ts && Date.now() - parsed.ts < 60_000 && Array.isArray(parsed.users)) {
                        setAllUsers(parsed.users);
                        if (parsed.stats) setRequestStats(parsed.stats);
                        setLoading(false);
                    }
                }
            } catch {}
        }
        if (allUsers.length === 0) setLoading(true);
        const token = localStorage.getItem('admin_auth_token');
        for (let attempt = 1; attempt <= 3; attempt++) {
            try {
                const res = await fetch('/api/admin/dashboard-data', {
                    headers: { 'Authorization': token || '' },
                    cache: 'no-store'
                });
                if (res.status === 429) {
                    console.warn('Dashboard data rate-limited (429); skipping retry.');
                    toast.error('Daily database read quota reached. Some live stats may be paused until quota resets.', { id: 'quota-429-warn' });
                    break;
                }
                const data = await res.json();

                if (data.users) setAllUsers(data.users);
                if (data.msgCounts) setMsgCounts(data.msgCounts);
                if (data.requestStats) setRequestStats(data.requestStats);
                break;
            } catch (e) {
                if (attempt === 3) {
                    console.error('Failed to fetch dashboard data after retries:', e);
                } else {
                    await new Promise(r => setTimeout(r, 1000 * attempt));
                }
            }
        }
        setLoading(false);
    }, []);

    const fetchAuthUsers = async () => {
        if (authUsers.length === 0) setLoadingAuth(true);
        try {
            const token = localStorage.getItem('admin_auth_token');
            const res = await fetch('/api/admin/auth-users', {
                headers: { 'Authorization': token || '' }
            });
            const data = await res.json();
            if (data.users) {
                setAuthUsers(data.users);
            } else if (data.error) {
                toast.error(data.error);
            }
        } catch (e: any) {
            toast.error('Failed to fetch auth users');
        } finally {
            setLoadingAuth(false);
        }
    };

    const handleSyncAuth = async () => {
        const confirmed = window.confirm("This will find users who exist in Firebase Auth but have no record in the Database, and create skeleton records for them so they can receive SMS broadcasts.\n\nProceed?");
        if (!confirmed) return;

        setIsSyncing(true);
        try {
            const token = localStorage.getItem('admin_auth_token');
            const res = await fetch('/api/admin/users/sync-auth', {
                method: 'POST',
                headers: { 'Authorization': token || '' }
            });
            const data = await res.json();
            if (data.success) {
                toast.success(`Successfully synced ${data.syncedCount} users!`);
                fetchAuthUsers(); // Refresh counts
            } else {
                toast.error(data.error || "Sync failed");
            }
        } catch (e) {
            toast.error("Network error during sync");
        } finally {
            setIsSyncing(false);
        }
    };

    const handleDeleteUser = async (userId: string, name: string) => {
        const confirmed = window.confirm(`DANGER: Are you absolutely sure you want to PERMANENTLY delete the account and biodata for ${name || 'this user'}? \n\nThis will delete their profile from the Database AND their login account from Firebase Auth. This action CANNOT be undone.`);
        if (!confirmed) return;

        try {
            const token = localStorage.getItem('admin_auth_token');
            const res = await fetch('/api/admin/users/delete', {
                method: 'POST',
                headers: { 
                    'Authorization': token || '',
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ userId, adminId: user?.uid })
            });
            const data = await res.json();
            
            if (data.success) {
                toast.success('User account and profile deleted completely');
                setAllUsers(prev => prev.filter(u => u.id !== userId));
                if (selectedUser?.id === userId) closeDetails();
            } else {
                toast.error(data.error || 'Failed to delete user');
            }
        } catch (e: any) {
            toast.error('Network error during deletion');
        }
    };

    const handleVerifySelfie = async (userId: string, isApproved: boolean) => {
        try {
            const token = localStorage.getItem('admin_auth_token');
            const res = await fetch('/api/admin/users/verify-selfie', {
                method: 'POST',
                headers: { 
                    'Authorization': token || '',
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ userId, adminId: user?.uid, isApproved })
            });
            const data = await res.json();
            if (data.success) {
                toast.success(isApproved ? 'Photo Identity Verified!' : 'Selfie Rejected');
                fetchDashboardData();
                if (selectedUser?.id === userId) {
                    setSelectedUser(prev => prev ? { ...prev, isPhotoVerified: isApproved, selfieStatus: isApproved ? 'verified' : 'rejected' } : null);
                }
            } else {
                toast.error(data.error);
            }
        } catch (e: any) {
            toast.error('Failed to update selfie status');
        }
    };

    const handleDeleteSelfie = async (userId: string) => {
        if (!confirm("Are you sure you want to delete this user's selfie? They will need to upload a new one.")) return;
        try {
            const token = localStorage.getItem('admin_auth_token');
            const res = await fetch('/api/admin/users/delete-selfie', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': token || '' },
                body: JSON.stringify({ userId, adminId: user?.uid }),
            });
            const data = await res.json();
            if (data.success) {
                toast.success('Selfie deleted successfully!');
                fetchDashboardData();
                if (selectedUser?.id === userId) {
                    setSelectedUser(prev => prev ? { ...prev, isPhotoVerified: false, selfieStatus: undefined, selfieImageUrl: undefined, selfieUrl: undefined } : null);
                }
            } else {
                toast.error(data.error || 'Failed to delete selfie');
            }
        } catch (e) {
            toast.error('Network error deleting selfie');
        }
    };

    const handleVerifyVideoHandshake = async (userId: string, isApproved: boolean) => {
        const rejectionReason = !isApproved ? window.prompt("Enter rejection reason (optional):") : null;
        if (!isApproved && rejectionReason === null) return; // Cancelled prompt

        try {
            const token = localStorage.getItem('admin_auth_token');
            const res = await fetch('/api/admin/users/verify-video', {
                method: 'POST',
                headers: { 
                    'Authorization': token || '',
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ userId, adminId: user?.uid, isApproved, rejectionReason })
            });
            const data = await res.json();
            if (data.success) {
                toast.success(isApproved ? 'Video Handshake Verified!' : 'Video Rejected');
                fetchDashboardData();
                if (selectedUser?.id === userId) {
                    setSelectedUser(prev => prev ? { ...prev, videoStatus: isApproved ? 'verified' : 'rejected' } : null);
                }
            } else {
                toast.error(data.error);
            }
        } catch (e: any) {
            toast.error('Failed to update video status');
        }
    };

    useEffect(() => {
        const isAdmin = localStorage.getItem("admin_auth_token");
        if (!isAdmin) {
            router.push('/admin/login');
            return;
        }

        fetchDashboardData();
        const interval = setInterval(fetchDashboardData, 300000); // 5-minute background refresh to avoid 429 rate limits
        return () => clearInterval(interval);
    }, [router, fetchDashboardData]);

    // Fetch messages for selected user
    const fetchMessages = useCallback(async () => {
        if (!selectedUser) return;
        try {
            const token = localStorage.getItem('admin_auth_token');
            const res = await fetch(`/api/admin/user-messages?userId=${selectedUser.id}`, {
                headers: { 'Authorization': token || '' }
            });
            const data = await res.json();
            if (data.messages) {
                setAdminMessages(data.messages);
            }
        } catch (e) {
            console.error('Failed to fetch messages:', e);
        }
    }, [selectedUser?.id]);

    useEffect(() => {
        if (selectedUser) {
            fetchMessages();
            const interval = setInterval(fetchMessages, 10000); // More frequent refresh for messages
            return () => clearInterval(interval);
        }
    }, [selectedUser, fetchMessages]);


    const handleStatusMove = async (userId: string, newStatus: string, message?: string) => {
        try {
            const token = localStorage.getItem('admin_auth_token');
            const res = await fetch('/api/admin/users/update-status', {
                method: 'POST',
                headers: { 
                    'Authorization': token || '',
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    userId,
                    newStatus,
                    message,
                    adminId: user?.uid
                })
            });
            
            const data = await res.json();
            if (data.success) {
                toast.success(`User moved to ${newStatus}`);
                fetchDashboardData(); // Refresh list via API
                if (selectedUser?.id === userId) {
                    setSelectedUser(prev => prev ? { ...prev, status: newStatus, adminMessage: message || prev.adminMessage } : null);
                    fetchMessages(); // Refresh messages
                }

                // Dispatch urgent push notification to the candidate when put on hold
                if (newStatus === 'hold') {
                    const pushBody = message?.trim() || "Thank you for your registration! To complete the verification and approval process, please re-upload your own ITS Card. Once done please let admin know for the same by messaging here to the admin.";
                    fetch('/api/notify/push', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            targetUserId: userId,
                            title: '⚠️ Urgent: ITS Card Re-upload Required',
                            body: pushBody,
                            url: '/profile',
                            data: { type: 'profile_hold', userId }
                        })
                    }).catch(() => {});
                }

                // If they have an email, we still try to send it (already handled in UI previously, 
                // but let's just keep the API result as source of truth for UI state)
            } else {
                toast.error("Failed: " + data.error);
            }
        } catch (error: any) {
            console.error("Error updating status:", error);
            toast.error("Network error updating status");
        }
    };

    const handleSendAdminMessage = async () => {
        if (!newAdminMsg.trim() || !selectedUser) return;
        try {
            const token = localStorage.getItem('admin_auth_token');
            const res = await fetch('/api/admin/user-messages', {
                method: 'POST',
                headers: { 
                    'Authorization': token || '',
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    userId: selectedUser.id,
                    text: newAdminMsg.trim(),
                    from: 'admin'
                })
            });
            const data = await res.json();
            if (data.success) {
                setNewAdminMsg("");
                toast.success("Message sent to user.");
                fetchMessages(); // Refresh thread

                // Send email notification
                const userEmail = selectedUser.notificationEmail || selectedUser.email || selectedUser.mobileEmail;
                if (userEmail && userEmail.includes('@')) {
                    const { notifyNewAdminMessage } = await import('@/lib/emailService');
                    notifyNewAdminMessage({
                        candidateName: selectedUser.name,
                        candidateEmail: userEmail,
                        messageSnippet: newAdminMsg.trim()
                    }).catch(e => console.error("Admin msg email failed", e));
                }
            } else {
                toast.error(data.error);
            }
        } catch (error: any) {
             toast.error("Failed to send message");
        }
    };
 
    const markMessagesAsRead = async (userId: string) => {
        try {
            const threadRef = collection(db, "admin_messages", userId, "thread");
            // Use single where clause to avoid needing a composite index.
            // Filter readByAdmin client-side.
            const q = query(threadRef, where("from", "==", "user"));
            const snap = await getDocs(q);
 
            if (snap.empty) return;
 
            // Filter client-side: only docs where readByAdmin is not already true
            const unreadDocs = snap.docs.filter(d => d.data().readByAdmin !== true);
            if (unreadDocs.length === 0) return;
 
            const batch = writeBatch(db);
            unreadDocs.forEach(d => {
                batch.update(d.ref, { readByAdmin: true });
            });
            await batch.commit();
        } catch (e) {
            console.error("Failed to mark messages as read", e);
        }
    };
 
    // Auto-mark messages as read when admin opens the tab
    useEffect(() => {
        if (selectedUser && activeDetailTab === 'messages') {
            markMessagesAsRead(selectedUser.id);
        }
    }, [selectedUser?.id, activeDetailTab]);


    const openDetails = async (u: PendingUser, tab: 'biodata' | 'messages' = 'biodata') => {
        setSelectedUser(u);
        setAdminComment(u.adminMessage || "");
        setActiveDetailTab(tab);

        try {
            const token = localStorage.getItem('admin_auth_token');
            const res = await fetch(`/api/admin/user-media?userId=${u.id}`, {
                headers: { 'Authorization': token || '' }
            });
            const data = await res.json();
            if (data) {
                setSelectedUser(prev => prev && prev.id === u.id ? { 
                    ...prev, 
                    videoIntroUrl: data.videoIntroUrl || prev.videoIntroUrl, 
                    voiceIntroUrl: data.voiceIntroUrl || prev.voiceIntroUrl,
                    itsImageUrl: data.itsImageUrl || prev.itsImageUrl,
                    libasImageUrl: data.libasImageUrl || prev.libasImageUrl,
                    selfieImageUrl: data.selfieImageUrl || prev.selfieImageUrl,
                    selfieUrl: data.selfieUrl || prev.selfieUrl
                } : prev);
            }
        } catch (e) {
            console.error('Failed to fetch heavy media', e);
        }
    };
    const closeDetails = () => { setSelectedUser(null); setAdminComment(""); };

    const getStatusColor = (status: string) => {
        if (!status || status === 'pending_verification' || status === 'pending') return 'bg-orange-50 text-orange-700 border-orange-200';
        if (status === 'verified' || status === 'approved') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
        if (status === 'rejected') return 'bg-rose-50 text-rose-700 border-rose-200';
        if (status === 'hold') return 'bg-yellow-50 text-yellow-700 border-yellow-200';
        if (status === 'archived') return 'bg-gray-700 text-white border-gray-600';
        return 'bg-gray-50 text-gray-700 border-gray-200';
    };

    const getStatusLabel = (status: string) => {
        if (!status || status === 'pending_verification' || status === 'pending') return 'Pending Verification';
        if (status === 'under_review') return 'Under Review';
        if (status === 'verified') return 'Verified';
        if (status === 'approved') return 'Approved';
        if (status === 'rejected') return 'Rejected';
        if (status === 'hold') return '⏸ On Hold';
        if (status === 'archived') return '🗄 Archived';
        return status;
    };

    return (
        <div className="min-h-screen bg-gray-50 flex flex-col p-3 sm:p-5 text-[#881337] md:px-10">
            <div className="max-w-[1400px] w-full mx-auto">
                {/* Row 1: Unified Admin Command Bar (Search + Live Stats + Feature Controls + Directory) */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 mb-3">
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                        <div className="relative flex-1 max-w-md">
                            <input
                                type="text"
                                placeholder="Search candidates by name, ITS, city..."
                                value={localSearchQuery}
                                onChange={(e) => setLocalSearchQuery(e.target.value)}
                                className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2 text-xs sm:text-sm outline-none focus:ring-2 focus:ring-[#881337] transition-all shadow-2xs"
                            />
                        </div>
                        <button
                            type="button"
                            onClick={() => setShowFeatureControls(!showFeatureControls)}
                            className={`px-3 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 border shadow-2xs shrink-0 cursor-pointer ${
                                showFeatureControls
                                    ? 'bg-[#881337] text-white border-[#881337]'
                                    : 'bg-white text-[#881337] border-rose-200 hover:bg-rose-50'
                            }`}
                            title="Open Chat • SoulSync 8PM • Fuel Tech QR"
                        >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Controls</span>
                            {showFeatureControls ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>
                        <button
                            type="button"
                            onClick={() => router.push('/admin/users')}
                            className="px-3 py-2 rounded-xl text-xs font-black bg-rose-50 text-[#881337] border border-rose-200 hover:bg-rose-100 transition-all flex items-center gap-1 shrink-0 cursor-pointer"
                            title="Open Full Users Directory"
                        >
                            <Users className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Directory</span>
                        </button>
                    </div>

                    {/* Compact Live Metrics Pills */}
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                        <span className="inline-flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-xl text-[11px] font-black text-emerald-800 shrink-0">
                            <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping" />
                            {analytics.liveCount} Live
                        </span>
                        <span className="bg-white border border-gray-200 px-2.5 py-1 rounded-xl text-[11px] font-black text-gray-700 shrink-0">
                            {analytics.totalUsers} Total
                        </span>
                        <span className="bg-orange-50 border border-orange-200 px-2.5 py-1 rounded-xl text-[11px] font-black text-orange-800 shrink-0">
                            {analytics.pendingCount} Pending
                        </span>
                        <span className="bg-yellow-50 border border-yellow-200 px-2.5 py-1 rounded-xl text-[11px] font-black text-yellow-800 shrink-0">
                            {analytics.holdCount} Hold
                        </span>
                        <span className="bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-xl text-[11px] font-black text-emerald-800 shrink-0">
                            {analytics.acceptedRatio}% Match
                        </span>
                    </div>
                </div>

                {/* Collapsible Feature Controls Drawer */}
                {showFeatureControls && (
                    <div className="mb-4 space-y-3 animate-in fade-in duration-200">
                        <OpenChatController />
                        <SoulSyncController />
                        <CoffeeController />
                    </div>
                )}

                {/* Row 2: Clean Single-Row Main Tabs (All 6 fit without clipping) */}
                <div className="flex items-center gap-1 mb-4 border-b border-gray-200 overflow-x-auto whitespace-nowrap no-scrollbar">
                    <button
                        onClick={() => setActiveMainTab('firestore')}
                        className={`py-2.5 px-3 sm:px-4 text-xs font-black uppercase tracking-wider transition-all relative flex items-center gap-1.5 shrink-0 cursor-pointer ${activeMainTab === 'firestore' ? 'text-[#881337]' : 'text-gray-400 hover:text-gray-600'}`}
                    >
                        <Database className="w-3.5 h-3.5" />
                        <span>Candidates</span>
                        {activeMainTab === 'firestore' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#881337] rounded-full" />}
                    </button>
                    <button
                        onClick={() => setActiveMainTab('push')}
                        className={`py-2.5 px-3 sm:px-4 text-xs font-black uppercase tracking-wider transition-all relative flex items-center gap-1.5 shrink-0 cursor-pointer ${activeMainTab === 'push' ? 'text-[#881337]' : 'text-gray-400 hover:text-gray-600'}`}
                    >
                        <Bell className="w-3.5 h-3.5" />
                        <span>Push</span>
                        {activeMainTab === 'push' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#881337] rounded-full" />}
                    </button>
                    <button
                        onClick={() => setActiveMainTab('broadcast')}
                        className={`py-2.5 px-3 sm:px-4 text-xs font-black uppercase tracking-wider transition-all relative flex items-center gap-1.5 shrink-0 cursor-pointer ${activeMainTab === 'broadcast' ? 'text-[#881337]' : 'text-gray-400 hover:text-gray-600'}`}
                    >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Email</span>
                        {activeMainTab === 'broadcast' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#881337] rounded-full" />}
                    </button>
                    <button
                        onClick={() => setActiveMainTab('auth')}
                        className={`py-2.5 px-3 sm:px-4 text-xs font-black uppercase tracking-wider transition-all relative flex items-center gap-1.5 shrink-0 cursor-pointer ${activeMainTab === 'auth' ? 'text-[#881337]' : 'text-gray-400 hover:text-gray-600'}`}
                    >
                        <Users className="w-3.5 h-3.5" />
                        <span>Auth</span>
                        {activeMainTab === 'auth' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#881337] rounded-full" />}
                    </button>
                    <button
                        onClick={() => setActiveMainTab('sms')}
                        className={`py-2.5 px-3 sm:px-4 text-xs font-black uppercase tracking-wider transition-all relative flex items-center gap-1.5 shrink-0 cursor-pointer ${activeMainTab === 'sms' ? 'text-[#881337]' : 'text-gray-400 hover:text-gray-600'}`}
                    >
                        <Smartphone className="w-3.5 h-3.5" />
                        <span>SMS</span>
                        {activeMainTab === 'sms' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#881337] rounded-full" />}
                    </button>
                    <button
                        onClick={() => setActiveMainTab('audit')}
                        className={`py-2.5 px-3 sm:px-4 text-xs font-black uppercase tracking-wider transition-all relative flex items-center gap-1.5 shrink-0 cursor-pointer ${activeMainTab === 'audit' ? 'text-[#881337]' : 'text-gray-400 hover:text-gray-600'}`}
                    >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>Audit Logs</span>
                        {activeMainTab === 'audit' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#881337] rounded-full" />}
                    </button>
                    <button
                        onClick={() => setActiveMainTab('notifications')}
                        className={`py-2.5 px-3 sm:px-4 text-xs font-black uppercase tracking-wider transition-all relative flex items-center gap-1.5 shrink-0 cursor-pointer ${activeMainTab === 'notifications' ? 'text-[#881337]' : 'text-gray-400 hover:text-gray-600'}`}
                    >
                        <Bell className="w-3.5 h-3.5" />
                        <span>Admin Alerts</span>
                        {activeMainTab === 'notifications' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#881337] rounded-full" />}
                    </button>
                    <button
                        onClick={() => setActiveMainTab('recent_comms')}
                        className={`py-2.5 px-3 sm:px-4 text-xs font-black uppercase tracking-wider transition-all relative flex items-center gap-1.5 shrink-0 cursor-pointer ${activeMainTab === 'recent_comms' ? 'text-[#881337]' : 'text-gray-400 hover:text-gray-600'}`}
                    >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Recent Chats</span>
                        {newChatsCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-emerald-500 text-white animate-pulse">
                                {newChatsCount}
                            </span>
                        )}
                        {activeMainTab === 'recent_comms' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#881337] rounded-full" />}
                    </button>
                    <button
                        onClick={() => {
                            setActiveMainTab('reviews');
                            setLoadingReviews(true);
                            const token = localStorage.getItem('admin_auth_token') || '';
                            fetch('/api/admin/reviews', { headers: { Authorization: token } })
                                .then(r => r.json())
                                .then(d => { if (d?.success && Array.isArray(d.reviews)) setAdminReviews(d.reviews); })
                                .catch(() => {})
                                .finally(() => setLoadingReviews(false));
                        }}
                        className={`py-2.5 px-3 sm:px-4 text-xs font-black uppercase tracking-wider transition-all relative flex items-center gap-1.5 shrink-0 cursor-pointer ${activeMainTab === 'reviews' ? 'text-[#881337]' : 'text-gray-400 hover:text-gray-600'}`}
                    >
                        <span>⭐ Reviews</span>
                        {activeMainTab === 'reviews' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#881337] rounded-full" />}
                    </button>
                </div>

                {/* Full-screen Detail View */}
                {selectedUser && (
                    <div className="fixed inset-0 z-[100] bg-gray-50 flex flex-col overflow-y-auto w-full h-full text-left">
                        <div className="bg-white px-6 py-4 shadow-sm sticky top-0 z-10 flex items-center gap-4 border-b border-gray-100">
                            <button onClick={closeDetails} className="text-gray-500 hover:text-[#881337] flex items-center gap-2 font-bold px-3 py-1.5 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors">
                                ← Back to Grid
                            </button>
                            <div className="flex-1">
                                <h2 className="text-xl font-bold text-[#881337]">{selectedUser.name}</h2>
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${getStatusColor(selectedUser.status)}`}>{getStatusLabel(selectedUser.status)}</span>
                            </div>
                            <div className="flex gap-2 items-center">
                                <button onClick={() => setActiveDetailTab('biodata')} className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors ${activeDetailTab === 'biodata' ? 'bg-[#881337] text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>Biodata</button>
                                <button onClick={() => setActiveDetailTab('messages')} className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 ${activeDetailTab === 'messages' ? 'bg-[#881337] text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                                    <MessageCircle className="w-3.5 h-3.5" /> Messages {adminMessages.length > 0 && <span className="bg-rose-500 text-white rounded-full px-1.5 text-[9px]">{adminMessages.length}</span>}
                                </button>

                                {/* Right Top Close Button */}
                                <button
                                    onClick={closeDetails}
                                    className="ml-2 w-10 h-10 flex items-center justify-center bg-rose-50 text-[#881337] rounded-full hover:bg-rose-100 transition-all border border-rose-100 shadow-sm"
                                    title="Close details"
                                >
                                    <XCircle className="w-6 h-6" />
                                </button>
                            </div>
                        </div>

                        <div className="p-6 md:p-10 max-w-5xl mx-auto w-full">
                            {/* ── BIODATA TAB ── */}
                            {activeDetailTab === 'biodata' && (
                                <>
                                    <h3 className="text-2xl font-bold mb-6 text-[#881337] border-b pb-2">Complete Biodata</h3>
                                    <div className="grid grid-cols-2 gap-4 mb-4 text-sm bg-white p-4 rounded-xl border border-gray-100 shadow-sm">
                                        <div><p className="text-gray-500 uppercase text-[10px] font-bold">ITS Number</p><p className="font-medium text-[#881337]">{selectedUser.itsNumber || selectedUser.ejamaatId || "Not set"}</p></div>
                                        <div><p className="text-gray-500 uppercase text-[10px] font-bold">DOB</p><p className="font-medium text-gray-800">{selectedUser.dob || "N/A"}</p></div>
                                        <div><p className="text-gray-500 uppercase text-[10px] font-bold">Gender & Height</p><p className="font-medium text-gray-800 capitalize">{selectedUser.gender || "N/A"} • {selectedUser.heightFeet ? `${selectedUser.heightFeet}' ${selectedUser.heightInch}"` : "N/A"}</p></div>
                                        <div><p className="text-gray-500 uppercase text-[10px] font-bold">Marital Status</p><p className="font-medium text-gray-800 capitalize">{selectedUser.maritalStatus || "Single"}</p></div>
                                        <div><p className="text-gray-500 uppercase text-[10px] font-bold">Jamaat</p><p className="font-medium text-gray-800">{selectedUser.jamaat}</p></div>
                                         <div><p className="text-gray-500 uppercase text-[10px] font-bold">Location</p><p className="font-medium text-gray-800">{selectedUser.location || selectedUser.hizratLocation}</p></div>
                                        <div><p className="text-gray-500 uppercase text-[10px] font-bold">Mobile</p><p className="font-medium text-gray-800">{selectedUser.mobile || selectedUser.mobileNumber || "Not set"}</p></div>
                                        <div><p className="text-gray-500 uppercase text-[10px] font-bold">Email</p><p className="font-medium text-gray-800">{selectedUser.email || "Not set"}</p></div>
                                        <div className="col-span-2"><p className="text-gray-500 uppercase text-[10px] font-bold">Education</p><p className="font-medium text-gray-800">{selectedUser.completedUpto || "N/A"} — {selectedUser.educationDetails || "No details"}</p></div>
                                        <div className="col-span-2"><p className="text-gray-500 uppercase text-[10px] font-bold">Profession</p><p className="font-medium text-gray-800">{selectedUser.professionType || "N/A"} — {selectedUser.serviceType || "N/A"}</p></div>
                                        <div className="col-span-2"><p className="text-gray-500 uppercase text-[10px] font-bold">Parents</p><p className="font-medium text-gray-800 text-xs">Father: {selectedUser.fatherName || "N/A"} | Mother: {selectedUser.motherName || "N/A"}</p></div>
                                        <div className="col-span-2"><p className="text-gray-500 uppercase text-[10px] font-bold">Bio</p><p className="font-medium text-gray-800 italic">{selectedUser.bio || "None"}</p></div>
                                        <div className="col-span-2"><p className="text-gray-500 uppercase text-[10px] font-bold">Partner Qualities</p><p className="font-medium text-gray-800 text-xs">{selectedUser.partnerQualities || "None"}</p></div>
                                    </div>

                                    <div className="flex gap-4 mb-6">
                                        {selectedUser.itsImageUrl && (
                                            <div className="flex-1">
                                                <div className="flex items-center gap-2 mb-1">
                                                    <p className="text-xs font-bold text-gray-500">ITS Card / Photo</p>
                                                    {selectedUser.status === 'pending_verification' && (
                                                        <span className="bg-amber-100 text-amber-700 border border-amber-200 text-[10px] font-bold px-2 py-0.5 rounded-full">🔄 Re-submitted — Pending Re-verification</span>
                                                    )}
                                                </div>
                                                <div
                                                    className="w-full h-48 bg-gray-100 rounded-xl overflow-hidden border-2 border-amber-300 shadow cursor-pointer hover:opacity-90 transition-opacity"
                                                    onClick={() => setFullscreenImage(selectedUser.itsImageUrl)}
                                                >
                                                    <img src={selectedUser.itsImageUrl} alt="ITS Doc" className="w-full h-full object-contain" loading="lazy" />
                                                </div>
                                            </div>
                                        )}
                                        {selectedUser.libasImageUrl && (
                                            <div className="flex-1">
                                                <p className="text-xs font-bold text-gray-500 mb-1">Libas Photo</p>
                                                <div
                                                    className="w-full h-48 bg-gray-100 rounded-xl overflow-hidden border border-gray-200 cursor-pointer hover:opacity-90 transition-opacity"
                                                    onClick={() => setFullscreenImage(selectedUser.libasImageUrl)}
                                                >
                                                    <img src={selectedUser.libasImageUrl} alt="Libas Photo" className="w-full h-full object-cover" loading="lazy" />
                                                </div>
                                            </div>
                                        )}
                                        {(selectedUser.selfieImageUrl || selectedUser.selfieUrl) && (
                                            <div className="flex-1">
                                                <div className="flex items-center justify-between mb-1">
                                                    <div className="flex items-center gap-2">
                                                        <p className="text-xs font-bold text-blue-600 uppercase tracking-tight">Selfie Verification</p>
                                                        {selectedUser.selfieStatus === 'pending' && <span className="bg-blue-100 text-blue-700 text-[9px] font-black px-2 py-0.5 rounded-full animate-pulse uppercase">PENDING REVIEW</span>}
                                                        {(selectedUser.isPhotoVerified || selectedUser.selfieStatus === 'verified') && <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />}
                                                        {selectedUser.selfieStatus === 'rejected' && <span className="bg-rose-100 text-rose-700 text-[9px] font-black px-2 py-0.5 rounded-full uppercase">REJECTED</span>}
                                                    </div>
                                                    <button 
                                                        onClick={() => handleDeleteSelfie(selectedUser.id)}
                                                        title="Delete Selfie"
                                                        className="text-gray-400 hover:text-rose-600 transition-colors p-1"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                                <div
                                                    className="w-full h-48 bg-gray-100 rounded-xl overflow-hidden border-2 border-blue-200 shadow cursor-pointer hover:opacity-90 transition-opacity"
                                                    onClick={() => setFullscreenImage(selectedUser.selfieImageUrl || selectedUser.selfieUrl)}
                                                >
                                                    <img src={selectedUser.selfieImageUrl || selectedUser.selfieUrl} alt="Selfie" className="w-full h-full object-cover" loading="lazy" />
                                                </div>
                                                {/* Direct Action Buttons Right on Selfie Card */}
                                                <div className="flex gap-2 mt-2">
                                                    <button
                                                        onClick={() => handleVerifySelfie(selectedUser.id, false)}
                                                        className="flex-1 py-2 bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 font-black text-xs rounded-xl transition-all shadow-xs flex items-center justify-center gap-1 active:scale-95"
                                                        title="Reject candidate's selfie"
                                                    >
                                                        ✕ Reject Selfie
                                                    </button>
                                                    <button
                                                        onClick={() => handleVerifySelfie(selectedUser.id, true)}
                                                        className="flex-1 py-2 bg-blue-600 text-white hover:bg-blue-700 font-black text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-1 active:scale-95"
                                                        title="Approve candidate's selfie"
                                                    >
                                                        <ShieldCheck className="w-3.5 h-3.5" /> Approve Selfie
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* Dedicated Selfie Action Panel */}
                                    {(selectedUser.selfieImageUrl || selectedUser.selfieUrl) && (
                                        <div className={`border p-4 rounded-2xl mb-4 flex flex-col md:flex-row items-center justify-between gap-4 transition-all shadow-xs ${
                                            selectedUser.selfieStatus === 'pending'
                                                ? 'bg-blue-50/90 border-blue-200'
                                                : (selectedUser.isPhotoVerified || selectedUser.selfieStatus === 'verified'
                                                    ? 'bg-emerald-50/90 border-emerald-200'
                                                    : 'bg-rose-50/90 border-rose-200')
                                        }`}>
                                            <div className="flex items-center gap-3">
                                                <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                                                    selectedUser.selfieStatus === 'pending'
                                                        ? 'bg-blue-100 text-blue-600 animate-pulse'
                                                        : (selectedUser.isPhotoVerified || selectedUser.selfieStatus === 'verified'
                                                            ? 'bg-emerald-100 text-emerald-600'
                                                            : 'bg-rose-100 text-rose-600')
                                                }`}>
                                                    <Camera size={20} />
                                                </div>
                                                <div>
                                                    <p className="text-xs font-black uppercase text-gray-900">
                                                        {selectedUser.selfieStatus === 'pending'
                                                            ? '⚡ Selfie Verification: Pending Review'
                                                            : (selectedUser.isPhotoVerified || selectedUser.selfieStatus === 'verified'
                                                                ? '✓ Selfie Photo Verified & Approved'
                                                                : '✕ Selfie Photo Rejected')}
                                                    </p>
                                                    <p className="text-[10px] text-gray-600">
                                                        Compare the live selfie with the Libas photo to verify physical identity.
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex gap-2">
                                                <button 
                                                    onClick={() => handleVerifySelfie(selectedUser.id, false)}
                                                    className="px-4 py-2 bg-white text-rose-600 border border-rose-200 font-bold text-xs rounded-xl hover:bg-rose-50 transition-all active:scale-95"
                                                >
                                                    Reject Selfie
                                                </button>
                                                <button 
                                                    onClick={() => handleVerifySelfie(selectedUser.id, true)}
                                                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-md flex items-center gap-2 transition-all active:scale-95"
                                                >
                                                    <ShieldCheck size={14} /> Approve Selfie
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    {/* Video Handshake Section */}
                                    {selectedUser.videoIntroUrl && (
                                        <div className="bg-amber-50 border border-amber-100 p-6 rounded-2xl mb-6 flex flex-col gap-4">
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-10 h-10 bg-amber-100 text-amber-600 rounded-xl flex items-center justify-center">
                                                        <Video size={20} />
                                                    </div>
                                                    <div>
                                                        <p className="text-xs font-black text-amber-900 uppercase">Video Handshake (Digital Greeting)</p>
                                                        <p className="text-[10px] text-amber-600">Check for face clarity, respectful content, and community tone.</p>
                                                    </div>
                                                </div>
                                                {selectedUser.videoStatus && (
                                                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${selectedUser.videoStatus === 'verified' ? 'bg-emerald-50 text-emerald-600 border-emerald-200' : 'bg-rose-50 text-rose-600 border-rose-200'}`}>
                                                        {selectedUser.videoStatus}
                                                    </span>
                                                )}
                                            </div>

                                            <div className="max-w-md mx-auto w-full aspect-video rounded-xl overflow-hidden shadow-2xl border-4 border-white">
                                                <video src={selectedUser.videoIntroUrl} controls className="w-full h-full object-cover" />
                                            </div>

                                            {selectedUser.videoStatus !== 'verified' && (
                                                <div className="flex gap-3 justify-center mt-2">
                                                    <button 
                                                        onClick={() => handleVerifyVideoHandshake(selectedUser.id, false)}
                                                        className="px-6 py-2.5 bg-white text-rose-600 border border-rose-200 font-black text-[10px] uppercase tracking-wider rounded-xl hover:bg-rose-50 transition-all"
                                                    >
                                                        Reject Video
                                                    </button>
                                                    <button 
                                                        onClick={() => handleVerifyVideoHandshake(selectedUser.id, true)}
                                                        className="px-6 py-2.5 bg-amber-500 text-white font-black text-[10px] uppercase tracking-wider rounded-xl hover:bg-amber-600 shadow-lg shadow-amber-900/20 flex items-center gap-2 transition-all active:scale-95"
                                                    >
                                                        <ShieldCheck size={14} /> Approve Handshake
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* Admin Action Panel */}
                                    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 flex flex-col gap-3">
                                        <h4 className="font-bold text-[#881337] text-sm uppercase tracking-wide">Admin Note / Message to User</h4>
                                        <p className="text-xs text-gray-500">This message will display as a banner to the user in their dashboard and biodata form. It will also appear in their message thread.</p>
                                        <textarea
                                            value={adminComment}
                                            onChange={(e) => setAdminComment(e.target.value)}
                                            placeholder="e.g. Please upload a clearer ITS photo in proper lighting."
                                            className="w-full p-3 border border-gray-200 bg-gray-50 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-[#881337] resize-none h-20"
                                        />
                                        <div className="flex flex-wrap gap-3 justify-end mt-2">
                                            {/* HOLD */}
                                            <button
                                                onClick={() => {
                                                    const defaultHoldMsg = "Thank you for your registration! To complete the verification and approval process, please re-upload your own ITS Card. Once done please let admin know for the same by messaging here to the admin.\n\nતમારા રજીસ્ટ્રેશન બદલ આભાર! વેરિફિકેશન અને એપ્રૂવલ પ્રક્રિયા પૂર્ણ કરવા માટે, કૃપા કરીને તમારું પોતાનું ITS કાર્ડ ફરીથી અપલોડ કરો. થઈ જાય એટલે કૃપા કરીને અહીં એડમિનને મેસેજ કરીને જાણ કરો.";
                                                    handleStatusMove(selectedUser.id, 'hold', adminComment.trim() || defaultHoldMsg);
                                                    closeDetails();
                                                }}
                                                className="px-5 py-2.5 bg-yellow-500 hover:bg-yellow-600 text-white font-bold text-sm rounded-xl transition-colors shadow-sm flex items-center gap-2"
                                            >
                                                <PauseCircle className="w-4 h-4" /> Put on Hold
                                            </button>
                                            {/* VERIFY / ACCEPT */}
                                            {selectedUser.status !== 'approved' && selectedUser.status !== 'verified' && (
                                                <button onClick={() => { handleStatusMove(selectedUser.id, 'verified', adminComment); closeDetails(); }} className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl transition-colors shadow-sm flex items-center gap-2">
                                                    <CheckCircle className="w-4 h-4" /> Verify / Accept
                                                </button>
                                            )}
                                            {selectedUser.status === 'verified' && (
                                                <button onClick={() => { handleStatusMove(selectedUser.id, 'approved', adminComment); closeDetails(); }} className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-xl transition-colors shadow-sm">Final Approve</button>
                                            )}
                                            {/* REJECT */}
                                            {selectedUser.status !== 'rejected' && (
                                                <button onClick={() => { handleStatusMove(selectedUser.id, 'rejected', adminComment); closeDetails(); }} className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm rounded-xl transition-colors shadow-sm flex items-center gap-2">
                                                    <XCircle className="w-4 h-4" /> Reject Profile
                                                </button>
                                            )}
                                            {/* ARCHIVE */}
                                            {selectedUser.status !== 'archived' ? (
                                                <button
                                                    onClick={() => {
                                                        if (confirm(`Archive ${selectedUser.name}'s profile? They will no longer be able to log in.`)) {
                                                            handleStatusMove(selectedUser.id, 'archived', 'Your profile has been archived by the administration. Please contact support for further assistance.');
                                                            closeDetails();
                                                        }
                                                    }}
                                                    className="px-5 py-2.5 bg-gray-700 hover:bg-gray-800 text-white font-bold text-sm rounded-xl transition-colors shadow-sm flex items-center gap-2"
                                                >
                                                    <Archive className="w-4 h-4" /> Archive Profile
                                                </button>
                                            ) : (
                                                <button
                                                    onClick={() => { handleStatusMove(selectedUser.id, 'pending', 'Your profile has been restored. Please log in to continue.'); closeDetails(); }}
                                                    className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-xl transition-colors shadow-sm flex items-center gap-2"
                                                >
                                                    <CheckCircle className="w-4 h-4" /> Restore Profile
                                                </button>
                                            )}
                                            <button onClick={closeDetails} className="px-5 py-2.5 bg-gray-100 text-gray-700 font-bold text-sm hover:bg-gray-200 rounded-xl transition-colors">Close</button>
                                            
                                            <div className="w-full h-px bg-gray-100 my-2" />
                                            
                                            <div className="flex gap-3 justify-end w-full flex-wrap">
                                                {/* Impersonate / Assume Identity */}
                                                <button
                                                    onClick={() => impersonateUser(selectedUser.id, selectedUser.email || selectedUser.notificationEmail || 'user@example.com')}
                                                    className="px-5 py-2.5 bg-[#D4AF37] hover:bg-[#c29e2f] text-white font-bold text-sm rounded-xl transition-colors shadow-md flex items-center gap-2"
                                                    title="Log in as this user to see their view of the app"
                                                >
                                                    <User className="w-4 h-4" /> Assume Identity (Login as User)
                                                </button>
                                                <button
                                                    onClick={() => handleDeleteUser(selectedUser.id, selectedUser.name)}
                                                    className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-sm rounded-xl transition-colors shadow-md flex items-center gap-2"
                                                >
                                                    <Trash2 className="w-4 h-4" /> Delete Profile Completely
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </>
                            )}

                            {/* ── MESSAGES TAB ── */}
                            {activeDetailTab === 'messages' && (
                                <div className="flex flex-col h-full">
                                    <h3 className="text-xl font-bold mb-4 text-[#881337] border-b pb-2 flex items-center gap-2">
                                        <MessageCircle className="w-5 h-5" /> Message Thread with {selectedUser.name}
                                    </h3>
                                    <div className="flex flex-col gap-3 mb-4 min-h-[300px] max-h-[500px] overflow-y-auto bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
                                        {adminMessages.length === 0 && (
                                            <div className="text-center text-gray-400 text-sm pt-10">No messages yet. Send a message below.</div>
                                        )}
                                        {adminMessages.map(msg => (
                                            <div key={msg.id} className={`flex ${msg.from === 'admin' ? 'justify-end' : 'justify-start'}`}>
                                                <div className={`max-w-[75%] px-4 py-2.5 rounded-2xl text-sm shadow-sm ${msg.from === 'admin' ? 'bg-[#881337] text-white rounded-br-sm' : 'bg-gray-100 text-gray-800 rounded-bl-sm'}`}>
                                                    <p className="font-semibold text-[10px] uppercase mb-1 opacity-70">{msg.from === 'admin' ? 'Admin' : selectedUser.name}</p>
                                                    <p>{msg.text}</p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                    <div className="flex gap-3">
                                        <input
                                            type="text"
                                            value={newAdminMsg}
                                            onChange={(e) => setNewAdminMsg(e.target.value)}
                                            onKeyDown={(e) => { if (e.key === 'Enter') handleSendAdminMessage(); }}
                                            placeholder="Type a message to the user..."
                                            className="flex-1 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#881337] bg-gray-50"
                                        />
                                        <button onClick={handleSendAdminMessage} className="bg-[#881337] text-white px-5 py-3 rounded-xl font-bold text-sm hover:bg-rose-900 transition-colors flex items-center gap-2 shadow-sm">
                                            <Send className="w-4 h-4" /> Send
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {loading && allUsers.length === 0 ? (
                    <div className="flex flex-col items-center justify-center p-24 text-gray-500 font-bold">
                        <div className="w-12 h-12 border-4 border-rose-100 border-t-rose-900 rounded-full animate-spin mb-4" />
                        <p className="animate-pulse tracking-widest uppercase text-xs">Scanning database identities...</p>
                    </div>
                ) : (
                    activeMainTab === 'firestore' ? (
                        <>
                        {/* 1-Tap Admin Section Navigator */}
                        {(() => {
                            const pendingSelfiesCount = allUsers.filter(u => (u.selfieImageUrl || u.selfieUrl) && u.selfieStatus === 'pending').length;
                            const pendingVideosCount = allUsers.filter(u => u.videoIntroUrl && u.videoStatus === 'pending').length;
                            return (
                                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 mb-4">
                                    <button
                                        onClick={() => setAdminSection('pipeline')}
                                        className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 shrink-0 cursor-pointer border ${
                                            adminSection === 'pipeline'
                                                ? 'bg-[#881337] text-white border-[#881337] shadow-sm'
                                                : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                                        }`}
                                    >
                                        <span>📋 Approval Pipeline</span>
                                        {genderCounts.pendingTotal > 0 && (
                                            <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black ${adminSection === 'pipeline' ? 'bg-amber-400 text-rose-950' : 'bg-amber-100 text-amber-800'}`}>
                                                {genderCounts.pendingTotal}
                                            </span>
                                        )}
                                    </button>

                                    <button
                                        onClick={() => setAdminSection('selfie')}
                                        className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 shrink-0 cursor-pointer border ${
                                            adminSection === 'selfie'
                                                ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                                                : 'bg-white text-gray-700 border-gray-200 hover:bg-blue-50'
                                        }`}
                                    >
                                        <Camera className="w-3.5 h-3.5" />
                                        <span>Selfie Queue</span>
                                        {pendingSelfiesCount > 0 && (
                                            <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black animate-pulse ${adminSection === 'selfie' ? 'bg-white text-blue-700' : 'bg-blue-100 text-blue-700'}`}>
                                                {pendingSelfiesCount}
                                            </span>
                                        )}
                                    </button>

                                    <button
                                        onClick={() => setAdminSection('latest')}
                                        className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 shrink-0 cursor-pointer border ${
                                            adminSection === 'latest'
                                                ? 'bg-[#881337] text-white border-[#881337] shadow-sm'
                                                : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                                        }`}
                                    >
                                        <span>🆕 Latest Joined</span>
                                        {pendingVideosCount > 0 && (
                                            <span className="bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded-full text-[9px] font-black">
                                                {pendingVideosCount} Vid
                                            </span>
                                        )}
                                    </button>
                                </div>
                            );
                        })()}

                        {/* ── LATEST CANDIDATES (ADMIN GRID VIEW) ── */}
                        {adminSection === 'latest' && (
                        <div className="mb-10">
                            <div className="flex items-center justify-between mb-4">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 bg-rose-50 text-[#881337] rounded-2xl flex items-center justify-center border border-rose-100 shadow-sm">
                                        <Users className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <h3 className="text-sm font-black text-gray-900 uppercase tracking-widest">Latest Registered Candidates</h3>
                                        <p className="text-[10px] text-gray-400 font-bold uppercase">Newest members joined recently</p>
                                    </div>
                                </div>
                                <button onClick={() => router.push('/admin/users')} className="text-[10px] font-black uppercase text-[#881337] hover:underline">View All →</button>
                            </div>
                            
                            <div className="flex gap-4 overflow-x-auto pb-4 -mx-2 px-2 scrollbar-hide">
                                {[...allUsers]
                                    .filter(u => u.gender?.toLowerCase() === filterGender)
                                    .sort((a, b) => getTimestamp(b.createdAt) - getTimestamp(a.createdAt))
                                    .slice(0, 10)
                                    .map(u => (
                                        <div 
                                            key={u.id} 
                                            onClick={() => openDetails(u)}
                                            className="min-w-[180px] bg-white rounded-3xl border border-gray-100 p-3 shadow-sm hover:shadow-md transition-all cursor-pointer group shrink-0"
                                        >
                                            <div className="relative mb-3">
                                                <div className="w-full h-24 rounded-2xl overflow-hidden bg-gray-50 border border-gray-100">
                                                    <img 
                                                        src={u.libasImageUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(u.name || 'User')}&background=random`} 
                                                        alt="" 
                                                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                                                        loading="lazy"
                                                        onError={(e) => {
                                                            (e.target as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${encodeURIComponent(u.name || 'User')}&background=random`;
                                                        }}
                                                    />
                                                </div>
                                                {u.isOnline && <div className="absolute top-1 right-1 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-white" />}
                                                {u.isPhotoVerified && <div className="absolute -bottom-1 -right-1 bg-blue-500 text-white p-0.5 rounded-full border-2 border-white"><ShieldCheck className="w-3 h-3" /></div>}
                                            </div>
                                            <p className="font-black text-[11px] text-gray-900 truncate mb-0.5">{u.name || 'Anonymous'}</p>
                                            <p className="text-[9px] text-gray-400 font-bold uppercase truncate">{u.location || u.jamaat || 'No Location'}</p>
                                            <div className="mt-2 flex items-center justify-between">
                                                <span className={`text-[8px] font-black px-1.5 py-0.5 rounded-full uppercase border ${getStatusColor(u.status)}`}>{getStatusLabel(u.status)}</span>
                                                <span className="text-[8px] font-bold text-gray-300">
                                                    {formatDate(u.createdAt)}
                                                </span>
                                            </div>
                                        </div>
                                    ))}
                            </div>
                        </div>
                        )}

                        {/* ── SELFIE VERIFICATION PIPELINE ── */}
                        {adminSection === 'selfie' && (() => {
                            const selfieQueue = allUsers.filter(u =>
                                (u.selfieImageUrl || u.selfieUrl) && u.selfieStatus === 'pending'
                            );
                            if (selfieQueue.length === 0) return (
                                <div className="bg-white rounded-3xl border border-gray-100 p-12 text-center mb-10">
                                    <Camera className="w-10 h-10 text-blue-300 mx-auto mb-3" />
                                    <p className="font-bold text-gray-700">All Caught Up!</p>
                                    <p className="text-xs text-gray-400 mt-1">No selfies currently pending review.</p>
                                </div>
                            );
                            return (
                                <div className="mb-10">
                                    <div className="flex items-center gap-3 mb-4">
                                        <div className="w-10 h-10 bg-blue-100 text-blue-600 rounded-2xl flex items-center justify-center">
                                            <Camera className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <h3 className="text-sm font-black text-gray-900 uppercase tracking-widest">Selfie Verification Queue</h3>
                                            <p className="text-[10px] text-blue-600 font-bold">{selfieQueue.length} selfie{selfieQueue.length > 1 ? 's' : ''} awaiting review</p>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                                        {selfieQueue.map(u => (
                                            <div key={u.id} className="bg-white rounded-3xl border-2 border-blue-100 shadow-sm overflow-hidden">
                                                <div className="flex gap-0">
                                                    {/* Selfie */}
                                                    <div className="flex-1 relative">
                                                        <p className="absolute top-2 left-2 z-10 bg-blue-600 text-white text-[9px] font-black px-2 py-0.5 rounded-full uppercase">Selfie</p>
                                                        <img
                                                            src={u.selfieImageUrl || u.selfieUrl}
                                                            alt="selfie"
                                                            className="w-full h-40 object-cover cursor-zoom-in"
                                                            onClick={() => setFullscreenImage(u.selfieImageUrl || u.selfieUrl)}
                                                        />
                                                    </div>
                                                    {/* Libas */}
                                                    {u.libasImageUrl && (
                                                        <div className="flex-1 relative">
                                                            <p className="absolute top-2 left-2 z-10 bg-gray-700 text-white text-[9px] font-black px-2 py-0.5 rounded-full uppercase">Libas</p>
                                                            <img
                                                                src={u.libasImageUrl}
                                                                alt="libas"
                                                                className="w-full h-40 object-cover cursor-zoom-in"
                                                                onClick={() => setFullscreenImage(u.libasImageUrl)}
                                                            />
                                                        </div>
                                                    )}
                                                </div>
                                                <div className="p-4">
                                                    <div className="flex items-center justify-between mb-3">
                                                        <div>
                                                            <p className="font-black text-sm text-gray-900">{u.name}</p>
                                                            <p className="text-[10px] text-gray-400 font-bold">{u.location || u.hizratLocation} · {u.itsNumber}</p>
                                                        </div>
                                                        <button
                                                            onClick={() => openDetails(u, 'biodata')}
                                                            className="text-[10px] text-blue-600 font-black uppercase hover:underline"
                                                        >
                                                            Full Profile →
                                                        </button>
                                                    </div>
                                                    <div className="flex gap-2">
                                                        <button
                                                            onClick={() => handleVerifySelfie(u.id, false)}
                                                            className="flex-1 py-2 bg-rose-50 text-rose-600 border border-rose-100 font-black text-[10px] rounded-xl uppercase hover:bg-rose-100"
                                                        >
                                                            Reject
                                                        </button>
                                                        <button
                                                            onClick={() => handleVerifySelfie(u.id, true)}
                                                            className="flex-1 py-2 bg-blue-600 text-white font-black text-[10px] rounded-xl uppercase hover:bg-blue-700 shadow-md shadow-blue-200 flex items-center justify-center gap-1"
                                                        >
                                                            <ShieldCheck className="w-3 h-3" /> Approve
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            );
                        })()}

                        {adminSection === 'pipeline' && (
                        <>
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 bg-white p-2 rounded-2xl border border-gray-100 shadow-sm">
                            <div className="flex items-center p-1 bg-gray-50 rounded-xl flex-wrap gap-1">
                                <button
                                    onClick={() => setActiveMainViewTab('complete')}
                                    className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-1.5 ${activeMainViewTab === 'complete' ? 'bg-[#881337] text-white shadow-md' : 'text-gray-500 hover:text-gray-800'}`}
                                >
                                    <span>All Pipeline</span>
                                    {genderCounts.pendingTotal > 0 && (
                                        <span className="bg-amber-400 text-amber-950 px-1.5 py-0.5 rounded-full text-[9px] font-black animate-pulse">
                                            {genderCounts.pendingTotal} Pending
                                        </span>
                                    )}
                                </button>
                                <button
                                    onClick={() => setActiveMainViewTab('pending')}
                                    className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-1.5 ${activeMainViewTab === 'pending' ? 'bg-amber-600 text-white shadow-md' : 'text-amber-800 hover:bg-amber-100/50'}`}
                                >
                                    <span>🚨 Needs Verification</span>
                                    {genderCounts.pendingTotal > 0 && (
                                        <span className="bg-white text-amber-800 px-1.5 py-0.5 rounded-full text-[9px] font-black">
                                            {genderCounts.pendingTotal}
                                        </span>
                                    )}
                                </button>
                                <button
                                    onClick={() => setActiveMainViewTab('verified_only')}
                                    className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${activeMainViewTab === 'verified_only' ? 'bg-[#881337] text-white shadow-md' : 'text-gray-500 hover:text-gray-800'}`}
                                >
                                    Verified Members
                                </button>
                                <button
                                    onClick={() => setActiveMainViewTab('incomplete')}
                                    className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${activeMainViewTab === 'incomplete' ? 'bg-[#881337] text-white shadow-md' : 'text-gray-500 hover:text-gray-800'}`}
                                >
                                    Incomplete Drafts
                                </button>
                                <button
                                    onClick={() => setActiveMainViewTab('hold')}
                                    className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-1.5 ${activeMainViewTab === 'hold' ? 'bg-yellow-600 text-white shadow-md' : 'text-gray-500 hover:text-gray-800'}`}
                                >
                                    Hold
                                    {allUsers.filter(u => u.status === 'hold' && u.isDeactivated !== true).length > 0 && (
                                        <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black ${activeMainViewTab === 'hold' ? 'bg-white text-yellow-700' : 'bg-yellow-100 text-yellow-800'}`}>
                                            {allUsers.filter(u => u.status === 'hold' && u.isDeactivated !== true).length}
                                        </span>
                                    )}
                                </button>
                                <button
                                    onClick={() => setActiveMainViewTab('deactivated')}
                                    className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-1.5 ${activeMainViewTab === 'deactivated' ? 'bg-gray-800 text-white shadow-md' : 'text-gray-500 hover:text-gray-800'}`}
                                >
                                    Deactivated
                                    {allUsers.filter(u => u.status === 'deactivated' || u.status === 'archived' || u.isDeactivated === true).length > 0 && (
                                        <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black ${activeMainViewTab === 'deactivated' ? 'bg-white text-gray-800' : 'bg-gray-200 text-gray-700'}`}>
                                            {allUsers.filter(u => u.status === 'deactivated' || u.status === 'archived' || u.isDeactivated === true).length}
                                        </span>
                                    )}
                                </button>
                            </div>

                            <div className="flex items-center px-4">
                                {(['male', 'female'] as const).map(g => (
                                    <button
                                        key={g}
                                        onClick={() => setFilterGender(g)}
                                        className={`py-4 px-6 text-[10px] font-black uppercase tracking-widest transition-all relative ${filterGender === g ? 'text-[#881337]' : 'text-gray-400 hover:text-gray-600'}`}
                                    >
                                        {g}s ({g === 'male' ? genderCounts.male : genderCounts.female})
                                        {filterGender === g && <div className="absolute bottom-0 left-0 right-0 h-1 bg-[#881337] rounded-full" />}
                                    </button>
                                ))}
                            </div>
                        </div>

                {/* Results count */}
                <p className="text-[10px] text-gray-400 font-bold mb-3 tracking-wide uppercase">
                    Showing {sortedUsers.length} {filterGender} profiles (Total: {analytics.totalUsers})
                </p>

                <div className="mb-4"><h2 className="text-xl font-bold font-serif uppercase tracking-widest text-[#881337]">Profile Approval Pipeline</h2></div>

                        <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
                            <div className="px-6 py-4 border-b border-gray-100 bg-gray-50 hidden md:grid grid-cols-12 gap-4 text-xs font-bold text-gray-500 uppercase tracking-wider">
                                <div className="col-span-3 cursor-pointer flex items-center gap-1 hover:text-[#881337]" onClick={() => setSortConfig(p => ({ key: 'name', direction: p.key === 'name' && p.direction === 'asc' ? 'desc' : 'asc' }))}>
                                    Profile / Name {sortConfig.key === 'name' && (sortConfig.direction === 'asc' ? '↑' : '↓')}
                                </div>
                                <div className="col-span-2 cursor-pointer flex items-center gap-1 hover:text-[#881337]" onClick={() => setSortConfig(p => ({ key: 'itsNumber', direction: p.key === 'itsNumber' && p.direction === 'asc' ? 'desc' : 'asc' }))}>
                                    ITS Number {sortConfig.key === 'itsNumber' && (sortConfig.direction === 'asc' ? '↑' : '↓')}
                                </div>
                                <div className="col-span-2 cursor-pointer flex items-center gap-1 hover:text-[#881337]" onClick={() => setSortConfig(p => ({ key: 'location', direction: p.key === 'location' && p.direction === 'asc' ? 'desc' : 'asc' }))}>
                                    Location {sortConfig.key === 'location' && (sortConfig.direction === 'asc' ? '↑' : '↓')}
                                </div>
                                <div className="col-span-1 cursor-pointer flex items-center gap-1 hover:text-[#881337]" onClick={() => setSortConfig(p => ({ key: 'status', direction: p.key === 'status' && p.direction === 'asc' ? 'desc' : 'asc' }))}>
                                    Status {sortConfig.key === 'status' && (sortConfig.direction === 'asc' ? '↑' : '↓')}
                                </div>
                                <div className="col-span-1 cursor-pointer flex items-center gap-1 hover:text-[#881337]" onClick={() => setSortConfig(p => ({ key: 'createdAt', direction: p.key === 'createdAt' && p.direction === 'asc' ? 'desc' : 'asc' }))}>
                                    Joined {sortConfig.key === 'createdAt' && (sortConfig.direction === 'asc' ? '↑' : '↓')}
                                </div>
                                <div className="col-span-3 text-right">Actions</div>
                            </div>
                            <div className="divide-y divide-gray-100">
                                {sortedUsers.slice(0, visibleCount).map((u, idx) => {
                                    const hasNewMsgs = (msgCounts[u.id]?.userMsgs || 0) > 0;
                                    const isRowPending = u.status === 'pending_verification' || u.selfieStatus === 'pending' || u.videoStatus === 'pending';
                                    return (
                                        <div key={u.id} className={`p-4 transition-colors group relative border-b border-gray-100 md:border-b-0 ${
                                            isRowPending 
                                                ? 'bg-gradient-to-r from-amber-50/90 via-orange-50/30 to-transparent border-l-4 border-l-amber-500 shadow-xs' 
                                                : 'hover:bg-gray-50'
                                        }`}>
                                            <div className="flex flex-col md:grid md:grid-cols-12 gap-3 md:gap-4 items-start md:items-center">
                                                
                                                {/* Profile Column */}
                                                <div className="md:col-span-3 flex items-center gap-3 w-full md:w-auto">
                                                    <div className="flex gap-1.5 relative">
                                                        <div 
                                                            className="w-12 h-12 rounded-lg overflow-hidden bg-gray-100 border border-gray-200 shadow-sm cursor-zoom-in hover:scale-105 transition-transform"
                                                            onClick={() => u.itsImageUrl && setFullscreenImage(u.itsImageUrl)}
                                                            title="Click to enlarge ITS Card"
                                                        >
                                                            <img 
                                                                src={u.itsImageUrl || '/placeholder-its.svg'} 
                                                                alt="ITS" 
                                                                className="w-full h-full object-cover"
                                                                loading="lazy"
                                                                onError={(e) => {
                                                                    const t = e.target as HTMLImageElement; t.onerror = null; t.src = '/placeholder-its.svg';
                                                                }}
                                                            />
                                                        </div>
                                                        <div 
                                                            className="w-12 h-12 rounded-lg overflow-hidden bg-gray-100 border border-gray-200 shadow-sm cursor-zoom-in hover:scale-105 transition-transform"
                                                            onClick={() => u.libasImageUrl && setFullscreenImage(u.libasImageUrl)}
                                                            title="Click to enlarge Libas Photo"
                                                        >
                                                            <img 
                                                                src={u.libasImageUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(u.name || 'User')}&background=random`} 
                                                                alt="Libas" 
                                                                className="w-full h-full object-cover"
                                                                loading="lazy"
                                                                onError={(e) => {
                                                                    (e.target as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${encodeURIComponent(u.name || 'User')}&background=random`;
                                                                }}
                                                            />
                                                        </div>
                                                        {u.isOnline && (
                                                            <div className="absolute -top-1 -left-1 w-3 h-3 bg-emerald-500 rounded-full border-2 border-white shadow-sm animate-pulse z-30" title="User is Online" />
                                                        )}
                                                        {u.isPhotoVerified && (
                                                            <div className="absolute -bottom-1 right-0 bg-emerald-500 text-white rounded-full p-0.5 border-2 border-white z-30">
                                                                <ShieldCheck className="w-2.5 h-2.5" />
                                                            </div>
                                                        )}
                                                    </div>
                                                    <div className="flex flex-col">
                                                        <div className="flex items-center gap-1.5 flex-wrap">
                                                            <p className="font-bold text-sm text-[#881337] truncate max-w-[140px]">{u.name}</p>
                                                            {(msgCounts[u.id]?.userMsgs || u.unreadMsgCountForAdmin || 0) > 0 && (
                                                                <span className="bg-rose-600 text-white text-[9px] font-black px-2 py-0.5 rounded-full animate-pulse flex items-center gap-1 shadow-xs" title="New Help Message from candidate">
                                                                    💬 {msgCounts[u.id]?.userMsgs || u.unreadMsgCountForAdmin} New
                                                                </span>
                                                            )}
                                                            {u.status === 'pending_verification' && (
                                                                <span className="bg-amber-500 text-white text-[9px] font-black px-2 py-0.5 rounded-full uppercase animate-pulse shadow-xs flex items-center gap-1" title="Profile verification requested">
                                                                    ⚠️ Action: Pending Verification
                                                                </span>
                                                            )}
                                                            {u.selfieStatus === 'pending' && (
                                                                <span className="bg-blue-100 text-blue-800 border border-blue-300 text-[8px] font-black px-1.5 py-0.5 rounded-full uppercase" title="Live selfie verification pending">
                                                                    Selfie
                                                                </span>
                                                            )}
                                                            {u.videoStatus === 'pending' && (
                                                                <span className="bg-purple-100 text-purple-800 border border-purple-300 text-[8px] font-black px-1.5 py-0.5 rounded-full uppercase" title="Video handshake verification pending">
                                                                    Video
                                                                </span>
                                                            )}
                                                        </div>
                                                        <p className="text-[10px] text-gray-400 font-bold uppercase">{u.gender || 'Unknown'}</p>
                                                    </div>
                                                </div>

                                                {/* Info Grid for Mobile (Middle section) */}
                                                <div className="grid grid-cols-2 gap-3 w-full md:hidden text-xs bg-gray-50/50 p-3 rounded-xl border border-gray-100">
                                                    <div>
                                                        <p className="text-gray-400 font-bold uppercase text-[9px] mb-0.5">ITS Number</p>
                                                        <p className="font-mono font-bold text-gray-700">{u.itsNumber}</p>
                                                    </div>
                                                    <div>
                                                        <p className="text-gray-400 font-bold uppercase text-[9px] mb-0.5">Status</p>
                                                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase border tracking-tighter ${getStatusColor(u.status)}`}>
                                                            {getStatusLabel(u.status)}
                                                        </span>
                                                    </div>
                                                    <div>
                                                        <p className="text-gray-400 font-bold uppercase text-[9px] mb-0.5">Location</p>
                                                        <p className="text-gray-700 font-bold truncate max-w-[120px]">{u.location || u.hizratLocation}</p>
                                                        <p className="text-gray-400 truncate text-[10px] max-w-[120px]">{u.jamaat}</p>
                                                    </div>
                                                    <div>
                                                        <p className="text-gray-400 font-bold uppercase text-[9px] mb-0.5">Joined Date</p>
                                                        <p className="text-gray-600 font-medium text-[11px]">
                                                            {formatDate(u.createdAt)}
                                                        </p>
                                                    </div>
                                                </div>

                                                {/* Desktop Columns (Hidden on mobile) */}
                                                <div className="hidden md:block md:col-span-2">
                                                    <span className="text-xs font-mono font-bold text-gray-700 bg-gray-100/90 border border-gray-200 px-2 py-1 rounded-md">{u.itsNumber}</span>
                                                </div>

                                                <div className="hidden md:block md:col-span-2">
                                                    <div className="flex flex-col">
                                                        <p className="text-xs font-bold text-gray-700 truncate">{u.location || u.hizratLocation}</p>
                                                        <p className="text-[9px] text-gray-400 truncate">{u.jamaat}</p>
                                                    </div>
                                                </div>

                                                <div className="hidden md:block md:col-span-1">
                                                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase border tracking-tighter ${getStatusColor(u.status)}`}>
                                                        {getStatusLabel(u.status)}
                                                    </span>
                                                </div>

                                                <div className="hidden md:block md:col-span-1">
                                                    <p className="text-xs text-gray-500 font-medium truncate">
                                                        {formatDate(u.createdAt)}
                                                    </p>
                                                </div>

                                                {/* Action Column */}
                                                <div className="md:col-span-3 flex flex-wrap items-center justify-start md:justify-end gap-1.5 w-full md:w-auto mt-2 md:mt-0">
                                                    {hasNewMsgs && (
                                                        <div className="w-2.5 h-2.5 bg-rose-500 rounded-full animate-pulse mr-1" title="New messages" />
                                                    )}
                                                    
                                                    {/* Quick Actions */}
                                                    {u.status !== 'approved' && u.status !== 'verified' && (
                                                        <button 
                                                            onClick={() => handleStatusMove(u.id, 'verified')}
                                                            className="px-3 py-1.5 bg-emerald-600 text-white shadow-sm hover:bg-emerald-700 rounded-lg text-[10px] font-black uppercase transition-all text-center flex items-center justify-center gap-1 shrink-0 cursor-pointer"
                                                            title="Verify & Approve Profile"
                                                        >
                                                            ✓ Verify &amp; Approve
                                                        </button>
                                                    )}
                                                    {u.status === 'verified' && (
                                                        <button 
                                                            onClick={() => handleStatusMove(u.id, 'approved')}
                                                            className="px-2.5 py-1.5 bg-indigo-50 text-indigo-600 border border-indigo-200 rounded-lg text-[10px] font-black uppercase hover:bg-indigo-100 transition-all text-center shrink-0 cursor-pointer"
                                                            title="Final Approve"
                                                        >
                                                            Approve
                                                        </button>
                                                    )}
                                                    {u.status !== 'rejected' && (
                                                        <button 
                                                            onClick={() => {
                                                                const reason = window.prompt("Enter rejection reason (optional):");
                                                                if (reason !== null) handleStatusMove(u.id, 'rejected', reason);
                                                            }}
                                                            className="px-2.5 py-1.5 bg-rose-50 text-rose-600 border border-rose-200 rounded-lg text-[10px] font-black uppercase hover:bg-rose-100 transition-all text-center shrink-0 cursor-pointer"
                                                            title="Reject"
                                                        >
                                                            Reject
                                                        </button>
                                                    )}
                                                    {u.status !== 'hold' && (
                                                        <button 
                                                            onClick={() => handleStatusMove(u.id, 'hold', "Thank you for your registration! To complete the verification and approval process, please re-upload your own ITS Card. Once done please let admin know for the same by messaging here to the admin.\n\nતમારા રજીસ્ટ્રેશન બદલ આભાર! વેરિફિકેશન અને એપ્રૂવલ પ્રક્રિયા પૂર્ણ કરવા માટે, કૃપા કરીને તમારું પોતાનું ITS કાર્ડ ફરીથી અપલોડ કરો. થઈ જાય એટલે કૃપા કરીને અહીં એડમિનને મેસેજ કરીને જાણ કરો.")}
                                                            className="px-2.5 py-1.5 bg-yellow-50 text-yellow-600 border border-yellow-200 rounded-lg text-[10px] font-black uppercase hover:bg-yellow-100 transition-all text-center shrink-0 cursor-pointer"
                                                            title="Put on Hold"
                                                        >
                                                            Hold
                                                        </button>
                                                    )}

                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            impersonateUser(u.id, u.email || u.notificationEmail || 'user@example.com');
                                                        }}
                                                        className="px-2.5 py-1.5 bg-gradient-to-r from-[#D4AF37] to-amber-500 hover:from-amber-500 hover:to-amber-600 text-rose-950 rounded-lg text-[10px] font-black uppercase shadow-xs transition-all flex items-center justify-center gap-1 shrink-0 cursor-pointer active:scale-95"
                                                        title={`Assume Identity (Login as ${u.name})`}
                                                    >
                                                        <User className="w-3 h-3" />
                                                        <span>Assume Identity</span>
                                                    </button>

                                                    <button 
                                                        onClick={() => openDetails(u)}
                                                        className="px-2.5 py-1.5 bg-gray-100 hover:bg-[#881337] hover:text-white text-gray-600 rounded-lg text-[10px] font-black uppercase transition-all text-center shrink-0 cursor-pointer"
                                                    >
                                                        Details
                                                    </button>
                                                    <button 
                                                        onClick={() => openDetails(u, 'messages')}
                                                        className={`p-1.5 rounded-lg transition-all shrink-0 cursor-pointer ${hasNewMsgs ? 'bg-rose-50 text-rose-600 border border-rose-100' : 'text-gray-400 hover:bg-gray-100'}`}
                                                    >
                                                        <MessageCircle className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}

                                {sortedUsers.length > visibleCount && (
                                    <div className="p-8 flex justify-center bg-gray-50/50">
                                        <button 
                                            onClick={() => setVisibleCount(prev => prev + 50)}
                                            className="bg-white border-2 border-rose-50 px-10 py-3 rounded-2xl text-[11px] font-black text-[#881337] shadow-sm hover:scale-105 transition-all flex items-center gap-3 uppercase tracking-[0.2em]"
                                        >
                                            <ArrowRight className="w-4 h-4" /> Load More Profiles ({sortedUsers.length - visibleCount} hidden)
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                        </>
                        )}
                        </>
                    ) : activeMainTab === 'auth' ? (
                        /* Auth Directory Tab */
                        <div className="space-y-4">
                            <div className="bg-indigo-50 border border-indigo-100 p-6 rounded-3xl flex items-center justify-between">
                                <div className="flex gap-4 items-center">
                                    <div className="w-12 h-12 bg-indigo-600 text-white rounded-2xl flex items-center justify-center shadow-lg">
                                        <Mail className="w-6 h-6" />
                                    </div>
                                    <div>
                                        <h3 className="text-indigo-900 font-black text-xl">Identity Manager</h3>
                                        <p className="text-indigo-600 text-sm font-medium">All Unique Signups ({authUsers.length})</p>
                                    </div>
                                </div>
                                <button
                                    onClick={fetchAuthUsers}
                                    disabled={loadingAuth}
                                    className="bg-white text-indigo-600 px-6 py-2.5 rounded-2xl text-sm font-black border-2 border-indigo-100 hover:bg-indigo-50 transition-all flex items-center gap-2"
                                >
                                    <RefreshCw className={`w-4 h-4 ${loadingAuth ? 'animate-spin' : ''}`} /> Sync Directory
                                </button>
                            </div>

                            {loadingAuth && authUsers.length === 0 ? (
                                <div className="flex items-center justify-center py-24">
                                    <div className="flex flex-col items-center gap-4">
                                        <div className="w-10 h-10 border-4 border-indigo-600/20 border-t-indigo-600 rounded-full animate-spin" />
                                        <p className="text-xs font-bold text-indigo-400 animate-pulse">Syncing User Directory...</p>
                                    </div>
                                </div>
                            ) : authUsers.length === 0 ? (
                                <div className="bg-white rounded-2xl border border-gray-100 p-16 text-center shadow-sm">
                                    <Mail className="w-12 h-12 text-gray-200 mx-auto mb-3" />
                                    <p className="text-gray-400 font-bold">No identities found in Auth</p>
                                </div>
                            ) : (
                                <div className="grid gap-2">
                                    {authUsers.slice(0, visibleCountAuth).map((au, idx) => {
                                        if (!au) return null;
                                        const hasFirestore = allUsers.some(u => u.id === au.uid);
                                        const isGoogle = au.providers?.includes('google.com');

                                        const handleSendVerification = async (uid: string, email: string) => {
                                            try {
                                                const token = localStorage.getItem('admin_auth_token');
                                                const res = await fetch('/api/admin/send-verification', {
                                                    method: 'POST',
                                                    headers: {
                                                        'Authorization': token || '',
                                                        'Content-Type': 'application/json'
                                                    },
                                                    body: JSON.stringify({ uid, email })
                                                });
                                                const data = await res.json();
                                                if (data.success) toast.success('Verification link sent!');
                                                else toast.error(data.error || 'Failed to send link');
                                            } catch (e) {
                                                toast.error('API Error');
                                            }
                                        };

                                        return (
                                            <div key={au.uid} className="flex items-center justify-between p-4 bg-white border border-gray-100 rounded-2xl group hover:shadow-md transition-all">
                                                <div className="flex items-center gap-4">
                                                    <div className="w-10 h-10 bg-gray-50 rounded-full flex items-center justify-center text-gray-400 font-black text-xs border border-gray-100 shrink-0">
                                                        {idx + 1}
                                                    </div>
                                                    <div className="flex flex-col gap-0.5">
                                                        <div className="flex items-center gap-2">
                                                            <span className="flex items-center gap-1.5 text-sm font-black text-gray-900">
                                                                <Mail className="w-3.5 h-3.5 text-blue-500" />
                                                                {au.email || 'Anonymous Account'}
                                                            </span>
                                                            {au.emailVerified ? (
                                                                <CheckCircle className="w-3.5 h-3.5 text-emerald-500" />
                                                            ) : (
                                                                <Clock className="w-3.5 h-3.5 text-amber-400" />
                                                            )}
                                                        </div>
                                                        <div className="flex items-center gap-3 text-[10px] text-gray-400 font-black uppercase tracking-tight">
                                                            <span className="bg-gray-50 px-1.5 py-0.5 rounded border border-gray-100 font-mono">{au.uid ? au.uid.substring(0, 16) : '...'}...</span>
                                                            <span className={`px-1.5 py-0.5 rounded border flex items-center gap-1 ${isGoogle ? 'bg-blue-50 border-blue-100 text-blue-600' : 'bg-gray-50 border-gray-100 text-gray-500'}`}>
                                                                {isGoogle ? 'Google' : 'Password'}
                                                            </span>
                                                            <span>•</span>
                                                            <span>Joined: {new Date(au.creationTime).toLocaleDateString()}</span>
                                                            {au.lastSignInTime && (
                                                                <>
                                                                    <span>•</span>
                                                                    <span>Active: {new Date(au.lastSignInTime).toLocaleDateString()}</span>
                                                                </>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    {!au.emailVerified && au.email && (
                                                        <button
                                                            onClick={() => handleSendVerification(au.uid, au.email)}
                                                            className="bg-indigo-50 text-indigo-600 px-3 py-1.5 rounded-xl text-[9px] font-black border border-indigo-100 hover:bg-indigo-100 transition-all flex items-center gap-1.5"
                                                        >
                                                            <Mail className="w-3 h-3" /> SEND VERIFICATION
                                                        </button>
                                                    )}
                                                    {hasFirestore ? (
                                                        <span className="bg-emerald-50 text-emerald-600 px-2.5 py-1 rounded-full text-[9px] font-black border border-emerald-100 tracking-widest flex items-center gap-1.5">
                                                            <CheckCircle className="w-2.5 h-2.5" /> HAS BIODATA
                                                        </span>
                                                    ) : (
                                                        <span className="bg-amber-50 text-amber-600 px-2.5 py-1 rounded-full text-[9px] font-black border border-amber-100 tracking-widest flex items-center gap-1.5">
                                                            <ShieldAlert className="w-2.5 h-2.5" /> PENDING BIODATA
                                                        </span>
                                                    )}
                                                    <button
                                                        onClick={() => {
                                                            navigator.clipboard.writeText(au.uid);
                                                            toast.success('UID copied!');
                                                        }}
                                                        className="w-8 h-8 rounded-lg hover:bg-gray-100 flex items-center justify-center text-gray-400"
                                                        title="Copy UID"
                                                    >
                                                        <Users className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}

                                    {authUsers.length > visibleCountAuth && (
                                        <div className="flex justify-center mt-6">
                                            <button 
                                                onClick={() => setVisibleCountAuth(prev => prev + 50)}
                                                className="bg-white border-2 border-indigo-50 px-8 py-3 rounded-2xl text-[11px] font-black text-indigo-600 shadow-sm hover:shadow-md hover:bg-indigo-50 transition-all flex items-center gap-2 uppercase tracking-widest"
                                            >
                                                <RefreshCw className="w-4 h-4" /> Load More Identities ({authUsers.length - visibleCountAuth} remaining)
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    ) : activeMainTab === 'push' ? (
                        <PushNotificationTab />
                    ) : activeMainTab === 'broadcast' ? (
                        <div className="space-y-4">
                            <div className="bg-gradient-to-r from-[#4c0519] via-[#881337] to-[#4c0519] text-white rounded-3xl p-5 shadow-md border border-[#D4AF37]/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                                <div>
                                    <p className="text-xs font-black uppercase tracking-wider text-amber-300">✨ Branded Festival Template</p>
                                    <h3 className="text-base font-black mt-0.5">Happy New Year 2027 Greeting (Verified Candidates Only)</h3>
                                    <p className="text-xs text-rose-100 mt-0.5">Sends the branded 53DBohraRishta New Year 2027 email to all active ITS-verified candidates.</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={async () => {
                                        if (!confirm('Send Happy New Year 2027 email to all active ITS-verified candidates?')) return;
                                        toast.loading('Sending New Year 2027 emails...', { id: 'ny-2027' });
                                        try {
                                            const token = localStorage.getItem('admin_auth_token') || '';
                                            const res = await fetch('/api/admin/send-new-year', {
                                                method: 'POST',
                                                headers: { Authorization: token },
                                            });
                                            const d = await res.json();
                                            if (res.ok && d.success) {
                                                toast.success(`Sent to ${d.sentCount} verified candidates!`, { id: 'ny-2027' });
                                            } else {
                                                toast.error(d?.error || 'Failed to send', { id: 'ny-2027' });
                                            }
                                        } catch {
                                            toast.error('Network error', { id: 'ny-2027' });
                                        }
                                    }}
                                    className="px-5 py-2.5 rounded-xl bg-[#D4AF37] hover:brightness-105 text-[#451a03] text-xs font-black shadow-md shrink-0 cursor-pointer"
                                >
                                    ✨ Send New Year 2027 Email
                                </button>
                            </div>
                            <BroadcastTab />
                        </div>
                    ) : activeMainTab === 'sms' ? (
                        <SmsBroadcastTab />
                    ) : activeMainTab === 'audit' ? (
                        <AuditLogsTab />
                    ) : activeMainTab === 'notifications' ? (
                        <AdminNotificationsTab />
                    ) : activeMainTab === 'recent_comms' ? (
                        <RecentCommunicationsTab
                            allUsers={allUsers}
                            onAssumeIdentity={(uid, name) => {
                                impersonateUser(uid, name);
                                router.push('/?tab=messages');
                            }}
                        />
                    ) : activeMainTab === 'reviews' ? (
                        <div className="bg-white rounded-3xl border border-gray-200 p-5 shadow-sm space-y-3">
                            <h2 className="text-lg font-black text-[#881337]">Candidate App Reviews ({adminReviews.length})</h2>
                            {loadingReviews ? (
                                <p className="text-xs text-gray-500 py-8 text-center">Loading reviews...</p>
                            ) : adminReviews.length === 0 ? (
                                <p className="text-xs text-gray-500 py-8 text-center">No reviews submitted yet.</p>
                            ) : (
                                <div className="divide-y divide-gray-100">
                                    {adminReviews.map((rev) => (
                                        <div key={rev.id} className="py-3.5 flex flex-col gap-1">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-sm font-black text-gray-900">{rev.userName || 'Member'} <span className="text-xs font-normal text-gray-500">({rev.userEmail || rev.userId})</span></span>
                                                <span className="text-xs font-black text-amber-600">{'⭐'.repeat(rev.rating || 5)} ({rev.rating || 5}/5)</span>
                                            </div>
                                            {rev.review && <p className="text-xs text-gray-700 bg-rose-50/40 p-2.5 rounded-xl">{rev.review}</p>}
                                            <span className="text-[10px] text-gray-400">{rev.createdAt ? new Date(rev.createdAt).toLocaleString() : ''}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    ) : null
                )}
                {/* Image Full-View Modal for Admin */}
                {fullscreenImage && (
                    <div
                        className="fixed inset-0 z-[200] flex items-center justify-center bg-black/95 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95 duration-300"
                        onClick={() => setFullscreenImage(null)}
                    >
                        <button
                            className="absolute top-8 right-8 z-[210] w-12 h-12 bg-white rounded-full flex items-center justify-center text-[#881337] shadow-xl hover:bg-rose-50 hover:scale-110 active:scale-90 transition-all border-4 border-[#881337]/20"
                            onClick={(e) => { e.stopPropagation(); setFullscreenImage(null); }}
                        >
                            <XCircle className="w-8 h-8" />
                        </button>
                        <div className="max-w-5xl max-h-[90vh] flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
                            <img src={fullscreenImage} alt="Full View" className="max-w-full max-h-full object-contain shadow-2xl rounded-xl border border-white/10" />
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
