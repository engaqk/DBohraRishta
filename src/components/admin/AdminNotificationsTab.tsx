"use client";

import React, { useEffect, useState } from "react";
import { collection, query, orderBy, limit, onSnapshot, doc, updateDoc, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { Bell, CheckCheck, Clock, ShieldCheck, MessageCircle, Camera, Video, FileCheck } from "lucide-react";
import toast from "react-hot-toast";

interface AdminNotification {
    id: string;
    title?: string;
    body?: string;
    message?: string;
    link?: string;
    isRead?: boolean;
    unread?: boolean;
    audience?: string;
    data?: Record<string, any>;
    createdAt?: any;
}

const formatNotifTime = (createdAt: any) => {
    if (!createdAt) return "Just now";
    const ms = createdAt?.seconds ? createdAt.seconds * 1000 : new Date(createdAt).getTime();
    if (isNaN(ms)) return "N/A";
    return new Date(ms).toLocaleString();
};

const getNotifIcon = (type?: string) => {
    switch (type) {
        case "help_message":
            return <MessageCircle className="w-4 h-4 text-rose-600" />;
        case "selfie_verification":
            return <Camera className="w-4 h-4 text-amber-600" />;
        case "video_verification":
            return <Video className="w-4 h-4 text-purple-600" />;
        case "its_verification":
            return <FileCheck className="w-4 h-4 text-blue-600" />;
        default:
            return <Bell className="w-4 h-4 text-[#881337]" />;
    }
};

export default function AdminNotificationsTab() {
    const [notifications, setNotifications] = useState<AdminNotification[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const q = query(
            collection(db, "users", "admin-panel-service-account", "notifications"),
            orderBy("createdAt", "desc"),
            limit(100)
        );

        const unsub = onSnapshot(
            q,
            (snap) => {
                const items = snap.docs.map((d) => ({
                    id: d.id,
                    ...d.data(),
                })) as AdminNotification[];
                setNotifications(items);
                setLoading(false);
            },
            (err) => {
                console.error("[AdminNotificationsTab] Listener error:", err);
                setLoading(false);
            }
        );

        return () => unsub();
    }, []);

    const unreadCount = notifications.filter((n) => n.isRead === false || n.unread === true).length;

    const handleMarkRead = async (id: string) => {
        try {
            await updateDoc(doc(db, "users", "admin-panel-service-account", "notifications", id), {
                isRead: true,
                unread: false,
            });
        } catch (err) {
            console.error("Failed to mark notification read:", err);
        }
    };

    const handleMarkAllRead = async () => {
        const unreadItems = notifications.filter((n) => n.isRead === false || n.unread === true);
        if (unreadItems.length === 0) return;
        try {
            const batch = writeBatch(db);
            unreadItems.forEach((n) => {
                batch.update(doc(db, "users", "admin-panel-service-account", "notifications", n.id), {
                    isRead: true,
                    unread: false,
                });
            });
            await batch.commit();
            toast.success("All admin notifications marked as read");
        } catch (err) {
            toast.error("Failed to mark all as read");
        }
    };

    return (
        <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 pb-4 border-b border-gray-100">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center text-[#881337]">
                        <Bell className="w-5 h-5" />
                    </div>
                    <div>
                        <h2 className="text-lg font-black text-[#881337] flex items-center gap-2">
                            Admin Notifications Log
                            {unreadCount > 0 && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-600 text-white">
                                    {unreadCount} Unread
                                </span>
                            )}
                        </h2>
                        <p className="text-xs text-gray-500">
                            Real-time log of all admin-only alerts (Help messages, Selfie, Video & ITS verifications).
                        </p>
                    </div>
                </div>

                {unreadCount > 0 && (
                    <button
                        onClick={handleMarkAllRead}
                        className="px-3.5 py-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer self-start sm:self-auto"
                    >
                        <CheckCheck className="w-4 h-4" />
                        Mark All Read
                    </button>
                )}
            </div>

            {loading ? (
                <div className="py-12 text-center text-xs font-bold text-gray-400">Loading admin notifications...</div>
            ) : notifications.length === 0 ? (
                <div className="py-14 text-center">
                    <ShieldCheck className="w-10 h-10 text-gray-300 mx-auto mb-2" />
                    <p className="text-sm font-bold text-gray-500">No admin notifications yet</p>
                    <p className="text-xs text-gray-400 mt-1">Admin-specific alerts will appear here in real time.</p>
                </div>
            ) : (
                <div className="space-y-2.5">
                    {notifications.map((n) => {
                        const isUnread = n.isRead === false || n.unread === true;
                        const typeLabel = n.data?.type ? String(n.data.type).replace(/_/g, " ") : "admin alert";
                        return (
                            <div
                                key={n.id}
                                onClick={() => isUnread && handleMarkRead(n.id)}
                                className={`p-4 rounded-2xl border transition-all flex items-start justify-between gap-3 ${
                                    isUnread
                                        ? "bg-rose-50/50 border-rose-200 cursor-pointer hover:bg-rose-50"
                                        : "bg-gray-50/60 border-gray-100"
                                }`}
                            >
                                <div className="flex items-start gap-3 min-w-0">
                                    <div className="w-9 h-9 rounded-xl bg-white border border-gray-200 flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                                        {getNotifIcon(n.data?.type)}
                                    </div>
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="text-xs sm:text-sm font-black text-gray-900">
                                                {n.title || "Admin Notification"}
                                            </span>
                                            <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-white border border-gray-200 text-gray-600">
                                                {typeLabel}
                                            </span>
                                            {isUnread && (
                                                <span className="w-2 h-2 rounded-full bg-rose-600 inline-block" />
                                            )}
                                        </div>
                                        <p className="text-xs text-gray-700 mt-1 leading-relaxed">
                                            {n.body || n.message || ""}
                                        </p>
                                        <div className="flex items-center gap-1.5 text-[10px] text-gray-400 font-bold mt-2">
                                            <Clock className="w-3 h-3" />
                                            <span>{formatNotifTime(n.createdAt)}</span>
                                        </div>
                                    </div>
                                </div>

                                {isUnread && (
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            handleMarkRead(n.id);
                                        }}
                                        className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-[10px] font-black text-[#881337] hover:bg-rose-100 shrink-0 cursor-pointer"
                                    >
                                        Mark Read
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
