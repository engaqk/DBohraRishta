'use client';

import React from 'react';
import { X, Sparkles } from 'lucide-react';

interface UserGuideModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export default function UserGuideModal({ isOpen, onClose }: UserGuideModalProps) {
    if (!isOpen) return null;

    const steps = [
        { icon: '🔍', title: 'Discover & Filter', desc: 'Browse ITS Card Verified profiles, filter by City/Education/Age & save searches.' },
        { icon: '💖', title: 'Send / Accept Interest', desc: 'Send interest to connect. Accepting unlocks contact details for both sides.' },
        { icon: '💬', title: 'Chats & Photo Privacy', desc: 'Female photos stay blurred until mutual acceptance. Enjoy private real-time chat.' },
        { icon: '⚖️', title: 'Compare & Wali View', desc: 'Bookmark matches to compare side-by-side or share a read-only link with parents.' },
        { icon: '🏆', title: 'Rank #1 in Discovery', desc: 'Stay active, complete 100% biodata & answer Mindset Polls to rank at the top.' },
    ];

    return (
        <div
            className="fixed inset-0 z-[170] bg-black/65 backdrop-blur-xs flex items-center justify-center p-3"
            onClick={onClose}
        >
            <div
                className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-rose-100"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="bg-[#881337] text-white px-5 py-3.5 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-amber-300" />
                        <div>
                            <h3 className="text-sm font-black leading-tight">Welcome to 53DBohraRishta</h3>
                            <p className="text-[10px] text-rose-100">Quick 30-Second Guide</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1 rounded-full hover:bg-white/10 transition"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="p-4 space-y-2.5">
                    {steps.map((s) => (
                        <div key={s.title} className="flex items-start gap-2.5 bg-rose-50/50 border border-rose-100 rounded-xl px-3 py-2">
                            <span className="text-base leading-none mt-0.5 shrink-0">{s.icon}</span>
                            <div className="min-w-0">
                                <p className="text-xs font-black text-[#881337] leading-tight">{s.title}</p>
                                <p className="text-[11px] text-gray-600 leading-snug mt-0.5">{s.desc}</p>
                            </div>
                        </div>
                    ))}

                    <button
                        type="button"
                        onClick={onClose}
                        className="w-full mt-1 py-2.5 rounded-xl bg-[#881337] hover:bg-[#6b0f2b] text-white text-xs font-black shadow-md transition cursor-pointer"
                    >
                        Got It, Let&apos;s Start ✨
                    </button>
                </div>
            </div>
        </div>
    );
}
