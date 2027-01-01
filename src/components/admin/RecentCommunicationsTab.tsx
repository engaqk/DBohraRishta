"use client";

import React, { useEffect, useState } from "react";
import { collection, query, orderBy, limit, onSnapshot, getDocs, where } from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { MessageCircle, UserCheck, Clock, ArrowLeftRight, X } from "lucide-react";

interface RecentCommunicationsTabProps {
    allUsers: any[];
    onAssumeIdentity: (userId: string, userName: string) => void;
}

const formatTime = (ts: any) => {
    if (!ts) return "N/A";
    const ms = ts?.seconds ? ts.seconds * 1000 : new Date(ts).getTime();
    if (isNaN(ms)) return "N/A";
    return new Date(ms).toLocaleString();
};

export default function RecentCommunicationsTab({ allUsers, onAssumeIdentity }: RecentCommunicationsTabProps) {
    const [rooms, setRooms] = useState<any[]>([]);
    const [acceptedRequests, setAcceptedRequests] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedRoom, setSelectedRoom] = useState<{ room: any; userA: any; userB: any } | null>(null);
    const [roomMessages, setRoomMessages] = useState<any[]>([]);
    const [loadingMessages, setLoadingMessages] = useState(false);

    const openRoomChat = async (room: any, userA: any, userB: any) => {
        setSelectedRoom({ room, userA, userB });
        setLoadingMessages(true);
        setRoomMessages([]);
        try {
            const token = typeof window !== "undefined" ? localStorage.getItem("admin_auth_token") || "" : "";
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 10000);
            const res = await fetch(`/api/admin/chat-messages?roomId=${encodeURIComponent(room.id)}&userA=${encodeURIComponent(userA.id || '')}&userB=${encodeURIComponent(userB.id || '')}`, {
                headers: { Authorization: token },
                signal: controller.signal,
            });
            clearTimeout(timer);
            const data = await res.json();
            if (!res.ok) {
                setRoomMessages([{ id: 'err', senderId: '', text: `Error (${res.status}): ${data?.error || 'Failed to load messages'}`, timestamp: null }]);
            } else if (data?.success && Array.isArray(data.messages)) {
                setRoomMessages(data.messages);
            }
        } catch (err) {
            console.error("Failed to load room messages:", err);
        } finally {
            setLoadingMessages(false);
        }
    };

    useEffect(() => {
        const q = query(
            collection(db, "rishta_requests"),
            orderBy("updatedAt", "desc"),
            limit(100)
        );

        const unsub = onSnapshot(
            q,
            (snap) => {
                const items = snap.docs
                    .map((d) => ({ id: d.id, ...d.data() } as any))
                    .filter((r) => {
                        const hasParticipants = r.from && r.to && r.from !== r.to;
                        const isActiveChat = r.status === "accepted" || r.status === "open_chat" || r.isOpenChat || !!r.lastMessage;
                        return hasParticipants && isActiveChat;
                    });
                setRooms(items);
                setLoading(false);
            },
            (err) => {
                console.error("[RecentCommunicationsTab] Error:", err);
                setLoading(false);
            }
        );

        getDocs(query(collection(db, "rishta_requests"), where("status", "==", "accepted"), limit(50)))
            .then((snap) => {
                setAcceptedRequests(snap.docs.map(d => ({ id: d.id, ...d.data() })));
            })
            .catch(() => {});

        return () => unsub();
    }, []);

    const userMap = React.useMemo(() => {
        const map = new Map<string, any>();
        allUsers.forEach((u) => map.set(u.id, u));
        return map;
    }, [allUsers]);

    return (
        <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-5 sm:p-6">
            <div className="flex items-center gap-3 mb-5 pb-4 border-b border-gray-100">
                <div className="w-10 h-10 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center text-[#881337]">
                    <MessageCircle className="w-5 h-5" />
                </div>
                <div>
                    <h2 className="text-lg font-black text-[#881337]">Recently Communicated Candidates</h2>
                    <p className="text-xs text-gray-500">
                        View who recently communicated with whom and assume either candidate&apos;s identity to inspect their chat.
                    </p>
                </div>
            </div>

            {loading ? (
                <div className="py-12 text-center text-xs font-bold text-gray-400">Loading recent communications...</div>
            ) : rooms.length === 0 ? (
                <div className="py-12 text-center text-xs font-bold text-gray-400">No recent candidate communications found.</div>
            ) : (
                <div className="space-y-4">
                    {(() => {
                        const pairMap = new Map<string, any>();
                        acceptedRequests.forEach((req) => {
                            if (req.from && req.to) {
                                const key = [req.from, req.to].sort().join("_");
                                pairMap.set(key, { ...req, status: "accepted" });
                            }
                        });
                        rooms.forEach((room) => {
                            if (room.from && room.to) {
                                const key = [room.from, room.to].sort().join("_");
                                const existing = pairMap.get(key);
                                if (existing) {
                                    pairMap.set(key, { ...room, ...existing, status: "accepted" });
                                } else {
                                    pairMap.set(key, room);
                                }
                            }
                        });
                        const mergedRooms = Array.from(pairMap.values()).sort(
                            (a, b) => (b.status === "accepted" ? 1 : 0) - (a.status === "accepted" ? 1 : 0)
                        );
                        const acceptedCount = mergedRooms.filter(r => r.status === "accepted" && userMap.has(r.from) && userMap.has(r.to)).length;
                        return (
                            <>
                                {acceptedCount > 0 && (
                                    <div className="px-4 py-2.5 rounded-xl bg-rose-100/80 border border-rose-200 flex items-center justify-between">
                                        <span className="text-xs font-black uppercase tracking-wider text-[#881337]">
                                            ❤️ Accepted Both Sides ({acceptedCount})
                                        </span>
                                        <span className="text-[10px] font-bold text-rose-700">Mutual Matches</span>
                                    </div>
                                )}
                                {mergedRooms.map((room) => {
                        const userA = userMap.get(room.from);
                        const userB = userMap.get(room.to);
                        if (!userA || !userB) return null;
                        const isMutualAccepted = room.status === "accepted";

                        return (
                            <div
                                key={room.id}
                                className="p-4 rounded-2xl border border-gray-100 bg-gray-50/50 hover:bg-rose-50/20 transition-all grid grid-cols-1 lg:grid-cols-12 gap-3 items-center"
                            >
                                {/* Left Candidate */}
                                <div className="lg:col-span-4 flex items-center justify-between gap-2 bg-white p-3 rounded-xl border border-gray-100">
                                    <div className="min-w-0">
                                        <p className="text-xs sm:text-sm font-black text-gray-900 truncate">{userA.name || "Candidate"}</p>
                                        <p className="text-[10px] text-gray-500 font-bold uppercase truncate">
                                            {userA.gender || "—"} • ITS: {userA.itsNumber || userA.ejamaatId || "N/A"}
                                        </p>
                                    </div>
                                    <button
                                        onClick={() => onAssumeIdentity(userA.id, userA.name || "Candidate")}
                                        className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shrink-0 cursor-pointer shadow-2xs"
                                        title={`Assume identity of ${userA.name}`}
                                    >
                                        <UserCheck className="w-3.5 h-3.5" />
                                        Assume
                                    </button>
                                </div>

                                {/* Center Communication Info */}
                                <div className="lg:col-span-4 flex flex-col items-center text-center px-2">
                                    {isMutualAccepted && (
                                        <span className="mb-1.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-100 text-[#881337] border border-rose-300 text-[10px] font-black uppercase tracking-wider">
                                            ❤️ Mutual Match (Accepted Both Sides)
                                        </span>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => openRoomChat(room, userA, userB)}
                                        className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-white bg-[#881337] hover:bg-[#6b0f2b] px-3 py-1.5 rounded-full shadow-sm transition-all active:scale-95 cursor-pointer"
                                        title="View messages between these two candidates"
                                    >
                                        <ArrowLeftRight className="w-3 h-3" />
                                        <span>Open Chat</span>
                                    </button>
                                    {room.lastMessage && (
                                        <p className="text-xs text-gray-600 mt-1.5 line-clamp-1 italic max-w-full">
                                            &ldquo;{room.lastMessage}&rdquo;
                                        </p>
                                    )}
                                    <div className="flex items-center gap-1 text-[10px] text-gray-400 font-bold mt-1">
                                        <Clock className="w-3 h-3" />
                                        <span>{formatTime(room.lastMessageAt || room.updatedAt || room.timestamp)}</span>
                                    </div>
                                </div>

                                {/* Right Candidate */}
                                <div className="lg:col-span-4 flex items-center justify-between gap-2 bg-white p-3 rounded-xl border border-gray-100">
                                    <div className="min-w-0">
                                        <p className="text-xs sm:text-sm font-black text-gray-900 truncate">{userB.name || "Candidate"}</p>
                                        <p className="text-[10px] text-gray-500 font-bold uppercase truncate">
                                            {userB.gender || "—"} • ITS: {userB.itsNumber || userB.ejamaatId || "N/A"}
                                        </p>
                                    </div>
                                    <button
                                        onClick={() => onAssumeIdentity(userB.id, userB.name || "Candidate")}
                                        className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shrink-0 cursor-pointer shadow-2xs"
                                        title={`Assume identity of ${userB.name}`}
                                    >
                                        <UserCheck className="w-3.5 h-3.5" />
                                        Assume
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                    </>
                    );
                    })()}
                </div>
            )}

            {/* Admin Read-Only Chat Viewer Modal between the two candidates */}
            {selectedRoom && (
                <div
                    className="fixed inset-0 z-[200] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
                    onClick={() => setSelectedRoom(null)}
                >
                    <div
                        className="bg-white rounded-3xl max-w-lg w-full max-h-[80vh] flex flex-col overflow-hidden shadow-2xl border border-rose-100"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="bg-[#881337] text-white px-5 py-4 flex items-center justify-between">
                            <div className="min-w-0">
                                <p className="text-[10px] font-bold uppercase tracking-widest text-rose-200">
                                    Candidate Conversation
                                </p>
                                <h4 className="text-sm font-black truncate">
                                    {selectedRoom.userA.name || "Candidate A"} ↔ {selectedRoom.userB.name || "Candidate B"}
                                </h4>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedRoom(null)}
                                className="p-1.5 rounded-full hover:bg-white/10 transition"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-[#efeae2]">
                            {loadingMessages ? (
                                <p className="text-center text-xs text-gray-500 py-8 font-semibold">Loading messages...</p>
                            ) : roomMessages.length === 0 ? (
                                selectedRoom.room.lastMessage ? (
                                    <div className="flex flex-col items-start">
                                        <span className="text-[9px] font-bold text-gray-500 px-1 mb-0.5">Latest Message</span>
                                        <div className="max-w-[85%] px-3.5 py-2 rounded-2xl text-xs shadow-xs bg-white text-gray-900 rounded-tl-sm">
                                            <p className="whitespace-pre-wrap break-words">{selectedRoom.room.lastMessage}</p>
                                            <p className="text-[9px] text-gray-400 text-right mt-1">{formatTime(selectedRoom.room.lastMessageAt || selectedRoom.room.updatedAt)}</p>
                                        </div>
                                    </div>
                                ) : (
                                    <p className="text-center text-xs text-gray-500 py-8 font-semibold">No messages in this chat yet.</p>
                                )
                            ) : (
                                roomMessages.map((m) => {
                                    const isA = m.senderId === selectedRoom.userA.id;
                                    const senderName = isA ? (selectedRoom.userA.name || "Candidate A") : (selectedRoom.userB.name || "Candidate B");
                                    return (
                                        <div key={m.id} className={`flex flex-col ${isA ? "items-start" : "items-end"}`}>
                                            <span className="text-[9px] font-bold text-gray-500 px-1 mb-0.5">{senderName}</span>
                                            <div className={`max-w-[80%] px-3.5 py-2 rounded-2xl text-xs shadow-xs ${isA ? "bg-white text-gray-900 rounded-tl-sm" : "bg-[#dcf8c6] text-gray-900 rounded-tr-sm"}`}>
                                                <p className="whitespace-pre-wrap break-words">{m.text || m.message || m.content || (m.type === "audio" ? "🎤 Voice Note" : "")}</p>
                                                <p className="text-[9px] text-gray-400 text-right mt-1">{formatTime(m.timestamp)}</p>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
