"use client";
import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { collection, query, addDoc, updateDoc, getDocs, where, onSnapshot, orderBy, serverTimestamp, doc, getDoc, setDoc, limit } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { Send, ArrowLeft, Loader2, Phone, Mic, Square, Trash2, Play, Pause, User, ExternalLink, Search, Users, Lock, ShieldCheck, Sparkles, Heart, CheckCheck } from 'lucide-react';
import { useAuth } from '@/lib/contexts/AuthContext';
import toast from 'react-hot-toast';

interface ChatWindowProps {
    connectionId: string;
    otherUserId: string;
    otherUserName: string;
    otherUserImageUrl?: string;
    isInterestAccepted?: boolean;
    otherUserMobile?: string;
    otherUserEmail?: string;
    onClose: () => void;
    onStartCall?: () => void;
    onBrowseProfiles?: () => void;
}

interface ChatMessage {
    id: string;
    text?: string;
    audioUrl?: string;
    type?: 'text' | 'audio';
    senderId: string;
    timestamp: any;
}

export default function ChatWindow({ connectionId, otherUserId, otherUserName, otherUserImageUrl, isInterestAccepted = false, otherUserMobile, otherUserEmail, onClose, onStartCall, onBrowseProfiles }: ChatWindowProps) {
    const router = useRouter();
    const { user, isImpersonating } = useAuth();
    const [resolvedOtherUserName, setResolvedOtherUserName] = useState<string>(otherUserName && otherUserName !== 'Unknown Member' ? otherUserName : 'Candidate');
    const [mySenderName, setMySenderName] = useState<string>(user?.displayName || 'Candidate');
    const [otherUserStatus, setOtherUserStatus] = useState<{ isOnline: boolean; lastActive: any } | null>(null);
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [newMessage, setNewMessage] = useState("");
    const [loading, setLoading] = useState(true);
    const [incomingPendingReqId, setIncomingPendingReqId] = useState<string | null>(null);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!user?.uid || !otherUserId) {
            setIncomingPendingReqId(null);
            return;
        }
        const q = query(
            collection(db, 'rishta_requests'),
            where('from', '==', otherUserId),
            where('to', '==', user.uid),
            where('status', 'in', ['pending', 'pending_response'])
        );
        getDocs(q)
            .then((snap) => {
                setIncomingPendingReqId(!snap.empty ? snap.docs[0].id : null);
            })
            .catch(() => {});
    }, [user?.uid, otherUserId]);

    // Recording State
    const [isRecording, setIsRecording] = useState(false);
    const [recordingTime, setRecordingTime] = useState(0);
    const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null);
    const timerRef = useRef<NodeJS.Timeout | null>(null);
    const audioChunksRef = useRef<Blob[]>([]);

    // Helpers for Date Formatting
    const formatMessageTime = (timestamp: any) => {
        if (!timestamp) return '';
        const date = timestamp?.toDate ? timestamp.toDate() : new Date(timestamp);
        return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };

    const groupMessagesByDate = (msgs: ChatMessage[]) => {
        const groups: { dateLabel: string, messages: ChatMessage[] }[] = [];
        let currentDateLabel = '';

        msgs.forEach(msg => {
            if (!msg.timestamp) return;
            const date = msg.timestamp?.toDate ? msg.timestamp.toDate() : new Date(msg.timestamp);

            const today = new Date();
            const yesterday = new Date(today);
            yesterday.setDate(yesterday.getDate() - 1);

            let dateString = '';
            if (date.toDateString() === today.toDateString()) {
                dateString = 'Today';
            } else if (date.toDateString() === yesterday.toDateString()) {
                dateString = 'Yesterday';
            } else {
                dateString = date.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
            }

            if (dateString !== currentDateLabel) {
                currentDateLabel = dateString;
                groups.push({ dateLabel: currentDateLabel, messages: [msg] });
            } else {
                groups[groups.length - 1].messages.push(msg);
            }
        });
        return groups;
    };

    // --- OTHER USER STATUS LISTENER ---
    useEffect(() => {
        if (!otherUserId) return;
        const unsub = onSnapshot(doc(db, 'users', otherUserId), (snap) => {
            if (snap.exists()) {
                const data = snap.data();
                if (data?.name && data.name.trim() && data.name.trim().toLowerCase() !== 'unknown member') {
                    setResolvedOtherUserName(data.name.trim());
                }
                setOtherUserStatus({ 
                    isOnline: data.isOnline || false, 
                    lastActive: data.lastActive 
                });
            }
        });
        return () => unsub();
    }, [otherUserId]);

    const formatLastSeen = () => {
        if (!otherUserStatus) return 'Offline';
        if (otherUserStatus.isOnline) return 'Online';
        if (!otherUserStatus.lastActive) return 'Offline';
        
        try {
            const lastActive = otherUserStatus.lastActive?.toDate 
                ? otherUserStatus.lastActive.toDate() 
                : new Date(otherUserStatus.lastActive);
            
            const diff = Date.now() - lastActive.getTime();
            if (isNaN(diff)) return 'Offline';
            const mins = Math.floor(diff / 60000);
            
            if (mins < 1) return 'Active just now';
            if (mins < 60) return `${mins}m ago`;
            if (mins < 1440) return `${Math.floor(mins/60)}h ago`;
            return lastActive.toLocaleDateString([], { month: 'short', day: 'numeric' });
        } catch (e) {
            return 'Recently';
        }
    };

    useEffect(() => {
        if (!user) return;

        const q = query(
            collection(db, `rishta_requests/${connectionId}/messages`),
            orderBy("timestamp", "desc"),
            limit(50)
        );

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const msgs: ChatMessage[] = [];
            snapshot.forEach((d) => {
                const data = d.data();
                msgs.push({ id: d.id, ...data } as ChatMessage);
                // Mark incoming messages as read for WhatsApp-style blue double ticks (skip during admin impersonation)
                if (!isImpersonating && user?.uid && data.senderId && data.senderId !== user.uid && !data.readAt && !data.isRead) {
                    updateDoc(doc(db, 'chats', connectionId, 'messages', d.id), {
                        isRead: true,
                        readAt: serverTimestamp(),
                    }).catch(() => {});
                }
            });
            setMessages(msgs.reverse());
            setLoading(false);
            // Auto scroll to bottom
            setTimeout(() => {
                messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
            }, 100);
        });

        return () => unsubscribe();
    }, [connectionId, user]);

    // --- SECRET MUTUAL "READY TO INVOLVE PARENTS" LISTENER ---
    const [readyForParents, setReadyForParents] = useState<{ [uid: string]: boolean }>({});
    const [togglingParents, setTogglingParents] = useState(false);

    useEffect(() => {
        if (!connectionId) return;
        const unsub = onSnapshot(doc(db, 'rishta_requests', connectionId), (snap) => {
            if (snap.exists()) {
                const data = snap.data();
                setReadyForParents(data?.readyForParents || {});
            }
        });
        return () => unsub();
    }, [connectionId]);

    const myReadyForParents = Boolean(user && readyForParents[user.uid]);
    const otherReadyForParents = Boolean(otherUserId && readyForParents[otherUserId]);
    const mutualParentsReady = myReadyForParents && otherReadyForParents;

    const handleToggleReadyForParents = async () => {
        if (!user || togglingParents) return;
        try {
            setTogglingParents(true);
            const nextVal = !myReadyForParents;
            await setDoc(doc(db, 'rishta_requests', connectionId), {
                readyForParents: {
                    ...readyForParents,
                    [user.uid]: nextVal
                }
            }, { merge: true });

            if (nextVal) {
                if (otherReadyForParents) {
                    toast.success("Mubarak! Both of you are ready to involve parents! 🤲");
                } else {
                    toast.success("Saved privately! Confirmed only when they also click.", { icon: '🔒' });
                }
            } else {
                toast("Removed parent readiness mark.");
            }
        } catch (err) {
            console.error("Failed to toggle parent readiness:", err);
            toast.error("Could not update status. Please try again.");
        } finally {
            setTogglingParents(false);
        }
    };

    const BAD_WORDS = ['porn', 'sex', 'nude', 'nudes', 'fuck', 'shit', 'bitch', 'ass', 'dick', 'pussy', 'slut', 'whore', 'boobs', 'tits', 'cock', 'cunt'];
    const [msgError, setMsgError] = useState("");

    // Resolve real sender name from Firestore so OTP/ITS users don't show as generic "Candidate"
    useEffect(() => {
        if (!user) return;
        if (user.displayName && user.displayName.trim()) {
            setMySenderName(user.displayName.trim());
            return;
        }
        getDoc(doc(db, 'users', user.uid))
            .then((snap) => {
                if (snap.exists()) {
                    const name = snap.data()?.name;
                    if (typeof name === 'string' && name.trim()) {
                        setMySenderName(name.trim());
                    }
                }
            })
            .catch(() => {});
    }, [user]);

    // Reliable push notification dispatcher with automatic retry & keepalive
    const dispatchChatPush = async (title: string, body: string) => {
        if (!otherUserId || !user) return;
        const payload = JSON.stringify({
            targetUserId: otherUserId,
            title,
            body,
            url: `/?tab=messages&directChat=${user.uid}`,
            data: {
                type: 'chat_message',
                connectionId,
                senderId: user.uid,
            }
        });

        const maxAttempts = 3;
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
            try {
                const res = await fetch('/api/notify/push', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: payload,
                    keepalive: true,
                });
                if (res.ok) return;
            } catch (err) {
                if (attempt === maxAttempts) {
                    console.warn('Push dispatch notice after retries:', err);
                }
            }
            if (attempt < maxAttempts) {
                await new Promise(r => setTimeout(r, 800 * attempt));
            }
        }
    };

    const handleSendMessage = async (e: React.FormEvent) => {
        e.preventDefault();
        setMsgError("");
        if (!newMessage.trim() || !user) return;

        // Basic profanity filter
        const lowerMsg = newMessage.toLowerCase();
        const hasBadWords = BAD_WORDS.some(word => {
            const regex = new RegExp(`\\b${word}\\b`, 'i');
            return regex.test(lowerMsg);
        });

        if (hasBadWords) {
            setMsgError("Message blocked. Please maintain respectful, halal communication.");
            return;
        }

        const text = newMessage;
        setNewMessage("");

        await addDoc(collection(db, `rishta_requests/${connectionId}/messages`), {
            text,
            type: 'text',
            senderId: user.uid,
            timestamp: serverTimestamp()
        });

        setDoc(doc(db, 'rishta_requests', connectionId), {
            lastSenderId: user.uid,
            lastMessageAt: serverTimestamp(),
        }, { merge: true }).catch(() => {});

        // 🔔 Dispatch Real-Time Web & App Push Notification to recipient (with retry)
        dispatchChatPush(
            `💬 New Message from ${mySenderName}`,
            text.length > 80 ? text.slice(0, 80) + '...' : text
        );
    };

    // --- VOICE RECORDING LOGIC ---
    const startRecording = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const recorder = new MediaRecorder(stream);
            audioChunksRef.current = [];

            recorder.ondataavailable = (e) => {
                if (e.data.size > 0) audioChunksRef.current.push(e.data);
            };

            recorder.onstop = async () => {
                const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
                if (audioBlob.size > 1000) { // Min size check
                    await uploadVoiceNote(audioBlob);
                }
                stream.getTracks().forEach(track => track.stop());
            };

            recorder.start();
            setMediaRecorder(recorder);
            setIsRecording(true);
            setRecordingTime(0);
            timerRef.current = setInterval(() => {
                setRecordingTime(prev => prev + 1);
            }, 1000);
        } catch (err) {
            console.error("Recording error:", err);
            setMsgError("Microphone access denied. Please enable mic.");
        }
    };

    const stopRecording = () => {
        if (mediaRecorder && mediaRecorder.state !== 'inactive') {
            mediaRecorder.stop();
            setIsRecording(false);
            if (timerRef.current) clearInterval(timerRef.current);
        }
    };

    const uploadVoiceNote = async (blob: Blob) => {
        if (!user) return;
        try {
            const reader = new FileReader();
            reader.readAsDataURL(blob);
            reader.onloadend = async () => {
                const base64Audio = reader.result as string;
                await addDoc(collection(db, `rishta_requests/${connectionId}/messages`), {
                    audioUrl: base64Audio,
                    type: 'audio',
                    senderId: user.uid,
                    timestamp: serverTimestamp()
                });

                setDoc(doc(db, 'rishta_requests', connectionId), {
                    lastSenderId: user.uid,
                    lastMessageAt: serverTimestamp(),
                }, { merge: true }).catch(() => {});

                // 🔔 Dispatch Real-Time Push Notification for voice note as well
                dispatchChatPush(
                    `🎙️ Voice Note from ${mySenderName}`,
                    'Sent you a voice message — tap to listen'
                );
            };
        } catch (error) {
            console.error("Voice encoding error:", error);
            setMsgError("Failed to encode voice note.");
        }
    };

    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    };

    return (
        <div className="flex flex-col h-[calc(100dvh-185px)] min-h-[460px] max-h-[680px] sm:h-[540px] bg-white rounded-3xl shadow-lg border border-gray-200 overflow-hidden animate-in zoom-in-95 duration-300">
            {/* Header */}
            <div className="bg-[#881337] text-white px-3 py-2.5 sm:p-3.5 flex items-center justify-between gap-2 shadow-md">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                    <button 
                        onClick={onClose} 
                        className="p-1.5 sm:p-2 bg-white/10 hover:bg-white/20 active:scale-95 rounded-full transition-all shrink-0 cursor-pointer"
                        title="Back to messages list"
                        aria-label="Back"
                    >
                        <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
                    </button>
                    
                    {/* Candidate Info - Clickable to open full profile */}
                    <div 
                        onClick={() => router.push(`/profile?id=${otherUserId}&from=chat`)}
                        className="flex items-center gap-2 cursor-pointer group/user p-1 -m-1 rounded-2xl hover:bg-white/15 transition-all min-w-0 flex-1"
                        title={`View ${resolvedOtherUserName}'s full biodata and photos`}
                    >
                        <div className="relative shrink-0">
                            <div className="w-9 h-9 sm:w-10 sm:h-10 bg-rose-100 text-[#881337] rounded-full flex items-center justify-center font-bold text-base sm:text-lg overflow-hidden border-2 border-white/80 shadow-sm group-hover/user:scale-105 transition-transform">
                                {otherUserImageUrl ? (
                                    <img src={otherUserImageUrl} alt={resolvedOtherUserName} className="w-full h-full object-cover" />
                                ) : (
                                    resolvedOtherUserName.charAt(0)
                                )}
                            </div>
                            {otherUserStatus?.isOnline && (
                                <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-400 border-2 border-[#881337] rounded-full shadow-xs animate-pulse" />
                            )}
                        </div>
                        <div className="min-w-0 flex-1 text-left">
                            <h3 className="font-bold leading-tight truncate group-hover/user:underline text-sm sm:text-base">
                                {resolvedOtherUserName}
                            </h3>
                            <p className="text-[10px] text-rose-200 font-medium truncate leading-none mt-0.5">
                                {formatLastSeen()}
                            </p>
                        </div>
                    </div>
                </div>

                {/* Clean Non-Repeating Action Buttons */}
                <div className="flex items-center gap-1.5 shrink-0">
                    {/* 1. Candidate's Profile Button */}
                    <button
                        onClick={() => router.push(`/profile?id=${otherUserId}&from=chat`)}
                        className="inline-flex items-center gap-1 bg-white/15 hover:bg-white/25 active:scale-95 text-white text-[11px] font-bold px-2.5 py-1.5 rounded-xl transition-all border border-white/25 shadow-xs cursor-pointer"
                        title={`View ${otherUserName}'s full biodata and photos`}
                    >
                        <User className="w-3.5 h-3.5 text-yellow-300" />
                        <span className="hidden sm:inline">Biodata</span>
                    </button>

                    {/* 2. All Profiles Button */}
                    <button
                        onClick={() => {
                            if (onBrowseProfiles) {
                                onBrowseProfiles();
                            } else {
                                router.push('/?tab=discovery');
                            }
                        }}
                        className="inline-flex items-center gap-1 bg-[#D4AF37] hover:bg-[#c29e2f] active:scale-95 text-rose-950 text-[11px] font-black px-2.5 py-1.5 rounded-xl transition-all shadow-md border border-white/30 cursor-pointer"
                        title="Browse all candidate profiles"
                    >
                        <Users className="w-3.5 h-3.5 fill-rose-950" />
                        <span className="hidden xs:inline sm:inline">All</span>
                    </button>

                    {/* VoIP Call Button - Active after mutual interest acceptance */}
                    {onStartCall && isInterestAccepted && (
                        <button 
                            onClick={onStartCall}
                            className="p-1.5 sm:p-2 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white rounded-xl transition-all shadow-md border border-white/20 cursor-pointer"
                            title="Start Secure VoIP Call"
                        >
                            <Phone className="w-4 h-4 fill-white" />
                        </button>
                    )}
                </div>
            </div>

            {/* Mutual Parent Involvement Celebratory Banner */}
            {mutualParentsReady && (
                <div className="bg-gradient-to-r from-emerald-600 via-teal-700 to-emerald-800 text-white px-3.5 py-2 text-xs flex items-center justify-between gap-2 shadow-sm animate-in fade-in">
                    <div className="flex items-center gap-2 min-w-0">
                        <span className="text-base shrink-0">👨‍👩‍👧</span>
                        <div className="min-w-0">
                            <p className="font-black text-[11px] sm:text-xs leading-tight">Alhamdulillah! Both Ready to Involve Parents</p>
                            <p className="text-[10px] text-emerald-100 leading-tight truncate">Both sides privately confirmed readiness for family elder introduction. 🤲</p>
                        </div>
                    </div>
                    <span className="text-[10px] font-black bg-white/20 border border-white/30 px-2 py-0.5 rounded-full shrink-0">
                        Mutual ✨
                    </span>
                </div>
            )}

            {/* Unified 1-Line Contact Privacy & Interest Bar */}
            {isInterestAccepted ? (
                <div className="bg-emerald-50 border-b border-emerald-200 px-3 py-1.5 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                        <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        {otherUserMobile ? (
                            <span className="font-black text-emerald-800 bg-emerald-100/90 border border-emerald-300 px-2 py-0.5 rounded-full text-[11px] truncate">
                                📞 {otherUserMobile}
                            </span>
                        ) : (
                            <span className="font-bold text-emerald-800 text-[11px]">Contact Unlocked</span>
                        )}
                        {otherUserEmail && (
                            <span className="text-emerald-700 text-[11px] hidden md:inline truncate">
                                ✉️ {otherUserEmail}
                            </span>
                        )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                        {!mutualParentsReady && (
                            <button
                                type="button"
                                onClick={handleToggleReadyForParents}
                                disabled={togglingParents}
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-lg transition-all flex items-center gap-1 shrink-0 cursor-pointer border ${
                                    myReadyForParents
                                        ? 'bg-amber-100 text-amber-900 border-amber-300 shadow-2xs'
                                        : 'bg-white hover:bg-emerald-100/60 text-emerald-900 border-emerald-300'
                                }`}
                                title="Mark your readiness to involve parents. 100% confidential until mutual."
                            >
                                <span>👨‍👩‍👧</span>
                                <span>{myReadyForParents ? 'Parents Ready (Private 🔒)' : 'Involve Parents?'}</span>
                            </button>
                        )}
                        <span className="text-[10px] bg-emerald-600 text-white font-bold px-2 py-0.5 rounded-full shrink-0">
                            Mutual Alignment
                        </span>
                    </div>
                </div>
            ) : (
                <div className="bg-amber-50/95 border-b border-amber-200 px-3 py-1.5 text-xs text-amber-900 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                        <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span className="font-medium text-[11px] text-amber-900 truncate">
                            Contact private until mutual acceptance
                        </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                        {!mutualParentsReady && (
                            <button
                                type="button"
                                onClick={handleToggleReadyForParents}
                                disabled={togglingParents}
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-lg transition-all flex items-center gap-1 shrink-0 cursor-pointer border ${
                                    myReadyForParents
                                        ? 'bg-amber-100 text-amber-900 border-amber-300 shadow-2xs'
                                        : 'bg-white hover:bg-rose-50 text-gray-700 border-gray-200'
                                }`}
                                title="Mark your readiness to involve parents. 100% confidential until mutual."
                            >
                                <span>👨‍👩‍👧</span>
                                <span className="hidden xs:inline">{myReadyForParents ? 'Parents Ready (Private 🔒)' : 'Involve Parents?'}</span>
                                <span className="xs:hidden">{myReadyForParents ? 'Parents 🔒' : 'Parents?'}</span>
                            </button>
                        )}
                        {incomingPendingReqId ? (
                            <div className="flex flex-col items-end gap-1 shrink-0">
                                <button
                                    onClick={async () => {
                                        try {
                                            await updateDoc(doc(db, 'rishta_requests', incomingPendingReqId), {
                                                status: 'accepted',
                                                updatedAt: serverTimestamp()
                                            });
                                            setIncomingPendingReqId(null);
                                            toast.success('Interest Accepted! 🎉');
                                        } catch {
                                            router.push(`/profile?id=${otherUserId}&from=chat`);
                                        }
                                    }}
                                    className="text-xs font-black text-white bg-emerald-600 hover:bg-emerald-700 border border-emerald-400 px-3.5 py-1.5 rounded-xl shadow-md ring-2 ring-emerald-300/80 transition-all active:scale-95 shrink-0 cursor-pointer"
                                >
                                    🤝 Accept Interest
                                </button>
                                <span className="text-[9.5px] font-bold text-emerald-800 text-right leading-tight max-w-[190px]">
                                    Accept to unlock contact details for both sides (and vice versa).
                                </span>
                            </div>
                        ) : (
                            <button
                                onClick={() => router.push(`/profile?id=${otherUserId}&from=chat`)}
                                className="text-[10px] font-black text-[#881337] bg-white hover:bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-lg shadow-2xs transition-colors shrink-0 cursor-pointer"
                            >
                                Send Interest
                            </button>
                        )}
                    </div>
                </div>
            )}

            {/* Subtle Single-Line Adab Reminder */}
            <div className="bg-rose-50/60 border-b border-rose-100/80 px-3 py-1 text-[10px] text-gray-500 flex items-center justify-center gap-1.5">
                <span>🛡️</span>
                <span><strong>Islamic Adab:</strong> Communicate with noble intentions &amp; dignity</span>
            </div>

            {/* Messages Area */}
            <div className="flex-1 p-4 overflow-y-auto bg-rose-50 flex flex-col gap-3 relative" style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M30 46.223l-3.344-3.042C14.735 32.378 7 25.378 7 16.711 7 9.544 12.544 4 19.711 4c4.056 0 7.944 1.889 10.289 4.889C32.344 5.889 36.233 4 40.289 4 47.456 4 53 9.544 53 16.711c0 8.667-7.735 15.667-19.656 26.47L30 46.223z' fill='%23881337' fill-opacity='0.05' fill-rule='evenodd'/%3E%3C/svg%3E\")" }}>
                {loading && (
                    <div className="flex justify-center p-4">
                        <Loader2 className="w-6 h-6 animate-spin text-[#881337]" />
                    </div>
                )}
                {!loading && messages.length === 0 && (
                    <div className="my-auto mx-auto max-w-sm w-full bg-white/95 backdrop-blur-sm border border-rose-200/80 rounded-2xl p-4 shadow-sm text-center">
                        <div className="w-10 h-10 bg-rose-100 text-[#881337] rounded-full flex items-center justify-center mx-auto mb-2 text-lg font-bold shadow-2xs">
                            💬
                        </div>
                        <h4 className="text-xs font-extrabold text-[#881337] uppercase tracking-wider mb-0.5">
                            Start with Bohra Adab
                        </h4>
                        <p className="text-[11px] text-gray-500 mb-3">
                            Tap any respectful icebreaker to begin:
                        </p>
                        <div className="flex flex-col gap-1.5 text-left">
                            {[
                                "Salam! Found your profile suitable and would love to introduce our family.",
                                "Salam! Appreciated your education & background, let's connect Insha Allah.",
                                "Salam e Jameel! Hope you're doing well, would like to discuss family details.",
                                "Salam! Liked your mindset poll perspectives, looking forward to speaking."
                            ].map((starter, i) => (
                                <button
                                    key={i}
                                    type="button"
                                    onClick={() => setNewMessage(starter)}
                                    className="p-2.5 bg-rose-50/70 hover:bg-rose-100 text-gray-800 text-xs rounded-xl border border-rose-100 transition-all text-left flex items-start gap-2 active:scale-98 cursor-pointer group"
                                >
                                    <span className="text-rose-600 font-bold shrink-0 mt-0.5 text-xs">›</span>
                                    <span className="leading-snug text-[11px] group-hover:text-[#881337]">{starter}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                )}
                {groupMessagesByDate(messages).map((group, groupIndex) => (
                    <div key={groupIndex} className="flex flex-col gap-3">
                        <div className="flex justify-center my-2">
                            <span className="bg-gray-200/80 text-gray-700 text-[11px] font-bold px-3 py-1 rounded-lg backdrop-blur-sm shadow-sm uppercase tracking-wide">
                                {group.dateLabel}
                            </span>
                        </div>
                        {group.messages.map((msg) => {
                            const isMe = msg.senderId === user?.uid;
                            return (
                                <div key={msg.id} className={`max-w-[80%] rounded-2xl px-3 py-2 text-[15px] shadow-sm relative z-10 flex flex-col gap-1 ${isMe ? 'bg-[#dcf8c6] text-gray-900 self-end rounded-br-sm' : 'bg-white border border-rose-100 text-gray-900 self-start rounded-bl-sm'}`}>
                                    {msg.type === 'audio' ? (
                                        <div className="flex items-center gap-3 py-1 min-w-[200px]">
                                            <audio src={msg.audioUrl} controls className="h-8 max-w-[180px] accent-[#881337]" />
                                        </div>
                                    ) : (
                                        <span style={{ wordBreak: 'break-word' }} className="pr-6">{msg.text}</span>
                                    )}
                                    <span className={`text-[10px] self-end mt-[-4px] mb-[-2px] inline-flex items-center gap-1 ${isMe ? 'text-green-800/60' : 'text-gray-400'}`}>
                                        {formatMessageTime(msg.timestamp)}
                                        {isMe && (
                                            <CheckCheck
                                                className={`w-3.5 h-3.5 ${
                                                    (msg as any).readAt || (msg as any).isRead
                                                        ? 'text-[#34B7F1]'
                                                        : 'text-gray-500/70'
                                                }`}
                                            />
                                        )}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                ))}
                <div ref={messagesEndRef} />
            </div>

            {/* Quick Greetings & Emojis */}
            <div className="bg-white border-t border-rose-100 flex flex-col">
                <div className="flex gap-2 p-2.5 px-3 overflow-x-auto scrollbar-hide border-b border-gray-100/80 bg-rose-50/40">
                    <button
                        type="button"
                        onClick={() => {
                            const icebreakers = isInterestAccepted
                                ? [
                                    "Salam! Alhamdulillah we matched — would love to know more about your family & future plans.",
                                    "Salam! What are your thoughts on relocation / settling after Nikah?",
                                    "Salam! When would be a good time for our families to connect?",
                                    "Salam! Liked your mindset poll perspectives, looking forward to speaking."
                                ]
                                : [
                                    "Salam! Found your profile suitable and would love to introduce our family.",
                                    "Salam! Appreciated your education & background, let's connect Insha Allah.",
                                    "Salam e Jameel! Hope you're doing well, would like to discuss family details.",
                                    "Salam! Liked your mindset poll perspectives, looking forward to speaking."
                                ];
                            const random = icebreakers[Math.floor(Math.random() * icebreakers.length)];
                            setNewMessage(random);
                        }}
                        className="text-xs bg-amber-50 hover:bg-amber-100 border border-amber-300 px-3 py-1.5 rounded-full shadow-2xs text-amber-900 font-bold whitespace-nowrap transition-all active:scale-95 cursor-pointer flex items-center gap-1 shrink-0"
                        title="Insert a polite conversation starter"
                    >
                        <span>💡 Icebreaker</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setNewMessage("Salam! Since we've connected well, may we exchange our parents' contact numbers to take this forward Insha Allah?")}
                        className="text-xs bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 px-3 py-1.5 rounded-full shadow-2xs text-emerald-900 font-bold whitespace-nowrap transition-all active:scale-95 cursor-pointer flex items-center gap-1 shrink-0"
                        title="Politely ask to exchange parents' contact numbers"
                    >
                        <span>👨‍👩‍👧 Ask Parents&apos; Contact</span>
                    </button>
                    {[
                        "Salam",
                        "Mubarak",
                        "Shukran",
                        "Insha Allah",
                        "JazakAllah",
                        "🤲",
                        "❤️",
                        "😊",
                        "✨"
                    ].map(phrase => (
                        <button
                            key={phrase}
                            type="button"
                            onClick={() => setNewMessage(prev => prev ? `${prev} ${phrase}` : phrase)}
                            className="text-xs bg-white hover:bg-rose-50 border border-rose-200/80 px-3.5 py-1.5 rounded-full shadow-2xs text-[#881337] font-bold whitespace-nowrap transition-all active:scale-95 cursor-pointer flex items-center gap-1"
                        >
                            {phrase}
                        </button>
                    ))}
                </div>
                {msgError && (
                    <div className="px-3 pt-2 text-xs font-bold text-red-500 animate-pulse text-center bg-red-50 py-1">
                        {msgError}
                    </div>
                )}
                <form onSubmit={handleSendMessage} className="p-3 flex gap-2 items-center">
                    {isRecording ? (
                        <div className="flex-1 bg-rose-50 border border-rose-200 rounded-full px-4 py-2.5 flex items-center justify-between animate-pulse">
                            <div className="flex items-center gap-2">
                                <div className="w-2 h-2 bg-red-500 rounded-full animate-ping" />
                                <span className="text-sm font-bold text-red-600">Recording {formatTime(recordingTime)}</span>
                            </div>
                            <button 
                                type="button"
                                onMouseUp={stopRecording}
                                onTouchEnd={stopRecording}
                                className="text-rose-800 text-xs font-black uppercase tracking-widest"
                            >
                                Release to Send
                            </button>
                        </div>
                    ) : (
                        <input
                            type="text"
                            value={newMessage}
                            onChange={(e) => setNewMessage(e.target.value)}
                            placeholder="Type a message..."
                            className="flex-1 bg-gray-50 border border-gray-200 rounded-full px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#881337] focus:border-transparent transition-shadow"
                        />
                    )}
                    
                    {!newMessage.trim() && !isRecording ? (
                        <button 
                            type="button" 
                            onMouseDown={startRecording}
                            onTouchStart={startRecording}
                            className="p-3 bg-rose-100 text-[#881337] rounded-full hover:bg-rose-200 shadow-sm transition-all active:scale-90"
                            title="Hold to Record Voice Note"
                        >
                            <Mic className="w-4 h-4" />
                        </button>
                    ) : (
                        <button type="submit" disabled={!newMessage.trim() && !isRecording} className="p-3 bg-[#D4AF37] text-white rounded-full hover:bg-[#c29e2f] shadow-md hover:shadow-lg transition-all disabled:opacity-50 disabled:shadow-none disabled:cursor-not-allowed">
                            <Send className="w-4 h-4" />
                        </button>
                    )}
                </form>
            </div>
        </div>
    );
}
