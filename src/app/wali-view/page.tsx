'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { ShieldCheck, MapPin, GraduationCap, Briefcase, Users } from 'lucide-react';

function WaliViewContent() {
    const searchParams = useSearchParams();
    const idsParam = searchParams.get('ids') || '';
    const [profiles, setProfiles] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const ids = idsParam
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 10);

        if (ids.length === 0) {
            setLoading(false);
            return;
        }

        Promise.all(
            ids.map(async (id) => {
                try {
                    const snap = await getDoc(doc(db, 'users', id));
                    if (!snap.exists()) return null;
                    return { id: snap.id, ...snap.data() };
                } catch {
                    return null;
                }
            })
        ).then((res) => {
            setProfiles(res.filter(Boolean));
            setLoading(false);
        });
    }, [idsParam]);

    return (
        <div className="min-h-screen bg-gradient-to-br from-rose-50/70 via-white to-amber-50/60 py-8 px-4">
            <div className="max-w-4xl mx-auto">
                <div className="bg-[#881337] text-white rounded-3xl p-6 mb-6 shadow-lg text-center">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-amber-200 text-[11px] font-bold uppercase tracking-wider mb-2">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Wali / Parent Read-Only View
                    </div>
                    <h1 className="text-2xl font-black">Shortlisted Biodatas for Family Review</h1>
                    <p className="text-xs text-rose-100 mt-1">
                        Shared securely from 53DBohraRishta. No login required; private chats remain hidden.
                    </p>
                </div>

                {loading ? (
                    <p className="text-center text-sm text-gray-500 py-12 font-semibold">
                        Loading shortlisted profiles...
                    </p>
                ) : profiles.length === 0 ? (
                    <div className="bg-white rounded-3xl p-10 text-center border border-rose-100 shadow-sm">
                        <p className="text-gray-600 font-bold">No shortlisted profiles found in this link.</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        {profiles.map((p) => {
                            const isFemale = (p.gender || '').toLowerCase() === 'female';
                            const blurPhoto = isFemale && p.isBlurSecurityEnabled !== false;
                            return (
                                <div
                                    key={p.id}
                                    className="bg-white rounded-3xl border border-rose-100 shadow-sm overflow-hidden p-5 flex flex-col gap-3"
                                >
                                    <div className="flex items-center gap-4">
                                        <div className="w-20 h-20 rounded-2xl bg-rose-50 border border-rose-200 overflow-hidden shrink-0 flex items-center justify-center">
                                            {p.libasImageUrl ? (
                                                <img
                                                    src={p.libasImageUrl}
                                                    alt={p.name || 'Candidate'}
                                                    className={`w-full h-full object-cover ${blurPhoto ? 'blur-md scale-105' : ''}`}
                                                />
                                            ) : (
                                                <span className="text-xl font-black text-[#881337]">
                                                    {(p.name || 'M').charAt(0)}
                                                </span>
                                            )}
                                        </div>
                                        <div className="min-w-0">
                                            <h2 className="text-base font-black text-gray-900 truncate">
                                                {p.name || 'Bohra Member'}
                                            </h2>
                                            <p className="text-xs font-bold text-[#881337]">
                                                {p.age ? `${p.age} yrs` : ''} {p.maritalStatus ? `• ${p.maritalStatus}` : ''}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="space-y-1.5 text-xs text-gray-700 pt-2 border-t border-gray-100">
                                        <p className="flex items-center gap-2">
                                            <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                            <span>{p.hizratLocation || p.city || '—'} {p.jamaat ? `(${p.jamaat})` : ''}</span>
                                        </p>
                                        <p className="flex items-center gap-2">
                                            <GraduationCap className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                            <span>{p.education || '—'}</span>
                                        </p>
                                        <p className="flex items-center gap-2">
                                            <Briefcase className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                            <span>{p.occupation || p.profession || '—'}</span>
                                        </p>
                                        {(p.familyPreference || p.relocationOpenness) && (
                                            <p className="flex items-center gap-2">
                                                <Users className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                                <span>
                                                    {[p.familyPreference, p.relocationOpenness].filter(Boolean).join(' • ')}
                                                </span>
                                            </p>
                                        )}
                                    </div>

                                    {p.bio && (
                                        <p className="text-xs text-gray-600 italic bg-rose-50/50 p-3 rounded-xl">
                                            &ldquo;{p.bio}&rdquo;
                                        </p>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}

export default function WaliViewPage() {
    return (
        <Suspense fallback={<div className="p-10 text-center text-sm text-gray-500">Loading...</div>}>
            <WaliViewContent />
        </Suspense>
    );
}
