"use client";

import React, { useEffect, useState } from "react";
import { collection, query, orderBy, limit, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { MessageCircle, UserCheck, Clock, ArrowLeftRight } from "lucide-react";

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
    const [loading, setLoading] = useState(true);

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
                <div className="space-y-3">
                    {rooms.map((room) => {
                        const userA = userMap.get(room.from);
                        const userB = userMap.get(room.to);
                        if (!userA || !userB) return null;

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
                                    <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#881337] bg-rose-50 px-2.5 py-1 rounded-full border border-rose-100">
                                        <ArrowLeftRight className="w-3 h-3" />
                                        <span>{room.status === "open_chat" ? "Open Chat" : "Connected"}</span>
                                    </div>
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
                </div>
            )}
        </div>
    );
}
