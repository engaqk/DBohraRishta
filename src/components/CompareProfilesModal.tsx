'use client';

import React from 'react';
import { X, MapPin, GraduationCap, Briefcase, Users, Sparkles } from 'lucide-react';

interface CompareProfilesModalProps {
    isOpen: boolean;
    onClose: () => void;
    profiles: any[];
}

export default function CompareProfilesModal({ isOpen, onClose, profiles }: CompareProfilesModalProps) {
    if (!isOpen || profiles.length === 0) return null;

    const list = profiles.slice(0, 3);

    const rows: { label: string; getValue: (p: any) => string }[] = [
        { label: 'Age', getValue: (p) => (p.age ? `${p.age} yrs` : '—') },
        { label: 'City / Hizrat', getValue: (p) => p.hizratLocation || p.city || '—' },
        { label: 'Jamaat', getValue: (p) => p.jamaat || '—' },
        { label: 'Education', getValue: (p) => p.education || '—' },
        { label: 'Occupation', getValue: (p) => p.occupation || p.profession || '—' },
        { label: 'Marital Status', getValue: (p) => p.maritalStatus || 'Unmarried' },
        { label: 'Family Type', getValue: (p) => p.familyPreference || '—' },
        { label: 'Relocation', getValue: (p) => p.relocationOpenness || '—' },
    ];

    return (
        <div
            className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
            onClick={onClose}
        >
            <div
                className="bg-white rounded-3xl max-w-4xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl border border-rose-100"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="bg-[#881337] text-white px-5 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-amber-300" />
                        <h3 className="text-sm sm:text-base font-black">
                            Side-by-Side Profile Comparison ({list.length})
                        </h3>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-full hover:bg-white/10 transition"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="overflow-auto p-4 sm:p-6">
                    <table className="w-full text-left border-collapse min-w-[480px]">
                        <thead>
                            <tr className="border-b border-rose-100">
                                <th className="py-3 pr-4 text-xs font-black uppercase tracking-wider text-gray-400 w-32">
                                    Attribute
                                </th>
                                {list.map((p) => (
                                    <th key={p.id} className="py-3 px-3 text-sm font-black text-[#881337]">
                                        {p.name || 'Bohra Member'}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 text-xs sm:text-sm">
                            {rows.map((row) => (
                                <tr key={row.label} className="hover:bg-rose-50/30">
                                    <td className="py-3 pr-4 font-bold text-gray-500 text-xs">
                                        {row.label}
                                    </td>
                                    {list.map((p) => (
                                        <td key={p.id} className="py-3 px-3 font-semibold text-gray-800">
                                            {row.getValue(p)}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
